import * as THREE from 'three';

// 畫質選項。pr = 解析度倍率上限、shadow = 陰影貼圖大小（0 = 關）、msaa = 反鋸齒取樣數、tex = 方塊材質解析度
// back = 圍牆外的遠景、deco = 燈光裝飾與積水、air = 空氣裡飄的粒子要多密（0 = 沒有）、rays = 太陽光束
export const QUALITY = {
  low: { name: '低', pr: 1, shadow: 1024, post: false, msaa: 0, tex: 256, back: true, deco: true, air: 0.4, rays: false },
  medium: { name: '中', pr: 1.5, shadow: 2048, post: true, msaa: 2, tex: 512, back: true, deco: true, air: 0.8, rays: true },
  high: { name: '高', pr: 2, shadow: 4096, post: true, msaa: 4, tex: 512, back: true, deco: true, air: 1, rays: true },
  // 沒有顯示卡（軟體算圖）時用的，也是自動測試跑的設定
  min: { name: '最低', pr: 1, shadow: 0, post: false, msaa: 0, tex: 128, back: false, deco: false, air: 0, rays: false },
};

const _v = new THREE.Vector3();
const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const mkMat = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

// 光暈第一步：只留下比門檻亮的部分，順便縮成一半
const F_BRIGHT = `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThresh; varying vec2 vUv;
void main() {
  vec3 c = (texture2D(tSrc, vUv + uTexel * vec2(-1., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(-1., 1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., 1.)).rgb) * .25;
  c = min(c, vec3(48.));
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * (max(l - uThresh, 0.) / max(l, 1e-4)), 1.);
}`;
const F_DOWN = `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  gl_FragColor = vec4((texture2D(tSrc, vUv + uTexel * vec2(-1., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(-1., 1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., 1.)).rgb) * .25, 1.);
}`;
const F_UP = `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 4.;
  c += (texture2D(tSrc, vUv + uTexel * vec2(-1., 0.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., 0.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(0., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(0., 1.)).rgb) * 2.;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(-1., 1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., 1.)).rgb;
  gl_FragColor = vec4(c / 16., 1.);
}`;
// 最後一步：爆炸的震波扭曲 → 疊上光暈、光束 → 受傷時褪色 → 色調對應 → 對比與分區調色、暗角、顆粒 → 輸出
const F_FINAL = `uniform sampler2D tScene, tBloom, tRays; uniform float uBloom, uSat, uVig, uTime, uGrain, uCon, uRays, uAsp, uSharp; uniform vec3 uTint, uShad, uHigh, uRayC; uniform vec2 uPx; uniform vec4 uShock[2]; varying vec2 vUv;
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  vec2 uv = vUv;
  for (int i = 0; i < 2; i++) if (uShock[i].w > 0.) {                              // xy = 螢幕位置、z = 半徑、w = 強度
    vec2 d = (vUv - uShock[i].xy) * vec2(uAsp, 1.); float l = length(d), w = uShock[i].z * .28 + .01, k = 1. - smoothstep(0., w, abs(l - uShock[i].z));
    uv -= (d / max(l, 1e-3)) / vec2(uAsp, 1.) * k * uShock[i].w;
  }
  vec3 col = texture2D(tScene, uv).rgb;
  if (uSharp > 0.) {                                                                // 一點點銳化，貼圖的細節比較清楚
    vec3 b = texture2D(tScene, uv + vec2(uPx.x, 0.)).rgb + texture2D(tScene, uv - vec2(uPx.x, 0.)).rgb + texture2D(tScene, uv + vec2(0., uPx.y)).rgb + texture2D(tScene, uv - vec2(0., uPx.y)).rgb;
    vec3 d = col - b * .25; col += clamp(d, -.12 * (col + .02), .12 * (col + .02)) * uSharp * 2.;
  }
  col += texture2D(tBloom, uv).rgb * uBloom + texture2D(tRays, uv).rgb * uRayC * uRays;
  col *= uTint;
  col = max(mix(vec3(dot(col, vec3(.2126, .7152, .0722))), col, uSat), 0.);
  col *= 1. - uVig * smoothstep(.3, .9, length(vUv - .5) * 1.2);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 o = clamp(gl_FragColor.rgb, 0., 1.);
  float l = dot(o, vec3(.299, .587, .114));
  o = mix(o, o * o * (3. - 2. * o), (uCon - 1.) * 2.4);                             // S 形曲線：暗的更暗、亮的更亮，但不會死白死黑
  o *= mix(uShad, uHigh, smoothstep(.12, .78, l));                                  // 暗部偏冷、亮部偏暖
  gl_FragColor.rgb = o + (h21(vUv * 1000. + fract(uTime) * 100.) - .5) * uGrain;     // 一點點顆粒，順便消掉天空漸層的色帶
}`;

// 太陽光束：先把很亮的東西（太陽、它周圍的天空）挑出來，再從太陽的位置往外拖兩次。被牆、屋頂擋住的地方自然就沒有光
const F_RAYSRC = `uniform sampler2D tSrc; uniform vec2 uSun; uniform float uAsp; varying vec2 vUv;
void main() { vec3 c = min(texture2D(tSrc, vUv).rgb, vec3(14.)); float l = max(c.r, max(c.g, c.b)); vec2 d = (vUv - uSun) * vec2(uAsp, 1.); gl_FragColor = vec4(c * smoothstep(1.1, 3., l) * smoothstep(.55, .05, length(d)), 1.); }`;
const F_RAY = `uniform sampler2D tSrc; uniform vec2 uSun; uniform float uLen; varying vec2 vUv;
void main() { vec2 st = (uSun - vUv) * uLen / 12.; vec2 p = vUv; vec3 s = vec3(0.); float w = 1., t = 0.; for (int i = 0; i < 12; i++) { s += texture2D(tSrc, p).rgb * w; t += w; w *= .93; p += st; } gl_FragColor = vec4(s / t, 1.); }`;

const LEVELS = 6;

// 後製流程：場景 →（高動態範圍的畫布）→ 光暈 → 調色 → 螢幕。畫質「低」時整個跳過，直接畫到螢幕。
export class Post {
  constructor(renderer) {
    this.r = renderer; this.on = false; this.samples = 0; this.w = 0; this.h = 0;
    this.rt = null; this.mips = [];
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), null);
    this.tri.frustumCulled = false;
    this.qscene = new THREE.Scene(); this.qscene.add(this.tri); this.qcam = new THREE.Camera();
    this.mBright = mkMat(F_BRIGHT, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThresh: { value: 1.0 } });
    this.mDown = mkMat(F_DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.mUp = mkMat(F_UP, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.mRaySrc = mkMat(F_RAYSRC, { tSrc: { value: null }, uSun: { value: new THREE.Vector2() }, uAsp: { value: 1 } });
    this.mRay = mkMat(F_RAY, { tSrc: { value: null }, uSun: { value: new THREE.Vector2() }, uLen: { value: 0.4 } });
    this.sunDir = null; this.rays = 0; this.rayK = 0; this.shocks = [0, 1].map(() => ({ p: new THREE.Vector3(), t: 9, r: 1 })); this.sn = 0; this.wantRays = true;
    this.mFinal = mkMat(F_FINAL, {
      tScene: { value: null }, tBloom: { value: null }, tRays: { value: null }, uBloom: { value: 0.22 }, uSat: { value: 1 }, uVig: { value: 0.32 }, uTime: { value: 0 }, uGrain: { value: 0.012 },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uShad: { value: new THREE.Vector3(1, 1, 1) }, uHigh: { value: new THREE.Vector3(1, 1, 1) }, uRayC: { value: new THREE.Vector3(1, 1, 1) }, uCon: { value: 1 }, uRays: { value: 0 }, uAsp: { value: 1 }, uSharp: { value: 0.6 },
      uPx: { value: new THREE.Vector2() }, uShock: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    }, { toneMapped: true });
    this.sat = 1; this.hurt = 0;
  }

  // on = 要不要後製；w、h 是實際像素
  configure(on, samples, w, h) {
    if (on === this.on && samples === this.samples && w === this.w && h === this.h) return;
    this.on = on; this.samples = samples; this.w = w; this.h = h;
    if (this.rt) { this.rt.dispose(); this.rt = null; }
    for (const m of this.mips) m.dispose();
    this.mips = []; if (this.rayA) { this.rayA.dispose(); this.rayB.dispose(); this.rayA = this.rayB = null; }
    if (!on || !w || !h) return;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer: true });
    let mw = w, mh = h;
    for (let i = 0; i < LEVELS; i++) {
      mw = Math.max(2, Math.round(mw / 2)); mh = Math.max(2, Math.round(mh / 2));
      this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { type: THREE.HalfFloatType, depthBuffer: false }));
    }
    const rw = Math.max(2, w >> 2), rh = Math.max(2, h >> 2);
    this.rayA = new THREE.WebGLRenderTarget(rw, rh, { type: THREE.HalfFloatType, depthBuffer: false }); this.rayB = this.rayA.clone();
  }

// d = 天氣（env.js）；sunDir = 天上那顆太陽的方向（光束從那裡來）
  setGrade(d, sunDir) {
    const u = this.mFinal.uniforms, V = (t, a) => t.value.set(a[0], a[1], a[2]);
    this.sat = d.sat; V(u.uTint, d.tint); V(u.uShad, d.shad); V(u.uHigh, d.high); V(u.uRayC, d.sunCol); u.uCon.value = d.con; this.rays = d.rays; this.sunDir = sunDir;
  }
  // 爆炸的震波：畫面從爆炸點往外像水波一樣扭一下。r = 爆炸半徑（公尺）
  shock(x, y, z, r) { const s = this.shocks[this.sn]; this.sn = (this.sn + 1) % 2; s.p.set(x, y, z); s.t = 0; s.r = r; }

  _quad(mat, target) { this.tri.material = mat; this.r.setRenderTarget(target); this.r.render(this.qscene, this.qcam); }

  // view = 第一人稱的槍（另一個場景，蓋在最上層）；沒有就傳 null。hurt 0..1 = 殘血時畫面褪色的程度
  render(scene, camera, view, dt, hurt = 0) {
    const r = this.r;
    if (!this.on) {
      r.setRenderTarget(null); r.autoClear = true; r.render(scene, camera);
      if (view) { r.autoClear = false; r.clearDepth(); r.render(view.scene, view.camera); r.autoClear = true; }
      return;
    }
    r.setRenderTarget(this.rt); r.autoClear = true; r.render(scene, camera);
    if (view) { r.autoClear = false; r.clearDepth(); r.render(view.scene, view.camera); r.autoClear = true; }
    const m = this.mips;
    this.mBright.uniforms.tSrc.value = this.rt.texture; this.mBright.uniforms.uTexel.value.set(0.5 / this.w, 0.5 / this.h);
    this._quad(this.mBright, m[0]);
    for (let i = 1; i < LEVELS; i++) {
      this.mDown.uniforms.tSrc.value = m[i - 1].texture; this.mDown.uniforms.uTexel.value.set(0.5 / m[i - 1].width, 0.5 / m[i - 1].height);
      this._quad(this.mDown, m[i]);
    }
    // 太陽在畫面裡（或邊緣外不遠）才算光束
    let rk = 0;
    if (this.wantRays && this.rays > 0 && this.sunDir) {
      _v.copy(this.sunDir).multiplyScalar(100).add(camera.position).project(camera);
      if (_v.z < 1) { const e = Math.max(Math.abs(_v.x), Math.abs(_v.y)); rk = Math.max(0, Math.min(1, (1.5 - e) / 0.5)); }
      if (rk > 0) {
        const sx = _v.x * 0.5 + 0.5, sy = _v.y * 0.5 + 0.5; this.mRaySrc.uniforms.uSun.value.set(sx, sy); this.mRaySrc.uniforms.uAsp.value = this.w / this.h; this.mRay.uniforms.uSun.value.set(sx, sy);
        this.mRaySrc.uniforms.tSrc.value = m[0].texture; this._quad(this.mRaySrc, this.rayA);
        this.mRay.uniforms.tSrc.value = this.rayA.texture; this.mRay.uniforms.uLen.value = 0.75; this._quad(this.mRay, this.rayB);
        this.mRay.uniforms.tSrc.value = this.rayB.texture; this.mRay.uniforms.uLen.value = 0.22; this._quad(this.mRay, this.rayA);
      }
    }
    r.autoClear = false;                     // 往回放大時是「加」上去，不能清掉原本的
    for (let i = LEVELS - 2; i >= 0; i--) {
      this.mUp.uniforms.tSrc.value = m[i + 1].texture; this.mUp.uniforms.uTexel.value.set(1 / m[i + 1].width, 1 / m[i + 1].height);
      this._quad(this.mUp, m[i]);
    }
    r.autoClear = true;
    const u = this.mFinal.uniforms;
    u.uRays.value = this.rays * rk; u.tRays.value = this.rayA.texture; u.uAsp.value = this.w / this.h; u.uPx.value.set(1 / this.w, 1 / this.h);
    this.shocks.forEach((s, i) => {
      const q = u.uShock.value[i]; s.t += dt; const k = s.t / 0.38;
      if (k >= 1) { q.w = 0; return; }
      _v.copy(s.p).project(camera); const D = camera.position.distanceTo(s.p), sc = 1 / (Math.max(1.5, D) * Math.tan((camera.fov * Math.PI) / 360) * 2);
      q.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, s.r * 2.2 * (1 - (1 - k) * (1 - k)) * sc, _v.z < 1 ? 0.035 * (1 - k) * Math.min(1, 9 / D) : 0);
    });
    this.hurt += (hurt - this.hurt) * Math.min(1, dt * 6);
    u.tScene.value = this.rt.texture; u.tBloom.value = m[0].texture; u.uTime.value += dt;
    u.uSat.value = this.sat * (1 - 0.55 * this.hurt); u.uVig.value = 0.32 + 0.3 * this.hurt;
    this._quad(this.mFinal, null);
  }
}
