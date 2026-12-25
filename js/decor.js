import * as THREE from 'three';
import { BS } from './config.js';
import { hash3 } from './util.js';
import { skyLit } from './skylit.js';

// 場內的燈光裝飾：室內吊燈、牆上的壁燈、跨在建築之間的燈串、圍牆上的霓虹招牌。
// 純裝飾：沒有碰撞、不擋子彈、不影響規則。位置由地形自動算出來（同一張地圖兩邊算出來一樣），自製地圖也會有。
// 每一件都記住自己掛在哪一格方塊上，那一格被打掉，燈就熄滅掉下來。
const WALL = 7;
const NEON = [
  { t: 'TAY IS GAY', c: [1.0, 0.16, 0.42] }, { t: 'HOTEL', c: [1.0, 0.24, 0.12], v: true }, { t: 'RUBBLE', c: [0.10, 0.72, 1.0] }, { t: '拉麵', c: [1.0, 0.36, 0.08], v: true },
  { t: 'OPEN 24H', c: [0.16, 1.0, 0.62] }, { t: 'BAR', c: [0.72, 0.26, 1.0] }, { t: '夜市', c: [1.0, 0.62, 0.10], v: true }, { t: 'ARCADE', c: [1.0, 0.20, 0.72] },
];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _c = new THREE.Color();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);

// 霓虹燈管的字：外圈顏色、中間接近白，最後交給後製的光暈
function neonTex(text, vert) {
  const cv = document.createElement('canvas'), ch = [...text], S = 150;
  const g0 = cv.getContext('2d'), font = `700 ${S}px "Arial Rounded MT Bold","PingFang TC","Microsoft JhengHei",Arial,sans-serif`; g0.font = font;
  const w = vert ? S * 1.5 : Math.ceil(g0.measureText(text).width) + S * 0.7, h = vert ? S * (ch.length * 1.05 + 0.5) : S * 1.6;
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = g.lineCap = 'round';
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const each = (f) => { if (vert) ch.forEach((k, i) => f(k, w / 2, S * (0.78 + i * 1.05))); else f(text, w / 2, h / 2 + 6); };
  // r = 顏色的量、g = 白芯的量
  g.filter = 'blur(9px)'; g.strokeStyle = 'rgb(80,0,0)'; g.lineWidth = 18; each((t, x, y) => g.strokeText(t, x, y));
  g.filter = 'none'; g.strokeStyle = 'rgb(255,0,0)'; g.lineWidth = 9; each((t, x, y) => g.strokeText(t, x, y));
  g.strokeStyle = 'rgb(255,255,0)'; g.lineWidth = 3.5; each((t, x, y) => g.strokeText(t, x, y));
  g.strokeStyle = 'rgb(255,60,0)'; g.lineWidth = 6; const r = 18, b = 14; g.beginPath(); g.roundRect(b, b, w - b * 2, h - b * 2, r); g.stroke();
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; return { t, asp: w / h };
}

export class Decor {
  constructor(scene, world, fx) {
    this.world = world; this.fx = fx; this.group = new THREE.Group(); scene.add(this.group);
    this.items = []; this.rev = -1; this.neon = []; this.texs = {}; this.t = 0;
    this.mDark = skyLit(new THREE.MeshStandardMaterial({ color: 0x1b1a1a, roughness: 0.6, metalness: 0.5 }), world);
    this.mBulb = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mWire = new THREE.LineBasicMaterial({ color: 0x0b0a0c });
    this.gShade = new THREE.CylinderGeometry(0.05, 0.17, 0.12, 12, 1, true).translate(0, -0.13, 0); this.gShade.deleteAttribute('uv');
    this.mShade = skyLit(new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), world);
    this.gRod = new THREE.CylinderGeometry(0.012, 0.012, 0.14, 5).translate(0, -0.06, 0);
    this.gBulb = new THREE.SphereGeometry(0.055, 10, 8); this.gSconce = new THREE.BoxGeometry(0.16, 0.24, 0.1); this.gTube = new THREE.BoxGeometry(0.10, 0.16, 0.05);
  }

  clear() {
    for (const m of [...this.group.children]) { this.group.remove(m); if (m.userData.own) { m.geometry.dispose(); if (m.userData.mat) m.material.dispose(); } if (m.isInstancedMesh) m.dispose(); }
    this.items = []; this.neon = [];
  }

  // g = 地面的高度（方塊）；d = 天氣；full = false 時（低畫質）只留吊燈
  build(g, d, on = true, neon = true) {
    const w = this.world;
    // 每一局都會重置地形：跟上次擺燈時一模一樣（燈也都還在）就直接沿用，不然開局會卡一下
    let sig = on ? 7 : 0; if (on) for (let i = 0, t = w.types; i < t.length; i++) sig = (Math.imul(sig, 31) + t[i]) | 0;
    const key = [on, neon, g, sig, w.X, w.Z, d.name].join();
    if (key === this.key && !this.broken && w.glow === this.glow) { this.rev = w.rev; w.glow.relight(); return; }
    this.key = key; this.broken = false; this.glow = w.glow;
    this.clear(); this.rev = w.rev;
    if (!on) { w.glow.setLamps([]); return; }
    const L = w.light.L, lc = d.lamp, lamps = [], K = d.eve ? 1.05 : 0.9;
    const mk = (x, y, z, r, c, k) => { const l = { x, y, z, r, c: [c[0] * k, c[1] * k, c[2] * k] }; lamps.push(l); return l; };

    // ── 室內吊燈：天花板底下、天光很少的地方；離牆越遠的位置越優先，彼此至少隔一段距離 ──
    const cand = [];
    for (let y = 2; y < w.Y - 1; y++) for (let z = 2; z < w.Z - 2; z++) for (let x = 2; x < w.X - 2; x++) {
      const i = w.idx(x, y, z);
      if (w.types[i] || L[i] > 11 || !w.types[w.idx(x, y + 1, z)]) continue;
      if (w.types[w.idx(x, y - 1, z)] || w.types[w.idx(x, y - 2, z)] || w.types[w.idx(x, y - 3, z)]) continue;
      let k = 0;                                                               // 四個方向各看 5 格，算離牆多遠
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let s = 0; while (s < 5 && !w.get(x + dx * (s + 1), y, z + dz * (s + 1))) s++; k += Math.min(s, 5); }
      if (k < 4) continue;
      cand.push([k * 10 - L[i] + hash3(x, y, z) * 3, x, y, z]);
    }
    cand.sort((a, b) => b[0] - a[0]);
    let got = []; const far = (x, y, z, D, dy, A) => A.every((o) => Math.abs(o[1] - y) > dy || (o[0] - x) ** 2 + (o[2] - z) ** 2 >= D * D);
    for (let D = 11; D <= 19; D += 2) {                                         // 大樓那種圖放不下就把間隔拉開，每一層才都有燈
      got = []; for (const [, x, y, z] of cand) if (far(x, y, z, D, 4, got)) { got.push([x, y, z]); if (got.length > 110) break; }
      if (got.length <= 110) break;
    }
    const hang = got.map(([x, y, z]) => ({ x: (x + 0.5) * BS, y: (y + 1) * BS, z: (z + 0.5) * BS, cell: w.idx(x, y + 1, z), lamp: mk((x + 0.5) * BS, (y + 0.4) * BS, (z + 0.5) * BS, 8, lc, 1.6 * K) }));

    // ── 壁燈（傍晚、晚上）：室外牆面、離地 2.5 公尺左右 ──
    const wall = [];
    if (d.eve) {
      const c2 = [];
      for (let z = 3; z < w.Z - 3; z++) for (let x = 3; x < w.X - 3; x++) for (let y = g + 4; y < Math.min(w.Y - 3, g + 13); y++) {
        const i = w.idx(x, y, z); if (w.types[i] || L[i] < 12) continue;
        let fl = -1; for (let k = 1; k <= 7; k++) if (w.types[w.idx(x, y - k, z)]) { fl = k; break; }
        if (fl !== 6) continue;                                                // 腳下 5 格空氣再來是地板
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const S = (a, b) => { const t = w.get(x + dx * 1 + dz * a, y + b, z + dz * 1 + dx * a); return t && t !== WALL; };
          if (S(0, 0) && S(0, 1) && S(0, -1) && S(0, -3) && S(1, 0) && S(-1, 0)) { c2.push([hash3(x, y * 7, z), x, y, z, dx, dz]); break; }
        }
      }
      c2.sort((a, b) => b[0] - a[0]);
      const g2 = [];
      for (const [, x, y, z, dx, dz] of c2) { if (g2.length >= 26) break; if (far(x, y, z, 15, 5, g2)) { g2.push([x, y, z]); wall.push({ x: (x + 0.5 + dx * 0.4) * BS, y: (y + 0.5) * BS, z: (z + 0.5 + dz * 0.4) * BS, dx, dz, cell: w.idx(x + dx, y, z + dz), lamp: mk((x + 0.5) * BS, (y + 0.5) * BS, (z + 0.5) * BS, 6, lc, 0.85) }); } }
    }

    // ── 燈串（傍晚、晚上）：兩個屋頂邊緣之間，中間要空、最低點離地至少 2.5 公尺 ──
    const strs = [];
    if (d.eve) {
      let an = [];
      for (let z = 2; z < w.Z - 2; z++) for (let x = 2; x < w.X - 2; x++) {
        const top = (() => { for (let y = Math.min(w.Y - 2, g + 17); y >= g + 6; y--) if (w.types[w.idx(x, y, z)]) return y; return -1; })();
        if (top < 0 || w.types[w.idx(x, top + 1, z)]) continue;
        let open = 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!w.get(x + dx, top, z + dz)) open++;
        if (open >= 1) an.push([hash3(x, 5, z), x, top, z]);
      }
      const wy = g + 14;                                                       // 圍牆上也可以拉線
      for (let t = 6; t < w.X - 6; t += 5) an.push([hash3(t, 1, 1), t, wy, 1], [hash3(t, 1, 2), t, wy, w.Z - 2]);
      for (let t = 6; t < w.Z - 6; t += 5) an.push([hash3(t, 1, 3), 1, wy, t], [hash3(t, 1, 4), w.X - 2, wy, t]);
      an.sort((a, b) => a[0] - b[0]); an = an.slice(0, 260);
      const mids = [], used = new Set();
      for (let i = 0; i < an.length && strs.length < 16; i++) for (let j = i + 1; j < an.length; j++) {
        const A = an[i], C = an[j]; if (used.has(i)) break; if (used.has(j)) continue;
        const dx = C[1] - A[1], dz = C[3] - A[3], D = Math.hypot(dx, dz);
        if (D < 13 || D > 30 || Math.abs(A[2] - C[2]) > 6) continue;
        const mx = (A[1] + C[1]) / 2, mz = (A[3] + C[3]) / 2, sag = D * 0.09;
        if (mids.some((q) => (q[0] - mx) ** 2 + (q[1] - mz) ** 2 < 196)) continue;
        let ok = true;
        for (let k = 1; k < D && ok; k++) {
          const t = k / D, x = Math.round(A[1] + dx * t), z = Math.round(A[3] + dz * t), y = Math.floor(A[2] + 1 + (C[2] - A[2]) * t - sag * 4 * t * (1 - t));
          if (w.get(x, y, z) && k > 1 && k < D - 1) ok = false;
          if (k > 2 && k < D - 2) for (let q = 1; q <= 5; q++) if (w.get(x, y - q, z)) { ok = false; break; }
        }
        if (!ok) continue;
        used.add(i); used.add(j); mids.push([mx, mz]);
        const P = (o) => new THREE.Vector3((o[1] + 0.5) * BS, (o[2] + 1.05) * BS, (o[3] + 0.5) * BS), a = P(A), b = P(C), len = a.distanceTo(b), nb = Math.round(len / 0.62), pts = [];
        for (let k = 0; k <= nb; k++) { const t = k / nb; pts.push(a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - sag * BS * 4 * t * (1 - t))); }
        const ls = [0.25, 0.5, 0.75].map((t) => { const p = pts[Math.round(nb * t)]; return mk(p.x, p.y, p.z, 6, lc, 0.5); });
        strs.push({ pts, cells: [w.idx(A[1], A[2], A[3]), w.idx(C[1], C[2], C[3])], lamps: ls });
        break;
      }
    }

    // ── 霓虹招牌（傍晚、晚上）：圍牆內側，前面要夠空 ──
    if (d.eve && neon) {
      const hx = w.X * BS, hz = w.Z * BS, y = g * BS + 5.4; let id = 0;
      const spots = [];
      for (let s = 0; s < 4; s++) for (const f of [0.27, 0.5, 0.73]) spots.push([s, f]);
      for (const [s, f0] of spots) {
        const N = NEON[id % NEON.length], T = this.texs[N.t] || (this.texs[N.t] = neonTex(N.t, N.v)), H = N.v ? 4.6 : 2.0, W = H * T.asp, nx = s === 0 ? 1 : s === 1 ? -1 : 0, nz = s === 2 ? 1 : s === 3 ? -1 : 0, len = nx ? hz : hx;
        let best = null;
        for (const o of [0, 0.03, -0.03, 0.06, -0.06, 0.09, -0.09]) {            // 沿著牆找一段前面沒東西擋住的
          const u = (f0 + o) * len; let ok = true;
          for (let a = -W / 2 - 0.3; a <= W / 2 + 0.3 && ok; a += 0.5) for (let b = -H / 2; b <= H / 2 && ok; b += 0.5) for (let q = 1.2; q < 5; q += 0.9) {
            const px = nx ? (nx > 0 ? q : hx - q) : u + a, pz = nx ? u + a : nz > 0 ? q : hz - q;
            if (w.get(Math.floor(px / BS), Math.floor((y + b) / BS), Math.floor(pz / BS))) { ok = false; break; }
          }
          if (ok) { best = u; break; }
        }
        if (best === null) continue;
        id++;
        const x = nx ? (nx > 0 ? 1.0 : hx - 1.0) : best, z = nx ? best : nz > 0 ? 1.0 : hz - 1.0;
        const mat = new THREE.ShaderMaterial({
          uniforms: { map: { value: T.t }, uC: { value: new THREE.Vector3(...N.c) }, uK: { value: 1 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
          vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: 'uniform sampler2D map; uniform vec3 uC; uniform float uK; varying vec2 vUv; void main() { vec2 t = texture2D(map, vUv).rg; gl_FragColor = vec4((uC * t.r * 3.4 + vec3(2.6) * t.g * (uC * .6 + .4)) * uK, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
        });
        const me = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat); me.position.set(x + nx * 0.16, y, z + nz * 0.16); me.rotation.y = nx ? (nx * Math.PI) / 2 : nz > 0 ? 0 : Math.PI; me.renderOrder = 3; me.userData = { own: true, mat: true };
        const bk = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, H + 0.1, 0.1), this.mDark); bk.position.set(x + nx * 0.06, y, z + nz * 0.06); bk.rotation.y = me.rotation.y; bk.userData = { own: true };
        this.group.add(bk, me); this.neon.push({ mat, ph: hash3(id, 3, 9) * 20, bad: id % 4 === 2 });
        const n2 = N.v ? [0] : [-W * 0.27, W * 0.27];
        for (const o of n2) mk(x + nx * 1.3 + (nx ? 0 : o), y - 0.4, z + nz * 1.3 + (nx ? o : 0), 8, N.c, 1.7);
      }
    }

    // ── 建模型 ──
    const inst = (geo, mat, n) => { if (!n) return null; const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; this.group.add(m); return m; };
    const bulbC = _c.setRGB(lc[0], lc[1], lc[2]).clone(), hot = (k, w0 = 0.25) => _c.setRGB((bulbC.r * (1 - w0) + w0) * k, (bulbC.g * (1 - w0) + w0) * k, (bulbC.b * (1 - w0) + w0) * k);
    const nB = hang.length + strs.reduce((s, o) => s + o.pts.length - 2, 0);
    const mRod = inst(this.gRod, this.mDark, hang.length), mSh = inst(this.gShade, this.mShade, hang.length), mB = this.mB = inst(this.gBulb, this.mBulb, nB), mS = inst(this.gSconce, this.mDark, wall.length), mT = inst(this.gTube, this.mBulb, wall.length);
    let bi = 0; const flat = _q.identity().clone();
    hang.forEach((h, i) => {
      mRod.setMatrixAt(i, _m.compose(_p.set(h.x, h.y, h.z), flat, _s.set(1, 1, 1))); mSh.setMatrixAt(i, _m);
      mB.setMatrixAt(bi, _m.compose(_p.set(h.x, h.y - 0.18, h.z), flat, _s.setScalar(1.15))); mB.setColorAt(bi, hot(7));
      this.items.push({ cells: [h.cell], lamps: [h.lamp], parts: [[mRod, i], [mSh, i], [mB, bi]], at: [h.x, h.y - 0.2, h.z] }); bi++;
    });
    wall.forEach((h, i) => {
      _q.setFromUnitVectors(_n.set(0, 0, 1), _p.set(-h.dx, 0, -h.dz));
      mS.setMatrixAt(i, _m.compose(_p.set(h.x, h.y, h.z), _q, _s.set(1, 1, 1))); mT.setMatrixAt(i, _m.compose(_p.set(h.x - h.dx * 0.06, h.y, h.z - h.dz * 0.06), _q, _s)); mT.setColorAt(i, hot(6));
      this.items.push({ cells: [h.cell], lamps: [h.lamp], parts: [[mS, i], [mT, i]], at: [h.x, h.y, h.z] });
    });
    for (const s of strs) {
      const parts = [], ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(s.pts), this.mWire); ln.userData = { own: true }; this.group.add(ln);
      for (let k = 1; k < s.pts.length - 1; k++) { const p = s.pts[k]; mB.setMatrixAt(bi, _m.compose(_p.set(p.x, p.y - 0.07, p.z), flat, _s.setScalar(1.05))); mB.setColorAt(bi, hot(5.2)); parts.push([mB, bi]); bi++; }
      const c = s.pts[s.pts.length >> 1]; this.items.push({ cells: s.cells, lamps: s.lamps, parts, line: ln, at: [c.x, c.y, c.z], pts: s.pts });
    }
    w.glow.setLamps(lamps);
    this.count = { hang: hang.length, wall: wall.length, str: strs.length, neon: this.neon.length };
  }

  update(dt) {
    this.t += dt;
    for (const n of this.neon) {                                               // 霓虹燈：平常微微抖動，有一塊接觸不良
      const t = this.t + n.ph; let k = 0.94 + 0.06 * Math.sin(t * 47);
      if (n.bad) { const q = Math.sin(t * 1.3) + Math.sin(t * 3.7) * 0.6; if (q > 1.15) k *= Math.sin(t * 60) > 0 ? 0.25 : 1; }
      n.mat.uniforms.uK.value = k;
    }
    const w = this.world;
    if (this.rev === w.rev) return;
    this.rev = w.rev;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.cells.every((c) => w.types[c])) continue;
      this.items.splice(i, 1); this.broken = true;
      for (const [m, k] of it.parts) { m.setMatrixAt(k, _zero); m.instanceMatrix.needsUpdate = true; }
      if (it.line) { this.group.remove(it.line); it.line.geometry.dispose(); }
      for (const l of it.lamps) w.glow.remove(l);
      for (const p of it.pts ? it.pts.filter((_, k) => k % 3 === 1) : [new THREE.Vector3(...it.at)]) for (let k = 0; k < (it.pts ? 2 : 8); k++) this.fx.glowP.spawn(p.x, p.y, p.z, (Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3, 0.05, 0.015, 0.4 + Math.random() * 0.4, 9, 5, 1.6, 1, 11);
    }
  }
}
