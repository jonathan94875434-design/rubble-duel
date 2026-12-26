import { BS } from './config.js';

// 自然地形的工具：在蓋好的地圖上加起伏、坑洞、瓦礫堆、崩塌的牆頭、河流小溪、樹。maps.js 每張地圖蓋到最後呼叫。
// 全部由固定的亂數算出來，兩個玩家各自蓋出來的一模一樣；而且一定對稱（rot = 繞中心轉 180°、mir = 南北對折、rot4 = 轉 90° 四份、none = 不對稱）。
// 起伏會自動避開建築、門口、出生點、補給品：離它們越近越平，所以不會擋路。
const AIR = 0, GROUND = 2, CONCRETE = 3, BRICK = 4, WALL = 7, SANDGROUND = 12, PLASTER = 13, ROCK = 14, GRASS = 15, DIRT = 19, STONE = 20, LOG = 21, RUBBLE = 22, CLIFF = 23;
const SOFT = new Set([GROUND, SANDGROUND, ROCK, GRASS, DIRT, RUBBLE, CONCRETE]);

export const rnd = (a, b = 0, c = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
export const noise = (x, z, s = 0) => { const a = Math.floor(x), b = Math.floor(z); let f = x - a, g = z - b; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const p = rnd(a, b, s), q = rnd(a + 1, b, s), r = rnd(a, b + 1, s), t = rnd(a + 1, b + 1, s); return (p + (q - p) * f) * (1 - g) + (r + (t - r) * f) * g; };
export const fbm = (x, z, s = 0) => noise(x, z, s) * 0.58 + noise(x * 2.1 + 7, z * 2.1, s + 1) * 0.28 + noise(x * 4.3, z * 4.3 + 3, s + 2) * 0.14;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Land {
  // G = 這一層地面站立的高度（方塊）；keep = [[x, z, 半徑], …] 要保持平坦的地方（方塊座標）
  constructor(w, G, sym = 'rot', seed = 1, keep = []) {
    this.w = w; this.G = G; this.sym = sym; this.seed = seed; this.keep = keep; this.X = w.X; this.Z = w.Z;
  }
  // 一個位置的所有對稱位置
  images(x, z) {
    const X = this.X - 1, Z = this.Z - 1;
    return this.sym === 'rot' ? [[x, z], [X - x, Z - z]] : this.sym === 'mir' ? [[x, z], [x, Z - z]] : this.sym === 'rot4' ? [[x, z], [X - z, x], [X - x, Z - z], [z, Z - x]] : [[x, z]];
  }
  // 對稱的雜訊，大約 0..1
  n(x, z, f, s = 0) { const im = this.images(x, z); let v = 0; for (const [a, b] of im) v += fbm(a * f, b * f, this.seed * 13 + s); v /= im.length; return clamp(0.5 + (v - 0.5) * (im.length > 1 ? 1.75 : 1.25), 0, 1); }

  // 每一格離「不能動的東西」多遠（方塊）。空曠 = 腳下是地面、上面 5 格都是空的、沒有水
  scan() {
    const { w, X, Z, G } = this, d = this.d = new Float32Array(X * Z).fill(999);
    for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) {
      let ok = x > 1 && z > 1 && x < X - 2 && z < Z - 2 && SOFT.has(w.get(x, G - 1, z)) && !w.wl[x + z * X]; for (let y = G; ok && y < G + 5; y++) if (w.get(x, y, z)) ok = false;
      if (!ok) d[x + z * X] = 0;
    }
    const P = (i, j, c) => { const v = d[j] + c; if (v < d[i]) d[i] = v; };
    for (let z = 1; z < Z; z++) for (let x = 1; x < X - 1; x++) { const i = x + z * X; P(i, i - 1, 1); P(i, i - X, 1); P(i, i - X - 1, 1.41); P(i, i - X + 1, 1.41); }
    for (let z = Z - 2; z >= 0; z--) for (let x = X - 2; x > 0; x--) { const i = x + z * X; P(i, i + 1, 1); P(i, i + X, 1); P(i, i + X + 1, 1.41); P(i, i + X - 1, 1.41); }
    for (const [kx, kz, r] of this.keep) for (const [a, b] of this.images(kx, kz)) for (let z = Math.max(0, Math.floor(b - r - 14)); z < Math.min(Z, b + r + 14); z++) for (let x = Math.max(0, Math.floor(a - r - 14)); x < Math.min(X, a + r + 14); x++) { const i = x + z * X; d[i] = Math.min(d[i], Math.max(0, Math.hypot(x - a, z - b) - r)); }
    return d;
  }

  // 起伏：最高 up 格、最低 down 格（一格半公尺）。f = 頻率（越小越平緩）；top／fill／pit = 表面、裡面、窪地底的材料
  relief({ up = 2, down = 0, f = 0.055, bias = 0, top = GRASS, fill = DIRT, pit = DIRT, margin = 2, run = 2.2, zone = null } = {}) {
    const { w, X, Z, G } = this, d = this.scan(), H = new Int8Array(X * Z);
    for (let z = 2; z < Z - 2; z++) for (let x = 2; x < X - 2; x++) {
      const i = x + z * X, lim = (d[i] - margin) / run; if (lim < 1 || (zone && !zone(x, z))) continue;
      const v = clamp((this.n(x, z, f) - 0.5 + bias) * 5, -1, 1); let h = v > 0 ? v * up : v * down; h = clamp(h, -lim, lim); H[i] = Math.trunc(h);
    }
    // 任兩格最多差一階，才走得上去
    for (let p = 0; p < 6; p++) for (let z = 2; z < Z - 2; z++) for (let x = 2; x < X - 2; x++) { const i = x + z * X; if (H[i] > 0) H[i] = Math.min(H[i], H[i - 1] + 1, H[i + 1] + 1, H[i - X] + 1, H[i + X] + 1); else if (H[i] < 0) H[i] = Math.max(H[i], H[i - 1] - 1, H[i + 1] - 1, H[i - X] - 1, H[i + X] - 1); }
    for (let z = 2; z < Z - 2; z++) for (let x = 2; x < X - 2; x++) {
      const h = H[x + z * X]; if (!h) continue;
      if (h > 0) { w.set(x, G - 1, z, fill); for (let y = G; y < G + h; y++) w.set(x, y, z, y === G + h - 1 ? top : fill); }
      else { const b = Math.max(2, G + h); for (let y = b; y < G; y++) w.set(x, y, z, AIR); w.set(x, b - 1, z, pit); }
    }
    return this;
  }

  // 地面換材料：草長出來、泥土露出來、碎石散一地。f = 一塊多大、thr = 多少地方要換（越大越少）、edge = 邊緣多碎
  patch(type, { f = 0.09, thr = 0.6, s = 30, edge = 0.10, zone = null, on = SOFT } = {}) {
    const { w, X, Z, G } = this; for (let z = 2; z < Z - 2; z++) for (let x = 2; x < X - 2; x++) { if (w.get(x, G, z) || !on.has(w.get(x, G - 1, z)) || w.wl[x + z * X] || (zone && !zone(x, z))) continue; const [a, b] = this.images(x, z).reduce((p, q) => (q[0] + q[1] * X < p[0] + p[1] * X ? q : p)); if (this.n(x, z, f, s) > thr + (rnd(a, b, s) - 0.5) * edge) w.set(x, G - 1, z, type); }
    return this;
  }
  // 窪地積水：挖一塊不規則的淺坑，裝到 level 公尺深。r = 大概的半徑、depth = 挖幾格
  pond(cx, cz, r, { depth = 1, level = 0.36, bed = DIRT, rz = r, shore = null, wob = 0.5 } = {}) {
    const { w, X, G } = this; let k = 0;
    for (const [a, b] of this.images(cx, cz)) { const turn = this.sym === 'rot4' && k++ % 2, ra = turn ? rz : r, rb = turn ? r : rz; for (let z = Math.floor(b - rb * 1.5 - 2); z <= b + rb * 1.5 + 2; z++) for (let x = Math.floor(a - ra * 1.5 - 2); x <= a + ra * 1.5 + 2; x++) {
      if (x < 3 || z < 3 || x > X - 4 || z > this.Z - 4 || w.get(x, G, z) || !SOFT.has(w.get(x, G - 1, z))) continue; const q = Math.hypot((x - a) / ra, (z - b) / rb) + (this.n(x, z, 0.17, 33) - 0.5) * wob * 2;
      if (q < 1) { const d = Math.max(1, Math.min(depth, Math.ceil((1 - q) * Math.min(ra, rb) / 1.5))); for (let i = 1; i <= d; i++) if (G - i >= 2) w.set(x, G - i, z, AIR); w.set(x, Math.max(1, G - d - 1), z, bed); w.wl[x + z * X] = (G - 1) * BS + level; } else if (shore !== null && q < 1.35) w.set(x, G - 1, z, shore);
    } }
    return this;
  }
  // 一堆東西（土丘、瓦礫、沙堆、大石頭）：只填空的格子。r = 半徑、h = 高度（格）；ry 不給 = 圓的
  pile(cx, cz, r, h, fill, top = fill, rz = r, y0 = this.G) {
    const { w } = this; let k = 0;
    for (const [a, b] of this.images(cx, cz)) {
      const turn = this.sym === 'rot4' && k++ % 2, ra = turn ? rz : r, rb = turn ? r : rz;
      for (let z = Math.floor(b - rb); z <= b + rb; z++) for (let x = Math.floor(a - ra); x <= a + ra; x++) {
        const q = Math.hypot((x - a) / ra, (z - b) / rb); if (q >= 1) continue;
        const hh = Math.round((1 - q * q) * h * (0.72 + 0.56 * this.n(x, z, 0.21, 5))); let last = -1;
        for (let y = y0; y < y0 + hh && y < w.Y - 1; y++) if (!w.get(x, y, z)) { w.set(x, y, z, fill); last = y; }
        if (last >= 0 && top !== fill) w.set(x, last, z, top);
      }
    }
    return this;
  }
  // 彈坑：中間凹下去、外面一圈翻出來的土
  crater(cx, cz, r, depth = 1, pit = DIRT, rim = DIRT) {
    const { w, G } = this, D = this.scan(); // 離牆、柱子一格半以內不挖，牆腳才不會懸空
    for (const [a, b] of this.images(cx, cz)) for (let z = Math.floor(b - r - 5); z <= b + r + 5; z++) for (let x = Math.floor(a - r - 5); x <= a + r + 5; x++) {
      const q = Math.hypot(x - a, z - b) + (this.n(x, z, 0.3, 8) - 0.5) * 3.2; if (x < 2 || z < 2 || x > this.X - 3 || z > this.Z - 3 || D[x + z * this.X] < 1.5) continue;
      if (q < r) { const k = Math.min(depth, Math.ceil((r - q) / 1.6)); for (let i = 1; i <= k; i++) if (G - i >= 2) w.set(x, G - i, z, AIR); w.set(x, Math.max(1, G - k - 1), z, pit); }
      else if (q < r + 1.7) w.set(x, G, z, rim); else if (q < r + 2.8) w.set(x, G - 1, z, rim);
    }
    return this;
  }
  // 牆頭崩掉：範圍裡的磚、水泥、灰泥牆，從 y0 以上依雜訊缺一塊。cut = 最多缺幾格
  ruin(x0, z0, x1, z1, y0, cut, f = 0.16) {
    const { w } = this, ok = new Set([BRICK, PLASTER, CONCRETE, STONE, 11]);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) for (const [a, b] of this.images(x, z)) {
      let top = w.Y - 1; while (top >= y0 && !w.get(a, top, b)) top--; if (top < y0 || !ok.has(w.get(a, top, b))) continue;
      const c = Math.round(clamp((this.n(x, z, f, 3) - 0.42) * 2.6, 0, 1) * cut); for (let i = 0; i < c && top - i >= y0; i++) if (ok.has(w.get(a, top - i, b))) w.set(a, top - i, b, AIR);
    }
    return this;
  }
  // 地圖四周換成高低不平的岩壁（打不壞；每往裡一格至少差 2 公尺，跳不上去）。h0..h1 = 比地面高多少格；thick = 往場內多凸出幾格
  rim(h0 = 8, h1 = 18, thick = 2) {
    const { w, X, Z, G } = this, K = this.keep.flatMap(([a, b, r]) => this.images(a, b).map((q) => [...q, r]));       // 出生點附近不往內凸
    for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) {
      const e = Math.min(x, z, X - 1 - x, Z - 1 - z); if (e > 1 + thick || (e > 1 && K.some(([a, b, r]) => Math.hypot(x - a, z - b) < r))) continue;
      const n = this.n(x, z, 0.085, 21), k = this.n(x, z, 0.16, 22); if (e > 1 && (e - 1 > thick * (k * 1.7 - 0.35) || w.get(x, G, z) || !SOFT.has(w.get(x, G - 1, z)))) continue;
      const top = Math.min(w.Y - 3, Math.round(G + h0 + (h1 - h0) * n - Math.max(0, e - 1) * (4.2 + k * 2.4)));
      for (let y = 1; y < w.Y; y++) if (e <= 1 || y >= G - 1) w.set(x, y, z, y <= top ? CLIFF : AIR);
    }
    return this;
  }

  // 這根柱子的地面高度（站立的格數）
  top(x, z) { const w = this.w; let y = 0; while (y < w.Y && w.get(x, y, z)) y++; return y; }
  // 一棵樹：樹幹是看不見的方塊（有碰撞、打得斷），看得到的樹由 nature.js 畫。s = 大小
  tree(sp, x, z, s = 1, tint = null) {
    const { w } = this, im = this.images(x, z);
    if (im.some(([a, b]) => w.get(a, this.top(a, b), b) || w.wl[a + b * this.X])) return false;
    for (const [i, [a, b]] of im.entries()) {
      const y = this.top(a, b), n = Math.max(4, Math.min(w.Y - 2 - y, Math.round((sp === 'oak' ? 6.4 : sp === 'dead' ? 6 : sp === 'palm' ? 11 : 6) * s))), cells = [];
      for (let k = 0; k < n; k++) { w.set(a, y + k, b, LOG); cells.push(w.idx(a, y + k, b)); }
      const c = (typeof tint === 'function' ? tint(x, z) : tint) || (sp === 'pine' ? [0.10 + 0.05 * rnd(x, z, 4), 0.17 + 0.06 * rnd(z, x, 5), 0.08] : sp === 'palm' ? [0.26, 0.34, 0.12] : [0.20 + 0.10 * rnd(x, z, 6), 0.31 + 0.06 * rnd(z, x, 7), 0.08]);
      w.trees.push({ sp, x: (a + 0.5) * BS, y: y * BS, z: (b + 0.5) * BS, s, ry: rnd(x, z, 9) * 6.283 + i * Math.PI, c, cells });
    }
    return true;
  }
  // 樹林：在空曠的地方種 n 棵（對稱的另一邊也會有），彼此隔 gap 格、離建築至少 off 格
  grove(n, sp, { gap = 9, off = 4, s0 = 0.8, s1 = 1.15, zone = null, tint = null } = {}) {
    const { X, Z } = this, d = this.scan(), got = this.planted || (this.planted = []), c = [];
    for (let z = 5; z < Z - 5; z++) for (let x = 5; x < X - 5; x++) if (d[x + z * X] >= off && (!zone || zone(x, z))) c.push([rnd(x, z, this.seed * 7 + sp.length), x, z]);
    c.sort((a, b) => a[0] - b[0]); let k = 0;
    for (const [r, x, z] of c) { if (k >= n) break; const im = this.images(x, z); if (im.length > 1 && Math.hypot(im[1][0] - x, im[1][1] - z) < gap) continue; if (got.some(([a, b]) => im.some(([p, q]) => Math.hypot(a - p, b - q) < gap))) continue; if (this.tree(sp, x, z, s0 + (s1 - s0) * rnd(x, z, 11), tint)) { got.push(...im); k++; } }
    return this;
  }
  // 沿著一串點挖一條小溪。pts = [[x, z], …]；hw = 半寬（格）；level = 水面比地面低多少公尺；水往最後一點流
  brook(pts, hw, depth, level, bed = DIRT) {
    const { w, X, G } = this, P = smooth(pts), L = G * BS - level;
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, fx = (bx - ax) / l, fz = (bz - az) / l, W = hw * (0.8 + 0.5 * noise(i * 0.17, 3, this.seed));
      for (let z = Math.floor(az - W - 1); z <= az + W + 1; z++) for (let x = Math.floor(ax - W - 1); x <= ax + W + 1; x++) {
        if (Math.hypot(x + 0.5 - ax, z + 0.5 - az) > W) continue;
        for (const [k, [a, b]] of this.images(x, z).entries()) {
          if (w.wl[a + b * X] || w.get(a, G, b) || !SOFT.has(w.get(a, G - 1, b))) continue; const s = k ? (this.sym === 'mir' ? [1, -1] : [-1, -1]) : [1, 1];
          for (let j = 1; j <= depth; j++) w.set(a, G - j, b, AIR); w.set(a, G - depth - 1, b, bed); w.wl[a + b * X] = L; w.wf[(a + b * X) * 2] = fx * s[0] * 0.7; w.wf[(a + b * X) * 2 + 1] = fz * s[1] * 0.7;
        }
      }
    }
    return this;
  }
  // 池塘：把範圍裡比水面低的空格都灌水。test(x, z) = 在不在範圍裡；L = 水面高度（公尺）
  pool(x0, z0, x1, z1, L, test = null, flow = null) {
    const { w, X } = this;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if ((!test || test(x, z)) && w.floorAt(x, z) < L - 0.04 && !w.get(x, Math.floor(L / BS), z)) { const i = x + z * X; w.wl[i] = L; if (flow) { const f = flow(x, z); w.wf[i * 2] = f[0]; w.wf[i * 2 + 1] = f[1]; } }
    return this;
  }
}
// 折線變成平滑曲線，大約每半格一點
export function smooth(p) {
  const o = [], g = (i) => p[clamp(i, 0, p.length - 1)];
  for (let i = 0; i < p.length - 1; i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 2); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } }
  o.push(p[p.length - 1]); return o;
}
