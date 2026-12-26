import * as THREE from 'three';
import { ATM, FOG_GLSL } from './atmos.js';

// 天空、太陽、霧、環境反射、調色。每張地圖選一種「天氣」，整個畫面的氣氛就不一樣。
// sun = [方位角, 仰角]（度）；disc = 天上那顆太陽畫在多高（比打光的角度低，天空才像傍晚，影子又不會長到整張圖都是陰影）。
// 顏色都是線性色彩空間的 0..1（可以超過 1）。zen 天頂、mid 半空、hor 太陽那一側的地平線
// fog = 背對太陽時霧的顏色、fogSun = 朝太陽看時再加上的顏色、fogH = 貼地的霧（濃度加成、往上幾公尺變淡）
// amb = 完全照不到天光的地方（隧道深處）還剩多少環境光，太低會黑到看不見人
// lamp = 燈光的顏色、eve = 1 傍晚／晚上（會掛燈串、壁燈、霓虹）、lit = 遠景的窗戶亮幾成、air = 空氣裡飄的東西
// shad/high = 調色：暗部、亮部各偏什麼顏色；con = 對比；rays = 太陽光束的強度；wet = 地上積水的多寡
// sky = 真實天空照片（assets/sky/<天氣>.webp）：u = 照片裡太陽的水平位置、el = 照片裡太陽的仰角、g = 亮度、sat = 飽和度、tint = 染色、disc = 太陽本體多亮、amb = 照亮場景的倍率
// 有天空照片時，陰影裡的光、金屬和水面的反射都直接來自那張照片
export const ENVS = {
  dusk: {
    name: '紫霞', sun: [135, 31], disc: 3, sunCol: [1, 0.6, 0.36], sunI: 5.6,
    zen: [0.085, 0.075, 0.27], mid: [0.40, 0.17, 0.42], hor: [1.05, 0.46, 0.20], gnd: [0.13, 0.09, 0.10], hill: [0.14, 0.12, 0.15],
    hemiSky: [0.50, 0.38, 0.80], hemiGnd: [0.46, 0.25, 0.22], hemiI: 1.25,
    fog: [0.3, 0.27, 0.33], fogSun: [0.85, 0.46, 0.22], fogD: 0.0062, fogH: [0.35, 3], cloud: 0.56, cloudCol: [0.95, 0.42, 0.42], stars: 0.5,
    envI: 0.75, amb: 0.22, expo: 1.12, sat: 1, tint: [1.01, 1, 1], shad: [0.98, 0.98, 1.03], high: [1.02, 1, 0.97], con: 1.06, vol: 0.0075, rays: 0.4, wet: 0.55,
    lamp: [1.0, 0.68, 0.38], eve: 1, lit: 0.28, air: 'motes', ambient: 'wind', reverb: 0.25,
    sky: { u: 0.6047, el: 2, g: 0.42, sat: 0.85, tint: [1.04, 1, 0.94], disc: 0.25, amb: 1.15 },
  },
  golden: {
    name: '黃昏', sun: [135, 27], disc: 9.9, sunCol: [1, 0.74, 0.48], sunI: 6.2,
    zen: [0.12, 0.22, 0.48], mid: [0.46, 0.42, 0.50], hor: [1.0, 0.62, 0.32], gnd: [0.20, 0.16, 0.13], hill: [0.12, 0.10, 0.12],
    hemiSky: [0.46, 0.56, 0.88], hemiGnd: [0.42, 0.30, 0.20], hemiI: 1.15,
    fog: [0.38, 0.4, 0.43], fogSun: [0.75, 0.5, 0.26], fogD: 0.0055, fogH: [0.5, 3], cloud: 0.5, cloudCol: [1.0, 0.70, 0.50], stars: 0,
    envI: 0.75, amb: 0.22, expo: 1.02, sat: 1, tint: [1.01, 1, 0.99], shad: [0.99, 1, 1.02], high: [1.02, 1, 0.97], con: 1.06, vol: 0.0095, rays: 0.36, wet: 0, wt: [1.35, 1.25, 1.1],
    lamp: [1.0, 0.68, 0.38], eve: 1, lit: 0.1, air: 'leaves', ambient: 'wind', reverb: 0.25,
    sky: { u: 0.5959, el: 9.9, g: 0.46, sat: 0.9, tint: [1.06, 1, 0.92], disc: 0.6, amb: 1 },
  },
  noon: {
    name: '正午', sun: [112, 47], disc: 47.9, sunCol: [1, 0.93, 0.82], sunI: 7.4,
    zen: [0.06, 0.20, 0.62], mid: [0.22, 0.44, 0.82], hor: [0.66, 0.78, 0.92], gnd: [0.30, 0.28, 0.20], hill: [0.30, 0.34, 0.36],
    hemiSky: [0.48, 0.66, 1.0], hemiGnd: [0.42, 0.38, 0.26], hemiI: 1.15,
    fog: [0.44, 0.52, 0.62], fogSun: [0.3, 0.26, 0.18], fogD: 0.0042, fogH: [0.3, 3], cloud: 0.42, cloudCol: [1, 1, 1], stars: 0,
    envI: 0.75, amb: 0.2, expo: 0.92, sat: 1, tint: [1, 1, 1], shad: [0.99, 1, 1.02], high: [1.01, 1, 0.98], con: 1.06, vol: 0.0055, rays: 0.22, wet: 0, wt: [1.25, 1.22, 1.15],
    lamp: [1.0, 0.74, 0.47], eve: 0, lit: 0, air: 'motes', ambient: 'desert', reverb: 0.3,
    sky: { u: 0.595, el: 47.9, g: 0.42, sat: 0.82, tint: [1.04, 1, 0.94], disc: 1, amb: 1 },
  },
  desert: {
    name: '大漠午後', sun: [118, 38], disc: 43, sunCol: [1, 0.88, 0.7], sunI: 7.6,
    zen: [0.10, 0.27, 0.58], mid: [0.42, 0.52, 0.62], hor: [1.0, 0.76, 0.46], gnd: [0.42, 0.32, 0.20], hill: [0.40, 0.30, 0.22],
    hemiSky: [0.52, 0.64, 0.92], hemiGnd: [0.55, 0.40, 0.24], hemiI: 1.05,
    fog: [0.56, 0.51, 0.44], fogSun: [0.46, 0.34, 0.18], fogD: 0.0062, fogH: [0.7, 2.5], cloud: 0.26, cloudCol: [1.0, 0.90, 0.76], stars: 0,
    envI: 0.75, amb: 0.2, expo: 0.86, sat: 0.98, tint: [1.01, 1, 0.98], shad: [1, 1, 1.01], high: [1.02, 1, 0.97], con: 1.07, vol: 0.008, rays: 0.28, wet: 0, wt: [2.0, 1.72, 1.36],
    lamp: [1.0, 0.68, 0.38], eve: 0, lit: 0.04, air: 'sand', ambient: 'desert', reverb: 0.3,
    sky: { u: 0.6003, el: 43, g: 0.4, sat: 0.8, tint: [1.1, 1, 0.88], disc: 1, amb: 1 },
  },
  overcast: {
    name: '陰天', sun: [135, 42], disc: 42, sunCol: [0.94, 0.96, 1], sunI: 1.6,
    zen: [0.26, 0.31, 0.38], mid: [0.40, 0.45, 0.51], hor: [0.58, 0.62, 0.66], gnd: [0.18, 0.19, 0.20], hill: [0.22, 0.25, 0.28],
    hemiSky: [0.62, 0.70, 0.82], hemiGnd: [0.28, 0.28, 0.28], hemiI: 1.5,
    fog: [0.4, 0.42, 0.44], fogSun: [0.08, 0.08, 0.08], fogD: 0.012, fogH: [0.4, 3], cloud: 0.95, cloudCol: [0.62, 0.65, 0.70], stars: 0,
    envI: 1.0, amb: 0.28, expo: 1.05, sat: 0.95, tint: [1, 1, 1], shad: [0.98, 1, 1.02], high: [1, 1, 1], con: 1.08, vol: 0, rays: 0, wet: 0.8,
    lamp: [1.0, 0.74, 0.47], eve: 0, lit: 0.3, air: 'rain', ambient: 'harbor', reverb: 0.35,
    sky: { u: 0.467, el: 34.7, g: 0.62, sat: 1, tint: [0.98, 1, 1.02], disc: 0, amb: 1.25 },
  },
  blue: {
    name: '藍調時刻', sun: [135, 36], disc: 3.4, sunCol: [0.7, 0.74, 1], sunI: 1.6,
    zen: [0.030, 0.055, 0.19], mid: [0.085, 0.17, 0.40], hor: [0.86, 0.40, 0.26], gnd: [0.06, 0.08, 0.12], hill: [0.04, 0.06, 0.11],
    hemiSky: [0.40, 0.52, 0.88], hemiGnd: [0.22, 0.20, 0.26], hemiI: 1.3,
    fog: [0.13, 0.16, 0.22], fogSun: [0.32, 0.17, 0.12], fogD: 0.0075, fogH: [0.8, 2.5], cloud: 0.6, cloudCol: [0.34, 0.26, 0.40], stars: 0.8,
    envI: 0.8, amb: 0.3, expo: 1.35, sat: 0.98, tint: [1, 1, 1.01], shad: [0.97, 0.99, 1.04], high: [1.02, 1, 0.97], con: 1.06, vol: 0.006, rays: 0.1, wet: 0.95,
    lamp: [1.0, 0.68, 0.38], eve: 1, lit: 0.34, air: 'mist', ambient: 'harbor', reverb: 0.35,
    sky: { u: 0.5798, el: 3.4, g: 0.23, sat: 0.9, tint: [0.86, 1, 1.22], disc: 0.1, amb: 1.35 },
  },
  morning: {
    name: '清晨', sun: [80, 34], disc: 29.1, sunCol: [1, 0.86, 0.68], sunI: 6.6,
    zen: [0.09, 0.24, 0.58], mid: [0.32, 0.50, 0.74], hor: [1.0, 0.82, 0.60], gnd: [0.25, 0.23, 0.20], hill: [0.20, 0.24, 0.30],
    hemiSky: [0.46, 0.62, 0.98], hemiGnd: [0.34, 0.30, 0.26], hemiI: 1.15,
    fog: [0.46, 0.52, 0.58], fogSun: [0.46, 0.36, 0.22], fogD: 0.0062, fogH: [1.3, 2.2], cloud: 0.36, cloudCol: [1, 0.90, 0.80], stars: 0,
    envI: 0.8, amb: 0.2, expo: 0.95, sat: 0.98, tint: [1, 1, 1], shad: [0.99, 1, 1.02], high: [1.02, 1, 0.97], con: 1.06, vol: 0.013, rays: 0.4, wet: 0.3, wt: [1.2, 1.18, 1.14],
    lamp: [1.0, 0.68, 0.38], eve: 0, lit: 0.1, air: 'motes', ambient: 'cave', reverb: 0.45,
    sky: { u: 0.6008, el: 29.1, g: 0.4, sat: 0.72, tint: [1.1, 1, 0.9], disc: 1, amb: 1.05 },
  },
  sunset: {
    name: '夕陽', sun: [135, 28], disc: 4.7, sunCol: [1, 0.56, 0.28], sunI: 6,
    zen: [0.09, 0.12, 0.32], mid: [0.44, 0.24, 0.32], hor: [1.15, 0.44, 0.14], gnd: [0.14, 0.09, 0.08], hill: [0.08, 0.05, 0.08],
    hemiSky: [0.46, 0.42, 0.74], hemiGnd: [0.46, 0.25, 0.15], hemiI: 1.2,
    fog: [0.34, 0.28, 0.28], fogSun: [0.95, 0.46, 0.18], fogD: 0.0062, fogH: [0.5, 3], cloud: 0.5, cloudCol: [1.0, 0.44, 0.28], stars: 0.15,
    envI: 0.75, amb: 0.24, expo: 1.08, sat: 1, tint: [1.01, 1, 0.99], shad: [0.98, 0.99, 1.03], high: [1.03, 1, 0.96], con: 1.06, vol: 0.0095, rays: 0.42, wet: 0,
    lamp: [1.0, 0.68, 0.38], eve: 1, lit: 0.2, air: 'motes', ambient: 'wind', reverb: 0.25,
    sky: { u: 0.613, el: 4.7, g: 0.36, sat: 1, tint: [1.16, 0.98, 0.86], disc: 0.35, amb: 1.15 },
  },
  night: {
    name: '月夜', sun: [60, 50], disc: 17, sunCol: [0.6, 0.7, 1], sunI: 1.1,
    zen: [0.010, 0.016, 0.05], mid: [0.020, 0.034, 0.085], hor: [0.05, 0.07, 0.14], gnd: [0.02, 0.025, 0.035], hill: [0.012, 0.016, 0.03],
    hemiSky: [0.22, 0.32, 0.60], hemiGnd: [0.08, 0.08, 0.12], hemiI: 1.15,
    fog: [0.03, 0.04, 0.062], fogSun: [0.03, 0.04, 0.06], fogD: 0.009, fogH: [0.6, 3], cloud: 0.34, cloudCol: [0.10, 0.12, 0.20], stars: 1,
    envI: 0.7, amb: 0.36, expo: 2.1, sat: 0.95, tint: [0.99, 1, 1.02], shad: [0.97, 0.99, 1.04], high: [1.02, 1, 0.97], con: 1.04, vol: 0.008, rays: 0.06, wet: 0.7,
    lamp: [1.0, 0.68, 0.38], eve: 1, lit: 0.4, air: 'mist', ambient: 'wind', reverb: 0.3,
    sky: { u: 0.5989, el: 17, g: 0.05, sat: 0.8, tint: [0.9, 1, 1.15], disc: 0.04, amb: 2.4 },
  },
};
export const ENV_IDS = Object.keys(ENVS);

const SKY_VERT = 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SKY_FRAG = /* glsl */`
uniform vec3 uZen, uMid, uHor, uGnd, uSunCol, uSunDir, uCloudCol, uFog; uniform vec3 fogSunCol; uniform float uCloud, uTime, uDisc, uStars, uPhoto; uniform sampler2D tSkyP; uniform vec4 uSkyA; uniform vec3 uSkyT; uniform sampler2D tSkyQ; uniform vec4 uSkyB; uniform vec3 uSkyV; uniform float uSkyK, uFlash;   // 第二組 = 換天氣時要變成的那張照片，uSkyK = 換到幾成；uSkyA = 水平轉多少、亮度、飽和度、太陽本體
varying vec3 vDir;
${FOG_GLSL}
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(.8, .6, -.6, .8) * p * 2.03 + 11.7; a *= .5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float c = dot(d, uSunDir), sd = max(c, 0.), h = max(d.y, 0.);
  if (uPhoto > .5) {                                                                       // 真實天空照片：上半球，亮度存成 (c/(1+c))^(1/2.2)
    vec2 q = vec2(fract(atan(d.z, d.x) * .159155 + .5 + uSkyA.x), clamp(asin(clamp(d.y, -1., 1.)) * .63662, .002, .998));
    vec3 e = pow(textureLod(tSkyP, q, 0.).rgb, vec3(2.2)); vec3 col = e / max(1. - e, vec3(.008));
    float l = dot(col, vec3(.2126, .7152, .0722)); col = max(mix(vec3(l), col, uSkyA.z), 0.) * uSkyT * uSkyA.y * pow(max(l, .06), -.20);
    if (uSkyK > 0.) { q.x = fract(q.x - uSkyA.x + uSkyB.x); e = pow(textureLod(tSkyQ, q, 0.).rgb, vec3(2.2)); vec3 c2 = e / max(1. - e, vec3(.008)); l = dot(c2, vec3(.2126, .7152, .0722)); c2 = max(mix(vec3(l), c2, uSkyB.z), 0.) * uSkyV * uSkyB.y * pow(max(l, .06), -.20); col = mix(col, c2, uSkyK); }
    col *= 1. + uFlash * 2.2;
    vec3 air = airCol(uFog, d, uSunDir, fogSunCol);
    if (uDisc > .5) col += uSunCol * (smoothstep(.99955, .99975, c) * 60. + pow(sd, 900.) * 1.5) * mix(uSkyA.w, uSkyB.w, uSkyK); else col = min(col, vec3(6.));
    col = mix(col, air, smoothstep(.13, -.01, d.y) * .75);
    col = mix(col, uDisc > .5 ? mix(uGnd, air, .6) : uGnd, smoothstep(0., -.05, d.y));
    gl_FragColor = vec4(col, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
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

// 給別的著色器用：某個方向看到的天空是什麼顏色（玻璃反射）。要的參數就是 Environment.u 裡的那幾個
export const SKY_GLSL = `uniform sampler2D tSkyP, tSkyQ; uniform vec4 uSkyA, uSkyB; uniform vec3 uSkyT, uSkyV, uHor, uZen; uniform float uPhoto, uSkyK;
vec3 skyAt(vec3 d) { if (uPhoto < .5) return mix(uHor, uZen, smoothstep(0., .6, max(d.y, 0.))); vec2 q = vec2(fract(atan(d.z, d.x) * .159155 + .5 + uSkyA.x), clamp(asin(clamp(abs(d.y), 0., 1.)) * .63662, .002, .998)); vec3 e = pow(textureLod(tSkyP, q, 0.).rgb, vec3(2.2)); vec3 c = min(e / max(1. - e, vec3(.008)), vec3(8.)) * uSkyT * uSkyA.y;
  if (uSkyK > 0.) { q.x = fract(q.x - uSkyA.x + uSkyB.x); e = pow(textureLod(tSkyQ, q, 0.).rgb, vec3(2.2)); c = mix(c, min(e / max(1. - e, vec3(.008)), vec3(8.)) * uSkyV * uSkyB.y, uSkyK); } return c; }`;
export const SKY_KEYS = ['tSkyP', 'tSkyQ', 'uSkyA', 'uSkyB', 'uSkyT', 'uSkyV', 'uSkyK', 'uPhoto'];   // 用到 skyAt 的材質要接上的共用參數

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
      uCloud: { value: 0.4 }, uTime: { value: 0 }, uDisc: { value: 1 }, uStars: { value: 0 }, uPhoto: { value: 0 }, tSkyP: { value: null }, uSkyA: { value: new THREE.Vector4() }, uSkyT: { value: new THREE.Vector3(1, 1, 1) },
      tSkyQ: { value: null }, uSkyB: { value: new THREE.Vector4() }, uSkyV: { value: new THREE.Vector3(1, 1, 1) }, uSkyK: { value: 0 }, uFlash: { value: 0 },
    };
    this.lit = { uSunDir: v3(), uSunCol: v3(), uSky: v3(), uGndC: v3() };   // 太陽方向與亮度、天空光、地面反彈光：不走 Three.js 打光的著色器（遠景、樹、草）共用
    this.photos = new Map(); this.usePhoto = false; this.onSky = null; this.ready = Promise.resolve();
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
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.updateProjectionMatrix(); this.sun.shadow.radius = ((sc.far - sc.near) * 0.028) / (r * 2);   // 影子邊緣散開的程度（atmos.js）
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
    this.id = id; this.def = d; this.u.uSkyK.value = this.u.uFlash.value = 0; this._base(d); this._skyPhoto(); return d;
  }
  // 太陽、天空、霧的參數（gate = 雲飄過太陽時陽光剩幾成）
  _base(d, gate = 1) {
    const az = (d.sun[0] * Math.PI) / 180, el = (d.sun[1] * Math.PI) / 180;
    this.sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    const de = ((d.disc ?? d.sun[1]) * Math.PI) / 180;
    this.discDir.set(Math.cos(de) * Math.sin(az), Math.sin(de), Math.cos(de) * Math.cos(az));
    ATM.dir.set(this.discDir.toArray()); ATM.sun.set(d.fogSun);
    this.sun.color.setRGB(d.sunCol[0], d.sunCol[1], d.sunCol[2]); this.sun.intensity = d.sunI * gate;
    this.sun.target.position.copy(this.center); this.sun.position.copy(this.center).addScaledVector(this.sunDir, 110);
    this.hemi.color.setRGB(d.hemiSky[0], d.hemiSky[1], d.hemiSky[2]); this.hemi.groundColor.setRGB(d.hemiGnd[0], d.hemiGnd[1], d.hemiGnd[2]); this.hemi.intensity = d.hemiI;
    this.scene.fog.color.setRGB(d.fog[0], d.fog[1], d.fog[2]); this.scene.fog.density = d.fogD;
    const u = this.u;
    u.uZen.value.fromArray(d.zen); u.uMid.value.fromArray(d.mid); u.uHor.value.fromArray(d.hor); u.uGnd.value.fromArray(d.gnd); u.uFog.value.fromArray(d.fog);
    u.uSunCol.value.fromArray(d.sunCol).multiplyScalar(Math.min(1, d.sunI / 3.5) * gate); u.uCloudCol.value.fromArray(d.cloudCol);
    u.uCloud.value = d.cloud; u.uStars.value = d.stars;
    this.skirtMat.color.setRGB(d.gnd[0] * 1.3, d.gnd[1] * 1.3, d.gnd[2] * 1.3);
  }

  // 換天氣換到一半：d = 已經混好的參數，a、b = 兩頭各是哪一種（天空照片互相融接），k = 換到幾成，fl = 閃電多亮，bake = 要不要重烤反射用的天空
  blend(a, b, k, d, groundY, gate, fl, bake) {
    this.id = '*'; this.def = d; this.skirt.position.y = groundY - 0.02; ATM.hgt[0] = groundY; ATM.hgt[1] = d.fogH[0]; ATM.hgt[2] = d.fogH[1]; this._base(d, gate);
    const u = this.u, A = this._photo(a.photo), B = this._photo(b.photo), on = !!(this.usePhoto && A && (B || k <= 0)), put = (D, t, v) => { const S = D.sky; t.set(S.u - (Math.atan2(this.discDir.z, this.discDir.x) / (Math.PI * 2) + 0.5) + 2, S.g, S.sat, S.disc * gate); v.fromArray(S.tint); };
    u.uFlash.value = fl; if (on) { u.tSkyP.value = A; put(a, u.uSkyA.value, u.uSkyT.value); u.tSkyQ.value = B || A; put(b, u.uSkyB.value, u.uSkyV.value); } u.uSkyK.value = on ? k : 0;
    this._light(on, d, gate, 1 + fl * 1.6); if (bake) { u.uFlash.value = 0; this._bakeEnv(); u.uFlash.value = fl; }
  }
  wxOff() { this.id = null; this.u.uSkyK.value = this.u.uFlash.value = 0; }
  // 拿一張天空照片；還沒載就開始載（先回傳 null，載好後由 onSky 通知）
  _photo(id) {
    if (!this.usePhoto) return null; const t = this.photos.get(id); if (t !== undefined) return t; this.photos.set(id, null);
    this.ready = fetch(`assets/sky/${id}.webp`).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((bmp) => {
      const x = new THREE.Texture(bmp); x.flipY = false; x.generateMipmaps = false; x.minFilter = x.magFilter = THREE.LinearFilter; x.wrapS = THREE.RepeatWrapping; x.colorSpace = THREE.NoColorSpace; x.needsUpdate = true;
      this.photos.set(id, x); if (this.id === id) this._skyPhoto(); if (this.onSky) this.onSky(id);
    }).catch((e) => console.info('天空照片沒有載入，改用程式畫的天空：' + e.message));
    return null;
  }

  // 天空照片：用到哪張才載哪張。載到之前（或載入失敗時）用程式畫的天空
  _skyPhoto() {
    const d = this.def, S = d.sky, t = S ? this._photo(this.id) : null, u = this.u, on = !!t;
    if (on) { u.tSkyP.value = t; u.uSkyA.value.set(S.u - (Math.atan2(this.discDir.z, this.discDir.x) / (Math.PI * 2) + 0.5) + 2, S.g, S.sat, S.disc); u.uSkyB.value.w = S.disc; u.uSkyT.value.fromArray(S.tint); }
    this._light(on, d); this._bakeEnv();
  }
  // 打光：有照片時天空光來自照片。gate = 陽光剩幾成、boost = 天空光加成（閃電）。遠景、樹、花草、水共用 this.lit
  _light(on, d, gate = 1, boost = 1) {
    const u = this.u, S = d.sky; u.uPhoto.value = on ? 1 : 0; this.photoOn = on;
    if (on) { const k = d.sunI * gate * Math.max(0.2, this.sunDir.y) * 0.32 + S.g; u.uGnd.value.set(d.gnd[0] * d.sunCol[0] * k, d.gnd[1] * d.sunCol[1] * k, d.gnd[2] * d.sunCol[2] * k); }   // 地面反彈上來的光
    else u.uGnd.value.fromArray(d.gnd);
    const L = this.lit, mc = (d.sunI * gate) / Math.PI; L.uSunDir.value.copy(this.sunDir); L.uSunCol.value.set(d.sunCol[0] * mc, d.sunCol[1] * mc, d.sunCol[2] * mc);
    if (on) { const g = S.g * S.amb * boost; L.uSky.value.set(S.tint[0] * g * 0.93, S.tint[1] * g, S.tint[2] * g * 1.14); L.uGndC.value.copy(u.uGnd.value).multiplyScalar(S.amb * boost); } else { const h = d.hemiI * 0.75 * boost; L.uSky.value.set(d.hemiSky[0] * h, d.hemiSky[1] * h, d.hemiSky[2] * h); L.uGndC.value.set(d.hemiGnd[0] * h * 0.8, d.hemiGnd[1] * h * 0.8, d.hemiGnd[2] * h * 0.8); }
    this.hemi.intensity = d.hemiI * (on ? 0.12 : 1) * boost; this.scene.environmentIntensity = (on ? S.amb : d.envI) * boost;
  }
  setPhoto(on) { if (on === this.usePhoto) return; this.usePhoto = on; if (this.id && this.id !== '*') this._skyPhoto(); }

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
