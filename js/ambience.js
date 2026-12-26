import * as THREE from 'three';
import './atmos.js';

// 空氣裡飄的東西：浮塵、落葉、風沙、細雨、薄霧。固定一群粒子圍著鏡頭轉，全部在著色器裡算位置（CPU 完全不用動）。
// 粒子走出範圍就從另一邊繞回來，所以走到哪裡都有；頭上有屋頂的地方不會下雨、不會有落葉。
// n 數量、box 範圍（公尺）、v 速度、sway 飄動幅度、size 大小（公尺）、a 濃度、c 顏色、sky 只出現在露天、sun 朝太陽看時變亮幾倍
const KIND = {
  motes: { n: 700, box: [22, 10, 22], v: [0.25, 0.06, 0.12], sway: 0.5, size: 0.020, a: 0.42, c: [1.0, 0.86, 0.66], sun: 5, sky: 0 },
  leaves: { n: 150, box: [30, 14, 30], v: [1.3, -0.9, 0.5], sway: 1.3, size: 0.13, a: 1, c: [0.62, 0.26, 0.05], sun: 1.0, sky: 1, leaf: 1 },
  sand: { n: 900, box: [24, 7, 24], v: [4.2, -0.10, 1.4], sway: 0.35, size: 0.022, a: 0.36, c: [1.0, 0.82, 0.55], sun: 3, sky: 1 },
  rain: { n: 1100, box: [20, 14, 20], v: [0.6, -13, 0.3], sway: 0, size: 0.20, a: 0.20, c: [0.70, 0.80, 0.95], sun: 0.6, sky: 1, rain: 1 },
  pour: { n: 3600, box: [18, 13, 18], v: [1.3, -15, 0.6], sway: 0, size: 0.34, a: 0.34, c: [0.80, 0.88, 1.0], sun: 0.6, sky: 1, rain: 1 },
  snow: { n: 1500, box: [22, 13, 22], v: [0.7, -1.5, 0.35], sway: 0.55, size: 0.034, a: 0.9, c: [0.95, 0.97, 1.0], sun: 0.6, sky: 1 },
  mist: { n: 60, box: [34, 3.0, 34], v: [0.35, 0.0, 0.15], sway: 0.7, size: 5.5, a: 0.045, c: [0.40, 0.52, 0.80], sun: 1.2, sky: 1, soft: 1, low: 1 },
};

export class Ambience {
  constructor(scene, world) {
    this.world = world; this.scene = scene; this.kind = ''; this.mesh = null; this.fade = 1;   // fade = 濃度再乘多少（換天氣時淡入淡出）
  }
  apply(kind, density, groundY, d) {
    const key = kind + density;
    if (this.kind !== key) {
      this.kind = key; if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; }
      const K = KIND[kind]; if (!K || !density) return;
      const n = Math.max(20, Math.round(K.n * density)), pos = new Float32Array(n * 3), rnd = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); rnd[i * 2] = Math.random(); rnd[i * 2 + 1] = Math.random(); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.BufferAttribute(rnd, 2));
      const U = this.world.U, V = (a) => ({ value: new THREE.Vector3(...a) });
      const m = new THREE.ShaderMaterial({
        uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tSky: U.tSky, tGlow: U.tGlow, uWorld: U.uWorld, uBox: V(K.box), uV: V(K.v), uC: V(K.c), uP: { value: new THREE.Vector4(K.sway, K.size, K.a, K.sun) }, uT: { value: 0 }, uScale: { value: 600 }, uGy: { value: 0 }, uFade: { value: 1 }, uAmb: V([1, 1, 1]), uSunC: V([1, 1, 1]) },
        defines: { SKY: K.sky, LEAF: K.leaf || 0, RAIN: K.rain || 0, SOFT: K.soft || 0, LOW: K.low || 0 },
        vertexShader: `attribute vec2 aR; uniform vec3 uBox, uV, uWorld, uC, uAmb, uSunC, fogSunDir; uniform vec4 uP; uniform float uT, uScale, uGy, uFade; uniform highp sampler3D tSky, tGlow; varying vec4 vC; varying vec2 vR;
#include <fog_pars_vertex>
void main() {
  vec3 p = position * uBox + uV * uT * (.7 + .6 * aR.x) + uP.x * vec3(sin(uT * (.5 + aR.x) + aR.y * 6.3), .5 * sin(uT * (.7 + aR.y) + aR.x * 6.3), cos(uT * (.45 + aR.y) + aR.x * 9.));
  vec3 q = mod(p - cameraPosition, uBox) - uBox * .5; vec3 w = cameraPosition + q;
#if LOW
  w.y = uGy + .4 + position.y * uBox.y; q.y = w.y - cameraPosition.y;
#endif
  vec4 mvPosition = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mvPosition;
  float dist = length(q), edge = smoothstep(.5, .36, abs(q.x) / uBox.x) * smoothstep(.5, .36, abs(q.z) / uBox.z);
  vec3 tc = w.xzy / uWorld; float inb = step(0., min(tc.x, tc.y)) * step(max(tc.x, tc.y), 1.);
  float sky = tc.z > 1. || inb < .5 ? 1. : texture(tSky, tc).r * 17.;
  vec3 gl = inb > .5 ? texture(tGlow, tc).rgb : vec3(0.); gl *= gl * 4.;
  float sun = pow(max(dot(q / dist, fogSunDir), 0.), 6.);
  float a = uP.z * uFade * edge * smoothstep(.35, 1.4, dist);
#if SKY
  a *= smoothstep(.72, .98, sky);
#endif
  vC = vec4(uC * (uAmb * sky * sky + uSunC * sun * uP.w * sky + gl * 1.4), a); vR = vec2(aR.y * 6.283 + uT * (1.5 + aR.x * 3.), aR.x);
  gl_PointSize = min(uP.y * (.6 + .8 * aR.x) * uScale / max(.1, -mvPosition.z), 900.);
#if !SOFT && !RAIN
  if (gl_PointSize < 1.6) { vC.a *= gl_PointSize / 1.6; gl_PointSize = 1.6; }
#endif
#if SOFT
  vC.a *= smoothstep(1., 6., dist);
#endif
#include <fog_vertex>
}`,
        fragmentShader: `varying vec4 vC; varying vec2 vR;
#include <fog_pars_fragment>
void main() {
  vec2 p = gl_PointCoord * 2. - 1.; float a = 1.; vec3 c = vC.rgb;
#if LEAF
  float s = sin(vR.x), k = cos(vR.x); p = mat2(k, s, -s, k) * p; p.y /= max(.18, abs(cos(vR.x * .7)));          // 一邊轉一邊翻面
  a = step(abs(p.y), (1. - p.x * p.x) * .52) * step(abs(p.x), .96); c *= mix(vec3(1.25, .9, .5), vec3(.8, .55, .6), vR.y) * (.75 + .5 * abs(cos(vR.x * .7))); c *= 1. - .35 * smoothstep(.08, .0, abs(p.y));
#elif RAIN
  a = smoothstep(.09, .0, abs(p.x + p.y * .06)) * smoothstep(1., .5, abs(p.y));
#elif SOFT
  a = pow(max(0., 1. - dot(p, p)), 1.6);
#else
  a = smoothstep(1., .1, length(p));
#endif
  a *= vC.a; if (a < .004) discard;
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
        transparent: true, depthWrite: false, fog: true,
      });
      this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.scene.add(this.mesh);
    }
    if (!this.mesh) return;
    const u = this.mesh.material.uniforms; u.uGy.value = groundY;
    const a = d.hemiI * 0.42, s = d.sunI * 0.22; u.uAmb.value.set(d.hemiSky[0] * a + s * d.sunCol[0] * 0.5, d.hemiSky[1] * a + s * d.sunCol[1] * 0.5, d.hemiSky[2] * a + s * d.sunCol[2] * 0.5); u.uSunC.value.set(d.sunCol[0] * s, d.sunCol[1] * s, d.sunCol[2] * s);
  }
  update(dt, cam, viewH) {
    if (!this.mesh) return;
    const u = this.mesh.material.uniforms; u.uFade.value = this.fade; u.uT.value = (u.uT.value + dt) % 3600; u.uScale.value = (viewH * 0.5) / Math.tan((cam.fov * Math.PI) / 360);
    // 換地圖大小時天光貼圖會換一張，uniform 物件是跟方塊共用的，所以不用另外更新
  }
}
