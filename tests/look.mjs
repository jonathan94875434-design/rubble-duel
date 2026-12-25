// 畫面測試：遠景、燈光、天氣、特效。用真的顯示卡跑高畫質（其他測試用「最低」畫質，這些都是關掉的）。
//   cd tests && npm run look
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import { load, CHROME, ANGLE } from './load.mjs';
const OUT = process.argv[2] || 'shots'; mkdirSync(OUT, { recursive: true });
const BASE = (process.env.BASE || 'http://localhost:8765/').replace(/\/?$/, '/');
const ok = (n, c, x = '') => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x === '' ? '' : '  → ' + x}`); if (!c) process.exitCode = 1; };
const errs = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--ignore-gpu-blocklist', '--use-angle=' + ANGLE, '--enable-gpu', '--mute-audio'], defaultViewport: { width: 1280, height: 720 }, protocolTimeout: 90000 });
const open = async (q) => {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errs.push('[pageerror] ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' || /THREE|shader/i.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await page.evaluateOnNewDocument((id) => localStorage.setItem('rubble.quality', JSON.stringify(id)), q);
  await load(page, BASE + '?nolock=1');
  // 畫一格再把縮小的畫面讀回來：平均亮度、全黑和全白的比例
  await page.evaluate(() => {
    window.__look = () => {
      const g = __game, gl = g.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
      g.post.render(g.scene, g.camera, null, 0.016, 0); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let s = 0, b = 0, t = 0, n = 0; for (let i = 0; i < px.length; i += 4 * 97) { const l = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255; s += l; if (l < 0.012) b++; if (l > 0.985) t++; n++; }
      return { avg: +(s / n).toFixed(3), black: +(b / n).toFixed(3), white: +(t / n).toFixed(3) };
    };
  });
  return page;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const runMaps = async (q) => {
  const page = await open(q), ids = await page.evaluate(async () => Object.entries((await import('./js/maps.js')).MAPS).filter(([, m]) => !m.custom).map(([k]) => k));
  for (const m of ids) {
    await page.evaluate(async (id) => { const g = __game; g.setMap(id); const M = (await import('./js/maps.js')).MAPS[id], c = g.world.X * 0.25; g.debugCam = { p: [c - 13, M.ground + 7, c + 13], l: [c + 8, M.ground + 2, c - 8], fov: 80 }; }, m);
    await wait(250);
    const r = await page.evaluate(() => ({ ...__look(), back: __game.backdrop.group.children.length, lamps: __game.world.glow.lamps.length }));
    // 以前踩過：天空著色器在某些方向算出無效值，反射貼圖整張壞掉 → 地面全黑、邊緣死白
    ok(`${q}・${m}：畫面正常（不是一片黑或一片白），有遠景和燈`, r.avg > 0.1 && r.avg < 0.8 && r.black < 0.35 && r.white < 0.12 && r.back > 0 && r.lamps > 0, JSON.stringify(r));
  }
  return page;
};
const [hi, lo] = await Promise.all([runMaps('high'), runMaps('low')]);
await lo.close();

{ // 燈掛的方塊被打掉 → 燈熄滅、那一帶變暗；牆打穿 → 光漏過去
  const r = await hi.evaluate(() => {
    const g = __game, w = g.world; g.setMap('plaza');
    const it = g.decor.items.find((i) => i.cells.length === 1 && !i.pts), n0 = g.decor.items.length, l0 = w.glow.lamps.length, L = it.lamps[0], at = () => { const c = new g.fxLight.constructor(); w.glow.at3(L.x, L.y - 0.5, L.z, c); return c.r; }, a = at();
    w.damageIdx(it.cells[0], 1e6); w.update(); g.decor.update(0.016); w.glow.update(performance.now() + 1e4);
    return { a, b: at(), n: n0 - g.decor.items.length, l: l0 - w.glow.lamps.length };
  });
  ok('掛燈的方塊被打掉，燈跟著熄滅', r.n >= 1 && r.l >= 1 && r.b < r.a * 0.6, JSON.stringify(r));
  const r2 = await hi.evaluate(() => {
    const g = __game, w = g.world; w.types.fill(0); w.hp.fill(0); w.box(0, 0, 0, w.X - 1, 0, w.Z - 1, 1); w.box(30, 1, 20, 30, 12, 40, 4); w.light.recompute();
    const c = new g.fxLight.constructor(), L = { x: 14, y: 2, z: 15.2, r: 7, c: [1, 1, 1] }; w.glow.setLamps([L]);
    const at = () => w.glow.at3(16.2, 2, 15.2, c).r, before = at(); w.explode(15.2, 2, 15.2, 1.6, 1e5); w.update(); w.glow.update(performance.now() + 1e5); const after = at(); g.setMap('plaza'); return { before, after };
  });
  ok('牆打穿之後，燈光會漏到另一邊', r2.before < 0.02 && r2.after > 0.1, JSON.stringify(r2));
}
{ // 裝飾是純畫面：兩種畫質的地形、碰撞一模一樣；同一張地圖每次擺出來的燈都一樣
  const h = () => { const g = __game, o = {}; for (const m of ['plaza', 'yard', 'site']) { g.setMap(m); let a = 0; for (const t of g.world.types) a = (Math.imul(a, 31) + t) | 0; o[m] = [a, g.decor.items.map((i) => i.at.map((v) => v.toFixed(2)).join()).join('|')]; } return o; };
  const mn = await open('min'), a = await hi.evaluate(h), a2 = await hi.evaluate(h), b = await mn.evaluate(h);
  ok('畫質不影響地形', Object.keys(a).every((k) => a[k][0] === b[k][0])); ok('最低畫質不擺燈', Object.values(b).every((v) => v[1] === '')); ok('同一張地圖，燈的位置每次都一樣', Object.keys(a).every((k) => a[k][1] === a2[k][1] && a[k][1].length > 0));
  await mn.close();
}
{ // 特效：爆炸有火花、有震波，幾秒後全部清乾淨；煙霧彈一樣擋視線
  const r = await hi.evaluate(async () => {
    const g = __game, fx = g.fx; g.setMap('plaza'); const c = g.camera.position, x = c.x + 4, y = 3, z = c.z - 4; fx.explosion(x, y, z, 3); fx.update(0.016, g.camera, 720, g.fxLight);
    const live = fx.sparks.geo.instanceCount, shock = g.post.shocks.some((s) => s.t < 0.2); for (let i = 0; i < 300; i++) fx.update(0.02, g.camera, 720, g.fxLight);
    fx.smokeCloud(x, y, z, 3, 9000, 5); fx.clouds[0].t0 -= 2000; const blk = fx.smokeBlocked(x - 8, y + 1, z, x + 8, y + 1, z), opn = fx.smokeBlocked(x - 8, y + 9, z, x + 8, y + 9, z); fx.clear();
    return { live, shock, left: fx.sparks.geo.instanceCount, blk, opn };
  });
  ok('爆炸噴出火花並觸發震波，之後會清乾淨', r.live > 40 && r.shock && r.left === 0, JSON.stringify(r)); ok('煙霧彈照樣擋視線（只擋煙的範圍）', r.blk === true && r.opn === false);
}
{ // 煙的邊緣是打散的，但遊戲判定「被煙擋住」的範圍裡，畫面上也要真的看不到（背後放一片洋紅色，數漏出來的像素）
  const r = await hi.evaluate(async () => {
    const T = await import('./vendor/three.module.min.js'), g = __game, fx = g.fx, R = 3, D = 12, rr = g.renderer, gl = rr.getContext(), sum = [0, 0]; let n = 0; g.setMap('plaza');
    for (let seed = 1; seed <= 4; seed++) {
      fx.clearClouds(); fx.smokeCloud(16, 14, 16, R, 9000, seed); const c = fx.clouds[0]; c.t0 -= 2500; fx.update(0.016, g.camera, 720, g.fxLight);
      for (let a = 0; a < 3; a++) {
        const S = new T.Scene(), t = a * 2.1 + 0.4, cam = new T.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 100); S.background = new T.Color(1, 0, 1); S.add(c.group); S.add(new T.HemisphereLight(0xffffff, 0xffffff, 1));
        cam.position.set(c.x + Math.cos(t) * D, c.y + 0.5, c.z + Math.sin(t) * D); cam.lookAt(c.x, c.y, c.z); cam.updateMatrixWorld(); rr.setRenderTarget(null); rr.render(S, cam);
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); n++;
        [0.8, 0.894].forEach((k, q) => { const rad = (Math.tan(Math.asin((k * R) / D)) / Math.tan(Math.PI / 9)) * h / 2; let all = 0, see = 0; for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) { const dx = i - w / 2, dy = j - h / 2; if (dx * dx + dy * dy > rad * rad) continue; all++; const o = (j * w + i) * 4; if (px[o] > 200 && px[o + 2] > 200 && px[o + 1] < 40) see++; } sum[q] += (100 * see) / all; });
      }
    }
    fx.clearClouds(); return sum.map((v) => +(v / n).toFixed(2));
  });
  ok('煙霧彈判定擋住的地方，畫面上也看不穿（外圍還有一層軟煙蓋著）', r[0] < 1 && r[1] < 6.5, `漏出 ${r[0]}%／${r[1]}%`);
}
ok('沒有著色器或程式錯誤', errs.length === 0, [...new Set(errs)].slice(0, 4).join(' | '));
await browser.close();
