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

// 色調對應：用 AgX 的底片曲線（亮的地方會慢慢褪成白色，不會變成螢光色），再加一點對比和飽和度。所有材質共用。
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  vec3 c = pow(AgXToneMapping(color), vec3(1. / 2.2)); c = pow(c, vec3(1.22)) * 1.06; float l = dot(c, vec3(.2126, .7152, .0722));
  return pow(clamp(mix(vec3(l), c, 1.16), 0., 1.), vec3(2.2));
}`);

// 太陽的影子：離擋住它的東西越遠，邊緣越柔（真實的陽光就是這樣：牆腳的影子很利、屋頂投下來的影子邊緣是散的）。
// 先找附近有沒有東西擋著、平均離多遠，再決定要抹多開。shadowRadius = 每單位深度差要抹開多少（env.js 依地圖大小算）
{ const s = C.shadowmap_pars_fragment, a = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), b = s.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )');
  if (a > 0 && b > a) C.shadowmap_pars_fragment = s.slice(0, a) + `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
			vec2 spx = 1. / shadowMapSize; float srn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, sbd = 0., sbn = 0., sR = max(shadowRadius * .030, 1.5 * spx.x);
			for (int i = 0; i < 5; i++) { float r = sqrt((float(i) + .5) / 5.), t = float(i) * 2.39996 + srn; vec2 o = vec2(cos(t), sin(t)) * r * sR; float d = unpackRGBAToDepth(texture2D(shadowMap, shadowCoord.xy + o)); if (d < shadowCoord.z - r * sR * .3) { sbd += d; sbn += 1.; } }
			if (sbn < .5) shadow = 1.;                                                // 附近都沒東西擋：一定曬得到，不用再細算
			else {
				float pen = clamp((shadowCoord.z - sbd / sbn) * shadowRadius, 1.1 * spx.x, .0060); 
				if (sbn > 4.5 && pen < sR * .6) shadow = 0.;                            // 附近全部被擋：一定在影子裡
				else { shadow = 0.; for (int i = 0; i < 9; i++) { float r = sqrt((float(i) + .5) / 9.), t = float(i) * 2.39996 + srn; vec2 o = vec2(cos(t), sin(t)) * r * pen; shadow += texture2DCompare(shadowMap, shadowCoord.xy + o, shadowCoord.z - max(r * pen - spx.x, 0.) * .3); } shadow /= 9.; }
			}
		` + s.slice(b); }
