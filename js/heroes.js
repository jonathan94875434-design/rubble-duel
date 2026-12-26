import * as THREE from 'three';

// 角色造型的工具層：幾何零件、材質著色器、披風布料。每一套造型長什麼樣子寫在 outfits.js，動作在 remote.js。
// 整個人是「一張蒙皮網格 + 一個材質」：每個頂點記著自己跟哪根骨頭走、是什麼顏色、是哪一種材質（布、皮、烤漆、龍鱗…），
// 所以零件再多，畫一個人也只要一次（披風另外一次），守據點一大群機器人也不會變重。

const PI = Math.PI, TAU = PI * 2;
let LOD = 1; export const setLod = (v) => { LOD = v; }; const seg_ = (n, min) => (LOD === 1 ? n : Math.max(min, Math.round(n * LOD)));   // 遠處用的模型：同一套零件，格數比較少
export const BONES = ['pelvis', 'spine', 'torso', 'head', 'uaR', 'faR', 'haR', 'uaL', 'faL', 'haL', 'thR', 'shR', 'ftR', 'thL', 'shL', 'ftL',
  'spR', 'spL', 'kF', 'kB', 'kL', 'kR'];   // sp = 肩甲（在胸口和上臂之間折衷轉動）；k = 腰上的裙甲：前、後、左、右（被大腿頂開）

// 材質種類。每個零件的「色票」= [種類, 顏色, 金屬度, 粗糙度]；顏色寫 -1 = 隊伍色
export const K = { CLOTH: 0, LEATHER: 1, PAINT: 2, METAL: 3, CARBON: 4, RUBBER: 5, SCALE: 6, LAVA: 7, GLOW: 8, VISOR: 9, AURORA: 10, BONE: 11, CAMO: 12, ENGRAVE: 13, FUR: 14 };

// ───────── 幾何零件 ─────────
// 每個零件是三個陣列：位置、法線、「邊緣」（1 = 倒角或板子的邊，會磨出金屬色）。轉換、上色在 Kit.add
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const G = () => ({ p: [], n: [], e: [] });
function tri(g, a, b, c, na, nb, nc, ea = 0, eb = ea, ec = ea) { g.p.push(...a, ...b, ...c); g.n.push(...na, ...nb, ...nc); g.e.push(ea, eb, ec); }
// 平的多邊形（凸的），朝外的方向由 ref（在它背後的一點）決定
function flat(g, pts, ref, e) {
  let n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))); const c = mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length), f = dot(n, sub(c, ref)) < 0; if (f) n = mul(n, -1);
  for (let i = 1; i < pts.length - 1; i++) f ? tri(g, pts[0], pts[i + 1], pts[i], n, n, n, e) : tri(g, pts[0], pts[i], pts[i + 1], n, n, n, e);
}
export const join = (...gs) => { const o = G(); for (const g of gs) for (const k of ['p', 'n', 'e']) for (const v of g[k]) o[k].push(v); return o; };

// 曲面：fn(u, v) → 點，u、v 都是 0..1。wrap = u 方向接成一圈；ref = 曲面背後的一點（決定哪一面朝外）；edge(u, v) = 邊緣值
function surf(fn, nu, nv, { wrap = false, ref = [0, 0, 0], edge = null, flip = false } = {}) {
  const P = [], N = [], W = nu + 1, id = (i, j) => (wrap ? i % nu : i) + j * W;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(fn(i / nu, j / nv)); N.push([0, 0, 0]); }
  let s = 0; const T = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const t of [[id(i, j), id(i + 1, j), id(i + 1, j + 1)], [id(i, j), id(i + 1, j + 1), id(i, j + 1)]]) {
    const n = cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]])); if (Math.hypot(...n) < 1e-12) continue;
    s += dot(n, sub(P[t[0]], ref)); for (const q of t) N[q] = add(N[q], n); T.push(t);
  }
  const neg = (s < 0) !== flip; for (let i = 0; i < N.length; i++) N[i] = norm(neg ? mul(N[i], -1) : N[i]);
  const E = edge ? P.map((_, q) => edge((q % W) / nu, Math.floor(q / W) / nv)) : null, g = G();
  for (const [a, b, c] of T) { const [x, y, z] = neg ? [a, c, b] : [a, b, c]; tri(g, P[x], P[y], P[z], N[x], N[y], N[z], E ? E[x] : 0, E ? E[y] : 0, E ? E[z] : 0); }
  g.P = P; g.N = N; g.W = W; return g;
}
// 有厚度的甲片：外面、裡面、四邊的切面。邊緣一圈會磨亮
export function plate(fn, nu, nv, th = 0.008, o = {}) {
  nu = seg_(nu, o.wrap ? 6 : 1); nv = seg_(nv, 1);
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const rim = (u, v) => { const p = fn(u, v); let d = 0.1; if (nv > 1) d = Math.min(d, far(p, fn(u, 0)), far(p, fn(u, 1))); if (!o.wrap && nu > 1) d = Math.min(d, far(p, fn(0, v)), far(p, fn(1, v))); return 1 - d / 0.1; };
  const g = surf(fn, nu, nv, { ...o, edge: rim }), { P, N, W } = g;
  const Q = P.map((p, i) => add(p, mul(N[i], -th))), at = (i, j) => (o.wrap ? i % nu : i) + j * W;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), m = (q) => mul(N[q], -1), f = dot(cross(sub(Q[b], Q[a]), sub(Q[c], Q[a])), N[a]) > 0; for (const t of [[a, b, c], [a, c, d]]) { const [x, y, z] = f ? [t[0], t[2], t[1]] : t; tri(g, Q[x], Q[y], Q[z], m(x), m(y), m(z)); } }
  // 切面朝外：背後的一點取甲片中心
  const mid = o.wrap ? null : mul(P.reduce(add, [0, 0, 0]), 1 / P.length);
  const edge = (a, b, inner) => flat(g, [P[a], P[b], Q[b], Q[a]], mid || inner, 0.9);
  for (let i = 0; i < nu; i++) { const c0 = P[at(i, Math.min(1, nv))], c1 = P[at(i, Math.max(0, nv - 1))]; edge(at(i, 0), at(i + 1, 0), c0); edge(at(i, nv), at(i + 1, nv), c1); }
  if (!o.wrap) for (let j = 0; j < nv; j++) { edge(at(0, j), at(0, j + 1)); edge(at(nu, j), at(nu, j + 1)); }
  return g;
}
// 橢球上的一片：方位角 a（0 = 正前方 -Z，往 +X 轉）、仰角 v（0 = 頂端、1 = 底）；mod(p, u, v) 再捏形狀
export const shell = (rx, ry, rz, a0, a1, v0, v1, th = 0.008, nu = 10, nv = 6, mod = null, o) => plate((u, v) => { const a = a0 + (a1 - a0) * u, f = (v0 + (v1 - v0) * v) * PI, p = [rx * Math.sin(a) * Math.sin(f), ry * Math.cos(f), -rz * Math.cos(a) * Math.sin(f)]; return mod ? mod(p, u, v) : p; }, nu, nv, th, o);
// 圓錐面上的一片：上緣半徑 (x0, z0)、下緣 (x1, z1)、高 h（y 從 0 往下）
export const wrapP = (x0, z0, x1, z1, h, a0, a1, th = 0.008, nu = 8, nv = 4, mod = null, o) => plate((u, v) => { const a = a0 + (a1 - a0) * u, rx = x0 + (x1 - x0) * v, rz = z0 + (z1 - z0) * v, p = [rx * Math.sin(a), -h * v, -rz * Math.cos(a)]; return mod ? mod(p, u, v) : p; }, nu, nv, th, { ref: [0, -h / 2, 0], ...o });
// 一圈帶子（腰帶、綁帶、領口）
export const band = (rx, rz, h, th = 0.006, seg = 14, x1 = rx, z1 = rz) => plate((u, v) => { const a = u * TAU, k = v; return [(rx + (x1 - rx) * k) * Math.sin(a), h / 2 - h * v, -(rz + (z1 - rz) * k) * Math.cos(a)]; }, seg, 2, th, { wrap: true });
// 橢球
export const ball = (rx, ry = rx, rz = rx, nu = 12, nv = 8, v0 = 0, v1 = 1) => ((nu = seg_(nu, 5)), (nv = seg_(nv, 3)), surf((u, v) => { const a = u * TAU, f = (v0 + (v1 - v0) * v) * PI; return [rx * Math.sin(a) * Math.sin(f), ry * Math.cos(f), -rz * Math.cos(a) * Math.sin(f)]; }, nu, nv, { wrap: true }));
// 沿 Y 疊起來的截面 → 肢體、軀幹。每一站 [y, 半寬, 半深, 中心 x, 中心 z, 方正程度（2 = 橢圓，越大越方）]，兩端自動封口
export function body(st, seg = 14) {
  seg = seg_(seg, 5);
  const n = st.length, ring = (s, u) => { const [y, rx, rz = rx, cx = 0, cz = 0, q = 2] = s, a = u * TAU, S = Math.sin(a), C = Math.cos(a), f = (v) => Math.sign(v) * Math.abs(v) ** (2 / q); return [cx + rx * f(S), y, cz - rz * f(C)]; };
  const A = st[0], B = st[n - 1], L = [[A[0], 1e-4, 1e-4, A[3] || 0, A[4] || 0], ...st, [B[0], 1e-4, 1e-4, B[3] || 0, B[4] || 0]];
  return surf((u, v) => ring(L[Math.round(v * (n + 1))], u), seg, n + 1, { wrap: true, ref: [((A[3] || 0) + (B[3] || 0)) / 2, (A[0] + B[0]) / 2, ((A[4] || 0) + (B[4] || 0)) / 2] });
}
// 倒角方塊：tx、tz = 上面縮成幾倍（做楔形），sx、sz = 上面往旁邊推多少
export function box(w, h, d, b = 0.006, tx = 1, tz = 1, sx = 0, sz = 0) {
  b = Math.min(b, w * 0.45, h * 0.45, d * 0.45); const g = G(), C = {}, O = [sx / 2, 0, sz / 2];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const hw = (w / 2) * (y > 0 ? tx : 1), hd = (d / 2) * (y > 0 ? tz : 1), hh = h / 2, ox = y > 0 ? sx : 0, oz = y > 0 ? sz : 0, bx = Math.min(b, hw * 0.9), bz = Math.min(b, hd * 0.9);
    C[[x, y, z]] = [[ox + x * hw, y * (hh - b), oz + z * (hd - bz)], [ox + x * (hw - bx), y * hh, oz + z * (hd - bz)], [ox + x * (hw - bx), y * (hh - b), oz + z * hd]];
  }
  const c = (x, y, z, i) => C[[x, y, z]][i];
  for (const s of [-1, 1]) {
    flat(g, [c(s, -1, -1, 0), c(s, 1, -1, 0), c(s, 1, 1, 0), c(s, -1, 1, 0)], O, 0); flat(g, [c(-1, s, -1, 1), c(1, s, -1, 1), c(1, s, 1, 1), c(-1, s, 1, 1)], O, 0); flat(g, [c(-1, -1, s, 2), c(1, -1, s, 2), c(1, 1, s, 2), c(-1, 1, s, 2)], O, 0);
    for (const t of [-1, 1]) { flat(g, [c(s, t, -1, 0), c(s, t, 1, 0), c(s, t, 1, 1), c(s, t, -1, 1)], O, 1); flat(g, [c(s, -1, t, 0), c(s, 1, t, 0), c(s, 1, t, 2), c(s, -1, t, 2)], O, 1); flat(g, [c(-1, s, t, 1), c(1, s, t, 1), c(1, s, t, 2), c(-1, s, t, 2)], O, 1); for (const r of [-1, 1]) flat(g, [c(s, t, r, 0), c(s, t, r, 1), c(s, t, r, 2)], O, 1); }
  }
  return g;
}
// 沿一串點掃出來的管子：角、管線、辮子、繩子。r = 半徑（一個數或每點一個）；fl = 壓扁的比例
export function tube(pts, r, seg = 8, fl = 1) {
  seg = seg_(seg, 3); if (LOD < 1 && pts.length > 5) { const k = pts.map((_, i) => i).filter((i) => i % 2 === 0 || i === pts.length - 1); if (Array.isArray(r)) r = k.map((i) => r[i]); pts = k.map((i) => pts[i]); }
  const n = pts.length, R = (i) => (Array.isArray(r) ? r[i] : r), T = pts.map((p, i) => norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]))); let u = Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const F = T.map((t) => { u = norm(sub(u, mul(t, dot(u, t)))); return [u, cross(t, u)]; });
  return surf((s, v) => { const i = Math.round(v * (n + 1)), q = Math.min(n - 1, Math.max(0, i - 1)), k = i === 0 || i === n + 1 ? 1e-4 : R(q), a = s * TAU; return add(pts[q], add(mul(F[q][0], Math.cos(a) * k), mul(F[q][1], Math.sin(a) * k * fl))); }, seg, n + 1, { wrap: true, ref: pts[Math.floor(n / 2)], flip: false });
}
// 圓滑的曲線：幾個控制點 → n 個點
export const curve = (P, n = 10) => new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(...p))).getPoints(n - 1).map((v) => [v.x, v.y, v.z]);
// 平面輪廓擠出成厚片（XY 平面、厚度沿 Z），邊緣倒角：刀、鰭、耳朵、徽章
export function prism(pts, depth, b = 0.004) {
  let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } if (a < 0) pts = [...pts].reverse();
  const n = pts.length, I = pts.map((p, i) => { const q0 = pts[(i + n - 1) % n], q1 = pts[(i + 1) % n], d0 = norm([p[0] - q0[0], p[1] - q0[1], 0]), d1 = norm([q1[0] - p[0], q1[1] - p[1], 0]), m = [-(d0[1] + d1[1]), d0[0] + d1[0]], l = Math.hypot(...m) || 1, k = b / Math.max(0.35, (m[0] * -d0[1] + m[1] * d0[0]) / l); return [p[0] + (m[0] / l) * k, p[1] + (m[1] / l) * k]; });
  const g = G(), h = depth / 2, hb = Math.max(0, h - b), F = THREE.ShapeUtils.triangulateShape(I.map((p) => new THREE.Vector2(p[0], p[1])), []);
  for (const s of [-1, 1]) { const N = [0, 0, s]; for (const [x, y, z] of F) { const q = (i) => [I[i][0], I[i][1], s * h]; s > 0 ? tri(g, q(x), q(y), q(z), N, N, N) : tri(g, q(x), q(z), q(y), N, N, N); } }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = pts[i], B = pts[j], a2 = I[i], b2 = I[j], o = [(a2[0] + b2[0]) / 2 - (B[1] - A[1]) * 0.5, (a2[1] + b2[1]) / 2 + (B[0] - A[0]) * 0.5, 0]; flat(g, [[...A, -hb], [...B, -hb], [...B, hb], [...A, hb]], o, 1); for (const s of [-1, 1]) flat(g, [[...A, s * hb], [...B, s * hb], [...b2, s * h], [...a2, s * h]], [o[0], o[1], 0], 1); }
  return g;
}
export const stud = (r) => ball(r, r * 0.7, r, 6, 3, 0, 0.5);
// 沒有倒角的小方塊（編繩、縫線這種很小又很多的）
export function slab(w, h, d) { const g = G(), c = (x, y, z) => [(x * w) / 2, (y * h) / 2, (z * d) / 2]; for (const s of [-1, 1]) { flat(g, [c(s, -1, -1), c(s, 1, -1), c(s, 1, 1), c(s, -1, 1)], [0, 0, 0], 0); flat(g, [c(-1, s, -1), c(1, s, -1), c(1, s, 1), c(-1, s, 1)], [0, 0, 0], 0); flat(g, [c(-1, -1, s), c(1, -1, s), c(1, 1, s), c(-1, 1, s)], [0, 0, 0], 0); } return g; }

// ───────── 收集器：一套造型的所有零件 → 一個 BufferGeometry ─────────
const _m = new THREE.Matrix4(), _n3 = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
export class Kit {
  constructor(pal) { this.pal = pal; this.P = []; this.N = []; this.B = []; this.C = []; this.M = []; this.xf = null; }
  // 零件、色票名稱、位置、旋轉、縮放（縮放是負的 = 鏡像，會自動把面翻回來）
  add(bone, g, slot, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const S = this.pal[slot]; if (!S) throw new Error('沒有這個色票：' + slot); const b = BONES.indexOf(bone); if (b < 0) throw new Error('沒有這根骨頭：' + bone);
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)); if (this.xf) _m.premultiply(this.xf); _n3.getNormalMatrix(_m); const neg = _m.determinant() < 0;
    const [k, c, me = 0, ro = 0.8] = S, team = c === -1, col = team ? [255, 255, 255] : [(c >> 16) & 255, (c >> 8) & 255, c & 255];
    for (let i = 0; i < g.p.length; i += 9) for (const j of neg ? [0, 6, 3] : [0, 3, 6]) {
      _v.set(g.p[i + j], g.p[i + j + 1], g.p[i + j + 2]).applyMatrix4(_m); this.P.push(_v.x, _v.y, _v.z);
      _v.set(g.n[i + j], g.n[i + j + 1], g.n[i + j + 2]).applyMatrix3(_n3).normalize(); this.N.push(_v.x * 127, _v.y * 127, _v.z * 127, 0);
      this.B.push(b); this.C.push(col[0], col[1], col[2], team ? 255 : 0); this.M.push(k * 10, me * 255, ro * 255, g.e[(i + j) / 3] * 255);
    }
    return this;
  }
  // 左右各做一份：fn(骨頭字尾 'R' | 'L', +1 | -1)
  both(fn) { fn('R', 1); fn('L', -1); return this; }
  geometry() {
    const n = this.P.length / 3, g = new THREE.BufferGeometry(), I = new Uint8Array(n * 4), W = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { I[i * 4] = this.B[i]; W[i * 4] = 255; }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.N), 4, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true));
    g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(this.C), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(this.M), 4, true));
    return g;
  }
}

// ───────── 材質 ─────────
export const HT = { value: 0 };   // 時間（秒）：熔岩流動、霓虹脈動、極光。所有角色共用
const HEAD = /* glsl */`
varying vec3 vOp; varying vec4 vHc, vHm; uniform vec3 uTeam; uniform float uHT, uWear, uFlash, uPS;
float hh(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float hn(vec3 p) { p += 400.; vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hh(i), hh(i + vec3(1., 0., 0.)), f.x), mix(hh(i + vec3(0., 1., 0.)), hh(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(hh(i + vec3(0., 0., 1.)), hh(i + vec3(1., 0., 1.)), f.x), mix(hh(i + vec3(0., 1., 1.)), hh(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }
vec2 vor(vec3 p) { vec3 i = floor(p), f = fract(p); vec2 d = vec2(9.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(x, y, z), c = i + g + 200.; vec3 r = g + vec3(hh(c), hh(c + 7.7), hh(c + 15.3)) - f; float l = length(r); if (l < d.x) d = vec2(l, d.x); else if (l < d.y) d.y = l; } return d; }
`;
// 每一種材質：算出底色 hC、金屬 hM、粗糙 hR、透明漆 hK、自發光 hE、表面高低 hH（公尺）。B(f) = 紋路細到比一個像素還小時淡掉
const KINDS = /* glsl */`
vec3 hC = mix(pow(vHc.rgb, vec3(2.2)), uTeam, step(.5, vHc.a)), hE = vec3(0.), p = vOp; float hk = floor(vHm.x * 25.5 + .5), hM = vHm.y, hR = vHm.z, ed = 1. - smoothstep(0., .0085, (1. - vHm.w) * .1), hK = 0., hH = 0., fp = max(length(dFdx(vOp)), length(dFdy(vOp)));
#define HB(f) smoothstep(.9, .25, fp * f)
if (hk < .5 || hk == 12.) {                                       // 布：皺褶、織紋、防撕裂格線；12 = 迷彩
  float w = hn(vec3(p.x * 17., p.y * 34., p.z * 17.)), w2 = hn(vec3(p.xz * 34., p.y * 60.).xzy + 5.), g = max(smoothstep(.93, 1., sin(p.x * 560. + p.z * 560.)), smoothstep(.93, 1., sin(p.y * 560.)));
  hH = (1. - abs(w * 2. - 1.)) * .0042 + (1. - abs(w2 * 2. - 1.)) * .0014 + (sin(p.x * 3800. + p.z * 3800.) * sin(p.y * 3800.)) * .00006 * HB(1200.) + g * .00022 * HB(240.);
  if (hk > 1.) { vec3 c0 = hC; float a = hn(p * 13.) * .65 + hn(p * 27. + 9.) * .35, b = hn(p * 15. + 31.) * .65 + hn(p * 31.) * .35; hC = mix(hC, c0 * vec3(.34, .40, .36), smoothstep(.52, .54, a)); hC = mix(hC, c0 * vec3(1.55, 1.2, .95), smoothstep(.57, .59, b)); hC = mix(hC, c0 * .14, smoothstep(.63, .65, hn(p * 19. + 70.))); }
  hC *= (.72 + .5 * hn(p * 9. + 3.)) * (.82 + .32 * w); hR = clamp(hR + .06, .5, 1.);
} else if (hk < 1.5) {                                            // 皮：毛孔、摺痕，邊緣磨白
  float a = hn(p * 380.), b = hn(p * 26.), c = hn(vec3(p.xz * 40., p.y * 90.).xzy); hH = a * .00034 * HB(380.) + (1. - abs(c * 2. - 1.)) * .0012; hC *= .72 + .55 * b; hC = mix(hC, hC * 1.9 + .02, smoothstep(.5, 1.1, ed * .8 + b * .4) * uWear); hR = clamp(hR + (b - .5) * .3, .28, 1.); hK = .15;
} else if (hk < 2.5) {                                            // 烤漆甲片：亮片、刮痕，邊緣磨出底下的金屬
  float a = hn(p * 70.), b = hn(p * 14.), sc = smoothstep(.80, .86, hn(vec3(p.x * 30. + p.y * 60., p.y * 420., p.z * 30.))) * smoothstep(.45, .7, b) * HB(420.); float w = clamp(smoothstep(.62, .95, ed * .72 + a * .42) * .8 + sc * .5, 0., 1.) * uWear;
  hC *= .9 + .2 * b; hR = hR + (a - .5) * .10; hC = mix(hC, vec3(.56, .55, .53), w); hM = mix(hM, .95, w); hR = mix(hR, .38, w); hK = (1. - w) * .9; hH = -sc * .0002 + (hh(floor(p * 1400.)) - .5) * .00005 * HB(1400.);
} else if (hk < 3.5) { float a = hn(p * vec3(60., 260., 60.)), b = hn(p * 18.); hC *= .86 + .28 * b; hR = clamp(hR + (a - .5) * .22 * HB(200.) + (b - .5) * .16, .12, 1.); hC = mix(hC, hC * 1.5 + .06, smoothstep(.4, 1., ed) * .6);   // 金屬
} else if (hk < 4.5) {                                            // 碳纖：斜紋編織，蓋一層亮漆
  vec3 n = abs(normalize(cross(dFdx(p), dFdy(p)))); vec2 q = (n.x > n.y && n.x > n.z ? p.zy : n.y > n.z ? p.xz : p.xy) * 190.; vec2 c = floor(q); float d = mod(c.x + c.y, 4.) < 2. ? 1. : 0.; vec2 f = fract(q) - .5; float th = mix(f.x, f.y, d); hC *= mix(1., mix(.55, 1.75, d) * (1. - 1.6 * th * th), HB(190.)); hM = .35; hR = .42; hK = 1.; hH = (.25 - th * th) * .0003 * HB(190.); hC = mix(hC, vec3(.3), ed * .35);
} else if (hk < 5.5) { float a = hn(p * 240.), b = hn(p * 20.); hC *= .85 + .3 * b; hH = a * .0003 * HB(240.); hC += ed * .012;                  // 橡膠、聚合物
} else if (hk < 6.5) {                                            // 龍鱗：一排一排疊下來。金屬度那一格 > .5 = 軀幹（圈比較大）
  float R = vHm.y > .5 ? .155 : .068; vec2 q = vec2(atan(p.x, -p.z) * R, p.y) / vec2(.024, .017); float best = 0., cid = 0., tip = 0.;
  for (int j = 0; j < 3; j++) { float row = floor(q.y) + float(j) - 1.; vec2 g = vec2(q.x + mod(row, 2.) * .5, q.y - row); float cx = floor(g.x); vec2 l = vec2(g.x - cx - .5, g.y - 1.); float r = length(l * vec2(1.05, .62)); if (l.y < .6 && r < .62) { best = 1. - r; cid = hh(vec3(cx, row, 3.)); tip = r; break; } }
  float k = HB(50.); hC *= mix(1., (.55 + .7 * cid) * (.45 + 1.25 * tip), k); hC = mix(hC, hC * 2.2 + vec3(.05), smoothstep(.50, .60, tip) * .55 * k); hH = -tip * .004 * k; hM = .55; hR = .30 + .25 * cid; hK = .7;
} else if (hk < 7.5) { p *= uPS;                                            // 熔岩：黑岩裂縫裡流著岩漿
  vec2 d = vor(p * 12.5 + hn(p * 24.) * .6); float cr = d.y - d.x, a = hn(p * 60.), b = hn(p * 26.), fl = hn(p * 7. + vec3(0., uHT * .5, uHT * .1)), z = smoothstep(.30, .78, hn(p * 5.5 + 40.) * .6 + fl * .55); float hot = smoothstep(.022 + .085 * z, .0, cr) * (.25 + 1.1 * z) * (.86 + .14 * sin(uHT * 1.7 + p.y * 9.));
  hE = vec3(1.5, .13, .006) * hot + vec3(2.2, .75, .06) * pow(hot, 3.) + vec3(.30, .022, 0.) * smoothstep(.34, .0, cr) * z; hC *= .45 + .7 * a + .5 * b; hH = smoothstep(.0, .16, cr) * .006 + a * .0012 + b * .002; hR = .62 + .25 * a; hM = 0.;
} else if (hk < 8.5) { float s = .82 + .18 * sin(uHT * 2.4 + p.y * 5.), r = hM > .01 ? .35 + 1.5 * pow(.5 + .5 * sin(p.y * 13. + p.x * 5. - uHT * 5.), 5.) : 1.; hE = hC * (vHm.z * 2.5) * s * r; hC *= .5; hM = 0.; hR = .35;   // 發光：金屬度 > 0 = 光會沿著身體跑
} else if (hk < 9.5) { hE = hC * hM * (.55 + .45 * smoothstep(-.02, .03, sin(p.y * 210.) * .02)) * 1.35; hC *= .10; hM = .75; hR = min(hR, .14); hK = 1.;   // 面鏡：金屬度 = 自己發多少光
} else if (hk < 10.5) { float a = hn(p * 30.); hC *= .8 + .4 * a; hM = .55; hR = .16 + .14 * a; hK = 1.; hC = mix(hC, vec3(.9), ed * .4);   // 極光（顏色在算完法線後加）
} else if (hk < 11.5) { float a = hn(p * 34.), b = hn(p * 110.), c = vor(p * 17.).y - vor(p * 17.).x; hC *= .62 + .5 * a; hC = mix(hC * vec3(.42, .34, .26), hC, smoothstep(.0, .10, c * (.6 + a)) * .35 + .65); hH = b * .0005 * HB(110.) + smoothstep(0., .05, c) * .0006; hC = mix(hC, hC * 1.35, ed * .5);   // 骨頭
} else if (hk < 13.5) { p *= uPS;                                           // 雕花金屬：捲草紋凹下去，凹處發黑
  float s = sin(p.x * 150. + 3.2 * sin(p.y * 62. + 1.)) * sin(p.y * 150. + 3.2 * sin((p.x + p.z) * 62.)), gr = smoothstep(.20, .04, abs(s)) * HB(120.), a = hn(p * 22.); hC *= (.82 + .34 * a) * (1. - .62 * gr); hR = clamp(hR + gr * .3 + (a - .5) * .14, .1, 1.); hH = -gr * .0009; hC = mix(hC, hC * 1.45 + .05, smoothstep(.5, 1., ed) * .6);
} else { float a = hn(vec3(p.xz * 210., p.y * 62.).xzy), b = hn(p * 34.); hC *= .55 + .55 * a * mix(1., HB(200.) + .4, .6) + .35 * b; hH = (a * .0026 + b * .006) * HB(120.); hR = 1.; }   // 毛
`;
const CAPE = /* glsl */`
{ vec2 q = vHq; float e = min(q.x, 1. - q.x), tn = hn(vec3(q.x * 9., 3., uCape.w)) * .55 + hn(vec3(q.x * 26., 9., uCape.w)) * .45;                        // 披風：下緣破爛、鑲邊、背面換襯裡
  if (uCape.x > 0. && (q.y > 1. - uCape.x * tn * 1.15 || (e < .05 * uCape.x * hn(vec3(q.y * 22., q.x > .5 ? 1. : 7., 0.)) * 3. && q.y > .25))) discard;
  if (uCape.x > .2 && q.y > .5 && hn(vec3(q * vec2(13., 9.), uCape.w)) > .97 - .16 * uCape.x) discard;
  float bd = min(e * uCape2.x, (1. - q.y) * uCape2.y), tr = uCape.y * smoothstep(.040, .036, bd) * smoothstep(.012, .016, bd) + uCape.y * smoothstep(.054, .052, bd) * smoothstep(.047, .049, bd);
  vec2 c = (q - vec2(.5, .44)) * uCape2; float R = length(c), A = atan(c.x, -c.y), em = 0.;
  if (uCape.z == 1.) em = max(smoothstep(.052, .050, R), smoothstep(.115, .112, R) * step(.062, R) * step(.35, cos(A * 12.)) * smoothstep(.0, .02, .115 - R + .02 * cos(A * 12.)));                            // 太陽
  if (uCape.z == 2.) em = smoothstep(.095, .092, R) * smoothstep(.078, .081, length(c - vec2(0., -.035)));                                                                                                        // 新月
  if (uCape.z == 3.) for (int i = -1; i <= 1; i++) { float x = c.x - float(i) * .034 - .05 * c.y * float(i) - .12 * c.y * c.y * 8. * .1; em = max(em, smoothstep(.0, .002, .0105 * smoothstep(.11, -.09, abs(c.y) + .02 * abs(float(i))) - abs(x))); }   // 三道爪痕
  if (uCape.z == 4.) { vec2 h = abs(c); em = smoothstep(.0, .003, .085 - max(h.x * .866 + h.y * .5, h.y)) * smoothstep(.0, .003, max(h.x * .866 + h.y * .5, h.y) - .066) + smoothstep(.0, .003, .035 - max(h.x * .866 + h.y * .5, h.y)); }  // 六角晶
  float on = clamp(max(tr, gl_FrontFacing ? em : 0.), 0., 1.); if (!gl_FrontFacing) hC = uLine * (.7 + .5 * hn(p * 12.)); hC = mix(hC, uTrim, on); hM = mix(hM, .85, on * uCape3); hR = mix(hR, .34, on * uCape3); hE += uTrim * on * (1. - uCape3) * 1.1 * (.75 + .25 * sin(uHT * 2.2 + q.y * 9.)); }
`;
// 角色材質。opt.cape = 披風用（兩面都畫、多幾個參數）；opt.view = 第一人稱的手
export function heroMat(opt = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1, side: opt.cape ? THREE.DoubleSide : THREE.FrontSide });
  const U = m.userData.U = { uTeam: { value: new THREE.Color(0xffffff) }, uHT: HT, uWear: { value: 0.7 }, uFlash: { value: 0 }, uPS: { value: opt.view ? 1.9 : 1 } };
  if (opt.cape) { m.defines.HCAPE = 1; Object.assign(U, { uCape: { value: new THREE.Vector4() }, uCape2: { value: new THREE.Vector2(0.5, 1) }, uCape3: { value: 1 }, uTrim: { value: new THREE.Color() }, uLine: { value: new THREE.Color() } }); }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC, aM; varying vec3 vOp; varying vec4 vHc, vHm;\n#ifdef HCAPE\nattribute vec2 aQ; varying vec2 vHq;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp = position; vHc = aC; vHm = aM;\n#ifdef HCAPE\nvHq = aQ; vOp = vec3(aQ.x * .5, -aQ.y, 0.);\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD + '#ifdef HCAPE\nvarying vec2 vHq; uniform vec4 uCape; uniform vec2 uCape2; uniform float uCape3; uniform vec3 uTrim, uLine;\n#endif\n')
      .replace('#include <map_fragment>', KINDS + '\n#ifdef HCAPE\n' + CAPE + '\n#endif\ndiffuseColor.rgb = hC;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(hR, .05, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = hM;')
      .replace('#include <normal_fragment_maps>', 'vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), R1 = cross(sY, normal), R2 = cross(normal, sX); float dt3 = dot(sX, R1); vec3 pn = abs(dt3) * normal - sign(dt3) * faceDirection * (dFdx(hH) * R1 + dFdy(hH) * R2); if (dot(pn, pn) > 0.) normal = normalize(pn);')
      .replace('#include <emissivemap_fragment>', `if (hk == 10.) {                                                          // 極光：看的角度和時間不同，顏色在綠、青、紫之間流動
  float nv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.), w = nv * .8 + vOp.y * 2.2 + uHT * .16 + hn(vOp * 6. + uHT * .25) * .9; vec3 a = mix(mix(vec3(.05, 1., .55), vec3(.08, .75, 1.), .5 + .5 * sin(w * 6.28)), vec3(.62, .22, 1.), smoothstep(.2, 1., sin(w * 4.1 + 1.7))); hE += a * (pow(1. - nv, 2.2) * 1.5 + .10 + .35 * smoothstep(.55, .8, hn(vec3(vOp.xz * 9., vOp.y * 3. - uHT * .5)))); diffuseColor.rgb = mix(diffuseColor.rgb, a * .7, .35); }
if (hk == 14.) { float nv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.); diffuseColor.rgb *= 1. + .9 * pow(1. - nv, 2.); }
totalEmissiveRadiance += hE + uFlash;`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= hK;');
  };
  return m;
}

// 把一塊現成的幾何（第一人稱的手指、手掌）整塊塗成同一個色票
export function tint(geo, S) {
  const n = geo.attributes.position.count, C = new Uint8Array(n * 4), M = new Uint8Array(n * 4), t = S[1] === -1, c = t ? [255, 255, 255, 255] : [(S[1] >> 16) & 255, (S[1] >> 8) & 255, S[1] & 255, 0];
  for (let i = 0; i < n; i++) { C.set(c, i * 4); M.set([S[0] * 10, (S[2] || 0) * 255, (S[3] ?? 0.8) * 255, 0], i * 4); } geo.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); geo.setAttribute('aM', new THREE.BufferAttribute(M, 4, true));
}

// ───────── 會飄的布：披風、圍巾 ─────────
// 每個點自己受重力、慣性、風，彼此用固定長度拉住，再推出身體和地面外面。在世界座標裡算，所以跑、跳、轉身、倒地都會自然跟著動
const _w = new THREE.Vector3(), _c0 = new THREE.Vector3(), _c1 = new THREE.Vector3(), _bk = new THREE.Vector3(), _inv = new THREE.Matrix4(), _o = new THREE.Vector3(), _mid = new THREE.Vector3();
export class Cloth {
  // o：c 幾欄、r 幾列、w0/w1 上下寬度、len 長度、bone 掛在哪根骨頭、at(u) → 掛點（骨頭座標）、body 要不要避開身體
  constructor(mesh) { this.mesh = mesh; this.on = false; this.o = null; }
  set(o, pal) {
    this.on = !!o; this.mesh.visible = this.on; if (!o) return; this.o = o; const n = (o.strips || 1) * o.c * o.r; this.n = n; this.x = new Float32Array(n * 3); this.px = new Float32Array(n * 3); this.fresh = true;
    const g = new THREE.BufferGeometry(), q = new Float32Array(n * 2), C = new Uint8Array(n * 4), M = new Uint8Array(n * 4), ix = [], S = pal[o.slot], col = S[1] === -1 ? [255, 255, 255, 255] : [(S[1] >> 16) & 255, (S[1] >> 8) & 255, S[1] & 255, 0];
    for (let s = 0; s < (o.strips || 1); s++) for (let j = 0; j < o.r; j++) for (let i = 0; i < o.c; i++) { const k = (s * o.r + j) * o.c + i; q.set([i / (o.c - 1), j / (o.r - 1)], k * 2); C.set(col, k * 4); M.set([S[0] * 10, (S[2] || 0) * 255, (S[3] ?? 0.8) * 255, 0], k * 4); if (i < o.c - 1 && j < o.r - 1) ix.push(k, k + o.c, k + 1, k + 1, k + o.c, k + o.c + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aQ', new THREE.BufferAttribute(q, 2)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(M, 4, true)); g.setIndex(ix);
    this.mesh.geometry.dispose(); this.mesh.geometry = g; this.pin = []; this.rest = [];
    for (let s = 0; s < (o.strips || 1); s++) for (let i = 0; i < o.c; i++) this.pin.push(new THREE.Vector3(...o.at(o.c > 1 ? i / (o.c - 1) : 0.5, s)));
    const U = this.mesh.material.userData.U, lin = (c) => new THREE.Color(c); U.uCape.value.set(o.tat || 0, o.trim === undefined ? 0 : 1, o.emblem || 0, o.seed || 1); U.uCape2.value.set((o.w0 + o.w1) / 2, o.len); U.uCape3.value = o.glow ? 0 : 1; U.uTrim.value.copy(lin(o.trim ?? 0xffffff)); U.uLine.value.copy(lin(o.line ?? S[1])); U.uWear.value = 0.5;
  }
  reset() { this.fresh = true; }
  update(dt, rp) {
    if (!this.on || !rp.group.visible) { this.fresh = true; return; }
    const o = this.o, c = o.c, r = o.r, sc = rp.group.scale.x, B = rp.bone, x = this.x, px = this.px; rp.group.updateMatrixWorld(true); const bm = B[o.bone || 'torso'].matrixWorld, strips = o.strips || 1;
    // 身體的膠囊（世界座標）：軀幹、大腿、小腿
    const cap = this.cap || (this.cap = Array.from({ length: 5 }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0 }))), at = (v, b, y) => v.set(0, y, 0).applyMatrix4(B[b].matrixWorld);
    at(cap[0].a, 'pelvis', -0.02); at(cap[0].b, 'torso', 0.2); cap[0].r = 0.125 * sc; at(cap[1].a, 'thR', 0); at(cap[1].b, 'thR', -0.43); at(cap[2].a, 'thL', 0); at(cap[2].b, 'thL', -0.43); at(cap[3].a, 'shR', 0); at(cap[3].b, 'shR', -0.4); at(cap[4].a, 'shL', 0); at(cap[4].b, 'shL', -0.4); for (let i = 1; i < 5; i++) cap[i].r = (i < 3 ? 0.125 : 0.1) * sc;
    _bk.set(0, 0, 1).transformDirection(B.torso.matrixWorld); _mid.set(0, 0, 1).transformDirection(B.pelvis.matrixWorld); _bk.lerp(_mid, 0.5).normalize(); _o.setFromMatrixPosition(B.torso.matrixWorld);
    const ly = (o.len / (r - 1)) * sc, wd = (j) => ((o.w0 + (o.w1 - o.w0) * (j / (r - 1))) / (c - 1)) * sc, gy = rp.group.position.y + 0.012;
    _w.copy(this.pin[0]).applyMatrix4(bm); const jump = this.fresh ? 9 : Math.hypot(_w.x - x[0], _w.y - x[1], _w.z - x[2]);
    if (jump > 1.6) { this.fresh = false; for (let s = 0; s < strips; s++) for (let i = 0; i < c; i++) { _w.copy(this.pin[s * c + i]).applyMatrix4(bm); for (let j = 0; j < r; j++) { const k = ((s * r + j) * c + i) * 3; px[k] = x[k] = _w.x + _bk.x * 0.03 * j; px[k + 1] = x[k + 1] = Math.max(gy, _w.y - ly * j); px[k + 2] = x[k + 2] = _w.z + _bk.z * 0.03 * j; } } this.acc = 0; for (let i = 0; i < 40; i++) this._step(1 / 90, bm, ly, wd, gy, sc, strips); }
    else { this.acc = Math.min(0.05, (this.acc || 0) + dt); while (this.acc >= 1 / 90) { this.acc -= 1 / 90; this._step(1 / 90, bm, ly, wd, gy, sc, strips); } this._pin(bm, strips); }
    // 換回角色座標 + 算法線
    _inv.copy(rp.group.matrixWorld).invert(); const P = this.mesh.geometry.attributes.position, N = this.mesh.geometry.attributes.normal, a = P.array, nn = N.array;
    for (let i = 0; i < this.n; i++) { _w.set(x[i * 3], x[i * 3 + 1], x[i * 3 + 2]).applyMatrix4(_inv); a[i * 3] = _w.x; a[i * 3 + 1] = _w.y; a[i * 3 + 2] = _w.z; }
    for (let s = 0; s < strips; s++) for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) { const id = (ii, jj) => ((s * r + jj) * c + ii) * 3, l = id(Math.max(0, i - 1), j), q = id(Math.min(c - 1, i + 1), j), u = id(i, Math.max(0, j - 1)), d = id(i, Math.min(r - 1, j + 1)); _c0.set(a[q] - a[l], a[q + 1] - a[l + 1], a[q + 2] - a[l + 2]); _c1.set(a[u] - a[d], a[u + 1] - a[d + 1], a[u + 2] - a[d + 2]); _c0.cross(_c1).normalize(); const k = id(i, j); nn[k] = _c0.x; nn[k + 1] = _c0.y; nn[k + 2] = _c0.z; }
    P.needsUpdate = N.needsUpdate = true;
  }
  _pin(bm, strips) { const { c, r } = this.o; for (let s = 0; s < strips; s++) for (let i = 0; i < c; i++) { _w.copy(this.pin[s * c + i]).applyMatrix4(bm); const k = (s * r * c + i) * 3; this.x[k] = _w.x; this.x[k + 1] = _w.y; this.x[k + 2] = _w.z; } }
  _step(dt, bm, ly, wd, gy, sc, strips) {
    const { c, r } = this.o, x = this.x, px = this.px, light = this.o.light || 0, g = -9.8 * dt * dt * (1 - light * 0.75), t = HT.value; this._pin(bm, strips);
    for (let i = 0; i < this.n; i++) { if (Math.floor(i / c) % r === 0) continue; const k = i * 3, ph = t * 1.9 + x[k] * 1.3 + (i % c) * 0.7 + Math.floor(i / c) * 0.45, w = (0.5 + light) * dt * dt; const vx = (x[k] - px[k]) * 0.975, vy = (x[k + 1] - px[k + 1]) * 0.975, vz = (x[k + 2] - px[k + 2]) * 0.975; px[k] = x[k]; px[k + 1] = x[k + 1]; px[k + 2] = x[k + 2]; x[k] += vx + (Math.sin(ph) * 1.6 + _bk.x * (0.9 + light * 5)) * w; x[k + 1] += vy + g + Math.sin(ph * 1.7) * light * 4 * w; x[k + 2] += vz + (Math.cos(ph * 0.8) * 1.6 + _bk.z * (0.9 + light * 5)) * w; }
    const link = (a, b, L, fa) => { const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, k = (d - L) / d, wa = fa ? 0 : 0.5, wb = fa ? 1 : 0.5; x[a] += dx * k * wa; x[a + 1] += dy * k * wa; x[a + 2] += dz * k * wa; x[b] -= dx * k * wb; x[b + 1] -= dy * k * wb; x[b + 2] -= dz * k * wb; };
    for (let it = 0; it < 5; it++) {
      for (let s = 0; s < strips; s++) for (let j = 1; j < r; j++) for (let i = 0; i < c; i++) { const k = ((s * r + j) * c + i) * 3; link(k - c * 3, k, ly, j === 1); if (i) link(k - 3, k, wd(j), false); }
      for (let i = 0; i < this.n; i++) {
        const row = Math.floor(i / c) % r; if (!row) continue; const k = i * 3;
        if (!this.o.free) { const m = (0.135 + 0.05 * Math.min(1, row / 4)) * sc, d = (x[k] - _o.x) * _bk.x + (x[k + 1] - _o.y) * _bk.y + (x[k + 2] - _o.z) * _bk.z; if (d < m) { x[k] += _bk.x * (m - d); x[k + 1] += _bk.y * (m - d); x[k + 2] += _bk.z * (m - d); } }   // 永遠在背後
        for (const q of this.cap) { _c0.subVectors(q.b, q.a); _c1.set(x[k] - q.a.x, x[k + 1] - q.a.y, x[k + 2] - q.a.z); const h = Math.max(0, Math.min(1, _c1.dot(_c0) / Math.max(1e-6, _c0.lengthSq()))); _c1.addScaledVector(_c0, -h); const d = _c1.length(); if (d < q.r && d > 1e-5) { const f = (q.r - d) / d; x[k] += _c1.x * f; x[k + 1] += _c1.y * f; x[k + 2] += _c1.z * f; } }
        if (x[k + 1] < gy) { x[k + 1] = gy; px[k] += (x[k] - px[k]) * 0.4; px[k + 2] += (x[k + 2] - px[k + 2]) * 0.4; }
      }
    }
  }
}
