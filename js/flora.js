import * as THREE from 'three';
import { hash3 } from './util.js';

// 樹：樹幹樹枝是真的幾何，葉子是一張一張的葉片卡（上面畫著一簇葉子），陽光會從葉子背面透過來，也會隨風晃。
// 葉片圖在開機時用畫布畫一次：左上 闊葉、右上 松枝、左下 棕櫚葉、右下 樹皮。顏色畫成接近灰白，實際的顏色由每棵樹自己乘上去
let _atlas = null;
function atlas() {
  if (_atlas) return _atlas;
  const T = 512, W = T * 2, cv = document.createElement('canvas'); cv.width = cv.height = W; const c = cv.getContext('2d', { willReadFrequently: true }); let n = 0; const R = () => hash3(n++, 5, 91), rr = (a, b) => a + (b - a) * R();
  const leaf = (x, y, a, l, w, v) => {
    c.save(); c.translate(x, y); c.rotate(a); const g = c.createLinearGradient(0, -w, 0, w), k = (m) => `rgb(${(215 * v * m) | 0},${(225 * v * m) | 0},${(190 * v * m) | 0})`; g.addColorStop(0, k(1.05)); g.addColorStop(0.49, k(0.92)); g.addColorStop(0.51, k(0.74)); g.addColorStop(1, k(0.84));
    c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(l * 0.25, -w * 1.15, l * 0.7, -w * 0.9, l, 0); c.bezierCurveTo(l * 0.7, w * 0.9, l * 0.25, w * 1.15, 0, 0); c.fill(); c.strokeStyle = k(1.12); c.lineWidth = 1.1; c.beginPath(); c.moveTo(0, 0); c.lineTo(l * 0.92, 0); c.stroke(); c.restore();
  };
  // 闊葉：幾根小枝，葉子沿著枝條兩側長
  c.save(); c.beginPath(); c.rect(4, 4, T - 8, T - 8); c.clip();
  for (let b = 0; b < 15; b++) {
    const a0 = (b / 15) * 6.283 + rr(-0.2, 0.2), L = rr(120, 215); let x = T / 2, y = T / 2, a = a0; const st = [];
    for (let i = 0; i < 12; i++) { a += rr(-0.16, 0.16); const nx = x + Math.cos(a) * L / 12, ny = y + Math.sin(a) * L / 12; c.strokeStyle = 'rgb(96,80,62)'; c.lineWidth = 3.2 * (1 - i / 13); c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); x = nx; y = ny; st.push([x, y, a]); }
    for (const [i, s] of st.entries()) for (const k of [-1, 1]) if (i > 1) leaf(s[0], s[1], s[2] + k * rr(0.5, 1.25), rr(26, 44), rr(8, 13), rr(0.62, 1.05));
    leaf(x, y, a, 42, 12, 1);
  }
  c.restore();
  // 松枝：往右長，小枝兩側密密的針葉
  const needles = (x0, y0, x1, y1, len) => { const m = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0); c.strokeStyle = 'rgb(105,82,60)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); for (let i = 0; i < m; i += 2.4) { const t = i / m, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; for (const k of [-1, 1]) { const b = a + k * rr(0.35, 1.0), l = len * rr(0.6, 1.1) * (1 - t * 0.35), v = rr(120, 222) | 0; c.strokeStyle = `rgb(${v},${(v * 1.03) | 0},${(v * 0.9) | 0})`; c.lineWidth = rr(1.3, 2.2); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke(); } } };
  c.save(); c.beginPath(); c.rect(T + 4, 4, T - 8, T - 8); c.clip();
  for (let i = 1; i < 11; i++) for (const k of [-1, 1]) { const x = T + 20 + i * 41, l = (1 - i / 12.5) * 215 * rr(0.8, 1.1); needles(x, T / 2, x + l * 0.72, T / 2 + k * l * 0.86, 25); }
  needles(T + 8, T / 2, W - 18, T / 2, 30); c.restore();
  // 棕櫚葉：中間一根葉軸、兩側長條的小葉
  c.save(); c.beginPath(); c.rect(4, T + 4, T - 8, T - 8); c.clip();
  for (let i = 0; i < 74; i++) for (const k of [-1, 1]) { const t = i / 74, x = 14 + t * (T - 40), l = Math.sin(Math.min(1, t * 1.25 + 0.16) * 2.75) * 205 + 26; leaf(x, T + T / 2, k * (1.12 - t * 0.55 + rr(-0.05, 0.05)), l, 6.2, rr(0.6, 1.02)); }
  c.strokeStyle = 'rgb(190,180,130)'; c.lineWidth = 7; c.beginPath(); c.moveTo(4, T + T / 2); c.lineTo(T - 24, T + T / 2); c.stroke(); c.restore();
  // 樹皮：直的裂紋
  c.fillStyle = 'rgb(150,140,128)'; c.fillRect(T, T, T, T);
  for (let i = 0; i < 900; i++) { const v = rr(50, 215) | 0, x = T + R() * T, y = T + R() * T, h = rr(20, 110); c.strokeStyle = `rgba(${v},${(v * 0.93) | 0},${(v * 0.86) | 0},.5)`; c.lineWidth = rr(1, 6); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + rr(-7, 7), y + h / 2, x + rr(-5, 5), y + h); c.stroke(); }
  // 透明的地方也填上葉子的平均色，縮小時邊緣才不會變黑
  const im = c.getImageData(0, 0, W, W), d = im.data, out = new Uint8Array(W * W * 4);
  for (let q = 0; q < 4; q++) { const ox = (q & 1) * T, oy = (q >> 1) * T, s = [0, 0, 0, 0]; const it = (f) => { for (let y = oy; y < oy + T; y++) for (let x = ox; x < ox + T; x++) f((y * W + x) * 4, ((W - 1 - y) * W + x) * 4); }; it((i) => { if (d[i + 3] > 200) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; s[3]++; } }); it((i, o) => { const a = d[i + 3] / 255; for (let k = 0; k < 3; k++) out[o + k] = d[i + k] * a + (s[k] / s[3]) * (1 - a); out[o + 3] = d[i + 3]; }); }
  const t = _atlas = new THREE.DataTexture(out, W, W, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const TILE = { leaf: [0, 0.5], pine: [0.5, 0.5], palm: [0, 0], bark: [0.5, 0] };

// 一棵樹的幾何。單位是公尺（之後再整棵縮放）；far = 遠處用的簡化版（葉片卡少而大）
class Builder {
  constructor(seed) { this.s = seed; this.n = 0; this.pos = []; this.nor = []; this.uv = []; this.k = []; this.idx = []; }
  r(a = 0, b = 1) { return a + (b - a) * hash3(this.n++, this.s, 23); }
  v(p, n, u, v, k) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.k.push(k); return this.pos.length / 3 - 1; }
  limb(a, b, ra, rb, seg = 6) {
    const d = b.clone().sub(a), L = d.length(); d.normalize(); const u = new THREE.Vector3(1, 0, 0); if (Math.abs(d.x) > 0.9) u.set(0, 0, 1); u.cross(d).normalize(); const w = d.clone().cross(u), T = TILE.bark, s = this.pos.length / 3;
    for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t)); for (const [c, q, vv] of [[a, ra, 0], [b, rb, Math.min(1, L * 0.3)]]) this.v(c.clone().addScaledVector(n, q), n, T[0] + 0.01 + (i / seg) * 0.48, T[1] + 0.01 + vv * 0.48, 0); }
    for (let i = 0; i < seg; i++) { const q = s + i * 2; this.idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
  }
  // 葉片卡：以 c 為中心，ax、ay = 半寬、半高向量；n = 打光用的法線（往樹冠外面）
  card(c, ax, ay, n, tile, k = 1) { const T = TILE[tile], s = this.pos.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.v(c.clone().addScaledVector(ax, i).addScaledVector(ay, j), n, T[0] + 0.004 + (i * 0.5 + 0.5) * 0.492, T[1] + 0.004 + (j * 0.5 + 0.5) * 0.492, k); this.idx.push(s, s + 1, s + 2, s, s + 2, s + 3); }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 1)); g.setIndex(this.idx); return g; }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd3 = (b) => { const a = b.r(0, 6.283), z = b.r(-1, 1), s = Math.sqrt(1 - z * z); return V(Math.cos(a) * s, z, Math.sin(a) * s); };
function oakGeo(seed, far) {                                      // 闊葉樹，約 9 公尺高
  const b = new Builder(seed), top = V(b.r(-0.4, 0.4), 3.4, b.r(-0.4, 0.4)), C = V(top.x, 6.0, top.z), N = far ? 7 : 11, per = far ? 6 : 19;
  b.limb(V(0, -0.3, 0), top, 0.34, 0.22, 8);
  for (let i = 0; i < N; i++) {
    const a = i * 2.4 + b.r(-0.3, 0.3), q = i / N, r = 1.2 + 1.75 * Math.sin(Math.min(1, q * 1.15 + 0.12) * Math.PI) * b.r(0.8, 1.1), c = V(top.x + Math.cos(a) * r, 4.0 + q * 4.1, top.z + Math.sin(a) * r);
    b.limb(top.clone().lerp(V(0, 0, 0), b.r(0, 0.22)), c, 0.13, 0.04, 5);
    for (let j = 0; j < per; j++) {
      const d = rnd3(b), p = c.clone().addScaledVector(d, b.r(0.35, 1.35) * (far ? 0.8 : 1)); p.y -= 0.1; const n = p.clone().sub(C).normalize().addScaledVector(d, 0.45).add(V(0, 0.3, 0)).normalize();
      const s = (far ? 1.55 : 0.78) * b.r(0.8, 1.2), ax = rnd3(b).cross(d.clone().lerp(rnd3(b), 0.5)).normalize(), ay = ax.clone().cross(d.clone().addScaledVector(rnd3(b), 0.6)).normalize(); b.card(p, ax.multiplyScalar(s), ay.multiplyScalar(s), n, 'leaf');
    }
  }
  return b.done();
}
function deadGeo(seed) {                                          // 燒焦、沒有葉子的樹，約 7 公尺高
  const b = new Builder(seed), top = V(b.r(-0.5, 0.5), 3.6, b.r(-0.5, 0.5)); b.limb(V(0, -0.3, 0), top, 0.30, 0.17, 8);
  const grow = (p, d, L, r, n) => { const q = p.clone().addScaledVector(d, L); b.limb(p, q, r, r * 0.55, n > 1 ? 6 : 4); if (n <= 0) return; for (let i = 0; i < 2 + (b.r() > 0.6 ? 1 : 0); i++) grow(p.clone().lerp(q, b.r(0.55, 1)), d.clone().addScaledVector(rnd3(b), 0.85).add(V(0, 0.12, 0)).normalize(), L * b.r(0.55, 0.78), r * 0.5, n - 1); };
  for (let i = 0; i < 5; i++) { const a = i * 1.35 + b.r(0, 0.5); grow(top.clone().lerp(V(0, 0, 0), i * 0.09), V(Math.cos(a) * 0.8, b.r(0.5, 1), Math.sin(a) * 0.8).normalize(), b.r(1.1, 1.7), 0.11, 3); }
  return b.done();
}
function pineGeo(seed, far) {                                     // 雲杉，約 13 公尺高
  const b = new Builder(seed), H = 13, rows = far ? 9 : 19, lean = V(b.r(-0.3, 0.3), H, b.r(-0.3, 0.3)); b.limb(V(0, -0.3, 0), lean, 0.27, 0.03, 7);
  for (let i = 0; i < rows; i++) {
    const t = i / rows, y = 1.3 + t * (H - 1.6), L = (1 - t) ** 0.8 * 2.75 * b.r(0.85, 1.12) + 0.32, m = far ? 5 : 7, a0 = b.r(0, 6.283);
    for (let j = 0; j < m; j++) {
      const a = a0 + (j / m) * 6.283 + b.r(-0.25, 0.25), l = L * b.r(0.78, 1.12), dr = -0.30 + t * 0.45 + b.r(-0.1, 0.1), o = V(Math.cos(a), dr, Math.sin(a)).normalize(), side = V(-Math.sin(a), 0, Math.cos(a)), up = side.clone().cross(o).normalize(), c = V(lean.x * t, y + b.r(-0.2, 0.2), lean.z * t).addScaledVector(o, l * 0.5), n = V(Math.cos(a) * 0.75, 0.62, Math.sin(a) * 0.75).normalize();
      b.card(c, o.clone().multiplyScalar(l * 0.54), side.clone().multiplyScalar(l * (far ? 0.6 : 0.46)).addScaledVector(up, l * b.r(-0.12, 0.12)), n, 'pine'); if (!far) b.card(c, o.clone().multiplyScalar(l * 0.5), up.clone().multiplyScalar(l * 0.24).addScaledVector(side, l * 0.1), n, 'pine');
    }
  }
  b.card(V(lean.x, H - 0.1, lean.z), V(0, 0.65, 0), V(0.3, 0, 0), V(0, 1, 0), 'pine'); b.card(V(lean.x, H - 0.1, lean.z), V(0, 0.65, 0), V(0, 0, 0.3), V(0, 1, 0), 'pine');
  return b.done();
}
function palmGeo(seed) {                                          // 棕櫚，約 11 公尺高
  const b = new Builder(seed); let p = V(0, -0.3, 0), dir = V(b.r(-0.16, 0.16), 1, b.r(-0.16, 0.16)); for (let i = 0; i < 7; i++) { const q = p.clone().addScaledVector(dir, 1.6); dir.x *= 0.82; dir.z *= 0.82; b.limb(p, q, 0.24 - i * 0.012, 0.225 - i * 0.012, 8); p = q; }
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, tilt = 0.95 - (i / 26) * 1.55, L = b.r(3.0, 3.9), side = V(-Math.sin(a), 0, Math.cos(a)); let c = p.clone(), t = tilt; const T = TILE.palm, S = 5; let prev = null;
    for (let s = 0; s <= S; s++) { const f = s / S, n = V(-Math.cos(a) * Math.sin(t), Math.cos(t), -Math.sin(a) * Math.sin(t)).normalize(), w = 0.85, u = T[0] + 0.006 + f * 0.488, A = b.v(c.clone().addScaledVector(side, w).addScaledVector(n, -0.22), n, u, T[1] + 0.49, 1), M = b.v(c, n, u, T[1] + 0.25, 1), B = b.v(c.clone().addScaledVector(side, -w).addScaledVector(n, -0.22), n, u, T[1] + 0.01, 1); if (prev) for (const [x, y] of [[0, 1], [1, 2]]) b.idx.push(prev[x], prev[y], [A, M, B][x], [A, M, B][x], prev[y], [A, M, B][y]); prev = [A, M, B]; c = c.clone().add(V(Math.cos(a) * Math.cos(t), Math.sin(t), Math.sin(a) * Math.cos(t)).multiplyScalar(L / S)); t -= 0.34; }
  }
  return b.done();
}

const VERT = /* glsl */`
attribute float aK; attribute vec4 aTint;
varying vec2 vUv; varying vec3 vN, vW, vC; varying float vK, vIn; uniform float uTime, uWind;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vK = aK; vC = aTint.rgb; mat3 im = mat3(instanceMatrix); vN = normalize(im * normal); vec4 w = instanceMatrix * vec4(position, 1.);
  vIn = smoothstep(.2, 2.6, length(position.xz)) * .55 + .45 * smoothstep(1., 9., position.y);           // 樹冠裡面比較暗
  float ph = aTint.w * 6.28 + w.x * .2; w.xz += (sin(uTime * 1.1 + ph + position.y * .25) * .010 + sin(uTime * 2.7 + ph * 2. + position.x) * .005 * aK) * position.y * (.6 + uWind * 2.6) * vec2(1., .6);
  vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */`
uniform sampler2D tLeaf; uniform vec3 uSunDir, uSunCol, uSky, uGndC; uniform float uSnow; varying vec2 vUv; varying vec3 vN, vW, vC; varying float vK, vIn;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(tLeaf, vUv); vec2 px = fwidth(vUv) * 1024.; float lod = log2(max(max(px.x, px.y), 1.));
  float a = vK > .5 ? t.a * (1. + lod * .12) : 1.; a = (a - .45) / max(fwidth(a), .0001) + .5; if (a < .3) discard;
  vec3 n = normalize(vN), V = normalize(vW - cameraPosition), c;
  if (vK > .5) c = t.rgb * vC * (.72 + .56 * fract(sin(dot(floor(vW * 1.3), vec3(12.99, 78.23, 37.7))) * 4375.5)); else c = t.rgb * vec3(.30, .24, .19) * .8;
  c = mix(c, vec3(.78, .82, .88), uSnow * smoothstep(.05, .75, n.y + (t.g - .5) * .5) * .85);
  float nl = dot(n, uSunDir), wrap = vK > .5 ? clamp(nl * .75 + .25, 0., 1.) : max(nl, 0.);
  vec3 col = c * (uSunCol * wrap * (.35 + .65 * vIn) + mix(uGndC, uSky, n.y * .5 + .5) * (.30 + .70 * vIn));
  if (vK > .5) { float b = max(dot(V, uSunDir), 0.); col += c * vec3(1.25, 1.15, .45) * uSunCol * (pow(b, 3.) * .85 + .10) * (1. - max(nl, 0.)) * vIn; }   // 陽光從葉子背面透過來
  gl_FragColor = vec4(col, clamp(a, 0., 1.));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// 一整片樹。list = [{ sp: 'oak'|'pine'|'palm', x, y, z, s 大小, ry, c: [r,g,b], far }]；同一種樹有三種長相輪流用
const GEO = {};
const geoOf = (sp, v, far) => GEO[sp + v + far] || (GEO[sp + v + far] = (sp === 'oak' ? oakGeo : sp === 'pine' ? pineGeo : sp === 'dead' ? deadGeo : palmGeo)(v * 17 + 3, far));
export class Flora {
  constructor(uniforms) {
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uWind: { value: 0.15 }, uSnow: { value: 0 }, ...uniforms, tLeaf: { value: atlas() } }, vertexShader: VERT, fragmentShader: FRAG, fog: true, side: THREE.DoubleSide, alphaToCoverage: true });
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas(), alphaTest: 0.35, side: THREE.DoubleSide });
  }
  build(group, list) {
    const by = new Map(); list.forEach((t, i) => { const v = t.v ?? i % 3, k = t.sp + v + (t.far ? 1 : 0); if (!by.has(k)) by.set(k, { t, v, a: [] }); by.get(k).a.push(t); });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (const { t, v, a } of by.values()) {
      const g = geoOf(t.sp, v, !!t.far).clone(), im = new THREE.InstancedMesh(g, this.mat, a.length), tint = new Float32Array(a.length * 4);
      a.forEach((o, i) => { im.setMatrixAt(i, m.compose(p.set(o.x, o.y, o.z), q.setFromEuler(e.set(0, o.ry, 0)), s.set(o.s, o.s * (o.sy || 1), o.s))); tint.set([...o.c, hash3(i, v, 7)], i * 4); });
      g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 4)); im.frustumCulled = false; if (!t.far) { im.castShadow = true; im.customDepthMaterial = this.depth; } group.add(im);
    }
  }
}
