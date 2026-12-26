import * as THREE from 'three';
import { SKINS } from './skins.js';
import { K, Kit, setLod, body, ball, box, slab, plate, shell, wrapP, band, tube, curve, prism, stud } from './heroes.js';

// 每一套造型：pal = 色票（[種類, 顏色, 金屬度, 粗糙度]）、make(k) = 把零件掛到骨頭上、cape = 披風或圍巾、back = 倒地時背後墊多高、wear = 磨損程度
// 骨頭座標：-Z 是正面、+X 是右手邊、+Y 往上；手腳的骨頭沿 -Y 往下長。頭頂 ≈ 骨頭 head 的 y 0.29（全身 1.80 公尺）
const PI = Math.PI, HP = PI / 2;
const cl = (c, r = 0.86) => [K.CLOTH, c, 0, r], le = (c, r = 0.52) => [K.LEATHER, c, 0, r], pa = (c, m = 0.35, r = 0.36) => [K.PAINT, c, m, r], me = (c = 0x5a5f68, r = 0.38) => [K.METAL, c, 0.92, r], ru = (c = 0x1d1f24, r = 0.62) => [K.RUBBER, c, 0, r];
const cb = (c = 0x3a3d44) => [K.CARBON, c, 0.4, 0.4], gl = (c, i = 0.5, flow = 0) => [K.GLOW, c, flow, i], vi = (c, e = 0.35, r = 0.08) => [K.VISOR, c, e, r], en = (c, r = 0.3) => [K.ENGRAVE, c, 0.95, r], bo = (c = 0xd9ceb4) => [K.BONE, c, 0, 0.55], fu = (c) => [K.FUR, c, 0, 1], cm = (c) => [K.CAMO, c, 0, 0.88], sc = (c, big) => [K.SCALE, c, big ? 1 : 0, 0.35], la = (c = 0x2a211e) => [K.LAVA, c, 0, 0.7], au = (c = 0xcfe6f2) => [K.AURORA, c, 0.5, 0.2];
const TEAM = -1, BASE = { dark: ru(), sole: ru(0x17181b, 0.8), metal: me(), face: cl(0x23252b, 0.9) };

// ═════════ 共用的身體：緊身衣（肩寬腰窄）、手、靴子 ═════════
const ARM_U = [[0.064, 0.03, 0.032], [0.045, 0.054, 0.056], [0.012, 0.066, 0.066], [-0.04, 0.065, 0.066], [-0.1, 0.058, 0.061], [-0.16, 0.052, 0.056], [-0.22, 0.046, 0.049], [-0.29, 0.044, 0.046], [-0.33, 0.034, 0.036]];
const ARM_F = [[0.036, 0.028], [0.018, 0.042], [-0.03, 0.048, 0.05], [-0.08, 0.046, 0.048], [-0.15, 0.038, 0.04], [-0.21, 0.032, 0.034], [-0.272, 0.029, 0.031]];
const THIGH = [[0.095, 0.05, 0.056], [0.06, 0.078, 0.084], [0, 0.088, 0.096], [-0.08, 0.087, 0.096], [-0.17, 0.079, 0.087], [-0.27, 0.067, 0.073], [-0.35, 0.058, 0.063], [-0.42, 0.054, 0.058], [-0.475, 0.04, 0.044]];
const SHIN = [[0.045, 0.036, 0.038], [0.02, 0.051, 0.054], [-0.04, 0.054, 0.058, 0, 0.006], [-0.11, 0.056, 0.064, 0, 0.014], [-0.18, 0.05, 0.056, 0, 0.012], [-0.26, 0.042, 0.045, 0, 0.006], [-0.34, 0.037, 0.039], [-0.39, 0.036, 0.038]];
const TORSO = [[-0.045, 0.142, 0.1, 0, 0, 2.3], [0.03, 0.163, 0.112, 0, -0.003, 2.4], [0.1, 0.184, 0.122, 0, -0.008, 2.5], [0.17, 0.188, 0.118, 0, -0.005, 2.5], [0.22, 0.17, 0.1, 0, 0, 2.3], [0.255, 0.115, 0.08], [0.283, 0.066, 0.062], [0.34, 0.055, 0.057, 0, -0.004]];
const WAIST = [[-0.07, 0.15, 0.112], [0, 0.136, 0.1, 0, 0, 2.2], [0.06, 0.131, 0.097, 0, 0, 2.2], [0.13, 0.141, 0.1, 0, 0, 2.3], [0.19, 0.15, 0.104]];
const PELVIS = [[-0.12, 0.06, 0.066, 0, 0.004], [-0.09, 0.118, 0.1, 0, 0.006], [-0.04, 0.156, 0.122, 0, 0.01], [0.02, 0.16, 0.121, 0, 0.008], [0.08, 0.146, 0.108], [0.12, 0.134, 0.1]];
const HEAD = [[-0.02, 0.05, 0.056, 0, 0.012], [0.02, 0.058, 0.07, 0, 0], [0.05, 0.066, 0.086, 0, -0.008], [0.09, 0.072, 0.093, 0, -0.006], [0.135, 0.077, 0.099, 0, 0], [0.18, 0.077, 0.101, 0, 0.004], [0.22, 0.066, 0.087, 0, 0.006], [0.248, 0.042, 0.056, 0, 0.006], [0.258, 0.015, 0.02, 0, 0.006]];
function boot(k, sd, s, o = {}) {
  const up = o.boot || 'boot', so = o.sole || 'sole', w = o.w || 1, Z = [[0.083, 0.022, -0.02], [0.07, 0.036, 0.036], [0.035, 0.043, 0.062], [-0.01, 0.044, 0.045], [-0.055, 0.047, 0.008], [-0.105, 0.05, -0.018], [-0.15, 0.046, -0.032], [-0.18, 0.03, -0.044], [-0.19, 0.01, -0.056]];
  k.add('ft' + sd, body(Z.map(([z, hw, top]) => [z, hw * w, (top + 0.078) / 2, 0, -(top - 0.078) / 2, 2.7]), 12), up, 0, 0, 0, HP, 0, 0, 1, 1, 1);   // 沿腳長方向疊截面（躺下來的肢體）
  const out = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * PI, c = Math.cos(a), q = Math.sin(a); out.push([(0.043 + 0.01 * Math.max(0, c) * (1 - Math.max(0, c - 0.6))) * w * q, -0.053 + (c > 0 ? 0.147 : 0.143) * c * -1]); }
  k.add('ft' + sd, prism(out, 0.022, 0.004), so, 0, -0.075, 0, HP, 0, 0); k.add('ft' + sd, box(0.07 * w, 0.012, 0.055, 0.003), so, 0, -0.063, 0.045);
  if (o.cap !== 0) k.add('ft' + sd, shell(0.051 * w, 0.05, 0.075, -1.35, 1.35, 0.2, 0.56, 0.006, 8, 3), o.cap || up, 0, -0.062, -0.12);
  k.add('sh' + sd, body([[-0.2, 0.05 * w, 0.055, 0, 0.008], [-0.215, 0.054 * w, 0.058, 0, 0.008], [-0.235, 0.05 * w, 0.053, 0, 0.007], [-0.33, 0.045 * w, 0.048], [-0.4, 0.043 * w, 0.047, 0, 0.004]], 12), up);
  if (o.lace !== 0) for (let i = 0; i < 4; i++) k.add('ft' + sd, slab(0.052 * w, 0.006, 0.008), 'dark', 0, 0.05 - i * 0.017, -0.026 - i * 0.017, 0.7, 0, 0);
}
function hand(k, sd, s, slot = 'glove', o = {}) {
  k.add('ha' + sd, body([[0.012, 0.03, 0.026], [-0.01, 0.034, 0.024, 0, 0, 2.6], [-0.05, 0.04, 0.02, 0, 0.001, 3], [-0.085, 0.04, 0.017, 0, 0, 3], [-0.098, 0.034, 0.012]], 10), slot);
  for (let i = 0; i < 4; i++) { const x = (-0.029 + i * 0.0195) * s, l = [0.94, 1, 0.97, 0.84][i]; k.add('ha' + sd, tube([[x, -0.086, 0.002], [x, -0.112 * l - 0.002, -0.012], [x, -0.126 * l, -0.036], [x, -0.112 * l, -0.06], [x, -0.094 * l, -0.066]], [0.0102, 0.0104, 0.0098, 0.0092, 0.0078], 6), slot); if (o.knuckle) k.add('ha' + sd, box(0.017, 0.02, 0.012, 0.004), o.knuckle, x, -0.092, 0.014, -0.35, 0, 0); if (o.claw) k.add('ha' + sd, tube([[x, -0.1 * l, -0.064], [x, -0.088 * l, -0.082], [x, -0.07 * l, -0.09]], [0.007, 0.004, 0.0008], 5), o.claw); }
  k.add('ha' + sd, tube([[0.03 * s, -0.03, -0.004], [0.05 * s, -0.056, -0.02], [0.05 * s, -0.08, -0.04], [0.04 * s, -0.093, -0.052]], [0.013, 0.012, 0.0105, 0.0085], 6), slot);
  if (o.back) k.add('ha' + sd, box(0.06, 0.052, 0.01, 0.004, 0.85), o.back, 0, -0.045, 0.021);
}
// 緊身衣。o 可以指定每個部位用哪個色票（不給 = 同名的那個），false = 這個部位不要
function suit(k, o = {}) {
  const S = (n, d = n) => (o[n] === undefined ? d : o[n]);
  if (S('pelvis', 'leg')) k.add('pelvis', body(PELVIS, 16), S('pelvis', 'leg'));
  if (S('waist', 'torso')) k.add('spine', body(WAIST, 16), S('waist', 'torso'));
  k.add('torso', body(TORSO, 18), S('torso'));
  k.both((sd, s) => {
    if (S('uarm', 'arm')) k.add('ua' + sd, body(ARM_U, 12), S('uarm', 'arm')); if (S('farm', 'arm')) k.add('fa' + sd, body(ARM_F, 12), S('farm', 'arm'));
    if (S('thigh', 'leg')) k.add('th' + sd, body(THIGH, 14), S('thigh', 'leg'), 0, 0, 0, 0, 0, 0, s, 1, 1); if (S('shin', 'leg')) k.add('sh' + sd, body(SHIN, 12), S('shin', 'leg'));
    if (S('hands', true)) hand(k, sd, s, S('glove'), o.hand || {}); if (S('boots', true)) boot(k, sd, s, o.bt || {});
  });
  if (S('face')) k.add('head', body(HEAD, 14), S('face'));
}
const waistY = 0.075;
// ═════════ 共用的裝甲 ═════════
// 胸甲：領口挖低、中間一道稜線；w 寬度倍率、keel 稜線多高、bot 下緣
function breast(k, slot, { w = 1, d = 1, keel = 0.012, top = 0.215, bot = -0.03, a = 1.28, neck = 0.055, th = 0.012, pec = 0.008, z = 0, nu = 16, nv = 8 } = {}) {
  k.add('torso', plate((u, v) => { const t = -a + 2 * a * u, y = top + (bot - top) * v - neck * Math.exp(-((t / 0.42) ** 2)) * (1 - v) ** 2 + 0.02 * Math.exp(-((t / 0.4) ** 2)) * -v * v, q = Math.sin(Math.min(1, v * 1.25 + 0.18) * PI * 0.55), rx = (0.15 + 0.047 * q) * w, rz = (0.105 + 0.038 * q) * d, b = pec * Math.exp(-(((Math.abs(t) - 0.55) / 0.3) ** 2)) * Math.exp(-(((v - 0.42) / 0.3) ** 2)); return [rx * Math.sin(t), y, -(rz + b + keel * Math.exp(-((t / 0.14) ** 2)) * (0.4 + 0.6 * v)) * Math.cos(t) - z]; }, nu, nv, th), slot);
}
function backplate(k, slot, { w = 1, d = 1, top = 0.225, bot = -0.03, a = 1.3, th = 0.012 } = {}) {
  k.add('torso', plate((u, v) => { const t = PI - a + 2 * a * u, q = Math.sin(Math.min(1, v * 1.2 + 0.2) * PI * 0.55); return [(0.15 + 0.047 * q) * w * Math.sin(t), top + (bot - top) * v, -(0.105 + 0.03 * q) * d * Math.cos(t)]; }, 14, 5, th), slot);
}
// 腹甲：幾片疊下來的橫條
function lames(k, bone, slot, n, { x = 0.148, z = 0.112, y = 0.17, h = 0.06, step = 0.045, a = 1.35, th = 0.008, taper = 0, tilt = 0.012, trim = null } = {}) {
  for (let i = 0; i < n; i++) { const r = 1 - taper * i; k.add(bone, wrapP(x * r, z * r, x * r + tilt, z * r + tilt, h, -a, a, th, 12, 2), slot, 0, y - i * step, 0); if (trim) k.add(bone, wrapP(x * r + tilt + 0.003, z * r + tilt + 0.003, x * r + tilt + 0.003, z * r + tilt + 0.003, 0.007, -a, a, 0.005, 12, 1), trim, 0, y - i * step - h + 0.006, 0); }
}
// 肩甲（掛在 sp 骨頭）：圓頂 + 往下幾片
function pauldron(k, sd, s, slot, { r = 0.092, n = 2, trim = null, tilt = 0.42, up = 0.012, out = 0.016, spike = 0, flare = 0.012 } = {}) {
  k.add('sp' + sd, plate((u, v) => { const a = u * 2 * PI, f = v * PI * 0.5; return [r * Math.sin(a) * Math.sin(f) * 1.02, r * 0.92 * Math.cos(f), -r * 1.08 * Math.cos(a) * Math.sin(f)]; }, 16, 6, 0.009, { wrap: true, ref: [0, -0.05, 0] }), slot, s * out, up, 0, 0, 0, -s * tilt);
  if (trim) k.add('sp' + sd, band(r * 1.04, r * 1.1, 0.012, 0.007, 16), trim, s * out, up, 0, 0, 0, -s * tilt);
  for (let i = 0; i < n; i++) { const q = r * (0.98 - i * 0.06); k.add('ua' + sd, wrapP(q, q * 1.02, q * 0.9 + flare, q * 0.94 + flare, 0.052, s * HP - 1.45, s * HP + 1.45, 0.008, 10, 2), slot, s * 0.004, -0.028 - i * 0.038, 0); if (trim) k.add('ua' + sd, wrapP(q * 0.9 + flare + 0.004, q * 0.94 + flare + 0.004, q * 0.9 + flare + 0.004, q * 0.94 + flare + 0.004, 0.007, s * HP - 1.45, s * HP + 1.45, 0.005, 10, 1), trim, s * 0.004, -0.075 - i * 0.038, 0); }
  if (spike) for (let i = 0; i < spike; i++) k.add('sp' + sd, tube(curve([[0, 0, 0], [0.015 * s, 0.045, 0.004], [0.05 * s, 0.09, 0.012]], 5), [0.019, 0.015, 0.011, 0.006, 0.001], 7), 'spike', s * (0.02 + i * 0.034), up + r * (0.8 - i * 0.18), 0.0, 0, 0, -s * (0.05 + i * 0.35));
}
// 前臂甲、護膝、脛甲、大腿甲
function vambrace(k, sd, s, slot, { trim = null, r = 1, h = 0.185, open = 0.55, ridge = 0.006 } = {}) {
  k.add('fa' + sd, wrapP(0.056 * r, 0.058 * r, 0.042 * r, 0.044 * r, h, PI - (PI - open), PI + (PI - open), 0.007, 14, 4, (p, u) => { const e = ridge * Math.exp(-(((u - 0.5) / 0.07) ** 2)); return [p[0], p[1], p[2] + e]; }), slot, 0, -0.03, 0);
  if (trim) { k.add('fa' + sd, band(0.058 * r, 0.06 * r, 0.011, 0.006), trim, 0, -0.035, 0); k.add('fa' + sd, band(0.046 * r, 0.048 * r, 0.011, 0.006), trim, 0, -0.03 - h + 0.006, 0); }
}
// 護膝：上寬下尖的盾形，中間一道稜，兩側有翼片
function knee(k, sd, slot, { r = 1, trim = null } = {}) {
  k.add('sh' + sd, plate((u, v) => { const t = -1 + 2 * u, w = (0.05 + 0.012 * Math.sin(Math.min(1, v * 1.7) * PI) - 0.03 * Math.max(0, v - 0.45)) * r, a = t * 1.25; return [w * Math.sin(a) * 1.06, (0.068 - 0.138 * v + 0.012 * (1 - Math.abs(t)) * (v > 0.5 ? -1 : 1)) * r, -(0.058 * Math.cos(a) + 0.014 * Math.exp(-((t / 0.16) ** 2)) + 0.012 * Math.sin(v * PI)) * r - 0.006]; }, 10, 6, 0.009, { ref: [0, 0, 0.06] }), slot, 0, 0.004, -0.008);
  for (const s of [-1, 1]) k.add('sh' + sd, plate((u, v) => [s * (0.056 + 0.006 * Math.sin(u * PI)) * r, 0.03 - 0.056 * v - 0.012 * u, -0.026 + 0.05 * u], 2, 2, 0.007, { ref: [0, 0, 0] }), slot, 0, 0.002, 0);
  if (trim) k.add('sh' + sd, band(0.063, 0.063, 0.012, 0.005, 12), trim, 0, -0.06, 0.004);
}
function greave(k, sd, slot, { trim = null, h = 0.24, r = 1, a = 1.75, keel = 0.01 } = {}) { k.add('sh' + sd, wrapP(0.066 * r, 0.068 * r, 0.05 * r, 0.054 * r, h, -a, a, 0.008, 12, 5, (p, u, v) => [p[0], p[1] + 0.02 * Math.exp(-(((u - 0.5) / 0.12) ** 2)) * (1 - v), p[2] - keel * Math.exp(-(((u - 0.5) / 0.06) ** 2))]), slot, 0, -0.07, 0.004); if (trim) k.add('sh' + sd, wrapP(0.069 * r, 0.071 * r, 0.069 * r, 0.071 * r, 0.01, -a, a, 0.006, 12, 1), trim, 0, -0.072, 0.003); }
function cuisse(k, sd, s, slot, { trim = null, h = 0.22, a = 1.25, c = 0.75, r = 1 } = {}) { k.add('th' + sd, wrapP(0.099 * r, 0.106 * r, 0.081 * r, 0.088 * r, h, s * c - a, s * c + a, 0.008, 12, 4), slot, 0, -0.06, 0); if (trim) k.add('th' + sd, wrapP(0.084 * r, 0.091 * r, 0.084 * r, 0.091 * r, 0.009, s * c - a, s * c + a, 0.005, 12, 1), trim, 0, -0.06 - h + 0.008, 0); }
function belt(k, slot = 'belt', buckle = 'metal', h = 0.045) { k.add('pelvis', band(0.158, 0.122, h, 0.008, 18, 0.16, 0.124), slot, 0, waistY, 0.003); if (buckle) k.add('pelvis', box(0.056, h + 0.012, 0.014, 0.005), buckle, 0, waistY, -0.13); }
function pouch(k, bone, slot, w, h, d, x, y, z, ry = 0) { k.add(bone, box(w, h, d, 0.008), slot, x, y, z, 0, ry, 0); k.add(bone, box(w * 1.06, h * 0.36, d * 1.1, 0.006), slot, x, y + h * 0.36, z, 0, ry, 0); k.add(bone, slab(w * 0.24, h * 0.16, d * 1.2), 'dark', x, y + h * 0.17, z, 0, ry, 0); }
// 戰術背心：前後插板、肩帶、側片、彈匣袋
function carrier(k, slot = 'vest', pc = 'pouch', { mags = 3, radio = true, plateSlot = null } = {}) {
  k.add('torso', plate((u, v) => { const x = -0.132 + 0.264 * u, c = Math.max(0, Math.abs(u - 0.5) * 2 - 0.55) / 0.45, y = 0.225 - 0.075 * c * (1 - v) - 0.255 * v; return [x * (0.9 + 0.1 * v), y, -0.134 + 0.034 * (Math.abs(u - 0.5) * 2) ** 2 - 0.012 * Math.sin(v * PI)]; }, 10, 6, 0.024, { ref: [0, 0.1, 0] }), slot);
  k.add('torso', plate((u, v) => { const x = -0.138 + 0.276 * u, c = Math.max(0, Math.abs(u - 0.5) * 2 - 0.55) / 0.45, y = 0.232 - 0.07 * c * (1 - v) - 0.265 * v; return [x * (0.9 + 0.1 * v), y, 0.132 - 0.03 * (Math.abs(u - 0.5) * 2) ** 2 + 0.01 * Math.sin(v * PI)]; }, 10, 6, 0.024, { ref: [0, 0.1, 0] }), slot);
  if (plateSlot) { k.add('torso', plate((u, v) => { const x = -0.1 + 0.2 * u, c = Math.max(0, Math.abs(u - 0.5) * 2 - 0.5) / 0.5; return [x, 0.205 - 0.05 * c * (1 - v) - 0.105 * v, -0.155 + 0.03 * (Math.abs(u - 0.5) * 2) ** 2]; }, 8, 4, 0.014, { ref: [0, 0.1, 0] }), plateSlot); k.add('torso', plate((u, v) => { const x = -0.105 + 0.21 * u, c = Math.max(0, Math.abs(u - 0.5) * 2 - 0.5) / 0.5; return [x, 0.21 - 0.05 * c * (1 - v) - 0.18 * v, 0.151 - 0.026 * (Math.abs(u - 0.5) * 2) ** 2]; }, 8, 4, 0.014, { ref: [0, 0.1, 0] }), plateSlot); }
  k.both((sd, s) => {
    k.add('torso', plate((u, v) => [s * (0.075 + 0.046 * u), 0.235 + 0.056 * Math.sin((0.12 + 0.76 * v) * PI), -0.115 + 0.235 * v], 3, 8, 0.014, { ref: [s * 0.1, 0.12, 0] }), slot);
    k.add('torso', wrapP(0.19, 0.128, 0.176, 0.12, 0.125, s * HP - 0.62, s * HP + 0.62, 0.014, 6, 2), slot, 0, 0.09, 0);
    for (const y of [0.062, 0.015]) k.add('torso', wrapP(0.194, 0.132, 0.19, 0.129, 0.018, s * HP - 0.66, s * HP + 0.66, 0.006, 6, 1), 'dark', 0, y, 0);
  });
  for (let r = 0; r < 2; r++) for (let i = -2; i <= 2; i++) k.add('torso', slab(0.03, 0.007, 0.005), 'dark', i * 0.042, 0.05 - r * 0.03, 0.157);
  for (let i = 0; i < mags; i++) { const x = (i - (mags - 1) / 2) * 0.07; k.add('torso', box(0.06, 0.115, 0.034, 0.007, 1, 0.9), pc, x, 0.025, -0.172); k.add('torso', box(0.05, 0.045, 0.026, 0.005), 'dark', x, 0.085, -0.17); k.add('torso', slab(0.014, 0.06, 0.004), 'dark', x, 0.056, -0.191); }
  if (radio) { k.add('torso', box(0.05, 0.1, 0.03, 0.006), 'dark', 0.1, 0.16, 0.176); k.add('torso', tube(curve([[0.112, 0.2, 0.176], [0.116, 0.3, 0.18], [0.13, 0.39, 0.19]], 6), [0.0055, 0.005, 0.0045, 0.004, 0.003, 0.0025], 6), 'dark'); k.add('torso', tube(curve([[0.09, 0.2, 0.17], [0.05, 0.3, 0.13], [0.07, 0.26, -0.06], [0.05, 0.16, -0.16]], 12), 0.0045, 5), 'dark'); }
}
// 護目鏡：鏡片 + 上下框 + 綁帶
function goggles(k, y = 0.142, { a = 0.98, h = 0.05, r = 1, lens = 'visor', frame = 'dark', strap = true } = {}) {
  k.add('head', wrapP(0.088 * r, 0.114 * r, 0.086 * r, 0.114 * r, h, -a, a, 0.006, 12, 3, (p, u, v) => [p[0], p[1] + 0.012 * Math.exp(-(((u - 0.5) / 0.09) ** 2)) * v * v, p[2]]), lens, 0, y + h / 2, 0);
  k.add('head', wrapP(0.09 * r, 0.117 * r, 0.092 * r, 0.12 * r, 0.012, -a - 0.06, a + 0.06, 0.016, 12, 1), frame, 0, y + h / 2 + 0.01, 0); k.add('head', wrapP(0.092 * r, 0.12 * r, 0.088 * r, 0.115 * r, 0.012, -a - 0.06, a + 0.06, 0.016, 12, 1, (p, u) => [p[0], p[1] + 0.012 * Math.exp(-(((u - 0.5) / 0.09) ** 2)), p[2]]), frame, 0, y - h / 2 + 0.002, 0);
  k.both((sd, s) => k.add('head', box(0.012, h + 0.012, 0.026, 0.004), frame, s * 0.081 * r, y, -0.052 * r, 0, s * 0.5, 0));
  if (strap) k.add('head', wrapP(0.084 * r, 0.107 * r, 0.084 * r, 0.107 * r, 0.026, a, 2 * PI - a, 0.005, 14, 1), frame, 0, y + 0.013, 0.004);
}
// 半罩面具（防彈下巴）
function jaw(k, slot, vents = 'dark') { k.add('head', plate((u, v) => { const t = -1.25 + 2.5 * u, y = 0.108 - 0.098 * v - 0.016 * Math.exp(-((t / 0.45) ** 2)) * v, r = 1 - 0.2 * v * v; return [0.085 * r * Math.sin(t), y, -(0.108 + 0.016 * Math.exp(-((t / 0.3) ** 2)) * (1 - Math.abs(v - 0.45) * 1.4)) * r * Math.cos(t)]; }, 14, 6, 0.008, { ref: [0, 0.06, 0] }), slot); if (vents) k.both((sd, s) => { for (let i = 0; i < 3; i++) k.add('head', slab(0.022, 0.005, 0.008), vents, s * 0.043, 0.07 - i * 0.013, -0.104 + i * 0.004, 0, -s * 0.52, s * 0.2); }); }
// 作戰頭盔：耳朵上方切高，後面低
function tacHelm(k, slot, { mount = true, headset = true, rail = 'dark' } = {}) {
  const f = (g) => (u, v) => { const a = u * 2 * PI, b = v * PI * 0.56, cut = 0.036 * Math.exp(-(((Math.abs(Math.sin(a)) - 1) / 0.35) ** 2)) * v ** 3 * (Math.cos(a) > -0.75 ? 1 : 0), low = 0.02 * Math.max(0, -Math.cos(a)) * v * v; return [(0.107 + g) * Math.sin(a) * Math.sin(b), (0.122 + g) * Math.cos(b) + cut - low, -(0.127 + g) * Math.cos(a) * Math.sin(b)]; };
  k.add('head', plate(f(0), 24, 9, 0.011, { wrap: true, ref: [0, 0, 0] }), slot, 0, 0.168, 0.006, 0.05, 0, 0);
  if (mount) { k.add('head', box(0.046, 0.05, 0.012, 0.005, 0.8), 'dark', 0, 0.218, -0.118, 0.5, 0, 0); k.add('head', box(0.026, 0.026, 0.024, 0.005), 'metal', 0, 0.222, -0.133, 0.5, 0, 0); }
  k.both((sd, s) => { k.add('head', box(0.01, 0.022, 0.12, 0.004), rail, s * 0.109, 0.194, 0.008, 0.12, 0, 0); k.add('head', box(0.007, 0.012, 0.03, 0.002), 'metal', s * 0.116, 0.194, -0.02, 0.12, 0, 0); k.add('head', slab(0.006, 0.1, 0.014), 'dark', s * 0.08, 0.075, -0.012, -0.35, 0, s * 0.14); });
  k.add('head', box(0.082, 0.052, 0.028, 0.008), 'dark', 0, 0.15, 0.134, -0.25, 0, 0);
  if (headset) k.both((sd, s) => { k.add('head', body([[-0.02, 0.026, 0.034, 0, 0, 2.6], [0.004, 0.034, 0.042, 0, 0, 2.6], [0.018, 0.03, 0.038, 0, 0, 2.6]], 12), 'dark', s * 0.082, 0.118, 0.012, 0, 0, -s * HP); k.add('head', stud(0.018), 'metal', s * 0.1, 0.118, 0.012, 0, 0, -s * HP); });
  if (headset) k.add('head', tube(curve([[-0.092, 0.1, 0], [-0.096, 0.07, -0.05], [-0.06, 0.052, -0.1], [-0.03, 0.05, -0.114]], 8), 0.0042, 5), 'dark');
}
function cloakClasp(k, slot, x = 0.115, y = 0.235) { k.both((sd, s) => { k.add('torso', ball(0.022, 0.022, 0.012, 10, 6), slot, s * x, y, -0.085); }); k.add('torso', tube(curve([[-x, y, -0.09], [0, y - 0.045, -0.142], [x, y, -0.09]], 9), 0.005, 6), slot); }
const capeAt = (w = 0.3, y = 0.262, z = 0.118) => (u) => [(u - 0.5) * w, y - 0.03 * (Math.abs(u - 0.5) * 2) ** 2, z - 0.03 * (Math.abs(u - 0.5) * 2) ** 2];
const collar = (k, slot, o = {}) => k.add('torso', wrapP(o.x0 || 0.1, o.z0 || 0.1, 0.082, 0.082, o.h || 0.07, o.a0 ?? 0.7, o.a1 ?? 2 * PI - 0.7, 0.009, 16, 3), slot, 0, (o.y || 0.27) + (o.h || 0.07) / 2, 0.004);
function sheath(k, bone, x, y, z, rx, ry, rz, L, c, hilt, guard) { const m = [[0, 0, 0], [0, -L * 0.35, 0.012], [0, -L * 0.7, 0.036], [0, -L, 0.075]]; k.add(bone, tube(curve(m, 8), [0.021, 0.021, 0.02, 0.02, 0.019, 0.018, 0.017, 0.014], 8, 0.55), c, x, y, z, rx, ry, rz); k.add(bone, band(0.024, 0.016, 0.03, 0.005, 10), guard, x, y, z, rx, ry, rz); k.xf = null; const g = tube([[0, 0.02, 0], [0, 0.1, -0.004], [0, 0.22, -0.014]], [0.0135, 0.013, 0.014], 8, 0.7); k.add(bone, g, hilt, x, y, z, rx, ry, rz); k.add(bone, body([[0.012, 0.034, 0.03, 0, 0, 2.4], [0.02, 0.034, 0.03, 0, 0, 2.4]], 12), guard, x, y, z, rx, ry, rz); }
// 裙甲：四個方向各幾片疊下來
function skirt(k, slot, n, { w = 0.17, h = 0.075, step = 0.055, lace = null, trim = null, sides = true, flare = 0.012, z = 0 } = {}) {
  for (const [b, ww, ry] of [['kF', w, 0], ['kB', w * 1.1, PI], ...(sides ? [['kR', w * 0.92, -HP], ['kL', w * 0.92, HP]] : [])]) for (let i = 0; i < n; i++) {
    const W = ww * (1 + i * 0.05); k.add(b, plate((u, v) => [(u - 0.5) * W, -h * v, -0.012 - z - flare * i - 0.012 * v + 0.03 * (Math.abs(u - 0.5) * 2) ** 2], 6, 2, 0.007, { ref: [0, -h / 2, 0.2] }), slot, 0, -0.01 - i * step, 0, 0, ry, 0);
    if (trim) k.add(b, plate((u, v) => [(u - 0.5) * W * 1.01, -h + 0.012 - 0.011 * v, -0.0275 - z - flare * i + 0.03 * (Math.abs(u - 0.5) * 2) ** 2], 6, 1, 0.009, { ref: [0, -h, 0.2] }), trim, 0, -0.01 - i * step, 0, 0, ry, 0);
    if (lace) for (let j = 0; j < 5; j++) { const x = (j / 4 - 0.5) * W * 0.8, q = -0.02 - z - flare * i + 0.03 * ((j / 4 - 0.5) * 1.6) ** 2; k.add(b, slab(0.008, h * 0.72, 0.005), lace, x * Math.cos(ry) + q * Math.sin(ry), -0.012 - i * step - h * 0.42, -x * Math.sin(ry) + q * Math.cos(ry), 0, ry, 0); }
  }
}
// 兜帽：從額頭罩到後腦、兩側垂到脖子，前緣往前伸。front 開口多前面、beak 帽尖、w/top 尺寸、sag 垂墜
function hood(k, slot, { front = -0.125, back = 0.165, beak = 0.03, w = 1, top = 0, low = -0.045, wob = 0, th = 0.012, pull = 0.055 } = {}) {
  const S = [[0, 0.284 + top], [0.045, 0.276 + top], [0.088, 0.238 + top * 0.8], [0.111, 0.175], [0.114, 0.11], [0.102, 0.04], [0.082, low]], at = (q) => { const f = Math.min(5.999, q * 6), i = Math.floor(f), t = f - i, c = (a, b, p, n) => 0.5 * (2 * b + (p - a) * t + (2 * a - 5 * b + 4 * p - n) * t * t + (3 * b - a - 3 * p + n) * t * t * t), g = (j) => (j < 0 ? [-S[1][0], S[1][1]] : S[Math.min(6, j)]); return [0, 1].map((x) => c(g(i - 1)[x], g(i)[x], g(i + 1)[x], g(i + 2)[x])); };
  k.add('head', plate((u, v) => { const t = -1 + 2 * u, q = Math.abs(t), [x, y] = at(q), b = Math.max(0, (v - 0.5) / 0.5), sh = Math.sqrt(Math.max(0.0004, 1 - b * b)), bulge = 1 + 0.07 * Math.sin(v * PI); return [Math.sign(t) * x * w * bulge * (0.02 + 0.98 * sh), y - 0.075 * b * b * (1 - q) + (wob ? wob * Math.sin(t * 9 + v * 4) : 0), front - beak * Math.exp(-((t / 0.26) ** 2)) + pull * q ** 2.2 * (1 - v) + (back - front) * v * (1 - 0.18 * q * v)]; }, 22, 11, th, { ref: [0, 0.12, 0.03] }), slot);
}
const horn = (P, r0, n = 9, seg = 9, fl = 1) => { const c = curve(P, n); return tube(c, c.map((_, i) => Math.max(0.0008, r0 * (1 - i / (n - 1)) ** 0.8)), seg, fl); };
const spikeG = (h, r, seg = 5) => body([[0, r], [h * 0.35, r * 0.82], [h, 0.0008]], seg);

// ═════════ 十八套造型 ═════════
export const OUTFITS = {
  // 新兵：隊伍色的作戰服、頭盔、肩甲，深色背心
  recruit: {
    wear: 0.75, back: 0.19,
    pal: { ...BASE, arm: cl(TEAM), torso: cl(0x474d57), leg: cl(0x4d535e), glove: le(0x34373d), boot: le(0x3d3833), vest: cl(0x3c424c, 0.8), pouch: cl(0x4a505b), helm: pa(TEAM, 0.15, 0.42), arm2: pa(TEAM, 0.2, 0.38), gun: pa(0x2c3037, 0.4, 0.42), belt: le(0x26272b), visor: vi(0xffe2ae, 0.55), white: pa(0xe9e6de, 0.1, 0.45) },
    make(k) {
      suit(k, { hand: { back: 'gun', knuckle: 'gun' } }); carrier(k, 'vest', 'pouch', { plateSlot: 'gun' }); belt(k); tacHelm(k, 'helm'); goggles(k, 0.146); jaw(k, 'gun');
      k.add('head', plate((u, v) => { const b = (0.06 + 0.4 * v) * PI, x = (u - 0.5) * 0.034; return [x, 0.126 * Math.cos(b), -0.131 * Math.sin(b)]; }, 2, 8, 0.004), 'white', 0, 0.168, 0.006, 0.05, PI, 0);
      k.both((sd, s) => {
        pauldron(k, sd, s, 'arm2', { r: 0.084, n: 1, tilt: 0.5 }); vambrace(k, sd, s, 'gun', { h: 0.15 }); knee(k, sd, 'gun'); greave(k, sd, 'gun', { h: 0.17, keel: 0.005 }); cuisse(k, sd, s, 'gun', { h: 0.13, a: 0.8, c: 1.1 });
        k.add('sp' + sd, slab(0.034, 0.003, 0.05), 'white', s * 0.055, 0.083, 0, 0, 0, -s * 0.5); for (const y of [-0.15, -0.26]) k.add('th' + sd, band(0.087 + (y + 0.15) * 0.12, 0.094 + (y + 0.15) * 0.12, 0.018, 0.005), 'dark', 0, y, 0);
      });
      pouch(k, 'pelvis', 'pouch', 0.06, 0.085, 0.045, -0.168, 0.03, 0.01, HP); pouch(k, 'pelvis', 'pouch', 0.06, 0.075, 0.04, 0.1, 0.03, 0.125); pouch(k, 'pelvis', 'pouch', 0.06, 0.075, 0.04, -0.06, 0.03, 0.135);
      k.add('thR', box(0.032, 0.15, 0.08, 0.008), 'dark', 0.103, -0.19, 0); k.add('thR', box(0.026, 0.06, 0.036, 0.006), 'metal', 0.106, -0.1, 0.02, 0.3, 0, 0);
    },
  },
  // 暗影：尖帽兜、紅眼、交叉皮帶、短披肩
  shadow: {
    wear: 0.8, back: 0.17, cape: { slot: 'cloak', c: 5, r: 7, w0: 0.32, w1: 0.44, len: 0.5, tat: 0.3, trim: 0xb01c24, line: 0x7a1218, seed: 4, at: capeAt(0.32, 0.25, 0.118) },
    pal: { ...BASE, arm: cl(0x3b3f4a), torso: le(0x32343c), leg: cl(0x343842), glove: le(0x2a2220), boot: le(0x2b2523), cloak: cl(0x3a3540, 0.9), hood: cl(0x453e4b, 0.9), lining: cl(0x8a1720), leather: le(0x4a2a22), red: cl(0xa81c22, 0.8), plate: pa(0x4a4d57, 0.6, 0.4), mask: pa(0x25262c, 0.5, 0.34), eye: gl(0xff2618, 0.85), belt: le(0x3a221c), face: cl(0x17181c) },
    make(k) {
      suit(k, { hand: { back: 'plate' } }); breast(k, 'leather', { keel: 0.008, neck: 0.08, bot: 0.02, th: 0.01 }); lames(k, 'spine', 'leather', 3, { y: 0.19, h: 0.06, step: 0.045 });
      for (const s of [-1, 1]) { k.add('torso', tube(curve([[s * 0.14, 0.25, -0.04], [s * 0.07, 0.15, -0.155], [-s * 0.08, 0.02, -0.158], [-s * 0.155, -0.04, -0.08]], 12), 0.012, 6, 0.45), 'dark'); } for (let i = 0; i < 4; i++) k.add('torso', prism([[-0.007, 0.03], [0.007, 0.03], [0.007, -0.01], [0, -0.034], [-0.007, -0.01]], 0.006, 0.002), 'metal', 0.075 - i * 0.042, 0.15 - i * 0.036, -0.168 + Math.abs(i - 1.5) * 0.002, 0, 0, 0.75);
      k.add('torso', stud(0.022), 'metal', 0, 0.09, -0.164, -HP, 0, 0);
      belt(k, 'belt'); k.add('pelvis', band(0.166, 0.13, 0.07, 0.01, 18, 0.158, 0.124), 'red', 0, 0.12, 0.002); k.add('kF', plate((u, v) => [(u - 0.5) * (0.11 - 0.03 * v), -0.34 * v, -0.012 + 0.01 * Math.sin(u * PI)], 3, 5, 0.006, { ref: [0, -0.1, 0.2] }), 'red', -0.05, 0.03, 0);
      hood(k, 'hood', { beak: 0.05, front: -0.128 });
      k.add('torso', plate((u, v) => { const a = u * 2 * PI, r = 0.085 + 0.12 * v ** 0.8; return [r * 1.1 * Math.sin(a), 0.325 - 0.105 * v - 0.03 * v * Math.max(0, Math.cos(a)), -r * 0.86 * Math.cos(a) + 0.005]; }, 20, 5, 0.01, { wrap: true, ref: [0, 0.2, 0] }), 'hood');
      k.add('head', plate((u, v) => { const t = -1.15 + 2.3 * u, y = 0.185 - 0.165 * v; return [0.082 * (1 - 0.35 * v * v) * Math.sin(t), y, -(0.108 + 0.028 * Math.exp(-((t / 0.22) ** 2)) * Math.sin(v * PI * 0.9 + 0.2)) * (1 - 0.14 * v * v) * Math.cos(t)]; }, 14, 8, 0.008, { ref: [0, 0.1, 0] }), 'mask');
      k.both((sd, s) => {
        k.add('head', prism([[0, 0], [0.042, 0.014], [0.046, 0.008], [0.012, -0.012]], 0.008, 0.001), 'eye', s * 0.014, 0.136, -0.115, 0, -s * 0.42, 0, s, 1, 1);
        pauldron(k, sd, s, 'plate', { r: s > 0 ? 0.094 : 0.08, n: s > 0 ? 3 : 1, trim: s > 0 ? 'metal' : null }); vambrace(k, sd, s, 'leather', { trim: 'metal' }); for (const y of [-0.08, -0.13]) k.add('fa' + sd, prism([[0, 0.014], [0.034, -0.008], [0, -0.014]], 0.006, 0.002), 'metal', 0, y, 0.05, 0, -HP, 0);
        knee(k, sd, 'plate'); greave(k, sd, 'leather', { keel: 0.004, trim: 'metal' }); for (const y of [-0.13, -0.17, -0.21]) k.add('th' + sd, band(0.09 + (y + 0.13) * 0.14, 0.098 + (y + 0.13) * 0.14, 0.014, 0.005), 'leather', 0, y, 0);
      });
      pouch(k, 'pelvis', 'leather', 0.055, 0.07, 0.04, 0.165, 0.03, 0, -HP); pouch(k, 'pelvis', 'leather', 0.055, 0.07, 0.04, -0.165, 0.03, 0.02, HP);
    },
  },
  // 沙漠遊騎兵：纏頭巾、風鏡、大背包與睡墊
  desert: {
    wear: 1, back: 0.34, cape: { slot: 'wrap', c: 3, r: 7, w0: 0.1, w1: 0.15, len: 0.42, strips: 1, tat: 0.25, seed: 9, light: 0.35, line: 0x9a7a4a, at: (u) => [-0.12 + (u - 0.5) * 0.07, 0.27, 0.1], free: true },
    pal: { ...BASE, arm: cl(0xc2a574), torso: cl(0xa88a5c), leg: cl(0x8a744e), glove: le(0x5a4028), boot: le(0x74573a), vest: cl(0x7d6844), pouch: cl(0x9a8154), wrap: cl(0xd8c094, 0.95), wrap2: cl(0xb39055, 0.95), leather: le(0x5e3d22), brass: me(0xb58a45, 0.34), plate: pa(0xb09468, 0.2, 0.5), belt: le(0x4e341e), visor: vi(0xffa638, 0.5), roll: cl(0x6d6a4c), pack: cl(0x8f7a50), face: cl(0xb39055) },
    make(k) {
      suit(k); carrier(k, 'vest', 'pouch', { mags: 3, radio: false }); belt(k, 'belt', 'brass');
      // 頭巾：一圈一圈斜著纏，臉也包住
      const wr = (y, rx, rz, t, tz, h, s) => k.add('head', tube(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * 2 * PI; return [rx * Math.sin(a), Math.sin(a) * tz + Math.cos(a) * t, -rz * Math.cos(a)]; }), h, 8, 1.5), s, 0, y, 0.004);
      k.add('head', body([[0.13, 0.092, 0.115, 0, 0.006], [0.19, 0.096, 0.12, 0, 0.008], [0.235, 0.076, 0.098, 0, 0.01], [0.272, 0.034, 0.045, 0, 0.01]], 16), 'wrap2');
      [0.17, 0.184, 0.199, 0.213, 0.227, 0.241, 0.253, 0.263].forEach((y, i) => { const q = Math.sqrt(Math.max(0.05, 1 - ((y - 0.165) / 0.118) ** 2)); wr(y, 0.094 * q, 0.118 * q, (i % 2 ? 0.009 : -0.007) * q, (i % 3 - 1) * 0.007, 0.0165, i % 3 === 1 ? 'wrap2' : 'wrap'); });
      k.add('head', plate((u, v) => { const t = -1.9 + 3.8 * u, y = 0.118 - 0.13 * v; return [(0.086 + 0.012 * Math.sin(v * 9)) * Math.sin(t), y, -(0.112 + 0.006 * Math.sin(v * 11 + u * 5)) * (1 - 0.1 * v) * Math.cos(t)]; }, 16, 8, 0.01, { ref: [0, 0.05, 0] }), 'wrap');
      for (let i = 0; i < 4; i++) k.add('torso', tube(Array.from({ length: 17 }, (_, j) => { const a = (j / 16) * 2 * PI, r = 0.088 + i * 0.012; return [r * 1.12 * Math.sin(a), Math.cos(a) * (0.012 + i * 0.012) * -1 + 0.006 * Math.sin(a * 3 + i), -r * Math.cos(a)]; }), 0.021, 8, 1.2), i % 2 ? 'wrap2' : 'wrap', 0, 0.315 - i * 0.022, 0.0);
      k.add('torso', prism([[-0.085, 0], [0.085, 0], [0.03, -0.1], [0, -0.15], [-0.03, -0.1]], 0.012, 0.004), 'wrap', 0, 0.245, -0.15, 0.12, 0, 0);
      // 雙筒風鏡
      k.both((sd, s) => { k.add('head', body([[0, 0.036, 0.031], [0.02, 0.034, 0.029], [0.026, 0.03, 0.025]], 14), 'brass', s * 0.04, 0.148, -0.095, -HP, 0, s * 0.18); k.add('head', ball(0.029, 0.01, 0.024, 14, 4, 0, 0.5), 'visor', s * 0.0405, 0.148, -0.1205, -HP, 0, s * 0.18); });
      k.add('head', box(0.022, 0.012, 0.014, 0.003), 'leather', 0, 0.152, -0.11); k.add('head', wrapP(0.1, 0.124, 0.1, 0.124, 0.026, 0.8, 2 * PI - 0.8, 0.005, 16, 1), 'leather', 0, 0.162, 0.006);
      // 背包、睡墊、水壺、繩圈
      k.add('torso', box(0.27, 0.33, 0.14, 0.03, 0.92, 0.9), 'pack', 0, 0.08, 0.228); k.add('torso', box(0.285, 0.075, 0.165, 0.022, 0.9, 0.9), 'leather', 0, 0.262, 0.226); k.add('torso', box(0.18, 0.13, 0.05, 0.016), 'pouch', 0, 0.02, 0.312); k.add('torso', body([[-0.17, 0.02], [-0.165, 0.05], [0.165, 0.05], [0.17, 0.02]], 14), 'roll', 0, 0.345, 0.21, 0, 0, HP);
      for (const s of [-1, 1]) { k.add('torso', band(0.054, 0.054, 0.018, 0.005, 14), 'leather', s * 0.1, 0.345, 0.21, 0, 0, HP); k.add('torso', slab(0.018, 0.34, 0.006), 'leather', s * 0.075, 0.08, 0.301); k.add('torso', box(0.026, 0.02, 0.008, 0.003), 'brass', s * 0.075, 0.12, 0.305); }
      k.add('torso', body([[-0.07, 0.03], [-0.06, 0.036], [0.05, 0.036], [0.065, 0.02], [0.08, 0.016]], 12), 'metal', 0.162, 0.0, 0.225); k.add('torso', tube(Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * 4 * PI; return [Math.sin(a) * 0.05, Math.cos(a) * 0.065, i * 0.0016]; }), 0.009, 6), 'wrap2', -0.165, 0.03, 0.225, 0, HP, 0);
      k.both((sd, s) => { pauldron(k, sd, s, 'plate', { r: 0.082, n: 1, tilt: 0.5 }); k.add('ua' + sd, band(0.062, 0.066, 0.05, 0.008, 14, 0.056, 0.06), 'wrap2', 0, -0.13, 0); vambrace(k, sd, s, 'leather', { trim: 'brass' }); knee(k, sd, 'leather', { trim: 'dark' }); for (let i = 0; i < 5; i++) k.add('sh' + sd, band(0.062 - i * 0.003, 0.068 - i * 0.003, 0.028, 0.006, 12, 0.058 - i * 0.003, 0.064 - i * 0.003), i % 2 ? 'wrap' : 'wrap2', 0, -0.09 - i * 0.026, 0.01, 0.06 * (i % 2 ? 1 : -1), 0, 0.05); });
      pouch(k, 'pelvis', 'leather', 0.06, 0.08, 0.045, -0.168, 0.03, 0.01, HP); pouch(k, 'pelvis', 'leather', 0.07, 0.07, 0.045, 0.165, 0.035, 0.03, -HP);
    },
  },
  // 雪地：毛邊帽兜的厚大衣、鏡面雪鏡、呼吸面罩、冰鎬
  arctic: {
    wear: 0.45, back: 0.2,
    pal: { ...BASE, arm: cl(0xdfe6ec, 0.8), torso: cl(0xd3dce4, 0.8), leg: cl(0xa7b4c0), glove: le(0x39434f), boot: le(0x55606c), coat: cl(0xe8eef3, 0.78), fur: fu(0xc9bfae), plate: pa(0xf0f4f7, 0.15, 0.34), blue: pa(0x2a78b8, 0.4, 0.32), belt: le(0x3a4048), visor: vi(0x58d0ff, 0.45), mask: ru(0x3a424c, 0.5), orange: cl(0xff7a1e, 0.8), pouch: cl(0x8b9aa8), face: cl(0x39434f) },
    make(k) {
      suit(k, { hand: { back: 'plate' } });
      k.add('torso', body([[-0.05, 0.168, 0.128, 0, 0, 2.4], [0.04, 0.19, 0.138, 0, -0.004, 2.5], [0.12, 0.203, 0.144, 0, -0.008, 2.5], [0.19, 0.196, 0.13, 0, -0.004, 2.4], [0.24, 0.15, 0.11], [0.275, 0.1, 0.095]], 20), 'coat'); k.add('spine', body([[-0.06, 0.178, 0.14], [0, 0.17, 0.13], [0.08, 0.166, 0.126], [0.16, 0.172, 0.13]], 18), 'coat');
      skirt(k, 'coat', 1, { w: 0.23, h: 0.17, flare: 0 }); for (const b of ['kF', 'kB']) k.add(b, slab(0.235, 0.018, 0.012), 'orange', 0, -0.15, b === 'kF' ? -0.022 : 0.022);
      breast(k, 'plate', { w: 1.12, d: 1.17, keel: 0.006, a: 0.95, neck: 0.06, bot: 0.06 }); backplate(k, 'plate', { w: 1.12, d: 1.16, a: 0.9, bot: 0.03 }); k.add('torso', box(0.05, 0.022, 0.014, 0.004), 'blue', 0.075, 0.155, -0.166, 0, -0.35, 0);
      belt(k, 'belt', 'metal', 0.05); k.xf = null;
      for (const s of [-1, 1]) k.add('torso', tube(curve([[s * 0.15, 0.255, -0.03], [s * 0.128, 0.17, -0.142], [s * 0.12, 0.02, -0.15]], 9), 0.013, 6, 0.4), 'belt');
      // 毛邊帽兜
      hood(k, 'coat', { front: -0.085, back: 0.16, beak: 0, w: 1.06, pull: 0.03, th: 0.014 });
      { const R = []; for (let i = 0; i <= 44; i++) { const a = -2.5 + (5 * i) / 44; R.push([0.119 * Math.sin(a), 0.135 + 0.152 * Math.cos(a), -0.094 + 0.03 * Math.max(0, -Math.cos(a))]); } k.add('head', tube(R, R.map((_, i) => 0.03 + 0.0035 * Math.sin(i * 2.1) + 0.002 * Math.sin(i * 5.3)), 10), 'fur'); }
      k.add('torso', tube(Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * 2 * PI; return [0.115 * Math.sin(a), -0.02 * Math.cos(a), -0.108 * Math.cos(a)]; }), 0.036, 9), 'fur', 0, 0.292, 0.004);
      goggles(k, 0.15, { h: 0.068, a: 1.08, r: 1.04, frame: 'mask' }); jaw(k, 'mask', null); k.both((sd, s) => { k.add('head', body([[0, 0.022], [0.02, 0.024], [0.03, 0.018]], 12), 'metal', s * 0.05, 0.052, -0.102, -HP - 0.1, 0, s * 0.65); k.add('head', stud(0.013), 'blue', s * 0.068, 0.054, -0.125, -HP - 0.1, 0, s * 0.65); }); k.add('head', box(0.036, 0.034, 0.024, 0.006), 'metal', 0, 0.05, -0.124);
      k.both((sd, s) => { k.add('ua' + sd, body([[0.05, 0.05], [0.02, 0.078], [-0.06, 0.08], [-0.16, 0.069], [-0.24, 0.062], [-0.3, 0.056]], 14), 'coat'); k.add('fa' + sd, body([[0.03, 0.044], [-0.02, 0.062], [-0.12, 0.057], [-0.18, 0.05], [-0.2, 0.046]], 14), 'coat'); k.add('fa' + sd, tube(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 2 * PI; return [0.046 * Math.sin(a), 0, -0.046 * Math.cos(a)]; }), 0.018, 8), 'fur', 0, -0.2, 0);
        pauldron(k, sd, s, 'plate', { r: 0.1, n: 2, trim: 'blue' }); k.add('ua' + sd, slab(0.004, 0.05, 0.05), 'orange', s * 0.078, -0.17, 0); knee(k, sd, 'plate'); greave(k, sd, 'plate', { trim: 'blue' }); cuisse(k, sd, s, 'plate', { h: 0.15 });
        k.add('sh' + sd, tube(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 2 * PI; return [0.052 * Math.sin(a), 0, -0.056 * Math.cos(a)]; }), 0.017, 8), 'fur', 0, -0.33, 0.005); });
      // 冰鎬
      k.add('torso', tube([[0, -0.22, 0], [0, 0.24, 0]], 0.012, 8), 'blue', 0.03, 0.06, 0.178, 0, 0, -0.6); k.add('torso', prism([[-0.1, -0.014], [-0.02, 0.014], [0.05, 0.012], [0.075, -0.006], [0.05, -0.012], [-0.02, -0.01]], 0.012, 0.003), 'metal', 0.165, 0.258, 0.178, 0, 0, -0.6); k.add('torso', box(0.16, 0.12, 0.05, 0.016), 'pouch', -0.03, 0.0, 0.172);
      pouch(k, 'pelvis', 'pouch', 0.06, 0.08, 0.045, -0.176, 0.02, 0.01, HP); pouch(k, 'pelvis', 'pouch', 0.06, 0.08, 0.045, 0.176, 0.02, 0.01, -HP);
    },
  },
  // 叢林：偽裝網和葉子、闊邊帽、油彩面罩、開山刀
  jungle: {
    wear: 0.9, back: 0.2, cape: { slot: 'net', c: 5, r: 7, w0: 0.34, w1: 0.42, len: 0.5, tat: 0.75, seed: 2, line: 0x55663a, at: capeAt(0.34, 0.262, 0.125) },
    pal: { ...BASE, arm: cm(0x6f8048), torso: cm(0x5c6b3c), leg: cm(0x64703f), glove: le(0x3c3a24), boot: le(0x4b3d28), vest: cl(0x474f30), pouch: cl(0x566038), net: cm(0x74833f), hat: cm(0x7a8650), leafA: pa(0x5f8a2c, 0, 0.55), leafB: pa(0x8a9a34, 0, 0.55), leafC: pa(0x3f6a2a, 0, 0.6), belt: le(0x3b2f1c), visor: vi(0xb8ff5e, 0.6), wood: le(0x5a3a1e), face: cm(0x5a6a38), rope: cl(0x9a8a5a) },
    make(k) {
      suit(k); carrier(k, 'vest', 'pouch', { mags: 3, radio: true }); belt(k);
      const leaf = (l, w) => plate((u, v) => { const t = v, q = Math.sin(Math.min(1, t * 1.02) * PI) ** 0.8 * w; return [(u - 0.5) * 2 * q, -l * t, -0.01 * Math.sin(t * PI) + 0.35 * Math.abs(u - 0.5) * q]; }, 2, 4, 0.0016, { ref: [0, -l / 2, 1] }), LS = ['leafA', 'leafB', 'leafC']; let n = 0; const R = () => { n++; const x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x); };
      const spray = (b, x, y, z, m, rx, ry, l = 0.1) => { for (let i = 0; i < m; i++) k.add(b, leaf(l * (0.75 + R() * 0.6), l * 0.2), LS[(n + i) % 3], x + (R() - 0.5) * 0.03, y + (R() - 0.5) * 0.02, z + (R() - 0.5) * 0.03, rx + (R() - 0.5) * 1.1, ry + (R() - 0.5) * 2.4, (R() - 0.5) * 0.9); };
      // 闊邊帽，帽沿有起伏；帽帶上插葉子
      k.add('head', body([[0.176, 0.098, 0.122], [0.2, 0.097, 0.121], [0.252, 0.09, 0.113], [0.276, 0.076, 0.098], [0.284, 0.04, 0.05]], 18), 'hat', 0, 0, 0.004); k.add('head', plate((u, v) => { const a = u * 2 * PI, r = 0.095 + 0.075 * v; return [r * Math.sin(a), 0.198 - 0.018 * v + 0.012 * v * Math.cos(a * 2) - 0.012 * v * Math.max(0, Math.cos(a)), -(r + 0.024) * Math.cos(a) + 0.004]; }, 26, 3, 0.006, { wrap: true, ref: [0, -0.5, 0] }), 'hat'); k.add('head', band(0.1, 0.124, 0.018, 0.005, 18), 'rope', 0, 0.21, 0.004);
      for (let i = 0; i < 7; i++) { const a = 0.8 + i * 0.78; spray('head', 0.1 * Math.sin(a), 0.222, -0.124 * Math.cos(a), 2, -0.9, PI - a, 0.085); }
      goggles(k, 0.148, { h: 0.034, a: 0.8, strap: false }); jaw(k, 'face', null);
      k.add('torso', plate((u, v) => { const a = u * 2 * PI, r = 0.088 + 0.12 * v; return [r * 1.15 * Math.sin(a), 0.31 - 0.075 * v + 0.01 * Math.sin(a * 5) * v, -r * 0.85 * Math.cos(a)]; }, 20, 4, 0.01, { wrap: true, ref: [0, 0.18, 0] }), 'net');
      k.both((sd, s) => { for (let i = 0; i < 5; i++) spray('sp' + sd, s * (0.02 + i * 0.018), 0.075 - i * 0.012, -0.05 + i * 0.026, 2, -0.2, s * HP, 0.12); spray('ua' + sd, s * 0.055, -0.1, 0, 4, 0, s * HP, 0.1); spray('fa' + sd, s * 0.03, -0.1, 0.03, 3, 0.3, s * HP + 0.6, 0.085); spray('th' + sd, s * 0.09, -0.12, 0, 4, 0, s * HP, 0.11);
        k.add('sp' + sd, shell(0.09, 0.08, 0.095, -PI, PI, 0, 0.5, 0.008, 14, 4), 'net', s * 0.014, 0.008, 0, 0, 0, -s * 0.45); knee(k, sd, 'pouch', { trim: 'dark' }); for (let i = 0; i < 4; i++) k.add('fa' + sd, band(0.05 - i * 0.003, 0.052 - i * 0.003, 0.024, 0.005, 12), 'rope', 0, -0.09 - i * 0.03, 0, 0.12 * (i % 2 ? 1 : -1), 0, 0); });
      for (let i = 0; i < 6; i++) spray('torso', -0.12 + i * 0.05, 0.24, 0.12, 2, 0.4, PI, 0.12);
      // 開山刀
      k.add('torso', prism([[-0.02, 0.2], [0.02, 0.2], [0.026, -0.12], [0.014, -0.24], [-0.022, -0.2]], 0.016, 0.004), 'wood', 0.02, 0.06, 0.172, 0, 0, 0.62); k.add('torso', body([[0, 0.014, 0.011], [0.05, 0.013, 0.01], [0.11, 0.016, 0.012]], 8), 'dark', -0.098, 0.225, 0.172, 0, 0, 0.62);
      pouch(k, 'pelvis', 'pouch', 0.06, 0.085, 0.045, -0.168, 0.03, 0.01, HP); pouch(k, 'pelvis', 'pouch', 0.06, 0.085, 0.045, 0.168, 0.03, 0.01, -HP);
    },
  },
  // 黃金：雕花黃金甲、紅色羽冠、太陽紋披風
  gold: {
    wear: 0.25, back: 0.19, cape: { slot: 'cape', c: 7, r: 10, w0: 0.32, w1: 0.66, len: 1.02, trim: 0xf0bd48, line: 0x5c0f16, emblem: 1, seed: 1, at: capeAt() },
    pal: { ...BASE, arm: cl(0x5a1016, 0.7), torso: cl(0x4a0e14, 0.7), leg: cl(0x3a1418, 0.75), glove: le(0x4a2016), boot: en(0xd9a02c), sole: ru(0x2a1a12), gold: [K.METAL, 0xf2b63c, 1, 0.22], eng: en(0xe8a832, 0.26), white: pa(0xf4efe2, 0.1, 0.3), red: cl(0xb0161f, 0.72), cape: cl(0xb8141e, 0.7), belt: le(0x5a1a14), visor: gl(0xfff0c0, 0.6), plume: fu(0xc8141e), face: ru(0x1c1412), gem: vi(0xff2a30, 0.7, 0.05) },
    make(k) {
      suit(k, { hand: { back: 'eng', knuckle: 'gold' }, bt: { cap: 'gold', lace: 0 } }); breast(k, 'eng', { keel: 0.014, pec: 0.014, w: 1.02 }); backplate(k, 'eng', { w: 1.02 }); lames(k, 'spine', 'gold', 3, { y: 0.185, trim: 'white' });
      k.add('torso', wrapP(0.115, 0.13, 0.152, 0.152, 0.045, -1.2, 1.2, 0.01, 14, 2), 'white', 0, 0.23, 0); k.add('torso', ball(0.024, 0.024, 0.014, 12, 8), 'gem', 0, 0.125, -0.166); k.add('torso', band(0.033, 0.033, 0.01, 0.008, 14), 'gold', 0, 0.125, -0.162, HP, 0, 0); for (const s of [-1, 1]) k.add('torso', prism([[0, 0.012], [0.09, 0.05], [0.12, 0.052], [0.1, 0.03], [0.06, 0.005], [0, -0.012]], 0.01, 0.003), 'gold', s * 0.03, 0.125, -0.158, 0, -s * 0.32, 0, s, 1, 1);
      belt(k, 'belt', 'gold', 0.05); k.add('pelvis', ball(0.02, 0.02, 0.012, 10, 6), 'gem', 0, waistY, -0.138); skirt(k, 'red', 1, { w: 0.18, h: 0.25, flare: 0, trim: 'gold' }); skirt(k, 'eng', 2, { w: 0.16, h: 0.08, step: 0.06, trim: 'gold', z: 0.014 }); collar(k, 'gold', { h: 0.075, x0: 0.112, z0: 0.112 });
      // 頭盔：T 字開口、護頰、羽冠
      k.add('head', plate((u, v) => { const a = u * 2 * PI, f = v * PI * 0.6; return [0.1 * Math.sin(a) * Math.sin(f), 0.128 * Math.cos(f), -0.124 * Math.cos(a) * Math.sin(f)]; }, 22, 8, 0.01, { wrap: true }), 'eng', 0, 0.15, 0.004);
      k.both((sd, s) => { k.add('head', plate((u, v) => { const t = s * (0.24 + 2.2 * u), y = 0.118 - (0.125 - 0.06 * u) * v; return [0.098 * (1 - 0.14 * v) * Math.sin(t), y, -0.124 * (1 - 0.05 * v) * Math.cos(t) + 0.004]; }, 10, 5, 0.01, { ref: [0, 0.05, 0] }), 'gold'); k.add('head', wrapP(0.09, 0.115, 0.09, 0.115, 0.026, s > 0 ? 0.08 : -0.85, s > 0 ? 0.85 : -0.08, 0.004, 6, 1), 'visor', 0, 0.152, 0.004); k.add('head', stud(0.017), 'white', s * 0.1, 0.15, 0.02, 0, 0, -s * HP); });
      k.add('head', wrapP(0.107, 0.131, 0.107, 0.131, 0.02, -1.9, 1.9, 0.01, 16, 1), 'white', 0, 0.19, 0.004); k.add('head', box(0.022, 0.09, 0.012, 0.004, 0.7), 'gold', 0, 0.14, -0.125, 0.06, 0, 0); k.add('head', ball(0.013, 0.018, 0.009, 8, 6), 'gem', 0, 0.206, -0.13);
      { const P = []; for (let i = 0; i <= 14; i++) { const a = -0.62 + (i / 14) * 2.75; P.push([0, 0.15 + 0.166 * Math.cos(a), 0.004 + 0.166 * Math.sin(a)]); } k.add('head', tube(P, P.map((_, i) => 0.031 * Math.sin(((i + 1.6) / 17.2) * PI) + 0.012), 10, 0.72), 'plume'); const Q = P.map((p) => [0, 0.15 + (p[1] - 0.15) * 0.81, 0.004 + (p[2] - 0.004) * 0.81]); k.add('head', tube(Q, 0.012, 7), 'gold'); }
      k.both((sd, s) => { pauldron(k, sd, s, 'eng', { r: 0.106, n: 3, trim: 'gold' }); vambrace(k, sd, s, 'eng', { trim: 'white' }); knee(k, sd, 'gold', { r: 1.08 }); greave(k, sd, 'eng', { trim: 'white' }); cuisse(k, sd, s, 'eng', { trim: 'gold' }); });
      cloakClasp(k, 'gold');
    },
  },
  // 霓虹：賽車頭盔、流動光條、螢光夾克
  neon: {
    wear: 0.2, back: 0.18,
    pal: { ...BASE, arm: le(0x3a2f6a, 0.4), torso: ru(0x2a2440, 0.5), leg: le(0x2c2648, 0.45), glove: le(0xd81fb0, 0.45), boot: pa(0xe83cc0, 0.2, 0.3), sole: gl(0x00ffe0, 0.45), shell: pa(0x352a72, 0.6, 0.22), pink: pa(0xff2bc4, 0.3, 0.24), glow: gl(0x00ffe0, 0.62, 1), glowP: gl(0xff3cd0, 0.6, 1), visor: vi(0x00ffe0, 0.9, 0.04), chrome: me(0xc8cede, 0.16), belt: le(0x1f1b30), face: ru(0x1a1826) },
    make(k) {
      suit(k, { hand: { back: 'shell' }, bt: { lace: 0, cap: 'shell' } }); breast(k, 'shell', { keel: 0.016, pec: 0.012, neck: 0.045, w: 1.0 }); backplate(k, 'shell'); lames(k, 'spine', 'shell', 3, { y: 0.185, th: 0.007 }); collar(k, 'pink', { h: 0.06, a0: 0.45, a1: 2 * PI - 0.45, x0: 0.104, z0: 0.102 });
      for (const s of [-1, 1]) { k.add('torso', tube(curve([[s * 0.13, 0.215, -0.095], [s * 0.085, 0.14, -0.16], [s * 0.05, 0.08, -0.171], [s * 0.052, -0.02, -0.154]], 12), 0.0062, 6), 'glow'); k.add('torso', tube(curve([[s * 0.13, 0.215, 0.09], [s * 0.06, 0.13, 0.148], [0, 0.07, 0.152], [0, -0.02, 0.146]], 12), 0.0062, 6), 'glowP'); k.add('spine', tube(curve([[s * 0.055, 0.17, -0.118], [s * 0.07, 0.08, -0.12], [s * 0.05, 0, -0.112]], 7), 0.0055, 6), 'glow'); }
      k.add('torso', prism([[0, 0.032], [0.028, 0.016], [0.028, -0.016], [0, -0.032], [-0.028, -0.016], [-0.028, 0.016]], 0.016, 0.004), 'chrome', 0, 0.12, -0.168); k.add('torso', prism([[0, 0.02], [0.017, 0.01], [0.017, -0.01], [0, -0.02], [-0.017, -0.01], [-0.017, 0.01]], 0.02, 0.002), 'glowP', 0, 0.12, -0.17);
      belt(k, 'belt', 'chrome', 0.036); k.add('pelvis', band(0.166, 0.13, 0.006, 0.006, 20), 'glowP', 0, 0.105, 0.003);
      // 賽車頭盔：整顆包覆、大面鏡、後擾流
      k.add('head', body([[-0.012, 0.062, 0.07, 0, -0.012, 2.4], [0.02, 0.088, 0.11, 0, -0.012, 2.4], [0.07, 0.102, 0.13, 0, -0.01, 2.3], [0.13, 0.107, 0.132, 0, 0, 2.2], [0.19, 0.105, 0.128, 0, 0.006], [0.24, 0.085, 0.104, 0, 0.012], [0.272, 0.05, 0.062, 0, 0.014], [0.284, 0.018, 0.022, 0, 0.014]], 22), 'shell');
      { const f = (x) => Math.sign(x) * Math.abs(x) ** (2 / 2.25), rim = (y0, h, g, sl, th, b = 0) => k.add('head', plate((u, v) => { const t = -1.24 + 2.48 * u; return [(0.1085 + g) * f(Math.sin(t)), y0 - h * v - 0.014 * Math.cos(t * 1.3) * (b + v * (1 - b)), -(0.1335 + g) * f(Math.cos(t)) - 0.003]; }, 20, 4, th), sl); rim(0.196, 0.094, 0.003, 'visor', 0.006); rim(0.21, 0.014, 0.006, 'pink', 0.01); rim(0.1, 0.012, 0.006, 'pink', 0.01, 1); }
      k.both((sd, s) => { k.add('head', tube(curve([[s * 0.105, 0.105, -0.06], [s * 0.112, 0.15, 0.02], [s * 0.095, 0.21, 0.085], [s * 0.05, 0.25, 0.1]], 10), 0.006, 6), 'glow'); k.add('head', prism([[0, 0], [0.075, 0.05], [0.11, 0.052], [0.085, 0.0], [0.05, -0.02]], 0.01, 0.003), 'pink', s * 0.108, 0.15, 0.03, 0, -HP, 0); k.add('head', slab(0.02, 0.006, 0.01), 'glowP', s * 0.045, 0.048, -0.128, 0, -s * 0.35, s * 0.3); });
      k.add('head', prism([[-0.06, 0], [0.06, 0], [0.045, 0.02], [-0.045, 0.02]], 0.03, 0.004), 'pink', 0, 0.255, 0.095, 0.7, 0, 0);
      k.both((sd, s) => { pauldron(k, sd, s, 'shell', { r: 0.094, n: 2, trim: 'pink' }); k.add('sp' + sd, tube(curve([[s * 0.03, 0.098, -0.055], [s * 0.06, 0.1, 0], [s * 0.03, 0.098, 0.055]], 8), 0.0055, 6), 'glow');
        k.add('ua' + sd, band(0.063, 0.066, 0.009, 0.006, 16), 'glowP', 0, -0.14, 0); vambrace(k, sd, s, 'shell'); k.add('fa' + sd, tube([[0, -0.03, 0.066], [0, -0.12, 0.058], [0, -0.2, 0.051]], 0.0058, 6), 'glow'); knee(k, sd, 'pink'); greave(k, sd, 'shell'); k.add('sh' + sd, tube([[0, -0.08, -0.079], [0, -0.18, -0.071], [0, -0.29, -0.062]], 0.006, 6), 'glow'); cuisse(k, sd, s, 'shell'); k.add('th' + sd, tube(curve([[s * 0.1, -0.05, 0.01], [s * 0.106, -0.15, -0.01], [s * 0.088, -0.28, -0.02]], 8), 0.006, 6), 'glowP'); });
      k.add('torso', box(0.15, 0.13, 0.04, 0.012, 0.75, 0.7), 'shell', 0, 0.13, 0.162); k.both((sd, s) => k.add('torso', body([[0, 0.02], [0.05, 0.022], [0.06, 0.016]], 10), 'chrome', s * 0.045, 0.035, 0.168)); k.both((sd, s) => k.add('torso', ball(0.015, 0.006, 0.015, 10, 4), 'glow', s * 0.045, 0.034, 0.168));
    },
  },
  // 熔岩：龜裂黑岩裡流著岩漿、大角、胸口火核
  lava: {
    wear: 0.4, back: 0.2,
    pal: { ...BASE, arm: la(), torso: la(0x2c2320), leg: la(0x2a2422), glove: la(0x231b19), boot: la(0x2b211e), sole: ru(0x1c1412), rock: la(0x3c302b), spike: bo(0x3a2a22), horn: bo(0x4a352a), tip: gl(0xff5a14, 0.55), core: gl(0xff7a1e, 0.95), eye: gl(0xffb020, 1), belt: le(0x3a2018), iron: me(0x4a3a34, 0.5), face: la(0x2a1f1c) },
    make(k) {
      suit(k, { hand: { claw: 'horn' }, bt: { lace: 0, cap: 'rock' } }); breast(k, 'rock', { keel: 0.004, pec: 0.022, w: 1.06, d: 1.04, th: 0.02 }); backplate(k, 'rock', { w: 1.04, th: 0.02 }); lames(k, 'spine', 'rock', 3, { y: 0.19, th: 0.014, tilt: 0.02 });
      k.add('torso', ball(0.034, 0.034, 0.016, 14, 8), 'core', 0, 0.115, -0.156); k.add('torso', band(0.044, 0.044, 0.022, 0.012, 9), 'iron', 0, 0.115, -0.156, HP, 0, 0); for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI + 0.5; k.add('torso', spikeG(0.05, 0.011), 'spike', 0.044 * Math.sin(a), 0.115 + 0.044 * Math.cos(a), -0.158, 0, 0, -a); }
      belt(k, 'belt', 'iron', 0.05); skirt(k, 'rock', 2, { w: 0.15, h: 0.1, step: 0.075 });
      // 惡魔頭：眉骨、獠牙、彎角
      k.add('head', body([[-0.02, 0.05, 0.07, 0, -0.01, 2.5], [0.01, 0.07, 0.105, 0, -0.014, 2.6], [0.05, 0.082, 0.118, 0, -0.012, 2.5], [0.1, 0.086, 0.112, 0, -0.004, 2.4], [0.15, 0.096, 0.122, 0, 0, 2.3], [0.2, 0.092, 0.118, 0, 0.006], [0.245, 0.062, 0.08, 0, 0.01], [0.268, 0.024, 0.03, 0, 0.012]], 18), 'rock');
      k.both((sd, s) => { k.add('head', prism([[0.004, -0.004], [0.052, 0.022], [0.062, 0.036], [0.05, 0.04], [0.006, 0.012]], 0.03, 0.005), 'horn', s * 0.004, 0.148, -0.112, 0, -s * 0.36, 0, s, 1, 1); k.add('head', prism([[0, 0], [0.036, 0.014], [0.04, 0.004], [0.01, -0.014]], 0.016, 0.002), 'eye', s * 0.016, 0.137, -0.108, 0, -s * 0.36, 0, s, 1, 1);
        const H = [[s * 0.07, 0.2, -0.05], [s * 0.15, 0.245, -0.045], [s * 0.185, 0.32, -0.075], [s * 0.15, 0.4, -0.12]]; k.add('head', horn(H, 0.034, 12, 10), 'horn'); k.add('head', horn(H.map((p, i) => [p[0] + 0, p[1], p[2]]).slice(2).concat([[s * 0.146, 0.405, -0.123]]), 0.017, 5, 8), 'tip'); k.add('head', horn([[s * 0.085, 0.13, 0.02], [s * 0.135, 0.12, 0.05], [s * 0.16, 0.15, 0.08]], 0.018, 6, 7), 'horn');
        k.add('head', horn([[s * 0.036, 0.024, -0.112], [s * 0.044, 0.05, -0.128], [s * 0.038, 0.076, -0.122]], 0.009, 5, 6), 'spike'); });
      k.add('head', slab(0.075, 0.008, 0.02), 'core', 0, 0.034, -0.112); for (let i = 0; i < 5; i++) k.add('head', spikeG(0.05 - i * 0.004, 0.014), 'spike', 0, 0.262 - i * 0.034, -0.01 + i * 0.035 + (i > 2 ? 0.01 : 0), 0.3 + i * 0.35, 0, 0);
      k.both((sd, s) => { pauldron(k, sd, s, 'rock', { r: 0.112, n: 2, spike: 3, flare: 0.02 }); vambrace(k, sd, s, 'rock', { r: 1.12, ridge: 0.012 }); for (let i = 0; i < 3; i++) k.add('fa' + sd, spikeG(0.055 - i * 0.008, 0.013), 'spike', 0, -0.06 - i * 0.05, 0.062 - i * 0.004, 1.1, 0, 0); knee(k, sd, 'rock', { r: 1.12 }); k.add('sh' + sd, spikeG(0.05, 0.016), 'spike', 0, 0.02, -0.075, -0.9, 0, 0); greave(k, sd, 'rock', { r: 1.06, keel: 0.014 }); cuisse(k, sd, s, 'rock'); });
      for (let i = 0; i < 4; i++) k.add('torso', spikeG(0.07 - i * 0.008, 0.018), 'spike', 0, 0.21 - i * 0.06, 0.138, 1.2, 0, 0);
    },
  },
  // 赤備武者：兜、面甲、大袖、草摺、腰刀
  samurai: {
    wear: 0.5, back: 0.17,
    pal: { ...BASE, arm: cl(0x2c2a35), torso: cl(0x26242e), leg: cl(0x35303c), glove: le(0x2a2024), boot: le(0x33262a), lacq: pa(0xa8141c, 0.25, 0.22), black: pa(0x24222a, 0.35, 0.24), gold: [K.METAL, 0xf0b440, 1, 0.24], eng: en(0xd8a036), lace: cl(0xf0e4c4, 0.8), lace2: cl(0x1f3d78, 0.8), belt: cl(0xe9dcc0), mask: pa(0x3a1014, 0.4, 0.26), teeth: bo(0xf0e6cc), eye: gl(0xffd070, 0.55), hair: fu(0xe8e2d4), wood: pa(0x1b1a20, 0.2, 0.2), wrap: cl(0x8f1820), face: ru(0x1b1418) },
    make(k) {
      suit(k, { bt: { cap: 'black', lace: 0 }, hand: { back: 'black' } });
      // 胴：六段札板，每段都有編繩
      for (let i = 0; i < 6; i++) { const b = i < 4 ? 'torso' : 'spine', y = i < 4 ? 0.2 - i * 0.052 : 0.18 - (i - 4) * 0.055, x = [0.15, 0.186, 0.196, 0.186, 0.172, 0.162][i], z = [0.118, 0.138, 0.146, 0.138, 0.126, 0.12][i]; for (const c of [0, PI]) k.add(b, wrapP(x, z, x + 0.008, z + 0.008, 0.06, c - 1.5, c + 1.5, 0.009, 14, 2), i === 0 ? 'eng' : i % 2 ? 'lacq' : 'black', 0, y, 0); if (i) for (let j = 0; j < 11; j++) { const a = -1.3 + j * 0.26; for (const c of [0, PI]) k.add(b, slab(0.0085, 0.034, 0.006), 'lace', (x + 0.007) * Math.sin(a + c), y - 0.022, -(z + 0.007) * Math.cos(a + c), 0, -(a + c), 0); } }
      for (const s of [-1, 1]) k.add('torso', plate((u, v) => [s * (0.072 + 0.05 * u), 0.23 + 0.058 * Math.sin((0.1 + 0.8 * v) * PI), -0.12 + 0.24 * v], 3, 8, 0.013, { ref: [s * 0.1, 0.12, 0] }), 'black');
      belt(k, 'belt', null, 0.055); k.add('pelvis', tube(curve([[-0.05, 0.08, -0.135], [0, 0.095, -0.145], [0.05, 0.08, -0.135]], 6), 0.017, 7), 'belt'); k.both((sd, s) => k.add('kF', tube(curve([[s * 0.01, 0.04, -0.02], [s * 0.03, -0.04, -0.036], [s * 0.026, -0.13, -0.03]], 6), [0.011, 0.01, 0.01, 0.01, 0.011, 0.012], 7, 0.5), 'belt'));
      skirt(k, 'lacq', 4, { w: 0.165, h: 0.066, step: 0.053, lace: 'lace', trim: 'gold' });
      // 兜：筋兜、眉庇、吹返、錣、鍬形
      k.add('head', shell(0.104, 0.122, 0.13, -PI, PI, 0, 0.54, 0.01, 24, 7, null, { wrap: true }), 'black', 0, 0.172, 0.004); for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * PI; k.add('head', tube(Array.from({ length: 7 }, (_, j) => { const f = (0.05 + 0.47 * (j / 6)) * PI; return [0.106 * Math.sin(a) * Math.sin(f), 0.124 * Math.cos(f), -0.132 * Math.cos(a) * Math.sin(f)]; }), 0.0042, 5), 'gold', 0, 0.172, 0.004); } k.add('head', body([[0, 0.022], [0.01, 0.02], [0.018, 0.012], [0.03, 0.012], [0.034, 0.005]], 12), 'gold', 0, 0.288, 0.004);
      k.add('head', wrapP(0.106, 0.133, 0.126, 0.176, 0.026, -1.12, 1.12, 0.007, 14, 3), 'eng', 0, 0.172, 0.002);
      for (let i = 0; i < 4; i++) { const r = 0.112 + i * 0.016; k.add('head', wrapP(r, r + 0.02, r + 0.02, r + 0.042, 0.04, 1.2, 2 * PI - 1.2, 0.008, 18, 1), i % 2 ? 'black' : 'lacq', 0, 0.168 - i * 0.033, 0.006); k.add('head', wrapP(r + 0.021, r + 0.043, r + 0.021, r + 0.043, 0.006, 1.2, 2 * PI - 1.2, 0.005, 18, 1), 'gold', 0, 0.168 - i * 0.033 - 0.036, 0.006); for (let j = 0; j < 12; j++) { const a = 1.36 + j * 0.324; k.add('head', slab(0.007, 0.028, 0.005), 'lace', (r + 0.013) * Math.sin(a), 0.15 - i * 0.033, -(r + 0.034) * Math.cos(a) + 0.006, 0.35 * Math.cos(a), -a, 0); } }
      k.both((sd, s) => { k.add('head', plate((u, v) => { const t = u * 1.25; return [s * (0.112 + 0.055 * Math.sin(t)), 0.166 - 0.062 * v, -0.066 - 0.042 * (1 - Math.cos(t)) + 0.012 * v]; }, 5, 3, 0.007, { ref: [0, 0.13, 0.05] }), 'lacq'); k.add('head', stud(0.012), 'gold', s * 0.142, 0.138, -0.083, -HP, 0, 0);
        k.add('head', prism([[0.012, 0], [0.03, 0.03], [0.062, 0.07], [0.094, 0.13], [0.105, 0.2], [0.096, 0.224], [0.074, 0.196], [0.088, 0.182], [0.076, 0.13], [0.046, 0.085], [0.014, 0.046]], 0.009, 0.003), 'gold', 0, 0.205, -0.142, 0.12, 0, 0, s, 1, 1); });
      k.add('head', prism(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 2 * PI; return [0.027 * Math.sin(a), 0.027 * Math.cos(a)]; }), 0.012, 0.004), 'gold', 0, 0.214, -0.15, 0.12, 0, 0); k.add('head', stud(0.014), 'lacq', 0, 0.214, -0.156, -HP, 0, 0);
      // 面甲：鷹鉤鼻、牙、白鬍
      k.add('head', plate((u, v) => { const t = -1.3 + 2.6 * u, y = 0.118 - 0.128 * v, c = Math.exp(-((t / 0.2) ** 2)); return [0.088 * (1 - 0.18 * v * v) * Math.sin(t), y, -(0.113 + 0.026 * c * Math.max(0, Math.sin((v * 1.9 + 0.1) * PI)) * (v < 0.5 ? 1 : 0) + 0.01 * Math.exp(-(((v - 0.8) / 0.16) ** 2)) * Math.exp(-((t / 0.5) ** 2)) + 0.006 * Math.exp(-(((Math.abs(t) - 0.62) / 0.2) ** 2)) * Math.sin(v * PI)) * (1 - 0.06 * v) * Math.cos(t)]; }, 18, 10, 0.008, { ref: [0, 0.06, 0] }), 'mask');
      k.add('head', wrapP(0.077, 0.126, 0.075, 0.125, 0.012, -0.5, 0.5, 0.005, 8, 1), 'teeth', 0, 0.045, 0); k.both((sd, s) => { k.add('head', horn([[s * 0.03, 0.038, -0.117], [s * 0.034, 0.055, -0.128], [s * 0.032, 0.066, -0.127]], 0.006, 5, 6), 'teeth'); k.add('head', horn([[s * 0.012, 0.062, -0.134], [s * 0.05, 0.055, -0.126], [s * 0.078, 0.022, -0.11]], 0.011, 6, 7), 'hair'); k.add('head', prism([[0, 0], [0.034, 0.01], [0.034, 0.002], [0.01, -0.008]], 0.006, 0.001), 'eye', s * 0.018, 0.142, -0.097, 0, -s * 0.36, 0, s, 1, 1); });
      k.add('torso', wrapP(0.082, 0.1, 0.12, 0.146, 0.09, -1.35, 1.35, 0.009, 14, 3), 'black', 0, 0.3, -0.004);
      // 大袖（肩上一大片）
      k.both((sd, s) => { for (let i = 0; i < 5; i++) { const w = 0.2 + i * 0.006, y = 0.062 - i * 0.05; k.add('sp' + sd, plate((u, v) => [s * (0.072 + i * 0.011 + 0.01 * v - 0.028 * (Math.abs(u - 0.5) * 2) ** 2), y - 0.06 * v, (u - 0.5) * w], 7, 2, 0.008, { ref: [0, y, 0] }), i === 0 ? 'eng' : i % 2 ? 'lacq' : 'black'); if (i) for (let j = 0; j < 7; j++) { const q = (j / 6 - 0.5) * 0.86; k.add('sp' + sd, slab(0.006, 0.034, 0.0085), 'lace', s * (0.079 + i * 0.011 - 0.028 * (q * 2) ** 2), y - 0.02, q * w); } } k.add('sp' + sd, box(0.012, 0.009, 0.23, 0.003), 'gold', s * 0.116, -0.2, 0); k.add('sp' + sd, tube(curve([[s * 0.0, 0.07, -0.05], [s * 0.04, 0.086, 0], [s * 0.0, 0.07, 0.05]], 6), 0.007, 6), 'lace');
        vambrace(k, sd, s, 'lacq', { trim: 'gold' }); for (let i = -1; i <= 1; i++) k.add('fa' + sd, slab(0.007, 0.15, 0.006), 'gold', i * 0.02, -0.12, 0.054 - Math.abs(i) * 0.004, -0.07, 0, 0); knee(k, sd, 'black', { r: 1.05 }); greave(k, sd, 'lacq', { trim: 'gold', a: 1.4 }); for (const a of [-0.75, 0.75]) k.add('sh' + sd, slab(0.008, 0.21, 0.006), 'gold', 0.063 * Math.sin(a), -0.185, -0.066 * Math.cos(a), 0.06, a, 0); cuisse(k, sd, s, 'black', { trim: 'gold', h: 0.17 }); });
      sheath(k, 'pelvis', -0.175, 0.1, -0.09, -1.95, 0, 0, 0.56, 'wood', 'wrap', 'gold'); sheath(k, 'pelvis', -0.2, 0.07, -0.04, -1.8, 0, 0, 0.32, 'lacq', 'wrap', 'gold');
    },
  },
  // 疾風忍者：兩條長圍巾、額鐵、背刀、苦無
  ninja: {
    wear: 0.6, back: 0.2, cape: { slot: 'scarf', c: 3, r: 13, strips: 2, w0: 0.085, w1: 0.13, len: 1.15, light: 0.62, trim: 0x7affea, glow: true, line: 0x0c8f86, seed: 3, free: true, at: (u, s) => [(s ? 0.055 : -0.03) + (u - 0.5) * 0.06, 0.275, 0.105] },
    pal: { ...BASE, arm: cl(0x33406a), torso: cl(0x2b3558), leg: cl(0x313c62), glove: le(0x23283a), boot: cl(0x262d47), cloth: cl(0x3f4f82), scarf: cl(0x14b8a8, 0.75), plate: pa(0x5a6484, 0.7, 0.3), wrap: cl(0xb9c2d8, 0.9), belt: cl(0x149c90), eye: gl(0x5affe6, 0.8), wood: pa(0x1e2233, 0.3, 0.25), steel: me(0xb8c0d0, 0.22), face: cl(0x222a46) },
    make(k) {
      suit(k, { bt: { lace: 0 }, hand: { back: 'plate' } });
      // 交領上衣 + 鎖子甲領口 + 胸前輕甲
      for (const s of [-1, 1]) k.add('torso', plate((u, v) => { const t = s * (-0.35 + 1.75 * u), y = 0.245 - 0.29 * v - s * 0 + 0.0, x0 = 0.178 + 0.02 * Math.sin(v * PI); return [x0 * Math.sin(t) * (0.82 + 0.18 * Math.min(1, v * 2.4)), y - 0.07 * Math.max(0, 1 - u * 1.8) * (1 - v), -(0.13 + 0.014 * Math.sin(v * PI) + (s > 0 ? 0.006 : 0)) * Math.cos(t)]; }, 10, 6, 0.008, { ref: [0, 0.08, 0] }), 'cloth');
      k.add('torso', wrapP(0.2, 0.156, 0.186, 0.148, 0.085, -0.95, 0.95, 0.01, 12, 3), 'plate', 0, 0.11, 0); for (const x of [-0.1, 0, 0.1]) k.add('torso', stud(0.007), 'steel', x, 0.09, -0.158 + x * x * 1.6, -HP, 0, 0); k.add('spine', band(0.16, 0.122, 0.12, 0.012, 18, 0.16, 0.124), 'belt', 0, 0.06, 0); for (const y of [0.09, 0.05]) k.add('spine', band(0.166, 0.128, 0.007, 0.006, 18), 'wrap', 0, y, 0);
      k.add('torso', tube(curve([[0.13, 0.25, 0.02], [0.1, 0.2, -0.13], [-0.06, 0.06, -0.168], [-0.16, -0.04, -0.09]], 12), 0.013, 6, 0.45), 'dark');
      skirt(k, 'cloth', 1, { w: 0.17, h: 0.24, flare: 0, trim: 'belt' });
      // 頭：頭巾、額鐵、面罩，只露出眼睛
      k.add('head', body([[0.13, 0.088, 0.11, 0, 0.006], [0.18, 0.09, 0.114, 0, 0.007], [0.225, 0.075, 0.097, 0, 0.01], [0.262, 0.035, 0.045, 0, 0.012]], 18), 'cloth'); k.add('head', plate((u, v) => { const t = -2.2 + 4.4 * u, y = 0.12 - 0.13 * v + 0.012 * Math.exp(-((t / 0.4) ** 2)) * (1 - v); return [0.085 * Math.sin(t) * (1 - 0.12 * v), y, -(0.108 + 0.012 * Math.exp(-((t / 0.28) ** 2)) * (1 - v)) * Math.cos(t) * (1 - 0.1 * v)]; }, 18, 6, 0.01, { ref: [0, 0.05, 0] }), 'cloth');
      k.add('head', wrapP(0.092, 0.117, 0.092, 0.117, 0.04, -PI, PI, 0.006, 20, 1), 'belt', 0, 0.205, 0.006); k.add('head', wrapP(0.095, 0.121, 0.095, 0.121, 0.046, -0.72, 0.72, 0.007, 10, 2), 'steel', 0, 0.208, 0.006); k.add('head', prism([[0, 0.013], [0.013, 0], [0, -0.013], [-0.013, 0]], 0.008, 0.002), 'belt', 0, 0.186, -0.119); for (const s of [-1, 1]) k.add('head', stud(0.005), 'dark', s * 0.055, 0.186, -0.095, -HP, 0, 0);
      k.both((sd, s) => { k.add('head', prism([[0, 0], [0.036, 0.011], [0.038, 0.002], [0.012, -0.009]], 0.008, 0.001), 'eye', s * 0.013, 0.141, -0.1, 0, -s * 0.36, 0, s, 1, 1); });
      for (let i = 0; i < 3; i++) k.add('torso', tube(Array.from({ length: 17 }, (_, j) => { const a = (j / 16) * 2 * PI, r = 0.083 + i * 0.013; return [r * 1.1 * Math.sin(a), -0.016 * Math.cos(a) * (i + 1) * 0.7, -r * Math.cos(a)]; }), 0.024, 8, 1.1), 'scarf', 0, 0.32 - i * 0.026, 0.004);
      k.both((sd, s) => { for (let i = 0; i < 3; i++) k.add('sp' + sd, shell(0.098 - i * 0.006, 0.075, 0.098, s * HP - 1.5, s * HP + 1.5, 0.12, 0.5, 0.008, 12, 3), i % 2 ? 'cloth' : 'plate', s * (0.008 + i * 0.014), 0.012 - i * 0.03, 0, 0, 0, -s * 0.12); for (let i = 0; i < 6; i++) k.add('fa' + sd, band(0.051 - i * 0.0028, 0.053 - i * 0.0028, 0.026, 0.005, 12, 0.049 - i * 0.0028, 0.051 - i * 0.0028), 'wrap', 0, -0.05 - i * 0.026, 0, 0.1 * (i % 2 ? 1 : -1), 0, 0.08); k.add('fa' + sd, wrapP(0.06, 0.064, 0.05, 0.054, 0.15, PI - 0.9, PI + 0.9, 0.007, 8, 3), 'plate', 0, -0.045, 0);
        for (let i = 0; i < 8; i++) k.add('sh' + sd, band(0.062 - i * 0.0026, 0.069 - i * 0.003, 0.028, 0.005, 12, 0.06 - i * 0.0026, 0.067 - i * 0.003), 'wrap', 0, -0.075 - i * 0.026, 0.01 - i * 0.0008, 0.07 * (i % 2 ? 1 : -1), 0, 0.06); knee(k, sd, 'plate', { r: 0.95 }); });
      k.add('thR', box(0.018, 0.13, 0.08, 0.005), 'dark', 0.098, -0.17, 0); for (let i = -1; i <= 1; i++) { k.add('thR', prism([[-0.008, 0], [0.008, 0], [0, -0.05]], 0.006, 0.002), 'steel', 0.11, -0.12, i * 0.024, 0, HP, 0); k.add('thR', tube([[0, 0, 0], [0, 0.045, 0]], 0.005, 6), 'dark', 0.11, -0.12, i * 0.024); }
      sheath(k, 'torso', 0.13, 0.27, 0.15, 0.03, 0, -0.62, 0.5, 'wood', 'belt', 'steel');
    },
  },
  // 義體浪人：機械左臂、霓虹莫霍克、高領夾克
  cyber: {
    wear: 0.35, back: 0.19,
    pal: { ...BASE, arm: le(0x6a5a18, 0.42), torso: ru(0x2b2f38, 0.5), leg: cl(0x3a404e), glove: le(0x2a2c34), boot: pa(0x343a48, 0.3, 0.4), sole: gl(0xff3a8c, 0.4), jacket: le(0xe0b41c, 0.4), dark2: le(0x2d3038, 0.45), skin: ru(0xb98a6e, 0.5), chrome: me(0xc2c8d4, 0.14), hair: fu(0xff3aa0), hair2: gl(0xff3aa0, 0.32), glow: gl(0x24e8ff, 0.65, 1), glowP: gl(0xff3a8c, 0.6), carbon: cb(0x4a4e58), belt: le(0x23252c), visor: vi(0x24e8ff, 0.95, 0.05), face: ru(0xa87c62, 0.55) },
    make(k) {
      suit(k, { uarm: false, farm: false, hands: false, bt: { cap: 'dark2', w: 1.08 } }); k.add('uaR', body(ARM_U, 12), 'jacket'); k.add('faR', body(ARM_F.map((s) => [s[0], s[1] * 1.12, (s[2] || s[1]) * 1.12]), 12), 'jacket'); hand(k, 'R', 1, 'glove', { back: 'chrome' }); hand(k, 'L', -1, 'chrome', { knuckle: 'carbon', back: 'carbon' });
      // 夾克：短版、敞開，高領
      for (const s of [-1, 1]) k.add('torso', plate((u, v) => { const t = s * (0.32 + 2.82 * u), q = Math.sin(Math.min(1, v * 1.2 + 0.2) * PI * 0.55), y = 0.24 - 0.28 * v; return [(0.15 + 0.052 * q) * Math.sin(t), y, -(0.108 + 0.038 * q) * Math.cos(t) - 0.004]; }, 16, 6, 0.012, { ref: [0, 0.1, 0] }), 'jacket');
      for (const s of [-1, 1]) { k.add('torso', plate((u, v) => [s * (0.045 + 0.055 * u + 0.012 * v), 0.225 - 0.13 * v, -0.142 - 0.014 * u + 0.012 * v * u], 3, 4, 0.01, { ref: [s * 0.05, 0.15, 0] }), 'dark2'); k.add('torso', tube(curve([[s * 0.052, 0.2, -0.158], [s * 0.054, 0.08, -0.165], [s * 0.056, -0.03, -0.15]], 8), 0.004, 5), 'glow'); }
      k.add('torso', wrapP(0.128, 0.125, 0.092, 0.09, 0.105, 0.62, 2 * PI - 0.62, 0.012, 18, 3), 'jacket', 0, 0.36, 0.004); k.add('torso', wrapP(0.129, 0.126, 0.129, 0.126, 0.008, 0.62, 2 * PI - 0.62, 0.008, 18, 1), 'glow', 0, 0.366, 0.004);
      k.add('torso', wrapP(0.155, 0.13, 0.158, 0.13, 0.13, -0.42, 0.42, 0.01, 8, 3), 'carbon', 0, 0.12, -0.006); k.add('torso', prism([[-0.07, 0.03], [0.07, 0.03], [0.05, -0.05], [0, -0.075], [-0.05, -0.05]], 0.01, 0.003), 'dark2', 0, 0.14, 0.152); k.add('torso', prism([[-0.02, 0.04], [0.02, 0.04], [0.02, 0.012], [0.045, 0.012], [0, -0.05], [-0.045, 0.012], [-0.02, 0.012]], 0.014, 0.003), 'glowP', 0, 0.132, 0.156);
      belt(k, 'belt', 'chrome'); k.add('pelvis', tube(curve([[0.15, 0.05, -0.06], [0.175, -0.05, -0.02], [0.15, 0.04, 0.09]], 10), 0.005, 5), 'chrome'); pouch(k, 'pelvis', 'dark2', 0.08, 0.09, 0.05, 0.17, 0.02, 0.02, -HP);
      // 頭：半張臉是金屬，眼睛是一條光
      k.add('head', wrapP(0.092, 0.115, 0.09, 0.116, 0.036, -1.3, 1.3, 0.008, 16, 2), 'visor', 0, 0.162, 0); k.add('head', wrapP(0.094, 0.118, 0.094, 0.118, 0.008, -1.34, 1.34, 0.012, 16, 1), 'chrome', 0, 0.17, 0); jaw(k, 'chrome'); k.add('head', ball(0.013, 0.018, 0.016, 8, 6), 'face', 0, 0.112, -0.106); k.add('head', tube([[-0.02, 0.062, -0.126], [0.02, 0.062, -0.126]], 0.003, 5), 'glowP');
      k.both((sd, s) => { k.add('head', body([[-0.012, 0.022], [0.006, 0.027], [0.014, 0.018]], 12), 'carbon', s * 0.082, 0.13, 0.014, 0, 0, -s * HP); k.add('head', ball(0.011, 0.005, 0.011, 8, 4), s > 0 ? 'glow' : 'glowP', s * 0.097, 0.13, 0.014, 0, 0, -s * HP); for (let i = 0; i < 3; i++) k.add('torso', tube(curve([[s * (0.03 + i * 0.012), 0.36, 0.035 - i * 0.02], [s * (0.062 + i * 0.012), 0.31, 0.06 - i * 0.03], [s * (0.09 + i * 0.01), 0.26, 0.05 - i * 0.03]], 6), 0.0065, 6), i === 1 ? 'chrome' : 'dark'); });
      for (let i = 0; i < 9; i++) { const a = -0.95 + i * 0.32, h = 0.075 * Math.sin(((i + 2.2) / 11.5) * PI) + 0.018; k.add('head', prism([[-0.03, -0.01], [0.028, -0.01], [0.012, h * 0.7], [-0.016 - 0.012, h]], 0.024, 0.006), i % 3 === 1 ? 'hair2' : 'hair', 0, 0.158 + 0.094 * Math.cos(a), 0.006 + 0.104 * Math.sin(a), 0, HP, 0, 1, 1, 1); }
      k.both((sd, s) => { for (let i = 0; i < 3; i++) k.add('head', tube([[s * 0.071, 0.196 + i * 0.013, -0.05 + i * 0.012], [s * (0.074 - i * 0.004), 0.196 + i * 0.013, 0.05]], 0.0024, 4), 'glow'); });
      // 右臂：皮衣 + 光條；左臂：外露的機械
      k.add('spR', shell(0.092, 0.08, 0.096, HP - 1.6, HP + 1.6, 0.02, 0.52, 0.009, 14, 5), 'dark2', 0.014, 0.012, 0, 0, 0, -0.35); k.add('uaR', band(0.064, 0.068, 0.02, 0.006, 14), 'dark2', 0, -0.13, 0); k.add('uaR', band(0.067, 0.071, 0.005, 0.005, 14), 'glow', 0, -0.13, 0); k.add('faR', band(0.047, 0.049, 0.03, 0.007, 14), 'dark2', 0, -0.2, 0); k.add('faR', tube([[0.02, -0.03, 0.054], [0.018, -0.17, 0.045]], 0.004, 5), 'glow');
      k.add('spL', ball(0.066, 0.066, 0.066, 14, 9), 'carbon', 0, 0, 0); k.add('spL', shell(0.094, 0.086, 0.098, -HP - 1.35, -HP + 1.35, 0.02, 0.5, 0.01, 12, 5), 'chrome', -0.014, 0.012, 0, 0, 0, 0.38); k.add('spL', band(0.04, 0.04, 0.012, 0.008, 14), 'glowP', -0.068, 0.02, 0, 0, 0, HP);
      k.add('uaL', body([[0.02, 0.05], [-0.04, 0.046], [-0.06, 0.036], [-0.2, 0.034], [-0.24, 0.044], [-0.31, 0.044]], 12), 'carbon'); for (const a of [0.7, 2.4, 3.9, 5.6]) k.add('uaL', tube([[0.046 * Math.sin(a), -0.05, -0.046 * Math.cos(a)], [0.044 * Math.sin(a), -0.22, -0.044 * Math.cos(a)]], 0.0085, 7), a > 3 ? 'chrome' : 'dark'); k.add('uaL', band(0.05, 0.05, 0.014, 0.007, 16), 'glow', 0, -0.135, 0);
      k.add('faL', ball(0.048, 0.048, 0.048, 12, 8), 'chrome', 0, 0, 0); k.add('faL', body([[-0.02, 0.036], [-0.05, 0.05, 0.053, 0, 0, 2.8], [-0.13, 0.046, 0.05, 0, 0, 2.8], [-0.2, 0.036, 0.039, 0, 0, 2.6], [-0.262, 0.032]], 14), 'carbon'); k.add('faL', wrapP(0.057, 0.061, 0.045, 0.049, 0.13, PI - 1.2, PI + 1.2, 0.008, 10, 3), 'chrome', 0, -0.05, 0); for (let i = 0; i < 4; i++) k.add('faL', box(0.026, 0.01, 0.01, 0.002), i % 2 ? 'glowP' : 'glow', 0, -0.075 - i * 0.026, 0.062 - i * 0.002); k.add('faL', band(0.04, 0.04, 0.01, 0.006, 14), 'chrome', 0, -0.245, 0);
      k.both((sd, s) => { knee(k, sd, 'dark2'); k.add('th' + sd, band(0.093, 0.1, 0.022, 0.006), 'belt', 0, -0.12, 0, 0, 0, s * 0.1); k.add('th' + sd, band(0.085, 0.092, 0.022, 0.006), 'belt', 0, -0.2, 0, 0, 0, -s * 0.1); k.add('th' + sd, tube(curve([[s * 0.092, 0, 0.02], [s * 0.094, -0.15, 0.01], [s * 0.066, -0.38, 0.0]], 8), 0.0042, 5), 'glow'); greave(k, sd, 'dark2', { h: 0.16 }); });
    },
  },
  // 鋼殼機兵：稜角大裝甲、單眼、背後推進器
  mecha: {
    wear: 0.55, back: 0.3,
    pal: { ...BASE, arm: me(0x4a505c, 0.5), torso: me(0x3e444f, 0.5), leg: me(0x464c58, 0.5), glove: me(0x565d6a, 0.42), boot: pa(0xe4e7ea, 0.15, 0.36), sole: ru(0x2a2d33), white: pa(0xeceef0, 0.15, 0.34), blue: pa(0x1f4fa0, 0.3, 0.32), orange: pa(0xff6a1a, 0.2, 0.36), grey: pa(0x6a727e, 0.5, 0.42), belt: me(0x3a4048), glow: gl(0x4ad8ff, 0.8), eye: gl(0x3dffb0, 1), pist: me(0xd0d5dc, 0.16), jet: gl(0x5ac8ff, 0.75), face: me(0x30353e, 0.5) },
    make(k) {
      suit(k, { bt: { cap: 'orange', lace: 0, w: 1.18 }, hand: { knuckle: 'white', back: 'white' }, face: false });
      // 胸：兩塊前傾的裝甲、進氣口、能源核心
      k.both((sd, s) => { k.add('torso', box(0.17, 0.14, 0.12, 0.014, 0.92, 0.7, -s * 0.008, 0.016), 'white', s * 0.093, 0.145, -0.1, 0.08, -s * 0.12, 0); k.add('torso', box(0.09, 0.045, 0.03, 0.006), 'dark', s * 0.105, 0.135, -0.166, 0.05, -s * 0.12, 0); for (let i = 0; i < 3; i++) k.add('torso', box(0.088, 0.007, 0.02, 0.002), 'orange', s * 0.105, 0.121 + i * 0.014, -0.174, 0.55, -s * 0.12, 0); k.add('torso', box(0.05, 0.16, 0.16, 0.012, 0.9, 0.9), 'blue', s * 0.17, 0.06, 0); });
      k.add('torso', box(0.09, 0.15, 0.07, 0.014, 0.7, 0.8), 'blue', 0, 0.085, -0.142); k.add('torso', prism([[0, 0.03], [0.027, 0.012], [0.02, -0.024], [-0.02, -0.024], [-0.027, 0.012]], 0.02, 0.003), 'glow', 0, 0.1, -0.178); k.add('torso', box(0.24, 0.05, 0.16, 0.012, 0.8, 0.8), 'grey', 0, 0.24, 0.0); k.add('torso', box(0.3, 0.2, 0.07, 0.014, 0.85), 'white', 0, 0.12, 0.115);
      k.add('spine', box(0.2, 0.07, 0.17, 0.014, 1.12, 1.1), 'grey', 0, 0.12, -0.012); k.add('spine', box(0.17, 0.06, 0.15, 0.012, 1.1, 1.08), 'dark', 0, 0.055, -0.01); for (const s of [-1, 1]) k.add('spine', tube([[s * 0.1, -0.03, -0.075], [s * 0.115, 0.15, -0.07]], 0.011, 8), 'pist');
      k.add('pelvis', box(0.29, 0.075, 0.22, 0.014, 0.95, 0.95), 'white', 0, 0.07, 0); k.add('pelvis', box(0.08, 0.13, 0.06, 0.012, 1.2, 1.1), 'orange', 0, 0.01, -0.12); k.add('pelvis', box(0.036, 0.02, 0.01, 0.002), 'glow', 0, 0.055, -0.157);
      for (const [b, w, z] of [['kF', 0.1, -1], ['kB', 0.2, 1]]) for (const s of b === 'kF' ? [-1, 1] : [0]) k.add(b, box(w, 0.15, 0.026, 0.008, 1.05, 1, 0, 0), 'white', s * 0.082, -0.055, z * 0.026, z * 0.12, 0, 0); k.both((sd, s) => { k.add('k' + sd, box(0.028, 0.18, 0.15, 0.01, 1, 0.8), 'blue', s * 0.036, -0.06, 0, 0, 0, s * 0.12); k.add('k' + sd, box(0.012, 0.05, 0.09, 0.004), 'white', s * 0.055, -0.05, 0, 0, 0, s * 0.12); });
      // 頭：稜角面罩、一條眼縫、兩側天線翼
      k.add('head', box(0.15, 0.15, 0.2, 0.026, 0.8, 0.82), 'white', 0, 0.165, 0.004); k.add('head', box(0.12, 0.09, 0.13, 0.014, 1.25, 1.18), 'grey', 0, 0.05, -0.02); k.add('head', prism([[-0.042, 0.03], [0.042, 0.03], [0.03, -0.03], [0, -0.048], [-0.03, -0.03]], 0.05, 0.008), 'white', 0, 0.056, -0.098, 0.12, 0, 0); k.add('head', box(0.14, 0.03, 0.02, 0.004), 'dark', 0, 0.13, -0.1); k.add('head', box(0.106, 0.013, 0.012, 0.002), 'eye', 0, 0.13, -0.108); k.add('head', box(0.026, 0.024, 0.014, 0.004), 'eye', 0.022, 0.13, -0.11); k.add('head', box(0.15, 0.024, 0.06, 0.007, 0.95, 0.7), 'blue', 0, 0.158, -0.086, 0.18, 0, 0);
      k.add('head', box(0.03, 0.05, 0.19, 0.008, 0.8, 0.86), 'orange', 0, 0.245, 0.01); k.both((sd, s) => { k.add('head', body([[-0.012, 0.03], [0.008, 0.034], [0.018, 0.024]], 14), 'grey', s * 0.079, 0.13, 0.01, 0, 0, -s * HP); k.add('head', prism([[-0.02, -0.02], [0.03, -0.01], [0.075, 0.13], [0.06, 0.14], [0.0, 0.05]], 0.012, 0.004), 'blue', s * 0.1, 0.13, 0.012, 0, -HP, s * -0.16); for (let i = 0; i < 2; i++) k.add('head', slab(0.018, 0.004, 0.01), 'dark', s * 0.02, 0.048 - i * 0.013, -0.126, 0, 0, s * 0.2); });
      // 手臂、腿：外掛裝甲箱與液壓桿
      k.both((sd, s) => { k.add('sp' + sd, box(0.13, 0.13, 0.17, 0.018, 0.78, 0.82, -s * 0.012), 'white', s * 0.052, 0.022, 0, 0, 0, -s * 0.16); k.add('sp' + sd, box(0.02, 0.09, 0.12, 0.006), 'blue', s * 0.112, 0.012, 0, 0, 0, -s * 0.16); k.add('sp' + sd, box(0.014, 0.024, 0.05, 0.003), 'glow', s * 0.121, 0.012, 0, 0, 0, -s * 0.16); k.add('sp' + sd, box(0.1, 0.02, 0.19, 0.006), 'orange', s * 0.052, -0.042, 0, 0, 0, -s * 0.16);
        k.add('ua' + sd, box(0.096, 0.13, 0.1, 0.014, 1.05, 1.05), 'grey', s * 0.006, -0.15, 0); k.add('ua' + sd, tube([[s * 0.03, -0.09, 0.056], [s * 0.02, -0.28, 0.052]], 0.0085, 8), 'pist'); k.add('fa' + sd, body([[-0.03, 0.03], [-0.028, 0.034], [0.028, 0.034], [0.03, 0.03]], 12), 'pist', 0, 0, 0, 0, 0, HP, 1, 1.75, 1); k.add('fa' + sd, box(0.106, 0.17, 0.116, 0.016, 1.12, 1.12), 'white', s * 0.004, -0.13, 0.004); k.add('fa' + sd, box(0.03, 0.12, 0.05, 0.008, 1, 0.7), 'blue', s * 0.062, -0.12, 0.004); k.add('fa' + sd, box(0.05, 0.02, 0.01, 0.003), 'glow', 0, -0.09, 0.07);
        k.add('th' + sd, box(0.165, 0.2, 0.19, 0.02, 1.12, 1.12), 'white', s * 0.012, -0.16, 0.002); k.add('th' + sd, box(0.1, 0.05, 0.022, 0.005), 'orange', s * 0.012, -0.09, -0.106); k.add('sh' + sd, box(0.12, 0.1, 0.07, 0.016, 0.8, 0.7), 'blue', 0, 0.012, -0.046); k.add('sh' + sd, box(0.128, 0.26, 0.14, 0.02, 0.92, 0.86), 'white', 0, -0.2, 0.004); k.add('sh' + sd, box(0.05, 0.2, 0.026, 0.008), 'grey', 0, -0.19, -0.072); k.add('sh' + sd, box(0.07, 0.11, 0.055, 0.012, 1.1, 1.1), 'grey', 0, -0.17, 0.088); k.add('sh' + sd, body([[0, 0.02], [0.02, 0.025]], 10), 'dark', 0, -0.24, 0.09); k.add('sh' + sd, ball(0.018, 0.006, 0.018, 10, 4), 'jet', 0, -0.236, 0.09); });
      // 背包：兩支推進器
      k.add('torso', box(0.24, 0.24, 0.1, 0.018, 0.85, 0.8), 'grey', 0, 0.11, 0.19); k.both((sd, s) => { k.add('torso', body([[-0.17, 0.048], [-0.15, 0.05], [-0.08, 0.036], [-0.04, 0.05], [0.16, 0.05], [0.2, 0.03]], 14), 'white', s * 0.085, 0.13, 0.23, 0.12, 0, 0); k.add('torso', band(0.053, 0.053, 0.018, 0.005, 16), 'orange', s * 0.085, 0.2, 0.238, 0.12, 0, 0); k.add('torso', ball(0.041, 0.016, 0.041, 14, 5), 'jet', s * 0.085, -0.035, 0.212, 0.12, 0, 0); k.add('torso', prism([[0, 0], [0.1, 0.09], [0.12, 0.2], [0.09, 0.2], [0, 0.09]], 0.014, 0.004), 'blue', s * 0.12, 0.14, 0.21, 0, -0.5 * s, 0, s, 1, 1); });
    },
  },
  // 冥府使者：骷髏面具、破斗篷、胸前肋骨、背著鐮刃
  reaper: {
    wear: 0.8, back: 0.19, cape: { slot: 'cloak', c: 8, r: 11, w0: 0.36, w1: 0.82, len: 1.16, tat: 0.62, seed: 7, line: 0x1d4a44, at: capeAt(0.36, 0.268, 0.122) },
    pal: { ...BASE, arm: cl(0x363a46), torso: cl(0x2d303a), leg: cl(0x32353f), glove: le(0x23242b), boot: le(0x2c2a30), cloak: cl(0x434656, 0.92), hood: cl(0x4b4f60, 0.92), bone: bo(0xe2d8bf), bone2: bo(0xb8a98a), sock: ru(0x0a0b0d, 0.9), eye: gl(0x3dffc0, 1), soul: gl(0x3dffc0, 0.45, 1), chain: me(0x8a8f98, 0.34), blade: me(0xaeb8c0, 0.18), belt: le(0x3a2f28), face: ru(0x101114, 0.9) },
    make(k) {
      suit(k, { hand: { back: 'bone', knuckle: 'bone' } }); k.add('torso', plate((u, v) => { const t = -1.4 + 2.8 * u; return [0.178 * Math.sin(t), 0.22 - 0.25 * v, -0.126 * Math.cos(t) - 0.004]; }, 12, 4, 0.006, { ref: [0, 0.1, 0] }), 'face'); k.add('torso', tube(curve([[0, 0.2, -0.134], [0, 0.1, -0.152], [0, 0.0, -0.142]], 8), 0.013, 7, 0.6), 'bone'); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.add('torso', horn([[s * 0.008, 0.19 - i * 0.04, -0.142], [s * 0.09, 0.2 - i * 0.043, -0.156 + i * 0.003], [s * 0.165, 0.17 - i * 0.045, -0.09], [s * 0.185, 0.14 - i * 0.045, -0.01]], 0.0135, 10, 7), 'bone'); k.add('torso', ball(0.03, 0.036, 0.014, 12, 8), 'soul', 0, 0.115, -0.128);
      for (let i = 0; i < 4; i++) k.add('spine', ball(0.024, 0.017, 0.018, 8, 6), 'bone2', 0, 0.17 - i * 0.042, -0.11); belt(k, 'belt', null, 0.05); k.add('pelvis', ball(0.03, 0.034, 0.026, 10, 8), 'bone', 0, 0.08, -0.132); for (const s of [-1, 1]) k.add('pelvis', ball(0.008, 0.009, 0.006, 6, 5), 'sock', s * 0.012, 0.084, -0.156);
      const chain = (b, P, n) => { const c = curve(P, n); c.forEach((p, i) => k.add(b, tube(Array.from({ length: 9 }, (_, j) => { const a = (j / 8) * 2 * PI; return [0.008 * Math.sin(a), 0.013 * Math.cos(a), 0]; }), 0.0032, 4), 'chain', p[0], p[1], p[2], 0, i % 2 ? HP : 0, 1.2)); }; chain('pelvis', [[-0.15, 0.06, -0.06], [-0.09, -0.02, -0.15], [0.02, -0.01, -0.165], [0.14, 0.06, -0.07]], 14); chain('torso', [[0.15, 0.2, -0.09], [0.06, 0.06, -0.178], [-0.08, 0.0, -0.17], [-0.17, 0.02, -0.07]], 16);
      // 破爛的長袍下襬
      const rag = (b, w, h, z, ry, q) => k.add(b, plate((u, v) => { const j = 0.5 + 0.5 * Math.sin(u * 23 + q * 7) * Math.sin(u * 9 + q); return [(u - 0.5) * (w + 0.05 * v), 0.02 - h * v * (0.68 + 0.32 * (v > 0.99 ? j : 1)), -0.014 - 0.02 * v + 0.012 * Math.sin(u * 14 + q) * v + 0.03 * (Math.abs(u - 0.5) * 2) ** 2]; }, 12, 5, 0.005, { ref: [0, -h / 2, 0.3] }), 'cloak', 0, 0, z, 0, ry, 0); rag('kB', 0.27, 0.6, 0, PI, 1); rag('kR', 0.2, 0.56, 0, -HP, 2); rag('kL', 0.2, 0.52, 0, HP, 3); k.both((sd, s) => rag('kF', 0.1, 0.46, 0, s * 0.35, 4 + s));
      // 骷髏面具
      k.add('head', body([[0.05, 0.062, 0.084, 0, -0.014, 2.4], [0.085, 0.074, 0.1, 0, -0.012, 2.4], [0.12, 0.079, 0.106, 0, -0.006, 2.3], [0.16, 0.086, 0.11, 0, 0, 2.2], [0.2, 0.084, 0.108, 0, 0.004], [0.238, 0.06, 0.08, 0, 0.008], [0.258, 0.022, 0.03, 0, 0.01]], 18), 'bone'); k.add('head', plate((u, v) => { const t = -1.2 + 2.4 * u; return [0.066 * Math.sin(t) * (1 - 0.18 * v), 0.052 - 0.06 * v, -0.108 * Math.cos(t) * (1 - 0.08 * v) + 0.004]; }, 12, 4, 0.012, { ref: [0, 0.02, 0] }), 'bone');
      k.both((sd, s) => { k.add('head', ball(0.025, 0.023, 0.018, 12, 8), 'sock', s * 0.034, 0.132, -0.1, 0, -s * 0.25, s * 0.2); k.add('head', ball(0.0125, 0.0115, 0.008, 10, 6), 'eye', s * 0.034, 0.131, -0.1165, 0, -s * 0.25, 0); k.add('head', tube(curve([[s * 0.01, 0.158, -0.118], [s * 0.04, 0.164, -0.11], [s * 0.068, 0.148, -0.082]], 7), 0.0088, 6), 'bone'); k.add('head', tube(curve([[s * 0.044, 0.098, -0.106], [s * 0.066, 0.1, -0.086], [s * 0.078, 0.108, -0.04]], 6), 0.009, 6), 'bone'); k.add('head', ball(0.014, 0.02, 0.01, 8, 6), 'sock', s * 0.058, 0.066, -0.088, 0, -s * 0.6, 0); });
      k.add('head', prism([[0, 0.02], [0.012, -0.008], [0.004, -0.012], [0, -0.006], [-0.004, -0.012], [-0.012, -0.008]], 0.02, 0.002), 'sock', 0, 0.094, -0.11); for (let i = 0; i < 7; i++) { const t = -0.6 + i * 0.2; for (const [y, h] of [[0.062, 0.018], [0.043, 0.016]]) k.add('head', box(0.011, h, 0.01, 0.003), 'bone', 0.062 * Math.sin(t), y, -0.104 * Math.cos(t) - 0.004, 0, -t, 0); }
      // 深帽兜 + 披肩
      hood(k, 'hood', { beak: 0.055, front: -0.15, back: 0.185, w: 1.1, top: 0.012, wob: 0.004, pull: 0.06 }); k.add('head', horn([[0, 0.2, 0.14], [0, 0.15, 0.2], [0.012, 0.04, 0.225]], 0.045, 7, 9), 'hood');
      k.add('torso', plate((u, v) => { const a = u * 2 * PI, r = 0.09 + 0.135 * v ** 0.85, j = v > 0.99 ? 0.028 * Math.sin(a * 11) * Math.sin(a * 4 + 1) : 0; return [r * 1.12 * Math.sin(a), 0.335 - 0.125 * v - j, -r * 0.84 * Math.cos(a) + 0.006]; }, 34, 5, 0.01, { wrap: true, ref: [0, 0.18, 0] }), 'hood');
      k.both((sd, s) => { k.add('sp' + sd, shell(0.1, 0.09, 0.1, -PI, PI, 0, 0.46, 0.012, 16, 5, null, { wrap: true }), 'bone', s * 0.02, 0.014, 0, 0, 0, -s * 0.45); for (let i = 0; i < 3; i++) k.add('sp' + sd, horn([[s * 0.05, 0.07 - i * 0.02, (i - 1) * 0.05], [s * 0.085, 0.1 - i * 0.02, (i - 1) * 0.06], [s * 0.1, 0.145 - i * 0.025, (i - 1) * 0.065]], 0.015, 6, 7), 'bone2'); k.add('ua' + sd, body([[0.02, 0.07], [-0.08, 0.074], [-0.2, 0.074], [-0.26, 0.082]], 14), 'cloak'); for (const x of [-0.016, 0.016]) k.add('fa' + sd, body([[-0.035, 0.012], [-0.05, 0.008], [-0.13, 0.0065], [-0.19, 0.008], [-0.205, 0.011]], 8), 'bone', x, 0, 0.05); k.add('fa' + sd, wrapP(0.052, 0.055, 0.04, 0.043, 0.18, PI - 1.8, PI + 1.8, 0.006, 12, 3), 'dark', 0, -0.03, 0); knee(k, sd, 'bone'); greave(k, sd, 'bone2', { keel: 0.012 }); });
      // 背上的鐮刃
      k.add('torso', tube([[0, -0.32, 0], [0, 0.42, 0]], 0.012, 8), 'belt', -0.02, 0.05, 0.172, 0, 0, 0.62); { const L = []; for (let i = 0; i <= 9; i++) { const t = i / 9; L.push([0.02 + 0.3 * t, 0.05 + 0.065 * Math.sin(t * PI * 0.75) - 0.15 * t * t]); } for (let i = 8; i >= 0; i--) { const t = i / 9; L.push([0.02 + 0.3 * t, -0.012 + 0.052 * Math.sin(t * PI * 0.8) - 0.135 * t * t]); } k.add('torso', prism(L, 0.01, 0.004), 'blade', -0.265, 0.36, 0.172, 0, 0, 0.1); }
    },
  },
  // 龍騎士：翠綠龍鱗、龍首盔、爪痕披風
  dragon: {
    wear: 0.5, back: 0.2, cape: { slot: 'cape', c: 7, r: 10, w0: 0.32, w1: 0.68, len: 1.04, tat: 0.12, trim: 0xe0a83c, line: 0x0f4038, emblem: 3, seed: 5, at: capeAt() },
    pal: { ...BASE, arm: sc(0x2c8a70), torso: sc(0x277a64, 1), leg: sc(0x256e5c), glove: le(0x23322c), boot: le(0x2c3a33), scaleB: sc(0x36a383, 1), plate: pa(0x1d4f44, 0.55, 0.3), gold: [K.METAL, 0xe6a93c, 1, 0.26], eng: en(0xcf9434), spike: bo(0xe4d6b0), horn: bo(0xd6c49a), cape: cl(0x9a1722, 0.75), belt: le(0x4a2c18), eye: gl(0xffa818, 1), gem: vi(0xff8a1a, 0.8, 0.05), face: ru(0x13201b) },
    make(k) {
      suit(k, { hand: { claw: 'spike', back: 'eng' }, bt: { cap: 'eng', lace: 0 } }); breast(k, 'plate', { keel: 0.02, pec: 0.012, neck: 0.05 }); backplate(k, 'plate'); lames(k, 'spine', 'eng', 3, { y: 0.185, trim: null, tilt: 0.014 });
      k.both((sd, s) => { k.add('torso', prism([[0.01, -0.09], [0.04, -0.02], [0.11, 0.05], [0.15, 0.085], [0.1, 0.075], [0.035, 0.035], [0.01, 0.0]], 0.01, 0.003), 'gold', 0, 0.13, -0.158, 0, -s * 0.3, 0, s, 1, 1); }); k.add('torso', prism([[0, 0.034], [0.022, 0], [0, -0.04], [-0.022, 0]], 0.022, 0.006), 'gem', 0, 0.12, -0.17);
      belt(k, 'belt', 'gold', 0.05); skirt(k, 'scaleB', 1, { w: 0.18, h: 0.24, flare: 0, trim: 'gold' }); skirt(k, 'plate', 1, { w: 0.15, h: 0.13, trim: 'gold', z: 0.016 }); collar(k, 'eng', { h: 0.075, x0: 0.112, z0: 0.11 });
      // 龍首：上顎當面罩伸出來，眼睛在眉骨下面，後掠的角
      k.add('head', body([[0.02, 0.07, 0.09, 0, 0.01], [0.08, 0.086, 0.106, 0, 0.004], [0.15, 0.096, 0.12, 0, 0.004], [0.2, 0.092, 0.118, 0, 0.008], [0.24, 0.066, 0.088, 0, 0.014], [0.262, 0.026, 0.036, 0, 0.018]], 20), 'scaleB'); k.add('head', plate((u, v) => { const t = -1 + 2 * u, L = v, w = 0.086 - 0.036 * L, y = 0.196 - 0.05 * L - 0.012 * L * L + (0.004 + 0.012 * (1 - L)) * (1 - t * t) * 1.6; return [w * t, y - 0.05 * t * t * (1 - 0.35 * L), -0.075 - 0.112 * L + 0.02 * t * t * L]; }, 10, 7, 0.012, { ref: [0, 0.08, -0.05] }), 'plate'); jaw(k, 'plate', null);
      k.both((sd, s) => { k.add('head', prism([[0, 0], [0.05, 0.02], [0.056, 0.006], [0.018, -0.014]], 0.012, 0.002), 'eye', s * 0.024, 0.13, -0.106, 0, -s * 0.5, 0, s, 1, 1); k.add('head', horn([[s * 0.018, 0.176, -0.12], [s * 0.05, 0.176, -0.112], [s * 0.088, 0.196, -0.06], [s * 0.11, 0.22, 0.01]], 0.014, 8, 7), 'gold');
        k.add('head', horn([[s * 0.06, 0.225, 0.0], [s * 0.095, 0.275, 0.06], [s * 0.105, 0.29, 0.15], [s * 0.085, 0.335, 0.235]], 0.03, 12, 10), 'horn'); k.add('head', horn([[s * 0.088, 0.16, 0.03], [s * 0.125, 0.165, 0.08], [s * 0.13, 0.19, 0.145]], 0.018, 8, 8), 'horn'); k.add('head', horn([[s * 0.084, 0.09, 0.03], [s * 0.115, 0.075, 0.065], [s * 0.12, 0.08, 0.11]], 0.013, 6, 7), 'horn'); k.add('head', stud(0.007), 'dark', s * 0.016, 0.142, -0.186, -0.9, 0, 0); for (let i = 0; i < 4; i++) k.add('head', spikeG(0.024 - i * 0.002, 0.0062), 'spike', s * (0.044 - (3 - i) * 0.007 + 0.006), 0.112 + i * 0.001, -0.165 + i * 0.019, PI, 0, 0); for (let i = 0; i < 3; i++) k.add('head', spikeG(0.02, 0.006), 'spike', s * (0.02 + i * 0.016), 0.062 + i * 0.008, -0.12 + i * 0.009, 0, 0, 0); });
      for (let i = 0; i < 6; i++) { const a = -0.35 + i * 0.36; k.add('head', prism([[-0.02, 0], [0.018, 0], [0.026, 0.042 - Math.abs(i - 2) * 0.006]], 0.008, 0.002), 'gold', 0, 0.15 + 0.112 * Math.cos(a), 0.008 + 0.118 * Math.sin(a), 0, -HP, 0, 1, 1, 1); }
      k.both((sd, s) => { pauldron(k, sd, s, 'plate', { r: 0.108, n: 3, trim: 'gold', spike: 0 }); for (let i = 0; i < 3; i++) k.add('sp' + sd, horn([[s * (0.03 + i * 0.03), 0.09 - i * 0.025, 0], [s * (0.065 + i * 0.03), 0.125 - i * 0.025, 0.006], [s * (0.085 + i * 0.04), 0.175 - i * 0.045, 0.02]], 0.019 - i * 0.002, 7, 8), 'spike'); vambrace(k, sd, s, 'plate', { trim: 'gold' }); for (let i = 0; i < 3; i++) k.add('fa' + sd, prism([[0, 0.016], [0.045 - i * 0.006, 0.026], [0, -0.016]], 0.008, 0.002), 'spike', 0, -0.06 - i * 0.045, 0.054 - i * 0.004, 0, -HP, 0); knee(k, sd, 'eng', { r: 1.06 }); k.add('sh' + sd, horn([[0, 0.02, -0.076], [0, 0.045, -0.1], [0, 0.085, -0.108]], 0.014, 5, 7), 'spike'); greave(k, sd, 'plate', { trim: 'gold', keel: 0.014 }); cuisse(k, sd, s, 'plate', { trim: 'gold', h: 0.17 }); for (let i = -1; i <= 1; i++) k.add('ft' + sd, horn([[i * 0.026, -0.052, -0.165], [i * 0.029, -0.046, -0.195], [i * 0.031, -0.072, -0.216]], 0.012, 5, 6), 'spike'); });
      cloakClasp(k, 'gold');
    },
  },
  // 極光騎士：冰晶裝甲、流動的極光、水晶冠
  aurora: {
    wear: 0.15, back: 0.19, cape: { slot: 'cape', c: 7, r: 10, w0: 0.32, w1: 0.68, len: 1.04, trim: 0x8affe8, glow: true, line: 0x35608c, emblem: 4, seed: 6, at: capeAt() },
    pal: { ...BASE, arm: cl(0x4f7096, 0.6), torso: cl(0x456488, 0.6), leg: cl(0x4a698e, 0.62), glove: le(0x5d7690, 0.45), boot: pa(0xdbeaf4, 0.4, 0.2), sole: ru(0x4a5c6c), ice: au(0x9cc8e6), silver: pa(0xb4cfe4, 0.6, 0.2), chrome: me(0xe2eef8, 0.14), crys: au(0x8fd4ff), glow: gl(0x7afff0, 0.65, 1), eye: gl(0x9afff4, 1), cape: au(0x4a78b0), belt: pa(0x8fb0cc, 0.6, 0.25), face: ru(0x24364a) },
    make(k) {
      const cry = (h, r) => body([[-h * 0.12, r * 0.6], [h * 0.16, r], [h * 0.62, r * 0.7], [h, 0.0008]], 6);
      suit(k, { bt: { lace: 0, cap: 'ice' }, hand: { back: 'ice', knuckle: 'chrome' } }); breast(k, 'silver', { keel: 0.022, pec: 0.01 }); backplate(k, 'silver'); lames(k, 'spine', 'ice', 3, { y: 0.185 }); collar(k, 'ice', { h: 0.085, x0: 0.118, z0: 0.116 });
      k.both((sd, s) => { k.add('torso', prism([[0.012, -0.07], [0.055, -0.01], [0.12, 0.05], [0.14, 0.09], [0.07, 0.06], [0.012, 0.0]], 0.012, 0.005), 'ice', 0, 0.12, -0.158, 0, -s * 0.3, 0, s, 1, 1); k.add('torso', tube(curve([[s * 0.022, 0.03, -0.178], [s * 0.06, 0.1, -0.172], [s * 0.13, 0.175, -0.118]], 9), 0.0045, 5), 'glow'); }); k.add('torso', cry(0.075, 0.021), 'crys', 0, 0.09, -0.17, -0.12, 0, 0); k.add('torso', cry(0.05, 0.018), 'crys', 0, 0.098, -0.172, PI, 0, 0);
      belt(k, 'belt', 'chrome', 0.045); skirt(k, 'silver', 2, { w: 0.165, h: 0.12, step: 0.085, trim: 'glow' });
      // 頭盔：尖面罩、十字光縫、水晶冠
      k.add('head', body([[-0.01, 0.06, 0.076, 0, -0.006, 2.3], [0.03, 0.082, 0.106, 0, -0.006, 2.3], [0.09, 0.093, 0.118, 0, -0.004, 2.2], [0.15, 0.098, 0.121, 0, 0, 2.1], [0.2, 0.09, 0.112, 0, 0.004], [0.24, 0.064, 0.082, 0, 0.008], [0.266, 0.02, 0.026, 0, 0.01]], 20), 'silver'); k.add('head', plate((u, v) => { const t = -1.15 + 2.3 * u, y = 0.214 - 0.205 * v, c = Math.exp(-((t / 0.34) ** 2)); return [0.1 * (1 - 0.22 * v * v) * Math.sin(t), y, -(0.122 + 0.034 * c * Math.sin((v * 0.85 + 0.1) * PI)) * (1 - 0.1 * v * v) * Math.cos(t)]; }, 16, 10, 0.009, { ref: [0, 0.1, 0] }), 'ice');
      k.both((sd, s) => { k.add('head', prism([[0.004, -0.005], [0.066, 0.006], [0.072, 0.014], [0.004, 0.007]], 0.014, 0.002), 'eye', 0, 0.138, -0.146, 0, -s * 0.52, 0, s, 1, 1); k.add('head', cry(0.1, 0.017), 'crys', s * 0.09, 0.17, 0.0, -0.1, 0, -s * 0.5); k.add('head', cry(0.075, 0.014), 'crys', s * 0.094, 0.14, 0.03, 0.5, 0, -s * 0.85); }); k.add('head', box(0.007, 0.09, 0.012, 0.002), 'eye', 0, 0.1, -0.157, 0.08, 0, 0);
      for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; k.add('head', cry(0.115 - Math.abs(i - 3) * 0.018, 0.0165 - Math.abs(i - 3) * 0.0012), 'crys', 0.088 * Math.sin(a), 0.205, -0.106 * Math.cos(a), 0.16 * Math.cos(a), 0, -0.3 * Math.sin(a)); } k.add('head', band(0.1, 0.123, 0.016, 0.008, 22), 'chrome', 0, 0.2, 0.002);
      k.both((sd, s) => { pauldron(k, sd, s, 'silver', { r: 0.104, n: 2, trim: 'chrome' }); for (const [x, y, z, h, rz, rx] of [[0.03, 0.088, 0, 0.13, 0.22, 0], [0.064, 0.07, 0.034, 0.1, 0.55, 0.3], [0.064, 0.07, -0.034, 0.09, 0.55, -0.3], [0.09, 0.044, 0, 0.09, 0.95, 0]]) k.add('sp' + sd, cry(h, h * 0.17), 'crys', s * x, y, z, rx, 0, -s * rz); vambrace(k, sd, s, 'ice', { trim: 'chrome' }); k.add('fa' + sd, cry(0.1, 0.015), 'crys', 0, -0.06, 0.062, 0.55, 0, 0); knee(k, sd, 'ice'); greave(k, sd, 'silver', { trim: 'chrome', keel: 0.014 }); k.add('sh' + sd, tube([[0, -0.08, -0.087], [0, -0.28, -0.071]], 0.004, 5), 'glow'); cuisse(k, sd, s, 'silver', { trim: 'chrome' }); });
      cloakClasp(k, 'chrome');
    },
  },
  // 狐面劍客：白狐面具、羽織、注連繩、三條尾巴
  fox: {
    wear: 0.3, back: 0.2,
    pal: { ...BASE, arm: cl(0xefe8da, 0.8), torso: cl(0xe6dccb, 0.8), leg: cl(0x8e1c28, 0.8), glove: le(0x2c2226), boot: le(0x2f2326), haori: cl(0xb51f2e, 0.78), trim: cl(0xf2ead8, 0.8), mask: pa(0xf6f1e6, 0.05, 0.2), red: pa(0xd01c28, 0.1, 0.25), gold: [K.METAL, 0xf0b440, 1, 0.24], ear: fu(0xf3ece0), earIn: fu(0xd8505a), hair: fu(0x35303a), rope: cl(0xe8d49a, 0.9), paper: pa(0xfffaf0, 0, 0.6), tail: fu(0xf4ede2), tip: fu(0xd83a40), eye: gl(0xffc23a, 0.9), wood: pa(0xb51f2e, 0.2, 0.2), belt: cl(0x2a2230), face: ru(0x2a2226) },
    make(k) {
      suit(k, { bt: { lace: 0 } });
      // 羽織：敞開的外套 + 白襟、寬袖
      for (const s of [-1, 1]) { k.add('torso', plate((u, v) => { const t = s * (0.2 + 2.94 * u), q = Math.sin(Math.min(1, v * 1.2 + 0.2) * PI * 0.55); return [(0.152 + 0.05 * q) * Math.sin(t), 0.25 - 0.3 * v, -(0.11 + 0.034 * q) * Math.cos(t) - 0.003]; }, 16, 6, 0.01, { ref: [0, 0.1, 0] }), 'haori'); k.add('torso', plate((u, v) => { const t = s * (0.1 + 0.24 * u + 0.2 * (1 - v) * (1 - v)); return [0.2 * Math.sin(t) * (0.8 + 0.2 * v), 0.262 - 0.31 * v, -(0.128 + 0.03 * Math.sin(Math.min(1, v * 1.3 + 0.1) * PI * 0.55)) * Math.cos(t) - 0.004]; }, 2, 7, 0.012, { ref: [0, 0.1, 0] }), 'trim'); }
      k.add('torso', wrapP(0.096, 0.1, 0.082, 0.088, 0.05, 0.5, 2 * PI - 0.5, 0.012, 16, 2), 'trim', 0, 0.312, 0.004); skirt(k, 'haori', 1, { w: 0.19, h: 0.36, flare: 0, trim: 'trim' }); k.add('spine', band(0.168, 0.13, 0.1, 0.012, 18, 0.166, 0.13), 'belt', 0, 0.04, 0);
      // 注連繩 + 紙垂 + 鈴鐺
      for (const q of [0, PI]) k.add('pelvis', tube(Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * 2 * PI, w = a * 11 + q; return [(0.172 + 0.011 * Math.cos(w)) * Math.sin(a), 0.105 + 0.011 * Math.sin(w), -(0.136 + 0.011 * Math.cos(w)) * Math.cos(a)]; }), 0.0135, 6), 'rope', 0, 0, 0.003); for (const x of [-0.1, 0.1]) for (let i = 0; i < 3; i++) k.add('kF', slab(0.026, 0.04, 0.003), 'paper', x + (i % 2 ? 0.013 : -0.013), 0.02 - i * 0.036, -0.034, 0.1, 0, i % 2 ? 0.35 : -0.35); k.add('pelvis', ball(0.024, 0.024, 0.024, 12, 8), 'gold', 0, 0.075, -0.158); k.add('pelvis', slab(0.03, 0.004, 0.05), 'dark', 0, 0.066, -0.16);
      k.add('torso', prism(Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * 2 * PI, r = 0.052 * (0.82 + 0.18 * Math.abs(Math.cos(a * 2.5))); return [r * Math.sin(a), r * Math.cos(a)]; }), 0.008, 0.002), 'trim', 0, 0.12, 0.153);
      // 狐面：尖吻、上揚的眼、紅色紋路
      k.add('head', body([[0.05, 0.075, 0.095, 0, 0.01], [0.12, 0.086, 0.106, 0, 0.012], [0.19, 0.088, 0.108, 0, 0.012], [0.235, 0.066, 0.084, 0, 0.014], [0.264, 0.024, 0.03, 0, 0.014]], 18), 'hair'); k.add('head', plate((u, v) => { const t = -1.12 + 2.24 * u, y = 0.222 - 0.21 * v, c = Math.exp(-((t / 0.27) ** 2)), sn = Math.exp(-(((v - 0.66) / 0.17) ** 2)), ch = Math.exp(-(((Math.abs(t) - 0.62) / 0.26) ** 2)) * Math.exp(-(((v - 0.52) / 0.2) ** 2)); return [0.095 * (1 - 0.42 * v ** 2.2) * Math.sin(t) * (1 + 0.06 * ch), y, -(0.112 + 0.052 * c * sn + 0.008 * ch) * (1 - 0.06 * v * v) * Math.cos(t)]; }, 22, 14, 0.009, { ref: [0, 0.1, 0] }), 'mask');
      k.both((sd, s) => { k.add('head', prism([[0, 0], [0.02, 0.012], [0.046, 0.028], [0.034, 0.008], [0.014, -0.006]], 0.007, 0.001), 'eye', s * 0.019, 0.127, -0.114, 0, -s * 0.5, 0, s, 1, 1); k.add('head', prism([[-0.004, 0.006], [0.016, 0.02], [0.054, 0.04], [0.048, 0.03], [0.014, 0.01]], 0.007, 0.001), 'red', s * 0.019, 0.132, -0.1155, 0, -s * 0.5, 0, s, 1, 1); for (let i = 0; i < 2; i++) k.add('head', prism([[0, 0], [0.034, 0.012 - i * 0.012], [0.03, 0.003 - i * 0.01]], 0.007, 0.001), 'red', s * 0.045, 0.086 - i * 0.014, -0.107 + i * 0.002, 0, -s * 0.72, 0, s, 1, 1);
        const E = [[-0.034, 0], [0.034, 0], [0.012, 0.1], [0.004, 0.112]]; k.add('head', prism(E, 0.03, 0.01), 'ear', s * 0.058, 0.215, -0.02, 0, -s * 0.3, -s * 0.3, s, 1, 1); k.add('head', prism(E.map(([x, y]) => [x * 0.58, 0.012 + y * 0.72]), 0.012, 0.004), 'earIn', s * 0.055, 0.215, -0.034, 0, -s * 0.3, -s * 0.3, s, 1, 1); k.add('head', tube(curve([[s * 0.088, 0.14, -0.03], [s * 0.1, 0.06, -0.012], [s * 0.098, -0.02, 0.0]], 7), [0.004, 0.0045, 0.005, 0.0055, 0.006, 0.007, 0.004], 6), 'red'); });
      k.add('head', prism([[0, 0.024], [0.012, 0.008], [0.007, -0.012], [0, -0.02], [-0.007, -0.012], [-0.012, 0.008]], 0.008, 0.002), 'red', 0, 0.192, -0.116, 0.1, 0, 0); k.add('head', ball(0.0085, 0.006, 0.006, 8, 5), 'dark', 0, 0.093, -0.165); k.add('head', horn([[0, 0.2, 0.11], [0, 0.22, 0.17], [0.01, 0.12, 0.215], [0, -0.06, 0.2], [0.012, -0.2, 0.215]], 0.042, 14, 9), 'hair'); k.add('head', band(0.034, 0.034, 0.022, 0.006, 12), 'gold', 0, 0.208, 0.14, 1.2, 0, 0);
      k.both((sd, s) => { k.add('sp' + sd, shell(0.094, 0.08, 0.098, -PI, PI, 0, 0.52, 0.01, 16, 5, null, { wrap: true }), 'haori', s * 0.012, 0.01, 0, 0, 0, -s * 0.35); k.add('ua' + sd, body([[0.02, 0.074], [-0.1, 0.076], [-0.2, 0.074], [-0.31, 0.078]], 14), 'haori'); k.add('fa' + sd, plate((u, v) => { const a = u * 2 * PI, r = 0.066 + 0.026 * v; return [r * Math.sin(a), 0.035 - 0.225 * v, -(r + 0.008) * Math.cos(a) + 0.03 * v * Math.max(0, -Math.cos(a))]; }, 16, 4, 0.008, { wrap: true, ref: [0, -0.1, 0] }), 'haori'); k.add('fa' + sd, plate((u, v) => { const a = u * 2 * PI; return [0.0945 * Math.sin(a), -0.172 - 0.022 * v, -(0.1025) * Math.cos(a) + 0.03 * Math.max(0, -Math.cos(a))]; }, 16, 1, 0.012, { wrap: true, ref: [0, -0.18, 0] }), 'trim'); for (let i = 0; i < 4; i++) k.add('sh' + sd, band(0.06 - i * 0.004, 0.066 - i * 0.004, 0.03, 0.005, 12), 'trim', 0, -0.12 - i * 0.045, 0.01, 0.06, 0, 0.05); });
      for (const [a, l, w] of [[-0.62, 0.58, 0], [0, 0.66, 1], [0.62, 0.58, 2]]) { const P = curve([[0, 0, 0], [Math.sin(a) * 0.1, -0.05, 0.14], [Math.sin(a) * 0.26, 0.02 + 0.03 * w, 0.32], [Math.sin(a) * 0.36, 0.2, l * 0.72], [Math.sin(a) * 0.35, 0.38, l * 0.74]], 13); const R = P.map((_, i) => 0.014 + 0.062 * Math.sin(Math.min(1, (i / 12) * 1.02) * PI) ** 0.8 * (0.55 + 0.45 * (i / 12))); k.add('kB', tube(P.slice(0, 10), R.slice(0, 10), 10), 'tail', 0, 0.02, 0.0); k.add('kB', tube(P.slice(9), R.slice(9).map((r, i, A) => (i === A.length - 1 ? 0.001 : r)), 10), 'tip', 0, 0.02, 0.0); }
      sheath(k, 'pelvis', -0.18, 0.09, -0.08, -1.9, 0, 0, 0.56, 'wood', 'trim', 'gold');
    },
  },
  // 星塵太空人：白色厚太空衣、金色面鏡、維生背包
  astro: {
    wear: 0.35, back: 0.34,
    pal: { ...BASE, arm: cl(0xe9ebee, 0.75), torso: cl(0xe2e5e9, 0.75), leg: cl(0xe4e7ea, 0.75), glove: ru(0x5b6470, 0.6), boot: ru(0x707a86, 0.6), sole: ru(0x3a4048), white: pa(0xf2f4f6, 0.1, 0.32), grey: pa(0x8c96a3, 0.4, 0.4), orange: cl(0xff6a1c, 0.75), orangeP: pa(0xff6a1c, 0.1, 0.35), ring: me(0xb9c2cc, 0.24), visor: [K.VISOR, 0xffb43a, 0.10, 0.05], gold: [K.METAL, 0xffb63e, 1, 0.09], hose: ru(0x3d4650, 0.55), g1: gl(0x3dff8a, 0.6), g2: gl(0xff4a3a, 0.6), g3: gl(0x4ab8ff, 0.7), belt: ru(0x5a636e), blue: pa(0x2350a0, 0.2, 0.35), face: ru(0x20242a) },
    make(k) {
      suit(k, { bt: { lace: 0, w: 1.25, cap: 'boot' }, hand: { back: 'white', knuckle: 'orangeP' } });
      k.add('torso', body([[-0.05, 0.168, 0.138, 0, 0, 2.5], [0.03, 0.194, 0.15, 0, -0.004, 2.7], [0.12, 0.208, 0.156, 0, -0.006, 2.8], [0.2, 0.198, 0.142, 0, 0, 2.6], [0.25, 0.15, 0.122, 0, 0, 2.3], [0.275, 0.12, 0.112]], 22), 'white'); for (let i = 0; i < 4; i++) k.add('spine', tube(Array.from({ length: 21 }, (_, j) => { const a = (j / 20) * 2 * PI; return [0.156 * Math.sin(a), 0, -0.124 * Math.cos(a)]; }), 0.022, 8), 'arm', 0, 0.165 - i * 0.042, 0); k.add('pelvis', body([[-0.1, 0.13, 0.12], [-0.04, 0.176, 0.142], [0.04, 0.178, 0.14], [0.1, 0.16, 0.126]], 18), 'arm'); k.add('pelvis', band(0.176, 0.14, 0.03, 0.01, 20), 'ring', 0, 0.09, 0.002);
      // 頭盔：圓頂、金色面鏡、側燈
      k.add('torso', band(0.122, 0.122, 0.036, 0.014, 24), 'ring', 0, 0.29, -0.004); k.add('head', ball(0.137, 0.143, 0.144, 26, 16), 'white', 0, 0.142, -0.004); k.add('head', plate((u, v) => { const a = -1.12 + 2.24 * u, f = (0.27 + 0.42 * v) * PI; return [0.142 * Math.sin(a) * Math.sin(f), 0.147 * Math.cos(f), -0.151 * Math.cos(a) * Math.sin(f)]; }, 18, 9, 0.006), 'gold', 0, 0.142, -0.004); { const R = []; for (let i = 0; i <= 28; i++) { const t = (i / 28) * 2 * PI, a = 1.14 * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** 0.55, f = (0.48 - 0.215 * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.55) * PI; R.push([0.143 * Math.sin(a) * Math.sin(f), 0.148 * Math.cos(f), -0.151 * Math.cos(a) * Math.sin(f)]); } k.add('head', tube(R, 0.009, 7), 'grey', 0, 0.142, -0.004); }
      k.both((sd, s) => { k.add('head', body([[-0.01, 0.036], [0.012, 0.038], [0.02, 0.028]], 14), 'grey', s * 0.134, 0.14, 0.01, 0, 0, -s * HP); k.add('head', box(0.03, 0.04, 0.06, 0.008), 'orangeP', s * 0.14, 0.2, -0.03, 0.2, 0, s * 0.25); k.add('head', ball(0.012, 0.014, 0.006, 8, 5), 'g3', s * 0.143, 0.2, -0.064); }); k.add('head', plate((u, v) => { const b = (0.03 + 0.5 * v) * PI; return [(u - 0.5) * 0.05, 0.146 * Math.cos(b), 0.148 * Math.sin(b)]; }, 2, 8, 0.004), 'orangeP', 0, 0.142, -0.004);
      // 胸前控制盒、管線
      k.add('torso', box(0.17, 0.1, 0.05, 0.012, 0.92, 0.8), 'grey', 0, 0.09, -0.168); k.add('torso', box(0.06, 0.036, 0.01, 0.003), 'g3', -0.036, 0.104, -0.19); ['g1', 'g2', 'g1'].forEach((c, i) => k.add('torso', ball(0.008, 0.008, 0.005, 8, 5), c, 0.02 + i * 0.022, 0.112, -0.19)); for (let i = 0; i < 3; i++) k.add('torso', box(0.014, 0.02, 0.012, 0.003), i === 1 ? 'orangeP' : 'white', 0.02 + i * 0.022, 0.08, -0.194); k.both((sd, s) => { k.add('torso', tube(curve([[s * 0.06, 0.05, -0.188], [s * 0.15, 0.0, -0.2], [s * 0.225, 0.04, -0.06], [s * 0.17, 0.06, 0.17]], 14), 0.0135, 8), 'hose'); k.add('torso', body([[0, 0.02], [0.014, 0.022]], 10), 'ring', s * 0.06, 0.055, -0.188, HP, 0, 0); });
      k.add('torso', slab(0.06, 0.036, 0.004), 'blue', -0.115, 0.19, -0.137, 0.1, 0.35, 0); k.add('torso', slab(0.03, 0.006, 0.006), 'white', -0.115, 0.19, -0.139, 0.1, 0.35, 0.3);
      k.add('torso', box(0.29, 0.38, 0.14, 0.03, 0.92, 0.9), 'white', 0, 0.1, 0.224); k.add('torso', box(0.2, 0.05, 0.02, 0.006), 'grey', 0, 0.2, 0.292); k.add('torso', box(0.2, 0.022, 0.012, 0.004), 'orangeP', 0, 0.15, 0.297); for (const s of [-1, 1]) { k.add('torso', body([[-0.09, 0.02], [-0.08, 0.036], [0.08, 0.036], [0.09, 0.02]], 12), 'grey', s * 0.08, -0.0, 0.29); k.add('torso', ball(0.008, 0.008, 0.005, 6, 4), s > 0 ? 'g1' : 'g2', s * 0.05, 0.2, 0.304); }
      k.both((sd, s) => { k.add('ua' + sd, body([[0.055, 0.05], [0.02, 0.082], [-0.06, 0.082], [-0.14, 0.074], [-0.2, 0.07]], 16), 'arm'); for (let i = 0; i < 4; i++) k.add('ua' + sd, tube(Array.from({ length: 15 }, (_, j) => { const a = (j / 14) * 2 * PI; return [0.052 * Math.sin(a), 0, -0.054 * Math.cos(a)]; }), 0.019, 8), 'arm', 0, -0.2 - i * 0.031, 0); k.add('ua' + sd, band(0.081, 0.083, 0.024, 0.006, 16), 'orange', 0, -0.09, 0); k.add('sp' + sd, band(0.07, 0.074, 0.018, 0.01, 16), 'ring', s * 0.026, 0.0, 0, 0, 0, HP); k.add('fa' + sd, body([[0.03, 0.05], [-0.02, 0.066], [-0.12, 0.062], [-0.2, 0.052], [-0.22, 0.048]], 16), 'arm'); k.add('fa' + sd, band(0.052, 0.054, 0.026, 0.01, 16), 'ring', 0, -0.225, 0); k.add('fa' + sd, box(0.056, 0.08, 0.02, 0.006), 'grey', 0, -0.1, 0.066, -0.05, 0, 0); k.add('fa' + sd, box(0.036, 0.036, 0.008, 0.002), s < 0 ? 'g3' : 'orangeP', 0, -0.095, 0.077, -0.05, 0, 0);
        k.add('th' + sd, body([[0.08, 0.07], [0.02, 0.1, 0.108], [-0.12, 0.1, 0.106], [-0.26, 0.086, 0.092], [-0.33, 0.078, 0.084]], 16), 'arm'); for (let i = 0; i < 3; i++) k.add('th' + sd, tube(Array.from({ length: 15 }, (_, j) => { const a = (j / 14) * 2 * PI; return [0.06 * Math.sin(a), 0, -0.064 * Math.cos(a)]; }), 0.02, 8), 'arm', 0, -0.33 - i * 0.034, 0); k.add('th' + sd, band(0.1, 0.107, 0.026, 0.006, 16), 'orange', 0, -0.13, 0); k.add('sh' + sd, body([[0.0, 0.066], [-0.06, 0.082, 0.086], [-0.16, 0.08, 0.086], [-0.24, 0.07, 0.074]], 16), 'arm'); k.add('sh' + sd, band(0.071, 0.075, 0.03, 0.01, 16), 'ring', 0, -0.24, 0.002); knee(k, sd, 'white', { r: 1.15 }); });
    },
  },
  // 黑曜特戰：四眼夜視鏡、碳纖裝甲、金線
  elite: {
    wear: 0.45, back: 0.2,
    pal: { ...BASE, arm: cl(0x40434c), torso: cl(0x363942), leg: cl(0x3d4049), glove: le(0x2c2e35), boot: le(0x2e2f35), vest: cl(0x33363f), pouch: cl(0x3d414b), carbon: cb(0x565a64), plate: pa(0x3a3e48, 0.55, 0.28), gold: [K.METAL, 0xe8ae40, 1, 0.24], belt: le(0x26272d), lens: gl(0x4cff7a, 1), lensD: vi(0x3dff70, 0.8, 0.05), mask: ru(0x2b2d34, 0.42), filt: me(0x5a5f6a, 0.36), face: cl(0x23252b) },
    make(k) {
      suit(k, { hand: { back: 'carbon', knuckle: 'gold' } }); carrier(k, 'vest', 'pouch', { plateSlot: 'carbon' }); belt(k, 'belt', 'gold'); lames(k, 'spine', 'carbon', 2, { y: 0.1, h: 0.06, step: 0.045, a: 1.1 }); tacHelm(k, 'carbon', { headset: true });
      k.add('torso', prism([[0, 0.022], [0.026, 0.008], [0.015, -0.02], [0, -0.03], [-0.015, -0.02], [-0.026, 0.008]], 0.008, 0.002), 'gold', 0, 0.165, -0.168); for (const s of [-1, 1]) k.add('torso', tube(curve([[s * 0.094, 0.13, -0.152], [s * 0.088, 0.18, -0.158], [s * 0.05, 0.205, -0.163]], 6), 0.0035, 5), 'gold'); k.add('head', wrapP(0.112, 0.133, 0.112, 0.133, 0.007, -0.85, 0.85, 0.006, 12, 1), 'gold', 0, 0.176, 0.006);
      // 防毒面具 + 兩顆濾罐
      k.add('head', plate((u, v) => { const t = -1.35 + 2.7 * u, y = 0.175 - 0.17 * v, c = Math.exp(-((t / 0.4) ** 2)); return [0.087 * (1 - 0.16 * v * v) * Math.sin(t), y, -(0.108 + 0.022 * c * Math.max(0, Math.sin((v * 1.1 - 0.15) * PI))) * Math.cos(t)]; }, 16, 9, 0.009, { ref: [0, 0.08, 0] }), 'mask'); k.both((sd, s) => { k.add('head', body([[0, 0.026], [0.012, 0.03], [0.04, 0.03], [0.046, 0.024]], 14), 'filt', s * 0.052, 0.045, -0.095, -HP - 0.15, 0, s * 0.75); k.add('head', band(0.031, 0.031, 0.006, 0.004, 14), 'gold', s * 0.0705, 0.0425, -0.113, -HP - 0.15, 0, s * 0.75); }); k.add('head', body([[0, 0.02], [0.016, 0.022], [0.022, 0.016]], 12), 'filt', 0, 0.05, -0.122, -HP, 0, 0);
      // 四眼夜視鏡：從頭盔前的支架往下
      k.add('head', box(0.03, 0.03, 0.06, 0.006), 'dark', 0, 0.196, -0.15, 0.25, 0, 0); k.add('head', box(0.13, 0.02, 0.024, 0.006), 'dark', 0, 0.172, -0.152); for (const [x, a] of [[-0.058, 0.42], [-0.021, 0.0], [0.021, 0.0], [0.058, -0.42]]) { const g = (b) => [x + Math.sin(-a) * b, 0.148, -0.128 - Math.cos(a) * b], P = g(0), Q = g(0.05), R = g(0.064); k.add('head', tube([P, Q], [0.0155, 0.0165], 12), 'dark'); k.add('head', tube([Q, R], [0.0195, 0.0195], 12), 'plate'); k.add('head', tube([g(0.0635), g(0.0665)], 0.0205, 12), 'gold'); k.add('head', tube([g(0.066), g(0.069)], [0.0165, 0.014], 12), 'lens'); }
      k.both((sd, s) => { pauldron(k, sd, s, 'carbon', { r: 0.09, n: 2, trim: 'gold' }); vambrace(k, sd, s, 'carbon', { trim: null }); k.add('fa' + sd, tube([[0, -0.04, 0.066], [0, -0.2, 0.051]], 0.0035, 5), 'gold'); knee(k, sd, 'carbon'); greave(k, sd, 'plate', { h: 0.2 }); k.add('sh' + sd, wrapP(0.07, 0.073, 0.07, 0.073, 0.005, -1.75, 1.75, 0.006, 12, 1), 'gold', 0, -0.074, 0.003); cuisse(k, sd, s, 'carbon', { h: 0.17, a: 0.95, c: 1.0, trim: 'gold' }); for (const y of [-0.15, -0.25]) k.add('th' + sd, band(0.087 + (y + 0.15) * 0.12, 0.094 + (y + 0.15) * 0.12, 0.016, 0.004), 'dark', 0, y, 0); });
      k.add('thR', box(0.032, 0.15, 0.08, 0.008), 'plate', 0.112, -0.2, 0); k.add('thR', box(0.026, 0.06, 0.036, 0.006), 'gold', 0.114, -0.11, 0.02, 0.3, 0, 0); pouch(k, 'pelvis', 'pouch', 0.06, 0.085, 0.045, -0.168, 0.03, 0.01, HP); pouch(k, 'pelvis', 'pouch', 0.07, 0.075, 0.045, 0.08, 0.03, 0.132); k.add('torso', box(0.2, 0.17, 0.05, 0.014, 0.9, 0.8), 'pouch', 0, 0.06, 0.178); k.add('torso', box(0.09, 0.024, 0.01, 0.003), 'gold', 0, 0.1, 0.204);
    },
  },
};

// 做好的幾何快取起來，同一套造型不管幾個人穿都只有一份。geo = 近看、lo = 遠看（格數比較少）
const CACHE = {};
const build = (o, lod) => { setLod(lod); const k = new Kit(o.pal); o.make(k); setLod(1); return k.geometry(); };
export function outfit(id) {
  if (CACHE[id]) return CACHE[id]; const o = OUTFITS[id];
  return (CACHE[id] = { o, geo: build(o, 1), get lo() { const g = build(o, 0.5); Object.defineProperty(this, 'lo', { value: g }); return g; } });
}

// ═════════ 第一人稱的手 ═════════
// 前臂沿 +Z 從手腕（0）伸向手肘（0.62），+Y 是朝上看得到的那一面。每套造型用自己的色票，樣式寫在 skins.js 的 arm
const _lift = new THREE.Color();
// 太黑的顏色在第一人稱會只剩剪影，提亮一點
function lift(S) { if (S[1] === -1 || S[0] === K.GLOW || S[0] === K.LAVA) return S; _lift.setHex(S[1]); const m = Math.max(_lift.r, _lift.g, _lift.b); if (m < 0.055) _lift.multiplyScalar(0.055 / Math.max(m, 0.004)); return [S[0], _lift.getHex(), S[2], S[3]]; }
export function fpLook(id, left) {
  const sk = SKINS[id] || SKINS.recruit, A = left && sk.arm.left ? { ...sk.arm, ...sk.arm.left } : sk.arm, P = OUTFITS[SKINS[id] ? id : 'recruit'].pal, pal = {}; for (const n in P) pal[n] = lift(P[n]);
  return { A, pal, glove: pal[A.g], pad: pal[A.p][0] === K.CLOTH ? pal[A.t] : pal[A.p] };
}
export function fpArm(id, left) {
  const { A, pal } = fpLook(id, left), k = new Kit(pal), b = 'faR', st = A.st; k.xf = new THREE.Matrix4().makeScale(0.87, 1, 1).multiply(new THREE.Matrix4().makeRotationX(HP));
  const ring = (r, h, d, slot, th = 0.004, r1 = r, tilt = 0) => k.add(b, band(r, r, h, th, 20, r1, r1), slot, 0, d, 0, tilt, 0, 0), R = (d) => 0.0405 + 0.034 * Math.min(0.35, Math.max(0, d - 0.06));   // 袖子在 d 的半徑
  const line = (a, d0, d1, r, slot, w = 0.0022) => k.add(b, tube([[r * Math.sin(a), d0, -r * Math.cos(a)], [(r + 0.0045) * Math.sin(a), d1, -(r + 0.0045) * Math.cos(a)]], w, 6), slot);
  const pin = (a, d, r, slot, s = 0.0034) => k.add(b, ball(s, s, s, 6, 4), slot, r * Math.sin(a), d, -r * Math.cos(a));
  k.add(b, body([[-0.03, 0.02], [-0.014, 0.029], [0.002, 0.0315], [0.034, 0.0335], [0.046, 0.036]], 18), A.g); ring(0.0355, 0.006, 0.012, A.t === 'dark' ? 'dark' : A.t, 0.003);
  if (st === 'mech') {
    k.add(b, body([[0.03, 0.03], [0.05, 0.034], [0.3, 0.042], [0.62, 0.05]], 14), A.s); const w = id === 'mecha' ? 1 : 0.86;
    k.add(b, box(0.1 * w, 0.17, 0.094 * w, 0.012, 1.14, 1.14), A.p, 0, 0.165, 0); k.add(b, box(0.112 * w, 0.02, 0.106 * w, 0.004, 1, 1), A.t, 0, 0.098, 0); k.add(b, box(0.046, 0.1, 0.012, 0.004), A.t, 0, 0.165, -0.053 * w); for (let i = 0; i < 3; i++) k.add(b, box(0.024, 0.008, 0.006, 0.0015), A.glow, 0, 0.14 + i * 0.022, -0.0605 * w);
    for (const s of [-1, 1]) { k.add(b, box(0.01, 0.1, 0.045, 0.003), A.t, s * 0.056 * w, 0.165, 0); k.add(b, tube([[s * 0.036, 0.26, -0.03], [s * 0.04, 0.48, -0.034]], 0.0075, 10), 'metal'); k.add(b, tube([[s * 0.036, 0.3, -0.03], [s * 0.04, 0.5, -0.034]], 0.0105, 10), 'dark'); }
  } else {
    const fat = st === 'suit' ? 1.22 : st === 'fur' ? 1.2 : 1, S = [[0.03, 0.036], [0.04, 0.0395], [0.047, 0.0405], [0.054, 0.0385]]; for (let i = 0; i <= 14; i++) { const d = 0.07 + i * 0.04; S.push([d, (R(d) + (st === 'suit' ? 0.0022 * Math.sin(i * 2.6) : 0.0009 * Math.sin(i * 2.2))) * fat]); } k.add(b, body(S, 20), A.s);
    if (st === 'plate' || st === 'spike' || st === 'fur') {
      const r0 = R(0.08) * fat + 0.004, r1 = R(0.27) * fat + 0.006; k.add(b, band(r1, r1, 0.185, 0.005, 24, r0, r0), A.p, 0, 0.175, 0); ring(r0 + 0.002, 0.01, 0.086, A.t, 0.005); ring(r1 + 0.002, 0.012, 0.264, A.t, 0.005);
      k.add(b, tube(curve([[0, 0.1, -(r0 + 0.001)], [0, 0.18, -(r0 + r1) / 2 - 0.005], [0, 0.25, -(r1 + 0.001)]], 7), [0.003, 0.0055, 0.0065, 0.0065, 0.0065, 0.0055, 0.003], 8), A.p);
      for (const a of [-1.15, 1.15, 2.5, -2.5]) { pin(a, 0.105, r0 + 0.001, A.t); pin(a, 0.245, r1 + 0.0005, A.t); }
      if (st !== 'fur') for (const a of [-0.55, 0.55]) line(a, 0.11, 0.24, r0 + 0.0022, A.t, 0.0016);
      if (st === 'spike') for (let i = 0; i < 3; i++) k.add(b, spikeG(0.03, 0.008), 'spike', 0, 0.13 + i * 0.045, -(r0 + r1) / 2 - 0.003, -HP + 0.55, 0, 0);
      if (st === 'fur') k.add(b, tube(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 2 * PI; return [0.044 * Math.sin(a), 0, -0.044 * Math.cos(a)]; }), 0.0145, 10), 'fur', 0, 0.052, 0);
    } else if (st === 'strap') {
      const r0 = R(0.08) + 0.003, r1 = R(0.26) + 0.004; k.add(b, band(r1, r1, 0.18, 0.004, 24, r0, r0), A.p, 0, 0.17, 0); for (const d of [0.1, 0.165, 0.23]) { const r = R(d) + 0.0065; ring(r, 0.015, d, A.p, 0.003); k.add(b, box(0.02, 0.022, 0.005, 0.0015), A.t, 0, d, -r - 0.0015); k.add(b, slab(0.01, 0.011, 0.007), 'dark', 0, d, -r - 0.0015); }
      for (let i = 0; i < 8; i++) { k.add(b, slab(0.0018, 0.007, 0.003), A.t, 0.026, 0.095 + i * 0.02, -R(0.095 + i * 0.02) + 0.0035, 0, -0.62, 0); k.add(b, slab(0.0018, 0.007, 0.003), A.t, -0.026, 0.095 + i * 0.02, -R(0.095 + i * 0.02) + 0.0035, 0, 0.62, 0); }
    } else if (st === 'wrap') {
      for (let i = 0; i < 9; i++) { const d = 0.066 + i * 0.023; ring(R(d) + 0.0036, 0.027, d, A.p, 0.0035, R(d) + 0.002, 0.13 * (i % 2 ? 1 : -1)); } k.add(b, wrapP(R(0.24) + 0.009, R(0.24) + 0.009, R(0.1) + 0.007, R(0.1) + 0.007, 0.14, -0.75, 0.75, 0.005, 10, 3), A.t, 0, 0.24, 0); for (const a of [-0.55, 0.55]) for (const d of [0.115, 0.225]) pin(a, d, R(d) + 0.0095, 'metal');
    } else if (st === 'bone') {
      const r = R(0.17); k.add(b, band(r + 0.003, r + 0.003, 0.2, 0.004, 22, R(0.07) + 0.002, R(0.07) + 0.002), A.t, 0, 0.17, 0); for (const a of [-0.42, 0.42]) k.add(b, body([[-0.108, 0.009], [-0.098, 0.0115], [-0.08, 0.0062], [0, 0.0055], [0.08, 0.0068], [0.098, 0.0125], [0.108, 0.009]], 10), A.p, (r + 0.005) * Math.sin(a), 0.168, -(r + 0.005) * Math.cos(a)); for (const d of [0.115, 0.22]) ring(R(d) + 0.0105, 0.009, d, 'belt', 0.003);
      k.add(b, plate((u, v) => { const a = u * 2 * PI, q = R(0.3) + 0.006 + 0.012 * (1 - v); return [q * Math.sin(a), 0.285 + 0.12 * v - (v < 0.01 ? 0.022 * Math.sin(a * 7) * Math.sin(a * 3 + 1) : 0), -q * Math.cos(a)]; }, 30, 4, 0.004, { wrap: true, ref: [0, 0.34, 0] }), A.s);
    } else if (st === 'sleeve') {
      k.add(b, plate((u, v) => { const a = u * 2 * PI, q = 0.066 - 0.012 * v; return [q * Math.sin(a), 0.1 + 0.5 * v, -q * Math.cos(a) + 0.022 * (1 - v) * Math.max(0, -Math.cos(a))]; }, 24, 6, 0.004, { wrap: true, ref: [0, 0.35, 0] }), A.s); k.add(b, plate((u, v) => { const a = u * 2 * PI, q = 0.0675; return [q * Math.sin(a), 0.097 + 0.016 * v, -q * Math.cos(a) + 0.022 * Math.max(0, -Math.cos(a))]; }, 24, 1, 0.006, { wrap: true, ref: [0, 0.1, 0] }), A.p); for (let i = 0; i < 3; i++) ring(0.0405, 0.012, 0.062 + i * 0.013, A.p, 0.003, 0.0405, 0.05);
    } else if (st === 'suit') {
      ring(0.0445, 0.02, 0.04, A.p, 0.008); ring(0.0475, 0.006, 0.04, 'grey', 0.004); ring(R(0.27) * fat + 0.003, 0.03, 0.27, A.t, 0.004); k.add(b, box(0.05, 0.075, 0.014, 0.005), 'grey', 0, 0.15, -R(0.15) * fat - 0.004); k.add(b, box(0.034, 0.03, 0.004, 0.001), 'g3', 0, 0.162, -R(0.15) * fat - 0.011); for (let i = 0; i < 3; i++) k.add(b, box(0.007, 0.007, 0.005, 0.0015), i === 1 ? 'orangeP' : 'white', -0.012 + i * 0.012, 0.128, -R(0.15) * fat - 0.011);
    }
    if (A.glow) for (const a of [-0.95, 0.95]) line(a, 0.075, 0.262, R(0.075) + 0.0065, A.glow, 0.0024);
    if (A.glow) ring(R(0.3) + 0.0015, 0.007, 0.3, A.glow, 0.003);
  }
  return k.geometry();
}
