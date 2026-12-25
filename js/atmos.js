import * as THREE from 'three';

// 空氣感：整個遊戲的霧都改成「有方向」的——朝太陽看是暖的、亮的，背對太陽是冷的；貼近地面再濃一點。
// 做法是換掉 Three.js 內建的霧（ShaderChunk），所以每一種材質（方塊、角色、粒子、遠景）都會一起套用。
// ATM 裡的陣列是所有材質共用的同一份（Float32Array 不會被 UniformsUtils.clone 複製），改這裡一次全部生效。
export const ATM = {
  dir: new Float32Array([0, 1, 0]),       // 太陽在天空中的方向
  sun: new Float32Array([0, 0, 0]),       // 朝太陽看時，霧要多加的顏色
  hgt: new Float32Array([0, 0, 4]),       // 貼地的霧：地面高度、濃度加成、往上多少公尺變淡
};

// 給天空著色器共用的同一條公式：某個方向看過去，霧是什麼顏色
export const FOG_GLSL = 'vec3 airCol(vec3 base, vec3 v, vec3 sd, vec3 sc) { float s = max(dot(v, sd), 0.); return base + sc * (pow(s, 24.) * .55 + pow(s, 5.) * .42 + (dot(v, sd) * .5 + .5) * .16); }';

const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogW;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vFogW = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor; varying vec3 vFogW; uniform vec3 fogSunDir; uniform vec3 fogSunCol; uniform vec3 fogHgt;
 #ifdef FOG_EXP2
  uniform float fogDensity;
 #else
  uniform float fogNear; uniform float fogFar;
 #endif
 ${FOG_GLSL}
#endif`;
C.fog_fragment = `#ifdef USE_FOG
{ float fd = length(vFogW);
 #ifdef FOG_EXP2
  float fdn = fogDensity * (1. + fogHgt.y * exp(-max(0., cameraPosition.y + vFogW.y - fogHgt.x) / fogHgt.z));
  float fogFactor = 1. - exp(-fdn * fdn * fd * fd);
 #else
  float fogFactor = smoothstep(fogNear, fogFar, fd);
 #endif
 vec3 fogC = airCol(fogColor, vFogW / max(fd, 1e-4), fogSunDir, fogSunCol);
 #ifdef TONE_MAPPING
  fogC = toneMapping(fogC);
 #endif
 gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(fogC, 1.)).rgb, fogFactor); }
#endif`;
const add = (u) => { u.fogSunDir = { value: ATM.dir }; u.fogSunCol = { value: ATM.sun }; u.fogHgt = { value: ATM.hgt }; };
for (const k in THREE.ShaderLib) if (THREE.ShaderLib[k].uniforms.fogColor) add(THREE.ShaderLib[k].uniforms);
add(THREE.UniformsLib.fog);
