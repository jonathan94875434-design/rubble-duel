import * as THREE from 'three';
import { NET, PLAYER } from './config.js';
import { clamp, lerp, lerpAngle, rayPlayer } from './util.js';
import { buildGun } from './gunmodel.js';
import { SKINS, gunSkin } from './skins.js';
import { BONES, HT, heroMat, Cloth } from './heroes.js';
import { outfit } from './outfits.js';

// 對手的身體模型（第三人稱）+ 位置插值 + 受擊判定。造型預覽的假人也用這個。
// 骨架：骨盆 → 脊椎 → 胸 → 頭；肩 → 上臂 → 前臂 → 手；髖 → 大腿 → 小腿 → 腳，另外有肩甲和裙甲的輔助骨頭。
// 身體是一張蒙皮網格（零件在 outfits.js、材質和披風在 heroes.js），一個人只要一兩個 draw call。
// 手腳都用兩節骨頭的解析 IK：先決定手要放哪（握把、護木）、腳要踩哪，再反推手肘與膝蓋，所以關節不會脫開。
// 預覽與截圖：dev/character.html、tests/shot-character.mjs

// 表情動作（name 給選單用，dur = 秒數）
export const EMOTES = {
  wave: { name: '揮手', dur: 2.4 },
  dance: { name: '跳舞', dur: 3.0 },
  salute: { name: '敬禮', dur: 2.2 },
  taunt: { name: '嘲諷', dur: 2.6 },
};

// ── 骨架尺寸（公尺，腳底 = 原點）。受擊判定盒是固定的（util.js rayPlayer）：身體到脖子 1.42、頭頂 1.82，模型要對上 ──
const HIP_Y = 0.935, HIP_X = 0.09, THIGH = 0.43, SHIN = 0.43, SOLE = 0.086;
const SPINE_Y = 0.08, CHEST_Y = 0.17, NECK_Y = 0.25, SH_X = 0.2, SH_Y = 0.235, HEAD_Y = 0.347;
const UARM = 0.3, FARM = 0.27, NECK_H = HIP_Y + SPINE_Y + CHEST_Y + NECK_Y;   // 脖子根部 1.435
const PI = Math.PI, TAU = PI * 2;
const RECEIVE_SHADOW = true;   // 角色會不會被別的東西（還有自己）的影子蓋到
const LOD_AT = 13;               // 離鏡頭幾公尺以外換成比較省的模型
const PISTOLS = new Set(['pistol', 'revolver', 'mp']);

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const frac = (x) => x - Math.floor(x);

// ───────── 姿勢用的暫存 ─────────
const _a = V3(), _b = V3(), _n = V3(), _m = V3(), _x = V3(), _y = V3(), _z = V3(), _t = V3(), _t2 = V3(), _t3 = V3();
const _mat = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _qS = new THREE.Quaternion(), _qC = new THREE.Quaternion(), _qCi = new THREE.Quaternion(), _qG = new THREE.Quaternion(), _qH = new THREE.Quaternion();
const _hip = V3(), _sR = V3(), _sL = V3(), _wR = V3(), _wL = V3(), _gp = V3(), _sole = [V3(), V3(), V3(), V3()];
const _Y = V3(0, 1, 0), _qk = new THREE.Quaternion(), _ident = BONES.map(() => new THREE.Matrix4()), _SPH = new THREE.Sphere(V3(0, 1, 0), 2.6);

// 兩節骨頭的解析 IK：root → target，中間關節（膝蓋、手肘）往 bend 的方向凸。
// up、lo 是同一個父節點底下的兩根骨頭（骨頭沿自己的 -Y 延伸）。zs：-1 = 腿（膝蓋朝骨頭的 -Z）、+1 = 手（手肘朝骨頭的 +Z）
function ik2(up, lo, root, target, bend, L1, L2, zs) {
  _a.subVectors(target, root); let d = _a.length();
  if (d < 1e-5) { _a.set(0, -1, 0); d = 1e-5; } else _a.multiplyScalar(1 / d);
  d = clamp(d, Math.abs(L1 - L2) + 0.03, (L1 + L2) * 0.999);
  _b.copy(bend).addScaledVector(_a, -bend.dot(_a));
  if (_b.lengthSq() < 1e-6) _b.set(_a.y, -_a.x, 0.3);
  _b.normalize();
  const p = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - p * p));
  _m.copy(root).addScaledVector(_a, p).addScaledVector(_b, h);            // 中間關節
  _n.crossVectors(_a, _b).multiplyScalar(-zs);                           // 鉸鏈軸 = 骨頭的 X
  _y.subVectors(root, _m).normalize(); _z.crossVectors(_n, _y);
  up.position.copy(root); up.quaternion.setFromRotationMatrix(_mat.makeBasis(_n, _y, _z));
  _t.copy(root).addScaledVector(_a, d);                                  // 實際的末端（目標太遠時會短一點）
  _y.subVectors(_m, _t).normalize(); _z.crossVectors(_n, _y);
  lo.position.copy(_m); lo.quaternion.setFromRotationMatrix(_mat.makeBasis(_n, _y, _z));
}
// 手沒握東西時的朝向：順著前臂，掌心朝 palm
function freeHand(out, loQ, palm) {
  _y.set(0, 1, 0).applyQuaternion(loQ);
  _z.copy(palm).multiplyScalar(-1).addScaledVector(_y, palm.dot(_y));
  if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1).applyQuaternion(loQ);
  _z.normalize(); _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_mat.makeBasis(_x, _y, _z));
}
// 由「Z 軸、大概的 X 軸」組出朝向（擺槍用：Z = 槍口的反方向）
function basisQ(zx, zy, zz, xx, xy, xz) {
  const z = V3(zx, zy, zz).normalize(), x = V3(xx, xy, xz), y = V3().crossVectors(z, x).normalize();
  x.crossVectors(y, z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
// 握槍時手的朝向（槍的座標系）：Y = 手腕在哪一邊（指尖的反方向）、Z = 手背朝哪
function gripQ(yx, yy, yz, zx, zy, zz) {
  const y = V3(yx, yy, yz).normalize(), z = V3(zx, zy, zz), x = V3().crossVectors(y, z).normalize();
  z.crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
const GRIP_R = gripQ(0, -0.32, 1, 1, 0, 0);            // 右手握握把：手指往前繞，掌心朝左
const GRIP_L = gripQ(-0.75, -0.3, 0.6, 0, -1, 0);      // 左手托護木：掌心朝上
const GRIP_LP = gripQ(0.2, -0.32, 1, -1, 0, 0);        // 手槍的輔助手：從左邊包住右手
const PALM = V3(0, -0.062, -0.032);                    // 掌心（手的座標系）
const PIVOT = V3(0, SH_Y, 0);                          // 舉槍的轉軸：兩肩連線的中點（胸的座標系）

// 各類武器的持槍姿勢。g = 握把相對轉軸的位置（槍口朝 -Z）、blade = 上身側轉（負的 = 左肩在前）、
// head = 頭的 [低頭, 轉, 歪]、pr/pl = 右/左手肘往哪凸、pk = 俯仰跟多少、kick = 後座力的上揚
const HOLD = {
  rifle: { g: V3(0.122, 0.005, -0.29), blade: -0.5, head: [-0.12, -0.1, -0.2], pr: V3(0.5, -0.85, 0.25), pl: V3(-0.3, -0.9, 0.2), pk: 1, kick: 0.045, shL: 0.035 },
  pistol: { g: V3(0.02, 0.06, -0.49), blade: -0.12, head: [-0.02, 0, 0], pr: V3(0.6, -0.8, 0.1), pl: V3(-0.6, -0.8, 0.1), pk: 1, kick: 0.13, shL: 0 },
  launcher: { g: V3(0.19, 0.03, -0.2), blade: -0.3, head: [-0.02, -0.05, 0.1], pr: V3(0.7, -0.7, 0.2), pl: V3(-0.3, -0.9, 0.2), pk: 1, kick: 0.03, shL: 0.03 },
  knife: { g: V3(0.2, -0.3, -0.3), blade: 0.22, head: [-0.04, 0, 0], pr: V3(0.7, -0.3, 0.7), pl: V3(-0.6, -0.7, 0.4), pk: 0.45, kick: 0.02, shL: 0 },
};
// 收槍（做表情時）：長槍斜背在胸前、槍口朝左下；手槍和刀收在右腰
const STOW_LONG = { p: V3(0.07, 0.05, -0.215), q: basisQ(0.5, 0.86, 0.05, 0, 0, -1) };
const STOW_SIDE = { p: V3(0.215, -0.34, -0.02), q: basisQ(0, 1, 0.12, 1, 0, 0) };
// 倒地後槍躺在右手邊（sign：+1 仰躺、-1 趴著）
const DEADGUN = {
  1: { p: V3(SH_X + 0.36, SH_Y - 0.2, 0.085), q: basisQ(-0.55, 0.83, 0, 0, 0, -1) },
  [-1]: { p: V3(SH_X + 0.3, SH_Y + 0.22, -0.12), q: basisQ(-0.5, -0.86, 0, 0, 0, 1) },
};
const RELAX_R = V3(0.045, -0.52, -0.05), RELAX_L = V3(-0.045, -0.52, -0.05);

export class RemotePlayer {
  constructor(scene, color) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    // 關節。fall/rig 平常不動，倒地動畫才用（fall 轉向 + 墊高，rig 往後或往前倒）
    const J = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
    this.fall = J(this.group); this.rig = J(this.fall);
    this.pelvis = J(this.rig, 0, HIP_Y, 0); this.spine = J(this.pelvis, 0, SPINE_Y, 0); this.chest = J(this.spine, 0, CHEST_Y, 0);
    this.waist = J(this.spine); this.torso = J(this.chest);              // 只轉外觀（側身），不影響骨架
    this.head = J(this.chest, 0, HEAD_Y, -0.005);
    const limb = (parent, len) => { const up = J(parent), lo = J(parent); return { up, lo, end: J(lo, 0, -len, 0) }; };
    this.armR = limb(this.chest, FARM); this.armL = limb(this.chest, FARM);
    this.legR = limb(this.rig, SHIN); this.legL = limb(this.rig, SHIN);
    this.gunHolder = J(this.chest);
    this.bone = {
      pelvis: this.pelvis, spine: this.waist, torso: this.torso, head: this.head,
      uaR: this.armR.up, faR: this.armR.lo, haR: this.armR.end, uaL: this.armL.up, faL: this.armL.lo, haL: this.armL.end,
      thR: this.legR.up, shR: this.legR.lo, ftR: this.legR.end, thL: this.legL.up, shL: this.legL.lo, ftL: this.legL.end,
    };
    for (const [n, s] of [['R', 1], ['L', -1]]) { this.bone['sp' + n] = J(this.chest); this.bone['k' + n] = J(this.pelvis, s * 0.155, 0.05, 0); }
    this.bone.kF = J(this.pelvis, 0, 0.05, -0.122); this.bone.kB = J(this.pelvis, 0, 0.05, 0.128);
    for (const n in this.bone) this.bone[n].name = n;
    // 身體（一張蒙皮網格）和披風。零件的座標本來就寫在骨頭上，所以綁定矩陣全部是單位矩陣
    this.mat = heroMat(); this.capeMat = heroMat({ cape: true });
    const sm = this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), this.mat);
    sm.bind(new THREE.Skeleton(BONES.map((n) => this.bone[n]), _ident), new THREE.Matrix4()); sm.boundingSphere = _SPH.clone(); sm.castShadow = true; sm.receiveShadow = RECEIVE_SHADOW; this.group.add(sm);
    sm.onBeforeRender = (r, sc, cam) => { const e = cam.matrixWorld.elements, p = this.group.position, far = Math.hypot(e[12] - p.x, e[13] - p.y - 1, e[14] - p.z) * (cam.fov ? cam.fov / 80 : 1) > LOD_AT * this.group.scale.x; if (far !== this.far) { this.far = far; this._lod = true; } };   // 遠的換成零件比較粗的版本（下一幀才換）
    const cm = new THREE.Mesh(new THREE.BufferGeometry(), this.capeMat); cm.castShadow = true; cm.receiveShadow = RECEIVE_SHADOW; cm.frustumCulled = false; cm.visible = false; this.group.add(cm); this.cloth = new Cloth(cm);
    this.gunKey = null; this.guns = {}; this.gun = null; this.kind = 'rifle'; this.gripL = V3(0, -0.02, -0.3); this.gripR = V3(0, -0.046, -0.016); this.eyeZ = 0.2; this.muzY = 0.05; this.gripLP = V3(-0.016, -0.05, -0.012);

    this.buf = []; this.showYaw = null;
    this.pos = new THREE.Vector3(); this.yaw = 0; this.pitch = 0;
    this.alive = false; this.weapon = 'ar'; this.wskin = 'stock'; this.skin = null; this.teamColor = color;
    this.walk = 0; this.lastPos = new THREE.Vector3(); this.flash = 0;
    this.crouched = false; this.grounded = true; this.cr = 0; this.speed = 0;
    this.justLanded = false; this.airT = 0;
    // 動畫狀態
    this.time = 0; this.move = 0; this.air = 0; this.land = 0; this.kick = 0; this.mdx = 0; this.mdz = -1; this.wasGround = true;
    this.emoteId = null; this.emoteT = 0; this.emW = 0; this.throwT = -1; this.meleeT = -1;
    this.dead = false; this.deadT = 0; this.deadW = 0; this.fallYaw = 0; this.fallSign = 1; this.fallX = 0; this.fallZ = 1; this.groundY = 0; this.vy = 0;
    this.backDepth = 0.175;
    // 每一幀要解的目標（胸 / rig 座標系）
    this.P = {
      fL: V3(), fR: V3(), kL: V3(), kR: V3(), rT: V3(), lT: V3(), rP: V3(), lP: V3(), rPalm: V3(), lPalm: V3(),
      gunP: V3(), gunQ: new THREE.Quaternion(),
    };
    this.applySkin('recruit', color);
    this.setWeapon('ar', 'stock');
    this._pose(0);
  }

  // ───────── 造型 ─────────
  applySkin(id, teamColor = this.teamColor) {
    const key = SKINS[id] ? id : 'recruit';
    if (this.skin === id && this.teamColor === teamColor && this._skinKey === key) return;
    this.skin = id; this.teamColor = teamColor;
    for (const m of [this.mat, this.capeMat]) m.userData.U.uTeam.value.setHex(teamColor);
    if (this._skinKey === key) return; this._skinKey = key;
    const o = outfit(key).o; this.mat.userData.U.uWear.value = o.wear;
    this.backDepth = o.back;   // 仰躺時背後墊多高
    this._setGeo(); this.cloth.set(o.cape || null, o.pal);
  }
  _setGeo() { this._lod = false; const f = outfit(this._skinKey); this.mesh.geometry = this.far ? f.lo : f.geo; }

  setColor(c) { this.applySkin(this.skin || 'recruit', c); }
  setThird() { /* 保留給之後用 */ }

  // look：塗裝字串或整個造型物件（記下來，之後換槍時用同一套造型算這把槍的塗裝）
  setWeapon(id, look = this.wskin) {
    const wskin = gunSkin(look, id), key = id + '|' + wskin;
    this.wskin = look;
    if (key === this.gunKey) return;
    if (this.gun) this.gun.visible = false;
    if (!(key in this.guns)) {
      let g = null;
      try { g = buildGun(id, wskin); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = RECEIVE_SHADOW; } }); this.gunHolder.add(g); }
      catch { g = null; }   // 還沒有這把的模型（例如小刀）→ 空手
      this.guns[key] = g;
    }
    const g = this.gun = this.guns[key], ud = (g && g.userData) || {};
    if (g && ud.model === 'karambit') g.rotation.x = Math.PI;   // 爪刀反手握（刀從小指那一側出來）
    if (g) g.visible = true;
    this.gunKey = key; this.weapon = id;
    // 槍的握法：新模型會在 userData 給 kind / gripL；沒有就照武器代號猜
    this.kind = HOLD[ud.kind] ? ud.kind : id === 'knife' ? 'knife' : id === 'rocket' ? 'launcher' : PISTOLS.has(id) ? 'pistol' : 'rifle';
    if (ud.gripL && ud.gripL.isVector3) this.gripL.copy(ud.gripL);
    else if (this.kind === 'launcher') this.gripL.set(0, -0.06, -0.24);
    else this.gripL.set(0, -0.02, -0.3);
    this.gripLP.set(-0.016, -0.05, -0.012);   // 手槍的輔助手：包在右手外面
    this.gripR.set(0, -0.046, -0.016);   // 槍的原點在虎口，掌心在它的前下方
    this.eyeZ = Number.isFinite(ud.eyeZ) ? ud.eyeZ : 0.2;
    this.muzY = ud.muzzle ? ud.muzzle.y : 0.05;
  }

  // 收到對手位置封包：[x, y, z, yaw, pitch, 武器, 旗標(1=蹲 2=著地)]
  push(s) {
    this.buf.push({ t: performance.now(), x: s[0], y: s[1], z: s[2], yaw: s[3], pitch: s[4], f: s[6] === undefined ? 2 : s[6] });
    if (this.buf.length > 30) this.buf.shift();
  }
  clearBuffer() { this.buf.length = 0; this.crouched = false; this.grounded = true; this.cr = 0; this.speed = 0; this.airT = 0; }

  // ───────── 動作觸發 ─────────
  // 倒地：往水平方向 (dx, dz) 倒（世界座標；不給 = 往後倒）。groundY = 腳下地面的高度，空中被打死時屍體會掉到那裡
  die(dx, dz, groundY = this.pos.y) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    let lx = 0, lz = 1;
    if (Number.isFinite(dx) && Number.isFinite(dz) && Math.hypot(dx, dz) > 1e-4) { const l = Math.hypot(dx, dz); lx = (dx * c - dz * s) / l; lz = (dx * s + dz * c) / l; }
    this.fallX = lx; this.fallZ = lz;
    // 方向偏向背後或側面 → 轉過去仰躺；偏向正面 → 往前趴
    if (lz >= -0.25) { this.fallSign = 1; this.fallYaw = Math.atan2(lx, lz); } else { this.fallSign = -1; this.fallYaw = Math.atan2(-lx, -lz); }
    this.dead = true; this.deadT = 0; this.vy = 0; this.groundY = Math.min(groundY, this.pos.y);
    this.emoteId = null; this.emoteT = 0; this.throwT = -1; this.meleeT = -1;
  }
  revive() {
    this.dead = false; this.deadT = 0; this.deadW = 0; this.emoteId = null; this.emoteT = 0; this.emW = 0; this.throwT = -1; this.meleeT = -1;
    this.kick = 0; this.land = 0; this.air = 0; this.flash = 0;
    this._setFlash(0); this.cloth.reset();
    this.fall.position.set(0, 0, 0); this.fall.rotation.set(0, 0, 0); this.rig.rotation.set(0, 0, 0);
    this._pose(0);
  }
  fireKick() { this.kick = 1; }
  throwAnim() { if (!this.dead) this.throwT = 0; }
  meleeAnim() { if (!this.dead) this.meleeT = 0; }
  emote(id) {
    if (!EMOTES[id] || this.dead) return false;
    this.emoteId = id; this.emoteT = EMOTES[id].dur; return true;
  }
  hitFlash() { this.flash = 0.12; }

  update(dt) {
    const rt = performance.now() - NET.INTERP_MS;
    const b = this.buf;
    this.justLanded = false;
    if (b.length && !this.dead) {
      let i = b.length - 1;
      while (i > 0 && b[i].t > rt) i--;
      const a = b[i], c = b[Math.min(i + 1, b.length - 1)];
      const k = c.t > a.t ? Math.min(1, Math.max(0, (rt - a.t) / (c.t - a.t))) : 1;
      this.pos.set(lerp(a.x, c.x, k), lerp(a.y, c.y, k), lerp(a.z, c.z, k));
      this.yaw = lerpAngle(a.yaw, c.yaw, k); this.pitch = lerp(a.pitch, c.pitch, k);
      const f = k > 0.5 ? c.f : a.f, g = !!(f & 2);
      if (g && !this.grounded && this.airT > 0.3) this.justLanded = true;
      this.airT = g ? 0 : this.airT + dt;
      this.crouched = !!(f & 1); this.grounded = g;
    }
    if (this.dead && this.pos.y > this.groundY) {   // 空中被打死：屍體掉到地上（位置不再跟封包走）
      this.vy -= PLAYER.GRAVITY * dt; this.pos.y = Math.max(this.groundY, this.pos.y + this.vy * dt);
    }
    this.cr += ((this.crouched ? 1 : 0) - this.cr) * Math.min(1, dt * 14);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.showYaw ?? this.yaw;   // showYaw：造型選單的展示台自己轉
    const mx = this.pos.x - this.lastPos.x, mz = this.pos.z - this.lastPos.z;
    const sp = Math.hypot(mx, mz) / Math.max(dt, 1e-3);
    this.speed = lerp(this.speed, Math.min(sp, 14), Math.min(1, dt * 10));
    this.lastPos.copy(this.pos);

    // ── 動畫的時間與混合 ──
    const k10 = Math.min(1, dt * 10);
    this.time += dt;
    if (sp > 0.4 && sp < 30 && !this.dead) {   // 移動方向（相對面向），腿往那邊跨
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), l = Math.hypot(mx, mz);
      this.mdx = lerp(this.mdx, (mx * c - mz * s) / l, k10); this.mdz = lerp(this.mdz, (mx * s + mz * c) / l, k10);
      this.walk += TAU * (0.55 + 0.21 * Math.min(this.speed, 9)) * dt;
    }
    this.move += (smooth((this.speed - 0.25) / 0.9) - this.move) * Math.min(1, dt * 12);
    this.air += ((this.grounded ? 0 : 1) - this.air) * Math.min(1, dt * (this.grounded ? 16 : 9));
    if (this.grounded && !this.wasGround && this.air > 0.5) this.land = 1;   // 落地時膝蓋緩衝一下
    this.wasGround = this.grounded;
    this.land *= Math.exp(-dt * 9); this.kick *= Math.exp(-dt * 15);
    if (this.emoteT > 0) { this.emoteT = Math.max(0, this.emoteT - dt); if (this.emoteT === 0) this.emoteId = null; }
    this.emW += ((this.emoteT > 0.22 ? 1 : 0) - this.emW) * Math.min(1, dt * 9);
    if (this.emW < 0.002 && !this.emoteId) this.emW = 0;
    if (this.throwT >= 0) { this.throwT += dt; if (this.throwT > 0.46) this.throwT = -1; }
    if (this.meleeT >= 0) { this.meleeT += dt; if (this.meleeT > 0.44) this.meleeT = -1; }
    if (this.dead) { this.deadT += dt; this.deadW = smooth(this.deadT / 0.22); }
    this._pose(dt);

    if (this.flash > 0 || this._flashOn) {
      this.flash -= dt; const e = Math.max(0, this.flash) * 4; this._flashOn = e > 0;
      this._setFlash(e);
    }
    HT.value = performance.now() / 1000 % 3600;
    if (this._lod) this._setGeo();
    this.cloth.update(dt, this);
  }
  _setFlash(e) { this.mat.userData.U.uFlash.value = e; this.capeMat.userData.U.uFlash.value = e; }

  // ───────── 每一幀擺姿勢 ─────────
  _pose() {
    const P = this.P, T = this.time, kind = this.kind, H = HOLD[kind];
    const cr = this.dead ? this.cr * (1 - smooth(this.deadT / 0.45)) : this.cr;   // 蹲著被打死：倒下的過程中身體攤開
    const dw = this.deadW, em = smooth(this.emW) * (1 - dw), aw = (1 - em) * (1 - dw);
    const sp = this.speed * (1 - dw), run = Math.min(1.25, sp / PLAYER.SPEED), mv = this.move * (1 - dw);
    const air = this.air * (1 - dw), ph = this.walk, fwd = -this.mdz, sd = this.mdx;
    const pitch = clamp(this.pitch, -1.45, 1.45) * aw, kick = this.kick * (1 - dw);
    const still = 1 - mv, fs = this.fallSign;

    // ── 軀幹：角度 ──
    let pelX = -0.05 * run * fwd - 0.15 * cr, pelY = -0.1 * run * Math.cos(ph) * fwd * mv, pelZ = Math.sin(T * 0.55) * 0.02 * still * aw;
    let spX = -0.13 * run * fwd - 0.2 * cr + pitch * 0.14, spZ = -0.07 * run * sd - pelZ;
    let chX = -0.05 * cr + pitch * 0.2 + 0.02 * kick + Math.sin(T * 1.7) * 0.008, chZ = 0;
    let blade = H.blade * aw;
    // 脖子根部的位置（受擊判定盒跟著它：蹲下低 0.5）
    const bob = -0.024 * run * Math.cos(2 * (ph - 1.19)) * mv;
    let nx = 0, ny = NECK_H - 0.5 * cr - 0.03 * run * (1 - cr) + bob + Math.sin(T * 1.7) * 0.003 - this.land * 0.08 * (1 - cr * 0.5), nz = -0.012 - 0.02 * cr - 0.02 * run * fwd;
    let hdX = pitch * 0.85 + H.head[0] * aw, hdY = H.head[1] * aw, hdZ = H.head[2] * aw;

    // ── 腳：站姿 → 蹲姿（右膝跪低、右腳墊腳尖），再疊上跑步循環 ──
    const kneel = cr * still;
    P.fL.set(-0.11, 0, lerp(-0.07, -0.12, cr)); P.fR.set(0.12, 0, lerp(0.09, 0.1 + 0.16 * still, cr));
    let fpL = 0, fpR = -0.95 * kneel, fyL = 0.07, fyR = -0.26 * (1 - kneel), frL = 0, frR = 0, liftL = 0, liftR = 0;
    P.kL.set(-0.12, 0, -1); P.kR.set(0.16 + 0.3 * kneel, -0.5 * kneel, -1);
    if (mv > 0.001) {
      const A = clamp(0.05 + sp * 0.052, 0, 0.38) * (1 - 0.35 * cr) * mv, LH = clamp(0.03 + sp * 0.05, 0, 0.34) * (1 - 0.45 * cr) * mv, ST = 0.38;
      for (let i = 0; i < 2; i++) {
        const u = frac(ph / TAU + i * 0.5); let c, lift = 0, toe;
        if (u < ST) { const k = u / ST; c = lerp(0.8, -1, k); toe = k < 0.15 ? 0.22 * (1 - k / 0.15) : k > 0.6 ? -0.55 * (k - 0.6) / 0.4 : 0; }   // 著地：腳往後蹬，最後腳跟離地
        else { const k = (u - ST) / (1 - ST), e = smooth(k); c = lerp(-1, 0.8, e); lift = Math.sin(PI * Math.pow(k, 0.8)); toe = lerp(-0.55 - 0.45 * run, 0.22, e); } // 騰空：後踢 → 往前跨
        const f = i ? P.fR : P.fL;
        f.x += sd * c * A * 0.45; f.z += -fwd * c * A;
        if (i) { fpR += toe * mv * (0.4 + 0.6 * Math.min(1, run * 1.5)); liftR = lift * LH; } else { fpL += toe * mv * (0.4 + 0.6 * Math.min(1, run * 1.5)); liftL = lift * LH; }
      }
      P.fL.x = Math.min(P.fL.x, -0.04); P.fR.x = Math.max(P.fR.x, 0.04);
    }

    // ── 手：沒握槍時的位置（相對肩膀）──
    P.rT.copy(RELAX_R); P.lT.copy(RELAX_L); P.rP.set(0.3, 0, 1); P.lP.set(-0.3, 0, 1); P.rPalm.set(-1, 0, 0); P.lPalm.set(1, 0, 0);
    let wR = aw, wL = aw * (kind === 'knife' ? 0 : 1), stance = 0, gunYaw = 0, gunRoll = 0, gox = 0, goy = 0, goz = 0, gunPitch = 0;
    if (kind === 'knife') { P.lT.set(0.07, -0.1, -0.3); P.lP.set(-0.6, -0.7, 0.4); P.lPalm.set(0.6, 0, -0.8); }

    // ── 表情 ──
    if (em > 0 && this.emoteId) {
      const tau = EMOTES[this.emoteId].dur - this.emoteT;
      stance = em * still;
      if (this.emoteId === 'wave') {
        const w = Math.sin(tau * 10.5);
        P.rT.set(0.17 + 0.11 * w, 0.27 + 0.02 * Math.abs(w), -0.08); P.rP.set(0.7, -0.7, 0.25); P.rPalm.set(0, 0, -1);
        spZ += 0.05 * em; hdZ += -0.1 * em; hdY += -0.12 * em; chZ += 0.04 * em * w;
      } else if (this.emoteId === 'salute') {
        P.rT.set(-0.02, 0.185, -0.045); P.rP.set(1, -0.3, 0.12); P.rPalm.set(-0.25, -0.9, -0.35);
        spX += 0.03 * em; hdX += 0.04 * em;
      } else if (this.emoteId === 'dance') {
        const bt = tau * TAU * 1.9, s = Math.sin(bt / 2), s1 = Math.sin(bt);
        nx += 0.055 * s * em; ny += (-0.05 - 0.035 * Math.cos(bt)) * em; pelY += 0.3 * s * em; pelZ += 0.07 * s * em; blade += -0.4 * s * em; spZ += -0.1 * s * em;
        P.rT.set(0.06, 0.0 + 0.2 * s1, -0.3); P.lT.set(-0.06, 0.0 - 0.2 * s1, -0.3); P.rP.set(0.8, -0.6, 0.2); P.lP.set(-0.8, -0.6, 0.2);
        hdZ += 0.12 * s * em; hdX += 0.07 * Math.cos(bt) * em; hdY += -0.2 * s * em;
        fpL += -0.45 * Math.max(0, s) * stance; fpR += -0.45 * Math.max(0, -s) * stance;
      } else {   // 嘲諷：雙手攤開往自己招
        const bk = Math.max(0, Math.sin(tau * TAU * 1.5));
        P.rT.set(0.22, -0.24 + 0.17 * bk, -0.2 + 0.07 * bk); P.lT.set(-0.22, -0.24 + 0.17 * bk, -0.2 + 0.07 * bk);
        P.rP.set(0.6, -0.5, 0.7); P.lP.set(-0.6, -0.5, 0.7); P.rPalm.set(-0.2, 1, 0.3); P.lPalm.set(0.2, 1, 0.3);
        spX += 0.1 * em; chX += 0.05 * em; hdX += (0.14 + 0.07 * bk) * em; nz += 0.02 * em;
      }
      if (stance > 0) {   // 表情的站姿：敬禮立正、其餘雙腳打開
        const sal = this.emoteId === 'salute', w = sal ? 0.075 : this.emoteId === 'dance' ? 0.18 : 0.15;
        P.fL.x = lerp(P.fL.x, -w, stance); P.fR.x = lerp(P.fR.x, w, stance);
        P.fL.z = lerp(P.fL.z, sal ? 0.01 : -0.03, stance); P.fR.z = lerp(P.fR.z, sal ? 0.01 : 0.04, stance);
        if (sal) { fyL = lerp(fyL, 0.3, stance); fyR = lerp(fyR, -0.3, stance); ny += 0.012 * stance * (1 - cr); }
      }
    }

    // ── 丟東西（左手過肩）──
    if (this.throwT >= 0 && aw > 0) {
      const t = this.throwT, k1 = smooth(t / 0.13), k2 = smooth((t - 0.13) / 0.11), k3 = smooth((t - 0.27) / 0.18);
      P.lT.set(lerp(-0.06, 0.1, k2), lerp(0.21, 0.2, k2), lerp(0.15, -0.5, k2)); P.lP.set(-0.8, lerp(-0.1, -0.7, k2), 0.3); P.lPalm.set(0, lerp(0.5, -0.6, k2), -1);
      wL *= 1 - k1 * (1 - k3);
      blade += (0.35 * k1 * (1 - k2) - 0.3 * k2) * (1 - k3); chX += (0.06 * k1 * (1 - k2) - 0.1 * k2) * (1 - k3);
      goy -= 0.05 * k1 * (1 - k3); gunRoll += 0.25 * k1 * (1 - k3);
    }
    // ── 近戰（右手揮刀；拿槍時就是用槍托砸）──
    if (this.meleeT >= 0 && aw > 0) {
      const t = this.meleeT, k1 = smooth(t / 0.1), k2 = smooth((t - 0.1) / 0.12), k3 = smooth((t - 0.26) / 0.18), o = 1 - k3;
      gox += lerp(0.14 * k1, -0.3, k2) * o; goy += lerp(0.16 * k1, 0.0, k2) * o + (kind === 'knife' ? 0.14 * k1 * o : 0); goz += lerp(0.14 * k1, -0.14, k2) * o;
      gunYaw += lerp(-0.5 * k1, 1.1, k2) * o; gunRoll += lerp(-0.4 * k1, 1.0, k2) * o;
      blade += lerp(-0.3 * k1, 0.55, k2) * o; spX += -0.1 * k2 * o;
      if (kind !== 'pistol') wL *= 1 - k1 * o;
    }

    // ── 倒地 ──
    let dk2 = 0;
    if (this.dead) {
      const t = this.deadT, k1 = smooth(t / 0.2), buckle = Math.sin(PI * Math.min(1, t / 0.5));
      dk2 = smooth((t - 0.2) / 0.38);
      ny += -0.27 * buckle - 0.045 * dk2; nz += 0.05 * fs * buckle;
      spX += (fs > 0 ? -0.22 : 0.18) * buckle + 0.04 * fs * dk2; chX += 0.03 * fs * dk2; spZ += 0.06 * dk2; pelX += -0.04 * fs * dk2;
      hdX = lerp(hdX, fs > 0 ? 0.22 : -0.12, k1); hdY = lerp(hdY, fs > 0 ? 0.6 : 1.05, dk2); hdZ = lerp(hdZ, 0.12, dk2);
      // 手：先被甩出去，再攤在地上
      if (fs > 0) { P.lT.set(lerp(-0.28, -0.2, dk2), lerp(0.12, 0.2, dk2), lerp(-0.26, 0.085, dk2)); P.lP.set(-1, -0.5, lerp(0.5, 0, dk2)); P.lPalm.set(0, 0, -1); }
      else { P.lT.set(lerp(-0.3, -0.42, dk2), lerp(0.1, 0.14, dk2), lerp(0.08, -0.07, dk2)); P.lP.set(-0.3, -1, lerp(0.6, 0, dk2)); P.lPalm.set(0, 0, -1); }
      P.lT.lerp(RELAX_L, 1 - k1);
      wR = 1; wL = (1 - k1) * aw;
      // 腳：膝蓋先軟掉，倒下後攤開
      if (fs > 0) {
        P.fL.lerp(_t.set(-0.2, 0.005, -0.03), dk2); P.fR.lerp(_t.set(0.15, 0.12, -0.04), dk2);
        P.kL.lerp(_t.set(-0.6, 0, -1), dk2); P.kR.lerp(_t.set(1, 0, -0.5), dk2);
        fyL = lerp(fyL, 0.6, dk2); fyR = lerp(fyR, -0.75, dk2); fpL = lerp(fpL, -0.35, dk2); fpR = lerp(fpR, -0.3, dk2); frR = 0.3 * dk2;
      } else {
        P.fL.lerp(_t.set(-0.18, 0.02, 0.005), dk2); P.fR.lerp(_t.set(0.14, 0.07, 0.005), dk2);
        P.kL.lerp(_t.set(-1, 0, -0.2), dk2); P.kR.lerp(_t.set(1, 0, -0.2), dk2);
        fyL = lerp(fyL, 0.35, dk2); fyR = lerp(fyR, -0.4, dk2); fpL = lerp(fpL, -1.2, dk2); fpR = lerp(fpR, -1.15, dk2);
      }
    }

    // ── 騰空：收腿 ──
    if (air > 0.001) {
      P.fL.lerp(_t.set(-0.105, 0, -0.14), air); P.fR.lerp(_t.set(0.115, 0, 0.13), air);
      liftL = lerp(liftL, 0.34 - 0.2 * cr, air); liftR = lerp(liftR, 0.2 - 0.12 * cr, air); fpL = lerp(fpL, -0.35, air); fpR = lerp(fpR, -0.75, air);
      spX += -0.06 * air; ny += -0.01 * air;
    }

    // ── 解軀幹：由脖子的位置反推骨盆 ──
    const pel = this.pelvis, spn = this.spine, ch = this.chest;
    pel.rotation.set(pelX, pelY, pelZ); spn.rotation.set(spX, -pelY * 0.6, spZ); ch.rotation.set(chX, -pelY * 0.4, chZ);
    _qS.multiplyQuaternions(pel.quaternion, spn.quaternion); _qC.multiplyQuaternions(_qS, ch.quaternion); _qCi.copy(_qC).invert();
    _t.set(0, SPINE_Y, 0).applyQuaternion(pel.quaternion); _t2.set(0, CHEST_Y, 0).applyQuaternion(_qS); _t3.set(0, NECK_Y, 0).applyQuaternion(_qC);
    pel.position.set(nx - _t.x - _t2.x - _t3.x, ny - _t.y - _t2.y - _t3.y, nz - _t.z - _t2.z - _t3.z);
    this.waist.rotation.y = blade * 0.5; this.torso.rotation.y = blade;

    // ── 解腿 ──
    for (let i = 0; i < 2; i++) {
      const L = i ? this.legR : this.legL, f = i ? P.fR : P.fL, fp = i ? fpR : fpL, fy = i ? fyR : fyL, lift = i ? liftR : liftL;
      _hip.set(i ? HIP_X : -HIP_X, 0, 0).applyQuaternion(pel.quaternion).add(pel.position);
      // 腳踝高度：腳掌轉了以後最低點剛好貼地
      const s = Math.sin(fp), c = Math.cos(fp), low = Math.min(-SOLE * c - 0.075 * s, -SOLE * c + 0.19 * s);
      _t.set(f.x, (this.dead ? lerp(-low, SOLE, dk2) + f.y : -low + f.y) + lift, f.z);
      ik2(L.up, L.lo, _hip, _t, i ? P.kR : P.kL, THIGH, SHIN, -1);
      _q.setFromEuler(_e.set(fp, fy, i ? frR : frL, 'YXZ'));
      L.end.quaternion.copy(L.lo.quaternion).invert().multiply(_q);
      if (this.dead) {   // 記下鞋底的腳尖、腳跟（rig 座標），倒下時用來避免腳插進地面
        _t2.set(0, -SHIN, 0).applyQuaternion(L.lo.quaternion).add(L.lo.position);
        _sole[i * 2].set(0, -SOLE, -0.19).applyQuaternion(_q).add(_t2); _sole[i * 2 + 1].set(0, -SOLE, 0.075).applyQuaternion(_q).add(_t2);
      }
    }

    // ── 槍：瞄準時的位置與朝向（胸的座標系）──
    _q.setFromEuler(_e.set(pitch * H.pk + kick * H.kick + gunPitch + Math.sin(T * 1.3) * 0.004 * still, gunYaw + Math.sin(ph) * 0.012 * mv, gunRoll + Math.sin(ph) * 0.02 * mv, 'YXZ'));
    _qG.multiplyQuaternions(_qCi, _q);
    _gp.copy(H.g);
    if (kind === 'rifle') _gp.z = -clamp(this.eyeZ + 0.09, 0.2, 0.3); else if (kind === 'launcher') _gp.y = 0.105 - this.muzY;
    _gp.x += gox; _gp.y += goy + Math.cos(ph * 2) * 0.008 * mv; _gp.z += goz + kick * 0.03;
    _gp.applyQuaternion(_qG).add(PIVOT);
    if (em > 0) { const S = kind === 'rifle' || kind === 'launcher' ? STOW_LONG : STOW_SIDE; _gp.lerp(S.p, em); _qG.slerp(S.q, em); }
    if (this.dead) { const D = DEADGUN[fs], k = smooth(this.deadT / 0.5); _gp.lerp(D.p, k); _qG.slerp(D.q, k); }
    P.gunP.copy(_gp); P.gunQ.copy(_qG);
    this.gunHolder.position.copy(_gp); this.gunHolder.quaternion.copy(_qG);

    // ── 解手：肩膀 → 手腕 ──
    _sR.set(SH_X, 0, 0).applyAxisAngle(_Y, blade).add(PIVOT); _sR.z += 0.012 * kick;
    _sL.set(-SH_X, 0, 0).applyAxisAngle(_Y, blade).add(PIVOT); _sL.z -= H.shL * aw; _sL.x += H.shL * 0.5 * aw;
    // 右手握把
    _qH.multiplyQuaternions(_qG, GRIP_R);
    _wR.copy(this.gripR).applyQuaternion(_qG).add(_gp).sub(_t.copy(PALM).applyQuaternion(_qH));
    _t2.copy(P.rT).add(_sR).lerp(_wR, wR); _t3.copy(P.rP).lerp(H.pr, wR);
    if (this.dead) _t3.lerp(_t.set(1, -0.6, fs > 0 ? -0.1 : 0.1), dk2);
    ik2(this.armR.up, this.armR.lo, _sR, _t2, _t3, UARM, FARM, 1);
    freeHand(_q2, this.armR.lo.quaternion, P.rPalm).slerp(_qH, wR);
    this.armR.end.quaternion.copy(this.armR.lo.quaternion).invert().multiply(_q2);
    // 左手托槍；搆不到就沿著槍身往握把滑回來
    _qH.multiplyQuaternions(_qG, kind === 'pistol' ? GRIP_LP : GRIP_L);
    const reach = (UARM + FARM) * 0.985;
    for (let i = 0, s = 1; i < 6; i++, s -= 0.1) {
      if (kind === 'pistol') _wL.copy(this.gripLP); else _wL.copy(this.gripL).multiplyScalar(s);
      _wL.applyQuaternion(_qG).add(_gp).sub(_t.copy(PALM).applyQuaternion(_qH));
      if (kind === 'pistol' || _wL.distanceTo(_sL) <= reach) break;
    }
    _t2.copy(P.lT).add(_sL).lerp(_wL, wL); _t3.copy(P.lP).lerp(H.pl, wL);
    ik2(this.armL.up, this.armL.lo, _sL, _t2, _t3, UARM, FARM, 1);
    freeHand(_q2, this.armL.lo.quaternion, P.lPalm).slerp(_qH, wL);
    this.armL.end.quaternion.copy(this.armL.lo.quaternion).invert().multiply(_q2);

    // ── 肩甲：在胸口和上臂之間折衷；裙甲：被大腿頂開 ──
    _q.setFromAxisAngle(_Y, blade);
    this.bone.spR.position.copy(_sR); this.bone.spR.quaternion.copy(_q).slerp(this.armR.up.quaternion, 0.42); this.bone.spL.position.copy(_sL); this.bone.spL.quaternion.copy(_q).slerp(this.armL.up.quaternion, 0.42);
    _qk.copy(pel.quaternion).invert(); const B = this.bone;
    _t.set(0, -1, 0).applyQuaternion(this.legR.up.quaternion).applyQuaternion(_qk); _t2.set(0, -1, 0).applyQuaternion(this.legL.up.quaternion).applyQuaternion(_qk);
    const aR = Math.atan2(-_t.z, Math.max(0.02, -_t.y)), aL = Math.atan2(-_t2.z, Math.max(0.02, -_t2.y)), oR = Math.atan2(_t.x, Math.max(0.2, -_t.y)), oL = Math.atan2(-_t2.x, Math.max(0.2, -_t2.y));
    B.kF.rotation.x = Math.max(0.04, aR, aL) * 0.92; B.kB.rotation.x = Math.min(-0.03, aR, aL) * 0.92; B.kR.rotation.set(aR * 0.5, 0, Math.max(0.05, oR * 0.8 + 0.05)); B.kL.rotation.set(aL * 0.5, 0, -Math.max(0.05, oL * 0.8 + 0.05));

    // ── 頭：瞄準時跟著視線，其餘跟著身體 ──
    _q.setFromEuler(_e.set(hdX, hdY, hdZ, 'YXZ'));
    this.head.quaternion.copy(_qCi).multiply(_q);
    const weld = kind === 'rifle' ? aw : 0;   // 貼腮：頭往槍托靠
    this.head.position.set(0.018 * weld, HEAD_Y - 0.022 * weld, -0.005 - 0.022 * weld);
    if (aw < 1) { _q2.setFromEuler(_e.set(hdX, hdY, hdZ, 'YXZ')); this.head.quaternion.slerp(_q2, 1 - aw); }

    // ── 倒下：整個人繞腳底轉倒、轉向倒下的方向、墊高到背（或胸）貼地 ──
    if (this.dead) {
      const t = this.deadT, u = t / 0.62;
      const k = u < 1 ? Math.pow(u, 2.2) : 1 - 0.035 * Math.sin(Math.min(1, (t - 0.62) / 0.18) * PI);
      const depth = fs > 0 ? this.backDepth : 0.215, delta = Math.asin(clamp((depth - 0.075) / 1.3, 0, 0.5));
      this.rig.rotation.x = fs * (PI / 2 - delta) * k;
      this.fall.rotation.y = this.fallYaw * smooth(t / 0.4);
      // 墊高：至少要讓鞋底不穿地（等於以腳尖／腳跟為支點倒下），倒平之後是設計好的高度
      const th = this.rig.rotation.x, ct = Math.cos(th), st = Math.sin(th); let low = 0;
      for (const p of _sole) low = Math.min(low, p.y * ct - p.z * st);
      const sl = 0.2 * smooth(u);
      this.fall.position.set(this.fallX * sl, Math.max(0.075 * Math.min(1, k), -low), this.fallZ * sl);
    }
  }

  rayHit(ox, oy, oz, dx, dy, dz) {
    if (!this.alive) return null;
    return rayPlayer(ox, oy, oz, dx, dy, dz, this.pos.x, this.pos.y, this.pos.z, this.crouched);
  }

  // 槍口的世界座標（畫對手彈道用）：直接從手上那把槍的位置算
  muzzle(out) {
    const g = this.gun;
    if (g && g.userData.muzzle) {
      this.group.position.copy(this.pos); this.group.rotation.y = this.yaw;
      g.updateWorldMatrix(true, false);
      return out.copy(g.userData.muzzle).applyMatrix4(g.matrixWorld);
    }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    return out.set(this.pos.x - s * cp * 0.9 + c * 0.2, this.pos.y + 1.32 - 0.5 * this.cr + sp * 0.9, this.pos.z - c * cp * 0.9 - s * 0.2);
  }
}
