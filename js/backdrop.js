import * as THREE from 'three';
import { SKY_GLSL } from './env.js';
import { TEX } from './textures.js';
import { Flora } from './flora.js';
import { hash3 } from './util.js';

// 遠景：圍牆外面的世界（城市天際線、港口、山和樹林、沙漠小鎮）。純裝飾，走不到、打不到、也不投影。
// 全部用四種基本形狀（方塊、圓柱、圓錐、半球）拼，每種形狀一次畫完（InstancedMesh）→ 上千個零件只要 4 次繪圖。
// 牆面用跟方塊同一套照片材質；窗戶是著色器用實際尺寸算的：玻璃映出真的天空，往裡看有房間的深度。樹在 flora.js。
export const BACKDROPS = ['city', 'harbor', 'mountain', 'forest', 'desert'];
export const BACKDROP_OF = { dusk: 'city', sunset: 'city', night: 'city', blue: 'harbor', overcast: 'harbor', morning: 'mountain', golden: 'forest', noon: 'mountain', desert: 'desert' };

// kind：0 素面、1 磚造公寓（小窗）、2 玻璃大樓、3 發光、4 樹葉、5 沙漠土房、6 山
const VERT = /* glsl */`
attribute vec3 aCol; attribute vec4 aDat;   // aDat = kind, 亂數, 亮度, -
varying vec3 vN, vNl, vW, vL, vSz, vCol; varying vec4 vDat;   // vNl = 還沒旋轉的朝向：窗戶要照零件自己的面來排
#include <fog_pars_vertex>
void main() {
  vCol = aCol; vDat = aDat; vNl = normal;
#ifdef USE_INSTANCING
  mat3 im = mat3(instanceMatrix);
  vSz = vec3(length(im[0]), length(im[1]), length(im[2]));
  vL = position * vSz; vN = normalize(im * (normal / (vSz * vSz)));
  vec4 w = instanceMatrix * vec4(position, 1.);
#else
  vSz = vec3(1.); vL = position; vN = normal; vec4 w = vec4(position, 1.);                      // 山是一整片網格，不是拼出來的
#endif
  vW = w.xyz;
  vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray tAlb, tNrm; uniform vec4 uTexP[${TEX.COUNT}];
uniform vec3 uSunDir, uSunCol, uSky, uGndC, uLamp; uniform float uLit, uTime;
varying vec3 vN, vNl, vW, vL, vSz, vCol; varying vec4 vDat;
#include <fog_pars_fragment>
${SKY_GLSL}
float h3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1., 0., 0.)), f.x), mix(h3(i + vec3(0., 1., 0.)), h3(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(h3(i + vec3(0., 0., 1.)), h3(i + vec3(1., 0., 1.)), f.x), mix(h3(i + vec3(0., 1., 1.)), h3(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 tx(float l, vec2 uv, vec2 gx, vec2 gy) { float k = uTexP[int(l)].x; return textureGrad(tAlb, vec3(uv * k, l), gx * k, gy * k).rgb; }
vec3 tn(float l, vec2 uv, vec2 gx, vec2 gy) { float k = uTexP[int(l)].x; vec2 t = textureGrad(tNrm, vec3(uv * k, l), gx * k, gy * k).rg * 2. - 1.; return vec3(t, sqrt(max(.05, 1. - dot(t, t)))); }
// 三個方向各貼一次再依朝向混合（山、岩石）
vec3 tri(float l, vec3 p, vec3 w, float s) { return tx(l, p.zy * s, dFdx(p.zy) * s, dFdy(p.zy) * s) * w.x + tx(l, p.xz * s, dFdx(p.xz) * s, dFdy(p.xz) * s) * w.y + tx(l, p.xy * s, dFdx(p.xy) * s, dFdy(p.xy) * s) * w.z; }
vec3 triN(float l, vec3 p, vec3 w, float s, vec3 n) { vec3 a = tn(l, p.zy * s, dFdx(p.zy) * s, dFdy(p.zy) * s), b = tn(l, p.xz * s, dFdx(p.xz) * s, dFdy(p.xz) * s), c = tn(l, p.xy * s, dFdx(p.xy) * s, dFdy(p.xy) * s); return normalize(n + (vec3(0., a.y, a.x) * w.x + vec3(b.x, 0., b.y) * w.y + vec3(c.x, c.y, 0.) * w.z)); }
void main() {
  vec3 n = normalize(vN), c = vCol, em = vec3(0.); float k = vDat.x, sd = vDat.y, ao = 1.; vec4 gls = vec4(0.);
  bool wall = abs(n.y) < .5; vec3 an = abs(vNl), V = normalize(vW - cameraPosition);
  // 微分要放在 if 外面：Windows（Direct3D）在分支裡算不準
  vec2 wp = vec2(an.x > an.z ? vL.z : vL.x, vL.y + vSz.y * .5), wx = dFdx(wp), wy = dFdy(wp), gp = vW.xz, gx = dFdx(gp), gy = dFdy(gp); vec3 bw = pow(abs(n), vec3(4.)); bw /= bw.x + bw.y + bw.z;
  vec3 T = an.x > an.z ? normalize(cross(vec3(0., 1., 0.), n)) : normalize(cross(vec3(0., 1., 0.), n)); float flip = 1.;
  if (k == 1. || k == 2. || k == 5.) {
    float hgt = wp.y, wid = an.x > an.z ? vSz.z : vSz.x; bool glass = k == 2.;
    if (!wall) c = tx(${TEX.ASPHALT}., gp, gx, gy) * .95;                                       // 屋頂
    else {
      float mt = k == 5. ? (sd < .5 ? ${TEX.SANDSTONE}. : ${TEX.PLASTER}.) : sd < .42 ? ${TEX.BRICK}. : sd < .72 ? ${TEX.CONCRETE}. : ${TEX.PLASTER}.; if (glass) mt = ${TEX.METAL}.;
      vec3 wt = tx(mt, wp + sd * 13., wx, wy); float g = dot(vCol, vec3(.3, .5, .2)); c = wt * mix(vec3(1.), vCol / max(g, .02), .45) * (.55 + g * 1.1); if (mt == ${TEX.PLASTER}.) c *= .75;
      vec2 cs = glass ? vec2(1.55, 3.4) : k == 5. ? vec2(3.6, 3.3) : vec2(2.1 + floor(sd * 7.) * .12, 3.15); cs.x = wid / max(1., floor(wid / cs.x));
      vec2 q = vec2((wp.x + wid * .5) / cs.x, hgt / cs.y), id = floor(q), f = fract(q); float px = (abs(wx.x) + abs(wy.x)) / cs.x + (abs(wx.y) + abs(wy.y)) / cs.y, soft = clamp(px * .7, .006, .5);
      float fc = an.x > an.z ? 1. : 0., r = h2(id + sd * 91. + fc * 37.), r2 = h2(id * 1.7 + sd * 13. + fc * 5.), nw = fract(sd * 17.);
      vec2 lo = glass ? vec2(.03, .10) : k == 5. ? vec2(.36, .34) : vec2(.24 - nw * .06, .22), hi = glass ? vec2(.97, .97) : k == 5. ? vec2(.62, .70) : vec2(.76 + nw * .06, .80);
      vec2 e = smoothstep(lo - soft, lo + soft, f) * smoothstep(hi + soft, hi - soft, f); float win = e.x * e.y; if (k == 5.) win *= step(.45, r2); if (hgt > vSz.y - cs.y * .4 || (k == 1. && id.y < 1.)) win = 0.;
      // 窗框、窗台、窗戶下面被雨水沖出來的髒痕
      vec2 iq = (f - lo) / (hi - lo); float fr = 0.; vec2 m = (hi - lo) * cs; vec2 bd = min(iq, 1. - iq) * m; float sf = soft * cs.y;
      fr = 1. - smoothstep(.05, .06 + sf, min(bd.x, bd.y)); fr = max(fr, 1. - smoothstep(.022, .03 + sf, abs(iq.y - (glass ? .32 : .5)) * m.y)); if (!glass && nw > .4) fr = max(fr, 1. - smoothstep(.02, .03 + sf, abs(iq.x - .5) * m.x));
      float sill = step(lo.x - .03, f.x) * step(f.x, hi.x + .03) * smoothstep(lo.y - .055, lo.y - .045, f.y) * smoothstep(lo.y + .01, lo.y, f.y); if (glass || k == 5.) sill = 0.;
      float dk = smoothstep(lo.y, 0., f.y) * step(lo.x, f.x) * step(f.x, hi.x) * n3(vec3(wp.x * 7., hgt * .4, sd * 9.)); c *= 1. - .38 * dk * (1. - win);
      c = mix(c, c * 1.5 + .04, sill * (1. - win)); c *= 1. - .30 * smoothstep(.93, 1., f.y) * (glass ? 0. : 1.) * (1. - win); c *= .72 + .5 * n3(vec3(wp * .16, sd * 31.));
      ao = (.55 + .45 * smoothstep(0., 7., hgt)) * (1. - .35 * smoothstep(1.6, 0., vSz.y - hgt));
      if (win > 0.) {                                                                           // 往窗戶裡看：把視線射進一個房間大小的盒子，打到牆、地板、天花板或最裡面
        vec3 rd = vec3(dot(V, T), V.y, -dot(V, n)); rd.z = max(rd.z, .05); vec3 o = vec3(iq * m, 0.), bx = vec3(m.x, m.y, 3.2), t3 = (step(0., rd) * bx - o) / (rd + sign(rd) * 1e-4); float t = min(min(t3.x, t3.y), t3.z); vec3 hp = o + rd * t;
        float on = step(1. - uLit * (.30 + 1.1 * h2(vec2(sd * 31., floor(id.y * .34)))), r); vec3 rc = mix(vec3(.34, .31, .27), vec3(.42, .36, .28), r2) * (.6 + .5 * h3(floor(vec3(hp.x * 1.3, hp.y * 1.1, r * 9.)))); if (t == t3.y) rc *= rd.y > 0. ? 1.25 : .45;
        vec3 wc = mix(uLamp, vec3(1., .80, .56), r2) * (r2 > .9 ? vec3(.72, .88, 1.1) : vec3(1.)); vec2 lp = hp.xy / m - vec2(.5, .9); vec3 inr = rc * (on > .5 ? wc * (1.1 / (.35 + dot(lp, lp) * 2.6 + hp.z * .12)) : (uSky * .10 * exp(-hp.z * .7) + uSunCol * .006));
        float cur = step(iq.y, 1.) * step(1. - (h2(id + 3. + sd) * 1.25 - .25), iq.y) * step(.35, h2(id * 3.1 + sd)); inr = mix(inr, (on > .5 ? wc * .55 : uSky * .28) * vec3(.80, .77, .70) * (.86 + .14 * sin(iq.x * m.x * 55.)), cur * (glass ? .7 : .92));   // 窗簾、百葉窗
        vec3 gn = normalize(n + (vec3(h2(id + sd), h2(id + 7.), h2(id + 13.)) - .5) * .022), R = reflect(V, gn); float F = .045 + .955 * pow(1. - clamp(-dot(V, n), 0., 1.), 5.); if (glass) F = mix(F, 1., .30); if (R.y < 0.02) R.y = .02 + abs(R.y) * .3;
        gls = vec4(inr * (1. - F) * (glass ? .7 : .9) + skyAt(R) * F + uSunCol * pow(max(dot(R, uSunDir), 0.), 900.) * 30. * F, win * (1. - fr)); c = mix(c, glass ? vec3(.05) : vec3(.42, .41, .38) * (nw > .6 ? .22 : 1.), win * fr);
        c *= 1.;
      }
      if (k == 1. && id.y < 1. && hgt < 2.9) { float sw = smoothstep(.06, .08, f.x) * smoothstep(.94, .92, f.x) * smoothstep(.4, .45, hgt) * smoothstep(2.6, 2.5, hgt); em = uLamp * step(.45, r) * sw * .8 * min(1., uLit * 4.); c = mix(c, vec3(.03), sw); }     // 一樓的店面
      n = normalize(n + (T * (tn(mt, wp + sd * 13., wx, wy).x)) * .6 * (1. - win) + vec3(0., tn(mt, wp + sd * 13., wx, wy).y, 0.) * .6 * (1. - win));
    }
  } else if (k == 3.) { em = vCol * vDat.z * (vDat.w > 0. ? step(.5, fract(uTime * vDat.w + sd)) : 1.); c = vec3(0.); }
  else if (k == 6.) {                                                                           // 山：實景岩壁和草坡照片，兩種大小疊在一起；陡的地方是岩石、緩坡是草和樹林、高的地方積雪
    vec3 r1 = tri(${TEX.CLIFF}., vW, bw, 1.), r2 = tri(${TEX.CLIFF}., vW + 31., bw, .23), m1 = tri(${TEX.MEADOW}., vW, bw, 1.) , m2 = tri(${TEX.MEADOW}., vW + 9., bw, .3); float a = n3(vW * .045) * .6 + n3(vW * .17) * .4, hh = vL.y - vDat.z;
    bool dry = vDat.w > 500.; r1 = mix(vec3(dot(r1, vec3(.3, .5, .2))), r1, dry ? 1. : .38); vec3 rk = r1 * (.5 + r2.g * 3.2) * vCol * 3.6, gr = dry ? tx(${TEX.SAND}., gp, gx, gy) * .8 : m1 * (.5 + m2 * 4.5) * mix(vec3(.72, .86, .55), vec3(1.05, .92, .6), a); n = triN(${TEX.CLIFF}., vW, bw, 1., triN(${TEX.CLIFF}., vW + 31., bw, .23, n));
    float sl = vN.y / length(vN) + (a - .5) * .30 + (r2.g - .16) * .8; c = mix(rk, gr, smoothstep(.62, .74, sl) * smoothstep(vDat.w * 1.1, vDat.w * .55, hh)); if (!dry) c = mix(c, c * .42 + vec3(.004, .010, .003), smoothstep(.45, .7, n3(vW * .07 + 3.)) * smoothstep(.55, .70, sl) * smoothstep(vDat.w * .7, vDat.w * .3, hh));
    c = mix(c, vec3(.78, .82, .88), smoothstep(.52, .64, sl) * smoothstep(vDat.w * .95, vDat.w * 1.25, hh + a * 14.)); ao = .65 + .35 * smoothstep(.0, .5, r2.g * 2.4);
  }
  else if (k == 7.) c = tx(vDat.y, gp, gx, gy) * vCol;                                           // 圍牆外的地面
  else if (k == 8.) { float rb = .5 + .5 * sin(wp.x * 22.); c = vCol * (wall ? .62 + .5 * rb : .9) * (.7 + .5 * n3(vW * .7)); c = mix(c, vec3(.16, .08, .05), smoothstep(.62, .75, n3(vec3(vW.xz * 1.6, vW.y * .5)))); if (wall) n = normalize(n + T * cos(wp.x * 22.) * .5); ao = .8; }   // 貨櫃
  else if (k == 9.) {                                                                           // 起重機的鋼骨桁架：邊框加斜撐，中間是空的
    vec2 fs = !wall ? vSz.xz : an.x > an.z ? vSz.zy : vSz.xy, fp = !wall ? vL.xz : an.x > an.z ? vL.zy : vL.xy; if (fs.y > fs.x) { fs = fs.yx; fp = fp.yx; } vec2 q = fp / fs.y + vec2(0., .5); float a = abs(fract(q.x * .5) * 2. - 1.), px = max(fwidth(q.y), fwidth(q.x)), keep = max(step(min(q.y, 1. - q.y), .13), step(abs(a - q.y), .11 + px * .4)); if (fs.x / fs.y > 3. && keep < .5 && px < .35) discard;
    c *= .55 + .5 * n3(vW * .6); c = mix(c, vec3(.17, .085, .05), smoothstep(.58, .74, n3(vec3(vW.xz * 1.1, vW.y * .35)))); ao = .8;
  }
  else { c *= .75 + .4 * n3(vW * .8) + .1 * n3(vW * 6.); ao = .9; c *= wall ? .72 : .42; }
  vec3 col = c * (uSunCol * max(dot(n, uSunDir), 0.) + mix(uGndC, uSky, n.y * .5 + .5) * ao);
  col = mix(col, gls.rgb, gls.a) + em;
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Backdrop {
  // U = 方塊材質的共用參數（world.U，拿照片材質）、env = 天空與打光（Environment）
  constructor(scene, U, env) {
    this.group = new THREE.Group(); scene.add(this.group); this.key = ''; const E = env.u, L = env.lit, time = { value: 0 };
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...L, tAlb: U.tAlb, tNrm: U.tNrm, uTexP: U.uTexP, tSkyP: E.tSkyP, uSkyA: E.uSkyA, uSkyT: E.uSkyT, uPhoto: E.uPhoto, uHor: E.uHor, uZen: E.uMid, uLamp: { value: new THREE.Vector3() }, uLit: { value: 0 }, uTime: time },
      vertexShader: VERT, fragmentShader: FRAG, fog: true, side: THREE.DoubleSide,
    });
    this.flora = new Flora({ ...L, uTime: time });
    this.geo = {
      box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 20), cone: new THREE.ConeGeometry(0.5, 1, 16), dome: new THREE.SphereGeometry(0.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    };
  }

  // kind = 哪一種遠景；cx, cz, half = 地圖中心與半寬；gy = 地面高度；d = 天氣
  apply(kind, cx, cz, half, gy, d) {
    const u = this.mat.uniforms, V = (t, a, k = 1) => t.value.set(a[0] * k, a[1] * k, a[2] * k);
V(u.uLamp, d.lamp, 1.5); u.uLit.value = d.lit;
    V(u.uSunCol, d.sunCol, d.sunI / 3.2); V(u.uSky, d.hemiSky, d.hemiI * 0.75); V(u.uGndC, d.hemiGnd, d.hemiI * 0.6); V(u.uHor, d.hor); V(u.uZen, d.mid); V(u.uLamp, d.lamp, 1.5); u.uLit.value = d.lit;
    const key = [kind, cx, cz, half, gy, d.lit > 0.15].join();
    if (key === this.key) return;
    this.key = key; this.clear();
    if (!BACKDROPS.includes(kind)) return;
    this.L = { box: [], cyl: [], cone: [], dome: [] }; this.T = []; this.gy = gy; this.cx = cx; this.cz = cz; this.half = half; this.n = 0; this.glow = d.lit > 0.15;
    this['_' + kind](); this._ground({ city: TEX.ASPHALT, harbor: TEX.ASPHALT, mountain: TEX.MEADOW, forest: TEX.GRASS, desert: TEX.SAND }[kind]);
    this.flora.build(this.group, this.T);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (const k in this.L) {
      const a = this.L[k]; if (!a.length) continue;
      const g = this.geo[k].clone(), col = new Float32Array(a.length * 3), dat = new Float32Array(a.length * 4), im = new THREE.InstancedMesh(g, this.mat, a.length);
      a.forEach((o, i) => { im.setMatrixAt(i, m.compose(p.set(o.x, o.y, o.z), q.setFromEuler(e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), s.set(o.w, o.h, o.d))); col.set(o.c, i * 3); dat.set([o.k || 0, o.s, o.e || 0, o.bl || 0], i * 4); });
      g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3)); g.setAttribute('aDat', new THREE.InstancedBufferAttribute(dat, 4));
      im.frustumCulled = false; this.group.add(im);
    }
    this.L = null;
  }
  clear() { for (const m of [...this.group.children]) { m.customDepthMaterial = undefined; this.group.remove(m); m.geometry.dispose(); if (m.dispose) m.dispose(); } }
  update(t) { this.mat.uniforms.uTime.value = t; }

  _r(i = 1) { return hash3(this.n++, i, 77); }
  // 放一個零件：y 是底部離地面多高
  _p(shape, x, y, z, w, h, d, c, o = {}) { this.L[shape].push({ x, y: this.gy + y + (shape === 'dome' ? 0 : h / 2), z, w, h: shape === 'dome' ? h * 2 : h, d, c, s: o.s ?? this._r(), ...o }); }
  // 沿著地圖外圍一圈一圈排：off = 離圍牆多遠、step = 間隔；fn(x, z, 朝內的角度)
  _ring(off, step, fn) {
    const R = this.half + off, n = Math.floor((R * 2) / step);
    for (let s = 0; s < 4; s++) for (let i = 0; i < n; i++) {
      const t = -R + (i + 0.5) * ((R * 2) / n), a = (s * Math.PI) / 2, x = Math.cos(a) * R - Math.sin(a) * t, z = Math.sin(a) * R + Math.cos(a) * t;
      fn(this.cx + x, this.cz + z, a);
    }
  }

  _tank(x, y, z, s = 1) {                                                     // 木造水塔
    const w = [0.30, 0.15, 0.08], k = [0.05, 0.045, 0.05];
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this._p('box', x + a * 1.1 * s, y, z + b * 1.1 * s, 0.2 * s, 2.6 * s, 0.2 * s, k);
    this._p('box', x, y + 1.1 * s, z, 2.4 * s, 0.14 * s, 0.14 * s, k); this._p('box', x, y + 2.5 * s, z, 3.2 * s, 0.2 * s, 3.2 * s, k);
    this._p('cyl', x, y + 2.7 * s, z, 3.1 * s, 3.2 * s, 3.1 * s, w); this._p('cyl', x, y + 3.4 * s, z, 3.2 * s, 0.1 * s, 3.2 * s, k); this._p('cyl', x, y + 4.9 * s, z, 3.2 * s, 0.1 * s, 3.2 * s, k);
    this._p('cone', x, y + 5.9 * s, z, 3.6 * s, 1.5 * s, 3.6 * s, [0.10, 0.08, 0.09]);
  }
  _tower(x, z, w, d, h, ry = 0) {
    const r = this._r(), glass = h > 34 && r < 0.45, P = [[0.36, 0.27, 0.22], [0.30, 0.22, 0.19], [0.42, 0.34, 0.27], [0.40, 0.37, 0.33], [0.30, 0.28, 0.27], [0.46, 0.41, 0.34]];
    const c = glass ? [0.10, 0.11, 0.14] : P[Math.floor(this._r() * P.length)], k = glass ? 2 : 1, o = { k, ry }, tr = c.map((v) => v * 1.25 + 0.03);
    const cap = (y, ww, dd) => { if (!glass) this._p('box', x, y - 0.5, z, ww + 0.7, 0.9, dd + 0.7, tr, { ry }); };
    if (h > 40 && this._r() < 0.7) {                                          // 高樓：往上內縮兩次
      this._p('box', x, 0, z, w, h * 0.55, d, c, o); cap(h * 0.55, w, d); this._p('box', x, h * 0.55, z, w * 0.76, h * 0.28, d * 0.76, c, o); cap(h * 0.83, w * 0.76, d * 0.76);
      this._p('box', x, h * 0.83, z, w * 0.5, h * 0.17, d * 0.5, c, o); cap(h, w * 0.5, d * 0.5);
      if (this._r() < 0.6) { this._p('cone', x, h, z, w * 0.3, h * 0.12, w * 0.3, tr); this._p('cyl', x, h * 1.1, z, 0.35, h * 0.14, 0.35, [0.08, 0.08, 0.09]); this._p('box', x, h * 1.24, z, 0.8, 0.8, 0.8, [1, 0.12, 0.06], { k: 3, e: 5, bl: 0.5 }); }
    } else {
      this._p('box', x, 0, z, w, h, d, c, o); cap(h, w, d);
      const q = this._r();
      if (q < 0.42) this._tank(x + (this._r() - 0.5) * w * 0.4, h, z + (this._r() - 0.5) * d * 0.4, 0.8 + this._r() * 0.5);
      else if (q < 0.8) for (let i = 0; i < 3; i++) this._p('box', x + (this._r() - 0.5) * w * 0.6, h, z + (this._r() - 0.5) * d * 0.6, 1.5 + this._r() * 2, 1 + this._r() * 1.6, 1.5 + this._r() * 2, [0.30, 0.30, 0.31], { ry });
      else this._p('cyl', x, h, z, 0.22, 7, 0.22, [0.08, 0.08, 0.09]);
    }
  }
  _city() {
    const A = 0.03;
    this._ring(11, 15, (x, z, a) => this._tower(x + (this._r() - 0.5) * 3, z + (this._r() - 0.5) * 3, 10 + this._r() * 4, 10 + this._r() * 4, 13 + this._r() * 15, a + (this._r() - 0.5) * A));
    this._ring(34, 19, (x, z, a) => { if (this._r() < 0.9) this._tower(x + (this._r() - 0.5) * 6, z + (this._r() - 0.5) * 6, 13 + this._r() * 5, 13 + this._r() * 5, 20 + this._r() * 34, a); });
    this._ring(66, 25, (x, z, a) => { if (this._r() < 0.85) this._tower(x + (this._r() - 0.5) * 10, z + (this._r() - 0.5) * 10, 16 + this._r() * 8, 16 + this._r() * 8, 36 + this._r() * 52, a); });
    this._ring(112, 34, (x, z, a) => { if (this._r() < 0.8) this._tower(x + (this._r() - 0.5) * 16, z + (this._r() - 0.5) * 16, 22 + this._r() * 10, 22 + this._r() * 10, 55 + this._r() * 70, a); });
  }

  _crane(x, z, a, s = 1) {                                                     // 碼頭的橋式起重機
    const c = this._r() < 0.5 ? [0.55, 0.20, 0.07] : [0.10, 0.22, 0.42], ca = Math.cos(a), sa = Math.sin(a), at = (u, v) => [x + ca * u - sa * v, z + sa * u + ca * v], o = { ry: -a, k: 9 };
    for (const u of [-6, 6]) for (const v of [-7, 7]) { const [px, pz] = at(u * s, v * s); this._p('box', px, 0, pz, 1.1 * s, 26 * s, 1.1 * s, c, o); }
    for (const v of [-7, 7]) { const [px, pz] = at(0, v * s); this._p('box', px, 9 * s, pz, 13 * s, 1 * s, 0.9 * s, c, o); this._p('box', px, 25 * s, pz, 13 * s, 1.3 * s, 1 * s, c, o); }
    { const [px, pz] = at(-8 * s, 0); this._p('box', px, 26 * s, pz, 46 * s, 1.5 * s, 2.4 * s, c, o); this._p('box', x, 27 * s, z, 1.2 * s, 11 * s, 1.2 * s, c, o); }
    { const [px, pz] = at(3 * s, 0); this._p('box', px, 27.5 * s, pz, 6 * s, 3 * s, 4 * s, [0.5, 0.5, 0.5], o); }
    for (const u of [-30, -14, 6]) { const [px, pz] = at(u * s, 0); this._p('box', px, 25.3 * s, pz, 0.9, 0.5, 0.9, [1.0, 0.72, 0.4], { k: 3, e: this.glow ? 7 : 0.6 }); }
    this._p('box', x, 38 * s, z, 0.7, 0.7, 0.7, [1, 0.1, 0.05], { k: 3, e: 5, bl: 0.45 });
  }
  _harbor() {
    const C = [[0.50, 0.09, 0.07], [0.08, 0.20, 0.44], [0.58, 0.38, 0.06], [0.10, 0.30, 0.22], [0.42, 0.42, 0.42]];
    this._ring(9, 13.5, (x, z, a) => { const n = 3 + Math.floor(this._r() * 4); for (let i = 0; i < n; i++) this._p('box', x + (this._r() - 0.5) * 0.4, i * 2.6, z, 2.5, 2.55, 12.2, C[Math.floor(this._r() * 5)], { ry: -a, k: 8 }); if (this._r() < 0.6) for (let i = 0; i < n - 1; i++) { const u = 2.7; this._p('box', x + Math.cos(a) * u, i * 2.6, z + Math.sin(a) * u, 2.5, 2.55, 12.2, C[Math.floor(this._r() * 5)], { ry: -a, k: 8 }); } });
    this._ring(30, 34, (x, z, a) => { if (this._r() < 0.75) this._crane(x, z, a, 0.85 + this._r() * 0.35); });
    this._ring(24, 46, (x, z) => { this._p('cyl', x, 0, z, 0.5, 22, 0.5, [0.2, 0.2, 0.22]); for (const k of [-1, 1]) this._p('box', x + k * 0.9, 21.5, z, 1.2, 0.6, 1.2, [1.0, 0.70, 0.36], { k: 3, e: this.glow ? 9 : 0.6 }); });
    this._ring(58, 34, (x, z, a) => { if (this._r() < 0.6) this._p('box', x, 0, z, 26, 11 + this._r() * 6, 30, [0.26, 0.27, 0.29], { k: 1, ry: a }); });
    this._ring(100, 30, (x, z, a) => { if (this._r() < 0.8) this._tower(x, z, 18 + this._r() * 8, 18 + this._r() * 8, 26 + this._r() * 60, a); });
  }

  // 圍牆外的地面：一大片，鋪跟方塊一樣的照片材質（layer = 哪一層）
  _ground(layer) {
    const S = 260, h = this.half, pos = [], y = this.gy - 0.01, q = (x0, z0, x1, z1) => pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0), { cx, cz } = this; q(cx - h - S, cz - h - S, cx + h + S, cz - h); q(cx - h - S, cz + h, cx + h + S, cz + h + S); q(cx - h - S, cz - h, cx - h, cz + h); q(cx + h, cz - h, cx + h + S, cz + h);
    const n = pos.length / 3, g = new THREE.BufferGeometry(), fill = (a) => new THREE.Float32BufferAttribute(Array.from({ length: n * a.length }, (_, i) => a[i % a.length]), a.length); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', fill([0, 1, 0])); g.setAttribute('aCol', fill([1, 1, 1])); g.setAttribute('aDat', fill([7, layer, 0, 0]));
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.group.add(m);
  }

  _pine(x, z, s, y = 0, far = false) { const g = 0.75 + this._r() * 0.5; this.T.push({ sp: 'pine', x, y: this.gy + y, z, s: s * 0.72, sy: 0.9 + this._r() * 0.3, ry: this._r() * 6.3, c: [0.052 * g, 0.088 * g, 0.036 * g], far }); }
  // 闊葉樹：秋天，黃、橘、還沒變色的綠都有
  _oak(x, z, s, y = 0, far = false) {
    const P = [[0.30, 0.125, 0.022], [0.34, 0.20, 0.030], [0.22, 0.075, 0.020], [0.115, 0.135, 0.030], [0.085, 0.120, 0.032]], c = P[Math.floor(this._r() * 5)], g = 0.8 + this._r() * 0.4; this.T.push({ sp: 'oak', x, y: this.gy + y, z, s: s * 0.92, sy: 0.9 + this._r() * 0.25, ry: this._r() * 6.3, c: c.map((v) => v * g), far });
  }
  // 連綿的山：以地圖為中心的一圈網格，越遠越高；高度是「稜線雜訊」，所以有山脊和山谷。near = 山腳離圍牆多遠、H = 最高多高
  _hills(col, near, H, snow, tree) {
    const A = 420, B = 56, P = [];
    const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => hash3(a, b, 31); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
    const ridge = (x, y) => { let s = 0, a = 0.62, k = 1, w = 1; for (let o = 0; o < 6; o++) { let n = 1 - Math.abs(vn(x * k + o * 9.1, y * k) * 2 - 1); n *= n; s += a * n * w; w = Math.min(1, n * 1.5); k *= 2.13; a *= 0.5; } return s; };
    for (let b = 0; b <= B; b++) for (let a = 0; a < A; a++) {
      const t = b / B, an = (a / A) * Math.PI * 2, r = this.half * 1.42 + near + t * t * 190 + t * 40, x = Math.cos(an) * r, z = Math.sin(an) * r;
      P.push([this.cx + x, this.gy - 1 + H * Math.min(1, t * 1.7) * (0.12 + 1.05 * ridge(x * 0.013 + 7, z * 0.013 + 3)) * (0.75 + 0.5 * vn(x * 0.006 + 40, z * 0.006)), this.cz + z]);
    }
    const n = P.length, g = new THREE.BufferGeometry(), ix = []; for (let b = 0; b < B; b++) for (let a = 0; a < A; a++) { const e = (a + 1) % A, p = b * A + a, q = b * A + e, r = p + A, t = q + A; ix.push(p, q, r, q, t, r); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setIndex(ix); g.computeVertexNormals(); { const N = g.attributes.normal; if (N.getY(0) < 0) for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; }
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => col[i % 3]), 3)); g.setAttribute('aDat', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => [6, 0.5, this.gy, snow][i % 4]), 4));
    // 山坡上的樹林：挑比較緩、比較低的地方種（遠處用簡化的樹）
    const N = g.attributes.normal; for (let i = 0; i < (tree ? 1500 : 0); i++) { const b = 1 + Math.floor(this._r() * B * 0.5), a = Math.floor(this._r() * A), p = P[b * A + a], hh = p[1] - this.gy; if (N.getY(b * A + a) < 0.62 || hh > snow * 0.75 || vn(p[0] * 0.03, p[2] * 0.03) < 0.36) continue; this[tree === 'mix' && this._r() < 0.62 ? '_oak' : '_pine'](p[0] + (this._r() - 0.5) * 3, p[2] + (this._r() - 0.5) * 3, 1.1 + this._r() * 0.8, hh - 0.6, Math.hypot(p[0] - this.cx, p[2] - this.cz) > this.half * 1.42 + 45); }
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.group.add(m);
  }
  _mountain() {
    this._ring(6, 4.6, (x, z) => { if (this._r() < 0.8) this._pine(x + (this._r() - 0.5) * 5, z + (this._r() - 0.5) * 5, 1.2 + this._r() * 1.0); });
    this._ring(28, 5, (x, z) => { if (this._r() < 0.85) this._pine(x + (this._r() - 0.5) * 9, z + (this._r() - 0.5) * 9, 1.8 + this._r() * 1.4, 0, true); });
    this._ring(16, 5.5, (x, z) => { if (this._r() < 0.8) this._pine(x + (this._r() - 0.5) * 7, z + (this._r() - 0.5) * 7, 1.6 + this._r() * 1.3); });
    this._hills([0.30, 0.28, 0.26], 14, 95, 46, 'pine');
  }
  _forest() {
    this._ring(8, 6.5, (x, z) => { const s = 1.5 + this._r() * 0.9; if (this._r() < 0.66) this._oak(x + (this._r() - 0.5) * 5, z + (this._r() - 0.5) * 5, s); else this._pine(x, z, s); });
    this._ring(34, 7, (x, z) => { const s = 1.9 + this._r(); if (this._r() < 0.6) this._oak(x + (this._r() - 0.5) * 9, z + (this._r() - 0.5) * 9, s, 0, true); else this._pine(x, z, s, 0, true); });
    this._ring(20, 8, (x, z) => { const s = 1.9 + this._r() * 1.1; if (this._r() < 0.6) this._oak(x + (this._r() - 0.5) * 7, z + (this._r() - 0.5) * 7, s); else this._pine(x, z, s * 1.1); });
    this._hills([0.26, 0.23, 0.20], 24, 72, 90, 'mix');
  }
  _palm(x, z, h) { const g = 0.8 + this._r() * 0.4; this.T.push({ sp: 'palm', x, y: this.gy, z, s: h / 11, sy: 1, ry: this._r() * 6.3, c: [0.105 * g, 0.125 * g, 0.045 * g] }); }
  _desert() {
    const S = () => { const k = 0.85 + this._r() * 0.3; return [0.60 * k, 0.45 * k, 0.28 * k]; };
    const house = (x, z, a, w, h) => { this._p('box', x, 0, z, w, h, w * (0.8 + this._r() * 0.4), S(), { k: 5, ry: a }); if (this._r() < 0.5) this._p('box', x + (this._r() - 0.5) * 3, h, z + (this._r() - 0.5) * 3, w * 0.5, 3.4, w * 0.5, S(), { k: 5, ry: a }); if (this._r() < 0.22) { this._p('cyl', x, h, z, w * 0.62, 1.2, w * 0.62, S()); this._p('dome', x, h + 1.2, z, w * 0.6, w * 0.32, w * 0.6, [0.50, 0.46, 0.38]); } };
    this._ring(8, 11, (x, z, a) => { house(x + (this._r() - 0.5) * 2, z + (this._r() - 0.5) * 2, a, 8 + this._r() * 3, 10 + this._r() * 6); if (this._r() < 0.35) this._palm(x + 4, z + 3, 14 + this._r() * 5); });
    this._ring(24, 15, (x, z, a) => { if (this._r() < 0.85) house(x, z, a + this._r() * 0.2, 10 + this._r() * 5, 11 + this._r() * 10); });
    this._ring(27, 62, (x, z) => { const h = 27 + this._r() * 10; this._p('cyl', x, 0, z, 4, h * 0.7, 4, S()); this._p('cyl', x, h * 0.7, z, 5.4, 0.8, 5.4, S()); this._p('cyl', x, h * 0.7 + 0.8, z, 2.9, h * 0.25, 2.9, S()); this._p('dome', x, h * 0.95 + 0.8, z, 3.4, 2.6, 3.4, [0.12, 0.30, 0.30]); this._p('cone', x, h * 0.95 + 3.2, z, 0.5, 3, 0.5, [0.6, 0.45, 0.14]); });   // 宣禮塔
this._hills([0.46, 0.30, 0.19], 62, 50, 900);   // 遠處的乾燥岩山
  }
}
