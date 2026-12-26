import * as THREE from 'three';
import { BS } from './config.js';
import { Flora } from './flora.js';
import { rnd, noise } from './terrain.js';
import './atmos.js';

// 場內的大自然：樹（樹幹有碰撞、打斷會倒）、花、蕨類、蘑菇、睡蓮、水邊的蘆葦，還有鳥、蝴蝶、蜻蜓、螢火蟲、河裡的魚。
// 樹的位置由 maps.js 決定（world.trees），其他東西由地形自動長出來（同一張地圖兩邊長得一樣）。
// 花草最高 25 公分、蘆葦露出水面不到半公尺，擋不住人；動物都只是畫面，不會透露誰在哪裡。
const LOG = 21, GRASS = 15;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// 小植物的幾何：每個頂點有顏色和「離根部多高」（風吹的時候上面晃得多）
class Geo {
  constructor() { this.p = []; this.c = []; this.n = []; this.i = []; }
  v(x, y, z, c, n = [0, 1, 0]) { this.p.push(x, y, z); this.c.push(...c); this.n.push(...n); return this.p.length / 3 - 1; }
  blade(x, z, h, w, a, lean, c0, c1) { const dx = Math.cos(a), dz = Math.sin(a), px = -dz * w, pz = dx * w, n = [dx * 0.3, 1, dz * 0.3], A = this.v(x - px, 0, z - pz, c0, n), B = this.v(x + px, 0, z + pz, c0, n), k = 0.55, C = this.v(x - px * 0.8 + dx * lean * k * k, h * k, z - pz * 0.8 + dz * lean * k * k, c1, n), D = this.v(x + px * 0.8 + dx * lean * k * k, h * k, z + pz * 0.8 + dz * lean * k * k, c1, n), E = this.v(x + dx * lean, h, z + dz * lean, c1, n); this.i.push(A, B, C, C, B, D, C, D, E); }
  disc(x, y, z, r, seg, c, c2, up = 0, notch = 0) { const o = this.v(x, y, z, c2); let q = -1; for (let i = 0; i <= seg; i++) { const a = notch + (i / seg) * (6.283 - notch * 2), v = this.v(x + Math.cos(a) * r, y + up, z + Math.sin(a) * r, c); if (q >= 0) this.i.push(o, v, q); q = v; } }
  petals(x, y, z, r, n, w, up, c, c2) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, b = a + w, d = a - w, o = this.v(x, y, z, c2), A = this.v(x + Math.cos(d) * r * 0.6, y + up * 0.6, z + Math.sin(d) * r * 0.6, c), B = this.v(x + Math.cos(b) * r * 0.6, y + up * 0.6, z + Math.sin(b) * r * 0.6, c), T = this.v(x + Math.cos(a) * r, y + up, z + Math.sin(a) * r, c); this.i.push(o, B, A, A, B, T); } }
  tube(x, y0, y1, z, r0, r1, c, seg = 5) { const s = this.p.length / 3; for (let i = 0; i <= seg; i++) { const a = (i / seg) * 6.283, n = [Math.cos(a), 0.3, Math.sin(a)]; this.v(x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0, c, n); this.v(x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1, c, n); } for (let i = 0; i < seg; i++) { const q = s + i * 2; this.i.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } }
  done() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setIndex(this.i); return g; }
}
const G0 = [0.05, 0.11, 0.02], G1 = [0.14, 0.27, 0.05], W1 = [1, 1, 1], YE = [0.85, 0.55, 0.05];
const PLANT = {
  // 花：一叢 4 朵，花瓣的顏色由每一叢自己決定（白 = 會被染色）
  flower: () => { const g = new Geo(); for (const [x, z, h, r] of [[0, 0, 0.21, 0.034], [0.09, 0.05, 0.16, 0.028], [-0.07, 0.08, 0.18, 0.030], [0.02, -0.10, 0.13, 0.026]]) { g.blade(x, z, h, 0.004, x * 9 + z * 5, 0.012, G0, G1); g.petals(x + 0.01, h, z, r, 6, 0.42, 0.007, W1, YE); g.disc(x + 0.01, h + 0.006, z, r * 0.28, 5, YE, YE); g.blade(x, z, h * 0.6, 0.012, z * 30 + 1, 0.05, G0, G1); } return g.done(); },
  fern: () => { const g = new Geo(); for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.2; for (let k = 1; k < 8; k++) { const t = k / 8, r = 0.27 * t, y = 0.20 * Math.sin(t * 2.3) + 0.01, x = Math.cos(a) * r, z = Math.sin(a) * r, l = 0.062 * Math.sin(t * 2.9 + 0.25); for (const s of [-1, 1]) { const b = a + s * 1.15, A = g.v(x, y, z, G0), B = g.v(x + Math.cos(a) * 0.026, y + 0.004, z + Math.sin(a) * 0.026, G0), C = g.v(x + Math.cos(b) * l, y - 0.012, z + Math.sin(b) * l, G1); g.i.push(A, B, C); } } } return g.done(); },
  mushroom: () => { const g = new Geo(), S = [0.72, 0.66, 0.55]; for (const [x, z, h, r] of [[0, 0, 0.085, 0.048], [0.07, 0.03, 0.055, 0.032], [-0.04, 0.06, 0.045, 0.026]]) { g.tube(x, 0, h, z, r * 0.3, r * 0.22, S); const n = 9, rows = [[1, 0], [0.86, 0.35], [0.5, 0.62], [0.001, 0.72]]; let pr = null; for (const [q, y] of rows) { const cur = []; for (let i = 0; i <= n; i++) { const a = (i / n) * 6.283, sp = rnd(i, y * 99, 3) < 0.2 && q < 0.95 ? [1, 1, 1] : W1; cur.push(g.v(x + Math.cos(a) * r * q, h + y * r, z + Math.sin(a) * r * q, sp, [Math.cos(a) * q, 0.7, Math.sin(a) * q])); } if (pr) for (let i = 0; i < n; i++) g.i.push(pr[i], cur[i], pr[i + 1], pr[i + 1], cur[i], cur[i + 1]); pr = cur; } } return g.done(); },
  reed: () => { const g = new Geo(), B = [0.17, 0.09, 0.04]; for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 0.17 * Math.sqrt(i / 15), h = 0.62 + 0.42 * rnd(i, 2, 5); g.blade(Math.cos(a) * r, Math.sin(a) * r, h, 0.009, a, 0.05 + 0.16 * rnd(i, 3, 5), [0.07, 0.11, 0.03], [0.24, 0.31, 0.09]); } for (const [x, z, h] of [[0.03, 0.02, 1.08], [-0.08, 0.06, 0.98], [0.07, -0.07, 0.92]]) { g.tube(x, 0, h, z, 0.004, 0.003, [0.18, 0.22, 0.07], 4); g.tube(x, h - 0.13, h, z, 0.015, 0.013, B, 6); } return g.done(); },
  lily: () => { const g = new Geo(); for (const [x, z, r] of [[0, 0, 0.17], [0.30, 0.10, 0.13], [-0.16, 0.27, 0.145], [0.12, -0.29, 0.11]]) g.disc(x, 0.012, z, r, 14, [0.07, 0.19, 0.05], [0.13, 0.28, 0.07], 0.006, 0.22 + x); g.petals(0.05, 0.03, 0.02, 0.085, 8, 0.36, 0.035, W1, YE); g.petals(0.05, 0.035, 0.02, 0.055, 6, 0.4, 0.05, W1, YE); return g.done(); },
};
const HEAD = /* glsl */`
attribute vec3 aC; uniform float uTime, uWind; varying vec3 vC, vN, vW; varying float vH;
#include <fog_pars_vertex>`;
const PV = HEAD + /* glsl */`
attribute vec4 aP; attribute vec4 aT;                                    // aP = 位置、大小；aT = 花的顏色、轉向
void main() {
  float c = cos(aT.w), s = sin(aT.w); vec3 p = position; float h = p.y; p.xz = mat2(c, s, -s, c) * p.xz; vec3 w = aP.xyz + p * aP.w;
  float g = sin(uTime * 1.6 + w.x * .7 + w.z * .5) * .6 + sin(uTime * 3.7 + w.x * 2.1 + w.z) * .3; w.xz += vec2(.8, .5) * g * h * h * .9 * (.4 + uWind) * aP.w;
  vC = min(min(aC.r, aC.g), aC.b) > .95 ? aT.rgb : aC; vN = normalize(vec3(mat2(c, s, -s, c) * normal.xz, normal.y).xzy); vW = w; vH = h;
  vec4 mvPosition = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const PF = /* glsl */`
uniform vec3 uSunDir, uSunCol, uSky, uGndC, uWorld; uniform float uSkyMin, uSnow; uniform highp sampler3D tSky; varying vec3 vC, vN, vW; varying float vH;
#include <common>
#include <packing>
#include <fog_pars_fragment>
void main() {
  vec3 n = normalize(vN), V = normalize(vW - cameraPosition); float sk = texture(tSky, (vW + vec3(0., .3, 0.)).xzy / uWorld).r * 17.; sk = mix(uSkyMin, 1., sk * sk);
  float nl = max(dot(n, uSunDir), 0.) * .75 + .25; vec3 c = mix(vC, vec3(.8, .84, .9), uSnow * smoothstep(.3, .9, n.y) * .8);
  vec3 col = c * (uSunCol * nl * SHADOW + mix(uGndC, uSky, n.y * .5 + .5) * sk); col += c * vec3(1.2, 1.1, .5) * uSunCol * pow(max(dot(V, uSunDir), 0.), 4.) * .8 * SHADOW;
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// ───── 動物：每一隻的位置都在顯示卡上算 ─────
const ANIM = {
  // 鳥群：在天上繞大圈，翅膀拍幾下、滑翔一陣
  bird: { n: 16, geo: () => { const g = new Geo(), D = [0.035, 0.035, 0.04], L = [0.12, 0.12, 0.13]; const a = g.v(0, 0, -0.20, D), b = g.v(0, 0.02, 0.26, D), c = g.v(0, 0.05, 0, D), wl = g.v(-0.55, 0, 0.06, L, [0, 1, 0]), wr = g.v(0.55, 0, 0.06, L), ml = g.v(-0.26, 0.03, -0.09, D), mr = g.v(0.26, 0.03, -0.09, D), t1 = g.v(-0.07, 0, 0.36, L), t2 = g.v(0.07, 0, 0.36, L); g.i.push(a, c, ml, c, b, ml, ml, b, wl, a, mr, c, c, mr, b, mr, wr, b, b, t1, t2); return g.done(); },
    vs: `float sp = .055 + .02 * r.x, a = uTime * sp + r.y * .9 + floor(r.z * 2.) * 3.1, R = uC.z * (.45 + .5 * r.w); vec3 c = vec3(uC.x + cos(a) * R + sin(uTime * .21 + r.x * 6.) * 3., uC.y + 15. + r.z * 9. + sin(uTime * .3 + r.y * 7.) * 1.6, uC.w + sin(a) * R * .8 + cos(uTime * .17 + r.w * 6.) * 3.); vec2 f = normalize(vec2(-sin(a), cos(a) * .8)); float fl = sin(uTime * (9. + 3. * r.x) + r.y * 6.) * smoothstep(-.2, .4, sin(uTime * .7 + r.z * 9.)); p.y += abs(p.x) * abs(p.x) * 1.7 * fl + abs(p.x) * .12; p = vec3(p.x * -f.y - p.z * f.x, p.y + p.x * .22, p.x * f.x - p.z * f.y); p = c + p * 1.25;` },
  // 蝴蝶：白天在花叢附近飛
  butterfly: { n: 26, day: 1, geo: () => { const g = new Geo(), D = [0.02, 0.02, 0.02]; const a = g.v(0, 0, -0.028, D), b = g.v(0, 0, 0.022, D); for (const s of [-1, 1]) { const c = g.v(s * 0.046, 0.002, -0.036, W1), d = g.v(s * 0.050, 0, 0.004, W1), e = g.v(s * 0.034, 0, 0.034, W1); if (s < 0) g.i.push(a, d, c, a, b, d, b, e, d); else g.i.push(a, c, d, a, d, b, b, d, e); } return g.done(); },
    vs: `vec3 h = aH.xyz; float t = uTime * .5 + r.x * 40.; vec3 c = h + vec3(sin(t * 1.3 + r.y * 6.) * 1.3 + sin(t * 3.1) * .3, .42 + .35 * sin(t * 1.9 + r.z * 6.) + .10 * sin(t * 9.), cos(t * 1.1 + r.w * 6.) * 1.3 + cos(t * 2.7) * .3); vec2 f = normalize(vec2(cos(t * 1.3 + r.y * 6.), -sin(t * 1.1 + r.w * 6.)) + .001); float fl = sin(uTime * 17. + r.x * 9.); p.y += abs(p.x) * (fl * 1.15 + .35); p.x *= .55 + .45 * abs(cos(fl)); p = vec3(p.x * f.y + p.z * f.x, p.y, -p.x * f.x + p.z * f.y); p = c + p * (1. + .3 * r.z);`, tint: `r.x < .3 ? vec3(.95, .42, .05) : r.x < .55 ? vec3(.12, .32, .85) : r.x < .8 ? vec3(.92, .90, .80) : vec3(.92, .78, .12)` },
  // 蜻蜓：在水面上停一下、衝一下
  dragonfly: { n: 14, day: 1, water: 1, geo: () => { const g = new Geo(), B = [0.03, 0.14, 0.16], W = [0.5, 0.56, 0.6]; const q = (x0, z0, x1, z1, w, c) => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), nx = (-dz / l) * w, nz = (dx / l) * w, a = g.v(x0 - nx, 0, z0 - nz, c), b = g.v(x0 + nx, 0, z0 + nz, c), d = g.v(x1, 0, z1, c); g.i.push(a, b, d); }; q(0, -0.03, 0, 0.075, 0.006, B); q(0, 0.02, 0, -0.045, 0.009, B); for (const s of [-1, 1]) { q(0, -0.012, s * 0.066, -0.026, 0.008, W); q(0, 0.004, s * 0.062, 0.012, 0.009, W); } return g.done(); },
    vs: `vec3 h = aH.xyz; float t = uTime * .55 + r.x * 30., k = floor(t), f1 = smoothstep(.0, .22, fract(t)); vec2 A = vec2(fract(sin(k * 12.9 + r.y * 78.) * 4375.), fract(sin(k * 39.3 + r.z * 11.) * 2417.)), Bz = vec2(fract(sin((k + 1.) * 12.9 + r.y * 78.) * 4375.), fract(sin((k + 1.) * 39.3 + r.z * 11.) * 2417.)); vec2 d = mix(A, Bz, f1) * 3. - 1.5; vec3 c = h + vec3(d.x, .35 + .25 * r.w + .03 * sin(uTime * 5. + r.x * 9.), d.y); vec2 f = normalize(Bz - A + .001); p.y += abs(p.x) * .5 * sin(uTime * 60. + r.x * 7.); p = vec3(p.x * f.y - p.z * f.x, p.y, -p.x * f.x - p.z * f.y); p = c + p * 1.15;` },
  // 河裡的魚：頂著水流擺尾巴，偶爾往旁邊游
  fish: { n: 46, water: 1, geo: () => { const g = new Geo(), T = [0.055, 0.060, 0.045], S = [0.20, 0.19, 0.15]; const n = 7, R = [0.001, 0.022, 0.032, 0.030, 0.020, 0.010, 0.006]; let pr = null; for (let k = 0; k < n; k++) { const z = -0.15 + k * 0.043, cur = []; for (let i = 0; i <= 6; i++) { const a = (i / 6) * 6.283; cur.push(g.v(Math.cos(a) * R[k] * 0.62, Math.sin(a) * R[k], z, Math.sin(a) > -0.2 ? T : S, [Math.cos(a), Math.sin(a), 0])); } if (pr) for (let i = 0; i < 6; i++) g.i.push(pr[i], pr[i + 1], cur[i], cur[i], pr[i + 1], cur[i + 1]); pr = cur; } const a = g.v(0, 0, 0.105, T), b = g.v(0, 0.035, 0.165, T), c = g.v(0, -0.035, 0.165, T); g.i.push(a, b, c); return g.done(); },
    vs: `vec3 h = aH.xyz; vec2 fl = normalize(aF + .0001); float t = uTime * (.25 + .2 * r.x) + r.y * 40.; vec2 off = -fl * (sin(t) * 1.1 + sin(t * 2.3 + r.z * 6.) * .4) + vec2(-fl.y, fl.x) * (sin(t * .8 + r.w * 6.) * .8); vec3 c = vec3(h.x + off.x, h.y - aH.w * (.35 + .4 * r.z), h.z + off.y); vec2 f = normalize(-fl + vec2(-fl.y, fl.x) * cos(t * .8 + r.w * 6.) * .5); p.x += sin(uTime * (7. + 4. * r.x) + p.z * 16. + r.y * 6.) * .022 * smoothstep(-.12, .16, p.z); p *= .8 + .9 * r.w * r.w; p = vec3(p.x * f.y - p.z * f.x, p.y, -p.x * f.x - p.z * f.y); p = c + p;` },
};
const AV = (K) => HEAD + /* glsl */`
attribute vec4 aR, aH; attribute vec2 aF; uniform vec4 uC; uniform float uOn;
void main() { vec4 r = aR; vec3 p = position; ${K.vs} vC = min(min(aC.r, aC.g), aC.b) > .95 ? (${K.tint || 'vec3(1.)'}) : aC; vN = vec3(0., 1., 0.); vH = 0.; vW = p; if (uOn < aR.x * .6 + .02) p.y = -99.; vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
// 螢火蟲：一閃一閃的光點
const FLY_V = /* glsl */`
attribute vec4 aR, aH; uniform float uTime, uOn, uScale; varying float vA;
void main() { vec4 r = aR; float t = uTime * .35 + r.x * 50.; vec3 c = aH.xyz + vec3(sin(t * 1.1 + r.y * 6.) * 1.6, .5 + r.z * 1.3 + sin(t * 1.7 + r.w * 6.) * .4, cos(t * .9 + r.z * 6.) * 1.6); vA = pow(max(sin(uTime * (.8 + r.y * .7) + r.w * 40.), 0.), 3.) * uOn * smoothstep(60., 20., length(c - cameraPosition));
  vec4 m = viewMatrix * vec4(c, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(.16 * uScale / max(.2, -m.z), 2., 60.); if (vA < .01) gl_Position = vec4(9.); }`;
const FLY_F = 'varying float vA; void main() { vec2 p = gl_PointCoord * 2. - 1.; float d = dot(p, p); if (d > 1.) discard; float k = pow(1. - d, 3.) * .5 + smoothstep(.09, .0, d) * 2.5; gl_FragColor = vec4(vec3(.75, 1., .22) * k * vA * 1.8, 1.); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

export class Nature {
  constructor(scene, world, env, fx) {
    this.scene = scene; this.world = world; this.env = env; this.fx = fx; this.group = new THREE.Group(); scene.add(this.group); this.treeG = new THREE.Group(); this.group.add(this.treeG); this.rr = -1; this.rev = -1; this.t = 0; this.falling = []; this.q = -1; this.anim = {};
    const L = env.lit, U = world.U; this.uWind = { value: 0.3 }; this.time = { value: 0 }; this.C = { value: new THREE.Vector4(32, 4, 32, 32) };
    this.flora = new Flora({ ...L, uTime: this.time, uWind: this.uWind, uSnow: U.uSnow });
    this.base = () => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...L, uTime: this.time, uWind: this.uWind, uSnow: U.uSnow, tSky: U.tSky, uWorld: U.uWorld, uSkyMin: U.uSkyMin });
    this.pmat = new THREE.ShaderMaterial({ uniforms: this.base(), vertexShader: PV, fragmentShader: PF.replaceAll('SHADOW', 'smoothstep(.75, 1., sk)'), fog: true, side: THREE.DoubleSide });
  }
  clear() { for (const m of [...this.group.children]) if (m !== this.treeG) { this.group.remove(m); m.geometry.dispose(); if (m.userData.own) m.material.dispose(); } this._clearTrees(); for (const f of this.falling) this.scene.remove(f.g); this.falling = []; this.anim = {}; this.plants = []; }
  _clearTrees() { for (const m of [...this.treeG.children]) { this.treeG.remove(m); m.geometry.dispose(); if (m.dispose) m.dispose(); } }

  // 換地圖、換畫質、每一局重置地形時重新長一次。q：0 = 只有樹、1 = 中、2 = 高；life = 這張地圖有沒有花草和動物
  apply(q, life) {
    const w = this.world; if (this.rr === w.revReset && this.q === q && this.life === life && !this.cut) return; const same = this.map === w.mapId && this.q === q && this.life === life && !this.cut && !this.hurt && this.sz === w.sizeRev;
    this.rr = w.revReset; this.rev = w.rev; if (same) return; this.map = w.mapId; this.sz = w.sizeRev; this.q = q; this.life = life; this.cut = this.hurt = false; this.clear();
    this._trees(); this.C.value.set((w.X * BS) / 2, 4, w.X * BS * 0.42, (w.Z * BS) / 2);
    if (q && life) { this._plants(q); this._animals(q); }
  }
  _trees() { this._clearTrees(); const T = this.world.trees.filter((t) => !t.gone); if (T.length) this.flora.build(this.treeG, T.map((t, i) => ({ ...t, far: this.q < 1, v: t.v ?? (t.v = i % 3) }))); }

  _plants(q) {
    const w = this.world, { X, Z } = w, L = { flower: [], fern: [], mushroom: [], reed: [], lily: [] }, nearTree = (x, z, r) => w.trees.some((t) => Math.hypot(t.x / BS - x, t.z / BS - z) < r);
    for (let z = 3; z < Z - 3; z++) for (let x = 3; x < X - 3; x++) {
      const i = x + z * X, f = w.floorAt(x, z), y = Math.round(f / BS), sky = w.light.L[w.idx(x, Math.min(w.Y - 1, y), z)] > 13, r = rnd(x, z, 61), g = w.get(x, y - 1, z); if (!sky || w.get(x, y, z)) continue;
      const put = (k, s, c, yy = null) => { const px = (x + 0.15 + 0.7 * rnd(x, z, 62)) * BS, pz = (z + 0.15 + 0.7 * rnd(x, z, 63)) * BS; L[k].push({ x: px, y: yy ?? f + this._dy(x, y, z), z: pz, s, c, a: rnd(x, z, 64) * 6.283, col: i, h: y }); };
      if (w.wl[i] > f) {
        let bank = 0, deep = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = i + a + b * X; if (!w.wl[j]) bank++; else deep++; } const sp = Math.hypot(w.wf[i * 2], w.wf[i * 2 + 1]), n = noise(x * 0.17, z * 0.17, 9);
        if (bank && n > 0.52 && r < 0.5 && w.wl[i] - f > 0.3) put('reed', 0.85 + 0.3 * rnd(x, z, 65), [1, 1, 1]); else if (!bank && sp < 0.75 && w.wl[i] - f < 0.4 && r < 0.055) put('lily', 0.9 + 0.5 * rnd(x, z, 66), rnd(x, z, 67) < 0.6 ? [0.9, 0.45, 0.6] : [0.92, 0.9, 0.85], w.wl[i]);
      } else if (g === GRASS) {
        const n = noise(x * 0.13, z * 0.13, 4), m = noise(x * 0.05, z * 0.05, 8);
        if (n > 0.60 && r < 0.42) { const P = [[0.92, 0.90, 0.84], [0.90, 0.72, 0.10], [0.42, 0.22, 0.72], [0.80, 0.14, 0.12], [0.86, 0.42, 0.62], [0.20, 0.34, 0.80]]; put('flower', 0.75 + 0.45 * rnd(x, z, 68), P[Math.floor((m * 3.1 + rnd(x, z, 69) * 0.6) * 2) % 6]); }
        else if (nearTree(x, z, 4.5) && r < 0.20) put(r < 0.05 ? 'mushroom' : 'fern', 0.8 + 0.5 * rnd(x, z, 70), rnd(x, z, 71) < 0.55 ? [0.62, 0.07, 0.04] : [0.45, 0.28, 0.14]);
        else if (r > 0.985) put('fern', 0.7 + 0.4 * rnd(x, z, 72), [1, 1, 1]);
      }
    }
    this.plants = [];
    for (const k in L) { let a = L[k]; if (q < 2) a = a.filter((_, i) => i % 2 === 0); if (!a.length) continue; const g = PLANT[k](), P = new Float32Array(a.length * 4), T = new Float32Array(a.length * 4); a.forEach((o, i) => { P.set([o.x, o.y, o.z, o.s], i * 4); T.set([...o.c, o.a], i * 4); }); const bp = new THREE.InstancedBufferAttribute(P, 4); g.setAttribute('aP', bp); g.setAttribute('aT', new THREE.InstancedBufferAttribute(T, 4)); g.instanceCount = a.length; const m = new THREE.Mesh(g, this.pmat); m.frustumCulled = false; this.group.add(m); this.plants.push({ a, bp }); }
    this.flowers = L.flower; this.lilies = L.lily;
  }
  _dy(x, y, z) { const c = this.world.topCorners(x, y, z, this._c || (this._c = [0, 0, 0, 0])); return (c[0] + c[1] + c[2] + c[3]) / 4 - y * BS; }

  _animals(q) {
    const w = this.world, { X, Z } = w, wet = [], F = this.flowers || []; for (let i = 0; i < X * Z; i++) if (w.wl[i] > 0) { const x = i % X, z = (i / X) | 0, d = w.wl[i] - w.floorAt(x, z); if (d > 0.4 && w.wl[i - 1] && w.wl[i + 1] && w.wl[i - X] && w.wl[i + X] && w.wl[i - 2] && w.wl[i + 2]) wet.push(i); }
    const mk = (k, homes, nn) => {
      const K = ANIM[k], n = Math.round(nn * (q < 2 ? 0.6 : 1)); if (!homes.length) return; const g = K.geo(), R = new Float32Array(n * 4), H = new Float32Array(n * 4), fl = new Float32Array(n * 2); for (let i = 0; i < n; i++) { for (let j = 0; j < 4; j++) R[i * 4 + j] = rnd(i, j, 81 + k.length); const h = homes[Math.floor(rnd(i, 9, 82) * homes.length)]; H.set(h.p, i * 4); if (h.f) fl.set(h.f, i * 2); }
      g.setAttribute('aR', new THREE.InstancedBufferAttribute(R, 4)); g.setAttribute('aH', new THREE.InstancedBufferAttribute(H, 4)); g.setAttribute('aF', new THREE.InstancedBufferAttribute(fl, 2)); g.instanceCount = n;
      const m = new THREE.ShaderMaterial({ uniforms: { ...this.base(), uC: this.C, uOn: { value: 1 } }, vertexShader: AV(K), fragmentShader: PF.replaceAll('SHADOW', '1.'), fog: true, side: THREE.DoubleSide }), me = new THREE.Mesh(g, m); me.frustumCulled = false; me.userData.own = true; this.group.add(me); this.anim[k] = m;
    };
    const W = wet.map((i) => ({ p: [((i % X) + 0.5) * BS, w.wl[i], (((i / X) | 0) + 0.5) * BS, w.wl[i] - w.floorAt(i % X, (i / X) | 0)], f: [w.wf[i * 2], w.wf[i * 2 + 1]] }));
    mk('bird', [{ p: [0, 0, 0, 0] }], ANIM.bird.n); mk('butterfly', F.map((o) => ({ p: [o.x, o.y, o.z, 0] })), ANIM.butterfly.n); mk('dragonfly', W, ANIM.dragonfly.n); mk('fish', W, ANIM.fish.n);
    const n = q < 2 ? 90 : 170, hs = F.length ? F : W.map((o) => ({ x: o.p[0], y: o.p[1], z: o.p[2] })); if (!hs.length) return;
    const g = new THREE.BufferGeometry(), R = new Float32Array(n * 4), H = new Float32Array(n * 4); for (let i = 0; i < n; i++) { for (let j = 0; j < 4; j++) R[i * 4 + j] = rnd(i, j, 91); const h = hs[Math.floor(rnd(i, 7, 92) * hs.length)]; H.set([h.x, h.y, h.z, 0], i * 4); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aR', new THREE.BufferAttribute(R, 4)); g.setAttribute('aH', new THREE.BufferAttribute(H, 4));
    const m = this.fly = new THREE.ShaderMaterial({ uniforms: { uTime: this.time, uOn: { value: 0 }, uScale: { value: 600 } }, vertexShader: FLY_V, fragmentShader: FLY_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), pt = new THREE.Points(g, m); pt.frustumCulled = false; pt.renderOrder = 5; pt.userData.own = true; this.group.add(pt); this.anim.fly = m;
  }

  // 樹幹被打斷：上面整棵倒下來。兩邊的畫面都是看到「那一格不見了」才倒，所以結果一樣
  _check() {
    const w = this.world; let ch = false;
    for (const t of w.trees) {
      if (t.gone || !t.cells.some((c) => w.types[c] !== LOG)) continue; t.gone = true; ch = this.cut = true; let low = 999;
      for (const c of t.cells) { if (w.types[c] !== LOG) low = Math.min(low, Math.floor(c / (w.X * w.Z))); }
      for (const c of t.cells) if (w.types[c] === LOG) { w.types[c] = 0; w.hp[c] = 0; const x = c % w.X, r = (c - x) / w.X, z = r % w.Z, y = (r - z) / w.Z; w._mark(x, y, z, true); }
      const g = new THREE.Group(), a = rnd(t.x * 2, t.z * 2, 5) * 6.283; this.flora.build(g, [{ ...t, x: 0, y: 0, z: 0, far: this.q < 1 }]); g.position.set(t.x, t.y, t.z); this.scene.add(g); this.falling.push({ g, t: 0, ax: V(Math.cos(a), 0, Math.sin(a)), y: t.y });
      if (this.onFall) this.onFall(t.x, t.y, t.z, t.c, t.sp);
    }
    if (ch) { w.rev++; this._trees(); }
    for (const P of this.plants || []) { let d = false; P.a.forEach((o, i) => { if (!o.off && !w.get(o.col % w.X, o.h - 1, (o.col / w.X) | 0)) { o.off = true; P.bp.array[i * 4 + 3] = 0; d = true; } }); if (d) { P.bp.needsUpdate = true; this.hurt = true; } }
  }
  // day：1 = 白天、0 = 晚上；calm：1 = 風平浪靜（雨雪、大風時蝴蝶蜻蜓會躲起來）
  update(dt, day = 1, calm = 1, scale = 600) {
    this.time.value = (this.time.value + dt) % 3600; this.t += dt; const w = this.world, A = this.anim;
    if (this.rev !== w.rev && this.t > 0.1) { this.t = 0; this._check(); this.rev = w.rev; }
    for (const k of ['butterfly', 'dragonfly']) if (A[k]) A[k].uniforms.uOn.value = Math.max(0, day * 1.6 - 0.6) * calm; if (A.bird) A.bird.uniforms.uOn.value = Math.max(0, day * 1.4 - 0.4) * (0.3 + 0.7 * calm); if (A.fly) { A.fly.uniforms.uOn.value = Math.max(0, 1 - day * 2) * calm; A.fly.uniforms.uScale.value = scale; }
    for (let i = this.falling.length - 1; i >= 0; i--) { const f = this.falling[i]; f.t += dt; const k = Math.min(1, f.t / 1.5), a = k * k * 1.5 - (f.t > 1.5 ? Math.exp(-(f.t - 1.5) * 5) * Math.sin((f.t - 1.5) * 14) * 0.05 : 0); f.g.quaternion.setFromAxisAngle(f.ax, a); f.g.position.y = f.y - Math.max(0, f.t - 3) * 0.9; if (f.t > 6) { this.scene.remove(f.g); f.g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); this.falling.splice(i, 1); } }
  }
}
