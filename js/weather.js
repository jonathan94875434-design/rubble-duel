import * as THREE from 'three';
import { ENVS } from './env.js';
import { Ambience } from './ambience.js';

// 會變的天氣（目前只有河谷用）：晨霧 → 晴天 → 起風 → 下雨 → 雷雨 → 雨後彩虹 → 夜晚 → 下雪 → 再回到晨霧。
// 每種 DUR 秒，最後 FADE 秒慢慢換成下一種。從第幾種開始由「第幾局」決定、時間從這一局開始算，所以兩個人看到的天氣一樣，不用另外同步。
// 天氣只改畫面和聲音：能見度（霧的濃度）在每一種畫質都一樣，不影響移動和射擊。
export const DUR = 42, FADE = 11;
const AZ = 112;                                                  // 太陽一直從同一側來，換天氣時影子只會變長變短，不會整個轉方向
// base = env.js 裡的哪一種天空；o = 要改的地方；rain／snow = 雨雪的量；wet／cover = 這一段開始和結束時地上多濕、積雪多厚；
// wind = 樹和草晃多大；gust = 雲飄過太陽時光會暗多少；bow = 彩虹；bolt = 打雷；day = 1 白天 0 晚上；calm = 蝴蝶、鳥出不出來
export const WX = [
  { id: 'mist', name: '晨霧', base: 'morning', o: { sun: [AZ, 30], fogD: 0.0135, fogH: [1.5, 2.6], vol: 0.016 }, wet: [0.3, 0.15], cover: [0.9, 0], wind: 0.12, gust: 0, air: 'mist', amb: 'river', day: 1, calm: 1 },
  { id: 'clear', name: '晴天', base: 'noon', o: { sun: [AZ, 47] }, wet: [0.15, 0], cover: [0, 0], wind: 0.25, gust: 0.12, air: 'motes', amb: 'river', day: 1, calm: 1 },
  { id: 'wind', name: '起風', base: 'noon', o: { sun: [AZ, 42], sunI: 5.4, fogD: 0.0065, fog: [0.42, 0.48, 0.55], sky: { g: 0.36, sat: 0.7 }, sat: 0.95 }, wet: [0, 0], cover: [0, 0], wind: 1, gust: 0.62, air: 'leaves', amb: 'gale', day: 1, calm: 0.15 },
  { id: 'rain', name: '下雨', base: 'overcast', o: { sun: [AZ, 42], disc: 42, fogD: 0.0105 }, wet: [0, 0.75], cover: [0, 0], wind: 0.5, gust: 0, rain: 1, air: '', amb: 'rain', day: 0.9, calm: 0 },
  { id: 'storm', name: '雷雨', base: 'overcast', o: { sun: [AZ, 42], disc: 42, fogD: 0.0125, sunI: 0.55, fog: [0.15, 0.17, 0.20], sky: { g: 0.25, tint: [0.90, 1, 1.12] }, hemiI: 0.9, expo: 1.12, sat: 0.88 }, wet: [0.75, 1], cover: [0, 0], wind: 0.95, gust: 0, rain: 1.8, bolt: 1, air: '', amb: 'storm', day: 0.8, calm: 0 },
  { id: 'rainbow', name: '雨後彩虹', base: 'golden', o: { sun: [AZ, 27], wet: 0.9 }, wet: [1, 0.55], cover: [0, 0], wind: 0.2, gust: 0.1, bow: 1, air: 'motes', amb: 'river', day: 1, calm: 1 },
  { id: 'night', name: '夜晚', base: 'night', o: { sun: [AZ, 42] }, wet: [0.55, 0.25], cover: [0, 0], wind: 0.12, gust: 0, air: '', amb: 'night', day: 0, calm: 1 },
  { id: 'snow', name: '下雪', base: 'overcast', o: { sun: [AZ, 34], disc: 34, sunI: 2.4, fogD: 0.0115, fog: [0.50, 0.53, 0.57], sky: { g: 0.74, sat: 0.85, tint: [0.97, 1, 1.05] }, expo: 0.98 }, wet: [0.25, 0.3], cover: [0, 0.9], wind: 0.3, gust: 0, snow: 1, air: '', amb: 'snow', day: 1, calm: 0 },
];
for (const w of WX) { const b = ENVS[w.base], o = w.o; w.def = { ...b, ...o, sky: { ...b.sky, ...(o.sky || {}) }, photo: w.base, name: w.name, lit: 0, eve: 1, lamp: [1, 0.68, 0.38], wt: b.wt && w.base !== 'noon' ? b.wt : [1.1, 1.08, 1.05] }; }

const lerp = (a, b, k) => a + (b - a) * k, sm = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
// 兩種天氣混在一起：數字、顏色取中間；其他（名字之類）過半就換
export function mixDef(a, b, k, out = {}) {
  for (const n in b) { const x = a[n], y = b[n]; if (typeof y === 'number') out[n] = typeof x === 'number' ? lerp(x, y, k) : y; else if (Array.isArray(y)) { const t = Array.isArray(out[n]) && out[n] !== x && out[n] !== y ? out[n] : (out[n] = []); for (let i = 0; i < y.length; i++) t[i] = Array.isArray(x) ? lerp(x[i], y[i], k) : y[i]; } else if (y && typeof y === 'object') out[n] = mixDef(x || y, y, k, out[n] && out[n] !== x && out[n] !== y ? out[n] : {}); else out[n] = k < 0.5 ? x : y; }
  return out;
}

// 彩虹：永遠在太陽正對面、離那個方向 42 度的一圈。畫在離鏡頭 95 公尺的地方，所以會蓋在遠山前面、但被場內的東西擋住
const BOW_V = 'varying vec3 vD; void main() { vD = position; vec4 m = viewMatrix * vec4(cameraPosition + position * 95., 1.); gl_Position = projectionMatrix * m; }';
const BOW_F = /* glsl */`uniform vec3 uSun; uniform float uK; varying vec3 vD;
vec3 hue(float t) { return clamp(vec3(1.5 - abs(t * 4. - 3.4) + max(0., .35 - t) * 1.6, 1.5 - abs(t * 4. - 2.1), 1.5 - abs(t * 4. - .9)), 0., 1.); }
void main() { vec3 d = normalize(vD); float a = degrees(acos(clamp(dot(d, -uSun), -1., 1.))); float t = (a - 40.2) / 2.6, u = (54.2 - a) / 3.6; vec3 c = hue(t) * smoothstep(-.12, .12, t) * smoothstep(1.12, .88, t) + hue(u) * smoothstep(-.12, .12, u) * smoothstep(1.12, .88, u) * .22; c += vec3(.05) * smoothstep(41., 30., a);
  float f = uK * smoothstep(-.02, .20, d.y) * .34; if (f < .001) discard; gl_FragColor = vec4(c * f, 1.);
  #include <colorspace_fragment>
}`;

export class Weather {
  constructor(g) {
    this.g = g; this.on = false; this.t0 = 0; this.s0 = 1; this.i = -1; this.key = ''; this.def = {}; this.flash = 0; this.gate = 1; this.st = { rain: 0, snow: 0, wet: 0, cover: 0, wind: 0.2, day: 1, calm: 1, bow: 0, bolt: 0 };
    this.rainP = new Ambience(g.scene, g.world); this.snowP = new Ambience(g.scene, g.world);
    this.bow = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms: { uSun: { value: g.env.discDir }, uK: { value: 0 } }, vertexShader: BOW_V, fragmentShader: BOW_F, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.bow.frustumCulled = false; this.bow.renderOrder = -5; this.bow.visible = false; g.scene.add(this.bow);
    // 閃電：天上一條有分岔的亮線
    this.boltM = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 10, 14), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); this.boltM.frustumCulled = false; this.boltM.renderOrder = -4; this.boltM.visible = false; g.scene.add(this.boltM);
    this.thunder = [];
  }
  // 新的一局（或大廳預覽）：round 決定從哪一種天氣開始；late = 已經開始幾秒了（中途加入）
  start(round, late = 0) { this.s0 = (((round | 0) * 3) % WX.length + WX.length) % WX.length; this.t0 = performance.now() - late * 1000; this.key = ''; this.thunder.length = 0; this.n = -1; }
  // 這張地圖要不要用會變的天氣
  use(on) { if (on === this.on) return; this.on = on; this.key = ''; if (!on) { this.bow.visible = this.boltM.visible = false; this.rainP.apply('', 0); this.snowP.apply('', 0); const U = this.g.world.U; U.uSnow.value = 0; this.g.nature.uWind.value = 0.25; this.g.day = this.g.calm = 1; this.flash = 0; this.g.water.own.uFlash.value = 0; this.g.env.wxOff(); } else this.start(this.g.round > 0 ? this.g.round : 1); }
  // 測試、截圖用：固定在某一種（k = 往下一種換到幾成）
  force(id, k = 0, f = 0.7) { this.fix = id == null ? null : { i: WX.findIndex((w) => w.id === id), k, f }; this.key = ''; }

  now() { const T = Math.max(0, (performance.now() - this.t0) / 1000) + this.s0 * DUR, n = Math.floor(T / DUR), s = T - n * DUR; return this.fix ? { n: this.fix.i, i: this.fix.i, f: this.fix.f, k: this.fix.k, T } : { n, i: n % WX.length, f: s / DUR, k: sm((s - (DUR - FADE)) / FADE), T }; }

  update(dt) {
    if (!this.on) return; const g = this.g, N = this.now(), A = WX[N.i], B = WX[(N.i + 1) % WX.length], k = N.k, S = this.st, U = g.world.U;
    for (const n of ['rain', 'snow', 'wind', 'day', 'calm', 'bow', 'bolt']) S[n] = lerp(A[n] || 0, B[n] || 0, k);
    S.wet = lerp(A.wet[0], A.wet[1], N.f); S.cover = A.id === 'mist' ? Math.max(0, A.cover[0] * (1 - N.f * 1.6)) : lerp(A.cover[0], A.cover[1], N.f); if (N.n === this.s0 && A.id === 'mist') S.cover = 0;      // 一開局就是晨霧時地上沒有殘雪
    S.name = k < 0.5 ? A.name : B.name; S.id = k < 0.5 ? A.id : B.id;
    // 雲飄過太陽：光慢慢暗下來再亮回去（兩台電腦用同一個時間算，所以一樣）
    const gu = lerp(A.gust || 0, B.gust || 0, k), c = 0.5 + 0.5 * Math.sin(N.T * 0.42) * Math.cos(N.T * 0.171 + 1.3), gate = 1 - gu * sm(c * 1.5 - 0.3);
    // 打雷：每 6 秒左右一次，時間和位置由秒數決定
    let fl = 0; if (S.bolt > 0.3) { const q = Math.floor(N.T / 6), at = q * 6 + 0.5 + hash(q) * 4.2, d = N.T - at; if (d >= 0 && d < 0.7) fl = (Math.exp(-d * 9) + 0.75 * Math.exp(-Math.pow((d - 0.17) * 16, 2)) + 0.35 * Math.exp(-Math.pow((d - 0.34) * 14, 2))) * S.bolt; if (d >= 0 && this.n !== q) { this.n = q; if (d < 0.6) this._bolt(q); } this.boltM.visible = d >= 0 && d < 0.26; this.boltM.material.opacity = Math.min(1, fl * 1.1); } else this.boltM.visible = false;
    for (let i = this.thunder.length - 1; i >= 0; i--) if (performance.now() >= this.thunder[i].at) { const t = this.thunder.splice(i, 1)[0]; if (g.sfx.thunder) g.sfx.thunder(t.g, t.pan); }

    const step = Math.round(k * 9), key = N.i + '|' + step, moving = k > 0 && k < 1, bake = key !== this.key;
    if (bake || moving || Math.abs(gate - this.gate) > 0.004 || Math.abs(fl - this.flash) > 0.004) {
      this.gate = gate; this.flash = fl; const d = mixDef(A.def, B.def, k, this.def); g.env.blend(A.def, B.def, k, d, g.groundY, gate, fl, bake); g._applyLook(d, gate, bake);
      if (bake) this.key = key;
    }
    U.uSnow.value = S.cover; U.uWet.value = g.Q.deco ? S.wet : 0; U.uRain.value = Math.min(1.4, S.rain) * (g.Q.deco || g.Q.scat ? 1 : 0); g.nature.uWind.value = S.wind; g.water.own.uFlash.value = fl * 0.7; g.day = S.day; g.calm = S.calm;
    this.bow.visible = S.bow > 0.02; this.bow.material.uniforms.uK.value = S.bow * gate;
    // 空氣裡的東西：雨、雪各自一層，濃度跟著雨勢走；其他的（浮塵、落葉、薄霧）換的時候先淡出再淡入
    const q = g.Q.air, d = this.def; this._p(this.rainP, 'pour', S.rain, q, d); this._p(this.snowP, 'snow', S.snow, q, d);
    const X = k < 0.5 ? A : B; g.air.fade = Math.abs(k * 2 - 1); if (this.ak !== X.air + q || bake) { this.ak = X.air + q; g.air.apply(X.air, q, g.groundY, d); g.scatter.apply(g.Q.scat | 0, true); }
    this.rainP.update(dt, g.camera, g.viewH || innerHeight); this.snowP.update(dt, g.camera, g.viewH || innerHeight);
    if (g.inRound() && this.am !== X.amb) { this.am = X.amb; g.sfx.ambient(X.amb); }
  }
  _p(P, kind, a, q, d) { if (a > 0.01) { P.apply(kind, q, this.g.groundY, d); P.fade = Math.min(1.8, a); } else if (P.mesh) P.apply('', 0); }

  _bolt(q) {
    const g = this.g, az = hash(q + 0.3) * 6.283, D = 150, cx = (g.world.X * 0.5) / 2, cz = (g.world.Z * 0.5) / 2, P = [], ix = []; let sd = q * 7.7; const r = () => hash((sd += 1.37)) - 0.5;
    const ox = cx + Math.cos(az) * D, oz = cz + Math.sin(az) * D, tx = -Math.sin(az), tz = Math.cos(az);
    const line = (u, y, w, n, dy, sp, dep) => { let p = null; for (let i = 0; i <= n; i++) { const ww = w * (1 - (i / n) * 0.6), a = P.length / 3; P.push(ox + tx * (u - ww), y, oz + tz * (u - ww), ox + tx * (u + ww), y, oz + tz * (u + ww)); if (p !== null) ix.push(p, p + 1, a, a, p + 1, a + 1); p = a; if (dep && r() > 0.22) line(u, y, w * 0.45, 5 + Math.floor((r() + 0.5) * 5), dy * 0.8, sp * 1.5, dep - 1); u += r() * sp; y -= dy * (0.7 + (r() + 0.5) * 0.6); } };
    line(0, 88, 0.42, 17, 4.6, 7, 2); const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setIndex(ix); this.boltM.geometry.dispose(); this.boltM.geometry = G;
    const c = g.camera, a = Math.atan2(oz - c.position.z, ox - c.position.x), dir = new THREE.Vector3(); c.getWorldDirection(dir); this.thunder.push({ at: performance.now() + 350 + hash(q + 0.7) * 1400, g: 0.55 + 0.45 * hash(q + 0.9), pan: Math.max(-1, Math.min(1, Math.cos(a) * -dir.z + Math.sin(a) * dir.x)) * 0.7 });
  }
}
