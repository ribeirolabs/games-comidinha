import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T } from '../core/engine';
import { contact, mat } from '../core/materials';
import { ball, capsule, lathe, paint, tube, wobble } from '../core/shapes';
import { colorTex, drawTex, hex, memo, mixRGB, normalTex } from '../core/textures';
import { clamp, fbm, group, mesh, mix, noise3, PI, rng, smoothstep } from '../core/util';
import { cached, tidy, weldNormals } from './leve';
import { makeBowl } from './props';
import type { FlavorId, FrostId, SweetId } from './types';

/**
 * Sobremesa. A bola é uma forma só para os três sabores (muda a cor), e as coberturas são moldadas nela.
 * Tudo que se mexe (cair, escorrer, cavar, comer) é número passado ao shader ou máscara reaproveitada: nada é criado durante o jogo.
 */
export type Vec = [number, number, number];
type Geo = THREE.BufferGeometry;
type U<V> = { value: V };
const TAU = PI * 2, R = .46;
const share = (key: string, make: () => Geo) => memo('sorv:g:' + key, () => { const g = make(); g.userData.shared = true; return g; });
const col = (c: string) => new THREE.Color(c);
export const v2 = (k: number) => new THREE.Vector2(k, k);

// ---- medidas que o jogo pode usar ----
const BX = .325, BY = .92;
/** centro da bola i, de n (1 ou 2), dentro da taça */
export const ballAt = (i: number, n: number): Vec => n < 2 ? [0, .87, 0] : [i ? BX : -BX, BY, i ? -.03 : .03];
const DIG0 = -.36, DIG1 = .38, DIGZ = .04, NOZZLE = 1.8;
/** centro da concha dentro do pote, no espaço do pote, acompanhando o sulco de `dig` */
export const digAt = (k: number): Vec => [DIG0 + (DIG1 - DIG0) * clamp(k, 0, 1), .85, DIGZ];
/** ponta do bico da jarrinha de calda, no espaço dela (bico para -x: ela vira para a esquerda) */
export const JUG_LIP: Vec = [-.44, .7, 0];
const MOUTH = .78;

// ---- forma da bola ----
/** direção em que o boleador arrastou o sorvete: as estrias correm ao longo de E1 e se repetem em E3 */
const E1 = new THREE.Vector3(.9, -.12, -.42).normalize(), E3 = new THREE.Vector3(.4, .3, .87).addScaledVector(E1, -new THREE.Vector3(.4, .3, .87).dot(E1)).normalize(), E2 = new THREE.Vector3().crossVectors(E3, E1);
/** estrias largas, 0..1 */
const ridge = (x: number, y: number, z: number) => {
  const a = x * E1.x + y * E1.y + z * E1.z, b = x * E2.x + y * E2.y + z * E2.z, c = x * E3.x + y * E3.y + z * E3.z + (noise3(x * 2 + 9, y * 2 + 9, z * 2 + 9) - .5) * .3;
  return noise3(a * 1.5 + 20, b * 1.5 + 20, c * 8.5 + 20);
};
/** calombos largos */
const lump = (x: number, y: number, z: number) => (fbm(x * 1.5 + 31, y * 1.5 + 31, z * 1.5 + 31, 2) - .5) * .11;
const COLS = 48, DOME = 17, END = 1.86, UVR = 2.45; // colunas, anéis da cúpula, fim da cúpula e do desenho (radianos)
const theta = (i: number) => END * (i / DOME);
const uvOf = (t: number, a: number) => [.5 + Math.cos(a) * t / UVR / 2, .5 - Math.sin(a) * t / UVR / 2];
/** sainha: quanto o sorvete espirra para fora em cada lado */
const frill = (a: number) => { const c = Math.cos(a), s = Math.sin(a); return clamp((noise3(c * 2.6 + 9, s * 2.6 + 9, 3) - .22) * 1.1 + (noise3(c * 7 + 9, s * 7 + 9, 5) - .5) * .75, 0, 1); };
/** malha polar: i = do centro para fora, j = em volta */
const grid = (rows: number, cols: number, f: (i: number, j: number) => { p: Vec; uv: number[] }) => {
  const P: number[] = [], X: number[] = [], I: number[] = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const q = f(i, j); P.push(...q.p); X.push(q.uv[0], q.uv[1]); }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + cols + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(X, 2)); g.setIndex(I); tidy(g); weldNormals(g); return g;
};
export const ballGeo = () => share('bola', () => grid(DOME + 6, COLS, (i, j) => {
  const a = (j % COLS) / COLS * TAU, c = Math.cos(a), s = Math.sin(a);
  if (i <= DOME) { const t = theta(i), x = Math.sin(t) * c, y = Math.cos(t), z = Math.sin(t) * s, r = R * (1 + lump(x, y, z)) - .016 + .042 * ridge(x, y, z); return { p: [x * r, y * r, z * r], uv: uvOf(t, j / COLS * TAU) }; }
  // sainha: sai da bola, engorda, vira para baixo e fecha
  const k = i - DOME, f = frill(a), o = .035 + f * .085, dy = (noise3(c * 3 + 5, s * 3 + 5, 8) - .5) * .07, [q, y] = [[0, 0], [.6, -.012], [1, -.055], [.82, -.105], [.1, -.15], [-9, -.17], [-9, -.17]][k];
  const r = q < -1 ? (k === 5 ? .26 : 0) : .435 + o * q + (noise3(c * 9 + 5, s * 9 + 5, k * 1.7) - .5) * .022; return { p: [c * r, -.13 + dy * Math.min(1, k / 2) + y - f * .02 * k, s * r], uv: uvOf(mix(END, UVR, k / 6), j / COLS * TAU) };
}));

// ---- textura do sorvete ----
const TX = 512;
/** cada ponto do desenho corresponde a uma direção da bola, então nada estica visto de cima */
const onBall = <V>(u: number, v: number, f: (x: number, y: number, z: number, t: number) => V, out: V): V => { const a = u * 2 - 1, b = v * 2 - 1, q = Math.hypot(a, b); if (q > 1.03) return out; const t = q * UVR, s = q > 1e-4 ? Math.sin(t) / q : UVR; return f(a * s, Math.cos(t), b * s, t); };
/** altura do creme: estrias do boleador, rasgos e furinhos de ar */
const heights = () => memo('sorv:altura', () => Float32Array.from({ length: TX * TX }, (_, i) => onBall((i % TX) / TX, Math.floor(i / TX) / TX, (x, y, z, t) => {
  const a = x * E1.x + y * E1.y + z * E1.z, b = x * E2.x + y * E2.y + z * E2.z, w = (noise3(x * 2 + 9, y * 2 + 9, z * 2 + 9) - .5) * .3, c = x * E3.x + y * E3.y + z * E3.z + w;
  const fine = noise3(a * 3 + 40, b * 3 + 40, c * 24 + 40), hair = noise3(a * 7 + 60, b * 7 + 60, c * 52 + 60), n = fbm(x * 5.5 + 12, y * 5.5 + 12, z * 5.5 + 12, 4), pit = smoothstep(.46, .3, n), grain = noise3(x * 34 + 50, y * 34 + 50, z * 34 + 50);
  const sk = smoothstep(1.72, 1.98, t), h = ridge(x, y, z) * .5 + fine * .26 + hair * .1 + grain * .09 - pit * .42; return mix(h, fbm(x * 9 + 7, y * 9 + 7, z * 9 + 7, 3) * .8 + grain * .15, sk);
}, .4)));
const hAt = (u: number, v: number) => heights()[Math.min(TX - 1, Math.floor(v * TX)) * TX + Math.min(TX - 1, Math.floor(u * TX))];
/** pedacinhos espalhados: distância ao mais próximo, em raios (menor que 1 = dentro) */
const bits = (x: number, y: number, z: number, f: number, keep: number, r0: number, r1: number) => {
  const X = Math.floor(x * f), Y = Math.floor(y * f), Z = Math.floor(z * f); let m = 9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const a = X + i, b = Y + j, c = Z + k, h = (s: number) => noise3(a * 3 + s * 71 + 200, b * 5 + s * 13 + 200, c * 7 + s * 31 + 200); if (h(1) > keep) continue;
    const px = a + h(2), py = b + h(3), pz = c + h(4), l = Math.hypot(px, py, pz) || 1, q = f / l; m = Math.min(m, Math.hypot(x * f - px * q, y * f - py * q, z * f - pz * q) / mix(r0, r1, h(5)));
  } return m;
};
export const TONE: Record<FlavorId, [string, string, string]> = { strawberry: ['#cf6377', '#ec8b9b', '#f8b9c0'], chocolate: ['#4a281b', '#734530', '#966349'], vanilla: ['#d79a4c', '#f8d190', '#ffe8ba'] };
export const creamMap = (id: FlavorId) => colorTex('sorv:' + id, TX, TX, (u, v) => {
  const [D, M, L] = TONE[id].map(hex), h = hAt(u, v);
  return onBall(u, v, (x, y, z, t) => {
    const tone = fbm(x * 2.2 + 3, y * 2.2 + 3, z * 2.2 + 3, 2), k = clamp((Math.max(h, .22 + h * .3) - .42) * 1.9 + .5 + (tone - .5) * .5, 0, 1); let p = k < .5 ? mixRGB(D, M, smoothstep(-.1, .5, k)) : mixRGB(M, L, (k - .5) * 1.7);
    p = mixRGB(p, D, .55 * Math.exp(-(((t - 1.88) / .09) ** 2)) + .5 * smoothstep(2.1, 2.4, t)); // dobra entre a bola e a sainha
    if (id === 'strawberry') { const b = bits(x, y, z, 4.6, .33, .1, .36) + (noise3(x * 22 + 9, y * 22 + 9, z * 22 + 9) - .5) * .7; p = mixRGB(p, hex('#e8707c'), .6 * smoothstep(2.1, .9, b)); p = mixRGB(p, noise3(x * 30 + 5, y * 30 + 5, z * 30 + 5) > .62 ? hex('#d8404c') : hex('#b32236'), smoothstep(1.08, .7, b) * .9); }
    if (id === 'vanilla') p = mixRGB(p, hex('#4b3018'), .9 * smoothstep(1.15, .7, bits(x, y, z, 7, .42, .05, .12)));
    return p;
  }, M);
});
export const creamN = () => normalTex('sorv:creme', TX, TX, 5, hAt);

// ---- colherada ----
/** Superfície deixada pela colher dentro da bola: seis colheradas, cada uma um poço arredondado. xyz = altura e inclinação. */
const CUT = `
  // na casquinha (k + 2) ela também é lambida por igual: o que sobra nunca fica em pé como uma casca fina
  float eatK(float k) { return k > 1.5 ? k - 2. : k; }
  vec3 spoon(vec2 p, float k) { bool pile = k > 1.5; vec3 m = vec3(9., 0., 0.); if (pile) { k -= 2.; float l = clamp(k * 6. - .3, 0., 5.7) / 5.7; if (l > 0.) m = vec3(mix(.5, -.3, l) - .7 * dot(p, p) + .03 * sin(p.x * 9. + p.y * 5.), -1.4 * p); } float s = k * 6.;
    for (int i = 0; i < 6; i++) { float t = clamp(s - float(i), 0., 1.); if (t <= 0.) break;
      vec4 q = i == 0 ? vec4(.17, .2, .04, 1.9) : i == 1 ? vec4(-.2, .18, .0, 1.8) : i == 2 ? vec4(.04, -.22, -.04, 1.7) : i == 3 ? vec4(.24, .1, -.3, 1.4) : i == 4 ? vec4(-.2, .05, -.36, 1.3) : vec4(0., -.1, -.85, 1.);
      vec2 d = p - q.xy; float y = mix(.62, q.z, t * (2. - t)) + q.w * dot(d, d); if (y < m.x) m = vec3(y, 2. * q.w * d); }
    if (pile) { float l = clamp(k * 6. - .3, 0., 5.7) / 5.7, e = mix(.5, -.3, l) - .11 - smoothstep(.68, 1., l) - .7 * dot(p, p); if (k > .05 && m.x < e) m = vec3(e, -1.4 * p); /* a colher só belisca: não abre buraco antes da hora */ float h = sqrt(max(.0016, .2116 - dot(p, p))); if (m.x < h - .63) m = vec3(h - .63, -p / h); } // nunca fura a bola de baixo: assenta no alto dela
    return m; }`;
const NO_BITE: U<number> = { value: 0 };
/** Sorvete: fosco e cremoso. `eat` 0..1 = colheradas. */
/** `eat`: 0..1 na taça; na casquinha, 2 + (0..1), e o que sobra assenta na bola de baixo. */
export function creamMat(id: FlavorId, eat: U<number>, at: Vec = [0, 0, 0]) {
  const m = new THREE.MeshStandardMaterial({ map: creamMap(id), normalMap: creamN(), normalScale: v2(.85), roughness: .62 }); m.customProgramCacheKey = () => 'sorv:creme';
  const glow = col(TONE[id][1]).multiplyScalar(id === 'chocolate' ? .05 : .1);
  m.onBeforeCompile = s => {
    s.uniforms.uE = eat; s.uniforms.uC = { value: new THREE.Vector3(...at) }; s.uniforms.uG = { value: glow };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; uniform float uE; uniform vec3 uC; ${CUT}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vO = position; if (uE > 0.) { transformed.y = min(transformed.y, spoon(position.xz, uE).x);
        // o que sobra no fim se acomoda dentro da taça, sem atravessar a parede
        vec2 c = transformed.xz + uC.xz; float q = length(c), lim = mix(1.2, mix(.5, .7, smoothstep(.45, .74, transformed.y + uC.y)), smoothstep(.3, .62, uE)); if (uE > 1.5) lim = mix(.62, .26, smoothstep(.2, .95, uE - 2.)); if (q > lim) transformed.xz = c * lim / q - uC.xz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; uniform float uE; uniform vec3 uG; uniform mat3 normalMatrix; ${CUT}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (uE > 0.) { vec3 c = spoon(vO.xz, uE); float k = smoothstep(-.012, .012, vO.y - c.x); normal = normalize(mix(normal, normalize(normalMatrix * vec3(mapN.x * .7 - c.y, 1., -mapN.y * .7 - c.z)), k)); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += uG;'); // o creme deixa passar um pouco de luz
  };
  return m;
}
export function makeBall(id: FlavorId): THREE.Group { return group(mesh(ballGeo(), memo('sorv:bolaM' + id, () => creamMat(id, NO_BITE)))); }

// ---- taça ----
const WHITE = '#fbf4e8', TEAL = '#70a99d', RAW = '#b98a63';
/** louça com as cores nos vértices: branco, filete e barro num material só */
export const china = () => memo('sorv:louca', () => { const m = mat.ceramic('#ffffff', .4).clone(); m.vertexColors = true; return m; });
/** torneado com faixas de cor: [raio, altura, cor] */
export const glazed = (p: [number, number, string?][], seg: number, seed = 1, warp?: (v: THREE.Vector3) => void) => {
  const l: number[][] = [], c: THREE.Color[] = []; let k = WHITE;
  p.forEach(([r, y, n]) => { if (n && n !== k && l.length) { l.push([r, y]); c.push(col(k)); } if (n) k = n; l.push([r, y]); c.push(col(k)); });
  const g = lathe(l, seg), a = g.attributes.position, C = new Float32Array(a.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) { c[i % l.length].toArray(C, i * 3); if (warp) { warp(v.fromBufferAttribute(a, i)); a.setXYZ(i, v.x, v.y, v.z); } }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); wobble(g, .006, 2, seed); tidy(g); weldNormals(g); return g;
};
export function makeCup(): THREE.Group {
  return cached('taca', () => {
    const g = glazed([[0, .03], [.33, .02, RAW], [.36, 0], [.43, 0], [.45, .03, WHITE], [.43, .06], [.27, .1], [.14, .15], [.115, .2], [.15, .26], [.36, .32], [.57, .43], [.7, .57], [.722, .605, TEAL], [.741, .645, WHITE], [.77, .72, RAW], [.772, .75], [.75, .762], [.728, .745, WHITE], [.713, .7], [.708, .685, TEAL], [.695, .65, WHITE], [.68, .62], [.55, .49], [.35, .42], [0, .39]], 32, 4);
    return group(contact(.5, .5, .6), mesh(g, china()));
  });
}

// ---- coberturas: pintura com o dedo ----
/** paint: cai só onde o dedo passa e devolve o quanto das bolas já cobriu (0..1). fill: completa o que falta (só vitrine). got: o que já caiu, para a sobremesa pronta repetir igual. nozzle: altura do bico, no espaço da taça. */
export interface ToppingObj { obj: THREE.Group; setTime(k: number): void; paint(x: number, z: number, dt: number): number; fill(k: number): void; got(): Uint8Array; nozzle: number }
/** o que ela passou de cada cobertura (`ToppingObj.got`); sem isso, cobertura em toda parte (ícone, vitrine) */
export type Got = (id: SweetId | FrostId) => Uint8Array | undefined;
export interface Top extends ToppingObj { setEaten(k: number): void }
const BRUSH = .3, RAIN = .36;
/** altura do que está embaixo do dedo: bola, taça ou prato */
const under = (x: number, z: number, n: number) => { let y = Math.hypot(x, z) < MOUTH ? .5 : .03; for (let i = 0; i < n; i++) { const bx = n < 2 ? 0 : i ? BX : -BX, bz = n < 2 ? 0 : i ? -.03 : .03, d = R * R - (x - bx) ** 2 - (z - bz) ** 2; if (d > 0) y = Math.max(y, (n < 2 ? .87 : BY) + Math.sqrt(d)); } return y; };

// ---- granulado ----
export const CANDY = ['#e4506a', '#f3b52c', '#3f9fc4', '#6db04a', '#fff6e6', '#ef7f35', '#a06cc0'];
const SPR_L = .062, SPR_R = .0225, PER = 52, LOOSE = 12, TOP = R * .45, NEVER = 1e6;
export const sprinkleGeo = () => { const g = tidy(lathe([[0, -SPR_L], [SPR_R * .92, -SPR_L + SPR_R * .5], [SPR_R * .92, SPR_L - SPR_R * .5], [0, SPR_L]], 5)); weldNormals(g); g.deleteAttribute('uv'); return g; };
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), N3 = new THREE.Vector3(), T3 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
/** deita um confeito na superfície: normal N3, posição P3, giro s */
const lay = (s: number, lift: number) => { T3.set(Math.cos(s), 0, Math.sin(s)); T3.addScaledVector(N3, -T3.dot(N3)).addScaledVector(N3, lift).normalize(); return M4.compose(P3, Q.setFromUnitVectors(UP, T3), ONE); };
interface Sprinkles { g: Geo; mtx: THREE.InstancedBufferAttribute; color: THREE.InstancedBufferAttribute; n: number }
/** confeitos presos nas n bolas, e no fim uns avulsos que só aparecem no ar */
const sprinkles = (n: number): Sprinkles => memo('sorv:confeitos' + n, () => {
  const r = rng(8), m: number[] = [], c: number[] = [], at: number[] = [], k = new THREE.Color(); let e = 0;
  const add = (x: number, y: number, z: number, w: number, lift: number) => { lay(r() * TAU, lift).toArray(m, m.length); k.set(CANDY[e++ % CANDY.length]).toArray(c, c.length); at.push(x, y, z, w); };
  for (let b = 0; b < n; b++) for (let i = 0; i < PER; i++) {
    const t = 1.72 * ((i + .5) / PER) ** .56 + (r() - .5) * .1, a = i * 2.39996 + (r() - .5) * .5 + b * 1.3, [x, y, z] = ballAt(b, n); N3.set(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a));
    P3.copy(N3).multiplyScalar(R * (1 + lump(N3.x, N3.y, N3.z)) + .034); const lx = P3.x, ly = P3.y, lz = P3.z; P3.x += x; P3.y += y; P3.z += z; const w = r(), h = r();
    if (n > 1) { const o = ballAt(1 - b, n); if (Math.hypot(P3.x - o[0], P3.y - o[1], P3.z - o[2]) < R + .02) continue; }
    add(lx, ly, lz, b + w * .9, (h - .5) * .5);
  }
  for (let i = 0; i < LOOSE; i++) { P3.set(0, 0, 0); N3.set(r() - .5, r() - .5, r() - .5).normalize(); add((r() - .5) * .2, 0, (r() - .5) * .2, 2 + i / LOOSE * .9, .3); }
  const g = sprinkleGeo(); g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.userData.shared = true;
  return { g, mtx: new THREE.InstancedBufferAttribute(new Float32Array(m), 16), color: new THREE.InstancedBufferAttribute(new Float32Array(c), 3), n: m.length / 16 };
});
const instanced = (g: Geo, m: THREE.Material, s: Sprinkles) => { const o = new THREE.InstancedMesh(g, m, 0); o.instanceMatrix = s.mtx; o.instanceColor = s.color; o.count = s.n; o.receiveShadow = true; o.frustumCulled = false; return o; };
interface Fall { uT: U<number>; uNow: U<number>; uHand: U<THREE.Vector4> }
/** aI: lugar na bola, qual bola e a hora na chuva; aT: quando começou a cair e de onde. uHand: dedo (x, z), altura embaixo dele e se está caindo. */
function sprinkleMat(u: Fall, uE: U<THREE.Vector2>) {
  const m = new THREE.MeshStandardMaterial({ roughness: .5 }); m.customProgramCacheKey = () => 'sorv:confeito';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uE });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aI; attribute vec3 aT; uniform float uT, uNow; uniform vec2 uE; uniform vec4 uHand; vec4 iw; ${CUT}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float w = fract(aI.w) / .9, a = clamp((uNow - aT.x) / .3, 0., 1.), b = clamp((uT - w * .72) / .28, 0., 1.), t = max(a, b), e = aI.w < 1. ? uE.x : uE.y; vec4 iq = instanceMatrix * vec4(0., 0., 0., 1.);
        vec3 from = vec3(b >= a ? iq.xz : aT.yz, ${NOZZLE.toFixed(2)}).xzy, off = (from - iq.xyz) * vec3(1. - t, 1. - t * t, 1. - t);
        if (aI.w >= 2.) { t = fract(uNow * 3.2 + w); off = vec3(uHand.x + aI.x * (.3 + t), mix(${NOZZLE.toFixed(2)}, uHand.z, t * t), uHand.y + aI.z * (.3 + t)); if (uHand.w < .5) t = 0.; }
        else if (e > 0. && aI.y > spoon(aI.xz * .93, e).x - smoothstep(.42, .62, eatK(e))) t = 0.; // a colher levou o pedaço embaixo dele
        if (t <= 0.) transformed = vec3(0.);`)
      .replace('#include <project_vertex>', 'iw = instanceMatrix * vec4(transformed, 1.); iw.xyz += off; vec4 mvPosition = modelViewMatrix * iw; gl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * iw;');
  };
  return m;
}
function sprinkleTop(n: number, uE: U<THREE.Vector2>, live: boolean, got?: Uint8Array): Top {
  const s = sprinkles(n), u: Fall = { uT: { value: 1 }, uNow: { value: 0 }, uHand: { value: new THREE.Vector4() } }, k = s.n - LOOSE, at = (s.g.attributes.aI as THREE.BufferAttribute).array, pos = s.mtx.array; let g = s.g, start: THREE.InstancedBufferAttribute | null = null, count = 0, last = -9;
  if (live || got) { g = new THREE.BufferGeometry(); for (const a of Object.keys(s.g.attributes)) g.setAttribute(a, s.g.attributes[a]); g.setIndex(s.g.index); start = new THREE.InstancedBufferAttribute(new Float32Array(s.n * 3).fill(NEVER), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aT', start); g.userData.shared = true; }
  let goal = 0; for (let i = 0; i < k; i++) if (at[i * 4 + 1] > TOP) goal++; // para a nota contam os de cima
  const wait = new Float32Array(live ? k : 0), o = instanced(g, sprinkleMat(u, uE), s), obj = group(o); if (!live) { u.uT.value = got ? 0 : 1; o.count = k; if (got && start) for (let i = 0; i < k; i++) if (got[i]) start.array[i * 3] = -9; }
  o.onBeforeRender = () => { u.uNow.value = T; if (T - last > .1) u.uHand.value.w = 0; (o.material as THREE.ShaderMaterial).uniformsNeedUpdate = true; };
  return {
    obj, nozzle: NOZZLE, setEaten() { /* o shader cuida */ }, got: () => Uint8Array.from({ length: k }, (_, i) => start && start.array[i * 3] < NEVER ? 1 : 0), fill(q) { u.uT.value = Math.max(u.uT.value, clamp(q, 0, 1)); if (q > 0) obj.visible = true; },
    setTime(q) { u.uT.value = clamp(q, 0, 1); obj.visible = q > 0; if (start) { start.array.fill(NEVER); start.needsUpdate = true; } wait.fill(0); count = 0; last = -9; },
    paint(x, z, dt) {
      if (!start) return 1; obj.visible = true; last = T; u.uHand.value.set(x, z, under(x, z, n), 1); let hit = false;
      for (let i = 0; i < k; i++) { // cada confeito perto do dedo espera um pouquinho, para chover e não despencar
        if (start.array[i * 3] < NEVER) continue; const d = Math.hypot(pos[i * 16 + 12] - x, pos[i * 16 + 14] - z); if (d > RAIN) continue;
        wait[i] += dt * (1.3 - d / RAIN * .6); if (wait[i] < (at[i * 4 + 3] % 1) * .22) continue;
        start.array[i * 3] = T; start.array[i * 3 + 1] = x + (at[i * 4 + 3] % 1 - .45) * .14; start.array[i * 3 + 2] = z + (at[i * 4 + 3] * 7 % 1 - .5) * .12; if (at[i * 4 + 1] > TOP) count++; hit = true;
      }
      if (hit) start.needsUpdate = true; return count / goal;
    },
  };
}

// ---- calda ----
const SY = 128, SYR = 1.85, CAP = .84; // campo da calda no mesmo desenho visto de cima, até SYR radianos; raio da capa sem os pingos
const field = () => memo('sorv:caldaFn', () => {
  const r = rng(21), n = 9, F = Array.from({ length: n }, (_, i) => ({ a: (i + (r() - .5) * .5) / n * TAU, l: [1.5, 1.08, 1.62, 1.2, 1.44, 1.7, 1.12, 1.56, 1.25][i], w: .1 + r() * .035 })), smin = (a: number, b: number, k: number) => { const h = clamp(.5 + .5 * (b - a) / k, 0, 1); return mix(b, a, h) - k * h * (1 - h); };
  return (x: number, y: number) => { let s = Math.hypot(x, y) - CAP; for (const f of F) { const c = Math.cos(f.a), e = Math.sin(f.a), t = clamp(x * c + y * e, .3, f.l), w = f.w * mix(.86, 1.28, smoothstep(f.l - .32, f.l, t)); s = smin(s, Math.hypot(x - c * t, y - e * t) - w, .16); } return s; };
});
/** R = distância à beirada (negativa dentro), G = hora em que a calda chega ali (0..1) */
const syrupField = () => memo('sorv:caldaCampo', () => {
  const d = new Uint16Array(SY * SY * 4), h = THREE.DataUtils.toHalfFloat, f = field();
  for (let j = 0, o = 0; j < SY; j++) for (let i = 0; i < SY; i++, o += 4) { const x = ((i + .5) / SY * 2 - 1) * SYR, y = ((j + .5) / SY * 2 - 1) * SYR, q = Math.hypot(x, y); d[o] = h(f(x, y)); d[o + 1] = h(q < CAP ? q / CAP * .5 : .5 + (q - CAP) / 1.02 * .5); d[o + 3] = 15360; }
  const t = new THREE.DataTexture(d, SY, SY, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
});
/** Máscara da pintura: MK x MK casas por bola. Para cada casa: onde fica na taça, de que casa a calda escorre e se conta para a nota. */
const MK = 48;
interface Cells { x: Float32Array; z: Float32Array; up: Int32Array; kind: Uint8Array; goal: number }
const cells = (n: number): Cells => memo('sorv:casas' + n, () => {
  const N = MK * MK * n, c: Cells = { x: new Float32Array(N), z: new Float32Array(N), up: new Int32Array(N), kind: new Uint8Array(N), goal: 0 }, f = field();
  for (let j = 0; j < MK; j++) for (let b = 0; b < n; b++) for (let i = 0; i < MK; i++) {
    const o = j * MK * n + b * MK + i, x = ((i + .5) / MK * 2 - 1) * SYR, y = ((j + .5) / MK * 2 - 1) * SYR, q = Math.hypot(x, y), s = Math.sin(q) * R / (q || 1), p = ballAt(b, n), g = 1.3 / (q || 1) * (SYR * 2 / MK);
    c.x[o] = p[0] + x * s; c.z[o] = p[2] + y * s; const ui = clamp(Math.round(i - x * g / (SYR * 2 / MK)), 0, MK - 1), uj = clamp(Math.round(j - y * g / (SYR * 2 / MK)), 0, MK - 1); c.up[o] = uj * MK * n + b * MK + ui;
    if (f(x, y) > .16) continue; const e = ballAt(1 - b, n), inside = n > 1 && Math.hypot(c.x[o] - e[0], p[1] + Math.cos(q) * R - e[1], c.z[o] - e[2]) < R;
    c.kind[o] = q < 1.3 ? (q < CAP && !inside ? 3 : 1) : 2; if (q > .72) c.kind[o] |= 4; if ((c.kind[o] & 3) === 3) c.goal++; // 1 = o dedo alcança, 3 = conta, 2 = só escorrido, 4 = ladeira
  } return c;
});
export const SAUCE = '#34150a';
/** casca de calda sobre cada bola, um pouco acima do sorvete; aB = centro da bola e qual é */
const syrupGeo = (n: number) => share('calda' + n, () => mergeGeometries(Array.from({ length: n }, (_, b) => {
  const c = ballAt(b, n), H = 36, g = grid(DOME - 1, H, (i, j) => { const t = theta(i), a = (j % H) / H * TAU, x = Math.sin(t) * Math.cos(a), y = Math.cos(t), z = Math.sin(t) * Math.sin(a), r = R * (1 + lump(x, y, z)) + .019; return { p: [x * r, y * r, z * r], uv: [.5 + Math.cos(a) * t / SYR / 2, .5 + Math.sin(a) * t / SYR / 2] }; });
  const A = new Float32Array(g.attributes.position.count * 4); for (let i = 0; i < A.length; i += 4) { A[i] = c[0]; A[i + 1] = c[1]; A[i + 2] = c[2]; A[i + 3] = b; } g.setAttribute('aB', new THREE.BufferAttribute(A, 4)); return g;
}))!);
const dry = () => memo('sorv:seca', () => { const t = new THREE.DataTexture(new Uint8Array(4), 2, 2, THREE.RedFormat); t.needsUpdate = true; return t; });
/** uP = até onde a calda escorreu sozinha em cada bola; tM = onde o dedo pintou */
function syrupMat(n: number, uE: U<THREE.Vector2>, uP: U<THREE.Vector2>, tM: THREE.Texture) {
  const m = new THREE.MeshPhysicalMaterial({ color: SAUCE, roughness: .2, clearcoat: .6, clearcoatRoughness: .12 }); m.customProgramCacheKey = () => 'sorv:calda';
  const fn = `uniform sampler2D tF, tM; uniform vec2 uE, uP; uniform float uN; ${CUT}
    float edge(vec2 uv, float w) { vec2 f = texture2D(tF, uv).rg; float m = texture2D(tM, vec2((uv.x + w) / uN, uv.y)).r, b = max(-.2, min((f.y - (w < .5 ? uP.x : uP.y)) * 1.5, (.5 - m) * .4)), h = clamp(.5 + .5 * (f.x - b) / .12, 0., 1.); return mix(b, f.x, h) + .12 * h * (1. - h); }`;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tF: { value: syrupField() }, tM: { value: tM }, uN: { value: n }, uE, uP });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aB; varying vec3 vO; varying vec2 vF; varying float vB; ${fn}`)
      .replace('#include <begin_vertex>', 'vO = position; vF = uv; vB = aB.w; vec3 transformed = position + aB.xyz + normal * .026 * smoothstep(0., .13, -edge(uv, aB.w));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; varying vec2 vF; varying float vB; uniform mat3 normalMatrix; float th, d0; ${fn}`)
      .replace('#include <color_fragment>', `float ee = vB < .5 ? uE.x : uE.y; d0 = edge(vF, vB); if (d0 > 0. || (ee > 0. && vO.y > spoon(vO.xz, ee).x + .012 - smoothstep(.42, .62, eatK(ee)))) discard;
        th = smoothstep(0., .1, -d0); diffuseColor.rgb = mix(vec3(.13, .04, .014), diffuseColor.rgb, th);`)
      .replace('#include <normal_fragment_maps>', `{ const float q = 1.5 / ${SY}.; vec2 g = vec2(edge(vF + vec2(q, 0.), vB) - d0, edge(vF + vec2(0., q), vB) - d0) / q * ${(1 / (2 * SYR)).toFixed(4)};
        normal = normalize(normal + normalMatrix * vec3(g.x, 0., g.y) * 1.5 * (1. - th)); }`); // beirada gorda, de gota
  };
  return m;
}
export const streamMat = () => memo('sorv:fioM', () => new THREE.MeshPhysicalMaterial({ color: SAUCE, roughness: .2, clearcoat: .6, clearcoatRoughness: .12 }));
const DRY = -.12, WET = 1.3;
function syrupTop(n: number, uE: U<THREE.Vector2>, live: boolean, got?: Uint8Array): Top {
  const uP = { value: v2(WET) }, W = MK * n, px = got ? got.slice() : live ? new Uint8Array(W * MK) : null, wet = new Float32Array(live ? W * MK : 0), tex = px ? new THREE.DataTexture(px, W, MK, THREE.RedFormat) : dry(); let painted = false, last = -9;
  if (px) { tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true; }
  const coat = mesh(syrupGeo(n), syrupMat(n, uE, uP, tex)), obj = group(coat); coat.castShadow = false; coat.frustumCulled = false; if (px) obj.userData.free = () => tex.dispose();
  // fio caindo do bico; quando o dedo sai, a ponta de cima desce e ele acaba
  const uF = { value: new THREE.Vector4() }, fio = live ? mesh(share('fio', () => tidy(new THREE.CylinderGeometry(.034, .022, 1, 10, 5, true).translate(0, .5, 0))), streamMat().clone()) : null; let auto = false, low = 0;
  if (fio) {
    fio.castShadow = false; fio.frustumCulled = false; obj.add(fio); const fm = fio.material as THREE.MeshPhysicalMaterial; fm.customProgramCacheKey = () => 'sorv:fio';
    fm.onBeforeCompile = s => { s.uniforms.uF = uF; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uF;').replace('#include <begin_vertex>', `float yy = mix(uF.z, uF.w, position.y), sw = 1. + .16 * sin(yy * 14.); vec3 transformed = uF.w - uF.z < .01 ? vec3(0.) : vec3(uF.x + position.x * sw, yy, uF.y + position.z * sw);`); };
    fio.onBeforeRender = () => { if (!auto) uF.value.w = mix(NOZZLE, low, clamp((T - last - .05) / .16, 0, 1)); (fm as unknown as THREE.ShaderMaterial).uniformsNeedUpdate = true; };
  }
  const self: Top = {
    obj, nozzle: NOZZLE, setEaten() { /* o shader cuida */ }, got: () => px!.slice(),
    setTime(k) {
      k = clamp(k, 0, 1); obj.visible = k > 0; if (n < 2) uP.value.set(mix(DRY, WET, clamp((k - .1) / .88, 0, 1)), 0); else uP.value.set(mix(DRY, WET, clamp((k - .1) / .56, 0, 1)), mix(DRY, WET, clamp((k - .46) / .52, 0, 1)));
      if (painted && px) { wet.fill(0); px.fill(0); tex.needsUpdate = true; painted = false; }
      const x = n < 2 ? 0 : mix(-BX, BX, smoothstep(.4, .58, k)); low = under(x, 0, n); auto = true; uF.value.set(x, 0, mix(NOZZLE, low, clamp(k / .1, 0, 1)), mix(NOZZLE, low, clamp((k - .84) / .12, 0, 1)));
    },
    fill(k) { const p = mix(DRY, WET, clamp(k, 0, 1)), v = uP.value; v.set(Math.max(v.x, p), Math.max(v.y, p)); if (k > 0) obj.visible = true; },
    paint(x, z, dt) {
      if (!px) return 1; const c = cells(n), run = Math.min(1, dt * 26); let done = 0; obj.visible = painted = true; auto = false; last = T; low = under(x, z, n) - .03; uF.value.set(x, z, low, NOZZLE);
      for (let i = 0; i < wet.length; i++) {
        const k = c.kind[i]; if (!k) continue; let w = wet[i];
        if (w < 1) {
          if (k & 1) { const d = (c.x[i] - x) ** 2 + (c.z[i] - z) ** 2; if (d < BRUSH * BRUSH) w += dt * 9 * smoothstep(BRUSH, .14, Math.sqrt(d)); }
          if (k & 4) { const u = wet[c.up[i]]; if (u > w && u > .5) w += (u - w) * run; } // na ladeira, a calda desce de casa em casa
          wet[i] = w = Math.min(1, w); px[i] = w * 255;
        }
        if (w > .5 && (k & 3) === 3) done++;
      }
      tex.needsUpdate = true; return done / c.goal;
    },
  };
  if (got) uP.value.set(DRY, DRY); else self.setTime(1); return self; // `got`: só onde ela passou
}

// ---- cereja ----
const CH = .175;
export const cherryMat = () => memo('sorv:cerejaM', () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .3, clearcoat: .5, clearcoatRoughness: .15 }));
/** cereja com covinha e cabinho, centro na origem; `n` e `m` = anéis e lados */
export const cherryGeo = (n = 12, m = 22) => share('cereja' + (n === 12 ? '' : n), () => {
  const b = grid(n, m, (i, j) => { const t = i / n * PI, a = (j % m) / m * TAU, s = Math.sin(t), dip = .3 * Math.exp(-((t / .34) ** 2)), crease = 1 - .05 * Math.exp(-(((a - 1.2) / .35) ** 2)) * s; return { p: [Math.cos(a) * s * CH * 1.04 * crease, (Math.cos(t) - dip) * CH * .97, Math.sin(a) * s * CH * crease], uv: [0, 0] }; });
  const A = col('#a80f22'), B = col('#d42a30'), D = col('#5e0914'), S = col('#6f8a3a'), E = col('#7a5a34');
  paint(b, (x, y, z, _n, o) => { o.copy(A).lerp(B, clamp(noise3(x * 9 + 9, y * 9 + 9, z * 9 + 9) * 1.3 - .3, 0, 1)); o.lerp(D, .8 * smoothstep(.055, .01, Math.hypot(x, z)) * (y > 0 ? 1 : 0)); });
  const c = tube([[0, CH * .6, 0], [.008, .2, 0], [.045, .33, -.02], [.125, .43, -.05]], t => .0125 + .011 * smoothstep(.82, 1, t), n === 12 ? 9 : 6, n === 12 ? 6 : 5); paint(c, (_x, y, _z, _n, o) => { o.copy(S).lerp(E, smoothstep(.25, .43, y)); });
  const tip = paint(ball(.0235, 6, 5).translate(.125, .43, -.05), (_x, _y, _z, _n, o) => { o.copy(E); }); return tidy(mergeGeometries([b, c, tip])!);
});
function cherryTop(n: number): Top {
  const c = mesh(cherryGeo(), cherryMat()), at: Vec = n < 2 ? [.02, .87 + R + .135, .03] : [0, 1.37, .04]; c.position.set(...at); let now = 0;
  const setTime = (k: number) => {
    k = now = clamp(k, 0, 1); c.visible = k > 0; const f = clamp(k / .55, 0, 1), b = clamp((k - .55) / .45, 0, 1), w = Math.sin(b * PI * 3) * (1 - b) ** 2; // cai, quica de leve e balança até parar
    c.position.y = at[1] + 1.2 * (1 - f * f) + Math.abs(Math.sin(b * PI * 2)) * (1 - b) * .09 - .015 * smoothstep(.5, 1, b); c.rotation.set(.16 + w * .25, .3, -.12 + w * .4 + (1 - f) * .5);
  };
  setTime(1); return { obj: group(c), nozzle: NOZZLE, setTime, paint: () => 0, got: () => new Uint8Array(0), fill(k) { if (k > now) setTime(k); }, setEaten(k) { c.visible = k < .05; } }; // vai inteira, na primeira colherada
}

export const topping = (id: SweetId, n: number, uE: U<THREE.Vector2>, live: boolean, got?: Uint8Array): Top => id === 'sprinkles' ? sprinkleTop(n, uE, live, got) : id === 'syrup' ? syrupTop(n, uE, live, got) : cherryTop(n);
export const makeTopping = (id: SweetId, n: number): ToppingObj => topping(id, n < 2 ? 1 : 2, { value: new THREE.Vector2() }, true);

// ---- taça pronta ----
export function makeIceCream(flavors: FlavorId[], sweets: SweetId[], got?: Got): { obj: THREE.Group; setEaten(k: number): void } {
  const l = flavors.slice(0, 2), n = l.length, uE = { value: new THREE.Vector2() }, us = l.map(() => ({ value: 0 })), food = group();
  const balls = l.map((f, i) => { const o = mesh(ballGeo(), creamMat(f, us[i], ballAt(i, n))); o.position.set(...ballAt(i, n)); food.add(o); return o; }), tops = n ? sweets.map(s => { const t = topping(s, n, uE, false, got?.(s)); food.add(t.obj); return t; }) : [];
  return { obj: group(makeCup(), food), setEaten(k) {
    k = clamp(k, 0, 1); food.visible = k < 1; if (n < 2) uE.value.set(clamp((k - .06) / .93, 0, 1), 0); else uE.value.set(clamp((k - .06) / .56, 0, 1), clamp((k - .42) / .57, 0, 1));
    for (let i = 0; i < n; i++) { const e = us[i].value = i ? uE.value.y : uE.value.x; balls[i].visible = e < 1; balls[i].castShadow = e < .3; } for (const t of tops) t.setEaten(k);
  } };
}

// ---- pote ----
const digGLSL = `uniform float uD;
  // quanto a colher afundou o creme em p: calha arredondada, com a beirada empurrada para cima
  float dug(vec2 p) { float x1 = mix(${DIG0.toFixed(2)}, ${DIG1.toFixed(2)}, uD), x = clamp(p.x, ${DIG0.toFixed(2)}, x1), d = length(vec2(p.x - x, p.y - ${DIGZ.toFixed(2)} - .05 * sin(p.x * 6.)));
    float dp = smoothstep(0., .16, uD) * smoothstep(${(DIG0 - .3).toFixed(2)}, ${(DIG0 + .3).toFixed(2)}, p.x), q = clamp(d / .235, 0., 1.);
    return dp * (-.25 * (1. - q * q) * (1. - q * q * .3) + .045 * exp(-pow((d - .265) / .05, 2.)) * smoothstep(-.3, .2, p.x)); }`;
const tubTop = () => share('poteCreme', () => grid(16, 48, (i, j) => { const q = i / 16, a = (j % 48) / 48 * TAU, r = q * .652, x = Math.cos(a) * r, z = Math.sin(a) * r; return { p: [x, .425 + .065 * (1 - q * q) + (noise3(x * 4 + 9, z * 4 + 9, 2) - .5) * .05 * (1 - q ** 6) + ridge(x * 1.5, .7, z * 1.5) * .035 * (1 - q ** 8), z], uv: [.5 + x * .62, .5 - z * .62] }; }));
export function makeTub(id: FlavorId): { obj: THREE.Group; dig(k: number): void } {
  const uD = { value: 0 }, m = creamMat(id, NO_BITE), base = m.onBeforeCompile; m.customProgramCacheKey = () => 'sorv:pote';
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r); s.uniforms.uD = uD;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${digGLSL}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nif (uD > 0.) transformed.y += dug(position.xz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${digGLSL}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (uD > 0.) { vec2 p = vO.xz; float h = dug(p); const float e = .01; vec2 g = vec2(dug(p + vec2(e, 0.)) - h, dug(p + vec2(0., e)) - h) / e; float in_ = smoothstep(-.01, -.06, h);
        g.y += in_ * .3 * sin((p.y + .05 * sin(p.x * 6.)) * 105. + sin(p.x * 9.) * .8); normal = normalize(normal - normalMatrix * vec3(g.x, 0., g.y)); diffuseColor.rgb *= 1. - .16 * smoothstep(0., .22, -h); }`);
  };
  const box = cached('sorvPote' + id, () => {
    const D = id === 'vanilla' ? '#e6bd62' : id === 'chocolate' ? '#7b4a30' : '#dd7685', card = memo('sorv:papel', () => { const q = mat.paint('#ffffff', .72).clone(); q.vertexColors = true; return q; });
    return group(contact(.68, .68, .6), mesh(glazed([[0, 0], [.6, 0], [.625, .015], [.637, .1, D], [.667, .3, WHITE], [.688, .43], [.715, .435], [.728, .455], [.728, .49], [.71, .505], [.685, .495], [.672, .46], [.66, .4]], 44, 7), card));
  });
  return { obj: group(box, mesh(tubTop(), m)), dig(k) { uD.value = clamp(k, 0, 1); } };
}

// ---- boleador ----
export function makeScooper(): THREE.Group {
  return cached('boleador', () => {
    const steel = memo('sorv:aco', () => { const m = mat.steel('#c9cccc', .34).clone(); m.side = THREE.DoubleSide; return m; }), arc: number[][] = [], O = .605, I = .588, DY = -.03;
    for (let i = 0; i <= 9; i++) { const a = -PI / 2 + i / 9 * (PI / 2 - .06); arc.push([Math.cos(a) * O, Math.sin(a) * O]); } arc.push([O + .012, -.02], [O + .008, 0], [I, 0]); for (let i = 9; i >= 0; i--) { const a = -PI / 2 + i / 9 * (PI / 2 - .06); arc.push([Math.cos(a) * I, Math.sin(a) * I]); }
    const shell = tidy(lathe(arc, 36)).translate(0, DY, 0); weldNormals(shell);
    // cabo: sobe para trás e para a direita
    const h = new THREE.Vector3(.75, .5, -.6).normalize(), q = new THREE.Quaternion().setFromUnitVectors(UP, h), o = new THREE.Vector3(.78, 0, -.62).normalize().multiplyScalar(O), put = (g: Geo, t: number, up = 0) => { g.deleteAttribute('uv1'); return g.applyQuaternion(q).translate(o.x + h.x * t, -.06 + h.y * t + up, o.z + h.z * t); };
    const neck = put(tidy(lathe([[0, -.06], [.075, -.05], [.06, .1], [.055, .5], [0, .5]], 12)), 0), ring = put(tidy(lathe([[.05, .4], [.1, .4], [.108, .43], [.1, .47], [.05, .47]], 18)), 0), lever = put(tidy(capsule(.032, .34, 8)).scale(1.5, 1, .8), .3, .13);
    const grip = put(tidy(lathe([[0, .46], [.085, .46], [.1, .5], [.105, .62], [.12, .8], [.118, 1.0], [.105, 1.2], [.112, 1.36], [.1, 1.45], [.06, 1.49], [0, 1.5]], 18)), 0);
    return group(mesh(mergeGeometries([shell, neck, ring, lever])!, steel), mesh(grip, mat.enamel('#4a9184')));
  });
}

// ---- de onde vêm as coberturas ----
const jarTex = () => drawTex('sorv:granulado', 512, 256, (g, w, h) => {
  g.fillStyle = '#c98a5a'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; const r = rng(5);
  for (let i = 0; i < 900; i++) { const x = r() * w, y = r() * h, a = r() * PI, dx = Math.cos(a) * 11, dy = Math.sin(a) * 11; for (const o of [-w, 0, w]) { if (x + o < -30 || x + o > w + 30) continue; for (const [c, l, s] of [['rgba(70,30,20,.35)', 12, 2], [CANDY[i % CANDY.length], 9, 0]] as const) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(x + o - dx, y - dy + s); g.lineTo(x + o + dx, y + dy + s); g.stroke(); } } }
});
const heap = (): Sprinkles => memo('sorv:montinho', () => {
  const r = rng(4), n = 84, m: number[] = [], c: number[] = [], k = new THREE.Color();
  for (let i = 0; i < n; i++) { const q = Math.sqrt((i + .5) / n) * .325, a = i * 2.39996 + r() * .4; P3.set(Math.cos(a) * q, .5 + .09 * (1 - (q / .33) ** 2) + r() * .022, Math.sin(a) * q); N3.set(P3.x * .5, 1, P3.z * .5).normalize(); lay(r() * TAU, (r() - .5) * .9).toArray(m, m.length); k.set(CANDY[Math.floor(r() * 7)]).toArray(c, c.length); }
  const g = sprinkleGeo(); g.userData.shared = true; return { g, mtx: new THREE.InstancedBufferAttribute(new Float32Array(m), 16), color: new THREE.InstancedBufferAttribute(new Float32Array(c), 3), n };
});
export function makeSweet(id: SweetId): THREE.Group {
  if (id === 'sprinkles') {
    const o = cached('sorvVidrinho', () => {
      const fill = new THREE.MeshStandardMaterial({ map: jarTex(), roughness: .55 }), glass = new THREE.MeshPhysicalMaterial({ color: '#dfeeea', roughness: .12, transparent: true, opacity: .26, depthWrite: false, clearcoat: 1, clearcoatRoughness: .08 });
      const core = tidy(lathe([[.33, .05], [.355, .09], [.355, .5], [.22, .555], [0, .58]], 30)); weldNormals(core); const shell = tidy(lathe([[0, .012], [.35, .012], [.385, .05], [.39, .1], [.39, .52], [.37, .58], [.37, .66]], 32)); weldNormals(shell);
      const v = mesh(shell, glass), rim = mesh(tidy(new THREE.TorusGeometry(.372, .026, 8, 34).rotateX(PI / 2)), mat.ceramic(TEAL, .4), [0, .665, 0]); v.castShadow = v.receiveShadow = false; v.renderOrder = 2; return group(contact(.4, .4, .6), mesh(core, fill), v, rim);
    }), h = heap(); o.add(instanced(h.g, memo('sorv:montinhoM', () => new THREE.MeshStandardMaterial({ roughness: .5 })), h)); return o;
  }
  if (id === 'syrup') return cached('sorvJarrinha', () => {
    // bico: puxa a boca para -x
    const lip = (v: THREE.Vector3) => { const k = smoothstep(.42, .7, v.y), a = Math.atan2(v.z, -v.x), w = Math.exp(-((a / .42) ** 2)) * k; v.x -= w * .12; v.y += w * .035; v.z *= 1 - w * .25; };
    const g = glazed([[0, .02], [.24, .02, RAW], [.26, 0], [.3, 0], [.33, .04, WHITE], [.38, .16], [.385, .26, TEAL], [.375, .34, WHITE], [.325, .5], [.31, .58], [.33, .67], [.322, .69], [.3, .68], [.283, .58], [.3, .48], [.3, .4]], 36, 9, lip);
    const handle = paint(tidy(tube([[.31, .56, 0], [.45, .6, 0], [.545, .5, 0], [.52, .32, 0], [.37, .2, 0]], .04, 18, 8)), (_x, _y, _z, _n, o) => { o.set(WHITE); });
    const pool = tidy(lathe([[.312, .515], [.2, .52], [0, .52]], 28)); weldNormals(pool);
    // calda que escorreu do bico
    const drip = [ball(.07, 12, 8).scale(1.25, .45, .9).translate(-.4, .7, 0), tube([[-.33, .67, 0], [-.42, .705, 0], [-.452, .66, .0], [-.395, .57, .0], [-.362, .46, .0]], t => .03 + .016 * smoothstep(.7, 1, t), 14, 8), ball(.05, 10, 8).scale(.8, 1.15, 1).translate(-.36, .45, 0)].map(q => tidy(q));
    return group(contact(.36, .36, .6), mesh(mergeGeometries([g, handle])!, china()), mesh(mergeGeometries([pool, ...drip])!, streamMat()));
  });
  return cached('sorvCerejas', () => {
    const l = ([[0, .3, .02, 0, .1], [.2, .21, .14, 2.4, .25], [-.2, .21, .13, 1, -.3], [-.13, .22, -.17, 4, .2], [.15, .22, -.17, 5.2, -.2]] as const).map(([x, y, z, a, t]) => cherryGeo().clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(t, a, t)), ONE)));
    return group(makeBowl(.47, .27, '#dcd0bc'), mesh(mergeGeometries(l)!, cherryMat()));
  });
}
