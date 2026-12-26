import * as THREE from 'three';

// 畫質選項。pr = 解析度倍率上限、shadow = 陰影貼圖大小（0 = 關）、msaa = 反鋸齒取樣數、tex = 方塊材質解析度
// photo = 用照片材質（assets/tex）、pom = 視差凹凸（牆縫、石塊真的有深度）
// scat = 地面的草、碎石、落葉（0 沒有、1 中、2 高）
// ao = 接觸陰影每個點看幾個方向（0 = 關）、vol = 體積光束沿視線取幾個點、ssr = 積水的動態反射
// back = 圍牆外的遠景、deco = 燈光裝飾與積水、air = 空氣裡飄的粒子要多密（0 = 沒有）、rays = 太陽光束
export const QUALITY = {
  low: { name: '低', pr: 1, shadow: 1024, post: false, msaa: 0, tex: 512, photo: true, pom: 0, back: true, deco: true, air: 0.4, rays: false },
  medium: { name: '中', pr: 1.25, shadow: 2048, post: true, msaa: 2, tex: 1024, photo: true, pom: 1, ao: 1, vol: 8, ssr: true, scat: 1, back: true, deco: true, air: 0.8, rays: true },
  high: { name: '高', pr: 1.75, shadow: 4096, post: true, msaa: 4, tex: 1024, photo: true, pom: 1, ao: 2, vol: 14, ssr: true, scat: 2, back: true, deco: true, air: 1, rays: true },
  // 沒有顯示卡（軟體算圖）時用的，也是自動測試跑的設定
  min: { name: '最低', pr: 1, shadow: 0, post: false, msaa: 0, tex: 128, photo: false, pom: 0, back: false, deco: false, air: 0, rays: false },
};

const _v = new THREE.Vector3(), _m = new THREE.Matrix4();
const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const mkMat = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

// 光暈第一步：只留下比門檻亮的部分，順便縮成一半
const F_BRIGHT = `uniform sampler2D tSrc, tSmk, tGun; uniform float uSmkOn; uniform vec2 uTexel; uniform float uThresh; varying vec2 vUv;
void main() {
  vec3 c = (texture2D(tSrc, vUv + uTexel * vec2(-1., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(-1., 1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., 1.)).rgb) * .25;
  c = min(c, vec3(48.)); if (uSmkOn > .5 && texture2D(tGun, vUv).r > .0012) { vec4 q = texture2D(tSmk, vUv); c = c * (1. - q.a) + q.rgb; }   // 煙後面的燈不能透出光暈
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
// ── 從深度算出來的東西 ──────────────────────────────────────────
// 接觸陰影（GTAO）：看每個點周圍有多少天空被旁邊的東西擋住。r = 沒被擋住的比例、g = 離鏡頭多遠（公尺）。
// 結果下一格才用（world.js、skylit.js 拿它去壓環境光），這樣煙霧、火焰蓋在上面時不會透出後面的陰影
// 深度小於 .0012 的是手上的槍（畫槍時把深度壓在最前面那一小段），當作不存在
const DEPTH = `uniform sampler2D tDepth; uniform vec2 uTan, uNF; varying vec2 vUv;
float lz(vec2 uv) { float d = texture2D(tDepth, uv).r; if (d < .0012) return 1e4; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
vec3 vp(vec2 uv) { float z = lz(uv); return vec3((uv * 2. - 1.) * uTan * z, -z); }`;
const F_AO = (dirs) => `${DEPTH}
uniform vec2 uTexel; uniform float uPxK;
void main() {
  float z = lz(vUv); if (z > uNF.y * .5) { gl_FragColor = vec4(1., 1e4, 0., 1.); return; }
  vec3 P = vp(vUv), V = normalize(-P);
  vec3 r1 = vp(vUv + vec2(uTexel.x, 0.)) - P, l1 = P - vp(vUv - vec2(uTexel.x, 0.)), u1 = vp(vUv + vec2(0., uTexel.y)) - P, d1 = P - vp(vUv - vec2(0., uTexel.y));
  vec3 N = normalize(cross(abs(r1.z) < abs(l1.z) ? r1 : l1, abs(u1.z) < abs(d1.z) ? u1 : d1));
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), ig2 = fract(ign * 7.31 + .5), R = .9, rp = min(R * uPxK / z, .22), vis = 0.;
  for (int i = 0; i < ${dirs}; i++) {
    float an = (float(i) + ign) * 3.14159265 / float(${dirs}); vec2 w = vec2(cos(an), sin(an)); vec3 sd = vec3(w, 0.), od = sd - dot(sd, V) * V, ax = normalize(cross(od, V)), pn = N - ax * dot(N, ax);
    float lp = length(pn), cn = clamp(dot(pn, V) / max(lp, 1e-4), -1., 1.), n = sign(dot(od, pn)) * acos(cn), hA = -1., hB = -1.;
    for (int s = 0; s < 4; s++) {
      float q = (float(s) + ig2) / 4.; vec2 o = w * vec2(uTan.y / uTan.x, 1.) * max(rp * q * q, uTexel.y * float(s + 1));
      vec3 a = vp(vUv + o) - P, b = vp(vUv - o) - P; float la = length(a), lb = length(b);
      hA = max(hA, mix(-1., dot(a, V) / la, clamp((R - la) / (R * .7), 0., 1.))); hB = max(hB, mix(-1., dot(b, V) / lb, clamp((R - lb) / (R * .7), 0., 1.)));
    }
    float h1 = n + max(-acos(clamp(hB, -1., 1.)) - n, -1.5707963), h2 = n + min(acos(clamp(hA, -1., 1.)) - n, 1.5707963), sn = sin(n);
    vis += lp * .25 * ((-cos(2. * h1 - n) + cn + 2. * h1 * sn) + (-cos(2. * h2 - n) + cn + 2. * h2 * sn));
  }
  vis = clamp(vis / float(${dirs}), 0., 1.);
  gl_FragColor = vec4(vis, z, 0., 1.);
}`;
const F_AOB = `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() { vec2 c = texture2D(tSrc, vUv).rg; float s = c.r, w = 1.; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 t = texture2D(tSrc, vUv + uDir * float(i)).rg; float k = exp(-float(i * i) * .12) * max(0., 1. - abs(t.g - c.g) / (.04 * c.g + .03)); s += t.r * k; w += k; } gl_FragColor = vec4(s / w, c.g, 0., 1.); }`;
// 體積光：沿著視線一步一步走，問陰影貼圖「這裡曬得到太陽嗎」，曬得到的空氣就會亮 → 窗戶、門洞、屋簷邊會有光束
// uSmk = 煙霧彈的球：光束只算到煙的表面為止，不會讓人看出煙後面的形狀
const F_VOL = (n) => `uniform sampler2D tZ, tShadow; uniform vec2 uTan; uniform mat4 uCamW, uShM; uniform vec3 uCam, uSunD, uGround; uniform float uFogD; uniform vec4 uSmk[4]; varying vec2 vUv;
#include <packing>
void main() {
  float z = texture2D(tZ, vUv).g; vec3 vd = vec3((vUv * 2. - 1.) * uTan, -1.), wd = mat3(uCamW) * vd; float kl = length(wd), T = min(z * kl, 42.); wd /= kl;
  for (int i = 0; i < 4; i++) if (uSmk[i].w > 0.) { vec3 oc = uCam - uSmk[i].xyz; float b = dot(oc, wd), c = dot(oc, oc) - uSmk[i].w * uSmk[i].w, q = b * b - c; if (q > 0.) { float t = -b - sqrt(q); if (c < 0.) T = 0.; else if (t > 0.) T = min(T, t); } }
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), acc = 0., dt = T / float(${n});
  for (int i = 0; i < ${n}; i++) {
    float t = (float(i) + j) * dt; vec3 p = uCam + wd * t; vec3 sc = (uShM * vec4(p, 1.)).xyz; float lit = 1.;
    if (sc.x > 0. && sc.x < 1. && sc.y > 0. && sc.y < 1. && sc.z < 1.) lit = step(sc.z - .0006, unpackRGBAToDepth(texture2D(tShadow, sc.xy)));
    acc += lit * (1. + 1.2 * exp(-max(p.y - uGround.x, 0.) * .35)) * exp(-t * uFogD * 2.);
  }
  float c = dot(wd, uSunD), g = .62, ph = min((1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5) * .25, .9) + .30;
  gl_FragColor = vec4(vec3(acc * dt * ph), 1.);
}`;
const F_BLUR = `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
uniform sampler2D tZ; void main() { float z = texture2D(tZ, vUv).g, s = 0., w = 0.; for (int i = -3; i <= 3; i++) { vec2 p = vUv + uDir * float(i); float k = exp(-float(i * i) * .16) * (1e-4 + max(0., 1. - abs(texture2D(tZ, p).g - z) / (.08 * z + .05))); s += texture2D(tSrc, p).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.); }`;
// 體積煙：沿著視線一步一步穿過煙團，每一步算濃度、太陽照不照得進來（煙自己會擋光）、有沒有在建築的影子裡。
// 遊戲判定「被煙擋住」的範圍（半徑的 89%）裡濃度一定夠高，完全看不穿；只有最外圈是散的
const F_SMOKE = `precision highp sampler3D; uniform sampler2D tZ, tShadow; uniform sampler3D tN; uniform vec2 uTan; uniform mat4 uCamW, uShM; uniform vec3 uCam, uSunD, uSunC, uSky, uGnd, uFogC; uniform float uFogD, uT, uSh; uniform vec4 uSmk[4], uSmP[4]; varying vec2 vUv;
#include <packing>
float dn(vec3 p, int i, bool fine) { vec3 d = p - uSmk[i].xyz; float q = length(d) / uSmk[i].w; if (q > 1.34) return 0.; vec3 w = p * .115 + vec3(uSmP[i].y, -uT * .011, uT * .006); float n = texture(tN, w).r * .56 + texture(tN, w * 2.7 + vec3(0., -uT * .012, 0.)).r * .29; n += fine ? texture(tN, w * 7.1 + vec3(uT * .02, -uT * .03, 0.)).r * .15 : .075; return smoothstep(1.24, .99, q + (n - .5) * .85); }
void main() {
  float z = texture2D(tZ, vUv).g; vec3 vd = vec3((vUv * 2. - 1.) * uTan, -1.), wd = mat3(uCamW) * vd; float kl = length(wd), tS = z * kl, T = 1., tw = 0., aw = 0.; wd /= kl; vec3 C = vec3(0.);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), cs = dot(wd, uSunD), ph = .62 + .55 * pow(max(cs, 0.), 4.);
  for (int i = 0; i < 4; i++) {
    if (uSmk[i].w <= 0. || T < .012) continue; vec3 oc = uCam - uSmk[i].xyz; float ro = uSmk[i].w * 1.34, b = dot(oc, wd), D = b * b - dot(oc, oc) + ro * ro; if (D <= 0.) continue; D = sqrt(D); float t0 = max(-b - D, 0.), t1 = min(D - b, tS); if (t1 <= t0) continue;
    float dt = (t1 - t0) / 26.;
    for (int s = 0; s < 26; s++) {
      float t = t0 + (float(s) + j) * dt; vec3 p = uCam + wd * t; float d = dn(p, i, true) * uSmP[i].x; if (d < .004) continue;
      float r = uSmk[i].w, o = dn(p + uSunD * r * .14, i, false) + dn(p + uSunD * r * .36, i, false) * 1.5 + dn(p + uSunD * r * .75, i, false) * 1.8, Ts = exp(-o * r * .42) * .82 + exp(-o * r * .10) * .18, up = dn(p + vec3(0., r * .30, 0.), i, false), lit = 1.;
      if (uSh > .5) { vec3 sc = (uShM * vec4(p, 1.)).xyz; if (sc.x > 0. && sc.x < 1. && sc.y > 0. && sc.y < 1. && sc.z < 1.) lit = step(sc.z - .0006, unpackRGBAToDepth(texture2D(tShadow, sc.xy))); }
      vec3 L = (uSunC * Ts * ph * lit + mix(uGnd, uSky, clamp((p.y - uSmk[i].y) / r * .5 + .55, 0., 1.)) * mix(1., .42, up)) * .80 * uSmP[i].z; float a = 1. - exp(-d * 8. * dt); C += T * a * L; tw += T * a * t; aw += T * a; T *= 1. - a; if (T < .012) break;
    }
  }
  if (T < .03) T = 0.; if (aw > 0.) { float f = uFogD * tw / aw; C = mix(C, uFogC * aw, 1. - exp(-f * f)); }
  gl_FragColor = vec4(C, 1. - T);
}`;
let _n3 = null;                                                   // 可以無縫重複的立體雜訊（煙用），第一次丟煙才算
function noise3() {
  if (_n3) return _n3; const N = 48, d = new Uint8Array(N * N * N), h = (x, y, z, m) => { x = ((x % m) + m) % m; y = ((y % m) + m) % m; z = ((z % m) + m) % m; let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + m * 1013; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const vn = (x, y, z, m) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), S = (t) => t * t * (3 - 2 * t), u = S(x - i), v = S(y - j), w = S(z - k), L = (a, b, t) => a + (b - a) * t; return L(L(L(h(i, j, k, m), h(i + 1, j, k, m), u), L(h(i, j + 1, k, m), h(i + 1, j + 1, k, m), u), v), L(L(h(i, j, k + 1, m), h(i + 1, j, k + 1, m), u), L(h(i, j + 1, k + 1, m), h(i + 1, j + 1, k + 1, m), u), v), w); };
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) d[o] = 255 * Math.min(1, Math.max(0, 0.5 + ((vn((x / N) * 6, (y / N) * 6, (z / N) * 6, 6) * 0.65 + vn((x / N) * 12, (y / N) * 12, (z / N) * 12, 12) * 0.35) - 0.5) * 1.35));
  const t = _n3 = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
// 自動曝光：像眼睛一樣，從室內走到太陽下會慢慢適應（幅度不大，不會影響看人）
const F_EXPO = `uniform sampler2D tSrc, tOld; uniform float uK; varying vec2 vUv;
void main() { float s = 0.; for (int y = 0; y < 5; y++) for (int x = 0; x < 7; x++) s += log(max(dot(min(texture2D(tSrc, (vec2(float(x), float(y)) + .5) / vec2(7., 5.)).rgb, vec3(4.)), vec3(.2126, .7152, .0722)), .004)); float t = clamp(pow(.20 / exp(s / 35.), .42), .80, 1.45); gl_FragColor = vec4(mix(texture2D(tOld, vec2(.5)).r, t, uK)); }`;

// 最後一步：爆炸的震波、熱浪扭曲 → 動態模糊 → 疊上光暈、光束 → 受傷時褪色 → 色調對應 → 對比與分區調色、暗角、顆粒 → 輸出
const F_FINAL = `uniform sampler2D tScene, tBloom, tRays, tVol, tZ, tGun, tExpo; uniform sampler2D tSmk; uniform float uSmkOn, uBloom, uSat, uVig, uTime, uGrain, uCon, uRays, uAsp, uSharp, uMB, uDeep; uniform vec3 uTint, uShad, uHigh, uRayC, uVolC; uniform vec2 uPx, uTan; uniform vec4 uShock[2], uHeat[6]; uniform mat4 uCamW, uPVP; varying vec2 vUv;
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
void main() {
  vec2 uv = vUv;
  for (int i = 0; i < 2; i++) if (uShock[i].w > 0.) {                              // xy = 螢幕位置、z = 半徑、w = 強度
    vec2 d = (vUv - uShock[i].xy) * vec2(uAsp, 1.); float l = length(d), w = uShock[i].z * .28 + .01, k = 1. - smoothstep(0., w, abs(l - uShock[i].z));
    uv -= (d / max(l, 1e-3)) / vec2(uAsp, 1.) * k * uShock[i].w;
  }
  bool gun = uDeep > .5 && texture2D(tGun, vUv).r < .0012;                          // 手上的槍不受熱浪、動態模糊影響
  if (uDeep > .5 && !gun) {
    float z = texture2D(tZ, vUv).g;
    for (int i = 0; i < 6; i++) if (uHeat[i].z > 0.) {                             // 熱浪：火焰上方的空氣一直往上飄，後面的東西會晃動。xy = 螢幕位置、z = 半徑、w = 離鏡頭多遠
      vec2 d = (vUv - uHeat[i].xy) * vec2(uAsp, 1.) / uHeat[i].z; d.y *= d.y > 0. ? .55 : 1.4; float k = smoothstep(1., .15, length(d)) * smoothstep(uHeat[i].w - 1.5, uHeat[i].w, z); if (k <= 0.) continue;
      vec2 q = vUv * vec2(uAsp, 1.) / uHeat[i].z; uv += (vec2(vn(q * 7. + vec2(0., -uTime * 3.1)), vn(q * 7. + vec2(9., -uTime * 3.7))) - .5) * k * min(uHeat[i].z * .055, .012);
    }
  }
  vec3 col = texture2D(tScene, uv).rgb;
  if (uSharp > 0.) {                                                                // 一點點銳化，貼圖的細節比較清楚
    vec3 b = texture2D(tScene, uv + vec2(uPx.x, 0.)).rgb + texture2D(tScene, uv - vec2(uPx.x, 0.)).rgb + texture2D(tScene, uv + vec2(0., uPx.y)).rgb + texture2D(tScene, uv - vec2(0., uPx.y)).rgb;
    vec3 d = col - b * .25; col += clamp(d, -.12 * (col + .02), .12 * (col + .02)) * uSharp * 2.;
  }
  if (uMB > 0. && !gun) {                                                           // 動態模糊：用深度算出這個點上一格在哪裡，沿著那條線抹開
    float z = min(texture2D(tZ, vUv).g, 400.); vec4 w = uCamW * vec4((vUv * 2. - 1.) * uTan * z, -z, 1.), c = uPVP * w; vec2 v = clamp((vUv - (c.xy / c.w * .5 + .5)) * uMB, -.03, .03);
    if (c.w > 0. && length(v / uPx) > 1.5) { float t = 1.; for (int i = 1; i <= 7; i++) { vec2 p = uv - v * (float(i) / 7. - .5 + (h21(vUv * 913. + uTime) - .5) * .14); float ok = step(.0012, texture2D(tGun, p).r); col += texture2D(tScene, p).rgb * ok; t += ok; } col /= t; }
  }
  if (!gun) {                                                                       // 體積光是低解析度算的 → 只拿深度接近的鄰居來放大，輪廓才不會有一圈光暈
    float z0 = texture2D(tZ, uv).g; if (uSmkOn > .5) { vec4 q = vec4(0.); float t = 0.; for (int i = 0; i < 5; i++) { vec2 p = uv + (i == 0 ? vec2(0.) : vec2(i < 3 ? -1. : 1., i == 1 || i == 3 ? -1. : 1.)) * uPx * 1.4; float k = 1e-4 + max(0., 1. - abs(texture2D(tZ, p).g - z0) / (.06 * z0 + .05)); q += texture2D(tSmk, p) * k; t += k; } q /= t; col = col * (1. - q.a) + q.rgb; }
    float s = 0., t = 0.; vec2 vt = uPx * 2.6; for (int i = 0; i < 4; i++) { vec2 p = uv + vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.) * vt; float k = 1e-4 + max(0., 1. - abs(texture2D(tZ, p).g - z0) / (.08 * z0 + .05)); s += texture2D(tVol, p).r * k; t += k; }
    col += s / t * uVolC;
  }
  col += texture2D(tBloom, uv).rgb * uBloom + texture2D(tRays, uv).rgb * uRayC * uRays;
  if (uDeep > .5) col *= texture2D(tExpo, vec2(.5)).r;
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
const V4s = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) }), M4 = () => ({ value: new THREE.Matrix4() }), V2 = () => ({ value: new THREE.Vector2() }), V3 = (v = 1) => ({ value: new THREE.Vector3(v, v, v) }), T0 = () => ({ value: null }), F0 = (v) => ({ value: v });

// 後製流程：場景 →（高動態範圍的畫布）→ 接觸陰影、體積光 → 手上的槍 → 光暈 → 調色 → 螢幕。畫質「低」時整個跳過，直接畫到螢幕。
export class Post {
  constructor(renderer) {
    this.r = renderer; this.on = false; this.samples = 0; this.w = 0; this.h = 0; this.ao = 0; this.volN = 0;
    this.rt = null; this.mips = [];
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), null);
    this.tri.frustumCulled = false;
    this.qscene = new THREE.Scene(); this.qscene.add(this.tri); this.qcam = new THREE.Camera();
    this.mBright = mkMat(F_BRIGHT, { tSrc: T0(), tSmk: T0(), tGun: T0(), uSmkOn: F0(0), uTexel: V2(), uThresh: F0(1.0) });
    this.mDown = mkMat(F_DOWN, { tSrc: T0(), uTexel: V2() });
    this.mUp = mkMat(F_UP, { tSrc: T0(), uTexel: V2() }, { blending: THREE.AdditiveBlending, transparent: true });
    this.mRaySrc = mkMat(F_RAYSRC, { tSrc: T0(), uSun: V2(), uAsp: F0(1) });
    this.mRay = mkMat(F_RAY, { tSrc: T0(), uSun: V2(), uLen: F0(0.4) });
    this.mSmoke = mkMat(F_SMOKE, { tZ: T0(), tShadow: T0(), tN: T0(), uTan: V2(), uCamW: M4(), uShM: M4(), uCam: V3(0), uSunD: V3(0), uSunC: V3(0), uSky: V3(0), uGnd: V3(0), uFogC: V3(0), uFogD: F0(0), uT: F0(0), uSh: F0(0), uSmk: V4s(4), uSmP: V4s(4) });
    this.lit = null;           // env.lit：太陽、天空光的顏色（煙打光用）
    this.mAoB = mkMat(F_AOB, { tSrc: T0(), uDir: V2() }); this.mBlur = mkMat(F_BLUR, { tSrc: T0(), tZ: T0(), uDir: V2() }); this.mExpo = mkMat(F_EXPO, { tSrc: T0(), tOld: T0(), uK: F0(1) });
    this.sunDir = null; this.sun = null; this.rays = 0; this.vol = 0; this.sunI = 0; this.groundY = 0; this.fogD = 0.006;
    this.shocks = [0, 1].map(() => ({ p: new THREE.Vector3(), t: 9, r: 1 })); this.sn = 0; this.wantRays = true;
    this.heat = [];            // 這一格畫面裡的熱源：{ x, y, z, r }（公尺），每一格由 main.js 填
    this.smokes = null;        // 煙霧彈（fx.clouds）
    this.mblur = 0; this.prevVP = new THREE.Matrix4(); this.camW = new THREE.Matrix4(); this.fresh = true;
    this.world = null;         // 要拿上一格的畫面、深度去用的材質參數（world.U）
    this.mFinal = mkMat(F_FINAL, {
      tScene: T0(), tBloom: T0(), tRays: T0(), tVol: T0(), tZ: T0(), tGun: T0(), tExpo: T0(), tSmk: T0(), uSmkOn: F0(0), uBloom: F0(0.16), uSat: F0(1), uVig: F0(0.26), uTime: F0(0), uGrain: F0(0.014), uMB: F0(0), uDeep: F0(0),
      uTint: V3(), uShad: V3(), uHigh: V3(), uRayC: V3(), uVolC: V3(0), uCon: F0(1), uRays: F0(0), uAsp: F0(1), uSharp: F0(0.45), uPx: V2(), uTan: V2(), uCamW: M4(), uPVP: M4(), uShock: V4s(2), uHeat: V4s(6),
    }, { toneMapped: true });
    this.sat = 1; this.hurt = 0;
  }

  // Q = 畫質選項；w、h 是實際像素
  configure(Q, w, h) {
    const on = !!Q.post, samples = Q.msaa;
    if (on === this.on && samples === this.samples && w === this.w && h === this.h && Q.ao === this.ao && Q.vol === this.volN) return;
    this.on = on; this.samples = samples; this.w = w; this.h = h; this.ao = Q.ao | 0; this.volN = Q.vol | 0;
    if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); this.rt = null; }
    for (const m of this.mips) m.dispose();
    this.mips = []; for (const k of ['rayA', 'rayB', 'aoA', 'aoB', 'volA', 'volB', 'smA', 'exA', 'exB']) if (this[k]) { this[k].dispose(); this[k] = null; }
    const U = this.world; if (U) { U.uSSR.value = 0; U.tPrev.value = U.tPrevZ.value = null; }
    if (!on || !w || !h) return;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    if (samples) Object.defineProperty(this.rt, 'samples', { get: () => (this.hold ? 0 : samples), set() {}, configurable: true });
    const mk = (a, b, f = THREE.LinearFilter) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(a)), Math.max(2, Math.round(b)), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: f, magFilter: f });
    let mw = w, mh = h;
    for (let i = 0; i < LEVELS; i++) { mw /= 2; mh /= 2; this.mips.push(mk(mw, mh)); }
    this.rayA = mk(w / 4, h / 4); this.rayB = mk(w / 4, h / 4); this.exA = mk(2, 2); this.exB = mk(2, 2);
    const k = Math.min(0.5, 1200 / w); this.aoA = mk(w * k, h * k); this.aoB = mk(w * k, h * k); this.volA = mk(w / 4, h / 4); this.volB = mk(w / 4, h / 4); this.smA = mk(w * k, h * k); this.fresh = true;
    if (this.mAo) this.mAo.dispose(); if (this.mVol) this.mVol.dispose();
    this.mAo = mkMat(F_AO(this.ao || 1), { tDepth: T0(), uTan: V2(), uNF: V2(), uTexel: V2(), uPxK: F0(1) });
    this.mVol = mkMat(F_VOL(this.volN || 4), { tZ: T0(), tShadow: T0(), uTan: V2(), uCamW: M4(), uShM: M4(), uCam: V3(0), uSunD: V3(0), uGround: V3(0), uFogD: F0(0.006), uSmk: V4s(4) });
    if (U) { U.tPrev.value = this.rt.texture; U.tPrevZ.value = this.aoA.texture; }
  }

  // d = 天氣（env.js）；sunDir = 天上那顆太陽的方向（光束從那裡來）；sun = 太陽光（有陰影貼圖）；groundY = 地面高度
  setGrade(d, sunDir, sun, groundY = 0) {
    const u = this.mFinal.uniforms, V = (t, a) => t.value.set(a[0], a[1], a[2]);
    this.sat = d.sat; V(u.uTint, d.tint); V(u.uShad, d.shad); V(u.uHigh, d.high); V(u.uRayC, d.sunCol); u.uCon.value = d.con; this.rays = d.rays; this.sunDir = sunDir; this.sun = sun; this.groundY = groundY; this.fogD = d.fogD;
    this.vol = d.vol ?? 0.006; this.sunI = d.sunI; V(u.uVolC, d.sunCol); this.fresh = true;
  }
  // 爆炸的震波：畫面從爆炸點往外像水波一樣扭一下。r = 爆炸半徑（公尺）
  shock(x, y, z, r) { const s = this.shocks[this.sn]; this.sn = (this.sn + 1) % 2; s.p.set(x, y, z); s.t = 0; s.r = r; }

  _quad(mat, target) { this.tri.material = mat; this.r.setRenderTarget(target); this.r.render(this.qscene, this.qcam); }

  // 場景裡第一個畫的東西（天空）開始畫的時候，陰影已經畫完了，這時候才告訴 Three.js「這張畫布不用收尾」
  _hook(scene) {
    if (this.hooked === scene) return; this.hooked = scene; if (!this.first) { this.first = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })); this.first.frustumCulled = false; this.first.renderOrder = -1e6; this.first.onBeforeRender = () => { if (this.armed) this.hold = true; }; }
    scene.add(this.first);
  }

  // 從深度算接觸陰影和體積光
  _deep(camera) {
    const ty = Math.tan((camera.fov * Math.PI) / 360), tx = ty * camera.aspect, A = this.mAo.uniforms, B = this.mAoB.uniforms, hw = this.aoA.width, hh = this.aoA.height;
    A.tDepth.value = this.rt.depthTexture; A.uTan.value.set(tx, ty); A.uNF.value.set(camera.near, camera.far); A.uTexel.value.set(1 / hw, 1 / hh); A.uPxK.value = 0.5 / ty;
    this._quad(this.mAo, this.aoA);
    B.tSrc.value = this.aoA.texture; B.uDir.value.set(1 / hw, 0); this._quad(this.mAoB, this.aoB);
    B.tSrc.value = this.aoB.texture; B.uDir.value.set(0, 1 / hh); this._quad(this.mAoB, this.aoA);
    const sh = this.sun && this.sun.castShadow && this.sun.shadow.map, on = this.wantRays && this.vol > 0 && sh, u = this.mFinal.uniforms;
    u.uVolC.value.copy(this.sun ? _v.set(this.sun.color.r, this.sun.color.g, this.sun.color.b) : _v.set(0, 0, 0)).multiplyScalar(on ? this.vol * this.sunI * 0.11 : 0);
    if (on) {
      const v = this.mVol.uniforms, C = this.mBlur.uniforms; v.tZ.value = this.aoA.texture; v.tShadow.value = sh.texture; v.uTan.value.set(tx, ty); v.uCamW.value.copy(camera.matrixWorld); v.uShM.value.copy(this.sun.shadow.matrix);
      v.uCam.value.setFromMatrixPosition(camera.matrixWorld); v.uSunD.value.copy(this.sunDir); v.uGround.value.x = this.groundY; v.uFogD.value = this.fogD;
      for (let i = 0; i < 4; i++) { const c = this.smokes && this.smokes[i]; if (c) v.uSmk.value[i].set(c.x, c.y, c.z, c.r); else v.uSmk.value[i].w = 0; }
      this._quad(this.mVol, this.volA); const qw = this.volA.width, qh = this.volA.height;
      C.tZ.value = this.aoA.texture; C.tSrc.value = this.volA.texture; C.uDir.value.set(1.2 / qw, 0); this._quad(this.mBlur, this.volB); C.tSrc.value = this.volB.texture; C.uDir.value.set(0, 1.2 / qh); this._quad(this.mBlur, this.volA);
    }
    u.uTan.value.set(tx, ty); this.camW.copy(camera.matrixWorld);
  }

  // 體積煙：最後一步才疊到場景上（槍的下面）。所以有煙的時候積水不反射周圍，不然水面倒影會照出煙裡的人
  _smoke(scene, camera) {
    const C = this.smokes; this.mFinal.uniforms.uSmkOn.value = 0; if (!C || !C.length || !this.lit) return; const v = this.mSmoke.uniforms, L = this.lit, m = this.mFinal.uniforms, P = camera.position, sh = this.sun && this.sun.castShadow && this.sun.shadow.map, f = scene.fog;
    const near = [...C].sort((a, b) => (a.x - P.x) ** 2 + (a.y - P.y) ** 2 + (a.z - P.z) ** 2 - ((b.x - P.x) ** 2 + (b.y - P.y) ** 2 + (b.z - P.z) ** 2));
    for (let i = 0; i < 4; i++) { const c = near[i]; if (c) { const k = c.k ?? 1; v.uSmk.value[i].set(c.x, c.y, c.z, Math.max(0.01, c.r * k)); v.uSmP.value[i].set(Math.min(1, k * 3), (c.x * 0.37 + c.z * 0.61) % 1, c.lk ?? 1, 0); } else v.uSmk.value[i].w = 0; }
    v.tN.value = noise3(); v.tZ.value = this.aoA.texture; v.uTan.value.copy(m.uTan.value); v.uCamW.value.copy(camera.matrixWorld); v.uCam.value.setFromMatrixPosition(camera.matrixWorld); v.uSunD.value.copy(L.uSunDir.value); v.uSunC.value.copy(L.uSunCol.value); { const q = L.uSky.value, g = q.x * 0.3 + q.y * 0.5 + q.z * 0.2; v.uSky.value.set(g, g, g * 1.04).lerp(q, 0.4); } v.uGnd.value.copy(L.uGndC.value);
    v.uSh.value = sh ? 1 : 0; if (sh) { v.tShadow.value = sh.texture; v.uShM.value.copy(this.sun.shadow.matrix); } if (f) { v.uFogC.value.set(f.color.r, f.color.g, f.color.b); v.uFogD.value = f.density; } v.uT.value = m.uTime.value;
    this._quad(this.mSmoke, this.smA); m.tSmk.value = this.smA.texture; m.uSmkOn.value = 1;
  }

  // view = 第一人稱的槍（另一個場景，蓋在最上層）；沒有就傳 null。hurt 0..1 = 殘血時畫面褪色的程度
  render(scene, camera, view, dt, hurt = 0) {
    const r = this.r, U = this.world;
    if (!this.on) {
      r.setRenderTarget(null); r.autoClear = true; r.render(scene, camera);
      if (view) { r.autoClear = false; r.clearDepth(); r.render(view.scene, view.camera); r.autoClear = true; }
      return;
    }
    if (U) { U.uSSR.value = this.fresh || this.samples < 1 ? 0 : this.smokes && this.smokes.length ? 0.5 : 1; U.uPrevVP.value.copy(this.prevVP); }          // 沒有反鋸齒時不能一邊畫一邊讀同一張畫布
    // 場景和槍畫在同一趟：反鋸齒的大畫布來回搬很貴，所以場景畫完先不收尾（hold），等槍也畫完才一次收。
    // 槍的深度壓在最前面一小段，一定蓋在場景上面，之後也靠這個分辨哪裡是槍
    const vp = _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), gl = r.getContext(); this._hook(scene); this.armed = this.samples > 0;
    r.setRenderTarget(this.rt); r.autoClear = true; r.render(scene, camera); this.armed = this.hold = false;
    r.autoClear = false; gl.depthRange(0, 0.001); r.setRenderTarget(this.rt); if (view) r.render(view.scene, view.camera); else r.render(this.empty || (this.empty = new THREE.Scene()), this.qcam); gl.depthRange(0, 1); r.autoClear = true;
    this._deep(camera); this._smoke(scene, camera);
    const m = this.mips;
    this.mBright.uniforms.tSrc.value = this.rt.texture; this.mBright.uniforms.uTexel.value.set(0.5 / this.w, 0.5 / this.h); { const q = this.mBright.uniforms, f = this.mFinal.uniforms; q.tSmk.value = this.smA.texture; q.tGun.value = this.rt.depthTexture; q.uSmkOn.value = f.uSmkOn.value; }
    this._quad(this.mBright, m[0]);
    for (let i = 1; i < LEVELS; i++) {
      this.mDown.uniforms.tSrc.value = m[i - 1].texture; this.mDown.uniforms.uTexel.value.set(0.5 / m[i - 1].width, 0.5 / m[i - 1].height);
      this._quad(this.mDown, m[i]);
    }
    // 自動曝光：直接看縮小的場景（取樣點很少，成本可以忽略）
    { const e = this.mExpo.uniforms; e.tSrc.value = this.rt.texture; e.tOld.value = this.exB.texture; e.uK.value = this.fresh ? 1 : 1 - Math.exp(-dt * 1.8); this._quad(this.mExpo, this.exA); const t = this.exA; this.exA = this.exB; this.exB = t; }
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
    const u = this.mFinal.uniforms, th = Math.tan((camera.fov * Math.PI) / 360) * 2;
    u.uRays.value = this.rays * rk; u.tRays.value = this.rayA.texture; u.uAsp.value = this.w / this.h; u.uPx.value.set(1 / this.w, 1 / this.h);
    this.shocks.forEach((s, i) => {
      const q = u.uShock.value[i]; s.t += dt; const k = s.t / 0.38;
      if (k >= 1) { q.w = 0; return; }
      _v.copy(s.p).project(camera); const D = camera.position.distanceTo(s.p), sc = 1 / (Math.max(1.5, D) * th);
      q.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, s.r * 2.2 * (1 - (1 - k) * (1 - k)) * sc, _v.z < 1 ? 0.035 * (1 - k) * Math.min(1, 9 / D) : 0);
    });
    for (let i = 0; i < 6; i++) {
      const q = u.uHeat.value[i], h = this.heat[i]; q.z = 0; if (!h) continue;
      _v.set(h.x, h.y, h.z); const D = camera.position.distanceTo(_v); _v.project(camera); if (_v.z < 1 && D < 60) q.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, h.r / (Math.max(1, D) * th), D);
    }
    this.hurt += (hurt - this.hurt) * Math.min(1, dt * 6);
    u.tScene.value = this.rt.texture; u.tBloom.value = m[0].texture; u.tVol.value = this.volA.texture; u.tZ.value = this.aoA.texture; u.tGun.value = this.rt.depthTexture; u.tExpo.value = this.exB.texture; u.uDeep.value = 1; u.uTime.value = (u.uTime.value + dt) % 1000;
    u.uSat.value = this.sat * (1 - 0.55 * this.hurt); u.uVig.value = 0.26 + 0.34 * this.hurt;
    u.uMB.value = this.fresh ? 0 : this.mblur * Math.min(1.5, 0.0166 / Math.max(dt, 0.004)); u.uCamW.value.copy(this.camW); u.uPVP.value.copy(this.prevVP);
    this._quad(this.mFinal, null);
    this.prevVP.copy(vp); this.fresh = false;
  }
}
