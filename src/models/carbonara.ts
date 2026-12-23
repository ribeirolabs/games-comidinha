import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T } from '../core/engine';
import { contact, mat } from '../core/materials';
import { ball, lathe, paint, tube } from '../core/shapes';
import { drawTex, memo } from '../core/textures';
import { clamp, fbm, group, mesh, mix, noise3, PI, rng, smooth, smoothstep } from '../core/util';
import { EAT, eatU, FORKS, goTo, pullOf, type EatU } from './comido';
import { makeForkful, type Forkful } from './garfada';
import { cached, tidy, weldNormals } from './leve';
import { EGG_CUES, makeEggBreak } from './prep';
import { makeBowl } from './props';
import { makePotRice } from './water';

/**
 * Macarrão à carbonara. O mesmo punhado de fios aparece em todas as peças: maço, panela, monte, frigideira e prato.
 * As poses (caminho de cada fio, em coordenadas de volta, raio e altura) ficam numa textura, e o shader passa de uma para a outra.
 * Cada fio é uma fita virada para a câmera, com sombreado de fio redondo: dois triângulos por trecho.
 */
type Geo = THREE.BufferGeometry;
type U<V> = { value: V };
export type Vec = [number, number, number];
const TAU = PI * 2;
export const share = (key: string, make: () => Geo) => memo('carb:g:' + key, () => { const g = make(); g.userData.shared = true; return g; });
export const quiet = <M extends THREE.Mesh>(o: M, order = 0): M => { o.castShadow = false; o.receiveShadow = false; o.userData.noShadow = true; o.renderOrder = order; o.frustumCulled = false; return o; };
export const lin = (c: string, k = 1) => new THREE.Color(c).multiplyScalar(k);

// ---- medidas que o jogo pode usar ----
/** De onde sai o fio de creme de makePanMix: ponha aqui a borda da tigela (relativo à origem do makePanMix). */
export const CREAM_FROM: Vec = [-.25, 1.35, 0];
/** Maço em pé na panela: com esta posição (relativa à origem da panela) e rotation.z = PI/2, makeRawPasta coincide com makePotPasta no começo. */
export const RAW_IN_POT: Vec = [.18, .77, 0];
/** makePasta(1) com esta escala e altura coincide com makePotPasta em 1. */
export const PASTA_IN_POT = { scale: [.7 / .54, 1, .7 / .54] as Vec, y: .03 };
/** makeCarbonara com esta escala coincide com makePanMix em setMix(1). */
export const NEST_IN_PAN: Vec = [.77, .72, .77];

// ---- caminhos dos fios ----
const N = 132, S = 30, NEST_R = 1.15, RAW_L = 1.5;
export const POSE = { raw: 0, fan: 1, half: 2, loose: 3, nest: 4, hard: 5 } as const, POSES = 6;
/** superfície do ninho: monte baixo com um redemoinho alto no meio */
export const domeY = (r: number) => .56 * (1 - Math.min(1, r / NEST_R) ** 2.5) + .46 * Math.exp(-((r / .44) ** 2));
interface Paths { tex: THREE.DataTexture; top(x: number, z: number): number }
export const paths = (): Paths => memo('carb:caminhos', () => {
  const W = S + 1, d = new Float32Array(W * N * POSES * 4), r = rng(12), put = (p: number, s: number, i: number, a: number, R: number, y: number) => { const o = ((p * N + s) * W + i) * 4; d[o] = a; d[o + 1] = R; d[o + 2] = y; d[o + 3] = 1; };
  // --- ninho: feixes de fios paralelos, todos girando para o mesmo lado, uns por cima dos outros
  const strands: { c: number; az: number; rho: number; a0: number; sw: number; lift: number; b: number; e: number }[] = [];
  const bundle = (n: number, rho: number, off: number, az: number, a0: number, sw: number, lift: number) => { const b = strands.length; for (let j = 0; j < n; j++) { const q = j - (n - 1) / 2; strands.push({ c: off, az, rho: rho + q * .047 + (r() - .5) * .012, a0: a0 + (r() - .5) * .5, sw: sw * (1 + (r() - .5) * .16), lift: lift + (r() - .5) * .02, b, e: r() }); } };
  for (let i = 0; i < 3; i++) bundle(8, .95, .06, i * 2.1, i * 2.1 + 1, 3.3, 0);
  for (let i = 0; i < 4; i++) bundle(9, .74, .2, i * PI / 2 + .4, i * PI / 2 + 2, 3.7, .03);
  for (let i = 0; i < 4; i++) bundle(8, .5, .2, i * PI / 2 + 1.1, i * PI / 2, 4.6, .05);
  for (let i = 0; i < 3; i++) bundle(7, .25, .07, i * 2.1 + .5, i * 2.1, 7.4, .04);
  for (let i = 0; strands.length < N; i++) bundle(1, .62 + (i % 4) * .05, .42 + (i % 3) * .05, i * 2.4, i * 1.7, 4.4, .05); // laçadas soltas na beirada
  const mid: number[] = [];
  strands.forEach((q, s) => {
    let last = 0; const cx = Math.cos(q.az) * q.c, cz = Math.sin(q.az) * q.c;
    for (let i = 0; i <= S; i++) {
      const t = i / S, a = q.a0 + (t - .5) * q.sw, rho = q.rho * (1 + (noise3(Math.cos(a) * 1.3 + 5, Math.sin(a) * 1.3 + 5, q.b * 3.1) - .5) * .13) + (noise3(a * .9 + 20, s * 2.7, 3) - .5) * .03, x = cx + rho * Math.cos(a), z = cz + rho * Math.sin(a), R = Math.min(1.17 - .03 * q.e, Math.hypot(x, z));
      let f = Math.atan2(z, x); if (i) f += Math.round((last - f) / TAU) * TAU; else f += Math.round((a - f) / TAU) * TAU; last = f;
      let y = domeY(R) + q.lift + .045 * Math.sin(a * 2 + q.b * 1.7) + (q.e - .5) * .02; y -= .16 * (1 - smoothstep(0, .13, Math.min(t, 1 - t))); // pontas escondidas dentro do ninho
      put(POSE.nest, s, i, f, R, Math.max(.022 + q.e * .02, y)); if (i === S / 2) mid.push(f);
    }
  });
  // --- poses da panela: cada fio fica perto do lugar que terá no ninho
  const rank = mid.map((m, s) => [((m % TAU) + TAU) % TAU, s]).sort((a, b) => a[0] - b[0]);
  rank.forEach(([m, s], k) => {
    const f0 = k / N * TAU + mid[s] - m, e = strands[s].e, g = (k * .618034) % 1, R0 = Math.sqrt((k * .7548) % 1) * .158, off = (g - .5) * .05;
    // dois pontos da reta do leque: embaixo de um lado, em cima do outro
    const lo = .3 + g * .3, hi = .9 + e * .1, q = 1.75 + (e - .5) * .3, ax = Math.cos(f0 - q) * lo, az = Math.sin(f0 - q) * lo, bx = Math.cos(f0) * hi, bz = Math.sin(f0) * hi, top = 1.12 + g * .14;
    for (let i = 0; i <= S; i++) {
      const t = i / S, x = mix(ax, bx, t), z = mix(az, bz, t); let f = Math.atan2(z, x); f += Math.round((f0 - q * .5 - f) / TAU) * TAU;
      put(POSE.raw, s, i, f0 - .9, R0, .02 + off * .5 + .025 + t * (RAW_L - .05)); put(POSE.fan, s, i, f, Math.hypot(x, z), .03 + t * top);
      // metade amolecida: o fundo se deita na parede, a ponta ainda escora na borda
      const u = smoothstep(.3, 1, t); put(POSE.half, s, i, f0 - 2.5 * (1 - t), mix(.5 + g * .28, .84 + e * .08, u) - .1 * Math.sin(t * PI), mix(.05 + e * .12, .74 + g * .16, u * u));
      put(POSE.loose, s, i, f0 + (t - .62) * (3.6 + e), .17 + g * .57 + .08 * Math.sin(t * 5 + f0 * 2), .03 + (.05 + e * .32 + .05 * Math.sin(t * 4 + f0)) * mix(.25, 1, smoothstep(0, .2, Math.min(t, 1 - t))));
    }
    // --- duro: varetas retas cruzadas
    const L = 1.0 + e * .3, h = r(), rr = .06 + g * .74, sl = (e - .5) * .3, tw = f0 + PI / 2 + (h - .5) * 2.3, dx = Math.cos(tw), dz = Math.sin(tw), y0 = domeY(rr) * mix(.12, .8, (k * .7548 + .3) % 1) + .04; let last = 0;
    for (let i = 0; i <= S; i++) { const t = i / S - .5, x = Math.cos(f0) * rr + dx * t * L * 1.5, z = Math.sin(f0) * rr + dz * t * L * 1.5; let f = Math.atan2(z, x); f += Math.round(((i ? last : f0 - 1) - f) / TAU) * TAU; last = f; put(POSE.hard, s, i, f, Math.hypot(x, z), Math.max(.03, y0 + t * sl)); }
  });
  // --- luz: quanto mais fundo no meio dos fios, mais escuro
  const G = 56, L = 1.35, top = new Float32Array(G * G), cell = (v: number) => clamp(Math.floor((v + L) / (2 * L) * G), 0, G - 1); let nest = top;
  for (let p = 0; p < POSES; p++) {
    top.fill(0); const c0 = p * N * W, n = N * W; for (let k = c0; k < c0 + n; k++) { const o = k * 4, x = Math.cos(d[o]) * d[o + 1], z = Math.sin(d[o]) * d[o + 1], j = cell(z) * G + cell(x); top[j] = Math.max(top[j], d[o + 2]); }
    if (p === POSE.nest) nest = top.slice();
    for (let k = c0; k < c0 + n; k++) {
      const o = k * 4; if (p === POSE.raw) { d[o + 3] = .45 + .55 * smoothstep(.06, .155, d[o + 1]); continue; } if (p === POSE.fan || p === POSE.half) { d[o + 3] = .85; continue; }
      const i = cell(Math.cos(d[o]) * d[o + 1]), j = cell(Math.sin(d[o]) * d[o + 1]); let m = 0, w = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { m += top[clamp(j + v, 0, G - 1) * G + clamp(i + u, 0, G - 1)]; w++; } d[o + 3] = Math.exp(-Math.max(0, m / w - d[o + 2] - .012) * 13);
    }
  }
  const tex = new THREE.DataTexture(d, W, N * POSES, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  return { tex, top(x, z) { let m = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) m = Math.max(m, nest[clamp(cell(z) + v, 0, G - 1) * G + clamp(cell(x) + u, 0, G - 1)]); return Math.max(m, domeY(Math.hypot(x, z)) * .8); } };
});

export const NOISE = `float th(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float tn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(th(i), th(i + vec3(1,0,0)), f.x), mix(th(i + vec3(0,1,0)), th(i + vec3(1,1,0)), f.x), f.y), mix(mix(th(i + vec3(0,0,1)), th(i + vec3(1,0,1)), f.x), mix(th(i + vec3(0,1,1)), th(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

// ---- material dos fios ----
const CREAM = '#ffd97c';
/** Molho posto por cima, num pedaço de cada vez: onde o dedo passou (uMa, máscara de 2.4 de lado) e o que o jogo completa (uFi). 0..1. */
export const SAUCE = `uniform sampler2D uMa; uniform float uFi;
  float sauce(vec2 p) { float a = atan(p.y, p.x), g = 1.02 + .03 * sin(a * 3. + 1.) + .05 * sin(a * 7. + 2.2) + .03 * sin(a * 12. + .5); return max(texture2D(uMa, p / 2.4 + .5).r, uFi * smoothstep(g, g - .16, length(p))); }`;
const none = () => memo('carb:semMolho', () => { const t = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat); t.needsUpdate = true; return t; });
function uniforms() {
  return {
    /** pose e escala (raio, altura, subida) de onde sai e para onde vai */
    uA: { value: new THREE.Vector4(4, 1, 1, 0) }, uB: { value: new THREE.Vector4(4, 1, 1, 0) }, uK: { value: 1 }, uH: { value: 0 },
    uFk: { value: 1 }, uSway: { value: 0 }, uPh: { value: 0 }, uWid: { value: .024 }, uTurn: { value: new THREE.Vector3() },
    uD: { value: 1 }, uCr: { value: 0 }, uPo: { value: new THREE.Vector2(0, 0) }, uWy: { value: -9 },
    /** molho: máscara e quanto completar; cor, sombra entre os fios e na beirada deles */
    uMa: { value: none() as THREE.Texture }, uFi: { value: 0 }, uCream: { value: lin(CREAM) }, uDp: { value: new THREE.Vector3(.74, .5, .22) }, uDe: { value: new THREE.Vector3(.72, .52, .26) },
    /** o que já foi comido (comido.ts) */
    ...eatU(),
  };
}
type PU = ReturnType<typeof uniforms>;
function pastaMat(u: PU, base: boolean) {
  const m = new THREE.MeshStandardMaterial({ roughness: .5, side: base ? THREE.FrontSide : THREE.DoubleSide }); m.forceSinglePass = true; m.customProgramCacheKey = () => 'carb:massa' + base;
  const c = [lin('#e2ac45'), lin('#efbd55'), lin('#7a3c14'), lin('#24160f')], blue = lin('#4fa8cf');
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { tP: { value: paths().tex }, uC: { value: c }, uBlue: { value: blue } });
    const vary = 'varying vec4 vQ; varying vec4 vR; varying float vX; varying vec2 vG;'; // vQ: ponto, luz; vR: ruído largo, ruído fino, tom do fio, já comido; vG: quanto correu para o garfo, fio esticado
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        ${vary} varying vec3 vSd, vNz; uniform highp sampler2D tP; uniform vec4 uA, uB; uniform float uK, uH, uFk, uSway, uPh, uWid; uniform vec3 uTurn; float gN, gP; ${EAT} ${NOISE}
        vec4 pose(vec4 q, int i, int s) { vec4 a = texelFetch(tP, ivec2(i, int(q.x) * ${N} + s), 0); if (q.x > 3.5 && uH > 0.) a = mix(a, texelFetch(tP, ivec2(i, ${POSE.hard * N} + s), 0), uH); return vec4(a.x, a.y * q.y, a.z * q.z + q.w, a.w); }
        // ponto do fio s no trecho i, já com queda, giro da colher, balanço e garfada
        vec4 way(int i, int s, float e) {
          i = clamp(i, 0, ${S}); float k = clamp(uK * 1.3 - e * .3, 0., 1.); vec4 q = mix(pose(uA, i, s), pose(uB, i, s), k);
          q.x += uTurn.x + uTurn.y * (1. - q.y); q.z += uTurn.z * (.5 + .5 * sin(q.x * 3. + q.y * 5.)) * smoothstep(0., .3, q.y);
          q.x += uSway * .035 * sin(uPh * .9 + q.x * 2. + q.y * 3.); q.z += uSway * .014 * sin(uPh * 1.4 + q.x * 3.);
          float f = clamp(uFk * 1.2 - e * .2, 0., 1.); q.z += 1.55 * (1. - f * f);
          vec3 p = vec3(cos(q.x) * q.y, q.z, sin(q.x) * q.y); gN = gP = 0.; if (uEa.x + uEa.y > 0.) { if (eGone(p.xz)) gN = 1.; else { gP = ePull(p.xz); if (gP > 0.) p = eGo(p, gP); } }
          return vec4(p, q.w); }`)
      .replace('#include <beginnormal_vertex>', base ? '#include <beginnormal_vertex>' : 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <project_vertex>', (base ? `vec4 wP = vec4(position, 1.); vQ = vec4(position, .42); vX = 0.; float e = .5; vR.w = 0.; vG = vec2(0.); wP.y = mix(wP.y, -.03, eHole(position.xz)); vQ.y = wP.y; vSd = vNz = vec3(0.); vec4 mvPosition = modelViewMatrix * wP;`
        : `int si = int(position.z + .5), i = int(position.x + .5); float e = fract(position.z * .618034); vec4 c1 = way(i, si, e), wP = vec4(c1.xyz, 1.); vR.w = gN; vG.x = gP;
          vec4 mvPosition = modelViewMatrix * wP; vec3 tg = mat3(modelViewMatrix) * (way(i + 1, si, e) - way(i - 1, si, e)).xyz; vG.y = uEa.y > 0. ? smoothstep(.75, .9, length(way(i + 1, si, e).xyz - way(i - 1, si, e).xyz)) * step(.17, e) : 0.; vec3 V = normalize(-mvPosition.xyz), sd = cross(tg, V); float L = length(sd); sd = L > 1e-5 ? sd / L : vec3(1., 0., 0.);
          vSd = sd; vNz = normalize(cross(sd, tg)); if (dot(vNz, V) < 0.) vNz = -vNz; vX = position.y; mvPosition.xyz += sd * position.y * uWid * length(modelViewMatrix[1].xyz);
          vQ = c1;`) + `
        vR.x = tn(vQ.xyz * vec3(3.1, 2., 3.1) + 7.); vR.y = tn(vQ.xyz * 9. + 3.); vR.z = fract(e * 7.31); gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * wP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        ${vary} varying vec3 vSd, vNz; uniform float uD, uCr, uWy; uniform vec4 uEa; uniform vec2 uPo; uniform vec3 uC[4], uCream, uBlue, uDp, uDe; uniform mat3 normalMatrix; float cv, tk, bn; ${SAUCE}`)
      .replace('#include <color_fragment>', `if (vR.w > .5 || vG.x > .985 || vG.y > .5 || (uEa.w > 0. && vG.x > .02 && vG.x < uEa.w * 1.02)) discard; // comido, já no novelo, esticado demais, ou solto do prato
        float n = vR.x * .7 + vR.y * .3; bn = smoothstep(1., 1.12, uD) * clamp((uD - 1.) * 2.1 - n * .95 + .22 * smoothstep(.4, .9, length(vQ.xz)), 0., 1.);
        vec3 c = mix(uC[0], uC[1], smoothstep(.15, .9, uD)) * (.93 + .14 * vR.z);
        // creme: poça derramada por cima e, depois de misturar, um banho em todos os fios
        float po = uPo.y * smoothstep(.09, -.09, length(vQ.xz) + (vR.x - .5) * .5 - uPo.x), th = uCr * smoothstep(.5, .8, vR.x * .6 + vR.y * .4 + .1 * vQ.w); po = max(po, smoothstep(.2, .6, sauce(vQ.xz))); cv = max(po, uCr * (.55 + .3 * vR.y)); tk = max(po, th * .8);
        cv *= 1. - .3 * vG.x; tk *= 1. - .75 * vG.x; c = mix(c, uCream, max(cv * .72, tk * .95));${base ? ' if (uEa.x + uEa.y > 0.) c = mix(c, mix(uC[1], uCream, .55), .55) * (1.2 + .22 * sin(vQ.y * 110. + vR.x * 14. + vR.y * 5.)); // parede do buraco: fios cortados' : ''} c = mix(c, uC[2], smoothstep(0., .5, bn)); c = mix(c, uC[3], smoothstep(.35, .9, bn));
        // entre os fios: sombra quente; com creme, mais clara e amarela
        vec3 deep = mix(vec3(.5, .29, .12), uDp, cv); c *= mix(deep, vec3(1.), vQ.w); float x2 = vX * vX; c *= mix(vec3(1.), mix(vec3(.62, .42, .22), uDe, cv), x2 * x2 * (1. - tk * .8));
        float wet = smoothstep(0., .5, uWy - vQ.y); c = mix(c, uBlue * (.35 + .65 * c.g), wet * .03) * mix(vec3(1.), vec3(1.02, 1., .5), wet); diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(mix(.6, .4, smoothstep(.2, .8, uD)), .27, cv), .85, bn);')
      .replace('#include <normal_fragment_maps>', base ? '' : `normal = normalize(vSd * vX + vNz * sqrt(max(0., 1. - vX * vX))); normal = normalize(mix(normal, normalize(normalMatrix * vec3(vQ.x * .5, 1., vQ.z * .5)), tk * .6));`)
      // a massa deixa passar luz: sombra clara e macia
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * mix(.12, .24, cv) * (1. - bn);');
  };
  return m;
}
const strandGeo = () => share('fios', () => {
  const p = new Float32Array(N * (S + 1) * 6), ix = new Uint16Array(N * S * 6); let a = 0, b = 0;
  for (let s = 0; s < N; s++) for (let i = 0; i <= S; i++) { const k = a / 3; p.set([i, -1, s, i, 1, s], a); a += 6; if (i < S) { ix.set([k, k + 1, k + 2, k + 1, k + 3, k + 2], b); b += 6; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .5, 0), 2.2); return g;
});
/** disco em anéis de raio R */
export const round = (rings: number, seg: number, R: number, y: (x: number, z: number, k: number) => number, edge: (a: number) => number = () => 1) => {
  const p: number[] = [], ix: number[] = [], uv: number[] = []; for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, k = i / rings, q = k * R * mix(1, edge(a), k), x = Math.cos(a) * q, z = -Math.sin(a) * q; p.push(x, y(x, z, k), z); uv.push(x, z); }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; if (i) ix.push(a, b, a + 1); ix.push(b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); weldNormals(g); return g;
};
/** recheio escuro por baixo dos fios: fecha as frestas e faz a sombra */
const coreGeo = () => share('miolo', () => round(8, 32, 1.05, (x, z, k) => mix(domeY(Math.hypot(x, z)) - .15, -.02, smoothstep(.85, 1, k))));
type Pose3 = [number, number, number];
export const SC: Record<'mound' | 'pot' | 'pan0' | 'pan1' | 'nest', Pose3> = { mound: [.54, .6, 0], pot: [.7, .6, .03], pan0: [.77, .34, 0], pan1: [NEST_IN_PAN[0], NEST_IN_PAN[1], 0], nest: [1, 1, 0] };
/** O punhado de fios. */
export function pasta() {
  const u = uniforms(), fios = quiet(new THREE.Mesh(strandGeo(), pastaMat(u, false))), core = new THREE.Mesh(coreGeo(), pastaMat(u, true)); fios.receiveShadow = true; core.receiveShadow = true; core.castShadow = true;
  const place = (q: Pose3) => { const h = u.uH.value, a = q[0] * (1 - .4 * h); core.scale.set(a, q[1] * (1 - .55 * h), a); core.position.y = q[2]; if (h > .6) core.visible = false; };
  return {
    obj: group(core, fios), u, core, fios, place,
    from(p: number, q: Pose3 = SC.nest) { u.uA.value.set(p, q[0], q[1], q[2]); }, to(p: number, q: Pose3 = SC.nest) { u.uB.value.set(p, q[0], q[1], q[2]); },
    /** cor, dureza e grossura para o ponto v */
    done(v: number) { u.uD.value = v; u.uH.value = 1 - smoothstep(.2, .85, v); u.uWid.value = mix(.0145, .0265, smoothstep(.1, .8, v)) * (1 - .12 * smoothstep(1.2, 2, v)); },
  };
}

// ---- maço cru ----
/** barbante com laço, em volta do maço em pé (laço para -x) */
const stringGeo = () => share('barbante', () => {
  const R = .172, l: Geo[] = [0, 1].map(i => { const g = new THREE.TorusGeometry(R, .02, 6, 30).rotateX(PI / 2); g.translate(0, .75 + (i - .5) * .034, 0); return g; }), at = (z: number, y: number, x: number) => [-R - x, .75 + y, z];
  for (const s of [-1, 1]) { l.push(tube([at(0, 0, .015), at(s * .09, .06, .05), at(s * .19, .07, .03), at(s * .2, -.01, .02), at(s * .1, -.02, .035), at(0, 0, .02)], .019, 18, 6)); l.push(tube([at(0, 0, .02), at(s * .06, -.07, .035), at(s * .13, -.16, .0), at(s * .15, -.21, -.02)], .018, 8, 6)); }
  l.push(ball(.038, 10, 8).translate(-R - .025, .75, 0)); return mergeGeometries(l.map(g => tidy(g)))!;
});
const twine = () => { const o = mesh(stringGeo(), memo('carb:barbanteM', () => mat.cloth('#b8503c', 6))); o.castShadow = false; return o; };
/** Maço de espaguete cru, deitado ao longo de x. */
export function makeRawPasta(): THREE.Group {
  const p = pasta(); p.done(0); p.from(POSE.raw); p.to(POSE.raw); p.core.visible = false;
  const cast = mesh(share('macoSombra', () => new THREE.CylinderGeometry(.13, .13, 1.42, 10).translate(0, .75, 0)), memo('carb:macoM', () => new THREE.MeshStandardMaterial({ color: '#8a5f22', roughness: .9 })));
  const g = group(p.fios, cast, twine()); g.rotation.z = -PI / 2; g.position.set(-RAW_L / 2, .18, 0); const c = contact(.78, .17, .5); return group(c, g);
}

// ---- panela ----
/** Macarrão na panela: 0 = fios duros em leque, saindo da água; amolecem e afundam; 1 = cozido e úmido; 2 = queimado. */
export function makePotPasta(): { obj: THREE.Group; setDone(v: number): void; update(dt: number, t: number): void } {
  const p = pasta(), rice = makePotRice(), string = twine(), obj = group(p.obj, rice.obj, string); let v = 0, open = 0, boil = 0;
  const water = (rice.obj.children[1] as THREE.Mesh).material as THREE.Material; rice.obj.children[0].visible = false; // só a água, a fervura e as bolhas do arroz
  p.core.castShadow = false;
  const pose = () => {
    string.visible = open < .3 && v < .06; string.scale.setScalar(1 - smoothstep(.1, .3, open) * .9); string.position.y = -.75 * (1 - string.scale.y) * -1;
    if (v < .06 && open < 1) { p.from(POSE.raw); p.to(POSE.fan); p.u.uK.value = 1 - (1 - open) ** 2.2; return; }
    if (v < .34) { p.from(POSE.fan); p.to(POSE.half); p.u.uK.value = clamp((v - .06) / .28, 0, 1); }
    else if (v < .62) { p.from(POSE.half); p.to(POSE.loose); p.u.uK.value = (v - .34) / .28; }
    else { p.from(POSE.loose); const k = 1 - .16 * smoothstep(1.15, 2, v); dry[1] = SC.pot[1] * k; p.to(POSE.nest, dry); p.u.uK.value = clamp((v - .62) / .33, 0, 1); }
  }, dry: Pose3 = [...SC.pot];
  const setDone = (x: number) => {
    v = clamp(x, 0, 2); rice.setDone(v); water.opacity *= mix(1, .36, smoothstep(.06, .35, v)); p.done(v); p.u.uH.value = 0; boil = smoothstep(.03, .32, v) * (1 - smoothstep(.74, .95, v)); p.u.uSway.value = boil;
    p.u.uWy.value = mix(.5, -.6, smoothstep(.64, .86, v)); if (v >= .06) open = 1; pose(); const k = smoothstep(.78, .95, v); p.core.visible = k > 0; p.place(dry); p.core.scale.y *= Math.max(.01, k);
  };
  setDone(0);
  return { obj, setDone, update(dt, t) { rice.update(dt, t); p.u.uPh.value += dt * (1 + 2 * boil); if (open < 1 && obj.visible) { open = Math.min(1, open + dt / .75); pose(); } } };
}
/** Macarrão escorrido, em monte. */
export function makePasta(v: number): THREE.Group { const p = pasta(); p.done(clamp(v, 0, 2)); p.from(POSE.nest, SC.mound); p.to(POSE.nest, SC.mound); p.place(SC.mound); return p.obj; }

// ---- bacon ----
const BN = 30, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), SZ = new THREE.Vector3(), E = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), NV = new THREE.Vector3();
/** R = gordura, G = granulado: as camadas correm ao longo do pedaço */
const baconTex = () => drawTex('carb:bacon', 256, 128, (g, w, h) => {
  const d = g.createImageData(w, h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const u = x / w, v = y / h + (fbm(u * 3 + 2, y / h * 2 + 2, 4, 3) - .5) * .3, f = Math.max(smoothstep(.12, .06, Math.abs(v - .3)), smoothstep(.06, .025, Math.abs(v - .7)) * .9);
    d.data.set([clamp(f, 0, 1) * 255, clamp((fbm(u * 14, y / h * 9, 2, 3) - .2) / .6, 0, 1) * 255, 0, 255], i);
  } g.putImageData(d, 0, 0);
}, false);
const baconGeo = () => share('baconG', () => {
  // tijolinho macio: seção de cantos chanfrados ao longo de x
  const sec = [[-1, -.55], [-.7, -1], [.7, -1], [1, -.55], [1, .55], [.7, 1], [-.7, 1], [-1, .55]], n = 8, segs = 4, p: number[] = [], uv: number[] = [], ix: number[] = [];
  for (let i = 0; i <= segs; i++) for (let j = 0; j <= n; j++) { const [z, y] = sec[j % n], x = i / segs * 2 - 1, k = Math.abs(x) > .99 ? .84 : 1, q = 1 + (noise3(x * 2 + 9, (j % n) * 1.3 + 4, 2) - .5) * .28; p.push(x * .125, y * .07 * k * q, z * .092 * k * q); uv.push(x * .5 + .5, z * .5 + .5); }
  for (let i = 0; i < segs; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  for (const s of [0, segs]) { const c = p.length / 3, o = s * (n + 1); p.push(s ? .133 : -.133, 0, 0); uv.push(s ? 1 : 0, .5); for (let j = 0; j < n; j++) if (s) ix.push(c, o + j + 1, o + j); else ix.push(c, o + j, o + j + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); weldNormals(g);
  const a = new Float32Array(BN), r = rng(3); for (let i = 0; i < BN; i++) a[i] = r(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 1)); return g;
});
function baconMat(uD: U<number>, uCr: U<number>) {
  const m = new THREE.MeshStandardMaterial({ map: baconTex(), roughness: .4 }); m.customProgramCacheKey = () => 'carb:bacon'; const c = [lin('#d0686a'), lin('#f6d8cb'), lin('#8a3318'), lin('#dc9a52'), lin('#1b110d'), lin(CREAM)];
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uD, uCr, uB: { value: c } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; uniform float uD; varying float vS; varying vec3 vL;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvS = aS; vL = position; { float d = min(uD, 1.4), x = position.x / .125; transformed *= 1. - .13 * d; transformed.y += d * (.018 + .03 * aS) * (x * x - .3) * (aS > .5 ? 1. : -.6); transformed.z += d * .012 * sin(x * 2.6 + aS * 6.); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uD, uCr; uniform vec3 uB[6]; varying float vS; varying vec3 vL; float bf, bb;')
      .replace('#include <map_fragment>', `vec3 t = texture2D(map, vMapUv + vec2(0., (vS - .5) * .16)).rgb; bf = t.r; float g = smoothstep(.1, .95, uD * 1.05 - .22 * t.g + .1 * vS * uD); bb = clamp((uD - 1.) * 1.7 - t.g * .5 - .15 * vS, 0., 1.);
        float ed = max(smoothstep(.08, .13, abs(vL.x)), smoothstep(.06, .095, abs(vL.z)) * .6);
        vec3 a = mix(uB[0], uB[1], bf) * (.86 + .28 * t.g), b = mix(uB[2] * (1. + .5 * t.g), uB[3], bf * .92) * (1. - .42 * ed * (1. - bf * .5)); diffuseColor.rgb = mix(a, b, g); diffuseColor.rgb = mix(diffuseColor.rgb, uB[5], uCr * smoothstep(.62, .9, t.g) * .7); diffuseColor.rgb = mix(diffuseColor.rgb, uB[4], smoothstep(0., .75, bb));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.42, .3, min(uD, 1.)), .8, bb);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .12;');
  };
  return m;
}
/** lugares na frigideira: [x, y, z, giro x, giro y, giro z, tamanho] */
const panSpots = () => memo('carb:lugares', () => {
  const r = rng(41), l: number[][] = []; let tries = 0; while (l.length < BN && tries++ < 6000) { const a = r() * TAU, d = Math.sqrt(r()) * .78, x = Math.cos(a) * d, z = Math.sin(a) * d, min = .245 - tries / 6000 * .08; if (l.every(q => Math.hypot(q[0] - x, q[2] - z) > min)) l.push([x, .062, z, (r() - .5) * .3, r() * TAU, (r() - .5) * .2, .84 + r() * .34]); }
  while (l.length < BN) { const a = r() * TAU, d = r() * .5; l.push([Math.cos(a) * d, .16, Math.sin(a) * d, .2, r() * TAU, .15, .95]); } return new Float32Array(l.flat());
});
/** lugares no ninho: espalhados por cima, alguns no pé */
const nestSpots = () => memo('carb:lugaresNinho', () => {
  const r = rng(9), f = paths(), l: number[] = []; for (let i = 0; i < BN; i++) { const k = (i + .6) / BN, d = .12 + .92 * k ** .5 + (r() - .5) * .12, a = i * 2.39996 + (r() - .5) * .7, x = Math.cos(a) * d, z = Math.sin(a) * d, e = .09, sx = (f.top(x + e, z) - f.top(x - e, z)) / e / 2, sz = (f.top(x, z + e) - f.top(x, z - e)) / e / 2; l.push(x, f.top(x, z) + .02, z, clamp(sz, -1, 1) * .8, r() * TAU, -clamp(sx, -1, 1) * .8, .7 + r() * .22); } return new Float32Array(l);
});
function baconSet(v: number) {
  const uD = { value: v }, uCr = { value: 0 }, o = new THREE.InstancedMesh(baconGeo(), baconMat(uD, uCr), BN), A = panSpots(), B = nestSpots(); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = o.receiveShadow = true;
  const rot = (q: THREE.Quaternion, a: Float32Array, i: number) => q.setFromEuler(E.set(a[i + 3], 0, a[i + 5])).multiply(Q2.setFromAxisAngle(UP, a[i + 4]));
  const qa = new THREE.Quaternion();
  /** k = da frigideira para o ninho (escala sx, sy), `turn` = giro da mistura, `eu` = as garfadas */
  const place = (k: number, sx = 1, sy = 1, turn = 0, eu?: EatU) => {
    for (let i = 0; i < BN; i++) {
      const j = i * 7, e = (i * .618034) % 1, q = smooth(clamp(k * 1.7 - e * .7, 0, 1)), x = mix(A[j], B[j] * sx, q), z = mix(A[j + 2], B[j + 2] * sx, q), y = mix(A[j + 1], B[j + 1] * sy, q) + Math.sin(q * PI) * .1, c = Math.cos(turn), s = Math.sin(turn), b = eu ? pullOf(eu, B[j], B[j + 2]) : 0;
      rot(qa, A, j); rot(Q, B, j); qa.slerp(Q, q); if (turn) qa.premultiply(Q2.setFromAxisAngle(UP, -turn)); P.set(x * c - z * s, y, x * s + z * c); if (b > 0) goTo(eu!, P, b); M4.compose(P, qa, SZ.setScalar(b < 0 || b > .97 ? 0 : mix(A[j + 6], B[j + 6], q))); o.setMatrixAt(i, M4);
    }
    o.instanceMatrix.needsUpdate = true;
  };
  return { o, uD, uCr, place };
}
/** gordura derretida brilhando no fundo da frigideira */
export function grease() {
  const a = drawTex('carb:gordura', 256, 256, (g, w) => { const d = g.createImageData(w, w); for (let y = 0, i = 0; y < w; y++) for (let x = 0; x < w; x++, i += 4) { const u = x / w * 2 - 1, v = y / w * 2 - 1, q = Math.hypot(u, v), n = fbm(u * 3.2 + 9, v * 3.2 + 9, 2, 3), k = smoothstep(.44, .5, n + .32 * (1 - q) - .08) * smoothstep(.98, .86, q), e = k * (1 - k) * 4; d.data.set([255, 236 + e * 19, 190 + e * 60, k * 150 + e * 90], i); } g.putImageData(d, 0, 0); });
  const m = new THREE.MeshStandardMaterial({ map: a, color: '#f0c070', transparent: true, opacity: 0, roughness: .08, depthWrite: false, envMapIntensity: 1.6, polygonOffset: true, polygonOffsetFactor: -2 }), o = quiet(new THREE.Mesh(share('gordura', () => new THREE.PlaneGeometry(1.8, 1.8).rotateX(-PI / 2)), m), 1); o.position.y = .012; o.visible = false; o.receiveShadow = true;
  return { o, set(v: number) { const k = smoothstep(.15, .9, v); m.opacity = k * .55; o.visible = k > .01; o.scale.setScalar(mix(.7, 1, k)); m.color.set(v > 1 ? '#a0642c' : '#f0c070'); } };
}
/** Cubinhos de bacon na frigideira: rosados, dourados, queimados. */
export function makeBacon(v: number): { obj: THREE.Group; setDone(v: number): void } {
  const b = baconSet(v), g = grease(); b.place(0); const setDone = (x: number) => { b.uD.value = clamp(x, 0, 2); g.set(b.uD.value); }; setDone(v); return { obj: group(g.o, b.o), setDone };
}

// ---- queijo e pimenta por cima ----
/** lasca fina e curva de queijo ralado: chata, para não parecer bichinho */
export const flake = (l: number, w: number, c: number) => { const p: number[] = [], ix: number[] = []; for (let i = 0; i <= 3; i++) { const t = i / 3 * 2 - 1, k = w * (1 - .55 * t * t); p.push(t * l, c * t * t, -k, t * l, c * t * t + .006, k); if (i) { const a = i * 2; ix.push(a - 2, a - 1, a, a, a - 1, a + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
const garnishGeo = () => share('tempero', () => {
  const r = rng(27), l: Geo[] = [], f = paths(), c = new THREE.Color(), add = (g: Geo, x: number, y: number, z: number, k: THREE.Color, rx: number, ry: number, rz: number) => { const q = k.clone(); g.rotateY(ry).rotateX(rx).rotateZ(rz).translate(x, y, z); paint(g, (_x, _y, _z, _n, o) => { o.copy(q); }); const n = g.attributes.position.count, a = new Float32Array(n * 4), e = r(); for (let i = 0; i < n; i++) a.set([x, y, z, e], i * 4); g.setAttribute('aO', new THREE.BufferAttribute(a, 4)); l.push(g); };
  for (let i = 0; i < 84; i++) { const a = i * 2.39996 + r() * .5, d = Math.sqrt((i + .5) / 84) * (i % 7 ? .8 : 1.1), x = Math.cos(a) * d, z = Math.sin(a) * d; c.set('#ffedb8').lerp(new THREE.Color('#ffe39a'), r() * .7); add(flake(.05 + r() * .045, .016 + r() * .012, .02 + r() * .03), x, f.top(x, z) + .032 + r() * .012, z, c, (r() - .5) * .9, r() * TAU, (r() - .5) * .9); }
  for (let i = 0; i < 64; i++) { const a = i * 2.39996 + 1 + r(), d = Math.sqrt((i + .5) / 64) * 1.08, x = Math.cos(a) * d, z = Math.sin(a) * d, s = .011 + r() * .011, g = new THREE.OctahedronGeometry(s); g.deleteAttribute('uv'); c.set(r() > .3 ? '#2a1d17' : '#5a4030'); const n = g.attributes.position.count; g.setIndex(Array.from({ length: n }, (_, k) => k)); add(g, x, f.top(x, z) + .028, z, c, r() * 3, r() * 3, 0); }
  return mergeGeometries(l)!;
});
export function garnish(geo = garnishGeo(), eu = eatU()) {
  const u = { uShow: { value: 1 }, uEa: eu.uEa, uTip: eu.uTip }, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'carb:tempero';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aO; uniform float uShow; ${EAT}`).replace('#include <begin_vertex>', 'float gb = eGone(aO.xz) ? 1. : ePull(aO.xz); vec3 transformed = (gb > 0. ? eGo(aO.xyz, gb) : aO.xyz) + (position - aO.xyz) * smoothstep(0., .25, uShow * 1.25 - aO.w) * step(gb, .97);'); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .16;'); };
  const o = quiet(new THREE.Mesh(geo, m)); o.receiveShadow = true; return { o, u, m };
}

// ---- creme ----
const creamM = () => memo('carb:cremeM', () => new THREE.MeshPhysicalMaterial({ color: CREAM, roughness: .3, clearcoat: .35, clearcoatRoughness: .3, emissive: CREAM, emissiveIntensity: .12 }));
/** poça de creme em volta do ninho, de contorno mole */
const puddleGeo = () => share('poca', () => round(7, 44, 1.14, (x, z, k) => .028 * Math.sqrt(Math.max(0, 1 - k ** 5)) + .006 * noise3(x * 3 + 9, z * 3 + 9, 2) * (1 - k ** 4) + .002, a => 1 + .07 * Math.sin(a * 3 + 1) + .05 * Math.sin(a * 5 + 2.2) + .03 * Math.sin(a * 8)));
const puddle = () => { const o = quiet(new THREE.Mesh(puddleGeo(), creamM())); o.receiveShadow = true; return o; };

/** O preparo na frigideira: bacon, macarrão caindo, creme derramado e tudo misturado. */
export function makePanMix(vPasta: number, vBacon: number): { obj: THREE.Group; setPasta(k: number): void; setCream(k: number): void; setMix(k: number): void } {
  const p = pasta(), b = baconSet(clamp(vBacon, 0, 2)), g = grease(), t = garnish(), w = puddle(), fio = quiet(new THREE.Mesh(share('fioCreme', () => {
    const q = tidy(new THREE.CylinderGeometry(1, 1, 1, 10, 16, true).translate(0, -.5, 0)), a = q.attributes.position; for (let i = 0; i < a.count; i++) { const y = -a.getY(i), r = mix(.085, .042, smoothstep(0, .45, y)) * (1 + .1 * Math.sin(y * 17)) + .05 * smoothstep(.93, 1, y); a.setX(i, a.getX(i) * r * (1 + .5 * (1 - smoothstep(0, .3, y)))); a.setZ(i, a.getZ(i) * r); } weldNormals(q); return q;
  }), creamM()));
  p.done(clamp(vPasta, 0, 2)); g.set(vBacon); b.place(0); t.o.scale.set(...NEST_IN_PAN); w.scale.setScalar(.01); fio.position.set(...CREAM_FROM); p.obj.visible = t.o.visible = w.visible = fio.visible = false; p.core.castShadow = false;
  t.m.color.setScalar(1 - .97 * smoothstep(1, 2, vPasta));
  let mixed = 0, cream = 0; const now: Pose3 = [...SC.pan0];
  const wet = () => { const k = cream * mix(.62, .8, mixed); w.visible = k > .02; w.scale.set(Math.max(.01, k), 1, Math.max(.01, k)); };
  const setPasta = (k: number) => {
    k = clamp(k, 0, 1); p.obj.visible = k > 0; p.u.uFk.value = clamp(k / .72, 0, 1); const q = smoothstep(.55, 1, k); p.from(POSE.nest, SC.mound); p.to(POSE.nest, SC.pan0); p.u.uK.value = q; p.core.visible = k > .7; now[0] = mix(SC.mound[0], SC.pan0[0], q); now[1] = mix(SC.mound[1], SC.pan0[1], q) * smoothstep(.7, .9, k); p.place(now);
  };
  const setCream = (k: number) => {
    k = clamp(k, 0, 1); cream = smoothstep(.12, 1, k); const on = smoothstep(0, .16, k), off = smoothstep(.86, 1, k), H = CREAM_FROM[1] - .32; fio.visible = k > 0 && k < 1; fio.scale.set(1 - off * .75, Math.max(.001, H * (on - off * .98)), 1 - off * .75); fio.position.y = CREAM_FROM[1] - H * off * .98; fio.rotation.y = T * 4;
    p.u.uPo.value.set(mix(-.25, .92, Math.sqrt(cream)), cream > 0 ? 1 - mixed : 0); wet();
  };
  const setMix = (k: number) => {
    k = clamp(k, 0, 1); if (k > 0 && !p.obj.visible) setPasta(1); mixed = k; const q = smooth(k), turn = q * TAU * 2, lift = Math.sin(k * PI); p.from(POSE.nest, SC.pan0); p.to(POSE.nest, SC.pan1); p.u.uK.value = q; p.u.uTurn.value.set(turn, lift * 1.3, lift * .16);
    now[0] = mix(SC.pan0[0], SC.pan1[0], q); now[1] = mix(SC.pan0[1], SC.pan1[1], q); p.place(now); p.core.rotation.y = -turn;
    p.u.uCr.value = smoothstep(.05, .75, k) * (cream || k); p.u.uPo.value.y = (1 - smoothstep(.1, .7, k)) * (cream > 0 ? 1 : 0); b.uCr.value = p.u.uCr.value; b.place(q, NEST_IN_PAN[0], NEST_IN_PAN[1], turn);
    t.u.uShow.value = smoothstep(.55, 1, k); t.o.visible = k > .55; t.o.rotation.y = -turn; wet();
  };
  return { obj: group(g.o, w, p.obj, b.o, t.o, fio), setPasta, setCream, setMix };
}

/** Prato pronto (sem o prato): ninho alto e cremoso com bacon, queijo e pimenta. */
/** `vBacon` = ponto do bacon, que cozinha separado; sem ele, acompanha o macarrão. */
export function makeCarbonara(v: number, vBacon = mix(.75, 1, Math.min(v, 1)) + Math.max(0, v - 1)): { obj: THREE.Group; fork: Forkful } {
  v = clamp(v, 0, 2); const p = pasta(), b = baconSet(clamp(vBacon, 0, 2)), t = garnish(undefined, p.u), w = puddle(); p.done(v); p.from(POSE.nest); p.to(POSE.nest); p.place(SC.nest); p.u.uCr.value = 1; b.uCr.value = 1; b.place(1); if (v > 1) { t.m.color.setScalar(1 - .97 * (v - 1)); w.material = memo('carb:cremeQ', () => { const m = creamM().clone(); m.color.set('#a8733a'); m.emissiveIntensity = .03; return m; }); }
  const bits = few(b.o, [[.02, -.17, .02, .3, .4, .2, .85], [.17, .05, .09, .5, 1.2, 1, .8], [-.15, .02, .12, 1, 2.4, .4, .75]]), fork = makeForkful('cream', v, p.u, [bits], (n, k) => { b.place(1, 1, 1, 0, p.u); w.visible = n + k <= 0; p.obj.visible = b.o.visible = t.o.visible = n < FORKS.length; p.core.castShadow = n < 1; });
  return { obj: group(w, p.obj, b.o, t.o, fork.obj), fork };
}
/** Uns poucos pedaços iguais aos de `o`, para subir na garfada: [x, y, z, giros, tamanho]. */
export function few(o: THREE.InstancedMesh, spots: number[][]) { const m = new THREE.InstancedMesh(o.geometry, o.material, spots.length); spots.forEach((s, i) => m.setMatrixAt(i, M4.compose(P.set(s[0], s[1], s[2]), Q.setFromEuler(E.set(s[3], s[4], s[5])), SZ.setScalar(s[6])))); return m; }

// ---- tigela ----
const BR = 1.35, BH = .75, LIP = BH - .02;
/** onde cai cada um dos três ovos */
const EGG_AT = [[-.3, .12], [.27, .2], [.02, -.3]];
/** raio interno da tigela na altura y, e o contrário (perfil de makeBowl em props.ts) */
const POOL_IN = `float rin(float y) { if (y < .09) return mix(.6, .675, clamp((y - .06) / .03, 0., 1.)); if (y < .2475) return mix(.675, 1.02, (y - .09) / .1575); if (y < .525) return mix(1.02, 1.2495, (y - .2475) / .2775); return mix(1.2495, 1.302, clamp((y - .525) / .22, 0., 1.)); }
  float wall(float r) { if (r < .675) return .075; if (r < 1.02) return mix(.09, .2475, (r - .675) / .345); if (r < 1.2495) return mix(.2475, .525, (r - 1.02) / .2295); return mix(.525, .745, clamp((r - 1.2495) / .0525, 0., 1.)); }`;
function pool(yolks: THREE.Vector2[]) {
  const u = { uY: { value: .16 }, uSl: { value: new THREE.Vector2() }, uMix: { value: 0 }, uTw: { value: 0 }, uYk: { value: yolks } }, m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .26, transparent: true }); m.customProgramCacheKey = () => 'carb:tigela'; const cs = [lin('#f1e6b4'), lin('#f59a12'), lin(CREAM), lin('#ffc83f')];
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uC: { value: cs } }); const head = `varying vec3 vP; uniform float uY, uMix, uTw; uniform vec2 uSl, uYk[3]; ${NOISE}`;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${head} ${POOL_IN}`).replace('#include <begin_vertex>', `float py = uY; vec2 q = position.xz * rin(dot(uSl, uSl) > .01 ? .745 : uY); for (int i = 0; i < 6; i++) { py = clamp(uY + dot(q, uSl), .06, .745); q = mix(q, position.xz * rin(py), .7); } py = uY + dot(q, uSl); vec3 transformed = vec3(q.x, py, q.y); vP = vec3(q.x, length(position.xz), q.y);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${head} uniform vec3 uC[4]; uniform mat3 normalMatrix; vec2 gr; ${POOL_IN}`)
      .replace('#include <map_fragment>', `float r = length(vP.xz); if (dot(uSl, uSl) > .01 && uY + dot(vP.xz, uSl) < wall(r) - .004) discard; // fundo da tigela já seco
        float an = uTw * (1.25 - r) * .8 + uTw * .25; vec2 p = mat2(cos(an), sin(an), -sin(an), cos(an)) * vP.xz; float n = tn(vec3(p * 3.4 + 9., 1.)), n2 = tn(vec3(p * 8. + 4., 5.));
        float f = smoothstep(.02, .3, uMix), e = smoothstep(.45, .95, uMix), y = smoothstep(.28, .21, min(distance(p, uYk[0]), min(distance(p, uYk[1]), distance(p, uYk[2]))) + (n - .5) * .3 * f); // a gema estica em espiral e some no creme
        float st = smoothstep(.42, .62, n * .7 + n2 * .3); vec3 c = mix(uC[0], uC[2], f * .8); c = mix(c, uC[3], st * f * .75); c = mix(c, uC[1], y * (1. - f * .35)); c = mix(c, uC[2], e);
        float ph = atan(vP.z, vP.x) * 2. + r * 13. + uTw * 1.2, am = smoothstep(.05, .3, uMix) * mix(1., .55, e); float w = am * .11 * cos(ph) * smoothstep(.05, .3, r); gr = w * normalize(vP.xz + 1e-4); c *= 1. + .5 * w; c *= 1. - .16 * smoothstep(.93, 1., vP.y);
        diffuseColor.rgb = c; diffuseColor.a = smoothstep(0., .1, uMix) * mix(.8, 1., f);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normalMatrix * normalize(vec3(-uSl.x - gr.x, 1., -uSl.y - gr.y)));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .14;');
  };
  const o = quiet(new THREE.Mesh(share('tigelaPoca', () => round(14, 44, 1, () => 0)), m), 1); o.receiveShadow = true; o.visible = false; return { o, u };
}
const CN = 150;
const cheeseSeeds = () => memo('carb:queijoLugares', () => { const r = rng(61), a = new Float32Array(CN * 6); for (let i = 0; i < CN; i++) { const f = i * 2.39996, d = Math.sqrt((i + .5) / CN) * .72; a.set([Math.cos(f) * d + (r() - .5) * .08, Math.sin(f) * d + (r() - .5) * .08, r() * TAU, (r() - .5) * .7, r(), .8 + r() * .5], i * 6); } return a; });
/** Tigela de bater: ovo, queijo ralado e o creme. */
export function makeMixBowl(): { obj: THREE.Group; setEgg(k: number, i?: number): void; setCheese(k: number, fall?: boolean): void; setMix(k: number): void; setPour(k: number): void } {
  const bowl = makeBowl(BR, BH, '#78aea3'), eggs = EGG_AT.map(() => makeEggBreak()), fried = eggs.map(e => e.obj.children[1]), EG = .72, FY = .085, yolks = eggs.map((_, i) => { const y = fried[i].children[1].position; return new THREE.Vector2(EGG_AT[i][0] + y.x * EG, EGG_AT[i][1] + y.z * EG); }), s = pool(yolks), obj = new THREE.Group();
  const col = memo('carb:lascaM', () => new THREE.MeshStandardMaterial({ color: '#ffd978', roughness: .6, side: THREE.DoubleSide, emissive: '#ffd978', emissiveIntensity: .1 })), ch = new THREE.InstancedMesh(share('lasca', () => flake(.092, .0145, .024)), col, CN), D = cheeseSeeds(); ch.instanceMatrix.setUsage(THREE.DynamicDrawUsage); quiet(ch, 0); ch.receiveShadow = true; ch.visible = false; for (const e of eggs) e.obj.visible = false;
  obj.add(bowl, ...eggs.map(e => e.obj), s.o, ch); const kEgg = [0, 0, 0]; let kCh = 0, falls = true, kMix = 0, kPour = 0, level = .17; const K2 = EGG_CUES.knock[1], OP = EGG_CUES.open;
  const flakes = () => {
    ch.visible = kCh > 0 && kMix < .85 && kPour <= 0; if (!ch.visible) return;
    for (let i = 0; i < CN; i++) {
      const o = i * 6, e = D[o + 4], t = falls ? clamp((kCh - e * .55) / .45, 0, 1) : smoothstep(e * .85, e * .85 + .15, kCh), f = falls ? 1 - t * t : 0, gone = 1 - smoothstep(.12 + e * .4, .32 + e * .5, kMix), r = Math.hypot(D[o], D[o + 1]), an = -kMix * 9 * (1.25 - r), c = Math.cos(an), n = Math.sin(an), near = Math.max(0, 1 - Math.min(Math.hypot(D[o] - yolks[0].x, D[o + 1] - yolks[0].y), Math.hypot(D[o] - yolks[1].x, D[o + 1] - yolks[1].y), Math.hypot(D[o] - yolks[2].x, D[o + 1] - yolks[2].y)) / .27), y = Math.max(FY + .085 + near ** .5 * .12 * (1 - smoothstep(0, .15, kMix)), kMix > 0 ? mix(FY + .085, level + .012, smoothstep(0, .12, kMix)) : 0), g = 1 - .45 * f;
      M4.compose(P.set((D[o] * c - D[o + 1] * n) * g, y + 1.55 * f, (D[o] * n + D[o + 1] * c) * g), Q.setFromEuler(E.set(D[o + 3] + f * 5 * (e - .5), D[o + 2] + f * 3 - an, D[o + 3] * .6)), SZ.setScalar(t > 0 ? D[o + 5] * gone * (falls ? 1 : t) : 0)); ch.setMatrixAt(i, M4);
    } ch.instanceMatrix.needsUpdate = true;
  };
  const look = () => {
    for (let i = 0; i < 3; i++) { eggs[i].obj.visible = kEgg[i] > 0 && kMix < .12 && kPour <= 0; fried[i].scale.set(1, 1 - .75 * smoothstep(0, .12, kMix), 1); fried[i].rotation.y = -kMix * 6; } s.o.visible = kMix > .001 && kPour < .985; s.u.uMix.value = kMix; s.u.uTw.value = kMix * 9; level = mix(.17, .33, smoothstep(0, .5, kMix)); ch.position.y = 0;
  };
  // na tigela virada, o creme continua na horizontal e encosta na borda de baixo
  s.o.onBeforeRender = () => {
    const e = obj.matrixWorld.elements, l = Math.hypot(e[1], e[5], e[9]) || 1, uy = Math.max(.08, e[5] / l); let sx = -e[1] / l / uy, sz = -e[9] / l / uy; const h = Math.hypot(sx, sz), q = h > 2.2 ? 2.2 / h : 1; sx *= q; sz *= q; s.u.uSl.value.set(sx, sz); s.u.uY.value = Math.min(mix(level, .02, kPour), mix(LIP, .5, kPour) - h * q * 1.24);
  };
  return {
    obj,
    setEgg(k, i = 0) {
      k = kEgg[i] = clamp(k, 0, 1); const e = eggs[i]; e.setTime(k); look(); // o mesmo ovo da frigideira, levado até a borda da tigela, que é mais alta e mais larga
      const go = smoothstep(0, .15, k), back = smoothstep(K2 + .035, OP - .06, k), a = go * (1 - back), t = smoothstep(OP - .12, OP, k); // e cada um cai no seu canto
      e.obj.position.set(-.23 * a + EGG_AT[i][0] * t, mix(mix(.3, .45, go), FY + i * .014, back), EGG_AT[i][1] * t); e.obj.scale.setScalar(k > OP ? mix(1, EG, smoothstep(OP, OP + .1, k)) : 1);
    },
    /** `fall` = false: os fiapos só aparecem já pousados (quem cai é o que sai do ralador) */
    setCheese(k, fall = true) { kCh = clamp(k, 0, 1); falls = fall; flakes(); },
    setMix(k) { kMix = clamp(k, 0, 1); look(); flakes(); },
    setPour(k) { kPour = clamp(k, 0, 1); if (kPour > 0 && !kMix) kMix = 1; look(); flakes(); },
  };
}

// ---- utensílios ----
/** deita o cabo: de pé (y) para +x -z e para cima, com a ponta na origem */
const lean = (g: Geo) => g.rotateZ(-.8).rotateY(.8);
/** Batedor de arame. */
export const makeWhisk = (): THREE.Group => cached('carb:batedor', () => {
  const l: Geo[] = [], w = .25, prof = [[.0, .0], [.55, .02], [.93, .14], [1, .32], [.82, .55], [.45, .78], [.16, .95], [.1, 1.05]]; for (let i = 0; i < 5; i++) { const a = i / 5 * PI, c = Math.cos(a), s = Math.sin(a), h = i * .012, side = (k: number) => prof.map(([r, y]) => [c * r * w * k, y + h, s * r * w * k]); const g = tube([...side(1).reverse(), ...side(-1).slice(1)], .017, 34, 5); weldNormals(g); l.push(g); }
  l.push(tidy(lathe([[.05, .98], [.062, 1.0], [.066, 1.16], [.058, 1.2], [.03, 1.21]], 16))); const steel = mat.steel('#d4d6d4', .32), hand = tidy(lathe([[.001, 1.17], [.055, 1.18], [.07, 1.25], [.085, 1.5], [.078, 1.8], [.09, 2.02], [.082, 2.1], [.04, 2.13], [.001, 2.135]], 18)), u = hand.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i) * .5);
  return group(mesh(lean(mergeGeometries(l)!), steel), mesh(lean(hand), mat.wood('escuro')));
});
/** Colher de pau. */
export const makeSpoon = (): THREE.Group => cached('carb:colher', () => {
  const b = ball(1, 24, 16), a = b.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), q = 1 - .12 * y; a.setXYZ(i, x * .2 * q, .3 + y * .3, z * .05 - (z > 0 ? .075 * Math.max(0, 1 - (x * x + y * y) * 1.25) : 0)); } weldNormals(b);
  const h = tube([[0, .5, -.01], [0, .7, 0], [0, 1.2, 0], [0, 1.9, 0], [0, 2.2, 0]], t => mix(.058, .068, t) * Math.min(1, Math.sqrt(Math.max(1e-4, (1 - t) * 14))), 18, 10); weldNormals(h); const g = mergeGeometries([tidy(b), tidy(h)])!, u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getY(i) * .4, p.getX(i) * .6 + .5 + p.getZ(i) * .3);
  g.rotateY(-.5); return group(mesh(lean(g), mat.wood('mel')));
});
