import * as THREE from 'three';
import { ATM, FOG_GLSL } from './atmos.js';

// 天空、太陽、霧、環境反射、調色。每張地圖選一種「天氣」，整個畫面的氣氛就不一樣。
// sun = [方位角, 仰角]（度）；disc = 天上那顆太陽畫在多高（比打光的角度低，天空才像傍晚，影子又不會長到整張圖都是陰影）。
// 顏色都是線性色彩空間的 0..1（可以超過 1）。zen 天頂、mid 半空、hor 太陽那一側的地平線
// fog = 背對太陽時霧的顏色、fogSun = 朝太陽看時再加上的顏色、fogH = 貼地的霧（濃度加成、往上幾公尺變淡）
// amb = 完全照不到天光的地方（隧道深處）還剩多少環境光，太低會黑到看不見人
// lamp = 燈光的顏色、eve = 1 傍晚／晚上（會掛燈串、壁燈、霓虹）、lit = 遠景的窗戶亮幾成、air = 空氣裡飄的東西
// shad/high = 調色：暗部、亮部各偏什麼顏色；con = 對比；rays = 太陽光束的強度；wet = 地上積水的多寡
export const ENVS = {
  dusk: {
    name: '紫霞', sun: [135, 31], disc: 15.5, sunCol: [1.0, 0.50, 0.25], sunI: 5.2,
    zen: [0.085, 0.075, 0.27], mid: [0.40, 0.17, 0.42], hor: [1.05, 0.46, 0.20], gnd: [0.13, 0.09, 0.10], hill: [0.12, 0.07, 0.13],
    hemiSky: [0.50, 0.38, 0.80], hemiGnd: [0.46, 0.25, 0.22], hemiI: 1.25,
    fog: [0.27, 0.15, 0.29], fogSun: [1.15, 0.50, 0.17], fogD: 0.0088, fogH: [0.35, 3], cloud: 0.56, cloudCol: [0.95, 0.42, 0.42], stars: 0.5,
    envI: 0.75, amb: 0.22, expo: 0.92, sat: 1.04, tint: [1.02, 0.99, 1.0], shad: [0.97, 0.94, 1.08], high: [1.05, 1.0, 0.92], con: 1.1, rays: 0.5, wet: 0.55,
    lamp: [1.0, 0.58, 0.24], eve: 1, lit: 0.5, air: 'motes', ambient: 'wind', reverb: 0.25,
  },
  golden: {
    name: '黃昏', sun: [135, 27], disc: 19, sunCol: [1.0, 0.66, 0.36], sunI: 5.0,
    zen: [0.12, 0.22, 0.48], mid: [0.46, 0.42, 0.50], hor: [1.0, 0.62, 0.32], gnd: [0.20, 0.16, 0.13], hill: [0.12, 0.10, 0.12],
    hemiSky: [0.46, 0.56, 0.88], hemiGnd: [0.42, 0.30, 0.20], hemiI: 1.15,
    fog: [0.40, 0.36, 0.42], fogSun: [0.95, 0.55, 0.24], fogD: 0.0075, fogH: [0.5, 3], cloud: 0.5, cloudCol: [1.0, 0.70, 0.50], stars: 0,
    envI: 0.75, amb: 0.22, expo: 0.82, sat: 1.1, tint: [1.02, 1.0, 0.97], shad: [0.96, 0.98, 1.06], high: [1.05, 1.0, 0.93], con: 1.1, rays: 0.42, wet: 0, wt: [1.7, 1.5, 1.2],
    lamp: [1.0, 0.56, 0.22], eve: 1, lit: 0.22, air: 'leaves', ambient: 'wind', reverb: 0.25,
  },
  noon: {
    name: '正午', sun: [112, 47], disc: 47, sunCol: [1.0, 0.92, 0.76], sunI: 4.8,
    zen: [0.06, 0.20, 0.62], mid: [0.22, 0.44, 0.82], hor: [0.66, 0.78, 0.92], gnd: [0.30, 0.28, 0.20], hill: [0.30, 0.34, 0.36],
    hemiSky: [0.48, 0.66, 1.0], hemiGnd: [0.42, 0.38, 0.26], hemiI: 1.15,
    fog: [0.42, 0.54, 0.70], fogSun: [0.40, 0.32, 0.20], fogD: 0.0058, fogH: [0.3, 3], cloud: 0.42, cloudCol: [1, 1, 1], stars: 0,
    envI: 0.75, amb: 0.2, expo: 0.66, sat: 1.12, tint: [1.01, 1.0, 0.98], shad: [0.95, 0.99, 1.06], high: [1.03, 1.0, 0.95], con: 1.12, rays: 0.25, wet: 0, wt: [1.5, 1.45, 1.35],
    lamp: [1.0, 0.66, 0.34], eve: 0, lit: 0, air: 'motes', ambient: 'desert', reverb: 0.3,
  },
  desert: {
    name: '大漠午後', sun: [118, 38], disc: 30, sunCol: [1.0, 0.80, 0.52], sunI: 5.0,
    zen: [0.10, 0.27, 0.58], mid: [0.42, 0.52, 0.62], hor: [1.0, 0.76, 0.46], gnd: [0.42, 0.32, 0.20], hill: [0.40, 0.30, 0.22],
    hemiSky: [0.52, 0.64, 0.92], hemiGnd: [0.55, 0.40, 0.24], hemiI: 1.05,
    fog: [0.56, 0.46, 0.36], fogSun: [0.62, 0.42, 0.20], fogD: 0.0085, fogH: [0.7, 2.5], cloud: 0.26, cloudCol: [1.0, 0.90, 0.76], stars: 0,
    envI: 0.75, amb: 0.2, expo: 0.62, sat: 1.1, tint: [1.02, 1.0, 0.96], shad: [0.94, 0.97, 1.08], high: [1.05, 1.0, 0.92], con: 1.13, rays: 0.32, wet: 0, wt: [2.3, 1.75, 1.15],
    lamp: [1.0, 0.58, 0.24], eve: 0, lit: 0.04, air: 'sand', ambient: 'desert', reverb: 0.3,
  },
  overcast: {
    name: '陰天', sun: [135, 42], disc: 42, sunCol: [0.90, 0.92, 1.0], sunI: 1.8,
    zen: [0.26, 0.31, 0.38], mid: [0.40, 0.45, 0.51], hor: [0.58, 0.62, 0.66], gnd: [0.18, 0.19, 0.20], hill: [0.22, 0.25, 0.28],
    hemiSky: [0.62, 0.70, 0.82], hemiGnd: [0.28, 0.28, 0.28], hemiI: 1.5,
    fog: [0.44, 0.48, 0.53], fogSun: [0.12, 0.13, 0.15], fogD: 0.013, fogH: [0.4, 3], cloud: 0.95, cloudCol: [0.62, 0.65, 0.70], stars: 0,
    envI: 1.0, amb: 0.28, expo: 0.8, sat: 0.98, tint: [0.98, 1.0, 1.03], shad: [0.95, 0.99, 1.05], high: [1.0, 1.0, 1.0], con: 1.1, rays: 0, wet: 0.8,
    lamp: [1.0, 0.66, 0.36], eve: 0, lit: 0.3, air: 'rain', ambient: 'harbor', reverb: 0.35,
  },
  blue: {
    name: '藍調時刻', sun: [135, 36], disc: 8, sunCol: [0.62, 0.66, 1.0], sunI: 1.9,
    zen: [0.030, 0.055, 0.19], mid: [0.085, 0.17, 0.40], hor: [0.86, 0.40, 0.26], gnd: [0.06, 0.08, 0.12], hill: [0.04, 0.06, 0.11],
    hemiSky: [0.40, 0.52, 0.88], hemiGnd: [0.22, 0.20, 0.26], hemiI: 1.3,
    fog: [0.085, 0.14, 0.27], fogSun: [0.62, 0.26, 0.16], fogD: 0.0095, fogH: [0.8, 2.5], cloud: 0.6, cloudCol: [0.34, 0.26, 0.40], stars: 0.8,
    envI: 0.8, amb: 0.3, expo: 1.08, sat: 0.96, tint: [0.99, 1.0, 1.03], shad: [0.93, 0.98, 1.10], high: [1.05, 1.0, 0.94], con: 1.08, rays: 0.12, wet: 0.95,
    lamp: [1.0, 0.54, 0.20], eve: 1, lit: 0.6, air: 'mist', ambient: 'harbor', reverb: 0.35,
  },
  morning: {
    name: '清晨', sun: [80, 34], disc: 20, sunCol: [1.0, 0.82, 0.58], sunI: 4.6,
    zen: [0.09, 0.24, 0.58], mid: [0.32, 0.50, 0.74], hor: [1.0, 0.82, 0.60], gnd: [0.25, 0.23, 0.20], hill: [0.20, 0.24, 0.30],
    hemiSky: [0.46, 0.62, 0.98], hemiGnd: [0.34, 0.30, 0.26], hemiI: 1.15,
    fog: [0.40, 0.50, 0.64], fogSun: [0.62, 0.44, 0.26], fogD: 0.0078, fogH: [1.3, 2.2], cloud: 0.36, cloudCol: [1, 0.90, 0.80], stars: 0,
    envI: 0.8, amb: 0.2, expo: 0.74, sat: 1.1, tint: [1, 1, 1], shad: [0.94, 0.99, 1.07], high: [1.05, 1.0, 0.93], con: 1.1, rays: 0.5, wet: 0.3, wt: [1.35, 1.3, 1.25],
    lamp: [1.0, 0.58, 0.24], eve: 0, lit: 0.1, air: 'motes', ambient: 'cave', reverb: 0.45,
  },
  sunset: {
    name: '夕陽', sun: [135, 28], disc: 13, sunCol: [1.0, 0.45, 0.17], sunI: 5.4,
    zen: [0.09, 0.12, 0.32], mid: [0.44, 0.24, 0.32], hor: [1.15, 0.44, 0.14], gnd: [0.14, 0.09, 0.08], hill: [0.08, 0.05, 0.08],
    hemiSky: [0.46, 0.42, 0.74], hemiGnd: [0.46, 0.25, 0.15], hemiI: 1.2,
    fog: [0.32, 0.20, 0.22], fogSun: [1.2, 0.50, 0.14], fogD: 0.0085, fogH: [0.5, 3], cloud: 0.5, cloudCol: [1.0, 0.44, 0.28], stars: 0.15,
    envI: 0.75, amb: 0.24, expo: 0.80, sat: 1.06, tint: [1.02, 0.99, 0.98], shad: [0.97, 0.95, 1.07], high: [1.06, 1.0, 0.91], con: 1.1, rays: 0.55, wet: 0,
    lamp: [1.0, 0.56, 0.22], eve: 1, lit: 0.35, air: 'motes', ambient: 'wind', reverb: 0.25,
  },
  night: {
    name: '月夜', sun: [60, 50], disc: 38, sunCol: [0.55, 0.68, 1.0], sunI: 1.5,
    zen: [0.010, 0.016, 0.05], mid: [0.020, 0.034, 0.085], hor: [0.05, 0.07, 0.14], gnd: [0.02, 0.025, 0.035], hill: [0.012, 0.016, 0.03],
    hemiSky: [0.22, 0.32, 0.60], hemiGnd: [0.08, 0.08, 0.12], hemiI: 1.15,
    fog: [0.028, 0.045, 0.09], fogSun: [0.05, 0.07, 0.12], fogD: 0.011, fogH: [0.6, 3], cloud: 0.34, cloudCol: [0.10, 0.12, 0.20], stars: 1,
    envI: 0.7, amb: 0.36, expo: 1.4, sat: 1.05, tint: [0.97, 1.0, 1.05], shad: [0.93, 0.98, 1.10], high: [1.04, 1.0, 0.95], con: 1.06, rays: 0.06, wet: 0.7,
    lamp: [1.0, 0.56, 0.22], eve: 1, lit: 0.6, air: 'mist', ambient: 'wind', reverb: 0.3,
  },
};
export const ENV_IDS = Object.keys(ENVS);

const SKY_VERT = 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SKY_FRAG = /* glsl */`
uniform vec3 uZen, uMid, uHor, uGnd, uSunCol, uSunDir, uCloudCol, uFog; uniform vec3 fogSunCol; uniform float uCloud, uTime, uDisc, uStars;
varying vec3 vDir;
${FOG_GLSL}
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(.8, .6, -.6, .8) * p * 2.03 + 11.7; a *= .5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float c = dot(d, uSunDir), sd = max(c, 0.), h = max(d.y, 0.);
  float side = dot(d.xz / max(length(d.xz), 1e-3), uSunDir.xz / max(length(uSunDir.xz), 1e-3)) * .5 + .5; side = clamp(side, 0., 1.);      // 1 = 太陽那一側、0 = 背後
  vec3 hor = mix(mix(uMid, uFog, .5), uHor, pow(side, 1.6) * .9 + .1);                    // 地平線：太陽那一側是暖的，背後是冷的
  vec3 col = mix(hor, uMid, smoothstep(.0, .34, h));
  col = mix(col, uZen, smoothstep(.12, .82, h));
  col += uSunCol * (pow(sd, 5.) * .16 + pow(sd, 40.) * .38 + pow(sd, 260.) * 1.1);        // 太陽周圍的光暈
  if (uStars > 0. && d.y > 0.) {                                                          // 星星：每一小格裡最多一顆，畫成很小的圓點
    vec2 sp = d.xz / (d.y + .3) * 160., cell = floor(sp), g = fract(sp) - .5 - (vec2(h21(cell + 5.), h21(cell + 9.)) - .5) * .6;
    col += vec3(.9, .95, 1.) * step(.972, h21(cell)) * smoothstep(.16, .02, length(g)) * uStars * smoothstep(.12, .5, d.y) * (.5 + 2.5 * h21(cell + 3.));
  }
  float k = 0.;
  if (d.y > 0.) {                                                                          // 雲：兩層，低的一團一團、高的拉成絲；邊緣被太陽照亮
    vec2 p = d.xz / (d.y + .12) + uTime * vec2(.004, .0015);
    float w = fbm(p * .7 + 3.), n = fbm(p * vec2(1.1, 1.5) + w * 1.1), n2 = fbm((p + uSunDir.xz * .16) * vec2(1.1, 1.5) + w * 1.1);
    k = smoothstep(1. - uCloud * .95, 1. - uCloud * .95 + .34, n * 1.08);
    float lit = clamp(.5 + (n - n2) * 3.4, 0., 1.);                                        // 朝太陽那一面比較亮
    vec3 cc = mix(uCloudCol * .34 + uMid * .34, uCloudCol * 1.05 + uSunCol * .22, lit) + uSunCol * (pow(sd, 6.) * .55 + pow(sd, 40.) * .8) * (1.15 - k * .6);
    col = mix(col, cc, k * smoothstep(.015, .16, d.y) * .92);
    float ci = smoothstep(.52, .86, fbm(vec2(p.x * .5 + p.y * .35, p.y * 2.6 - p.x) * .8 + 20.)) * uCloud;
    col += (uCloudCol * .30 + uSunCol * pow(sd, 3.) * .35) * ci * (1. - k) * smoothstep(.05, .3, d.y);
  }
  col += uSunCol * smoothstep(.99935, .99965, c) * 34. * uDisc * (1. - k * .75);           // 太陽本體：很亮，後製的光暈與光束會抓到
  vec3 air = airCol(uFog, d, uSunDir, fogSunCol);
  col = mix(col, air, smoothstep(.20, -.01, d.y) * .82);                                   // 越靠近地平線越融進霧裡，遠景才接得起來
  col = mix(col, mix(uGnd, air, .6), smoothstep(0., -.05, d.y));
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export class Environment {
  // center：地圖中心（太陽陰影的範圍以它為準）；half：地圖半寬（公尺）
  constructor(scene, renderer, center, half) {
    this.scene = scene; this.renderer = renderer; this.center = center.clone(); this.half = half;
    this.id = null; this.def = ENVS.golden; this.sunDir = new THREE.Vector3(0, 1, 0); this.discDir = new THREE.Vector3(0, 1, 0); this.time = 0;
    scene.fog = new THREE.FogExp2(0xffffff, 0.01);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 260;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
    scene.add(sun, sun.target);

    const v3 = () => ({ value: new THREE.Vector3() });
    this.u = {
      uZen: v3(), uMid: v3(), uHor: v3(), uGnd: v3(), uFog: v3(), uSunCol: v3(), uCloudCol: v3(), uSunDir: { value: this.discDir }, fogSunCol: { value: ATM.sun },
      uCloud: { value: 0.4 }, uTime: { value: 0 }, uDisc: { value: 1 }, uStars: { value: 0 },
    };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; scene.add(this.sky);

    // 地圖外面的地：四大片平面圍住地圖（中間留空，不然挖開地面會看到一片漂浮的地板）
    this.skirtMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 1, metalness: 0 });
    this.skirt = new THREE.Group(); scene.add(this.skirt);
    this.setBounds(center, half);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene(); this.envRT = null;
  }

  // 地圖的範圍（換到不同大小的地圖時呼叫）：太陽陰影要蓋住整張圖，外面那圈地要貼著地圖邊緣
  setBounds(center, half) {
    this.center.copy(center); this.half = half;
    const sc = this.sun.shadow.camera, r = half * 1.5;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.updateProjectionMatrix();
    for (const m of [...this.skirt.children]) { this.skirt.remove(m); m.geometry.dispose(); }
    const S = 400, h = half, cx = center.x, cz = center.z;
    for (const [x, z, w, d] of [[cx, cz - h - S / 2, S * 2 + h * 2, S], [cx, cz + h + S / 2, S * 2 + h * 2, S], [cx - h - S / 2, cz, S, h * 2], [cx + h + S / 2, cz, S, h * 2]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.skirtMat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0, z); m.receiveShadow = true; this.skirt.add(m);
    }
    this.sun.target.position.copy(this.center); this.sun.position.copy(this.center).addScaledVector(this.sunDir, 110);
  }

  // size = 0 → 關掉陰影
  setShadows(size) {
    const s = this.sun;
    s.castShadow = size > 0;
    if (size > 0 && s.shadow.mapSize.x !== size) { s.shadow.mapSize.set(size, size); if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; } }
  }

  // 換天氣。groundY = 這張地圖的地面高度（公尺），外面那片地要對齊
  apply(id, groundY = 0) {
    const d = ENVS[id] || ENVS.golden; this.skirt.position.y = groundY - 0.02;
    ATM.hgt[0] = groundY; ATM.hgt[1] = d.fogH[0]; ATM.hgt[2] = d.fogH[1];
    if (this.id === id) return d;
    this.id = id; this.def = d;
    const az = (d.sun[0] * Math.PI) / 180, el = (d.sun[1] * Math.PI) / 180;
    this.sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    const de = ((d.disc ?? d.sun[1]) * Math.PI) / 180;
    this.discDir.set(Math.cos(de) * Math.sin(az), Math.sin(de), Math.cos(de) * Math.cos(az));
    ATM.dir.set(this.discDir.toArray()); ATM.sun.set(d.fogSun);
    this.sun.color.setRGB(d.sunCol[0], d.sunCol[1], d.sunCol[2]); this.sun.intensity = d.sunI;
    this.sun.target.position.copy(this.center); this.sun.position.copy(this.center).addScaledVector(this.sunDir, 110);
    this.hemi.color.setRGB(d.hemiSky[0], d.hemiSky[1], d.hemiSky[2]); this.hemi.groundColor.setRGB(d.hemiGnd[0], d.hemiGnd[1], d.hemiGnd[2]); this.hemi.intensity = d.hemiI;
    this.scene.fog.color.setRGB(d.fog[0], d.fog[1], d.fog[2]); this.scene.fog.density = d.fogD;
    const u = this.u;
    u.uZen.value = V(d.zen); u.uMid.value = V(d.mid); u.uHor.value = V(d.hor); u.uGnd.value = V(d.gnd); u.uFog.value = V(d.fog);
    u.uSunCol.value = V(d.sunCol).multiplyScalar(Math.min(1, d.sunI / 3.5)); u.uCloudCol.value = V(d.cloudCol);
    u.uCloud.value = d.cloud; u.uStars.value = d.stars;
    this.skirtMat.color.setRGB(d.gnd[0] * 1.3, d.gnd[1] * 1.3, d.gnd[2] * 1.3);
    this.scene.environmentIntensity = d.envI;
    this._bakeEnv();
    return d;
  }

  // 把天空烤成環境貼圖 → 金屬、玻璃之類的反射會帶到天空的顏色
  _bakeEnv() {
    const sky = this.sky, parent = sky.parent;
    this.u.uDisc.value = 0;                 // 太陽本體交給方向光去打亮，不然會有兩個亮點
    sky.position.set(0, 0, 0); this.envScene.add(sky);
    const rt = this.pmrem.fromScene(this.envScene, 0, 1, 1000);
    if (parent) parent.add(sky);
    this.u.uDisc.value = 1;
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt; this.scene.environment = rt.texture;
  }

  update(dt, camPos) {
    this.time += dt; this.u.uTime.value = this.time;
    this.sky.position.copy(camPos);
  }
}
