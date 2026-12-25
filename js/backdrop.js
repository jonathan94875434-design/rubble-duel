import * as THREE from 'three';
import { ATM } from './atmos.js';
import { hash3 } from './util.js';

// 遠景：圍牆外面的世界（城市天際線、港口、山和樹林、沙漠小鎮）。純裝飾，走不到、打不到、也不投影。
// 全部用四種基本形狀（方塊、圓柱、圓錐、半球）拼，每種形狀一次畫完（InstancedMesh）→ 上千個零件只要 4 次繪圖。
// 牆面的窗戶、樓層線、亮著的燈是著色器用實際尺寸算出來的，不需要貼圖。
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
  if (aDat.x == 4.) { vec3 q = w.xyz * 1.1; w.xyz += vN * (sin(q.x * 1.7 + q.y) + sin(q.y * 2.1 + q.z * 1.3) + sin(q.z * 1.9 + q.x * .7)) * .11 * min(vSz.x, 6.) * .5; }   // 樹冠：推得凹凸不平
#else
  vSz = vec3(1.); vL = position; vN = normal; vec4 w = vec4(position, 1.);                      // 山是一整片網格，不是拼出來的
#endif
  vW = w.xyz;
  vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */`
uniform vec3 uSunDir, uSunCol, uSky, uGndC, uHor, uZen, uLamp; uniform float uLit, uTime;
varying vec3 vN, vNl, vW, vL, vSz, vCol; varying vec4 vDat;
#include <fog_pars_fragment>
float h3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1., 0., 0.)), f.x), mix(h3(i + vec3(0., 1., 0.)), h3(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(h3(i + vec3(0., 0., 1.)), h3(i + vec3(1., 0., 1.)), f.x), mix(h3(i + vec3(0., 1., 1.)), h3(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 n = normalize(vN), c = vCol, em = vec3(0.); float k = vDat.x, sd = vDat.y, spec = 0.;
  bool wall = abs(n.y) < .5; vec3 an = abs(vNl);
  vec3 V = normalize(vW - cameraPosition);
  vec2 dW = fwidth(vL.xy) + vec2(fwidth(vL.z), 0.);                                           // 微分要放在 if 外面：Windows（Direct3D）在分支裡算不準
  if (wall && (k == 1. || k == 2. || k == 5.)) {
    float u = (an.x > an.z ? vL.z : vL.x), hgt = vL.y + vSz.y * .5, wid = an.x > an.z ? vSz.z : vSz.x;
    vec2 cs = k == 2. ? vec2(2.0, 3.4) : k == 5. ? vec2(3.4, 3.2) : vec2(2.5, 3.2);           // 一格窗戶多寬多高（公尺）
    cs.x = wid / max(1., floor(wid / cs.x));
    vec2 g = vec2((u + wid * .5) / cs.x, hgt / cs.y), id = floor(g), f = fract(g);
    float face = an.x > an.z ? 1. : 0., r = h2(id + sd * 91. + face * 37.), r2 = h2(id * 1.7 + sd * 13. + face * 5.);
    float px = dW.x / cs.x + dW.y / cs.y, soft = clamp(px * 1.2, .02, .5);
    vec2 lo = k == 2. ? vec2(.05, .12) : k == 5. ? vec2(.36, .34) : vec2(.24, .20), hi = k == 2. ? vec2(.95, .92) : k == 5. ? vec2(.64, .72) : vec2(.76, .80);
    float win = smoothstep(lo.x - soft, lo.x + soft, f.x) * smoothstep(hi.x + soft, hi.x - soft, f.x) * smoothstep(lo.y - soft, lo.y + soft, f.y) * smoothstep(hi.y + soft, hi.y - soft, f.y);
    if (k == 5.) win *= step(.45, r2);
    if (hgt > vSz.y - cs.y * .35) win = 0.;
    c *= .86 + .22 * h2(floor(vec2(u * 1.3, hgt * 3.)) + sd * 7.) * (1. - clamp(px, 0., 1.)); // 磚塊的深淺
    if (k == 1.) c *= mix(1., .72, smoothstep(.93 - soft, .97, f.y));                          // 樓層之間的橫線
    vec3 R = reflect(V, n); vec3 rf = mix(uHor, uZen, smoothstep(0., .6, max(R.y, 0.)));       // 玻璃映天空
    rf += uSunCol * pow(max(dot(R, uSunDir), 0.), 60.) * 3.;
    vec3 gl = mix(vec3(.025, .03, .04), rf, k == 2. ? .55 : .22) * (.7 + .5 * r2);
    float on = step(1. - uLit * (.55 + .9 * h2(vec2(sd * 31., floor(id.y * .34)))), r) * step(.5, k);
    vec3 wc = mix(uLamp, vec3(1., .86, .62), r2 * .8) * (r2 > .93 ? vec3(.55, .8, 1.2) : vec3(1.));
    float curt = .55 + .45 * smoothstep(.2, .9, 1. - f.y + r2 * .4);                           // 窗簾、天花板燈：上亮下暗
    c = mix(c, gl * .5, win); spec = win; em = wc * on * win * curt * (.9 + 1.7 * r2 * r2);
    if (k == 2.) em *= .75;
    if (k == 1. && id.y < 1.) { em = uLamp * step(.35, r) * win * 1.6 * step(.01, uLit); }     // 一樓的店面
  } else if (k == 3.) { em = vCol * vDat.z * (vDat.w > 0. ? step(.5, fract(uTime * vDat.w + sd)) : 1.); c = vec3(0.); }
  else if (k == 4.) { c *= .42 + .75 * n3(vW * 2.3) + .55 * n3(vW * 6.1); c = mix(c, c * vec3(1.35, 1.2, .8), n3(vW * .5) * .7); n = normalize(n + (vec3(n3(vW * 4.), n3(vW * 4. + 9.), n3(vW * 4. + 17.)) - .5) * 1.5); }
  else if (k == 6.) {                                                                           // 山：岩石、坡上的草與樹、山頂的雪
    float a = n3(vW * .16) * .55 + n3(vW * .6) * .3 + n3(vW * 2.) * .15; c *= .55 + .85 * a;
    c = mix(c, vec3(.10, .13, .06) * (.5 + a), smoothstep(.62, .82, n.y + (a - .5) * .4) * smoothstep(vDat.w, vDat.w * .4, vL.y - vDat.z));
    c = mix(c, vec3(.80, .85, .92), smoothstep(.45, .62, n.y + (a - .5) * .7) * smoothstep(vDat.w * 1.05, vDat.w * 1.3, vL.y - vDat.z));
  }
  else c *= .85 + .25 * h2(floor(vW.xz * .7) + floor(vW.y * 1.1));
  float nl = max(dot(n, uSunDir), 0.);
  vec3 amb = mix(uGndC, uSky, n.y * .5 + .5);
  vec3 col = c * (uSunCol * nl * .95 + amb * (.45 + .55 * smoothstep(-2., 26., vW.y))) * .3183 * 3.;
  if (spec > 0.) col += mix(uHor, uZen, .5) * spec * .10;
  col += em * (1. - .25 * nl);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Backdrop {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group); this.key = '';
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Vector3() }, uSky: { value: new THREE.Vector3() }, uGndC: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uZen: { value: new THREE.Vector3() }, uLamp: { value: new THREE.Vector3() }, uLit: { value: 0 }, uTime: { value: 0 } },
      vertexShader: VERT, fragmentShader: FRAG, fog: true, side: THREE.DoubleSide,
    });
    this.geo = {
      box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14), cone: new THREE.ConeGeometry(0.5, 1, 9), dome: new THREE.SphereGeometry(0.5, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), blob: new THREE.IcosahedronGeometry(0.5, 4),
    };
  }

  // kind = 哪一種遠景；cx, cz, half = 地圖中心與半寬；gy = 地面高度；d = 天氣
  apply(kind, cx, cz, half, gy, d) {
    const u = this.mat.uniforms, V = (t, a, k = 1) => t.value.set(a[0] * k, a[1] * k, a[2] * k);
    u.uSunDir.value.fromArray(ATM.dir).setY(Math.max(ATM.dir[1], 0.3)).normalize();
    V(u.uSunCol, d.sunCol, d.sunI / 3.2); V(u.uSky, d.hemiSky, d.hemiI * 0.75); V(u.uGndC, d.hemiGnd, d.hemiI * 0.6); V(u.uHor, d.hor); V(u.uZen, d.mid); V(u.uLamp, d.lamp, 1.5); u.uLit.value = d.lit;
    const key = [kind, cx, cz, half, gy, d.lit > 0.15].join();
    if (key === this.key) return;
    this.key = key; this.clear();
    if (!BACKDROPS.includes(kind)) return;
    this.L = { box: [], cyl: [], cone: [], dome: [], blob: [] }; this.gy = gy; this.cx = cx; this.cz = cz; this.half = half; this.n = 0; this.glow = d.lit > 0.15;
    this['_' + kind]();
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
  clear() { for (const m of [...this.group.children]) { this.group.remove(m); m.geometry.dispose(); if (m.dispose) m.dispose(); } }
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
    const r = this._r(), glass = h > 34 && r < 0.45, P = [[0.42, 0.17, 0.11], [0.36, 0.14, 0.10], [0.46, 0.27, 0.18], [0.40, 0.34, 0.28], [0.30, 0.20, 0.17], [0.44, 0.36, 0.27]];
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
    const c = this._r() < 0.5 ? [0.55, 0.20, 0.07] : [0.10, 0.22, 0.42], ca = Math.cos(a), sa = Math.sin(a), at = (u, v) => [x + ca * u - sa * v, z + sa * u + ca * v], o = { ry: -a };
    for (const u of [-6, 6]) for (const v of [-7, 7]) { const [px, pz] = at(u * s, v * s); this._p('box', px, 0, pz, 1.1 * s, 26 * s, 1.1 * s, c, o); }
    for (const v of [-7, 7]) { const [px, pz] = at(0, v * s); this._p('box', px, 9 * s, pz, 13 * s, 1 * s, 0.9 * s, c, o); this._p('box', px, 25 * s, pz, 13 * s, 1.3 * s, 1 * s, c, o); }
    { const [px, pz] = at(-8 * s, 0); this._p('box', px, 26 * s, pz, 46 * s, 1.5 * s, 2.4 * s, c, o); this._p('box', x, 27 * s, z, 1.2 * s, 11 * s, 1.2 * s, c, o); }
    { const [px, pz] = at(3 * s, 0); this._p('box', px, 27.5 * s, pz, 6 * s, 3 * s, 4 * s, [0.5, 0.5, 0.5], o); }
    for (const u of [-30, -14, 6]) { const [px, pz] = at(u * s, 0); this._p('box', px, 25.3 * s, pz, 0.9, 0.5, 0.9, [1.0, 0.72, 0.4], { k: 3, e: this.glow ? 7 : 0.6 }); }
    this._p('box', x, 38 * s, z, 0.7, 0.7, 0.7, [1, 0.1, 0.05], { k: 3, e: 5, bl: 0.45 });
  }
  _harbor() {
    const C = [[0.50, 0.09, 0.07], [0.08, 0.20, 0.44], [0.58, 0.38, 0.06], [0.10, 0.30, 0.22], [0.42, 0.42, 0.42]];
    this._ring(9, 13.5, (x, z, a) => { const n = 3 + Math.floor(this._r() * 4); for (let i = 0; i < n; i++) this._p('box', x + (this._r() - 0.5) * 0.4, i * 2.6, z, 2.5, 2.55, 12.2, C[Math.floor(this._r() * 5)], { ry: -a }); if (this._r() < 0.6) for (let i = 0; i < n - 1; i++) { const u = 2.7; this._p('box', x + Math.cos(a) * u, i * 2.6, z + Math.sin(a) * u, 2.5, 2.55, 12.2, C[Math.floor(this._r() * 5)], { ry: -a }); } });
    this._ring(30, 34, (x, z, a) => { if (this._r() < 0.75) this._crane(x, z, a, 0.85 + this._r() * 0.35); });
    this._ring(24, 46, (x, z) => { this._p('cyl', x, 0, z, 0.5, 22, 0.5, [0.2, 0.2, 0.22]); for (const k of [-1, 1]) this._p('box', x + k * 0.9, 21.5, z, 1.2, 0.6, 1.2, [1.0, 0.70, 0.36], { k: 3, e: this.glow ? 9 : 0.6 }); });
    this._ring(58, 34, (x, z, a) => { if (this._r() < 0.6) this._p('box', x, 0, z, 26, 11 + this._r() * 6, 30, [0.26, 0.27, 0.29], { k: 1, ry: a }); });
    this._ring(100, 30, (x, z, a) => { if (this._r() < 0.8) this._tower(x, z, 18 + this._r() * 8, 18 + this._r() * 8, 26 + this._r() * 60, a); });
  }

  _pine(x, z, s, y = 0) {
    const g = 0.75 + this._r() * 0.5, c = [0.055 * g, 0.105 * g, 0.05 * g], ry = this._r() * 6;
    this._p('cyl', x, y, z, 0.5 * s, 2.4 * s, 0.5 * s, [0.12, 0.08, 0.05]);
    for (let i = 0; i < 4; i++) this._p('cone', x, y + (1.6 + i * 1.9) * s, z, (5 - i * 1.05) * s, 3.6 * s, (5 - i * 1.05) * s, c, { k: 4, ry: ry + i });
  }
  _oak(x, z, s) {                                                              // 秋天的闊葉樹：幾團疊在一起
    const P = [[0.42, 0.15, 0.03], [0.46, 0.25, 0.04], [0.34, 0.10, 0.03], [0.22, 0.20, 0.05]], c = P[Math.floor(this._r() * 4)];
    this._p('cyl', x, 0, z, 0.8 * s, 6 * s, 0.8 * s, [0.12, 0.08, 0.055]);
    for (let i = 0; i < 7; i++) { const a = i * 1.05, r = i ? 2.2 * s : 0, w = (4.6 + this._r() * 2) * s; this._p('blob', x + Math.cos(a) * r, (3.6 + this._r() * 2.4 + (i ? 0 : 2.2)) * s, z + Math.sin(a) * r, w, w * 0.8, w, c.map((v) => v * (0.7 + this._r() * 0.6)), { k: 4, ry: a }); }
  }
  // 連綿的山：以地圖為中心的一圈網格，越遠越高；高度是「稜線雜訊」，所以有山脊和山谷。near = 山腳離圍牆多遠、H = 最高多高
  _hills(col, near, H, snow) {
    const A = 200, B = 16, pos = [], nor = [], c = [], dat = [], P = [];
    const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => hash3(a, b, 31); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
    const ridge = (x, y) => { let s = 0, a = 0.55, k = 1; for (let o = 0; o < 4; o++) { const n = 1 - Math.abs(vn(x * k, y * k) * 2 - 1); s += a * n * n; k *= 2.1; a *= 0.48; } return s; };
    for (let b = 0; b <= B; b++) for (let a = 0; a < A; a++) {
      const t = b / B, an = (a / A) * Math.PI * 2, r = this.half * 1.42 + near + t * t * 190 + t * 40, x = Math.cos(an) * r, z = Math.sin(an) * r;
      P.push([this.cx + x, this.gy - 1 + H * Math.min(1, t * 1.7) * (0.12 + 1.05 * ridge(x * 0.013 + 7, z * 0.013 + 3)) * (0.75 + 0.5 * vn(x * 0.006 + 40, z * 0.006)), this.cz + z]);
    }
    const u = new THREE.Vector3(), v = new THREE.Vector3(), tri = (p, q, r) => { u.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); v.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]); u.cross(v).normalize(); if (u.y < 0) u.negate(); for (const o of [p, q, r]) { pos.push(o[0], o[1], o[2]); nor.push(u.x, u.y, u.z); c.push(col[0], col[1], col[2]); dat.push(6, 0.5, this.gy, snow); } };
    for (let b = 0; b < B; b++) for (let a = 0; a < A; a++) { const n = (a + 1) % A, p = P[b * A + a], q = P[b * A + n], r = P[(b + 1) * A + a], s = P[(b + 1) * A + n]; tri(p, r, q); tri(q, r, s); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aDat', new THREE.Float32BufferAttribute(dat, 4));
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.group.add(m);
  }
  _mountain() {
    this._ring(7, 7, (x, z) => { if (this._r() < 0.8) this._pine(x + (this._r() - 0.5) * 5, z + (this._r() - 0.5) * 5, 1.2 + this._r() * 1.0); });
    this._ring(17, 8, (x, z) => { if (this._r() < 0.75) this._pine(x + (this._r() - 0.5) * 7, z + (this._r() - 0.5) * 7, 1.6 + this._r() * 1.3); });
    this._hills([0.30, 0.28, 0.26], 14, 95, 46);
  }
  _forest() {
    this._ring(8, 9, (x, z) => { const s = 1.5 + this._r() * 0.9; if (this._r() < 0.66) this._oak(x + (this._r() - 0.5) * 5, z + (this._r() - 0.5) * 5, s); else this._pine(x, z, s); });
    this._ring(20, 10, (x, z) => { const s = 1.9 + this._r() * 1.1; if (this._r() < 0.6) this._oak(x + (this._r() - 0.5) * 7, z + (this._r() - 0.5) * 7, s); else this._pine(x, z, s * 1.1); });
    this._hills([0.26, 0.23, 0.20], 24, 72, 90);
  }
  _palm(x, z, h) {
    this._p('cyl', x, 0, z, 0.45, h, 0.45, [0.26, 0.18, 0.10]);
    for (let i = 0; i < 9; i++) { const a = i * 0.698 + this._r(), l = 3.6; this._p('box', x + Math.cos(a) * l * 0.46, h - 0.35, z + Math.sin(a) * l * 0.46, l, 0.07, 0.7, [0.13, 0.18, 0.05], { ry: -a, rz: -0.42 - this._r() * 0.25 }); }
  }
  _desert() {
    const S = () => { const k = 0.85 + this._r() * 0.3; return [0.60 * k, 0.45 * k, 0.28 * k]; };
    const house = (x, z, a, w, h) => { this._p('box', x, 0, z, w, h, w * (0.8 + this._r() * 0.4), S(), { k: 5, ry: a }); if (this._r() < 0.5) this._p('box', x + (this._r() - 0.5) * 3, h, z + (this._r() - 0.5) * 3, w * 0.5, 3.4, w * 0.5, S(), { k: 5, ry: a }); if (this._r() < 0.22) { this._p('cyl', x, h, z, w * 0.62, 1.2, w * 0.62, S()); this._p('dome', x, h + 1.2, z, w * 0.6, w * 0.32, w * 0.6, [0.50, 0.46, 0.38]); } };
    this._ring(8, 11, (x, z, a) => { house(x + (this._r() - 0.5) * 2, z + (this._r() - 0.5) * 2, a, 8 + this._r() * 3, 10 + this._r() * 6); if (this._r() < 0.35) this._palm(x + 4, z + 3, 14 + this._r() * 5); });
    this._ring(24, 15, (x, z, a) => { if (this._r() < 0.85) house(x, z, a + this._r() * 0.2, 10 + this._r() * 5, 11 + this._r() * 10); });
    this._ring(27, 62, (x, z) => { const h = 27 + this._r() * 10; this._p('cyl', x, 0, z, 4, h * 0.7, 4, S()); this._p('cyl', x, h * 0.7, z, 5.4, 0.8, 5.4, S()); this._p('cyl', x, h * 0.7 + 0.8, z, 2.9, h * 0.25, 2.9, S()); this._p('dome', x, h * 0.95 + 0.8, z, 3.4, 2.6, 3.4, [0.12, 0.30, 0.30]); this._p('cone', x, h * 0.95 + 3.2, z, 0.5, 3, 0.5, [0.6, 0.45, 0.14]); });   // 宣禮塔
    this._ring(110, 58, (x, z, a) => { if (this._r() < 0.75) { const h = 26 + this._r() * 26, w = 40 + this._r() * 34, c = [0.42, 0.25, 0.15]; this._p('box', x, -2, z, w, h * 0.7, w * 0.6, c, { ry: a + this._r() }); this._p('box', x, h * 0.68, z, w * 0.8, h * 0.32, w * 0.45, c.map((v) => v * 1.15), { ry: a + this._r() }); } });   // 平頂山
  }
}
