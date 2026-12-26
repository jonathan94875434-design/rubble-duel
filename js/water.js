import * as THREE from 'three';
import { BS } from './config.js';
import { SKY_GLSL, SKY_KEYS } from './env.js';
import './atmos.js';

// 水：河、小溪、池塘、水坑裡的水面，還有瀑布。水面高度、流向存在 world.wl／wf（maps.js 蓋地圖時填），地形被炸開時水會流進去。
// 水面 = 順著水流捲動的波紋 + 反射（天空照片、上一格畫面裡的東西）+ 看得到河床的透明度（越深越濃）+ 岸邊、石頭旁邊、瀑布底下的白沫。
// 只是畫面；走在水裡變慢是 player.js 看 world.wade() 決定的。

// 可以無縫重複的波紋：rg = 斜率、b = 高度（白沫用）
let _wave = null;
function waveTex() {
  if (_wave) return _wave; const N = 256, H = new Float32Array(N * N), G = (s, n) => { const g = new Float32Array(n * n); let k = s; for (let i = 0; i < g.length; i++) { k = (k * 16807) % 2147483647; g[i] = k / 2147483647; } return g; };
  for (const [n, a] of [[7, 1], [15, 0.62], [31, 0.36], [63, 0.17], [127, 0.07]]) { const g = G(n * 91 + 7, n); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x / N) * n, v = (y / N) * n, i = u | 0, j = v | 0; let p = u - i, q = v - j; p = p * p * (3 - 2 * p); q = q * q * (3 - 2 * q); const A = g[i + j * n], B = g[((i + 1) % n) + j * n], C = g[i + ((j + 1) % n) * n], D = g[((i + 1) % n) + ((j + 1) % n) * n], h = (A + (B - A) * p) * (1 - q) + (C + (D - C) * p) * q; H[x + y * N] += (1 - Math.abs(h * 2 - 1)) * a; } }
  const o = new Uint8Array(N * N * 4), at = (x, y) => H[((x + N) % N) + ((y + N) % N) * N];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (x + y * N) * 4; o[i] = 128 + Math.max(-127, Math.min(127, (at(x + 1, y) - at(x - 1, y)) * 420)); o[i + 1] = 128 + Math.max(-127, Math.min(127, (at(x, y + 1) - at(x, y - 1)) * 420)); o[i + 2] = Math.min(255, at(x, y) * 118); o[i + 3] = 255; }
  const t = _wave = new THREE.DataTexture(o, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

const VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec3 vW; uniform float uTime;
#if FALL
attribute vec4 aF; varying vec4 vF;                         // aF = 橫的位置（公尺）、離頂端多遠（公尺）、總高、離兩側邊緣多近（0 中間、1 邊）
#endif
void main() {
  vec3 transformed = position; vec3 objectNormal = vec3(0., 1., 0.); vec3 transformedNormal = normalMatrix * objectNormal;
#if FALL
  vF = aF; float w = aF.y / aF.z; transformed.xz += (sin(uTime * 3.1 + aF.x * 2.3 + aF.y * 1.7) + sin(uTime * 5.3 + aF.x * 4.1 - aF.y * 2.9) * .5) * .05 * w;
#else
  transformed.y += (sin(position.x * 1.9 + uTime * 1.7) + sin(position.z * 2.3 - uTime * 1.3 + position.x)) * .008;
#endif
  vec4 worldPosition = modelMatrix * vec4(transformed, 1.); vW = worldPosition.xyz; vec4 mvPosition = viewMatrix * worldPosition; gl_Position = projectionMatrix * mvPosition;
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`;
const FRAG = /* glsl */`
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec3 vW; uniform float uTime, uRain, uSSR, uFlash; uniform sampler2D tInfo, tWave, tPrev, tPrevZ; uniform mat4 uPrevVP; uniform vec2 uSize; uniform vec4 uRip[8]; uniform vec4 uFalls[4]; uniform vec3 uSunDir, uSunCol, uSky, uGndC, uDeep;
${SKY_GLSL}
float wh(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 rainRip(vec2 p) { vec2 s = vec2(0.); for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 2.6 : 4.1) + float(k) * 7.3, c = floor(q), f = fract(q) - .5; float r = wh(c + float(k) * 17.), t = fract(uTime * (.9 + r * .5) + r * 9.); vec2 o = (vec2(wh(c + 3.), wh(c + 5.)) - .5) * .5, d = f - o; float l = length(d), w = l - t * .45; s += d / max(l, .01) * sin(w * 60.) * smoothstep(.07, 0., abs(w)) * (1. - t) * smoothstep(.5, .35, max(abs(f.x), abs(f.y))); } return s; }
#if FALL
varying vec4 vF;
#endif
void main() {
  vec3 rel = vW - cameraPosition; float dist = length(rel); vec3 vd = rel / dist; float sh = getShadowMask(); vec3 sun = uSunCol * sh; vec3 lit = sun * max(uSunDir.y, .1) + uSky + uFlash; vec3 col; float a;
#if FALL
  // 瀑布：一條一條往下掉的水絲，越往下越白越散
  float k = clamp(vF.y / vF.z, 0., 1.), v = pow(max(vF.y, 0.), .82) - uTime * 2.7; vec3 n1 = texture2D(tWave, vec2(vF.x * .42, v * .060)).rgb, n2 = texture2D(tWave, vec2(vF.x * 1.15 + .4, v * .13 + .3)).rgb, n3 = texture2D(tWave, vec2(vF.x * .16 + .7, v * .035)).rgb;
  float s = n1.b * .55 + n2.b * .35 + n3.b * .45, st = smoothstep(.40, .95, s + k * .16), tr = pow(max(dot(vd, uSunDir), 0.), 4.), sp = pow(max(dot(normalize(vec3(n2.r - .5, .6, n2.g - .5)), normalize(uSunDir - vd)), 0.), 24.);
  col = mix(vec3(.10, .17, .175), vec3(.80, .86, .90), st * st * .9 + .05) * (lit * .50 + sun * tr * .7) + sun * sp * .22 * st;
  a = clamp(.16 + .95 * st, 0., 1.) * smoothstep(1.02, .72, vF.w + (n1.b - .5) * .55) * smoothstep(.0, .12, vF.y + .05);
#else
  vec4 I = texture2D(tInfo, vW.xz / uSize); float dep = I.r * 2.5, shore = I.g * 2.5; vec2 fl = (I.ba * 2. - 1.) * 1.5; float sp = length(fl);
  // 順著水流捲動：兩份錯開半拍的波紋互相融接，才不會越捲越歪
  float ph = uTime * .42, p0 = fract(ph), p1 = fract(ph + .5), bl = abs(p0 * 2. - 1.); vec2 u0 = vW.xz - fl * p0 * 1.9, u1 = vW.xz - fl * p1 * 1.9 + 3.7;
  vec3 A = mix(texture2D(tWave, u0 * .34).rgb, texture2D(tWave, u1 * .34).rgb, bl), B = mix(texture2D(tWave, u0 * .93 + .3).rgb, texture2D(tWave, u1 * .93 + .3).rgb, bl), C = texture2D(tWave, vW.xz * .13 + uTime * vec2(.011, .017)).rgb;
  vec2 g = (A.rg - .502) * .85 + (B.rg - .502) * .55 + (C.rg - .502) * .5; g *= (.22 + .62 * min(sp, 1.4)) * mix(1., .35, smoothstep(8., 45., dist));
  float fb = 0.; for (int i = 0; i < 4; i++) if (uFalls[i].z > 0.) { vec2 d = vW.xz - uFalls[i].xy; float l = length(d); fb = max(fb, smoothstep(uFalls[i].z * 1.35, uFalls[i].z * .2, l)); g += d / max(l, .1) * sin(l * 9. - uTime * 11.) * .16 * smoothstep(uFalls[i].z * 2.4, .4, l); }
  float rf = smoothstep(30., 9., dist); if (uRain > 0. && rf > 0.) g += rainRip(vW.xz) * uRain * .34 * rf;
  for (int i = 0; i < 8; i++) { vec4 R = uRip[i]; if (R.z > 2.6) continue; vec2 d = vW.xz - R.xy - fl * R.z * .5; float l = length(d), w = l - R.z * 1.5; g += d / max(l, .02) * sin(w * 21.) * exp(-abs(w) * 4.) * exp(-R.z * 1.5) * R.w * .5 / (1. + l); }
  vec3 N = normalize(vec3(-g.x, 1., -g.y)); float nv = clamp(dot(N, -vd), 0.02, 1.), F = .02 + .98 * pow(1. - nv, 5.); vec3 rd = reflect(vd, N); rd.y = abs(rd.y) + .02;
  vec3 sky = skyAt(rd); if (uPhoto < .5) sky *= .8; vec3 refl = mix(uGndC * .5 + uSky * .25, sky, smoothstep(.0, .22, rd.y)) + uFlash;                 // 低角度的反射多半是岸邊的樹和岩壁，不是天空
  if (uSSR > .75 && dist < 60.) {
    float t = .3 * (.6 + .8 * wh(gl_FragCoord.xy)), dt = .4 + dist * .02;
    for (int i = 0; i < 20; i++) { vec4 c = uPrevVP * vec4(vW + rd * t, 1.); vec2 uv = c.xy / c.w * .5 + .5; if (c.w < .05 || uv.x < 0. || uv.x > 1. || uv.y > 1. || uv.y < 0.) break; float z = textureLod(tPrevZ, uv, 0.).g, dz = c.w - z; if (dz > 0. && dz < dt * 1.7 + .3) { vec2 e = smoothstep(vec2(0.), vec2(.10), uv) * smoothstep(vec2(1.), vec2(.90), uv); refl = mix(refl, min(textureLod(tPrev, uv, 0.).rgb, vec3(12.)), e.x * e.y); break; } t += dt; dt *= 1.17; }
  }
  refl += uSunCol * sh * min(pow(max(dot(rd, uSunDir), 0.), 1400.) * 30., 9.);                                                                                  // 太陽的反光
  float path = dep / clamp(-vd.y, .22, 1.), T = exp(-path * .95); vec3 body = uDeep * lit * (1. + .5 * pow(max(dot(vd, uSunDir), 0.), 3.));
  // 白沫：岸邊、石頭旁、水流急的地方、瀑布底下
  float fn = A.b * .55 + B.b * .55, edge = smoothstep(.55, .0, shore) * (.35 + .65 * min(sp, 1.)); float foam = smoothstep(.72, .98, fn + edge * .55 + fb * .4) * clamp(edge * 1.6 + fb * 1.8 + max(sp - .9, 0.) * .5, 0., 1.);
  a = 1. - T * (1. - F); col = refl * F + body * (1. - T) * (1. - F); float ea = smoothstep(.0, .05, dep); a *= mix(.0, 1., ea); col *= ea;
  col = mix(col, vec3(.86, .92, .94) * lit * .62, foam * .85); a = mix(a, 1., foam * .85); col /= max(a, .001);
#endif
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;

export class WaterView {
  constructor(scene, world, env) {
    this.world = world; this.env = env; this.group = new THREE.Group(); scene.add(this.group); this.rev = -1; this.wsig = ''; const W = world.U, L = env.lit, E = env.u;
    this.own = { tInfo: { value: null }, tWave: { value: waveTex() }, uSize: { value: new THREE.Vector2(1, 1) }, uFalls: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uDeep: { value: new THREE.Vector3(0.022, 0.058, 0.046) }, uFlash: { value: 0 } };
    const mk = (fall) => { const m = new THREE.ShaderMaterial({ defines: { FALL: fall }, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]), vertexShader: VERT, fragmentShader: FRAG, lights: true, fog: true, transparent: true, premultipliedAlpha: true, depthWrite: !fall, side: fall ? THREE.DoubleSide : THREE.FrontSide });
      for (const k of ['uTime', 'uRain', 'uSSR', 'tPrev', 'tPrevZ', 'uPrevVP', 'uRip']) m.uniforms[k] = W[k]; for (const k of ['uSunDir', 'uSunCol', 'uSky', 'uGndC']) m.uniforms[k] = L[k]; for (const k of [...SKY_KEYS, 'uHor', 'uZen']) m.uniforms[k] = E[k]; Object.assign(m.uniforms, this.own); return m; };
    this.mat = mk(0); this.fmat = mk(1);
  }
  clear() { for (const m of [...this.group.children]) { this.group.remove(m); m.geometry.dispose(); } }

  _build() {
    const w = this.world, { X, Z, wl, wf } = w; this.clear(); if (!w.hasWater) return;
    const n = X * Z, fl = new Float32Array(n), D = new Float32Array(n).fill(99), wet = new Uint8Array(n); for (let i = 0; i < n; i++) if (wl[i] > 0) { fl[i] = w.floorAt(i % X, (i / X) | 0); if (fl[i] < wl[i] - 0.02) wet[i] = 1; }
    for (let i = 0; i < n; i++) if (!wet[i]) D[i] = 0;
    const P = (i, j, c) => { if (D[j] + c < D[i]) D[i] = D[j] + c; };
    for (let z = 1; z < Z - 1; z++) for (let x = 1; x < X - 1; x++) { const i = x + z * X; P(i, i - 1, 1); P(i, i - X, 1); P(i, i - X - 1, 1.41); P(i, i - X + 1, 1.41); }
    for (let z = Z - 2; z > 0; z--) for (let x = X - 2; x > 0; x--) { const i = x + z * X; P(i, i + 1, 1); P(i, i + X, 1); P(i, i + X + 1, 1.41); P(i, i + X - 1, 1.41); }
    const t = this.own.tInfo.value, im = new Uint8Array(n * 4); if (t) t.dispose();
    const q = (v) => Math.max(0, Math.min(255, Math.round((v / 1.5) * 127.5 + 127.5)));
    for (let i = 0; i < n; i++) { im[i * 4] = wet[i] ? Math.min(255, ((wl[i] - fl[i]) / 2.5) * 255) : 0; im[i * 4 + 1] = Math.min(255, ((D[i] * BS) / 2.5) * 255); im[i * 4 + 2] = q(wf[i * 2]); im[i * 4 + 3] = q(wf[i * 2 + 1]); }
    const T = this.own.tInfo.value = new THREE.DataTexture(im, X, Z, THREE.RGBAFormat); T.magFilter = T.minFilter = THREE.LinearFilter; T.needsUpdate = true; this.own.uSize.value.set(X * BS, Z * BS);
    // 水面：有水的格子，再往岸邊多蓋一格（藏在土裡，岸邊圓角的地方才不會露出空隙）
    const pos = [], idx = [], fp = [], fa = [], fi = [];
    for (let z = 1; z < Z - 1; z++) for (let x = 1; x < X - 1; x++) {
      const i = x + z * X; let L = wet[i] ? wl[i] : 0; if (!L) { for (const j of [i - 1, i + 1, i - X, i + X, i - X - 1, i - X + 1, i + X - 1, i + X + 1]) if (wet[j] && wl[j] > L) L = wl[j]; if (!L || w.floorAt(x, z) < L) continue; }
      const k = pos.length / 3, x0 = x * BS, z0 = z * BS; pos.push(x0, L, z0, x0, L, z0 + BS, x0 + BS, L, z0 + BS, x0 + BS, L, z0); idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      if (wet[i]) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {                             // 小溪落到河裡的小瀑布
        const j = i + dx + dz * X; if (!wet[j] || wl[j] > L - 0.2) continue; const H = L - wl[j], ax = x0 + (dx > 0 ? BS : 0), az = z0 + (dz > 0 ? BS : 0), S = 5, b = fp.length / 3;
        for (let s = 0; s <= S; s++) for (const e of [0, 1]) { const f = s / S, o = 0.02 + 0.26 * Math.sqrt(f), px = ax + (dx ? dx * o : e * BS), pz = az + (dz ? dz * o : e * BS); fp.push(px, L + 0.01 - H * f * f - (H * 0.02) * f, pz); fa.push(dx ? pz : px, f * H, H, 0.45); }
        for (let s = 0; s < S; s++) { const a = b + s * 2; fi.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
      }
    }
    for (const f of w.falls) {                                                                             // 大瀑布：從岩壁頂上彎出來再往下掉，前後三層
      const H = f.y1 - f.y0, nx = -f.dz, nz = f.dx, R = 26, C = 14;
      for (let l = 0; l < 3; l++) { const b = fp.length / 3, ww = f.w * (1 - l * 0.16); for (let r = 0; r <= R; r++) for (let c = 0; c <= C; c++) { const v = r / R, u = c / C - 0.5, o = (l * 0.16 + 0.10) + 1.15 * Math.pow(v, 0.55) * (1 - 0.35 * Math.abs(u)) + 0.12 * Math.sin(u * 17 + l * 2), y = f.y1 - H * Math.pow(v, 1.35) - u * u * 0.6 * (1 - v), wv = ww * (0.62 + 0.42 * v); fp.push(f.x + f.dx * o + nx * u * wv, y, f.z + f.dz * o + nz * u * wv); fa.push(u * wv + l * 3.3, f.y1 - y + 0.2, H + 0.2, Math.abs(u) * 2); } for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const a = b + r * (C + 1) + c; fi.push(a, a + 1, a + C + 1, a + C + 1, a + 1, a + C + 2); } }
    }
    const add = (p, ix, m, at) => { if (!ix.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (at) g.setAttribute('aF', new THREE.Float32BufferAttribute(at, 4)); g.setIndex(ix); const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; me.renderOrder = at ? 2 : 1; this.group.add(me); };
    add(pos, idx, this.mat); add(fp, fi, this.fmat, fa);
    this.own.uFalls.value.forEach((u, i) => { const f = w.falls[i]; if (f) u.set(f.x + f.dx * 1.4, f.z + f.dz * 1.4, f.w * 0.62, 0); else u.set(0, 0, 0, 0); });
  }
  update(dt = 0, fx = null, cam = null) { const w = this.world; if (fx && w.falls.length) { this.mt = (this.mt || 0) + dt; if (this.mt > 0.07) { this.mt = 0; for (const f of w.falls) if (Math.hypot(f.x - cam.position.x, f.z - cam.position.z) < 48) fx.mist(f.x + f.dx * 1.5, f.y0, f.z + f.dz * 1.5, f.w); } }
    if (this.rev === w.rev && this.sz === w.sizeRev) return; if (this.map !== w.mapId || this.sz !== w.sizeRev || w.wDirty || w.revReset !== this.rr) { this.map = w.mapId; this.sz = w.sizeRev; this.rr = w.revReset; w.wDirty = false; this._build(); } this.rev = w.rev; }
}
