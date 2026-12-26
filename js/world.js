import * as THREE from 'three';
import { BS, WORLD, CHUNK } from './config.js';
import { MAPS } from './maps.js';
import { TEX } from './textures.js';
import { SkyLight, GlowLight, GLOW_GLSL, AO_GLSL } from './light.js';

export const B = {
  AIR: 0, BEDROCK: 1, GROUND: 2, CONCRETE: 3, BRICK: 4, WOOD: 5, METAL: 6, WALL: 7, CONT_R: 8, CONT_B: 9, CONT_Y: 10, SAND: 11, SANDGROUND: 12, PLASTER: 13, ROCK: 14,
  GRASS: 15, TILE: 16, SHEET: 17, SANDBAG: 18, DIRT: 19,
};

// hp    要打多少傷害才會碎；Infinity = 打不壞
// color 碎屑、小地圖用的代表色
// tex   [側面, 頂面] 用哪一層材質（只寫一個 = 六面都一樣）
// tint  整塊再乘上的顏色（貨櫃的紅藍黃）
// surf  踩上去、子彈打到的聲音種類
// pen   子彈穿過一格要消耗多少「穿透力」（越硬越厚的材料越大；Infinity = 完全打不穿）
// burn  會被燃燒瓶燒掉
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
  { name: '沙地', hp: 160, color: [0.64, 0.53, 0.36], tex: [TEX.SAND], surf: 'sand', pen: 45 },
  { name: '灰泥牆', hp: 100, color: [0.68, 0.64, 0.57], tex: [TEX.PLASTER], surf: 'concrete', pen: 22 },
  { name: '岩石', hp: 220, color: [0.33, 0.30, 0.27], tex: [TEX.ROCK], surf: 'rock', pen: 55 },
  { name: '草地', hp: 160, color: [0.20, 0.30, 0.09], tex: [TEX.DIRT, TEX.GRASS], surf: 'dirt', pen: 45 },
  { name: '地磚', hp: 180, color: [0.44, 0.44, 0.42], tex: [TEX.TILE], surf: 'concrete', pen: 34 },
  { name: '鐵皮浪板', hp: 70, color: [0.42, 0.32, 0.24], tex: [TEX.SHEET], surf: 'metal', pen: 6 },
  { name: '沙包', hp: 260, color: [0.46, 0.41, 0.29], tex: [TEX.SANDBAG], surf: 'sand', pen: 60 },
  { name: '泥土', hp: 150, color: [0.30, 0.21, 0.13], tex: [TEX.DIRT], surf: 'dirt', pen: 45 },
];
export const BLOCK_IDS = BLOCK.map((b, i) => i).filter((i) => i > 0);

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
      uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 9, 0)) }, tPrev: { value: null }, tPrevZ: { value: null }, uPrevVP: { value: new THREE.Matrix4() }, uSSR: { value: 0 }, uSkyL: { value: new THREE.Vector3(0.6, 0.65, 0.7) }, uGndL: { value: new THREE.Vector3(0.2, 0.2, 0.2) } };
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
    this.types.fill(0); this.hp.fill(0); this.rev++;
    MAPS[this.mapId].build(this);
    for (let i = 0; i < this.chunks.length; i++) this.dirty.add(i);
    this.light.recompute();
    this.update();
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
      this.types[i] = 0; this.hp[i] = 0; this.rev++;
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
    if (!this.dirty.size) return;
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
        .replace('#include <common>', '#include <common>\nattribute vec4 aux;\nvarying vec4 vAux;\nvarying vec3 vWp;\nvarying vec3 vWn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAux = aux; vWp = position; vWn = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray tAlb; uniform sampler2DArray tNrm; uniform highp sampler3D tSky; uniform highp sampler3D tGlow; uniform float uSkyMin; uniform float uWet; uniform vec3 uWorld; uniform vec3 uWallT;
uniform vec4 uTexP[${TEX.COUNT}]; uniform float uPom, uTime, uRain, uSSR; uniform vec3 uSunW; uniform vec4 uRip[8]; uniform sampler2D tPrev, tPrevZ; uniform mat4 uPrevVP;
varying vec4 vAux; varying vec3 vWp; varying vec3 vWn;
vec4 gTexN; float gSky, gPud, gSelf, gCav, gWear; vec3 gWN, gBend;
${GLOW_GLSL}
${AO_GLSL}
float wh31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float wvn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(wh31(i), wh31(i + vec3(1., 0., 0.)), f.x), mix(wh31(i + vec3(0., 1., 0.)), wh31(i + vec3(1., 1., 0.)), f.x), f.y),
             mix(mix(wh31(i + vec3(0., 0., 1.)), wh31(i + vec3(1., 0., 1.)), f.x), mix(wh31(i + vec3(0., 1., 1.)), wh31(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }
float hgt(vec3 uv, vec2 dx, vec2 dy) { return textureGrad(tAlb, uv, dx, dy).a; }
// 雨滴落在水面的圈圈：每一格隨機時間落一滴
vec2 rainRip(vec2 p) { vec2 s = vec2(0.); for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 3.1 : 4.7) + float(k) * 7.3, c = floor(q), f = fract(q) - .5; float r = wh31(vec3(c, float(k))), t = fract(uTime * (.9 + r * .5) + r * 9.); vec2 o = (vec2(wh31(vec3(c, 3.)), wh31(vec3(c, 5.))) - .5) * .5, d = f - o; float l = length(d), w = l - t * .45; s += d / max(l, .01) * sin(w * 70.) * smoothstep(.06, 0., abs(w)) * (1. - t) * smoothstep(.5, .35, max(abs(f.x), abs(f.y))); } return s; }`)
        .replace('#include <map_fragment>', `
vec3 wan = abs(vWn);
vec3 tT = wan.y > .5 ? vec3(1., 0., 0.) : (wan.x > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.));
vec3 tB = wan.y > .5 ? vec3(0., 0., 1.) : vec3(0., 1., 0.);
vec2 wuv = vec2(dot(vWp, tT), dot(vWp, tB));
float lay = floor(vAux.x + .5); vec4 TP = uTexP[int(lay)];
vec2 tuv = wuv * TP.x, tdx = dFdx(tuv), tdy = dFdy(tuv);
vec3 vRel = vWp - cameraPosition; float vDist = length(vRel);
// 打散重複：同一張照片換兩個位置取樣，照一張很慢的雜訊融接 → 大片地面看不出一格一格重複
vec2 of1 = vec2(0.), of2 = vec2(0.); float ofk = 0.;
if (TP.z > .5) { float nk = wvn(vWp * .55 + lay * 3.) * 6., ni = floor(nk), nf = fract(nk); of1 = sin(vec2(3., 7.) * ni) * .5; of2 = sin(vec2(3., 7.) * (ni + 1.)) * .5; ofk = smoothstep(.3, .7, nf); }
gSelf = 1.; gCav = 1.;
float pk = uPom * smoothstep(13., 7., vDist);
if (pk > 0. && TP.y > 0.) {                                            // 視差凹凸：沿著視線一層一層往下找，直到碰到表面
  vec3 vd = vRel / vDist; vec3 vt = vec3(dot(vd, tT), dot(vd, tB), -dot(vd, vWn));
  vec2 po = ofk < .5 ? of1 : of2, sh = vt.xy / max(vt.z, .24) * TP.y * TP.x * pk;
  int N = int(mix(18., 8., clamp(vt.z, 0., 1.))); float st = 1. / float(N), d = 0., h0 = 1., hl = 1., dl = 0.;
  vec2 q = tuv;
  for (int i = 0; i < 18; i++) { h0 = 1. - hgt(vec3(q + po, lay), tdx, tdy); if (d >= h0 || i >= N) break; hl = h0; dl = d; d += st; q = tuv + sh * d; }
  float e1 = d - h0, e0 = hl - dl; d = mix(dl, d, clamp(e0 / max(e0 + e1, 1e-4), 0., 1.)); q = tuv + sh * d;
  tuv = q; float hh = 1. - d; gCav = mix(1., .45 + .55 * smoothstep(0., .55, hh), pk);
  vec3 lt = vec3(dot(uSunW, tT), dot(uSunW, tB), dot(uSunW, vWn));
  if (lt.z > .02) {                                                    // 凸起來的地方會在旁邊留下影子
    vec2 ls = lt.xy / max(lt.z, .18) * TP.y * TP.x; float occ = 0.;
    for (int i = 1; i <= 6; i++) { float t = float(i) / 6. * d; occ = max(occ, (hgt(vec3(q + po + ls * t, lay), tdx, tdy) - (hh + t)) * (1.15 - float(i) / 7.)); }
    gSelf = 1. - clamp(occ * 7., 0., .85) * pk;
  }
}
vec4 a4 = textureGrad(tAlb, vec3(tuv + of1, lay), tdx, tdy); gTexN = textureGrad(tNrm, vec3(tuv + of1, lay), tdx, tdy);
if (ofk > 0.) { float kb = ofk; a4 = mix(a4, textureGrad(tAlb, vec3(tuv + of2, lay), tdx, tdy), kb); gTexN = mix(gTexN, textureGrad(tNrm, vec3(tuv + of2, lay), tdx, tdy), kb); }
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
diffuseColor.rgb *= alb;
gSky = texture(tSky, (vWp + vWn * .3).xzy / uWorld).r * 17.;
gPud = 0.;
if (uWet > 0. && vWn.y > .5 && gSky > .85 && lay != ${TEX.GRASS}. && lay != ${TEX.SAND}. && lay != ${TEX.WOOD}.) {
  vec3 wq = vec3(vWp.x, 0., vWp.z); float pn = wvn(wq * .42 + 2.) * .62 + wvn(wq * 1.5) * .25 + wvn(wq * 5.) * .08 + (1. - hh1) * .10;   // 水先填滿低的地方和裂縫
  gPud = smoothstep(.72 - uWet * .17, .80 - uWet * .17, pn); float damp = smoothstep(.60 - uWet * .20, .74 - uWet * .17, pn);
  diffuseColor.rgb *= mix(1. - .22 * uWet, .55, damp); gTexN.b *= mix(1., .55, damp * (1. - gPud)); diffuseColor.rgb *= mix(1., .62, gPud);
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
gWN = normalize(tT * nxy.x + tB * nxy.y + vWn * sqrt(max(0.05, 1. - dot(nxy, nxy))) + gBend * (1. - gPud));
normal = normalize((viewMatrix * vec4(gWN, 0.)).xyz);`)
        .replace('#include <aomap_fragment>', `
float skyV = mix(uSkyMin, 1., gSky * gSky), vao = vAux.z;
if (uSSR > 0.) vao = mix(vao, 1., .78) * scrAO(tPrevZ, uPrevVP, vWp);     // 後製算的接觸陰影（上一格的）；有它的時候，方塊頂點的遮蔽就放輕
reflectedLight.indirectDiffuse *= vao * skyV * gCav;
reflectedLight.indirectSpecular *= vao * skyV * mix(gCav, 1., gPud);
reflectedLight.directDiffuse *= gSelf; reflectedLight.directSpecular *= gSelf;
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
    const pos = [], nor = [], col = [], aux = [], ind = [];
    const x0 = c.cx * CHUNK, y0 = c.cy * CHUNK, z0 = c.cz * CHUNK;
    const x1 = Math.min(x0 + CHUNK, this.X), y1 = Math.min(y0 + CHUNK, this.Y), z1 = Math.min(z0 + CHUNK, this.Z);
    const aos = [0, 0, 0, 0];
    for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const i = this.idx(x, y, z);
      const t = this.types[i];
      if (!t) continue;
      const def = BLOCK[t], tint = def.tint, cr = tint ? tint[0] : 1, cg = tint ? tint[1] : 1, cb = tint ? tint[2] : 1;
      const side = def.tex[0], top = def.tex.length > 1 ? def.tex[1] : side;
      const dmg = def.hp !== Infinity ? this._stage(i, t) * 0.5 : 0;

      for (let f = 0; f < 6; f++) {
        const F = FACES[f], n = F.n, u = F.u, v = F.v;
        const nx = x + n[0], ny = y + n[1], nz = z + n[2];
        if (this.get(nx, ny, nz)) continue;
        const base = pos.length / 3, layer = f === 2 ? top : side;
        // 這一面的四個邊：低 4 位元 = 往外凸的邊（磨圓）、高 4 位元 = 跟別的方塊相接的內角（積灰）。順序：-a、+a、-b、+b（a、b = 著色器用的兩個軸）
        const E = EDGE[f >> 1]; let mk = 0;
        for (let e = 0; e < 4; e++) { const o = E[e]; if (this.get(nx + o[0], ny + o[1], nz + o[2])) mk |= 16 << e; else if (!this.get(x + o[0], y + o[1], z + o[2])) mk |= 1 << e; }
        const bx = x + (n[0] > 0 ? 1 : 0), by = y + (n[1] > 0 ? 1 : 0), bz = z + (n[2] > 0 ? 1 : 0);
        for (let vi = 0; vi < 4; vi++) {
          const a = vi === 1 || vi === 2 ? 1 : 0, b = vi >= 2 ? 1 : 0;
          const sa = a ? 1 : -1, sb = b ? 1 : -1;
          const s1 = this.get(nx + sa * u[0], ny + sa * u[1], nz + sa * u[2]) ? 1 : 0;
          const s2 = this.get(nx + sb * v[0], ny + sb * v[1], nz + sb * v[2]) ? 1 : 0;
          const cn = this.get(nx + sa * u[0] + sb * v[0], ny + sa * u[1] + sb * v[1], nz + sa * u[2] + sb * v[2]) ? 1 : 0;
          const ao = s1 && s2 ? 0 : 3 - (s1 + s2 + cn);
          aos[vi] = ao;
          pos.push((bx + a * u[0] + b * v[0]) * BS, (by + a * u[1] + b * v[1]) * BS, (bz + a * u[2] + b * v[2]) * BS);
          nor.push(n[0], n[1], n[2]);
          col.push(cr, cg, cb);
          aux.push(layer, dmg, AO[ao], mk);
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
    if (b) return { x, y, z, nx: -dx, ny: -dy, nz: -dz, dist: 0, type: b, oob: !this.inb(x, y, z) };
    for (let guard = 0; guard < 2000; guard++) {
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
      else if (ty < tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
      else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
      if (t > maxDist) return null;
      if (y >= this.Y && dy >= 0) return null;
      b = this.get(x, y, z);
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
      const b = this.get(x, y, z);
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
