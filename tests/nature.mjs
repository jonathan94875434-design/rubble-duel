// 大自然測試：水（變慢、只流進新炸開的坑、擋不住子彈）、砍樹（整棵倒、兩台電腦一樣）、河谷的天氣（同一局兩邊一樣、會輪到每一種）
// 用法：BASE=http://127.0.0.1:8765/ node nature.mjs
import puppeteer from 'puppeteer-core';
import { load, CHROME } from './load.mjs';
const BASE = (process.env.BASE || 'http://localhost:8765/').replace(/\/?$/, '/');
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'], defaultViewport: { width: 640, height: 360 }, protocolTimeout: 60000 });
const errs = [], open = async () => { const p = await b.newPage(); p.on('pageerror', (e) => errs.push(e.message)); await p.evaluateOnNewDocument(() => localStorage.setItem('rubble.quality', '"min"')); await load(p, BASE + '?nolock=1'); return p; };
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n} ${x}`); };
const p = await open(); let r;

// ── 水 ──
r = await p.evaluate(async () => {
  const { Player } = await import('./js/player.js'), g = __game, w = g.world; w.reset('valley'); const { X, Z } = w, run = (wet) => {
    // 找一塊 7×3 格平的地方（wet = 河裡最深的地方，不然就是乾的草地），往 x 方向跑一秒
    for (let z = 45; z < 82; z++) for (let x = 14; x < 108; x++) {
      let y = 12; while (y > 0 && !w.get(x, y - 1, z)) y--; let good = true;
      for (let a = -1; a < 15 && good; a++) for (let c = -1; c <= 1 && good; c++) { const L = w.wl[x + a + (z + c) * X]; if (!w.get(x + a, y - 1, z + c) || w.get(x + a, y, z + c) || w.get(x + a, y + 1, z + c) || w.get(x + a, y + 3, z + c) || (wet ? L - y * .5 < 0.5 : L > 0)) good = false; }
      if (!good) continue; const b = new Player(w); b.spawn({ x: x * .5 + .25, y: y * .5, z: z * .5 + .25, yaw: -Math.PI / 2 }); for (let i = 0; i < 30; i++) b.update(1 / 60, { f: 1, r: 0, jump: false, crouch: false, speed: 1, grav: 1 }); const x0 = b.pos.x; for (let i = 0; i < 24; i++) b.update(1 / 60, { f: 1, r: 0, jump: false, crouch: false, speed: 1, grav: 1 }); return { v: (b.pos.x - x0) / .4, wet: b.wet, at: [x, y, z] };
    } return null; };
  const dry = run(false), wet = run(true); let s = null; if (wet) { const [x, y, z] = wet.at; s = !w.raycast(x * .5 + .25, y * .5 + 3.4, z * .5 + .25, 0, -1, 0, 3.2); }
  return { dry, wet, s };
});
ok('踩進河裡會變慢，最多慢兩成多', r.dry && r.wet && r.wet.v < r.dry.v * 0.9 && r.wet.v > r.dry.v * 0.7, JSON.stringify(r)); ok('水擋不住子彈', r.s === true);
r = await p.evaluate(() => {
  const w = __game.world, out = {}; for (const id of ['quarry', 'valley', 'castle', 'plaza', 'yard', 'dust', 'site', 'lanes']) { w.reset(id); w.rebuildDirty && 0; const a = w.wl.slice(); w.flood(); let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - w.wl[i]) > 1e-4) n++; out[id] = n; } return out;
});
ok('沒有人動地形的時候，水不會自己流到別的地方', Object.values(r).every((v) => v === 0), JSON.stringify(r));
r = await p.evaluate(() => {
  const w = __game.world, { X, Z } = w; w.reset('valley'); let c = null;
  for (let z = 6; z < Z - 6 && !c; z++) for (let x = 6; x < X - 6 && !c; x++) { const L = w.wl[x + z * X]; if (!L || w.wl[x + 1 + z * X] || w.wl[x + 3 + z * X]) continue; let y = 14; while (y > 0 && !w.get(x + 1, y - 1, z)) y--; if (y * .5 > L && y * .5 - L < 0.9 && w.get(x + 2, y - 1, z) && !w.get(x + 2, y, z)) c = [x, y, z, L]; }
  if (!c) return { none: 1 }; const [x, y, z, L] = c, wet = () => { let n = 0; for (let i = 0; i < w.wl.length; i++) if (w.wl[i] > 0) n++; return n; }, n0 = wet();
  for (let k = 1; k <= 2; k++) for (let q = y - 1; q >= y - 3 && q > 1; q--) w.damage(x + k, q, z, 1e4); for (let i = 0; i < 4; i++) w.flood(); const n1 = wet(); return { c, dug: [w.wl[x + 1 + z * X] === L, w.wl[x + 2 + z * X] === L], more: n1 - n0 };
});
ok('岸邊炸出來的坑會進水，而且只有坑裡有水', r.dug && r.dug[0] && r.dug[1] && r.more === 2, JSON.stringify(r));

// ── 斜坡 ──
r = await p.evaluate(() => {
  // 往每一種斜坡丟很多顆：從上面往下掉、斜著飛進去，都要彈開，不可以一碰到就爆，也不可以鑽進去
  const g = __game, w = g.world, C = g.combat; w.reset('plaza'); const res = { n: 0, early: 0, deep: 0 }, D = 1 / 60, V3 = g.player.pos.constructor; const boom = C.explode.bind(C); let exploded = false; C.explode = () => { exploded = true; };
  for (let k = 0; k < 160; k++) {
    const x = 6 + ((k * 7.37) % 52), z = 6 + ((k * 11.91) % 52); let y = 28; while (y > 0 && !w.get(Math.floor(x * 2), y, Math.floor(z * 2))) y--; const t = w.get(Math.floor(x * 2), y, Math.floor(z * 2)); if (![14, 15, 19, 22].includes(t)) continue;
    const a = k * 2.4, pr = { pid: 1e6 + k, def: { proj: { gravity: 18, bounce: .45, fuse: 99 }, kind: 'flash' }, pos: new V3(x, (y + 1) * .5 + 1.4, z), vel: new V3(Math.cos(a) * 9, -4, Math.sin(a) * 9), local: true, born: performance.now(), smoke: 0, mesh: { position: new V3(), rotation: { x: 0, z: 0 }, visible: true, lookAt() {} } };
    C.projectiles.length = 0; C.projectiles.push(pr); exploded = false; const rm = g.scene.remove; for (let i = 0; i < 90 && !exploded; i++) C.updateProjectiles(D); res.n++; if (exploded) res.early++;
    // 停下來的地方：不可以在牆裡、也不可以比看得到的地面低超過 10 公分
    const cx = Math.floor(pr.pos.x * 2), cy = Math.floor(pr.pos.y * 2), cz = Math.floor(pr.pos.z * 2), T = w.get(cx, cy, cz), h = w.raycast(pr.pos.x, pr.pos.y + 1, pr.pos.z, 0, -1, 0, 3); if ((T && ![12, 14, 15, 19, 22, 23].includes(T)) || (T && h && h.dist > 0 && h.dist < 0.9 && w._enter(cx, cy, cz, pr.pos.x, pr.pos.y, pr.pos.z, 0, 1, 0, 0, 0.3) === 0)) { res.deep++; res.at = [pr.pos.x, pr.pos.y, pr.pos.z, T, h && h.dist].map((v) => +(+v).toFixed(2)); } }
  C.projectiles.length = 0; C.explode = boom; return res;
});
ok('手榴彈碰到斜坡會彈開，不會一碰就爆、也不會鑽進地裡', r.n > 30 && r.early === 0 && r.deep === 0, JSON.stringify(r));

// ── 樹 ──
const fell = (pg) => pg.evaluate(async () => {
  const g = __game, w = g.world; g.setMap('valley'); await new Promise((r) => setTimeout(r, 200)); const t = w.trees[3], n0 = w.trees.filter((q) => !q.gone).length; w.damageIdx(t.cells[1], 1e4); w.rev++; for (let i = 0; i < 4; i++) { g.nature.update(0.2); } let h = 0; for (let i = 0; i < w.types.length; i++) if (w.types[i]) h = (Math.imul(h, 31) + i * 7 + w.types[i]) | 0;
  return { n0, n1: w.trees.filter((q) => !q.gone).length, left: t.cells.filter((c) => w.types[c] === 21).length, h, falling: g.nature.falling.length };
});
const p2 = await open(); const [f1, f2] = [await fell(p), await fell(p2)];
ok('打斷樹幹：整棵樹倒下來，不會有半截樹幹浮在空中', f1.n1 === f1.n0 - 1 && f1.left === 0 && f1.falling === 1, JSON.stringify(f1)); ok('砍樹之後兩台電腦的地形一模一樣', f1.h === f2.h, `${f1.h} / ${f2.h}`);

// ── 天氣 ──
const sky = (pg, n) => pg.evaluate((n) => { const g = __game, W = g.weather, out = []; g.setMap('valley'); if (!W.on) return null; for (let r = 1; r <= n; r++) for (const late of [0, 20, 41, 60, 100]) { W.start(r, late); const s = W.now(); out.push(`${s.i}:${s.k.toFixed(1)}`); } return out; }, n);
const [s1, s2] = [await sky(p, 8), await sky(p2, 8)]; ok('河谷的天氣：同一局、同一個時間，兩台電腦看到的一樣', s1 && s2 && s1.join() === s2.join()); ok('河谷的天氣：八種都會輪到', new Set(s1.map((v) => v.split(':')[0])).size === 8, [...new Set(s1.map((v) => v.split(':')[0]))].join());
r = await p.evaluate(() => { const g = __game; g.setMap('dust'); const a = g.weather.on; g.setMap('valley'); const c = g.weather.on; g.setMap('plaza'); return [a, c, g.weather.on, g.world.U.uSnow.value]; }); ok('只有河谷會變天，換到別張圖就關掉（雪也收掉）', r.join() === 'false,true,false,0', r.join());
ok('沒有錯誤', !errs.length, errs.slice(0, 2).join('\n')); await b.close(); process.exit(bad ? 1 : 0);
