// 地形測試：每張地圖 1) 對稱 2) 出生點平坦、不泡在水裡 3) 補給品、每個出生點都走得到 4) 爬不上地圖邊緣 5) 兩台電腦蓋出來一樣
// 用法：BASE=http://127.0.0.1:8765/ node terrain.mjs [地圖,地圖]
import puppeteer from 'puppeteer-core';
import { load, CHROME } from './load.mjs';
const BASE = (process.env.BASE || 'http://localhost:8765/').replace(/\/?$/, '/');
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'], defaultViewport: { width: 640, height: 360 }, protocolTimeout: 60000 });
const p = await b.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.evaluateOnNewDocument(() => localStorage.setItem('rubble.quality', '"min"'));
await load(p, BASE + '?nolock=1');
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n} ${x}`); };
const WALLTOP = new Set(['plaza', 'quarry', 'site']), ODD = { lanes: 16, quarry: 212 };        // ODD：本來就不對稱的幾格（中間的木箱、礦工小屋的樓梯）
const SYM = { plaza: 'rot', lanes: 'mir', yard: 'rot', quarry: 'mir', castle: 'rot', valley: 'rot', dust: 'none', site: 'rot4' };
for (const id of (process.argv[2] || Object.keys(SYM).join(',')).split(',')) {
  const r = await p.evaluate(async (id, sym) => {
    const g = __game, M = (await import('./js/maps.js')).MAPS[id], w = g.world; w.reset(id); const { X, Y, Z } = w, h1 = w.types.slice(), wl1 = w.wl.slice(), nt = w.trees.length; w.reset(id); let same = true; for (let i = 0; i < h1.length; i++) if (h1[i] !== w.types[i]) same = false;
    const im = { rot: (x, z) => [X - 1 - x, Z - 1 - z], mir: (x, z) => [x, Z - 1 - z], rot4: (x, z) => [X - 1 - z, x] }[sym]; let diff = 0, wd = 0, at = '';
    const CTR = id === 'site' ? (y) => y >= 31 : () => false;                                    // 工地塔吊的吊臂本來就是一直線
    if (im) for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) { const [a, c] = im(x, z); if (h1[x + X * (z + Z * y)] !== h1[a + X * (c + Z * y)] && !CTR(y)) { diff++; if (!at) at = `${x},${y},${z}`; } if (!y && Math.abs(wl1[x + z * X] - wl1[a + c * X]) > 1e-4) wd++; }
    // 走路：人寬 0.6 公尺 → 看成站在格線交點、佔 2×2 格；一次最多往上 1.5 公尺（蹲跳），往下不限；身高站著 4 格、蹲著 3 格
    const S = (x, y, z) => w.types[x + X * (z + Z * y)] !== 0, col = (x, y, z) => S(x, y, z) || S(x - 1, y, z) || S(x, y, z - 1) || S(x - 1, y, z - 1), key = (x, y, z) => x + X * (z + Z * y);
    const seen = new Uint8Array(X * Y * Z), q = [], drop = (x, y, z) => { while (y > 1 && !col(x, y - 1, z)) y--; return y; }, start = (o) => { const x = Math.round(o.x / 0.5), z = Math.round(o.z / 0.5); return [x, drop(x, Math.round(o.y / 0.5), z), z]; };
    const push = (x, y, z) => { const k = key(x, y, z); if (!seen[k]) { seen[k] = 1; q.push(x, y, z); } }; push(...start(M.spawns[0])); let edge = 0, ea = '';
    for (let i = 0; i < q.length; i += 3) { const x = q[i], y = q[i + 1], z = q[i + 2]; if (Math.min(x, z, X - x, Z - z) <= 1) { edge++; if (!ea) ea = [x, y, z].join(); }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, c = z + dz; if (a < 1 || c < 1 || a >= X || c >= Z) continue; for (let up = 0; up <= 3; up++) { const Y0 = y + up; if (Y0 + 3 >= Y) break; if (up && (col(x, Y0 + 2, z) || (up < 3 && col(x, y + 3, z) && false))) break; if (!col(a, Y0, c) && !col(a, Y0 + 1, c) && !col(a, Y0 + 2, c)) { push(a, drop(a, Y0, c), c); break; } } } }
    const near = (o, r = 1) => { const [x, y, z] = start(o); for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) for (let d = -1; d <= 1; d++) if (y + d > 0 && seen[key(x + a, y + d, z + c)]) return true; return false; };
    const sp = M.spawns.map((o) => { const G = Math.round(o.y / 0.5), x = Math.floor(o.x / 0.5), z = Math.floor(o.z / 0.5); for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) { if (!S(x + a, G - 1, z + c)) return `腳下有洞 ${x + a},${z + c}`; for (let y = G; y < G + 4; y++) if (S(x + a, y, z + c)) return `被擋住 ${x + a},${y},${z + c}`; if (w.wl[x + a + (z + c) * X] > 0) return '泡在水裡'; } return ''; }).filter(Boolean);
    const pk = M.pickups.map((o, i) => { const x = Math.floor(o.x / 0.5), z = Math.floor(o.z / 0.5), y = Math.round(o.y / 0.5); return S(x, y, z) || S(x, y + 1, z) ? `${i} 埋在方塊裡` : !S(x, y - 1, z) ? `${i} 浮在空中` : !near(o) ? `${i} 走不到` : ''; }).filter(Boolean);
    // 掉下去的地方都要爬得出來（只用一般跳 1 公尺，不用蹲跳）：從出生點走得到的每一格，都要走得回出生點
    const trap = await (async () => {
      const { Nav } = await import('./js/nav.js'), nav = new Nav(w); nav.refresh(); const { NX, mask } = nav, st = (m, y) => nav._stand(m, y), s0 = nav.nearest(M.spawns[0].x, M.spawns[0].y, M.spawns[0].z), N = NX * nav.NZ * 32, vis = new Uint8Array(N), Q = [s0], rev = new Map(); vis[s0] = 1;
      for (let h = 0; h < Q.length; h++) { const id = Q[h], c = (id / 32) | 0, y = id % 32, i = c % NX, k = (c / NX) | 0, m = mask[c];
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + a, nk = k + b; if (ni < 1 || nk < 1 || ni >= X || nk >= Z) continue; const nm = mask[ni + NX * nk]; let t = -1;
          if (st(nm, y)) t = y; else { for (let u = 1; u <= 2 && t < 0; u++) if (st(nm, y + u) && ((m >>> y) & ((1 << (4 + u)) - 1)) === 0) t = y + u; for (let yy = y - 1; yy >= 1 && t < 0; yy--) if (st(nm, yy)) { const n = y + 4 - yy, bits = n >= 32 ? 0xffffffff : ((1 << n) - 1) >>> 0; if (((nm >>> yy) & bits) === 0) t = yy; break; } }
          if (t < 0) continue; const e = (ni + NX * nk) * 32 + t; if (!rev.has(e)) rev.set(e, []); rev.get(e).push(id); if (!vis[e]) { vis[e] = 1; Q.push(e); } } }
      const back = new Uint8Array(N), r = [s0]; back[s0] = 1; for (let h = 0; h < r.length; h++) for (const f of rev.get(r[h]) || []) if (!back[f]) { back[f] = 1; r.push(f); }
      const T = Q.filter((v) => !back[v]); return T.length ? `${T.length} 處，例如 ${T.slice(0, 3).map((v) => { const c = (v / 32) | 0; return `(${(c % NX) / 2}, ${(v % 32) / 2}, ${((c / NX) | 0) / 2})`; }).join(' ')}` : '';
    })();
    let area = 0, all = 0; for (let k = 0; k < seen.length; k++) if (seen[k]) area++; for (let i = 0; i < w.wl.length; i++) if (w.wl[i] > 0) all++;
    return { same, trap, nt, diff, at, wd, edge, ea, sp, pk, far: M.spawns.map((o, i) => (near(o) ? '' : i)).filter((v) => v !== ''), area: Math.round(area / 4), wet: all };
  }, id, SYM[id]);
  ok(`${id}：蓋兩次一模一樣`, r.same); if (SYM[id] !== 'none') ok(`${id}：兩邊對稱`, r.diff <= (ODD[id] || 0) && r.wd === 0, r.diff || r.wd ? `差 ${r.diff} 格（${r.at}）、水 ${r.wd}` : '');
  ok(`${id}：出生點平坦、沒有積水`, !r.sp.length, r.sp.join('；')); ok(`${id}：每個出生點互通`, !r.far.length, r.far.join()); ok(`${id}：補給品都拿得到`, !r.pk.length, r.pk.join('；')); ok(`${id}：掉下去的地方都爬得出來`, !r.trap, r.trap); if (WALLTOP.has(id)) console.log(`      （${id} 本來就爬得到圍牆頂端，外面有看不見的牆）`); else ok(`${id}：爬不上地圖邊緣`, !r.edge, r.edge ? `${r.edge} 處（${r.ea}）` : '');
  console.log(`      走得到 ${r.area} 平方公尺、${r.nt} 棵樹、水面 ${r.wet / 4} 平方公尺`);
}
ok('沒有錯誤', !errs.length, errs.slice(0, 2).join('\n')); await b.close(); process.exit(bad ? 1 : 0);
