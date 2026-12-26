import * as THREE from 'three';
import { RemotePlayer } from './remote.js';
import { buildGun } from './gunmodel.js';

// 造型選單的小圖：用一個臨時的小畫布把每個造型的胸像、每種武器塗裝的步槍拍下來（跟遊戲裡同一個模型），拍完就把畫布釋放掉。
// 一次只拍一個、中間讓畫面喘口氣，所以打開選單不會卡住；開不了第二個畫布就不給圖，選單會退回色塊。
const W = 184, H = 214;
export function shootPortraits(ids, teamColor, onShot, wskins, onGun) {
  let r = null; const c = document.createElement('canvas'); c.width = W; c.height = H;
  try { r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true }); } catch { return; }
  r.setClearColor(0x000000, 0); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  // 攝影棚：上方一片柔光、左邊暖、右後冷，金屬和面鏡才有東西可以反射
  const env = new THREE.Scene(), panel = (x, y, z, w, h, col) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  env.add(new THREE.Mesh(new THREE.SphereGeometry(40, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 0.18, 0.22), side: THREE.BackSide })));
  panel(0, 20, -8, 18, 12, new THREE.Color(5, 5, 5.2)); panel(-18, 6, -14, 10, 16, new THREE.Color(3.4, 3, 2.5)); panel(18, 6, 8, 8, 18, new THREE.Color(1.6, 2.4, 3.6));
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(env, 0.02, 1, 100).texture; scene.environmentIntensity = 0.9;
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3430, 0.8)); const key = new THREE.DirectionalLight(0xfff0dc, 3); key.position.set(-2.2, 3.2, -3); const rim = new THREE.DirectionalLight(0x9cc4ff, 3.2); rim.position.set(2.6, 2.2, 2.4); scene.add(key, rim);
  const cam = new THREE.PerspectiveCamera(23.5, W / H, 0.1, 20); cam.position.set(-0.95, 1.72, -2.15); cam.lookAt(0.0, 1.51, 0);
  const rp = new RemotePlayer(scene, teamColor); rp.group.visible = true; rp.setWeapon('none'); rp.alive = true;
  const GW = 384, GH = 146, gcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20), pivot = new THREE.Group(), box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3(); pivot.rotation.set(0.12, 0.3, 0);
  const jobs = [...ids.map((id) => () => {
    rp.applySkin(id, teamColor); rp.far = false; rp.emW = 1; rp.time = 0; rp._pose(0); rp.cloth.reset(); rp.cloth.update(0, rp); r.render(scene, cam); onShot(id, c.toDataURL('image/png'));
  }), () => { rp.group.visible = false; r.setSize(GW, GH, false); key.position.set(3, 3, 1.5); scene.add(pivot); }, ...wskins.map((w) => () => {   // 槍：從右邊看過去的側面照
    const g = buildGun('ar', w); pivot.clear(); pivot.add(g); pivot.updateMatrixWorld(true); box.setFromObject(pivot); box.getSize(size); box.getCenter(mid);
    const h = Math.max(size.y * 0.5, (size.z * 0.5) / (GW / GH)) * 1.1; gcam.left = -h * (GW / GH); gcam.right = h * (GW / GH); gcam.top = h; gcam.bottom = -h; gcam.updateProjectionMatrix(); gcam.position.set(mid.x + 5, mid.y, mid.z); gcam.lookAt(mid);
    r.render(scene, gcam); onGun(w, c.toDataURL('image/png'));
  })];
  const next = (i) => {
    if (i >= jobs.length) { pm.dispose(); r.dispose(); if (r.forceContextLoss) r.forceContextLoss(); return; }
    try { jobs[i](); } catch { /* 這一張拍不到就留色塊 */ }
    setTimeout(() => next(i + 1), 16);
  };
  next(0);
}
