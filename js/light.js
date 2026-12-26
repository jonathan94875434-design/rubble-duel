import * as THREE from 'three';
import { BS } from './config.js';

// 天光：每一格空氣「看得到多少天空」（0..15）。
// 頭上沒東西的格子 = 15，往旁邊、往屋簷底下每走一格少 1 → 室內、隧道、地下道自然就比較暗。
// 算好的結果放進一張 3D 貼圖給著色器查，所以牆被打破時不用重建網格，光就會跟著漏進去。
export class SkyLight {
  constructor(world) {
    this.w = world;
    const { X, Y, Z } = world, n = X * Y * Z;
    this.L = new Uint8Array(n); this.q = new Int32Array(n);
    // 方塊索引是 x + X*(z + Z*y) → 貼圖的三個軸依序是 x、z、y
    const t = this.tex = new THREE.Data3DTexture(this.L, X, Z, Y);
    t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1;
    this.rev = -1; this.at = 0;
    this.size = new THREE.Vector3(X * BS, Z * BS, Y * BS);
  }

  // 地形有變才重算，而且至少隔 120 毫秒（連續掃射打掉一排方塊時不會每幀都算）
  update(now) {
    if (this.rev === this.w.rev || now - this.at < 120) return;
    this.recompute(); this.at = now;
  }

  recompute() {
    const w = this.w, { X, Y, Z, types } = w, L = this.L, q = this.q, XZ = X * Z;
    let head = 0, tail = 0;
    L.fill(0);
    for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) {
      for (let y = Y - 1, i = x + X * (z + Z * y); y >= 0; y--, i -= XZ) { if (types[i]) break; L[i] = 15; q[tail++] = i; }
    }
    while (head < tail) {
      const i = q[head++], l = L[i] - 1;
      if (l <= 0) continue;
      const x = i % X, r = (i - x) / X, z = r % Z, y = (r - z) / Z;
      let j;
      if (x > 0 && !types[j = i - 1] && L[j] < l) { L[j] = l; q[tail++] = j; }
      if (x < X - 1 && !types[j = i + 1] && L[j] < l) { L[j] = l; q[tail++] = j; }
      if (z > 0 && !types[j = i - X] && L[j] < l) { L[j] = l; q[tail++] = j; }
      if (z < Z - 1 && !types[j = i + X] && L[j] < l) { L[j] = l; q[tail++] = j; }
      if (y > 0 && !types[j = i - XZ] && L[j] < l) { L[j] = l; q[tail++] = j; }
      if (y < Y - 1 && !types[j = i + XZ] && L[j] < l) { L[j] = l; q[tail++] = j; }
    }
    this.rev = w.rev; this.tex.needsUpdate = true;
  }

  // 某個位置（公尺）的天光 0..1，給槍、角色這些不是方塊的東西用
  at3(x, y, z) {
    const w = this.w, bx = Math.floor(x / BS), by = Math.floor(y / BS), bz = Math.floor(z / BS);
    if (by >= w.Y) return 1;
    if (bx < 0 || bz < 0 || by < 0 || bx >= w.X || bz >= w.Z) return 0;
    return this.L[bx + w.X * (bz + w.Z * by)] / 15;
  }
}

// 燈光：每盞燈從自己那一格往外「流」出去，碰到牆就停、繞過轉角會變暗，加總之後放進一張彩色的 3D 貼圖給著色器查。
// 好處：燈再多，畫面的成本都一樣（只多查一次貼圖）；牆被打破時光會跟著漏出去。
const GMAX = 4;   // 貼圖存得下的最大亮度
export class GlowLight {
  constructor(world) {
    this.w = world;
    const { X, Y, Z } = world, n = X * Y * Z;
    this.acc = new Float32Array(n * 3); this.data = new Uint8Array(n * 4);
    const t = this.tex = new THREE.Data3DTexture(this.data, X, Z, Y);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
    this.lamps = []; this.dirty = new Set(); this.at = 0;
    this.dist = new Int16Array(33 * 33 * 33); this.q = new Int32Array(33 * 33 * 33);
  }

  // 一盞燈 = { x, y, z（公尺）, r（照多遠，公尺，最多 8）, c: [r, g, b]（已經乘好亮度） }
  setLamps(list) {
    this.acc.fill(0); this.dirty.clear(); this.lamps = list;
    for (const l of list) { this._trace(l); this._add(l, 1); }
    this._encode(0, 0, 0, this.w.X - 1, this.w.Y - 1, this.w.Z - 1); this.tex.needsUpdate = true;
  }
  // 地形換回原樣（新的一局）：之前因為牆被打破而改過的燈要重算
  relight() { for (const l of this.lamps) if (l.moved) { this.dirty.add(l); l.moved = false; } this.at = 0; }
  remove(l) { const i = this.lamps.indexOf(l); if (i < 0) return; this.lamps.splice(i, 1); this.dirty.delete(l); this._add(l, -1); this._enc(l); this.tex.needsUpdate = true; }

  // 這一格的方塊變了 → 附近的燈要重算
  touch(x, y, z) { for (const l of this.lamps) if (Math.abs(x - l.bx) <= l.R && Math.abs(y - l.by) <= l.R && Math.abs(z - l.bz) <= l.R) this.dirty.add(l); }
  update(now) {
    if (!this.dirty.size || now - this.at < 130) return;
    this.at = now; let n = 0;
    for (const l of this.dirty) { this._add(l, -1); this._trace(l); this._add(l, 1); this._enc(l); l.moved = true; this.dirty.delete(l); if (++n >= 10) break; }   // 一次最多算 10 盞，剩下的下一輪
    this.tex.needsUpdate = true;
  }

  _trace(l) {
    const w = this.w, R = l.R = Math.min(16, Math.ceil(l.r / BS)), S = 2 * R + 1, SS = S * S, D = this.dist, q = this.q;
    const bx = l.bx = Math.floor(l.x / BS), by = l.by = Math.floor(l.y / BS), bz = l.bz = Math.floor(l.z / BS);
    const L = l.loc && l.loc.length === SS * S ? l.loc : (l.loc = new Float32Array(SS * S)); L.fill(0);
    D.fill(-1, 0, SS * S);
    let head = 0, tail = 0; const s0 = R + S * (R + S * R); D[s0] = 0; q[tail++] = s0;
    while (head < tail) {
      const i = q[head++], x = i % S, r = (i - x) / S, z = r % S, y = (r - z) / S, p = D[i];
      const dx = x - R, dy = y - R, dz = z - R, d = Math.sqrt(dx * dx + dy * dy + dz * dz) * BS / l.r;
      if (d >= 1) continue;
      const det = p - Math.abs(dx) - Math.abs(dy) - Math.abs(dz), f = 1 - d * d, m = d * l.r;
      const v = (f * f / (1 + m * m * 0.16)) * Math.max(0, 1 - det / 9);       // det = 繞了多少路：轉角後面比較暗
      if (v <= 0.002) continue;
      L[i] = v;
      if (p >= R * 2) continue;
      for (let k = 0; k < 6; k++) {
        const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0), nz = z + (k === 4 ? 1 : k === 5 ? -1 : 0);
        if (nx < 0 || ny < 0 || nz < 0 || nx >= S || ny >= S || nz >= S) continue;
        const j = nx + S * (nz + S * ny);
        if (D[j] >= 0) continue;
        const wx = bx + nx - R, wy = by + ny - R, wz = bz + nz - R;
        if (!w.inb(wx, wy, wz) || w.types[wx + w.X * (wz + w.Z * wy)]) continue;
        D[j] = p + 1; q[tail++] = j;
      }
    }
  }
  _add(l, sg) {
    const w = this.w, A = this.acc, L = l.loc, R = l.R, S = 2 * R + 1, r = l.c[0] * sg, g = l.c[1] * sg, b = l.c[2] * sg;
    for (let i = 0; i < L.length; i++) {
      const v = L[i]; if (!v) continue;
      const x = i % S, q = (i - x) / S, z = q % S, y = (q - z) / S, j = (l.bx + x - R + w.X * (l.bz + z - R + w.Z * (l.by + y - R))) * 3;
      A[j] += r * v; A[j + 1] += g * v; A[j + 2] += b * v;
    }
  }
  _enc(l) { this._encode(l.bx - l.R, l.by - l.R, l.bz - l.R, l.bx + l.R, l.by + l.R, l.bz + l.R); }
  _encode(x0, y0, z0, x1, y1, z1) {
    const w = this.w, A = this.acc, T = this.data, e = (v) => (v <= 0.0001 ? 0 : Math.min(255, Math.sqrt(v / GMAX) * 255));
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); z0 = Math.max(0, z0); x1 = Math.min(w.X - 1, x1); y1 = Math.min(w.Y - 1, y1); z1 = Math.min(w.Z - 1, z1);
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0, i = x0 + w.X * (z + w.Z * y); x <= x1; x++, i++) { T[i * 4] = e(A[i * 3]); T[i * 4 + 1] = e(A[i * 3 + 1]); T[i * 4 + 2] = e(A[i * 3 + 2]); }
  }

  // 某個位置（公尺）的燈光顏色，寫進 out（THREE.Color）
  at3(x, y, z, out) {
    const w = this.w, bx = Math.floor(x / BS), by = Math.floor(y / BS), bz = Math.floor(z / BS);
    if (!w.inb(bx, by, bz)) return out.setRGB(0, 0, 0);
    const i = (bx + w.X * (bz + w.Z * by)) * 3; return out.setRGB(Math.min(GMAX, this.acc[i]), Math.min(GMAX, this.acc[i + 1]), Math.min(GMAX, this.acc[i + 2]));
  }
}
// 著色器裡把貼圖的值還原成亮度
export const GLOW_GLSL = 'vec3 glowAt(sampler3D t, vec3 p, vec3 sz) { vec3 g = texture(t, p.xzy / sz).rgb; return g * g * 4.; }';
// 後製算出來的接觸陰影（post.js 的 aoA：r = 沒被擋住的比例、g = 離鏡頭多遠）。是上一格的，所以要先換算這個點上一格在螢幕的哪裡；對不上深度就當作沒有
export const AO_GLSL = 'float scrAO(sampler2D t, mat4 vp, vec3 p) { vec4 c = vp * vec4(p, 1.); if (c.w < .05) return 1.; vec2 u = c.xy / c.w * .5 + .5; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) return 1.; vec2 a = textureLod(t, u, 0.).rg; return mix(1., a.r, smoothstep(.08, .03, abs(a.g - c.w) / c.w)); }';
