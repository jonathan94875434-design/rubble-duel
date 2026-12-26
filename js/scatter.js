import * as THREE from 'three';
import { BS } from './config.js';
import { TEX } from './textures.js';
import { BLOCK } from './world.js';
import { skyLit } from './skylit.js';

// 地面上的小東西：短草、碎石、落葉。只是畫面，不影響碰撞；草最高 13 公分，擋不住人。
// 不是一根一根擺的：一塊固定大小的格子一直跟著鏡頭走，位置在顯示卡上算，再查一張「這一格的地面多高、是哪一種」的小貼圖，
// 所以地形被炸掉時只要重畫那張貼圖，草和石頭就會跟著消失。
const KIND = { [TEX.GRASS]: 1, [TEX.SAND]: 2, [TEX.ROCK]: 3, [TEX.ASPHALT]: 4, [TEX.DIRT]: 5 };
const KIND_OF = BLOCK.map((b) => (b ? KIND[b.tex[b.tex.length - 1]] || 0 : 0));

function tuftGeo() {                                             // 一小叢：7 根草，每根兩節
  const pos = [], bl = [], ix = []; let n = 0;
  for (let i = 0; i < 7; i++) { for (const [x, y] of [[-1, 0], [1, 0], [-0.75, 0.55], [0.75, 0.55], [0, 1]]) { pos.push(x, y, 0); bl.push(i); } ix.push(n, n + 1, n + 2, n + 2, n + 1, n + 3, n + 2, n + 3, n + 4); n += 5; }
  return [pos, bl, ix];
}
function stoneGeo() {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, pos = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.22 * Math.sin(x * 5.1 + z * 3.3) + 0.16 * Math.sin(y * 6.3 + x * 2.7); pos.push(x * k, y * k * 0.62, z * k * 0.8); }
  return [pos, pos.map(() => 0).slice(0, p.count), Array.from({ length: p.count }, (_, i) => i)];
}
function leafGeo() {                                             // 一片葉子：中線折一下
  const P = [[-1, 0, 0], [-0.45, 0.10, 0.42], [0.25, 0.12, 0.40], [1, 0.18, 0], [0.25, 0.12, -0.40], [-0.45, 0.10, -0.42], [-0.2, 0, 0], [0.4, 0.02, 0]];
  return [P.flat(), P.map(() => 0), [0, 1, 6, 1, 2, 6, 6, 2, 7, 2, 3, 7, 7, 3, 4, 7, 4, 6, 6, 4, 5, 6, 5, 0]];
}

const HEAD = /* glsl */`
attribute float aB; uniform highp sampler2D tH, tC; uniform float uSnow; uniform vec2 uGrid; uniform vec3 uCam; uniform float uTime, uSide, uLeafy; uniform mediump sampler2DArray tAlb; uniform vec4 uTexP[${TEX.COUNT}]; varying vec3 vTint; varying float vTr;
float sh1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hAt(vec2 w) { vec2 q = w / ${BS.toFixed(2)}; ivec2 c = ivec2(floor(q)); vec2 f = q - vec2(c); vec4 h = texelFetch(tC, c, 0); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }   // 斜坡上真正畫出來的高度
float sn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(sh1(i), sh1(i + vec2(1., 0.)), f.x), mix(sh1(i + vec2(0., 1.)), sh1(i + vec2(1., 1.)), f.x), f.y); }
`;
// 共同的開頭：算出這一個在世界的哪裡（ctr）、哪一格（id）、地面高度與種類（hk）、離鏡頭多遠
const PLACE = /* glsl */`
float gi = float(gl_InstanceID); vec2 b0 = vec2(mod(gi, uSide), floor(gi / uSide)) * uGrid.x; b0 += uGrid.y * 2. * floor((uCam.xz - b0) / (uGrid.y * 2.) + .5); vec2 id = floor(b0 / uGrid.x + .5);
float r1 = sh1(id + .5), r2 = sh1(id * 1.7 + 11.3), r3 = sh1(id * 2.3 + 5.1), r4 = sh1(id * 3.1 + 71.7); vec2 ctr = (id + vec2(r1, r2) * 1.1 - .05) * uGrid.x; ivec2 tc = ivec2(floor(ctr / ${BS.toFixed(2)})), ts = textureSize(tH, 0);
vec2 hk = tc.x < 0 || tc.y < 0 || tc.x >= ts.x || tc.y >= ts.y ? vec2(0.) : texelFetch(tH, tc, 0).rg; float cd = length(ctr - uCam.xz), fade = smoothstep(uGrid.y, uGrid.y * .68, cd); vec3 sp = vec3(0., -99., 0.), sN = vec3(0., 1., 0.); vTint = vec3(1.); vTr = 0.;
float a0 = r3 * 6.2832; mat2 R0 = mat2(cos(a0), sin(a0), -sin(a0), cos(a0));
`;
const BODY = {
  grass: `if (hk.y == 1. && fade > 0.) {
    float lush = smoothstep(.22, .7, sn(ctr * .55)) * .75 + .25, bA = aB * 2.4 + r3 * 6.28, bR = sqrt(fract(aB * .618 + r1)) * uGrid.x * .85, h = (.045 + .085 * fract(aB * .37 + r2)) * lush * fade, t = position.y; vec2 o = vec2(cos(bA), sin(bA)), face = vec2(-o.y, o.x), at = ctr + o * bR;
    ivec2 c2 = ivec2(floor(at / ${BS.toFixed(2)})); if (texelFetch(tH, clamp(c2, ivec2(0), ts - 1), 0).r != hk.x) h = 0.;
    float bend = .35 + .8 * fract(aB * .73 + r4), w = sin(uTime * 1.7 + at.x * .9 + at.y * .6) * .5 + sin(uTime * 3.9 + at.x * 2.3 + aB) * .22; vec2 lean = o * bend * h + vec2(.8, .5) * w * h * .35; vec2 away = at - uCam.xz; float ad = length(away); lean += away / max(ad, .05) * smoothstep(.45, .1, ad) * h;
    sp = vec3(at.x, h > 0. ? hAt(at) : -99., at.y) + vec3(face.x, 0., face.y) * position.x * (.0034 + .0022 * r4) * (1. + cd * .10) + vec3(lean.x, 0., lean.y) * t * t + vec3(0., h * t, 0.); sN = normalize(vec3(o.x * .35, 1., o.y * .35));
    vec3 g = textureLod(tAlb, vec3(at * uTexP[${TEX.GRASS}].x, ${TEX.GRASS}.), 4.).rgb; vTint = g * mix(vec3(.62, .66, .55), vec3(1.55, 1.62, 1.15), t) * (.8 + .45 * r4) * mix(vec3(1.), vec3(1.35, 1.12, .6), step(.86, fract(aB * .29 + r1))); vTint = mix(vTint, vec3(.74, .78, .84), uSnow * (.45 + .5 * t)); vTr = t * (1. - uSnow);
  }`,
  stone: `if (hk.y > 1.5 && fade > 0. && r4 < (hk.y == 4. ? .20 : hk.y == 3. ? .42 : .30) * smoothstep(.30, .75, sn(ctr * .8) * .8 + r3 * .3)) {
    float s = (.006 + .034 * r2 * r2 * r2) * fade * (hk.y == 4. ? .7 : 1.); vec3 q = position * s * vec3(1., .75 + .5 * r1, 1.); q.xz = R0 * q.xz; sp = vec3(ctr.x, hAt(ctr) + s * .18, ctr.y) + q; sN = normalize(vec3(R0 * normal.xz, normal.y).xzy);
    float L = hk.y == 4. ? ${TEX.ASPHALT}. : hk.y == 3. ? ${TEX.ROCK}. : hk.y == 2. ? ${TEX.SAND}. : ${TEX.DIRT}.; vTint = mix(textureLod(tAlb, vec3(ctr * uTexP[int(L)].x, L), 3.).rgb * (.75 + .7 * r3), vec3(.74, .78, .84), uSnow * smoothstep(-.1, .6, normal.y));
  }`,
  leaf: `if (uLeafy > .5 && hk.y > .5 && fade > 0. && r4 < .55 * smoothstep(.35, .7, sn(ctr * .45 + 9.))) {
    float s = (.028 + .026 * r2) * fade; vec3 q = position * s; q.y += (r1 - .5) * position.x * s * .7; q.xz = R0 * q.xz; sp = vec3(ctr.x, hAt(ctr) + .012 + (hk.y == 1. ? .035 * r3 : 0.), ctr.y) + q; sN = normalize(vec3((r1 - .5) * .7, 1., (r2 - .5) * .7));
    vTint = mix(mix(vec3(.36, .13, .03), vec3(.42, .26, .05), step(.4, r3)), vec3(.20, .09, .04), step(.75, r3)) * (.65 + .6 * r1); vTr = .5;
  }`,
};

export class Scatter {
  constructor(scene, world, env) {
    this.world = world; this.rev = -1; this.t = 0; this.group = new THREE.Group(); scene.add(this.group); this.U = { tH: { value: null }, tC: { value: null }, uSnow: world.U.uSnow, uCam: { value: new THREE.Vector3() }, uLeafy: { value: 0 }, uSunW: world.U.uSunW };
    this.env = env; this.m = {}; this.q = -1;
  }
  _mk(kind, geo, step, R) {
    const side = Math.floor((R * 2) / step), g = new THREE.InstancedBufferGeometry(), [pos, b, ix] = geo; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(b, 1)); g.setIndex(ix); if (kind === 'stone') g.computeVertexNormals(); else g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.instanceCount = side * side; const U = this.U, W = this.world.U, grid = { value: new THREE.Vector2(step, (side * step) / 2) }, sd = { value: side }, mat = new THREE.MeshLambertMaterial({ side: kind === 'stone' ? THREE.FrontSide : THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { tH: U.tH, tC: U.tC, uSnow: U.uSnow, uCam: U.uCam, uLeafy: U.uLeafy, uSunW: U.uSunW, uGrid: grid, uSide: sd, uTime: W.uTime, tAlb: W.tAlb, uTexP: W.uTexP });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <beginnormal_vertex>', PLACE + BODY[kind] + '\nvec3 objectNormal = sN;').replace('#include <begin_vertex>', 'vec3 transformed = sp;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying float vTr; uniform vec3 uSunW;').replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;')
        // 逆光時陽光從草、葉子後面透過來（有吃到陰影，所以陰影裡不會發亮）
        .replace('#include <lights_lambert_pars_fragment>', THREE.ShaderChunk.lights_lambert_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'float tr = pow(max(dot(-geometryViewDir, directLight.direction), 0.), 3.); vec3 irradiance = (dotNL + vec3(1.2, 1.1, .4) * tr * vTr * .9) * directLight.color;'))
        // 草是立著的薄片，正反面都當成朝上打光，跟地面的亮度才接得起來
        .replace('#include <normal_fragment_begin>', kind === 'stone' ? '#include <normal_fragment_begin>' : 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    skyLit(mat, this.world); mat.customProgramCacheKey = () => 'scatter|' + kind;
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; this.group.add(m); return m;
  }
  // q：0 = 沒有、1 = 中、2 = 高；leafy = 會落葉的天氣
  apply(q, leafy) {
    this.U.uLeafy.value = leafy ? 1 : 0; this.group.visible = q > 0; if (q === this.q) return; this.q = q;
    for (const m of [...this.group.children]) { this.group.remove(m); m.geometry.dispose(); m.material.dispose(); } this.m = {}; if (!q) return;
    this.m.grass = this._mk('grass', tuftGeo(), q > 1 ? 0.15 : 0.19, q > 1 ? 13 : 9); this.m.stone = this._mk('stone', stoneGeo(), q > 1 ? 0.24 : 0.30, q > 1 ? 11 : 8); this.m.leaf = this._mk('leaf', leafGeo(), 0.26, q > 1 ? 14 : 10); this.rev = -1;
  }
  _map() {                                                       // 每一根柱子最低的那個露天地面
    const w = this.world, n = w.X * w.Z; let t = this.U.tH.value;
    if (!t || t.image.width !== w.X || t.image.height !== w.Z) { if (t) t.dispose(); t = this.U.tH.value = new THREE.DataTexture(new Float32Array(n * 2), w.X, w.Z, THREE.RGFormat, THREE.FloatType); }
    let tc = this.U.tC.value; if (!tc || tc.image.width !== w.X || tc.image.height !== w.Z) { if (tc) tc.dispose(); tc = this.U.tC.value = new THREE.DataTexture(new Float32Array(n * 4), w.X, w.Z, THREE.RGBAFormat, THREE.FloatType); this.top = new Int16Array(n).fill(-1); this.dty = new Uint8Array(n); }
    const d = t.image.data, C = tc.image.data, T = this.top, Q = this.dty, cnt = [0, 0, 0, 0, 0, 0], full = this.rst !== w.revReset; this.rst = w.revReset; Q.fill(full ? 1 : 0); let any = full;
    for (let z = 0; z < w.Z; z++) for (let x = 0; x < w.X; x++) {
      let y = 0; while (y < w.Y - 1 && w.types[w.idx(x, y + 1, z)]) y++; const q = z * w.X + x, o = q * 2; let k = KIND_OF[w.types[w.idx(x, y, z)]]; if (k && w.wl[q] > (y + 1) * BS + 0.02) k = k === 1 ? 0 : k; d[o] = (y + 1) * BS; d[o + 1] = k; cnt[k]++;   // 泡在水裡的地方不長草
      if (T[q] !== y) { T[q] = y; if (!full) { any = true; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const X = x + a, Z = z + b; if (X >= 0 && Z >= 0 && X < w.X && Z < w.Z) Q[X + Z * w.X] = 1; } } }
    }
    if (any) { const c = [0, 0, 0, 0]; for (let q = 0; q < n; q++) if (Q[q]) { const x = q % w.X, z = (q / w.X) | 0, y = T[q]; if (d[q * 2 + 1] && BLOCK[w.types[w.idx(x, y, z)]].nat) w.topCorners(x, y + 1, z, c); else c.fill((y + 1) * BS); C.set(c, q * 4); } tc.needsUpdate = true; }   // 只重算附近有變的那幾格
    t.needsUpdate = true; if (this.m.grass) this.m.grass.visible = cnt[1] > 0; if (this.m.stone) this.m.stone.visible = cnt[2] + cnt[3] + cnt[4] + cnt[5] > 0; if (this.m.leaf) this.m.leaf.visible = this.U.uLeafy.value > 0;
  }
  update(dt, cam) { if (!this.q) return; this.t += dt; if (this.rev !== this.world.rev && (this.rev < 0 || this.t > 0.12)) { this.rev = this.world.rev; this.t = 0; this._map(); } this.U.uCam.value.copy(cam.position); }
}
