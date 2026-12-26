import * as THREE from 'three';
import { BS, WORLD, CHUNK } from './config.js';
import { MAPS } from './maps.js';
import { TEX } from './textures.js';
import { SkyLight, GlowLight, GLOW_GLSL, AO_GLSL } from './light.js';

export const B = {
  AIR: 0, BEDROCK: 1, GROUND: 2, CONCRETE: 3, BRICK: 4, WOOD: 5, METAL: 6, WALL: 7, CONT_R: 8, CONT_B: 9, CONT_Y: 10, SAND: 11, SANDGROUND: 12, PLASTER: 13, ROCK: 14,
  GRASS: 15, TILE: 16, SHEET: 17, SANDBAG: 18, DIRT: 19, STONE: 20, LOG: 21, RUBBLE: 22, CLIFF: 23,
};

// hp    要打多少傷害才會碎；Infinity = 打不壞
// color 碎屑、小地圖用的代表色
// tex   [側面, 頂面] 用哪一層材質（只寫一個 = 六面都一樣）
// tint  整塊再乘上的顏色（貨櫃的紅藍黃）
// surf  踩上去、子彈打到的聲音種類
// pen   子彈穿過一格要消耗多少「穿透力」（越硬越厚的材料越大；Infinity = 完全打不穿）
// burn  會被燃燒瓶燒掉
// nat   自然地形：網格不照方塊的直角畫，會順成斜坡和崎嶇的岩壁（_warp）；碰撞還是方塊
// hide  不畫出來，但是有碰撞（樹幹：看得到的樹由 nature.js 畫）
export const BLOCK = [
  null,
  { name: '基岩', hp: Infinity, color: [0.12, 0.11, 0.10], tex: [TEX.BEDROCK], surf: 'rock', pen: Infinity },
  { name: '柏油地面', hp: 160, color: [0.16, 0.16, 0.16], tex: [TEX.DIRT, TEX.ASPHALT], surf: 'concrete', pen: 45 },
  { name: '水泥', hp: 200, color: [0.47, 0.47, 0.45], tex: [TEX.CONCRETE], surf: 'concrete', pen: 40 },
  { name: '磚牆', hp: 110, color: [0.45, 0.20, 0.13], tex: [TEX.BRICK], surf: 'concrete', pen: 26 },
  { name: '木板', hp: 55, color: [0.44, 0.29, 0.15], tex: [TEX.WOOD], surf: 'wood', pen: 10, burn: true },
  { name: '鋼板', hp: 380, color: [0.33, 0.34, 0.36], tex: [TEX.METAL], surf: 'metal', pen: 75 },
  { name: '圍牆', hp: Infinity, color: [0.18, 0.19, 0.21], tex: [TEX.WALL, TEX.CONCRETE], surf: 'concrete', pen: Infinity },
  { name: '紅貨櫃', hp: 300, color: [0.62, 0.12, 0.09], tex: [TEX.CONT, TEX.CONTTOP], tint: [0.52, 0.085, 0.06], surf: 'metal', pen: 24 },
  { name: '藍貨櫃', hp: 300, color: [0.10, 0.26, 0.56], tex: [TEX.CONT, TEX.CONTTOP], tint: [0.07, 0.19, 0.40], surf: 'metal', pen: 24 },
  { name: '黃貨櫃', hp: 300, color: [0.72, 0.52, 0.08], tex: [TEX.CONT, TEX.CONTTOP], tint: [0.62, 0.38, 0.07], surf: 'metal', pen: 24 },
  { name: '砂岩牆', hp: 130, color: [0.60, 0.49, 0.33], tex: [TEX.SANDSTONE], surf: 'rock', pen: 30 },
  { name: '沙地', hp: 160, color: [0.64, 0.53, 0.36], tex: [TEX.SAND], surf: 'sand', pen: 45, nat: true },
  { name: '灰泥牆', hp: 100, color: [0.68, 0.64, 0.57], tex: [TEX.PLASTER], surf: 'concrete', pen: 22 },
  { name: '岩石', hp: 220, color: [0.33, 0.30, 0.27], tex: [TEX.ROCK], surf: 'rock', pen: 55, nat: true },
  { name: '草地', hp: 160, color: [0.20, 0.30, 0.09], tex: [TEX.DIRT, TEX.GRASS], surf: 'dirt', pen: 45, nat: true },
  { name: '地磚', hp: 180, color: [0.44, 0.44, 0.42], tex: [TEX.TILE], surf: 'concrete', pen: 34 },
  { name: '鐵皮浪板', hp: 70, color: [0.42, 0.32, 0.24], tex: [TEX.SHEET], surf: 'metal', pen: 6 },
  { name: '沙包', hp: 260, color: [0.46, 0.41, 0.29], tex: [TEX.SANDBAG], surf: 'sand', pen: 60 },
  { name: '泥土', hp: 150, color: [0.30, 0.21, 0.13], tex: [TEX.DIRT], surf: 'dirt', pen: 45, nat: true },
  { name: '石砌牆', hp: 220, color: [0.38, 0.36, 0.33], tex: [TEX.SANDSTONE], tint: [0.62, 0.66, 0.74], surf: 'rock', pen: 50 },
  { name: '樹幹', hp: 130, color: [0.13, 0.20, 0.07], tex: [TEX.WOOD], surf: 'wood', pen: 20, hide: true },
  { name: '瓦礫', hp: 130, color: [0.36, 0.33, 0.30], tex: [TEX.ROCK], tint: [1.12, 1.02, 0.94], surf: 'rock', pen: 40, nat: true },
  { name: '岩壁', hp: Infinity, color: [0.27, 0.27, 0.26], tex: [TEX.CLIFF, TEX.MEADOW], surf: 'rock', pen: Infinity, nat: true },
];
// 查得快一點：NAT = 會順成斜坡的、VIS = 畫得出來的、FLOOR = 算坡度時當成實心地面的
const NAT = new Uint8Array(256), VIS = new Uint8Array(256), FLOOR = new Uint8Array(256), SOIL = new Uint8Array(256);
for (const i of [2, 3, 12, 14, 15, 19, 22]) SOIL[i] = 1;                    // 地面的材料：互相交界的地方邊緣會不規則
BLOCK.forEach((b, i) => { if (b) { NAT[i] = b.nat ? 1 : 0; VIS[i] = b.hide ? 0 : 1; FLOOR[i] = b.nat || i === 1 || i === 2 ? 1 : 0; } });
const wh2 = (x, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const wn2 = (x, z) => { const a = Math.floor(x), b = Math.floor(z); let f = x - a, g = z - b; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const p = wh2(a, b), q = wh2(a + 1, b), r = wh2(a, b + 1), t = wh2(a + 1, b + 1); return (p + (q - p) * f) * (1 - g) + (r + (t - r) * f) * g; };
export const BLOCK_IDS = BLOCK.map((b, i) => i).filter((i) => i > 0);

const _w6 = new Float32Array(6), _c4 = new Float32Array(4), _c8 = new Float32Array(24);
const AO = [0.60, 0.74, 0.88, 1.0];   // 只壓環境光；更細的接觸陰影由後製的環境光遮蔽負責
const EDGE = [[[0, 0, -1], [0, 0, 1], [0, -1, 0], [0, 1, 0]], [[-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]], [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0]]];
// 每個面：法線 n、兩個切線 u,v（u × v = n，確保頂點逆時針）
const FACES = [
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0] },
];

export class World {
  constructor(scene) {
    // 著色器要用的共用參數：材質貼圖（之後由 setTextures 塞進來）、天光、室內最低亮度
    this.U = { tAlb: { value: null }, tNrm: { value: null }, tSky: { value: null }, tGlow: { value: null }, uSkyMin: { value: 0.22 }, uWorld: { value: null }, uWet: { value: 0 }, uWallT: { value: new THREE.Vector3(1, 1, 1) },
      uTexP: { value: Array.from({ length: TEX.COUNT }, () => new THREE.Vector4(0.5, 0, 0, 0.01)) }, uPom: { value: 0 }, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 }, uRain: { value: 0 },
      uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 9, 0)) }, tPrev: { value: null }, tPrevZ: { value: null }, uPrevVP: { value: new THREE.Matrix4() }, uSSR: { value: 0 }, uSkyL: { value: new THREE.Vector3(0.6, 0.65, 0.7) }, uGndL: { value: new THREE.Vector3(0.2, 0.2, 0.2) },
      tWl: { value: null }, uWat: { value: 0 }, uSnow: { value: 0 } };
    this.ripN = 0;
    this.material = this._mkMaterial();
    this.group = new THREE.Group();
    scene.add(this.group);
    this.chunks = [];
    this.dirty = new Set();
    this.rev = 0;        // 地形每變一次就 +1（尋路用來判斷要不要重算）
    this.sizeRev = 0;    // 世界大小每變一次就 +1（小地圖、尋路、陰影範圍要跟著換）
    this.mapId = 'plaza';
    this.resize(WORLD);
    this.reset();
  }

  // 換世界大小（大地圖用）：重新配置方塊陣列、天光、區塊網格。大小一樣就什麼都不做
  // Y 最多 32：尋路用一個 32 位元的整數記一整根柱子
  resize(sz) {
    const X = sz.X || WORLD.X, Y = Math.min(32, sz.Y || WORLD.Y), Z = sz.Z || WORLD.Z;
    if (this.types && X === this.X && Y === this.Y && Z === this.Z) return false;
    this.X = X; this.Y = Y; this.Z = Z;
    const n = X * Y * Z;
    this.types = new Uint8Array(n);
    this.hp = new Float32Array(n);
    // 水：每一根柱子的水面高度（公尺，0 = 沒有水）和水流方向；trees = 場內的樹；falls = 瀑布。都由 maps.js 蓋地圖時填
    this.wl = new Float32Array(X * Z); this.f0 = new Float32Array(X * Z); this.wf = new Float32Array(X * Z * 2); this.trees = []; this.falls = []; this.hasWater = false; this.wRev = -1;
    if (this.U.tWl.value) this.U.tWl.value.dispose(); this.U.tWl.value = new THREE.DataTexture(new Float32Array(X * Z * 4), X, Z, THREE.RGBAFormat, THREE.FloatType);
    if (this.light) { this.light.tex.dispose(); this.glow.tex.dispose(); }
    this.light = new SkyLight(this); this.glow = new GlowLight(this); this.U.tGlow.value = this.glow.tex;
    this.U.tSky.value = this.light.tex; this.U.uWorld.value = this.light.size;
    for (const c of this.chunks) { this.group.remove(c.mesh); c.mesh.geometry.dispose(); }
    this.ncx = Math.ceil(X / CHUNK); this.ncy = Math.ceil(Y / CHUNK); this.ncz = Math.ceil(Z / CHUNK);
    this.chunks = [];
    for (let cy = 0; cy < this.ncy; cy++) for (let cz = 0; cz < this.ncz; cz++) for (let cx = 0; cx < this.ncx; cx++) {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.visible = false;
      this.group.add(mesh);
      this.chunks.push({ cx, cy, cz, mesh });
    }
    this.dirty = new Set();
    this.sizeRev++; this.rev++;
    return true;
  }

  // ───────── 基本存取 ─────────
  idx(x, y, z) { return x + this.X * (z + this.Z * y); }
  inb(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.X && y < this.Y && z < this.Z; }
  get(x, y, z) {
    if (y < 0) return B.BEDROCK;
    if (x < 0 || z < 0 || x >= this.X || z >= this.Z) return B.WALL; // 地圖外視為看不見的牆（多高都出不去）
    if (y >= this.Y) return B.AIR;
    return this.types[x + this.X * (z + this.Z * y)];
  }
  set(x, y, z, t) {
    if (!this.inb(x, y, z)) return;
    const i = this.idx(x, y, z);
    this.types[i] = t;
    this.hp[i] = t && BLOCK[t].hp !== Infinity ? BLOCK[t].hp : 0;
  }
  box(x0, y0, z0, x1, y1, z1, t) {
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, t);
  }
  // 放一塊，同時放它繞地圖中心轉 180° 的鏡像，確保兩邊公平
  boxSym(x0, y0, z0, x1, y1, z1, t) {
    this.box(x0, y0, z0, x1, y1, z1, t);
    this.box(this.X - 1 - x1, y0, this.Z - 1 - z1, this.X - 1 - x0, y1, this.Z - 1 - z0, t);
  }

  // 鏡像版：以 z 中線對折（三線地圖用）
  boxMir(x0, y0, z0, x1, y1, z1, t) {
    this.box(x0, y0, z0, x1, y1, z1, t);
    this.box(x0, y0, this.Z - 1 - z1, x1, y1, this.Z - 1 - z0, t);
  }

  // 直接載入整張圖的方塊（自製地圖用）
  loadRaw(types) {
    this.types.set(types);
    for (let i = 0; i < this.types.length; i++) { const t = this.types[i]; this.hp[i] = t && BLOCK[t] && BLOCK[t].hp !== Infinity ? BLOCK[t].hp : 0; }
  }
  // 編輯器改一格：馬上重建那一塊的網格
  edit(x, y, z, t) {
    if (!this.inb(x, y, z) || this.types[this.idx(x, y, z)] === t) return false;
    this.set(x, y, z, t); this.rev++; this._mark(x, y, z, true);
    return true;
  }
  rebuildAll() { this.rev++; for (let i = 0; i < this.chunks.length; i++) this.dirty.add(i); this.light.recompute(); this.update(); }

  reset(mapId) {
    if (mapId && MAPS[mapId]) this.mapId = mapId;
    this.resize(MAPS[this.mapId].size || WORLD);
    this.types.fill(0); this.hp.fill(0); this.rev++; this.wl.fill(0); this.wf.fill(0); this.trees = []; this.falls = [];
    MAPS[this.mapId].build(this);
    this.hasWater = this.wl.some((v) => v > 0); this.U.uWat.value = this.hasWater ? 1 : 0; this.wRev = -1; this.revReset = (this.revReset | 0) + 1; for (let i = 0; i < this.f0.length; i++) this.f0[i] = this.floorAt(i % this.X, (i / this.X) | 0); this.flood();
    for (let i = 0; i < this.chunks.length; i++) this.dirty.add(i);
    this.light.recompute();
    this.update();
  }

  // ───────── 水 ─────────
  // 這根柱子從底下往上連續的實心有多高（公尺）= 河床或地面
  floorAt(x, z) { let y = 0; while (y < this.Y && this.types[this.idx(x, y, z)]) y++; return y * BS; }
  // 每根柱子的水面、地面是哪種材質、多高（給著色器：水底、不同地面交界的不規則邊緣）
  _tops() { const t = this.U.tWl.value, d = t.image.data, { X, wl } = this; for (let i = 0, n = wl.length; i < n; i++) { const x = i % X, z = (i / X) | 0, y = this.floorAt(x, z) / BS, b = y ? this.types[this.idx(x, y - 1, z)] : 0; d[i * 4] = wl[i]; d[i * 4 + 1] = SOIL[b] ? BLOCK[b].tex[BLOCK[b].tex.length - 1] : -1; d[i * 4 + 2] = y * BS; } t.needsUpdate = true; }
  // 地形被炸開時，水會流進旁邊「新炸出來」而且比水面低的洞（本來就在低處的地方不會被淹）
  flood() {
    if (this.wRev === this.rev) return false; this.wRev = this.rev; if (!this.hasWater) { this._tops(); return false; }
    const { X, Z, wl, wf, f0 } = this, q = []; let ch = false;
    for (let i = 0; i < wl.length; i++) if (wl[i] > 0) q.push(i);
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % X, z = (i / X) | 0, L = wl[i]; if (this.floorAt(x, z) >= L) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= X || b >= Z) continue; const j = a + b * X;
        if (wl[j] > 0) continue; const f = this.floorAt(a, b); if (f > L - 0.1 || f > f0[j] - 0.1) continue;
        wl[j] = L; wf[j * 2] = wf[i * 2] * 0.3; wf[j * 2 + 1] = wf[i * 2 + 1] * 0.3; q.push(j); ch = true;
      }
    }
    this._tops(); if (ch) this.wDirty = true; return ch;
  }
  // 腳站在 (x, y, z) 時泡在水裡多深（公尺）；沒水 = 0
  wade(x, y, z) {
    if (!this.hasWater) return 0; const a = Math.floor(x / BS), b = Math.floor(z / BS); if (a < 0 || b < 0 || a >= this.X || b >= this.Z) return 0;
    const L = this.wl[a + b * this.X]; return L > y ? L - y : 0;
  }

  // ───────── 自然地形的形狀 ─────────
  // 格線交點 (x, y, z) 畫的時候要往哪邊移（公尺）、法線朝哪。只看周圍的方塊，所以共用這一點的每一面都會移到同一個地方，不會裂開。
  // 凸出來的邊往裡收、凹進去的角往外填 → 一階一階的方塊就變成斜坡；陡的地方再加一點凹凸，看起來像岩壁。碰到人蓋的東西就不動
  _warp(x, y, z, out, o) {
    let ax = 0, bx = 0, ay = 0, by = 0, az = 0, bz = 0, rock = 0;
    for (let k = 0; k < 8; k++) {
      const i = k & 1, j = (k >> 1) & 1, l = (k >> 2) & 1, t = this.get(x - 1 + i, y - 1 + j, z - 1 + l); if (!VIS[t]) continue;
      if (!NAT[t]) { ax = -1; break; }
      if (i) bx++; else ax++; if (j) by++; else ay++; if (l) bz++; else az++; if (t === 14 || t === 22) rock = 1; else if (t === 23) rock = 1.8;
    }
    let nx = 0, ny = 0, nz = 0;
    for (let j = -2; j < 2; j++) for (let l = -2; l < 2; l++) for (let i = -2; i < 2; i++) if (FLOOR[this.get(x + i, y + j, z + l)]) { nx -= i + 0.5; ny -= j + 0.5; nz -= l + 0.5; }
    const len = Math.hypot(nx, ny, nz); if (len > 0.5) { nx /= len; ny /= len; nz /= len; } else { nx = nz = 0; ny = 1; }
    let dx = 0, dy = 0, dz = 0;
    if (ax >= 0) {
      const f = (a, b) => (a > b ? (a + b - 4) / 4 : a < b ? (4 - a - b) / 4 : 0), st = 1 - Math.abs(ny), am = (rock ? 0.44 * rock : 0.2) * Math.min(1, st * 1.5);
      const hk = 0.36 + 0.44 * Math.min(1, st * 1.3);
      dx = f(ax, bx) * hk + (wh2(x * 3 + y * 17, z * 5 + 1) - 0.5) * am; dz = f(az, bz) * hk + (wh2(x * 5 + 9, z * 3 + y * 23) - 0.5) * am;
      dy = f(ay, by) * 0.8 + (wh2(x + y * 31, z + 77) - 0.5) * am * 0.5 + (st < 0.5 && by === 0 ? (wn2(x * 0.31, z * 0.31) - 0.62) * 0.17 : 0);   // 平地也有一點起伏
      if (ny > 0.8) { const e = 0.6; nx -= (wn2(x * e + e, z * e) - wn2(x * e - e, z * e)) * 0.16; nz -= (wn2(x * e, z * e + e) - wn2(x * e, z * e - e)) * 0.16; }
    }
    out[o] = dx * BS; out[o + 1] = dy * BS; out[o + 2] = dz * BS; out[o + 3] = nx; out[o + 4] = ny; out[o + 5] = nz;
  }
  // 一根柱子頂面四個角實際畫出來的高度（公尺）：[x0z0, x1z0, x0z1, x1z1]。y = 頂面在第幾格
  topCorners(x, y, z, out) {
    if (!NAT[this.get(x, y - 1, z)]) { out[0] = out[1] = out[2] = out[3] = y * BS; return out; }
    for (let k = 0; k < 4; k++) { this._warp(x + (k & 1), y, z + (k >> 1), _w6, 0); out[k] = y * BS + _w6[1]; }
    return out;
  }
  // 子彈、視線：碰到自然地形露在外面的那一格時，要真的進到畫出來的形狀裡才算打到（不然斜坡、岩石轉角會有一段看不見的方塊擋住子彈）
  // 回傳從多遠開始進到形狀裡（公尺），完全沒碰到 = -1
  _enter(x, y, z, ox, oy, oz, dx, dy, dz, t0, t1) {
    const up = !this.get(x, y + 1, z); if (!up && this.get(x + 1, y, z) && this.get(x - 1, y, z) && this.get(x, y, z + 1) && this.get(x, y, z - 1)) return t0;
    const C = _c8; for (let k = 0; k < 8; k++) { this._warp(x + (k & 1), y + (k >> 2), z + ((k >> 1) & 1), _w6, 0); C[k * 3] = _w6[0] / BS; C[k * 3 + 1] = _w6[1] / BS; C[k * 3 + 2] = _w6[2] / BS; }
    const inside = (t) => {
      const u = Math.min(1, Math.max(0, (ox + dx * t) / BS - x)), h = (oy + dy * t) / BS - y, v = Math.min(1, Math.max(0, (oz + dz * t) / BS - z)), g = Math.min(1, Math.max(0, h));
      const bl = (o, a) => { const q = o * 3 + a; return (C[q] * (1 - u) + C[q + 3] * u) * (1 - v) + (C[q + 6] * (1 - u) + C[q + 9] * u) * v; };
      if (up && h > 1 + bl(4, 1)) return false;
      const ex = (k, a) => C[k * 3 + a] * (1 - g) + C[(k + 4) * 3 + a] * g;                              // 這個高度的四個角往內收了多少
      if (u < ex(0, 0) * (1 - v) + ex(2, 0) * v || u > 1 + ex(1, 0) * (1 - v) + ex(3, 0) * v || v < ex(0, 2) * (1 - u) + ex(1, 2) * u || v > 1 + ex(2, 2) * (1 - u) + ex(3, 2) * u) return false;
      return true;
    };
    for (let i = 0; i <= 5; i++) {
      let b = t0 + (t1 - t0) * (i / 5); if (!inside(b)) continue; if (!i) return b;
      let a = t0 + (t1 - t0) * ((i - 1) / 5); for (let k = 0; k < 4; k++) { const m = (a + b) / 2; if (inside(m)) b = m; else a = m; } return b;
    }
    return -1;
  }

  // 彈孔這種貼花要貼在真正畫出來的斜面上：h = 打到的那一面（方塊座標＋法線），p = 碰到的點。直接改 p，回傳那裡的法線
  seat(h, p) {
    const n = [h.nx, h.ny, h.nz]; if (!NAT[h.type]) return n;
    const a = h.nx ? 0 : h.ny ? 1 : 2, u = (a + 1) % 3, v = (a + 2) % 3, c = [h.x, h.y, h.z], s = n[a] > 0 ? 1 : 0, P = [];
    for (let k = 0; k < 4; k++) { const q = [c[0], c[1], c[2]]; q[a] += s; q[u] += k & 1; q[v] += k >> 1; this._warp(q[0], q[1], q[2], _w6, 0); P.push([q[0] * BS + _w6[0], q[1] * BS + _w6[1], q[2] * BS + _w6[2]]); }
    const f = Math.min(1, Math.max(0, p[u] / BS - c[u])), g = Math.min(1, Math.max(0, p[v] / BS - c[v])), e1 = [], e2 = [];
    for (let i = 0; i < 3; i++) { p[i] = (P[0][i] * (1 - f) + P[1][i] * f) * (1 - g) + (P[2][i] * (1 - f) + P[3][i] * f) * g; e1.push((P[1][i] - P[0][i]) * (1 - g) + (P[3][i] - P[2][i]) * g); e2.push((P[2][i] - P[0][i]) * (1 - f) + (P[3][i] - P[1][i]) * f); }
    const m = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(m[0], m[1], m[2]); if (l < 1e-6) return n;
    const w = (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0 ? -1 : 1) / l; return [m[0] * w, m[1] * w, m[2] * w];
  }

  // ───────── 破壞 ─────────
  _stage(i, t) { const f = this.hp[i] / BLOCK[t].hp; return f > 0.67 ? 0 : f > 0.34 ? 1 : 2; }

  // 回傳 null（沒東西）或 { destroyed, type }
  damage(x, y, z, dmg) {
    if (!this.inb(x, y, z)) return null;
    const i = this.idx(x, y, z);
    const t = this.types[i];
    if (!t) return null;
    if (BLOCK[t].hp === Infinity) return { destroyed: false, type: t };
    const before = this._stage(i, t);
    this.hp[i] -= dmg;
    if (this.hp[i] <= 0) {
      this.types[i] = 0; this.hp[i] = 0; this.rev++; if (this.hasWater && this.wl[x + z * this.X] > 0) this.wDirty = true;
      this._mark(x, y, z, true);
      return { destroyed: true, type: t };
    }
    if (this._stage(i, t) !== before) this._mark(x, y, z, false);
    return { destroyed: false, type: t };
  }
  damageIdx(i, dmg) {
    const x = i % this.X; const r = (i - x) / this.X; const z = r % this.Z; const y = (r - z) / this.Z;
    const res = this.damage(x, y, z, dmg);
    if (res) { res.x = x; res.y = y; res.z = z; }
    return res;
  }

  // 球形爆炸：越靠近中心傷害越高。回傳被炸掉的方塊（給特效用）
  explode(cx, cy, cz, radius, power) {
    const out = [];
    const r = Math.ceil(radius / BS);
    const bx = Math.floor(cx / BS), by = Math.floor(cy / BS), bz = Math.floor(cz / BS);
    for (let y = by - r; y <= by + r; y++) for (let z = bz - r; z <= bz + r; z++) for (let x = bx - r; x <= bx + r; x++) {
      if (!this.inb(x, y, z)) continue;
      const dx = (x + 0.5) * BS - cx, dy = (y + 0.5) * BS - cy, dz = (z + 0.5) * BS - cz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= radius) continue;
      const res = this.damage(x, y, z, power * (1 - d / radius));
      if (res && res.destroyed) out.push({ x, y, z, type: res.type });
    }
    return out;
  }

  _mark(x, y, z, neighbors) {
    if (!neighbors) { this._markCell(x, y, z); return; }
    this.glow.touch(x, y, z);
    // 環境光遮蔽會看斜對角，所以邊界上的方塊要連鄰近區塊一起重建
    for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this._markCell(x + dx, y + dy, z + dz);
  }
  _markCell(x, y, z) {
    if (!this.inb(x, y, z)) return;
    this.dirty.add(((x / CHUNK) | 0) + this.ncx * (((z / CHUNK) | 0) + this.ncz * ((y / CHUNK) | 0)));
  }

  update() {
    if (!this.dirty.size) return; this.flood();
    for (const ci of this.dirty) this._buildChunk(this.chunks[ci]);
    this.dirty.clear();
  }

  // ───────── 材質 ─────────
  setTextures(tex) { this.U.tAlb.value = tex.albedo; this.U.tNrm.value = tex.normal; this.U.uTexP.value = tex.params; }
  // 積水的漣漪：腳踩、子彈、爆炸落在水窪附近時呼叫。amp = 多大（1 = 一腳）
  ripple(x, z, amp = 1) { const r = this.U.uRip.value[this.ripN]; this.ripN = (this.ripN + 1) % 8; r.set(x, z, 0, amp); }
  tick(dt) { this.U.uTime.value += dt; for (const r of this.U.uRip.value) if (r.z < 9) r.z += dt; }

  // 標準的 PBR 材質，再把幾段著色器換掉：
  //   貼圖 → 用世界座標去查陣列貼圖（每個面依法線方向選兩個軸當 UV）；近的地方做視差凹凸（磚縫、石塊真的凹進去，還會自己擋住陽光）
  //   法線 → 貼圖裡的凹凸轉到世界座標；方塊露在外面的邊磨成圓角、有缺口，才不會像電腦畫的
  //   環境光 → 乘上天光（室內比較暗）和轉角的遮蔽，再加上附近燈光的顏色
  //   地面 → 下過雨的天氣會有積水（uWet）：映出天空、旁邊的燈和周圍的東西（拿上一格畫面來反射），踩過會有漣漪
  _mkMaterial() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, shadowSide: THREE.DoubleSide });   // 兩面都投影：只畫背面的話，牆角和天花板邊緣會漏出一條陽光
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aux; attribute vec4 sn;\nvarying vec4 vAux; varying vec4 vSn;\nvarying vec3 vWp;\nvarying vec3 vWn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAux = aux; vWp = position; vWn = normal; vSn = sn;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray tAlb; uniform sampler2DArray tNrm; uniform highp sampler3D tSky; uniform highp sampler3D tGlow; uniform float uSkyMin; uniform float uWet; uniform vec3 uWorld; uniform vec3 uWallT;
uniform vec4 uTexP[${TEX.COUNT}]; uniform float uPom, uTime, uRain, uSSR; uniform vec3 uSunW; uniform vec4 uRip[8]; uniform sampler2D tPrev, tPrevZ; uniform mat4 uPrevVP;
varying vec4 vAux; varying vec3 vWp; varying vec3 vWn; varying vec4 vSn; uniform highp sampler2D tWl; uniform float uWat, uSnow;
vec4 gTexN; float gSky, gPud, gSelf, gCav, gWear, gUw; vec3 gWN, gBend, gBn;
${GLOW_GLSL}
${AO_GLSL}
float wh31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float wvn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(wh31(i), wh31(i + vec3(1., 0., 0.)), f.x), mix(wh31(i + vec3(0., 1., 0.)), wh31(i + vec3(1., 1., 0.)), f.x), f.y),
             mix(mix(wh31(i + vec3(0., 0., 1.)), wh31(i + vec3(1., 0., 1.)), f.x), mix(wh31(i + vec3(0., 1., 1.)), wh31(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }
float hgt(vec3 uv, vec2 dx, vec2 dy) { return textureGrad(tAlb, uv, dx, dy).a; }
// 水底的光紋
float caust(vec2 p) { float t = uTime * .55 + 23.; p = mod(p * 1.5, 6.28318) - 250.; vec2 i = p; float c = 1.; for (int n = 0; n < 4; n++) { float q = t * (1. - 3.5 / float(n + 1)); i = p + vec2(cos(q - i.x) + sin(q + i.y), sin(q - i.y) + cos(q + i.x)); c += 1. / length(vec2(p.x / (sin(i.x + q) / .005), p.y / (cos(i.y + q) / .005))); } c = 1.17 - pow(c / 4., 1.4); return pow(abs(c), 8.); }
// 雨滴落在水面的圈圈：每一格隨機時間落一滴
vec2 rainRip(vec2 p) { vec2 s = vec2(0.); for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 3.1 : 4.7) + float(k) * 7.3, c = floor(q), f = fract(q) - .5; float r = wh31(vec3(c, float(k))), t = fract(uTime * (.9 + r * .5) + r * 9.); vec2 o = (vec2(wh31(vec3(c, 3.)), wh31(vec3(c, 5.))) - .5) * .5, d = f - o; float l = length(d), w = l - t * .45; s += d / max(l, .01) * sin(w * 70.) * smoothstep(.06, 0., abs(w)) * (1. - t) * smoothstep(.5, .35, max(abs(f.x), abs(f.y))); } return s; }`)
        .replace('#include <map_fragment>', `
vec3 wan = abs(vWn); gBn = vSn.w > .5 ? normalize(vSn.xyz) : vWn; gUw = 0.;
vec3 nA = vWn, w3 = vec3(0.); if (vSn.w > .5) { vec3 ng = cross(dFdx(vWp), dFdy(vWp)); ng = abs(ng) / max(length(ng), 1e-9); w3 = pow(mix(abs(gBn), ng, .7), vec3(6.)); w3 /= w3.x + w3.y + w3.z; wan = w3.y >= max(w3.x, w3.z) ? vec3(0., 1., 0.) : w3.x > w3.z ? vec3(1., 0., 0.) : vec3(0., 0., 1.); nA = wan * sign(dot(gBn, wan)); }   // 自然地形：依真正的坡度選從哪一面貼
vec3 tT = wan.y > .5 ? vec3(1., 0., 0.) : (wan.x > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.));
vec3 tB = wan.y > .5 ? vec3(0., 0., 1.) : vec3(0., 1., 0.); vec3 wpx = dFdx(vWp), wpy = dFdy(vWp);
vec2 wuv = vec2(dot(vWp, tT), dot(vWp, tB));
float lay = floor(vAux.x + .5);
vec3 vRel = vWp - cameraPosition; float vDist = length(vRel);
if (vWn.y > .5 && vDist < 70. && (lay == ${TEX.ASPHALT}. || lay == ${TEX.SAND}. || lay == ${TEX.GRASS}. || lay == ${TEX.DIRT}. || lay == ${TEX.ROCK}. || lay == ${TEX.CONCRETE}.)) {   // 不同地面的交界：查的位置加一點雜訊，邊緣就不會是一格一格的直角
  ivec2 tm = textureSize(tWl, 0) - 1; vec2 c0 = vWp.xz / ${BS.toFixed(2)}; float s0 = texelFetch(tWl, clamp(ivec2(floor(c0)), ivec2(0), tm), 0).g; vec4 s4 = vec4(texelFetch(tWl, clamp(ivec2(floor(c0 + vec2(1.1, .4))), ivec2(0), tm), 0).g, texelFetch(tWl, clamp(ivec2(floor(c0 + vec2(-1.1, -.4))), ivec2(0), tm), 0).g, texelFetch(tWl, clamp(ivec2(floor(c0 + vec2(-.4, 1.1))), ivec2(0), tm), 0).g, texelFetch(tWl, clamp(ivec2(floor(c0 + vec2(.4, -1.1))), ivec2(0), tm), 0).g);
  if (any(notEqual(s4, vec4(s0)))) { vec2 jp = vWp.xz + (vec2(wvn(vWp * 1.9), wvn(vWp.zyx * 1.9 + 9.)) - .5) * 1.05 + (vec2(wvn(vWp * 8.), wvn(vWp.zyx * 8. + 5.)) - .5) * .28; vec4 tp = texelFetch(tWl, clamp(ivec2(floor(jp / ${BS.toFixed(2)})), ivec2(0), textureSize(tWl, 0) - 1), 0); if (tp.g > -.5 && abs(tp.b - vWp.y) < .3) lay = tp.g; }   // 附近都是同一種地面就不用算
}
vec4 TP = uTexP[int(lay)];
vec2 tuv = wuv * TP.x, tdx = vec2(dot(wpx, tT), dot(wpx, tB)) * TP.x, tdy = vec2(dot(wpy, tT), dot(wpy, tB)) * TP.x;
// 打散重複：同一張照片換兩個位置取樣，照一張很慢的雜訊融接 → 大片地面看不出一格一格重複
vec2 of1 = vec2(0.), of2 = vec2(0.); float ofk = 0.;
if (TP.z > .5) { float nk = wvn(vWp * .55 + lay * 3.) * 6., ni = floor(nk), nf = fract(nk); of1 = sin(vec2(3., 7.) * ni) * .5; of2 = sin(vec2(3., 7.) * (ni + 1.)) * .5; ofk = smoothstep(.3, .7, nf); }
gSelf = 1.; gCav = 1.;
float pk = uPom * smoothstep(13., 7., vDist);
if (pk > 0. && TP.y > 0.) {                                            // 視差凹凸：沿著視線一層一層往下找，直到碰到表面
  vec3 vd = vRel / vDist; vec3 vt = vec3(dot(vd, tT), dot(vd, tB), -dot(vd, nA));
  vec2 po = ofk < .5 ? of1 : of2, sh = vt.xy / max(vt.z, .24) * TP.y * TP.x * pk;
  int N = int(mix(18., 8., clamp(vt.z, 0., 1.))); float st = 1. / float(N), d = 0., h0 = 1., hl = 1., dl = 0.;
  vec2 q = tuv;
  for (int i = 0; i < 18; i++) { h0 = 1. - hgt(vec3(q + po, lay), tdx, tdy); if (d >= h0 || i >= N) break; hl = h0; dl = d; d += st; q = tuv + sh * d; }
  float e1 = d - h0, e0 = hl - dl; d = mix(dl, d, clamp(e0 / max(e0 + e1, 1e-4), 0., 1.)); q = tuv + sh * d;
  tuv = q; float hh = 1. - d; gCav = mix(1., .45 + .55 * smoothstep(0., .55, hh), pk);
  vec3 lt = vec3(dot(uSunW, tT), dot(uSunW, tB), dot(uSunW, nA));
  if (lt.z > .02) {                                                    // 凸起來的地方會在旁邊留下影子
    vec2 ls = lt.xy / max(lt.z, .18) * TP.y * TP.x; float occ = 0.;
    for (int i = 1; i <= 6; i++) { float t = float(i) / 6. * d; occ = max(occ, (hgt(vec3(q + po + ls * t, lay), tdx, tdy) - (hh + t)) * (1.15 - float(i) / 7.)); }
    gSelf = 1. - clamp(occ * 7., 0., .85) * pk;
  }
}
vec4 a4 = textureGrad(tAlb, vec3(tuv + of1, lay), tdx, tdy); gTexN = textureGrad(tNrm, vec3(tuv + of1, lay), tdx, tdy);
if (ofk > 0.) { float kb = ofk; a4 = mix(a4, textureGrad(tAlb, vec3(tuv + of2, lay), tdx, tdy), kb); gTexN = mix(gTexN, textureGrad(tNrm, vec3(tuv + of2, lay), tdx, tdy), kb); }
if (vSn.w > .5) {                                                      // 兩個平面交接的地方互相融接
  vec3 o3 = w3 * (1. - wan); vec3 an = o3.y >= max(o3.x, o3.z) ? vec3(0., 1., 0.) : o3.x > o3.z ? vec3(1., 0., 0.) : vec3(0., 0., 1.); float w1 = dot(w3, wan), w2 = dot(w3, an), kb = w2 / (w1 + w2);
  if (kb > .06) { vec3 cT = an.x > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.), cB = an.y > .5 ? vec3(0., 0., 1.) : vec3(0., 1., 0.); vec3 u2 = vec3(vec2(dot(vWp, cT), dot(vWp, cB)) * TP.x + of1, lay); vec2 e1 = vec2(dot(wpx, cT), dot(wpx, cB)) * TP.x, e2 = vec2(dot(wpy, cT), dot(wpy, cB)) * TP.x; vec4 b4 = textureGrad(tAlb, u2, e1, e2); kb = smoothstep(.06, .5, kb) * .5 * clamp(1. + (b4.a - a4.a) * 1.4, 0., 2.); a4 = mix(a4, b4, kb); gTexN = mix(gTexN, textureGrad(tNrm, u2, e1, e2), kb); }
}
vec3 alb = a4.rgb; float hh1 = a4.a;
if (lay == ${TEX.PLASTER}.) {                                           // 灰泥剝落露出磚：位置用世界座標決定，不會每 2 公尺重複一次
  float fk = wvn(vWp * .62 + 4.) * .60 + wvn(vWp * 2.3) * .24 + wvn(vWp * 8.) * .10 + wvn(vWp * 27.) * .06 + (hh1 - .5) * .05, fl = smoothstep(.642, .650, fk);
  vec4 BP = uTexP[${TEX.BRICK}]; vec2 bu = wuv * BP.x, bx = tdx / TP.x * BP.x, by = tdy / TP.x * BP.x; vec3 bk = vec3(bu, ${TEX.BRICK}.);
  float rim = smoothstep(.612, .642, fk) * (1. - fl);
  alb = mix(alb * (1. + .12 * rim), textureGrad(tAlb, bk, bx, by).rgb * (.62 + .38 * smoothstep(.65, .685, fk)), fl); gTexN = mix(gTexN, textureGrad(tNrm, bk, bx, by), fl);
}
if (lay == ${TEX.CONT}.) {                                              // 貨櫃：褪色的漆、從接縫往下流的鏽
  float st = wvn(vec3(vWp.x * 7., vWp.y * .5, vWp.z * 7.)), bl = wvn(vWp * .8 + 5.) * .7 + wvn(vWp * 3.1) * .3; vec2 ru = wuv * .33 + .37;
  vec3 rc = textureGrad(tAlb, vec3(ru, ${TEX.CONTTOP}.), tdx * .63, tdy * .63).rgb; float rk = clamp((rc.r - rc.b * 1.6) * 6., 0., 1.), rs = rk * smoothstep(.50, .72, st * .5 + bl * .5);   // 真的鏽斑照片當遮罩，只長在幾條往下流的水痕上
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .5, .2))) * 1.4, .10 + .22 * bl); alb *= mix(1., .62, smoothstep(.62, .82, st) * .6) * (.86 + .22 * bl);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), rs * .9); alb = mix(alb, rc * .62, rs * .9); gTexN.b = mix(gTexN.b, .92, rs); gTexN.a *= 1. - rs;
}
if (lay == ${TEX.WALL}.) {                                              // 圍牆很大片：換一個大小再貼一次疊起來，看不出一格一格重複
  vec3 w2 = textureGrad(tAlb, vec3(wuv.yx * .117 + .23, lay), tdx * .39, tdy * .39).rgb; float m = wvn(vWp * .21); alb = mix(alb, w2, .30 + .35 * m) * (.86 + .28 * wvn(vWp * .09 + 7.)) * uWallT;
}                                 // 外圍牆的顏色跟著天氣（沙漠偏黃、森林偏石頭色）
{ float wv = wvn(vWp * .23) * .6 + wvn(vWp * .9 + 3.) * .4; alb *= .78 + .44 * wv; }                      // 大範圍的深淺變化
// 邊角：露在外面的邊磨圓、帶缺口；跟別的東西相接的內角積灰
gBend = vec3(0.); gWear = 0.;
{ int mk = int(vAux.w + .5); vec2 lc = fract(wuv / ${BS.toFixed(2)}) * ${BS.toFixed(2)}; vec4 ed = vec4(lc.x, ${BS.toFixed(2)} - lc.x, lc.y, ${BS.toFixed(2)} - lc.y);
  float nf = clamp(12. / max(vDist, 1.), 0., 1.), en = wvn(vWp * 7.) * .5 + wvn(vWp * 23.) * .32 + wvn(vWp * 61.) * .18;
  if ((mk & 15) != 0 && TP.w > 0.) {
    vec4 fl = vec4(float(mk & 1), float((mk >> 1) & 1), float((mk >> 2) & 1), float((mk >> 3) & 1));
    float r = TP.w * (.35 + 2.1 * en * en); vec4 k = clamp(1. - ed / r, 0., 1.) * fl;
    gBend = ((k.y - k.x) * tT + (k.w - k.z) * tB) * 1.1; gWear = max(max(k.x, k.y), max(k.z, k.w));
    float dust = max(max(fl.x * smoothstep(.10, 0., ed.x), fl.y * smoothstep(.10, 0., ed.y)), max(fl.z * smoothstep(.10, 0., ed.z), fl.w * smoothstep(.10, 0., ed.w))) * smoothstep(.45, .75, en);
    alb = mix(alb, alb * 1.35 + .025, clamp(gWear * .55 + dust * .30, 0., 1.) * nf);
  }
  if ((mk & 240) != 0) {
    vec4 fl = vec4(float((mk >> 4) & 1), float((mk >> 5) & 1), float((mk >> 6) & 1), float((mk >> 7) & 1)); vec4 g4 = fl * exp(-ed * 8.);
    float g = max(max(g4.x, g4.y), max(g4.z, g4.w)); alb *= 1. - .30 * g * g * (.2 + 1.3 * en); gCav *= 1. - .30 * smoothstep(.04, 0., min(min(mix(9., ed.x, fl.x), mix(9., ed.y, fl.y)), min(mix(9., ed.z, fl.z), mix(9., ed.w, fl.w))));
  }
}
if (vAux.y > .25) {                                                    // 被打傷：疊裂痕、整塊變暗
  vec2 ck = texture(tAlb, vec3(wuv, ${TEX.CRACK}.)).rg; float cv = vAux.y > .75 ? ck.g : ck.r;
  alb *= (1. - .72 * cv) * (vAux.y > .75 ? .80 : .92); gTexN.b = min(1., gTexN.b + .1);
}
if (vSn.w > .5 && lay == ${TEX.GRASS}. && gBn.y < .93) {                 // 草坡：越陡越露出底下的土
  float ud = 0.; if (uWat > .5) { ivec2 wc = ivec2(floor((vWp.xz - vWn.xz * .04) / ${BS.toFixed(2)})); float w0 = max(texelFetch(tWl, wc, 0).r, texelFetch(tWl, ivec2(floor((vWp.xz + vWn.xz * .3) / ${BS.toFixed(2)})), 0).r); ud = step(vWp.y, w0 + .03) * step(.01, w0); }
  float dk = max(ud, smoothstep(.86, .66, gBn.y + (wvn(vWp * 2.7) * .6 + hh1 * .4 - .5) * .34)); if (dk > .01) { vec4 DP = uTexP[${TEX.DIRT}]; vec3 du = vec3(wuv * DP.x, ${TEX.DIRT}.); vec2 ex = tdx / TP.x * DP.x, ey = tdy / TP.x * DP.x; alb = mix(alb, textureGrad(tAlb, du, ex, ey).rgb * 1.1, dk); gTexN = mix(gTexN, textureGrad(tNrm, du, ex, ey), dk); }
}
diffuseColor.rgb *= alb;
gSky = texture(tSky, (vWp + vWn * .3).xzy / uWorld).r * 17.;
gPud = 0.;
if (uWat > .5) {                                                       // 泡在水裡的地方：變暗變綠、有光紋；水面上一點點是濕的
  vec3 wq = vWp + vWn * .3; float wl = texelFetch(tWl, clamp(ivec2(floor(wq.xz / ${BS.toFixed(2)})), ivec2(0), textureSize(tWl, 0) - 1), 0).r, dz = wl - vWp.y;
  if (wl > 0. && dz > 0.) { gUw = 1.; diffuseColor.rgb *= vec3(.62, .74, .70) * mix(1., .72, min(dz, 1.)); gTexN.b *= .7; }
  else if (wl > 0. && dz > -.30) { float dm = smoothstep(-.30, -.02, dz + (wvn(vWp * 3.) - .5) * .12); diffuseColor.rgb *= 1. - .45 * dm; gTexN.b *= 1. - .5 * dm; }
}
if (uWet > 0. && gUw < .5 && gSky > .85 && (lay == ${TEX.GRASS}. || lay == ${TEX.SAND}. || lay == ${TEX.WOOD}.)) { diffuseColor.rgb *= 1. - .26 * uWet; gTexN.b *= 1. - .42 * uWet; }
if (uWet > 0. && gUw < .5 && vWn.y > .5 && gBn.y > .97 && gSky > .85 && lay != ${TEX.GRASS}. && lay != ${TEX.SAND}. && lay != ${TEX.WOOD}.) {
  vec3 wq = vec3(vWp.x, 0., vWp.z); float pn = wvn(wq * .42 + 2.) * .62 + wvn(wq * 1.5) * .25 + wvn(wq * 5.) * .08 + (1. - hh1) * .10;   // 水先填滿低的地方和裂縫
  gPud = smoothstep(.72 - uWet * .17, .80 - uWet * .17, pn); float damp = smoothstep(.60 - uWet * .20, .74 - uWet * .17, pn);
  diffuseColor.rgb *= mix(1. - .22 * uWet, .55, damp); gTexN.b *= mix(1., .55, damp * (1. - gPud)); diffuseColor.rgb *= mix(1., .62, gPud);
}
if (uSnow > 0. && gUw < .5 && gSky > .7) {                             // 積雪：朝上的面先白，低的地方先填滿，慢慢蓋過去
  float up = smoothstep(.35, .85, gBn.y) * smoothstep(.72, .96, gSky), sk = smoothstep(1.05 - uSnow * 1.25, 1.35 - uSnow * 1.25, wvn(vWp * .7) * .45 + wvn(vWp * 4.) * .20 + (1. - hh1) * .35 + .12) * up;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .84, .90) * (.93 + .1 * wvn(vWp * 9.)), sk); gTexN = mix(gTexN, vec4(.5, .5, .72, 0.), sk * .85); gPud *= 1. - sk;
}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(roughness * gTexN.b * (vWn.y > .5 ? 1. - .22 * uWet : 1.) + gWear * .08, .03, smoothstep(.35, .8, gPud)), .03, 1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gTexN.a;')
        .replace('#include <normal_fragment_maps>', `
vec2 nxy = (gTexN.rg * 2. - 1.) * (1. - smoothstep(.2, .7, gPud) * .97);
if (gPud > .3) {                                                       // 水面：雨滴、腳步、子彈的漣漪
  vec2 rp = vec2(0.); float rf = smoothstep(26., 8., vDist);
  if (uRain > 0. && rf > 0.) rp += rainRip(vWp.xz) * uRain * .30 * rf;
  for (int i = 0; i < 8; i++) { vec4 R = uRip[i]; if (R.z > 2.2) continue; vec2 d = vWp.xz - R.xy; float l = length(d), w = l - R.z * 1.5; rp += d / max(l, .02) * sin(w * 26.) * exp(-abs(w) * 5.) * exp(-R.z * 1.9) * R.w * .30 / (1. + l); }
  rp += (vec2(wvn(vec3(vWp.xz * 2.2, uTime * .5)), wvn(vec3(vWp.zx * 2.2 + 7., uTime * .5))) - .5) * .012;
  nxy += rp * gPud;
}
gWN = normalize(tT * nxy.x + tB * nxy.y + gBn * sqrt(max(0.05, 1. - dot(nxy, nxy))) + gBend * (1. - gPud));
normal = normalize((viewMatrix * vec4(gWN, 0.)).xyz);`)
        .replace('#include <aomap_fragment>', `
float skyV = mix(uSkyMin, 1., gSky * gSky), vao = vAux.z;
if (uSSR > 0.) vao = mix(vao, 1., .78) * scrAO(tPrevZ, uPrevVP, vWp);     // 後製算的接觸陰影（上一格的）；有它的時候，方塊頂點的遮蔽就放輕
reflectedLight.indirectDiffuse *= vao * skyV * gCav;
reflectedLight.indirectSpecular *= vao * skyV * mix(gCav, 1., gPud);
reflectedLight.directDiffuse *= gSelf; reflectedLight.directSpecular *= gSelf;
if (gUw > .5) { reflectedLight.directDiffuse *= .55 + 1.5 * caust(vWp.xz + vWp.y * .4) * smoothstep(34., 12., vDist); reflectedLight.directSpecular *= .1; reflectedLight.indirectSpecular *= .15; }
vec3 gl = glowAt(tGlow, vWp + vWn * .22 + gWN * .4, uWorld);
reflectedLight.indirectDiffuse += gl * diffuseColor.rgb * vao * gCav * .8;
reflectedLight.directSpecular *= 1. - .92 * smoothstep(.02, .35, gPud) * (1. - smoothstep(.88, 1., gPud));   // 水窪邊緣半乾半濕，太陽反光會糊成一圈白邊 → 壓掉
if (gPud > .01) {
  vec3 vd = vRel / vDist, rd = reflect(vd, normalize(mix(vec3(0., 1., 0.), gWN, .8))); rd.y = abs(rd.y);
  float fr = .03 + .97 * pow(1. - clamp(rd.y, 0., 1.), 4.2);
  vec3 lampR = (glowAt(tGlow, vWp + rd * 1.4, uWorld) + glowAt(tGlow, vWp + rd * 3.2, uWorld)) * .8;          // 映出附近的燈
  float hitK = 0.; vec3 hitC = vec3(0.);
  if (uSSR > .75 && gPud > .25 && vDist < 45.) {                        // 動態反射：沿著反射方向走，拿上一格畫面裡碰到的東西
    float t = .25, dt = .35 + vDist * .02; vec3 p0 = vWp + vec3(0., .02, 0.); t *= .6 + .8 * wh31(vec3(gl_FragCoord.xy, 1.));
    for (int i = 0; i < 18; i++) {
      vec4 c = uPrevVP * vec4(p0 + rd * t, 1.); vec2 uv = c.xy / c.w * .5 + .5;
      if (c.w < .05 || uv.x < 0. || uv.x > 1. || uv.y > 1. || uv.y < 0.) break;
      float z = textureLod(tPrevZ, uv, 0.).g, dz = c.w - z;
      if (dz > 0. && dz < dt * 1.6 + .25) { vec2 e = smoothstep(vec2(0.), vec2(.10), uv) * smoothstep(vec2(1.), vec2(.90), uv); hitK = e.x * e.y; hitC = min(textureLod(tPrev, uv, 0.).rgb, vec3(12.)); break; }
      t += dt; dt *= 1.17;
    }
  }
  reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular + lampR * fr * gPud * (1. - hitK), hitC * fr, hitK * smoothstep(.3, .8, gPud));
}`);
    };
    return m;
  }

  // ───────── 網格 ─────────
  _buildChunk(c) {
    const pos = [], nor = [], col = [], aux = [], ind = [], sn = [], C1 = CHUNK + 1;
    if (!this._wd) { this._wd = new Float32Array(C1 * C1 * C1 * 6); this._ws = new Uint8Array(C1 * C1 * C1); } this._ws.fill(0);
    const x0 = c.cx * CHUNK, y0 = c.cy * CHUNK, z0 = c.cz * CHUNK;
    const x1 = Math.min(x0 + CHUNK, this.X), y1 = Math.min(y0 + CHUNK, this.Y), z1 = Math.min(z0 + CHUNK, this.Z);
    const aos = [0, 0, 0, 0];
    for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const i = this.idx(x, y, z);
      const t = this.types[i];
      if (!t || !VIS[t]) continue;
      const nat = NAT[t] === 1, def = BLOCK[t], tint = def.tint, cr = tint ? tint[0] : 1, cg = tint ? tint[1] : 1, cb = tint ? tint[2] : 1;
      const side = def.tex[0], top = def.tex.length > 1 ? def.tex[1] : side;
      const dmg = def.hp !== Infinity ? this._stage(i, t) * 0.5 : 0;

      for (let f = 0; f < 6; f++) {
        const F = FACES[f], n = F.n, u = F.u, v = F.v;
        const nx = x + n[0], ny = y + n[1], nz = z + n[2];
        if (VIS[this.get(nx, ny, nz)]) continue;
        const base = pos.length / 3, layer = f === 2 || (nat && f !== 3 && !this.get(x, y + 1, z)) ? top : side;   // 自然地形最上面那一格的側面也是草皮，斜坡才連得起來
        // 這一面的四個邊：低 4 位元 = 往外凸的邊（磨圓）、高 4 位元 = 跟別的方塊相接的內角（積灰）。順序：-a、+a、-b、+b（a、b = 著色器用的兩個軸）
        const E = EDGE[f >> 1]; let mk = 0;
        if (!nat) for (let e = 0; e < 4; e++) { const o = E[e]; if (this.get(nx + o[0], ny + o[1], nz + o[2])) mk |= 16 << e; else if (!this.get(x + o[0], y + o[1], z + o[2])) mk |= 1 << e; }
        const bx = x + (n[0] > 0 ? 1 : 0), by = y + (n[1] > 0 ? 1 : 0), bz = z + (n[2] > 0 ? 1 : 0);
        for (let vi = 0; vi < 4; vi++) {
          const a = vi === 1 || vi === 2 ? 1 : 0, b = vi >= 2 ? 1 : 0;
          const sa = a ? 1 : -1, sb = b ? 1 : -1;
          const s1 = this.get(nx + sa * u[0], ny + sa * u[1], nz + sa * u[2]) ? 1 : 0;
          const s2 = this.get(nx + sb * v[0], ny + sb * v[1], nz + sb * v[2]) ? 1 : 0;
          const cn = this.get(nx + sa * u[0] + sb * v[0], ny + sa * u[1] + sb * v[1], nz + sa * u[2] + sb * v[2]) ? 1 : 0;
          const ao = s1 && s2 ? 0 : 3 - (s1 + s2 + cn);
          aos[vi] = ao;
          const px = bx + a * u[0] + b * v[0], py = by + a * u[1] + b * v[1], pz = bz + a * u[2] + b * v[2];
          if (nat) {
            const q = px - x0 + C1 * (pz - z0 + C1 * (py - y0)), D = this._wd; if (!this._ws[q]) { this._ws[q] = 1; this._warp(px, py, pz, D, q * 6); }
            const k = q * 6; pos.push(px * BS + D[k], py * BS + D[k + 1], pz * BS + D[k + 2]); sn.push(D[k + 3] * 32767, D[k + 4] * 32767, D[k + 5] * 32767, 32767);
          } else { pos.push(px * BS, py * BS, pz * BS); sn.push(n[0] * 32767, n[1] * 32767, n[2] * 32767, 0); }
          nor.push(n[0], n[1], n[2]);
          col.push(cr, cg, cb);
          aux.push(layer, dmg, nat ? 0.45 + 0.55 * AO[ao] : AO[ao], mk);
        }
        if (aos[0] + aos[2] >= aos[1] + aos[3]) ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
        else ind.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
      }
    }
    c.mesh.geometry.dispose();
    if (!ind.length) { c.mesh.geometry = new THREE.BufferGeometry(); c.mesh.visible = false; return; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 4));
    g.setAttribute('sn', new THREE.Int16BufferAttribute(sn, 4, true));
    g.setIndex(ind);
    g.computeBoundingSphere();
    c.mesh.geometry = g;
    c.mesh.visible = true;
  }

  // ───────── 碰撞與射線 ─────────
  boxSolid(x0, y0, z0, x1, y1, z1) {
    const ax = Math.floor(x0 / BS), ay = Math.floor(y0 / BS), az = Math.floor(z0 / BS);
    const bx = Math.floor((x1 - 1e-6) / BS), by = Math.floor((y1 - 1e-6) / BS), bz = Math.floor((z1 - 1e-6) / BS);
    for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) if (this.get(x, y, z)) return true;
    return false;
  }

  // 體素 DDA。回傳 null 或 { x,y,z, nx,ny,nz, dist, type, oob }
  raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    if (!(dx || dy || dz)) return null;
    let x = Math.floor(ox / BS), y = Math.floor(oy / BS), z = Math.floor(oz / BS);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(BS / dx) : Infinity, tdy = dy !== 0 ? Math.abs(BS / dy) : Infinity, tdz = dz !== 0 ? Math.abs(BS / dz) : Infinity;
    let tx = dx !== 0 ? (dx > 0 ? (x + 1) * BS - ox : ox - x * BS) / Math.abs(dx) : Infinity;
    let ty = dy !== 0 ? (dy > 0 ? (y + 1) * BS - oy : oy - y * BS) / Math.abs(dy) : Infinity;
    let tz = dz !== 0 ? (dz > 0 ? (z + 1) * BS - oz : oz - z * BS) / Math.abs(dz) : Infinity;
    let nx = 0, ny = 0, nz = 0, t = 0;
    let b = this.get(x, y, z);
    if (b) {
      // 起點在自然地形的格子裡、但還在畫出來的斜面外面（滾到斜坡上的手榴彈）：從碰到斜面的地方才算
      const e = NAT[b] ? this._enter(x, y, z, ox, oy, oz, dx, dy, dz, 0, Math.min(tx, ty, tz)) : 0;
      if (e > maxDist) return null; if (e >= 0) return { x, y, z, nx: e > 0 ? 0 : -dx, ny: e > 0 ? 1 : -dy, nz: e > 0 ? 0 : -dz, dist: e, type: b, oob: !this.inb(x, y, z) };
    }
    for (let guard = 0; guard < 2000; guard++) {
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
      else if (ty < tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
      else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
      if (t > maxDist) return null;
      if (y >= this.Y && dy >= 0) return null;
      b = this.get(x, y, z);
      if (b && NAT[b]) { const e = this._enter(x, y, z, ox, oy, oz, dx, dy, dz, t, Math.min(tx, ty, tz)); if (e < 0) continue; t = e; if (t > maxDist) return null; }
      if (b) return { x, y, z, nx, ny, nz, dist: t, type: b, oob: !this.inb(x, y, z) };
    }
    return null;
  }

  // 子彈一路穿過去：power = 穿透力，每進一格實心方塊扣掉那種材料的 pen，不夠扣就停在那一格。
  // 回傳 { end: 停下來的距離, hits: [{ x,y,z, nx,ny,nz, dist, type, left: 穿過之後剩下的穿透力（停住 = -1）, exit: 穿出去的距離 }] }
  pierce(ox, oy, oz, dx, dy, dz, maxDist, power) {
    const out = { end: maxDist, hits: [] };
    if (!(dx || dy || dz)) return out;
    let x = Math.floor(ox / BS), y = Math.floor(oy / BS), z = Math.floor(oz / BS);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(BS / dx) : Infinity, tdy = dy !== 0 ? Math.abs(BS / dy) : Infinity, tdz = dz !== 0 ? Math.abs(BS / dz) : Infinity;
    let tx = dx !== 0 ? (dx > 0 ? (x + 1) * BS - ox : ox - x * BS) / Math.abs(dx) : Infinity;
    let ty = dy !== 0 ? (dy > 0 ? (y + 1) * BS - oy : oy - y * BS) / Math.abs(dy) : Infinity;
    let tz = dz !== 0 ? (dz > 0 ? (z + 1) * BS - oz : oz - z * BS) / Math.abs(dz) : Infinity;
    let nx = 0, ny = 0, nz = 0, t = 0, left = power, inside = null;
    for (let guard = 0; guard < 2000; guard++) {
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
      else if (ty < tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
      else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
      if (t > maxDist || (y >= this.Y && dy >= 0)) return out;
      let b = this.get(x, y, z); if (b && NAT[b] && this._enter(x, y, z, ox, oy, oz, dx, dy, dz, t, Math.min(tx, ty, tz)) < 0) b = 0;
      if (!b) { if (inside) { inside.exit = t; inside = null; } continue; }
      const oob = !this.inb(x, y, z), cost = oob ? Infinity : BLOCK[b].pen;
      const h = { x, y, z, nx, ny, nz, dist: t, type: b, oob, left: -1, exit: 0, first: !inside };
      out.hits.push(h);
      if (cost > left || out.hits.length >= 8) { out.end = t; return out; }
      left -= cost; h.left = left; inside = h;
    }
    return out;
  }
}
