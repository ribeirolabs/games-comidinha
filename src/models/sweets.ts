import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T } from '../core/engine';
import { contact, mat } from '../core/materials';
import { ball, lathe, paint, tube, wobble } from '../core/shapes';
import { colorTex, drawTex, hex, memo, mixRGB, normalTex } from '../core/textures';
import { clamp, fbm, group, mesh, mix, noise3, PI, rng, smoothstep } from '../core/util';
import { CANDY, cherryGeo, cherryMat, china, glazed, makeBall, SAUCE, sprinkleGeo, streamMat, type Got, type ToppingObj, type Vec } from './icecream';
import { cached, cbox, coin, tidy, weldNormals } from './leve';
import { makeBowl } from './props';
import type { FlavorId, FrostId, SweetId } from './types';

/**
 * Bolo e milk-shake. O bolo e o chantilly são "superfícies" (distância s do centro, ângulo a): cobertura, calda, granulado e cereja
 * são moldados nelas pelas mesmas funções. Tudo que se mexe é número no shader ou máscara reaproveitada: nada é criado durante o jogo.
 */
type Geo = THREE.BufferGeometry;
type U<V> = { value: V };
export interface PourObj { obj: THREE.Group; setPour(k: number): void }
export interface CakePanObj { obj: THREE.Group; setFill(k: number): void; setDone(v: number): void }
export interface CakeObj { obj: THREE.Group; setFrost(id: FrostId): void; paint(x: number, z: number, dt: number): number; fill(k: number): void; got(): Uint8Array; /** onde há creme, para o enfeite assentar no bolo onde falta */ cream: THREE.Texture; top: number }
export interface EatObj { obj: THREE.Group; setEaten(k: number): void }
export interface BlenderObj { obj: THREE.Group; jug: THREE.Group; setBall(f: FlavorId, k: number): void; setMilk(k: number): void; setMix(k: number): void; setLevel(k: number): void; setPour(k: number): void; setPress(k: number): void; lid: THREE.Object3D; button: Vec }
export interface GlassObj { obj: THREE.Group; setFill(f: FlavorId, k: number): void; setWhip(k: number): void; setStraw(k: number): void; /** onde o canudo começa a descer (k = 0), no espaço do copo, e a inclinação dele */ strawAt: Vec; tilt: Vec }
const TAU = PI * 2;
const share = (key: string, make: () => Geo) => memo('doce:g:' + key, () => { const g = make(); g.userData.shared = true; return g; });
const col = (c: string) => new THREE.Color(c), v2 = (k: number) => new THREE.Vector2(k, k), frac = (v: number) => v - Math.floor(v);
const quiet = <M extends THREE.Mesh>(o: M, order = 0): M => { o.castShadow = false; o.receiveShadow = true; o.userData.noShadow = true; o.renderOrder = order; o.frustumCulled = false; return o; };
const touch = (o: THREE.Mesh) => { (o.material as THREE.ShaderMaterial).uniformsNeedUpdate = true; };
const NOISE = `float hh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float tn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

// ---- medidas que o jogo usa ----
export const CAKE_TOP = .9, GLASS_TOP = 2.3;
/** de onde caem a massa (espaço da forma) e o leite (espaço do liquidificador) */
export const BATTER_FROM: Vec = [0, 1.7, 0], MILK_FROM: Vec = [.27, 2.6, .19];
/** bico da leiteira (espaço dela) e do copo do liquidificador (espaço do jug) */
export const MILK_LIP: Vec = [-.5, 1.04, 0], BLENDER_LIP: Vec = [-.72, 1.29, 0];

// ---- superfícies ----
/** `keep` corta o que tem chave maior que ele: no bolo a chave é a fatia, no chantilly é a altura */
interface Surf { key: string; su: number; smax: number; rows: number[]; cols: number; pos(s: number, a: number, o: THREE.Vector3): THREE.Vector3; kOf(s: number, a: number): number; reach(s: number): boolean; slope: number }
const V = Array.from({ length: 6 }, () => new THREE.Vector3());
/** ponto e normal */
const at = (f: Surf, s: number, a: number, p: THREE.Vector3, n: THREE.Vector3) => { const e = .02; s = Math.max(s, .004); f.pos(Math.min(s + e, f.smax), a, V[0]).sub(f.pos(Math.max(s - e, .001), a, V[1])); f.pos(s, a + e, V[2]).sub(f.pos(s, a - e, V[3])); n.crossVectors(V[2], V[0]).normalize(); f.pos(s, a, p); };
/** malha da superfície, coluna por coluna (as fatias ficam em faixas seguidas do índice). `lift` afasta da base. */
const surfGeo = (f: Surf, key: string, lift?: (s: number, a: number) => number) => share(f.key + key, () => {
  const P: number[] = [], X: number[] = [], K: number[] = [], I: number[] = [], R = f.rows.length, p = V[4], n = V[5];
  for (let j = 0; j <= f.cols; j++) for (let i = 0; i < R; i++) { const s = f.rows[i], a = A0 + (j % f.cols) / f.cols * TAU; if (lift) { at(f, s, a, p, n); if (s < .01) n.set(0, 1, 0); p.addScaledVector(n, lift(s, a)); } else f.pos(s, a, p); P.push(p.x, p.y, p.z); X.push(.5 + Math.cos(a) * s / f.su / 2, .5 + Math.sin(a) * s / f.su / 2); K.push(f === cakeS ? j / f.cols : f.kOf(s, a)); }
  for (let j = 0; j < f.cols; j++) for (let i = 0; i < R - 1; i++) { const a = j * R + i, b = a + R; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(X, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); tidy(g); weldNormals(g); return g;
});

// ---- bolo: forma ----
const SLICES = 8, A0 = 1.78; // a primeira fatia que some fica de frente para a câmera
const CR = 1.02, prof = memo('doce:perfil', () => { // meia silhueta: topo abaulado, quina redonda, lado um pouco afunilado
  const p: [number, number][] = []; for (let i = 0; i <= 10; i++) { const r = i / 10 * .9; p.push([r, .8 - .06 * (r / .9) ** 2.4]); } for (let i = 1; i <= 5; i++) { const t = PI / 2 * (1 - i / 5); p.push([.9 + .12 * Math.cos(t), .62 + .12 * Math.sin(t)]); } p.push([1.005, .3], [.985, .05], [.955, 0]);
  const l = [0]; for (let i = 1; i < p.length; i++) l.push(l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { p, l };
});
const SMAX = prof.l[prof.l.length - 1], EDGE = prof.l[13], TOP_END = prof.l[10];
const cakeAt = (s: number): [number, number] => { const { p, l } = prof; let i = 1; while (i < l.length - 1 && l[i] < s) i++; const k = clamp((s - l[i - 1]) / (l[i] - l[i - 1]), 0, 1); return [mix(p[i - 1][0], p[i][0], k), mix(p[i - 1][1], p[i][1], k)]; };
const cakeS: Surf = {
  key: 'bolo', su: 1.8, smax: SMAX, cols: 64, rows: [0, .15, .31, .47, .63, .79, .91, .98, 1.05, 1.13, 1.22, 1.31, 1.4, 1.49, 1.58, 1.67, SMAX], slope: .9,
  pos(s, a, o) { const [r, y] = cakeAt(s), c = Math.cos(a), n = Math.sin(a), k = 1 + (fbm(c * r * 1.6 + 9, y * 1.6 + 9, n * r * 1.6 + 9, 2) - .5) * .05; return o.set(c * r * k, y * (1 + (noise3(c * r * 2.2 + 30, 4, n * r * 2.2 + 30) - .5) * .07 * smoothstep(.2, .6, y)), n * r * k); },
  kOf: (_s, a) => frac((a - A0) / TAU), reach: s => s < EDGE,
};

// ---- bolo: massa, casquinha e miolo ----
/** furinhos redondos espalhados: 1 no fundo do furo, 0 fora */
const holes = (x: number, y: number, z: number, f: number, r0: number, r1: number) => { const X = Math.floor(x * f), Y = Math.floor(y * f), Z = Math.floor(z * f); let m = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = z ? -1 : 0; k <= (z ? 1 : 0); k++) { const a = X + i, b = Y + j, c = Z + k, h = (s: number) => noise3(a * 3 + s * 71 + 500, b * 5 + s * 13 + 500, c * 7 + s * 31 + 500), e = mix(r0, r1, h(4) ** 2), d = Math.hypot(x * f - a - h(1), (y * f - b - h(2)) * 1.25, z ? z * f - c - h(3) : 0) / e; if (d < 1) m = Math.max(m, 1 - d * d); } return m; };
const crust = () => colorTex('doce:casca', 512, 512, (u, v) => {
  const x = (u * 2 - 1) * 1.8, y = (v * 2 - 1) * 1.8, s = Math.hypot(x, y), q = Math.min(1, 1.05 / Math.max(s, .01)), X = x * (s > 1.05 ? q : 1), Y = y * (s > 1.05 ? q : 1), Z = Math.max(0, s - 1.05); // no lado, o desenho corre reto para baixo
  const m = fbm(X * 2.4 + 9, Y * 2.4 + 9, Z * 2.4 + 9, 3), g = fbm(X * 11 + 9, Y * 11 + 9, Z * 11 + 9, 3), f = noise3(X * 46 + 90, Y * 46 + 90, Z * 46 + 9), side = smoothstep(.98, 1.12, s);
  let p = mixRGB(hex('#cf8f48'), hex('#ad6a30'), smoothstep(.3, .7, m * .7 + g * .3)); p = mixRGB(p, hex('#e2b06a'), smoothstep(.56, .8, g) * .45);
  let q2 = mixRGB(hex('#e9b566'), hex('#cf8c42'), smoothstep(.35, .7, g * .6 + m * .4)); q2 = mixRGB(q2, hex('#f8dc98'), smoothstep(.5, .66, fbm(X * 7 + 40, Y * 7 + 40, Z * 7 + 40, 3)) * .8); // no lado o miolo aparece entre a casquinha
  q2 = mixRGB(q2, hex('#a8642c'), .55 * smoothstep(1.55, 1.72, s)); p = mixRGB(p, hex('#a35a24'), .4 * smoothstep(.75, .96, s)); p = mixRGB(p, q2, side);
  return mixRGB(p, hex('#8d5322'), Math.min(1, holes(X + 3, Y + 3, Z + .01, 15, .1, .42) * 1.4) * mix(.35, .6, side) + f * .06);
});
const crustN = () => normalTex('doce:casca', 512, 512, 2.6, (u, v) => { const x = (u * 2 - 1) * 1.8, y = (v * 2 - 1) * 1.8, s = Math.hypot(x, y), q = s > 1.05 ? 1.05 / s : 1, X = x * q, Y = y * q, Z = Math.max(0, s - 1.05); return fbm(X * 3 + 9, Y * 3 + 9, Z * 3 + 9, 2) * .9 + fbm(X * 24 + 9, Y * 24 + 9, Z * 24 + 9, 2) * .3 - holes(X + 3, Y + 3, Z + .01, 15, .1, .42) * .5; });
/** miolo cortado: u = raio, v = altura; a casquinha acompanha a beirada. O canto direito é branco (usado pela cobertura cortada). */
const FU = 1.2, FV = .95;
const crumb = () => colorTex('doce:miolo', 512, 384, (u, v) => {
  const r = u * FU, y = (1 - v) * FV; if (r > 1.1) return [255, 255, 255]; const a = fbm(r * 5 + 9, y * 6 + 9, 3, 3), f = fbm(r * 26 + 9, y * 30 + 9, 5, 2), g = holes(r + 2, y + 2, 0, 11, .08, .4), h = holes(r + 7, y + 5, 0, 26, .12, .45);
  let p = mixRGB(hex('#f7dc95'), hex('#fcebb9'), smoothstep(.35, .65, a * .5 + f * .5)); p = mixRGB(p, hex('#dfb05c'), Math.min(1, g * 1.3 + h * .6) * .62);
  const d = Math.min(r < .9 ? .8 - .06 * (r / .9) ** 2.4 - y : .74 - y + .1, (y > .62 && r > .9 ? .12 - Math.hypot(r - .9, y - .62) : mix(.96, 1.015, clamp(y / .4, 0, 1)) - r), y + .02) + (f - .5) * .03; // distância até a casca
  return mixRGB(p, hex('#b9712f'), smoothstep(.062, .02, d));
});
const RAW = '#ffd992';
/** uV: 0 = massa crua, 1 = assado, 2 = queimado */
function baked(map: THREE.Texture, uV: U<number>, key: string, extra?: (s: THREE.WebGLProgramParametersWithUniforms) => void, nm?: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: .86, ...(nm && { normalMap: nm, normalScale: v2(.7) }) }); m.customProgramCacheKey = () => 'doce:assado' + key;
  m.onBeforeCompile = s => {
    s.uniforms.uV = uV; s.uniforms.uRaw = { value: col(RAW) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; uniform float uV; uniform vec3 uRaw; float wet; ${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float sk = ${key === 'miolo' ? 'step(vMapUv.x, .93)' : '1.'}; // a cobertura cortada não assa
        wet = 1. - smoothstep(0., .95, uV + .25 * (tn(vO * 3.) - .5) * step(.02, uV)); wet *= sk; float bu = smoothstep(1.05, 1.9, uV + .4 * (tn(vO * 4.) - .5)), lu = dot(diffuseColor.rgb, vec3(.3, .6, .1));
        diffuseColor.rgb = mix(diffuseColor.rgb, uRaw * (.94 + .12 * lu), wet); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .019, .015) * (.4 + 1.5 * lu), bu * .97 * sk);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .42, wet);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .07;'); extra?.(s);
  };
  return m;
}

// ---- campo da cobertura: distância à beirada, hora em que chega, marca da espátula ----
const smin = (a: number, b: number, k: number) => { const h = clamp(.5 + .5 * (b - a) / k, 0, 1); return mix(b, a, h) - k * h * (1 - h); };
interface Drip { a: number; l: number; w: number }
const drips = (seed: number, n: number, l0: number, l1: number, w0: number, w1: number): Drip[] => { const r = rng(seed); return Array.from({ length: n }, (_, i) => ({ a: (i + (r() - .5) * .45) / n * TAU, l: mix(l0, l1, i % 2 ? .55 + r() * .45 : r() * .5), w: mix(w0, w1, r()) })); };
/** capa com pingos: x,y na superfície aberta em disco */
const blob = (cap: number, l: Drip[], k: number) => (x: number, y: number) => { let s = Math.hypot(x, y) - cap; for (const f of l) { const c = Math.cos(f.a), e = Math.sin(f.a), t = clamp(x * c + y * e, cap * .5, f.l), w = f.w * mix(.86, 1.3, smoothstep(f.l - f.w * 2.5, f.l, t)) * Math.max(1, t / cap) ** .8; s = smin(s, Math.hypot(x - c * t, y - e * t) - w, k); } return s; };
/** traço da espátula: uma espiral larga, 0..1 (alto na crista) */
const swirl = (x: number, y: number) => { const q = Math.hypot(x, y), p = frac(q * 4.3 - Math.atan2(y, x) / TAU + (noise3(x * 2.2 + 9, y * 2.2 + 9, 3) - .5) * .5); return mix(.5, Math.pow(Math.sin(PI * Math.pow(p, .72)), .8), 1 - .75 * smoothstep(.95, 1.25, q)); };
const FT = .085, FLIFT = .012;
const capF = memo('doce:capa', () => blob(1.07, drips(5, 13, 1.14, 1.47, .085, .12), .12));
/** altura da cobertura pronta sobre o bolo */
const frostH = (s: number, a: number) => { const x = Math.cos(a) * s, y = Math.sin(a) * s; return FLIFT + FT * smoothstep(0, .2, -capF(x, y)) * (.72 + .5 * swirl(x, y)); };
interface Style { key: string; surf: Surf; f(x: number, y: number): number; hour(x: number, y: number): number; k: number; w: number; thick: number; geo(): Geo; brush: number; speed: number; goalS: number }
/** fio de calda no bolo: vai e volta, passando um pouco da beirada */
const zig = memo('doce:zigue', () => { const l: number[][] = [], n = 132; for (let i = 0; i <= n; i++) { const t = i / n, x = mix(-1.0, 1.0, t), q = t * 8.5, z = Math.sin((Math.abs(frac(q / 2) * 2 - 1) * 2 - 1) * PI / 2 * .97) * Math.sqrt(1.34 ** 2 - x * x) * (.86 + .14 * noise3(q * .5, 7)); l.push([x + .04 * Math.sin(t * 40), z, t]); } return l; });
const last = [9, 9, 9, 0]; // o mesmo ponto é pedido duas vezes seguidas
/** quanto o enfeite desce onde não há creme */
const sinkAt = (x: number, y: number) => FT * smoothstep(0, .2, -capF(x, y)) * (.72 + .5 * swirl(x, y));
const near = (x: number, y: number) => { if (last[0] === x && last[1] === y) return [last[2], last[3]]; let d = 9, h = 0; for (let i = 1; i < zig.length; i++) { const a = zig[i - 1], b = zig[i], X = b[0] - a[0], Y = b[1] - a[1], t = clamp(((x - a[0]) * X + (y - a[1]) * Y) / (X * X + Y * Y), 0, 1), q = Math.hypot(x - a[0] - X * t, y - a[1] - Y * t); if (q < d) { d = q; h = mix(a[2], b[2], t); } } last[0] = x; last[1] = y; last[2] = d; last[3] = h; return [d, h]; };
const WN = 1.0, whipF = memo('doce:caldaChantilly', () => blob(.24, drips(12, 7, .4, .8, .05, .068), .07));
/** milk-shake sem chantilly: o enfeite boia na bebida, e a calda faz um caracol */
const flatS: Surf = { key: 'raso', su: .5, smax: .47, cols: 38, rows: Array.from({ length: 15 }, (_, i) => i / 14 * .47), slope: 9, reach: () => true, kOf: s => clamp(1 - s, 0, 1), pos: (s, a, o) => o.set(Math.cos(a) * s, 1.605, Math.sin(a) * s) };
const curl = (x: number, y: number) => { const q = Math.hypot(x, y), P = .165, n = frac(q / P - Math.atan2(y, x) / TAU); return Math.max(Math.abs(n - .5) * P - .034 - .012 * noise3(x * 9 + 9, y * 9 + 9), q - .4); };
const style = (key: 'frost' | 'cakeSyrup' | 'whipSyrup' | 'flatSyrup'): Style => memo('doce:estilo' + key, () => key === 'frost'
  ? { key, surf: cakeS, f: capF, hour: (x, y) => Math.hypot(x, y) / 1.6, k: .12, w: .2, thick: FT, geo: () => surfGeo(cakeS, 'capa', () => FLIFT), brush: .64, speed: 12, goalS: 1.0 }
  : key === 'cakeSyrup' ? { key, surf: cakeS, f: (x, y) => near(x, y)[0] - .05 - .014 * noise3(x * 5 + 9, y * 5 + 9), hour: (x, y) => near(x, y)[1], k: .1, w: .05, thick: 0, geo: () => { const g = surfGeo(cakeS, 'fio', (s, a) => frostH(s, a) + .012 + .03 * Math.exp(-((s / .1) ** 2))); if (!g.attributes.aS) { const u = g.attributes.uv, k = cakeS.su * 2; g.setAttribute('aS', new THREE.Float32BufferAttribute(Array.from({ length: u.count }, (_, i) => sinkAt((u.getX(i) - .5) * k, (u.getY(i) - .5) * k)), 1)); } return g; }, brush: .72, speed: 12, goalS: 1.0 }
  : key === 'flatSyrup' ? { key, surf: flatS, f: curl, hour: (x, y) => Math.hypot(x, y) / .4, k: .02, w: .03, thick: .016, geo: () => surfGeo(flatS, 'calda', () => .004), brush: .42, speed: 9, goalS: .4 }
  : { key, surf: whipS, f: whipF, hour: (x, y) => Math.hypot(x, y) / .85, k: .05, w: .06, thick: .022, geo: () => surfGeo(whipS, 'calda', () => .014), brush: .3, speed: 10, goalS: .55 });
const FN = 160;
const field = (z: Style) => memo('doce:campo' + z.key, () => {
  const d = new Uint16Array(FN * FN * 4), h = THREE.DataUtils.toHalfFloat, S = z.surf.su;
  for (let j = 0, o = 0; j < FN; j++) for (let i = 0; i < FN; i++, o += 4) { const x = ((i + .5) / FN * 2 - 1) * S, y = ((j + .5) / FN * 2 - 1) * S; d[o] = h(z.f(x, y)); d[o + 1] = h(z.hour(x, y)); d[o + 2] = h(z.key === 'frost' ? swirl(x, y) : .5); d[o + 3] = 15360; }
  const t = new THREE.DataTexture(d, FN, FN, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
});
/** Casas da máscara: onde fica, de que casa a cobertura escorre, e o que ela é (1 = dedo alcança, 2 = conta para a nota, 4 = ladeira). */
const MK = 56;
interface Cells { x: Float32Array; z: Float32Array; up: Int32Array; kind: Uint8Array; goal: number }
const cells = (z: Style): Cells => memo('doce:casas' + z.key, () => {
  const N = MK * MK, S = z.surf.su, c: Cells = { x: new Float32Array(N), z: new Float32Array(N), up: new Int32Array(N), kind: new Uint8Array(N), goal: 0 }, p = new THREE.Vector3();
  for (let j = 0; j < MK; j++) for (let i = 0; i < MK; i++) {
    const o = j * MK + i, x = ((i + .5) / MK * 2 - 1) * S, y = ((j + .5) / MK * 2 - 1) * S, q = Math.hypot(x, y), d = z.f(x, y); if (d > .16 || q > z.surf.smax) continue; z.surf.pos(Math.max(q, .001), Math.atan2(y, x), p); c.x[o] = p.x; c.z[o] = p.z;
    c.up[o] = clamp(Math.round(j - y / q * 1.3), 0, MK - 1) * MK + clamp(Math.round(i - x / q * 1.3), 0, MK - 1); let k = z.surf.reach(q) ? 1 : 0; if (k && d < 0 && q < z.goalS) { k |= 2; c.goal++; } if (q > z.surf.slope) k |= 4; c.kind[o] = k;
  } return c;
});
const fullTex = () => memo('doce:cheia', () => { const t = new THREE.DataTexture(new Uint8Array(16).fill(255), 2, 2, THREE.RedFormat); t.needsUpdate = true; return t; });
const flatTex = () => memo('doce:seca', () => { const t = new THREE.DataTexture(new Uint8Array(4), 2, 2, THREE.RedFormat); t.needsUpdate = true; return t; });
/** relevo e tom da cobertura batida: espiral da espátula com riscos finos */
const frostTone = (u: number, v: number) => { const x = (u * 2 - 1) * 1.8, y = (v * 2 - 1) * 1.8, q = Math.hypot(x, y), a = Math.atan2(y, x), c = Math.cos(a), n = Math.sin(a), w = (noise3(x * 2.2 + 9, y * 2.2 + 9, 3) - .5) * .11, side = smoothstep(1.0, 1.25, q); return swirl(x, y) * .6 + (1 - side) * (noise3(c * 2.4 + 9, n * 2.4 + 9, (q + w) * 44 ) * .22) + fbm(x * 6 + 9, y * 6 + 9, 2, 3) * .25 + noise3(x * 30 + 90, y * 30 + 90, 1) * .05; };
const frostN = () => normalTex('doce:cobertura', 512, 512, 4.5, frostTone), frostC = () => colorTex('doce:cobertura', 256, 256, (u, v) => { const k = 196 + 59 * smoothstep(.2, .85, frostTone(u, v)); return [k, k, k]; });
const FROST: Record<FrostId, { c: string; r: number; e: number; cut: string }> = { pinkfrost: { c: '#f58ea6', r: .6, e: .1, cut: '#f7a3b5' }, chocofrost: { c: '#54392b', r: .5, e: .05, cut: '#62442f' }, whitefrost: { c: '#fff4e0', r: .62, e: .17, cut: '#fff3df' } };

interface Top extends ToppingObj { mat?: THREE.MeshPhysicalMaterial; tex?: THREE.DataTexture }
const NEVER = 1e6, DRY = -.13, WET = 1.35;
/** Fio caindo na vertical: xz, altura de baixo e de cima. */
export function stream(m: THREE.Material, r = .034) {
  const u: U<THREE.Vector4> = { value: new THREE.Vector4() }, k = m.clone(), o = quiet(mesh(share('fio' + r, () => tidy(new THREE.CylinderGeometry(r, r * .66, 1, 10, 7, true).translate(0, .5, 0))), k)); k.customProgramCacheKey = () => 'doce:fio'; o.visible = false;
  k.onBeforeCompile = s => { s.uniforms.uF = u; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uF;').replace('#include <begin_vertex>', 'float yy = mix(uF.z, uF.w, position.y), sw = 1. + .13 * sin(yy * 13.) + .5 * smoothstep(.14, 0., position.y); vec3 transformed = vec3(uF.x + position.x * sw, yy, uF.y + position.z * sw);'); };
  return { o, set(x: number, z: number, lo: number, hi: number) { o.visible = hi - lo > .01; u.value.set(x, z, lo, hi); touch(o); }, f: u.value };
}
/** Cobertura ou calda sobre uma superfície. `live` = pode ser pintada com o dedo. */
function coat(z: Style, m: THREE.MeshPhysicalMaterial, uKeep: U<number>, live: boolean, nozzle: number, under: (x: number, y: number) => number, flow: boolean, got?: Uint8Array, cream: THREE.Texture = fullTex()): Top {
  const uP = { value: got ? DRY : WET }, S = z.surf.su, px = got ? got.slice() : live ? new Uint8Array(MK * MK) : null, wet = new Float32Array(live ? MK * MK : 0), tex = px ? new THREE.DataTexture(px, MK, MK, THREE.RedFormat) : flatTex(); let painted = false, last = -9, low = 0, auto = false;
  if (px) { tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true; }
  const low0 = z.key === 'cakeSyrup';
  const fn = `uniform sampler2D tF, tM; uniform float uP, uKeep;
    float edge(vec2 uv) { vec2 f = texture2D(tF, uv).rg; float m = texture2D(tM, uv).r, b = max(-.2, min((f.y - uP) * 1.5, (.5 - m) * .4)), h = clamp(.5 + .5 * (f.x - b) / ${z.k.toFixed(3)}, 0., 1.); return mix(b, f.x, h) + ${z.k.toFixed(3)} * h * (1. - h); }
    float fat(float d) { return smoothstep(0., ${z.w.toFixed(3)}, -d); }`;
  m.customProgramCacheKey = () => 'doce:capa' + z.key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tF: { value: field(z) }, tM: { value: tex }, tB: { value: cream }, uP, uKeep });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${low0 ? 'attribute float aS; uniform sampler2D tB;' : ''} attribute float aK; varying float vK; varying vec2 vF; varying vec3 vN0; ${fn}`)
      .replace('#include <begin_vertex>', `vF = uv; vK = aK; vN0 = normal; vec3 transformed = position + normal * ${z.thick.toFixed(3)} * fat(edge(uv)) * (.72 + .5 * texture2D(tF, uv).b);${low0 ? ' transformed -= normal * aS * (1. - smoothstep(.3, .7, texture2D(tB, uv).r));' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vK; varying vec2 vF; varying vec3 vN0; uniform mat3 normalMatrix; float d0, h0; ${fn}`)
      .replace('#include <map_fragment>', `d0 = edge(vF); if (d0 > 0. || vK > uKeep) discard; h0 = fat(d0);\n#include <map_fragment>\n${flow ? 'diffuseColor.rgb = mix(vec3(.13, .04, .014), diffuseColor.rgb, h0);' : 'diffuseColor.rgb *= mix(.8, 1., h0);'}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { const float q = 1.5 / ${FN}.; vec2 g = vec2(fat(edge(vF + vec2(q, 0.))) - h0, fat(edge(vF + vec2(0., q))) - h0) * ${(Math.max(z.thick, .03) * 1.15 * FN / 1.5 / 2 / S).toFixed(3)}; // beirada gorda, de gota
          vec2 e = normalize(vF - .5 + 1e-5); vec3 n0 = normalize(vN0), et = vec3(-e.y, 0., e.x), er = normalize(cross(n0, et)); normal = normalize(normal - normalMatrix * (er * dot(g, e) + et * dot(g, vec2(-e.y, e.x)))); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * emissive.r;');
  };
  const o = quiet(mesh(z.geo(), m)), obj = group(o); if (px) obj.userData.free = () => tex.dispose();
  const fio = live && flow ? stream(streamMat(), z.surf === cakeS ? .034 : .024) : null; if (fio) { obj.add(fio.o); fio.o.onBeforeRender = () => { if (!auto) fio.f.w = mix(nozzle, low, clamp((T - last - .05) / .16, 0, 1)); touch(fio.o); }; }
  const self: Top = {
    obj, nozzle, mat: m, tex, got: () => px!.slice(),
    setTime(k) {
      k = clamp(k, 0, 1); obj.visible = k > 0; uP.value = mix(DRY, WET, clamp((k - .08) / .9, 0, 1)); touch(o); if (painted && px) { wet.fill(0); px.fill(0); tex.needsUpdate = true; painted = false; } auto = true;
      if (fio) { let x = 0, y = 0; if (z.key === 'cakeSyrup') { const q = zig[Math.round(clamp(uP.value, 0, 1) * (zig.length - 1))]; x = clamp(q[0], -1, 1); y = clamp(q[1], -.9, .9); } low = under(x, y); fio.set(x, y, mix(nozzle, low, clamp(k / .08, 0, 1)), mix(nozzle, low, clamp((k - .84) / .12, 0, 1))); }
    },
    fill(k) { uP.value = Math.max(uP.value, mix(DRY, WET, clamp(k, 0, 1))); touch(o); if (k > 0) obj.visible = true; },
    paint(x, y, dt) {
      if (!px) return 1; const c = cells(z), run = Math.min(1, dt * 24), B = z.brush; let done = 0; obj.visible = painted = true; auto = false; last = T; if (fio) { low = under(x, y) - .02; fio.set(x, y, low, nozzle); }
      for (let i = 0; i < wet.length; i++) {
        const k = c.kind[i]; if (!k) continue; let w = wet[i];
        if (w < 1) {
          if (k & 1) { const d = (c.x[i] - x) ** 2 + (c.z[i] - y) ** 2; if (d < B * B) w += dt * z.speed * smoothstep(B, B * .5, Math.sqrt(d)); }
          if (k & 4) { const u = wet[c.up[i]]; if (u > w && u > .5) w += (u - w) * run; } // na ladeira, desce de casa em casa
          wet[i] = w = Math.min(1, w); px[i] = w * 255;
        }
        if (k & 2 && w > .5) done++;
      }
      tex.needsUpdate = true; return done / c.goal;
    },
  };
  return self;
}
const frostMat = (id: FrostId) => { const f = FROST[id], m = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, map: frostC(), normalMap: frostN(), normalScale: v2(.8), color: f.c, roughness: f.r }); m.emissive.setRGB(f.e, 0, 0); return m; };
const sauceMat = () => { const m = new THREE.MeshPhysicalMaterial({ color: SAUCE, roughness: .24, clearcoat: .5, clearcoatRoughness: .16 }); m.emissive.setRGB(0, 0, 0); return m; };
const underCake = (x: number, z: number) => { const r = Math.hypot(x, z); return r < CR ? cakeAt(Math.min(r, .95))[1] + .1 : .03; };

// ---- granulado ----
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), N3 = new THREE.Vector3(), T3 = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), EU = new THREE.Euler(), LOOSE = 12;
interface Grains { g: Geo; mtx: THREE.InstancedBufferAttribute; color: THREE.InstancedBufferAttribute; n: number }
const grains = (f: Surf, n: number, s1: number, size: number, lift: (s: number, a: number) => number) => memo('doce:confeitos' + f.key, (): Grains => {
  const r = rng(8), m: number[] = [], c: number[] = [], w: number[] = [], sk: number[] = [], k = new THREE.Color(); SC.setScalar(size);
  for (let i = 0; i < n + LOOSE; i++) {
    let x = 0, z = 0, key = -1; const S0 = [.5, .5, 0]; if (i < n) { const s = s1 * ((i + .5) / n) ** (f === cakeS ? .52 : .6) + (r() - .5) * .07, a = i * 2.39996 + (r() - .5) * .5; at(f, Math.max(s, .01), a, P3, N3); P3.addScaledVector(N3, lift(s, a) + .02 * size); x = P3.x; z = P3.z; key = f.kOf(s, a); if (f === cakeS) { const X = Math.cos(a) * s, Y = Math.sin(a) * s; S0[0] += X / f.su / 2; S0[1] += Y / f.su / 2; S0[2] = sinkAt(X, Y); } } sk.push(...S0); if (i >= n) { P3.set(0, 0, 0); N3.set(r() - .5, r() - .5, r() - .5).normalize(); x = (r() - .5) * .25; z = (r() - .5) * .25; }
    const t = r() * TAU; T3.set(Math.cos(t), 0, Math.sin(t)); T3.addScaledVector(N3, -T3.dot(N3)).addScaledVector(N3, (r() - .5) * .5).normalize(); M4.compose(P3, Q.setFromUnitVectors(UP, T3), SC).toArray(m, m.length); k.set(CANDY[i % CANDY.length]).toArray(c, c.length); w.push(x, r(), z, key);
  }
  const g = sprinkleGeo(); g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(w), 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(sk), 3)); g.userData.shared = true; return { g, mtx: new THREE.InstancedBufferAttribute(new Float32Array(m), 16), color: new THREE.InstancedBufferAttribute(new Float32Array(c), 3), n: n + LOOSE };
});
/** aI: x, hora na chuva, z e chave da fatia (-1 = avulso, só no ar); aT: quando começou a cair e de onde */
function rain(s: Grains, uKeep: U<number>, live: boolean, nozzle: number, brush: number, under: (x: number, z: number) => number, got?: Uint8Array, cream: THREE.Texture = fullTex()): Top {
  const u = { uT: { value: 1 }, uNow: { value: 0 }, uHand: { value: new THREE.Vector4() }, uKeep, tB: { value: cream } }, k = s.n - LOOSE, w = (s.g.attributes.aI as THREE.BufferAttribute).array; let g = s.g, start: THREE.InstancedBufferAttribute | null = null, count = 0, last = -9; const N = nozzle.toFixed(2);
  if (live || got) { g = new THREE.BufferGeometry(); for (const a of Object.keys(s.g.attributes)) g.setAttribute(a, s.g.attributes[a]); g.setIndex(s.g.index); start = new THREE.InstancedBufferAttribute(new Float32Array(s.n * 3).fill(NEVER), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aT', start); g.userData.shared = true; }
  const m = new THREE.MeshStandardMaterial({ roughness: .5 }); m.customProgramCacheKey = () => 'doce:confeito' + N;
  m.onBeforeCompile = q => {
    Object.assign(q.uniforms, u); q.vertexShader = q.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aI; attribute vec3 aT, aS; uniform sampler2D tB; uniform float uT, uNow, uKeep; uniform vec4 uHand; vec4 iw;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float a = clamp((uNow - aT.x) / .3, 0., 1.), b = clamp((uT - aI.y * .72) / .28, 0., 1.), t = max(a, b); vec4 iq = instanceMatrix * vec4(0., 0., 0., 1.); vec3 from = vec3(b >= a ? iq.xz : aT.yz, ${N}).xzy, off = (from - iq.xyz) * vec3(1. - t, 1. - t * t, 1. - t);
        if (aI.w < 0.) { t = fract(uNow * 3.2 + aI.y); off = vec3(uHand.x + aI.x * (.3 + t), mix(${N}, uHand.z, t * t), uHand.y + aI.z * (.3 + t)); if (uHand.w < .5) t = 0.; } else if (aI.w > uKeep) t = 0.;
        if (t <= 0.) transformed = vec3(0.);`)
      .replace('#include <project_vertex>', 'iw = instanceMatrix * vec4(transformed, 1.); iw.xyz += off; iw.y -= aS.z * (1. - smoothstep(.3, .7, texture2D(tB, aS.xy).r)); vec4 mvPosition = modelViewMatrix * iw; gl_Position = projectionMatrix * mvPosition;').replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * iw;');
  };
  const o = new THREE.InstancedMesh(g, m, 0), obj = group(quiet(o)), wait = new Float32Array(live ? k : 0); o.instanceMatrix = s.mtx; o.instanceColor = s.color; o.count = live ? s.n : k; o.onBeforeRender = () => { u.uNow.value = T; if (T - last > .1) u.uHand.value.w = 0; touch(o); };
  if (got && start) { u.uT.value = 0; for (let i = 0; i < k; i++) if (got[i]) start.array[i * 3] = -9; } // só os que ela pôs
  return {
    obj, nozzle, got: () => Uint8Array.from({ length: k }, (_, i) => start && start.array[i * 3] < NEVER ? 1 : 0), fill(q) { u.uT.value = Math.max(u.uT.value, clamp(q, 0, 1)); if (q > 0) obj.visible = true; },
    setTime(q) { u.uT.value = clamp(q, 0, 1); obj.visible = q > 0; if (start) { start.array.fill(NEVER); start.needsUpdate = true; } wait.fill(0); count = 0; last = -9; },
    paint(x, z, dt) {
      if (!start) return 1; obj.visible = true; last = T; u.uHand.value.set(x, z, under(x, z), 1); let hit = false;
      for (let i = 0; i < k; i++) { // cada confeito perto do dedo espera um pouquinho, para chover e não despencar
        if (start.array[i * 3] < NEVER) continue; const h = w[i * 4 + 1], d = Math.hypot(w[i * 4] - x, w[i * 4 + 2] - z); if (d > brush) continue;
        wait[i] += dt * (1.3 - d / brush * .6); if (wait[i] < h * .22) continue; start.array[i * 3] = T; start.array[i * 3 + 1] = x + (h - .5) * .2; start.array[i * 3 + 2] = z + (h * 7 % 1 - .5) * .2; count++; hit = true;
      }
      if (hit) start.needsUpdate = true; return count / k;
    },
  };
}

// ---- cerejas ----
/** at: x, y, z, giro, chave; caem uma depois da outra e quicam de leve */
function cherries(l: number[][], uKeep: U<number>, nozzle: number, size: number, cream?: THREE.Texture): Top {
  const px = (cream as THREE.DataTexture | undefined)?.image.data as Uint8Array | undefined, sink = l.map(([x, , z]) => { const c = (v: number) => clamp(Math.floor((v / cakeS.su + 1) / 2 * MK), 0, MK - 1); return () => px && px[c(z) * MK + c(x)] < 128 ? FT : 0; });
  const o = new THREE.InstancedMesh(l.length > 1 ? cherryGeo(8, 14) : cherryGeo(), cherryMat(), l.length), n = l.length; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; let now = 1, seen = 1;
  const put = () => { for (let i = 0; i < n; i++) {
    const [x, y, z, a, key] = l[i], q = clamp((now - (i / n) * .55) / (n > 1 ? .45 : 1), 0, 1), f = clamp(q / .55, 0, 1), b = clamp((q - .55) / .45, 0, 1), w = Math.sin(b * PI * 3) * (1 - b) ** 2;
    M4.compose(P3.set(x, y + 1.1 * (1 - f * f) + Math.abs(Math.sin(b * PI * 2)) * (1 - b) * .08 - sink[i](), z), Q.setFromEuler(EU.set(.16 + w * .25, a, -.14 + w * .4 + (1 - f) * .5)), SC.setScalar(q > 0 && key <= uKeep.value ? size : 0)); o.setMatrixAt(i, M4);
  } o.instanceMatrix.needsUpdate = true; };
  put(); o.onBeforeRender = o.onBeforeShadow = () => { if (seen !== uKeep.value) { seen = uKeep.value; put(); } };
  const setTime = (k: number) => { now = clamp(k, 0, 1); o.visible = now > 0; put(); }; return { obj: group(o), nozzle, setTime, paint: () => 0, got: () => new Uint8Array(0), fill(k) { if (k > now) setTime(k); } };
}
const cakeCherries = () => memo('doce:cerejasBolo', () => Array.from({ length: SLICES }, (_, i) => { const a = A0 + (i + .5) / SLICES * TAU; at(cakeS, .72, a, P3, N3); return [P3.x, P3.y + frostH(.72, a) + .125, P3.z, i * 2.1, (i + .5) / SLICES]; }));

const CNOZ = 1.5;
const cakeTop = (id: SweetId, uKeep: U<number>, live: boolean, got?: Uint8Array, cream?: THREE.Texture): Top => id === 'cherry' ? cherries(cakeCherries(), uKeep, CNOZ, 1.05, cream) : id === 'syrup' ? coat(style('cakeSyrup'), sauceMat(), uKeep, live, CNOZ, underCake, true, got, cream) : rain(grains(cakeS, 140, 1.04, 1.25, frostH), uKeep, live, CNOZ, .55, underCake, got, cream);
export const makeCakeTop = (id: SweetId, cream?: THREE.Texture): ToppingObj => cakeTop(id, { value: 1 }, true, undefined, cream);

/** corpo do bolo; `left` = fatias que restam */
function cakeBody(v: number) {
  const g = surfGeo(cakeS, 'corpo'), all = g.index!.count, o = mesh(g, baked(crust(), { value: v }, 'bolo', undefined, crustN())), s = { o, left: SLICES }; o.onBeforeRender = o.onBeforeShadow = () => { g.setDrawRange(0, all / SLICES * s.left); }; return s;
}
export function makeCake(v = 1): CakeObj {
  const b = cakeBody(v), f = coat(style('frost'), frostMat('pinkfrost'), { value: 1 }, true, CAKE_TOP, underCake, false); f.setTime(0);
  return { obj: group(contact(CR * 1.02, CR * 1.02, .6), b.o, f.obj), top: CAKE_TOP, setFrost(id) { const q = FROST[id], m = f.mat!; m.color.set(q.c); m.roughness = q.r; m.emissive.setRGB(q.e, 0, 0); }, paint: f.paint, fill: f.fill, got: f.got, cream: f.tex! };
}
/** face cortada no ângulo da fatia i: miolo e a camada de cobertura por cima */
const cutFace = (i: number, id: FrostId) => share(`corte${i % SLICES}${id}`, () => {
  const a = A0 + i / SLICES * TAU, P: number[] = [], X: number[] = [], C: number[] = [], I: number[] = [], p = new THREE.Vector3(), n = new THREE.Vector3(), c = Math.cos(a), e = Math.sin(a), k = col(FROST[id].cut), rows = Array.from({ length: 31 }, (_, j) => j / 30 * 1.7);
  const add = (r: number, y: number, frost: boolean) => { P.push(c * r, y, e * r); if (frost) { X.push(.97, .5); C.push(k.r, k.g, k.b); } else { X.push(r / FU, y / FV); C.push(1, 1, 1); } }, strip = (from: number) => { const m = P.length / 3; for (let q = from; q + 3 < m; q += 2) I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); };
  const top = rows.filter(q => q < TOP_END); top.push(TOP_END); for (const q of top) { cakeS.pos(Math.max(q, .001), a, p); const r = Math.hypot(p.x, p.z); add(r, .001, false); add(r, p.y, false); } strip(0); // colunas até a quina
  const m = P.length / 3, r0 = Math.hypot(p.x, p.z), side = [TOP_END, ...rows.filter(q => q > TOP_END), SMAX]; for (const q of side) { cakeS.pos(q, a, p); add(r0, Math.max(p.y, .001), false); add(Math.hypot(p.x, p.z), Math.max(p.y, .001), false); } strip(m); // e faixas até o lado

  const from = P.length / 3; rows.forEach(s => { at(cakeS, Math.max(s, .001), a, p, n); if (s < .01) n.set(0, 1, 0); const h = frostH(s, a), r = Math.hypot(p.x, p.z), nr = n.x * c + n.z * e, on = capF(c * s, e * s) < 0; add(r, p.y, true); add(r + nr * (on ? h : 0), p.y + n.y * (on ? h : 0), true); }); strip(from);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(X, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); tidy(g); g.computeVertexNormals(); return g;
});
/** a mesma face quando faltou creme: a camada murcha onde ela não passou */
function cutBare(i: number, id: FrostId, m: Uint8Array): Geo {
  const g = cutFace(i, id).clone(), o = g.attributes.position as THREE.BufferAttribute, a = A0 + (i % SLICES) / SLICES * TAU, n = 31, from = o.count - n * 2, S = cakeS.su; g.userData = {};
  for (let j = 0; j < n; j++) {
    const s = j / 30 * 1.7, cell = (v: number) => clamp(Math.floor((v / S + 1) / 2 * MK), 0, MK - 1); if (m[cell(Math.sin(a) * s) * MK + cell(Math.cos(a) * s)] > 127) continue;
    const q = from + j * 2; o.setXYZ(q + 1, o.getX(q), o.getY(q), o.getZ(q));
  } return g;
}
export function makeCakeDone(frost: FrostId, sweets: SweetId[], v = 1, got?: Got): EatObj {
  const cream = got?.(frost), uKeep = { value: 1 }, b = cakeBody(v), f = coat(style('frost'), frostMat(frost), uKeep, false, CAKE_TOP, underCake, false, cream), floor = contact(CR * 1.02, CR * 1.02, .6), fm = baked(crumb(), { value: v }, 'miolo'), cuts = Array.from({ length: SLICES }, (_, i) => cream ? cutBare(i, frost, cream) : cutFace(i, frost)); fm.side = THREE.DoubleSide; fm.vertexColors = true;
  const f0 = mesh(cuts[0], fm), f1 = mesh(cuts[1], fm), all = group(floor, b.o, f.obj, f0, f1, ...sweets.map(s => cakeTop(s, uKeep, false, got?.(s), cream && f.tex).obj)); f0.visible = f1.visible = false;
  if (cream) all.userData.free = () => cuts.forEach(g => g.dispose());
  return { obj: group(all), setEaten(k) {
    const n = SLICES - Math.floor(clamp(k, 0, 1) * SLICES + 1e-4); if (n === b.left) return; b.left = n; uKeep.value = n === SLICES ? 1 : n / SLICES; all.visible = n > 0; floor.visible = n > 4; f0.visible = f1.visible = n < SLICES; f1.geometry = cuts[n % SLICES];
  } };
}

// ---- massa e forma ----
/** Interior de um recipiente de revolução: raio em cada altura. */
export interface Inside { key: string; p: number[][] }
const glslIn = (z: Inside) => `float rin(float y) { ${z.p.slice(1).map((b, i) => { const a = z.p[i]; return `if (y < ${b[0].toFixed(4)}) return mix(${a[1].toFixed(4)}, ${b[1].toFixed(4)}, clamp((y - ${a[0].toFixed(4)}) / ${(b[0] - a[0]).toFixed(4)}, 0., 1.));`; }).join(' ')} return ${z.p[z.p.length - 1][1].toFixed(4)}; }`;
const inAt = (z: Inside, y: number) => { for (let i = 1; i < z.p.length; i++) if (y < z.p[i][0]) return mix(z.p[i - 1][1], z.p[i][1], clamp((y - z.p[i - 1][0]) / (z.p[i][0] - z.p[i - 1][0]), 0, 1)); return z.p[z.p.length - 1][1]; };
const liquidGeo = () => share('liquido', () => {
  const P: number[] = [], I: number[] = [], N = 40, side = 9, top = 9, R = side + top + 1; // x,z = direção; y = 0..1 na parede, 1..2 da parede ao centro
  for (let j = 0; j <= N; j++) for (let i = 0; i < R; i++) { const a = (j % N) / N * TAU; P.push(Math.cos(a), i < side ? i / (side - 1) : 1 + (i - side) / top, Math.sin(a)); }
  for (let j = 0; j < N; j++) for (let i = 0; i < R - 1; i++) { const a = j * R + i, b = a + R; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
});
export interface Liquid { o: THREE.Mesh; level: number; pour: number; u: { uY: U<number>; uSl: U<THREE.Vector2>; uMix: U<number>; uTw: U<number>; uVo: U<number>; uA: U<THREE.Color>; uB: U<THREE.Color>; uC: U<THREE.Color> } }
/** Líquido cremoso dentro de um recipiente: fica na horizontal quando ele inclina, faz redemoinho e mistura de uA para uC. `ref` = quem inclina; `lip` = altura da borda. */
export function liquid(z: Inside, ref: THREE.Object3D, lip: number, rough = .4): Liquid {
  const y0 = z.p[0][0], y1 = z.p[z.p.length - 1][0], u = { uY: { value: y0 }, uSl: { value: new THREE.Vector2() }, uMix: { value: 0 }, uTw: { value: 0 }, uVo: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uC: { value: new THREE.Color() } };
  const m = new THREE.MeshStandardMaterial({ roughness: rough }); m.customProgramCacheKey = () => 'doce:liquido' + z.key;
  const head = `varying vec3 vP; varying float vT; uniform float uY, uMix, uTw, uVo; uniform vec2 uSl; ${glslIn(z)}
    float eddy(vec2 p, float R) { float r = length(p) / R, a = atan(p.y, p.x); return uVo * (.13 * r * r - .3 * exp(-r * r * 7.) + .018 * sin(a * 3. + r * 9. - uTw * 2.) * smoothstep(.1, .5, r)); }`;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${head}`)
      .replace('#include <beginnormal_vertex>', `vec2 dr = position.xz; float R = rin(uY), ys = uY; for (int i = 0; i < 6; i++) { R = rin(ys); ys = clamp(uY + dot(dr * R, uSl) + uVo * .13, ${y0.toFixed(3)}, ${y1.toFixed(3)}); }
        vec3 pp; vec3 objectNormal; vT = position.y; if (position.y <= 1.) { float y = mix(${y0.toFixed(3)}, ys, position.y); pp = vec3(dr.x * rin(y), y, dr.y * rin(y)); objectNormal = normalize(vec3(dr.x, -.12, dr.y)); }
        else { vec2 p = dr * R * (2. - position.y); const float e = .02; float h = eddy(p, R); pp = vec3(p.x, max(uY + dot(p, uSl) + h, ${y0.toFixed(3)}), p.y); objectNormal = normalize(vec3(-uSl.x - (eddy(p + vec2(e, 0.), R) - h) / e, 1., -uSl.y - (eddy(p + vec2(0., e), R) - h) / e)); } vP = pp;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = pp;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE} ${head} uniform vec3 uA, uB, uC;`)
      .replace('#include <map_fragment>', `float pe = (vP.x * uSl.y - vP.z * uSl.x) / (length(uSl) + 1e-4); if (uY + dot(vP.xz, uSl) + uVo * .13 < ${(y0 - .004).toFixed(3)} + pe * pe * min(1., dot(uSl, uSl) * 4.) * .9) discard; float r = length(vP.xz); if (dot(uSl, uSl) > .01 && r > rin(uY + dot(vP.xz, uSl)) + .012) discard; float an = uTw * (vT > 1. ? 1.4 - r : .85) + vP.y * 2.5 * (1. - uMix); vec2 p = mat2(cos(an), sin(an), -sin(an), cos(an)) * vP.xz; // estica em espiral
        float n = tn(vec3(p * 5. + 9., vP.y * 6. + 1.)), n2 = tn(vec3(p * 13. + 4., vP.y * 14.)), f = smoothstep(0., .25, uMix), e = smoothstep(.45, .95, uMix); vec3 c = mix(uA, uC, f * .55); c = mix(c, uB, smoothstep(.45, .66, n * .7 + n2 * .3) * f); c = mix(c, uC, e);
        c = mix(c, c * 1.12 + .03, e * smoothstep(.62, .7, tn(vec3(vP.xz * 26., vP.y * 26.))) * .5); if (vT > 1.) c *= 1. - .14 * smoothstep(.2, .0, 2. - vT) * uVo - .1 * smoothstep(1.12, 1., vT); diffuseColor.rgb = c;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .16;');
  };
  const o = quiet(mesh(liquidGeo(), m)); o.visible = false; const self: Liquid = { o, level: y0, pour: 0, u };
  o.onBeforeRender = () => { const e = ref.matrixWorld.elements, l = Math.hypot(e[1], e[5], e[9]) || 1, uy = Math.max(.08, e[5] / l); let sx = -e[1] / l / uy, sz = -e[9] / l / uy; const h = Math.hypot(sx, sz), q = h > 3.2 ? 3.2 / h : 1; sx *= q; sz *= q; if (h < .003) sx = sz = 0; u.uSl.value.set(sx, sz); u.uY.value = Math.min(mix(self.level, y0, self.pour), mix(lip, y0, self.pour ** 1.5) - (h < .003 ? 0 : h * q * inAt(z, lip) * (1 - .25 * self.pour))); touch(o); };
  return self;
}
const BATTER = '#ffd27e';
/** Tigela com a massa do bolo. */
export function makeBatterBowl(): PourObj {
  const obj = group(makeBowl(1.35, .75, '#78aea3')), q = liquid({ key: 'tigela', p: [[.06, .6], [.09, .675], [.2475, 1.02], [.525, 1.2495], [.745, 1.302]] }, obj, .72, .36); q.u.uA.value.set(BATTER); q.u.uB.value.set('#ffe9b4'); q.u.uC.value.set('#ffd88c'); q.u.uMix.value = .5; q.u.uTw.value = 5; q.u.uVo.value = .12; q.level = .46; q.o.visible = true; obj.add(q.o);
  return { obj, setPour(k) { q.pour = clamp(k, 0, 1); q.u.uVo.value = .12 * (1 - smoothstep(0, .1, k)); q.o.visible = k < .985; } };
}
/** Forma redonda: a massa entra, cresce e doura. No ponto, tem a mesma forma do bolo desenformado. */
export function makeCakePan(): CakePanObj {
  const tin = cached('doce:forma', () => { const g = wobble(lathe([[0, 0], [.99, 0], [1.03, .03], [1.075, .5], [1.1, .535], [1.135, .54], [1.15, .52], [1.158, .54], [1.14, .565], [1.09, .562], [1.052, .52], [1.01, .085], [.98, .06], [.93, .055], [.88, .055], [.4, .055], [0, .055]], 48), .004, 2, 3); tidy(g); weldNormals(g); return group(contact(1.06, 1.06, .6), mesh(g, mat.steel('#b9bcba', .42))); });
  const u = { uV: { value: 0 }, uL: { value: 0 }, uUp: { value: 0 }, uWide: { value: 0 } }, m = baked(crust(), u.uV, 'forma', s => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uL, uUp, uWide;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat sd = length(uv - .5) * 3.6; objectNormal = normalize(mix(vec3(normal.x * .15, 1., normal.z * .15), normal, uUp));')
      .replace('#include <begin_vertex>', `vO = position; vec2 dd = normalize(position.xz + 1e-6); float fr = min(sd, 1.) * mix(.985, 1.045, uL / .5) * uWide, fy = .06 + uL * (1. - .75 * smoothstep(.86, 1.1, fr / max(uWide, .01)) * (1. - smoothstep(.4, 1., uWide))) - max(0., sd - 1.) * .4 + .02 * (1. - uUp) * sin(sd * 26.) * exp(-sd * 3.) * step(.01, uL);
        vec3 transformed = mix(vec3(dd.x * fr, max(fy, .058), dd.y * fr), position + vec3(0., .028, 0.), uUp);`);
  }, crustN()), g = surfGeo(cakeS, 'corpo'), o = mesh(g, m), fio = stream(new THREE.MeshStandardMaterial({ color: BATTER, roughness: .4, emissive: BATTER, emissiveIntensity: .12 }), .075), obj = group(tin, o, fio.o); o.visible = false; o.onBeforeRender = o.onBeforeShadow = () => { g.setDrawRange(0, Infinity); touch(o); };
  const look = () => { o.castShadow = u.uUp.value > .4; };
  return { obj, setFill(k) { k = clamp(k, 0, 1); o.visible = k > .06; u.uL.value = .36 * smoothstep(.02, 1.05, k) + .02 * smoothstep(0, .2, k); u.uWide.value = Math.sqrt(smoothstep(.02, .5, k)) * .98 + .02; const L = .03 + u.uL.value; if (k > 0 && k < 1) fio.set(BATTER_FROM[0], BATTER_FROM[2], mix(BATTER_FROM[1], L, clamp(k / .09, 0, 1)), mix(BATTER_FROM[1], L, clamp((k - .88) / .12, 0, 1))); else fio.o.visible = false; look(); },
    setDone(v) { u.uV.value = clamp(v, 0, 2); u.uUp.value = smoothstep(0, .95, v); look(); } };
}

// ---- cobertura: tigelas e espátula ----
/** monte batido, com a ponta virada no meio */
const moundGeo = () => share('monte', () => {
  const P: number[] = [], X: number[] = [], I: number[] = [], R = 15, N = 40; for (let i = 0; i <= R; i++) for (let j = 0; j <= N; j++) { const q = i / R, a = (j % N) / N * TAU, x = Math.cos(a), z = Math.sin(a), s = q * 1.02, r = q * .585; P.push(x * r + .03 * Math.exp(-((q / .13) ** 2)), .29 + .2 * (1 - q * q) + .085 * (swirl(x * s, z * s) - .5) * (1 - q ** 6) * smoothstep(0, .2, q) + .09 * Math.exp(-((q / .15) ** 2)), z * r); X.push(.5 + x * s / 3.6, .5 + z * s / 3.6); }
  for (let i = 0; i < R; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(X, 2)); g.setIndex(I); tidy(g); weldNormals(g); return g;
});
const plainFrost = (id: FrostId) => memo('doce:cobM' + id, () => { const m = frostMat(id); m.emissive.set(FROST[id].c); m.emissiveIntensity = FROST[id].e; return m; });
export const makeFrostBowl = (id: FrostId): THREE.Group => cached('doce:tigela' + id, () => group(makeBowl(.66, .42, id === 'whitefrost' ? '#70a99d' : id === 'pinkfrost' ? '#ece0cb' : '#edb947'), mesh(moundGeo(), plainFrost(id))));
/** Espátula de confeiteiro: lâmina larga e flexível, ponta na origem. */
export const makeSpatula = (): THREE.Group => cached('doce:espatula', () => {
  const lean = (g: Geo) => g.rotateY(PI / 2).rotateZ(-.95).rotateY(.8), s = new THREE.Shape(); s.moveTo(-.12, 1.02); s.lineTo(-.185, .2); s.quadraticCurveTo(-.18, 0, 0, 0); s.quadraticCurveTo(.18, 0, .185, .2); s.lineTo(.12, 1.02); s.lineTo(.045, 1.14); s.lineTo(-.045, 1.14); s.closePath();
  const b = new THREE.ExtrudeGeometry(s, { depth: .016, bevelEnabled: true, bevelSize: .008, bevelThickness: .006, bevelSegments: 1, curveSegments: 8 }), neck = lathe([[.001, 1.05], [.05, 1.06], [.05, 1.3], [.075, 1.33], [.075, 1.42], [.001, 1.42]], 12); b.deleteAttribute('uv'); neck.deleteAttribute('uv'); for (const g of [b, neck]) if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  const hand = tidy(lathe([[.001, 1.4], [.078, 1.41], [.088, 1.5], [.1, 1.75], [.088, 2.05], [.1, 2.25], [.085, 2.33], [.001, 2.36]], 16)), u = hand.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i) * .5); return group(mesh(lean(mergeGeometries([b, neck])!), mat.steel('#a9afae', .42)), mesh(lean(hand), mat.wood('escuro')));
});

// ---- chantilly ----
const WY = 1.6, WH = .69, WR = 3.4;
const whipR = (h: number, a: number) => { const p = frac(h * WR - a / TAU), b = Math.pow(Math.sin(PI * p), .7); return .485 * Math.pow(Math.max(0, 1 - h), .72) + .085 * (1 - .55 * h) * (b - .45) * smoothstep(1, .93, h); };
const whipS: Surf = { key: 'chantilly', su: WN, smax: WN, cols: 38, rows: Array.from({ length: 31 }, (_, i) => i / 30 * WN), slope: .1, reach: () => true, kOf: s => clamp(1 - s / WN, 0, 1), pos(s, a, o) { const h = 1 - s / WN, r = whipR(h, a), t = smoothstep(.75, 1, h); return o.set(Math.cos(a) * r + .035 * t * t, WY + WH * h, Math.sin(a) * r); } };
const whipN = () => normalTex('doce:chantilly', 256, 256, 2.6, (u, v) => { const w = Math.sin(v * TAU * 5 + Math.sin(u * TAU * 3) * .25); return .5 + .32 * w + .16 * (noise3(u * 26, v * 26, 5) - .5) * Math.min(1, u * 8, (1 - u) * 8, v * 8, (1 - v) * 8); });
const whipGeo = () => share('chantilly', () => { const g = surfGeo(whipS, 'corpo').clone(), u = g.attributes.uv, k = g.attributes.aK, R = whipS.rows.length; for (let i = 0; i < u.count; i++) { const j = Math.floor(i / R) / whipS.cols; u.setXY(i, j * 2, k.getX(i) * WR - j - A0 / TAU); } return g; }); // u ao longo do cordão, v através dele: riscos do bico
const WHIP = '#fff4e2';
function whip(uKeep: U<number>) {
  const m = new THREE.MeshStandardMaterial({ color: WHIP, roughness: .62, normalMap: whipN(), normalScale: v2(.75) }); m.customProgramCacheKey = () => 'doce:chantilly';
  m.onBeforeCompile = s => {
    s.uniforms.uKeep = uKeep; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aK; varying vec2 vC; uniform float uKeep;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float rc = length(position.xz), R = .47 * pow(max(1. - uKeep, .001), .72); vC = vec2(aK, rc); if (aK > uKeep) transformed.y = ${WY.toFixed(2)} + ${WH.toFixed(2)} * uKeep + .1 * pow(clamp(1. - rc / R, 0., 1.), 1.5) * min(1., (1. - uKeep) * 5.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vC; uniform float uKeep; uniform mat3 normalMatrix;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize(normalMatrix * vec3(0., 1., 0.)) + normal * .35, smoothstep(-.005, .02, vC.x - uKeep)));').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .17;');
  };
  const o = mesh(whipGeo(), m); o.frustumCulled = false; o.onBeforeRender = () => { o.castShadow = uKeep.value > .5; touch(o); }; return o;
}
const underWhip = (x: number, z: number) => { const r = Math.hypot(x, z); return r < .5 ? WY + WH * (1 - (r / .5) ** 1.39) + .02 : .1; }, WNOZ = 2.85;
const underFlat = (x: number, z: number) => Math.hypot(x, z) < .47 ? 1.61 : .1, FNOZ = 2.25;
const shakeTop = (id: SweetId, uKeep: U<number>, live: boolean, whip: boolean, got?: Uint8Array): Top => !whip ? id === 'cherry' ? cherries([[-.13, 1.67, .13, .3, .95]], uKeep, FNOZ, 1) : id === 'syrup' ? coat(style('flatSyrup'), sauceMat(), uKeep, live, FNOZ, underFlat, true, got) : rain(grains(flatS, 46, .4, .9, () => .002), uKeep, live, FNOZ, .38, underFlat, got) : id === 'cherry' ? cherries([[.03, WY + WH + .1, 0, .3, .95]], uKeep, WNOZ, 1) : id === 'syrup' ? coat(style('whipSyrup'), sauceMat(), uKeep, live, WNOZ, underWhip, true, got) : rain(grains(whipS, 64, .86, 1, () => .006), uKeep, live, WNOZ, .4, underWhip, got);
/** `whip` = em cima do chantilly; sem ele, na própria bebida */
export const makeShakeTop = (id: SweetId, whip = true): ToppingObj => shakeTop(id, { value: 1 }, true, whip);

// ---- copo alto ----
const SHAKE: Record<FlavorId, [string, string]> = { strawberry: ['#e8667a', '#f7a5ab'], chocolate: ['#6b3d29', '#a06c4d'], vanilla: ['#f6bd58', '#ffd68c'] }, MILK = '#fdf8ec';
/** vidro: quase invisível de frente e mais opaco no contorno, para a silhueta aparecer */
export const glassMat = () => memo('doce:vidro', () => { const m = new THREE.MeshPhysicalMaterial({ color: '#dcebe7', roughness: .14, transparent: true, opacity: 1, depthWrite: false, clearcoat: .8, clearcoatRoughness: .12 }); m.customProgramCacheKey = () => 'doce:vidro'; m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a = mix(.2, .85, pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.5));\n#include <opaque_fragment>'); }; return m; });
export const glassRim = () => memo('doce:vidroGrosso', () => new THREE.MeshPhysicalMaterial({ color: '#d5e6e2', roughness: .2, transparent: true, opacity: .62, clearcoat: .6, clearcoatRoughness: .15 }));
export const clear = (o: THREE.Mesh, order = 3) => { quiet(o, order); o.receiveShadow = false; return o; };
const cupIn: Inside = { key: 'copo', p: [[.27, .14], [.33, .25], [.48, .315], [1.1, .405], [1.6, .475]] }, FULL = 1.6;
const cup = () => cached('doce:copo', () => {
  const shell = tidy(lathe([[.11, .2], [.2, .235], [.29, .32], [.345, .47], [.435, 1.1], [.505, 1.6], [.51, 1.66]], 32)), foot = tidy(lathe([[0, .0], [.37, 0], [.395, .025], [.385, .05], [.22, .085], [.115, .125], [.1, .17], [.13, .215], [.2, .25], [0, .25]], 32)), rim = tidy(new THREE.TorusGeometry(.502, .021, 8, 36).rotateX(PI / 2).translate(0, 1.665, 0)), ring = tidy(new THREE.TorusGeometry(.352, .014, 6, 32).rotateX(PI / 2).translate(0, .475, 0)); weldNormals(shell); weldNormals(foot);
  return group(contact(.4, .4, .55), clear(mesh(shell, glassMat())), clear(mesh(mergeGeometries([foot, rim, ring])!, glassRim()), 2));
});
export const straw = () => cached('doce:canudo', () => {
  const map = drawTex('doce:canudo', 64, 64, (g, w, h) => { g.fillStyle = '#fbf3e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#d4574c'; for (const o of [-h, 0, h]) { g.beginPath(); g.moveTo(0, o); g.lineTo(w, o + h); g.lineTo(w, o + h * 1.5); g.lineTo(0, o + h * .5); g.fill(); } }), t = memo('doce:canudoT', () => { const q = map.clone(); q.repeat.set(1, 9); q.needsUpdate = true; return q; });
  const g = tidy(new THREE.CylinderGeometry(.058, .058, 2.45, 14, 1, true).translate(0, 1.225, 0)), lip = tidy(new THREE.TorusGeometry(.052, .01, 5, 14).rotateX(PI / 2).translate(0, 2.45, 0)), hole = tidy(new THREE.CircleGeometry(.05, 14).rotateX(-PI / 2).translate(0, 2.43, 0));
  return group(mesh(g, memo('doce:canudoM', () => new THREE.MeshStandardMaterial({ map: t, roughness: .8 }))), mesh(lip, mat.paint('#fbf3e6')), mesh(hole, mat.paint('#5a2f28')));
});
const STRAW: Vec = [-.1, .42, .02], TILT: Vec = [-.12, 0, -.235];
function glass(uKeep: U<number>) {
  const obj = group(cup()), q = liquid(cupIn, obj, 1.62), w = whip(uKeep), s = straw(); s.rotation.set(...TILT); obj.add(q.o, w, s); let id: FlavorId | null = null; q.u.uMix.value = 1; w.visible = s.visible = false;
  const drop = (k: number) => { s.visible = k > 0; const f = 1 - k * k; s.position.set(STRAW[0], STRAW[1], STRAW[2]).addScaledVector(T3.set(.232, .965, -.12), f * 1.6); };
  return { obj, w, drop, fill(f: FlavorId, k: number) { if (f !== id) { id = f; q.u.uA.value.set(MILK); q.u.uB.value.set(SHAKE[f][0]); q.u.uC.value.set(SHAKE[f][1]); } q.o.visible = k > .004; q.level = mix(cupIn.p[0][0], FULL, clamp(k, 0, 1)); } };
}
/** Copo alto. O chantilly e o canudo entram quando ela põe. */
export function makeGlass(): GlassObj { const u = { value: 0 }, g = glass(u); return { obj: g.obj, setFill: g.fill, strawAt: [STRAW[0] + .232 * 1.6, STRAW[1] + .965 * 1.6, STRAW[2] - .12 * 1.6], tilt: TILT, setWhip(k) { u.value = clamp(k, 0, 1); g.w.visible = k > .01; }, setStraw: k => g.drop(clamp(k, 0, 1)) }; }
export function makeShake(flavor: FlavorId, sweets: SweetId[], got?: Got, whip = true): EatObj {
  const u = { value: 1 }, g = glass(u), tops = group(...sweets.map(s => shakeTop(s, u, false, whip, got?.(s)).obj)); g.obj.add(tops); g.fill(flavor, 1); g.w.visible = whip; g.drop(1);
  return { obj: g.obj, setEaten(k) { k = clamp(k, 0, 1); u.value = 1 - clamp(k / .42, 0, 1); tops.visible = u.value > .02; g.w.visible = whip && tops.visible; g.fill(flavor, 1 - clamp((k - .3) / .68, 0, 1)); } };
}

/** Altura do chantilly com `k` já posto, no espaço do copo. */
export const whipTop = (k: number) => WY + WH * clamp(k, 0, 1);
/** Garrafa de chantilly, em pé, bico para cima: ela vira de ponta-cabeça. O desenho na frente é um montinho de chantilly. */
export const SIPHON_LIP: Vec = [0, 1.79, 0];
export const makeSiphon = (): THREE.Group => cached('doce:sifao', () => {
  const body = tidy(lathe([[0, 0], [.3, 0], [.335, .02], [.345, .07], [.345, .92], [.325, 1.02], [.25, 1.13], [.17, 1.19], [.16, 1.22]], 40)), band = tidy(lathe([[.346, .16], [.352, .165], [.352, .86], [.346, .865]], 40)), head = tidy(lathe([[.16, 1.2], [.205, 1.21], [.21, 1.235], [.205, 1.36], [.16, 1.4], [.07, 1.42]], 32)), nib = tidy(lathe([[.07, 1.4], [.085, 1.43], [.08, 1.55], [.06, 1.68], [.046, 1.78], [.03, 1.79], [.02, 1.74]], 20)), lever = tidy(tube([[.12, 1.33, 0], [.3, 1.37, 0], [.42, 1.28, 0], [.47, 1.08, 0]], t => .036 + .012 * smoothstep(.7, 1, t), 18, 8));
  for (const g of [body, band, head, nib, lever]) weldNormals(g);
  const draw = drawTex('doce:rotuloChantilly', 256, 256, (g, w) => {
    g.fillStyle = '#5f9c92'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.scale(w / 2, w / 2); const puff = (x: number, y: number, a: number, b: number) => { g.fillStyle = '#e9d6bd'; g.beginPath(); g.ellipse(x, y + .05, a, b, -.12, 0, 7); g.fill(); g.fillStyle = '#fff8ea'; g.beginPath(); g.ellipse(x, y, a, b, -.12, 0, 7); g.fill(); };
    puff(0, .42, .62, .2); puff(.02, .16, .47, .18); puff(-.01, -.09, .32, .16); puff(.02, -.31, .18, .13); g.fillStyle = '#fff8ea'; g.beginPath(); g.moveTo(-.12, -.33); g.quadraticCurveTo(.0, -.5, .1, -.66); g.quadraticCurveTo(.14, -.45, .17, -.31); g.fill();
  }), n = 16, P: number[] = [], U: number[] = [], I: number[] = []; for (let i = 0; i <= n; i++) for (const v of [0, 1]) { const a = (i / n - .5) * 1.9; P.push(Math.sin(a) * .356, .2 + v * .62, Math.cos(a) * .356); U.push(i / n, v); if (i && v) { const k = i * 2; I.push(k - 2, k, k - 1, k - 1, k, k + 1); } }
  const tag = new THREE.BufferGeometry(); tag.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tag.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); tag.setIndex(I); tag.computeVertexNormals();
  return group(contact(.36, .36, .55), mesh(body, mat.steel('#cdd1d0', .38)), mesh(band, mat.enamel('#5f9c92')), mesh(tag, memo('doce:rotuloChantillyM', () => new THREE.MeshStandardMaterial({ map: draw, roughness: .7 }))), mesh(mergeGeometries([head, lever])!, mat.enamel('#d9654a')), mesh(nib, mat.enamel('#f3e8d6')));
});
/** Potinho com os canudos. O que ela pega fica por conta do jogo (`straw`). */
export const makeStrawJar = (): THREE.Group => { const g = group(cached('doce:potinhoCanudo', () => { const j = tidy(lathe([[0, .0], [.27, 0], [.3, .02], [.33, .4], [.345, .78], [.33, .8], [.31, .78], [.29, .3], [0, .06]], 36)); weldNormals(j); return group(contact(.34, .34, .55), mesh(j, mat.enamel('#e8b04a'))); })); for (const [x, z, a, b] of [[-.1, -.09, -.05, .09], [.1, -.1, -.06, -.1]]) { const s = straw(); s.position.set(x, .06, z); s.rotation.set(a, 0, b); s.scale.setScalar(.95); g.add(s); } return g; };
/** Para o desenho do pedido: a garrafa e um montinho de chantilly. */
export function makeWhipIcon(): THREE.Group { const g = whip({ value: 1 }), s = makeSiphon(); g.position.set(.62, -WY + .02, .42); g.scale.setScalar(1); s.position.set(-.3, 0, -.1); return group(s, g); }

// ---- liquidificador ----
const JY = .76, jugIn: Inside = { key: 'jarra', p: [[.1, .345], [.2, .385], [1.26, .545]] }, MIXED = .98;
const BUTTON: Vec = [0, .36, .66];
export function makeBlender(): BlenderObj {
  const base = cached('doce:base', () => {
    const body = wobble(lathe([[0, .02], [.66, .02], [.69, .045], [.695, .1], [.675, .2], [.61, .42], [.52, .62], [.48, .69], [.45, .705], [0, .705]], 44), .004, 2, 5); tidy(body); weldNormals(body);
    const foot = coin(.63, .05, .02, 32), ring = tidy(lathe([[.45, .67], [.488, .675], [.488, .745], [.47, .76], [.4, .76]], 36)), bez = coin(.235, .06, .02, 30).translate(0, -.02, 0).rotateX(BTILT).translate(BUTTON[0], BUTTON[1], BUTTON[2] - .012); weldNormals(ring);
    return group(contact(.7, .7, .6), mesh(body, mat.enamel('#e9dfce')), mesh(foot, mat.paint('#4c4742')), mesh(mergeGeometries([ring, bez].map(g => { g.deleteAttribute('uv1'); return g; }))!, mat.steel('#c6c9c8', .36)));
  });
  const button = cached('doce:botao', () => { const g = tidy(lathe([[.18, 0], [.182, .05], [.165, .085], [.12, .1], [0, .104]], 28)); weldNormals(g); return group(mesh(g, mat.enamel('#d9654a'))); }); button.rotation.x = BTILT;
  const press = (k: number) => { button.position.set(BUTTON[0], BUTTON[1], BUTTON[2] + .015).addScaledVector(T3.set(0, Math.cos(BTILT), Math.sin(BTILT)), -.055 * clamp(k, 0, 1)); }; press(0);
  const jar = cached('doce:jarra', () => {
    const spout = (v: THREE.Vector3) => { const k = smoothstep(.95, 1.29, v.y), a = Math.atan2(v.z, -v.x); v.x -= Math.exp(-((a / .36) ** 2)) * k * .14; }, bend = (g: Geo) => { const a = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) { spout(v.fromBufferAttribute(a, i)); a.setXYZ(i, v.x, v.y, v.z); } tidy(g); weldNormals(g); return g; };
    const shell = bend(lathe([[.375, .1], [.42, .2], [.505, .75], [.58, 1.27]], 40)), rim = bend(new THREE.TorusGeometry(.578, .02, 8, 48).rotateX(PI / 2).translate(0, 1.275, 0)), collar = tidy(lathe([[.36, .0], [.43, .0], [.445, .02], [.44, .13], [.42, .16], [.375, .165]], 36)), floor = tidy(lathe([[.38, .095], [0, .095]], 28)); weldNormals(collar);
    const h = tidy(tube([[.555, 1.12, 0], [.72, 1.16, 0], [.87, 1.03, 0], [.86, .74, 0], [.72, .52, 0], [.465, .42, 0]], t => .052 + .035 * (smoothstep(.1, 0, t) + smoothstep(.9, 1, t)), 24, 9)), teal = mat.ceramic('#70a99d', .42);
    return group(mesh(mergeGeometries([collar, floor, h])!, teal), clear(mesh(shell, glassMat())), clear(mesh(rim, glassRim()), 4));
  });
  const blade = cached('doce:laminas', () => group(mesh(mergeGeometries([cbox(.42, .018, .07, .006).rotateX(.3).rotateZ(.18), cbox(.42, .018, .07, .006).rotateX(.3).rotateZ(-.18).rotateY(PI / 2), coin(.05, .07, .015, 12).translate(0, -.03, 0)].map(g => { g.deleteAttribute('uv1'); return g; }))!, mat.steel('#d4d6d4', .3)))); blade.position.y = .15;
  const lid = cached('doce:tampa', () => { const g = wobble(lathe([[0, 1.27], [.57, 1.27], [.605, 1.285], [.605, 1.345], [.58, 1.375], [.3, 1.4], [.17, 1.405], [.16, 1.43], [.175, 1.5], [.15, 1.535], [0, 1.54]], 36), .003, 2, 7); tidy(g); weldNormals(g); return group(mesh(g, mat.ceramic('#70a99d', .42))); });
  const jug = group(blade), q = liquid(jugIn, jug, 1.27), balls = {} as Record<FlavorId, THREE.Group>, white = new THREE.MeshStandardMaterial({ color: MILK, roughness: .4, emissive: MILK, emissiveIntensity: .2 }), milk = stream(white, .05); let fl: FlavorId = 'vanilla', kBall = 0, kMilk = 0, kMix = 0, kLev = 1, kPour = 0; q.u.uA.value.set(MILK);
  for (const f of ['strawberry', 'chocolate', 'vanilla'] as const) { const b = balls[f] = makeBall(f); b.visible = false; jug.add(b); }
  // fio que sai do bico: cai sempre na vertical, esteja o copo como estiver
  const uD = { value: new THREE.Vector4(0, -1, 0, 0) }, fm = new THREE.MeshStandardMaterial({ roughness: .4, emissiveIntensity: .16 }), fio = quiet(mesh(share('fioJarra', () => tidy(new THREE.CylinderGeometry(.075, .05, 1, 10, 10, true).translate(0, .5, 0))), fm)), m3 = new THREE.Matrix3(), dn = new THREE.Vector3(); fio.visible = false; fm.customProgramCacheKey = () => 'doce:fioJarra';
  fm.onBeforeCompile = s => { s.uniforms.uD = uD; s.uniforms.uE = uE; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uD; uniform vec2 uE;').replace('#include <begin_vertex>', `float t = mix(uE.x, uE.y, 1. - position.y); vec3 d = normalize(uD.xyz), s1 = normalize(cross(d, vec3(0., 0., 1.))), s2 = cross(d, s1); float sw = 1. + .12 * sin(t * uD.w * 12.);
      vec3 transformed = vec3(${BLENDER_LIP.map(v => v.toFixed(3)).join(', ')}) + d * t * uD.w + (s1 * position.x + s2 * position.z) * sw + vec3(.12, -.05, 0.) * pow(1. - min(t * uD.w / .25, 1.), 2.);`); };
  const uE = { value: new THREE.Vector2(0, 1) }; fio.onBeforeRender = () => { const e = jug.matrixWorld.elements, sc = Math.hypot(e[0], e[1], e[2]) || 1; m3.setFromMatrix4(jug.matrixWorld).transpose(); dn.set(0, -1, 0).applyMatrix3(m3).normalize(); const y = e[1] * BLENDER_LIP[0] + e[5] * BLENDER_LIP[1] + e[13], y0 = obj.matrixWorld.elements[13]; uD.value.set(dn.x, dn.y, dn.z, obj.userData.fall ?? Math.max(.05, (y - y0) / sc - .5)); touch(fio); };
  jug.add(jar, q.o, fio, lid); jug.position.y = JY; const obj = group(base, button, jug, milk.o);
  const look = () => {
    const y0 = jugIn.p[0][0], b = balls[fl], sink = smoothstep(.02, .3, kMix); for (const f in balls) balls[f as FlavorId].visible = false; b.visible = kBall > 0 && kMix < .34 && kPour <= 0;
    const f = clamp(kBall / .7, 0, 1), sq = clamp((kBall - .7) / .3, 0, 1), w = Math.sin(sq * PI) * .1, S = .78 * (1 - .5 * sink); b.position.set(-.04, mix(2.1, .51, f * f) - sink * .2 + .05 * kMilk, -.03); b.scale.set(S * (1 + w), S * (1 - w), S * (1 + w)); b.rotation.y = kMix * 14;
    q.level = mix(y0, mix(.8, MIXED, smoothstep(.02, .3, kMix)), smoothstep(0, 1, kMilk) * kLev); q.pour = kPour; q.o.visible = kMilk > .02 && kLev > .004 && kPour < .985; q.u.uMix.value = kMix; q.u.uTw.value = kMix * 26; q.u.uVo.value = .95 * smoothstep(0, .12, kMix) * (1 - smoothstep(.86, 1, kMix)) * kLev; blade.rotation.y = kMix * 70;
    fio.visible = kPour > .02 && kPour < .97; uE.value.set(smoothstep(.86, .97, kPour), smoothstep(.02, .14, kPour)); };
  const flavor = (f: FlavorId) => { fl = f; q.u.uB.value.set(SHAKE[f][0]); q.u.uC.value.set(SHAKE[f][1]); fm.color.set(SHAKE[f][1]); fm.emissive.set(SHAKE[f][1]); }; flavor(fl); q.u.uMix.value = 0; look();
  return {
    obj, jug, lid, button: BUTTON, setPress: press, setBall(f, k) { flavor(f); kBall = clamp(k, 0, 1); look(); },
    setMilk(k) { kMilk = clamp(k, 0, 1); if (k > 0) { kLev = 1; kPour = 0; } look(); const lo = JY + q.level, hi = MILK_FROM[1]; if (kMilk > 0 && kMilk < 1) milk.set(MILK_FROM[0], MILK_FROM[2], mix(hi, lo, clamp(k / .1, 0, 1)), mix(hi, lo, clamp((k - .88) / .12, 0, 1))); else milk.o.visible = false; },
    setMix(k) { kMix = clamp(k, 0, 1); look(); }, setLevel(k) { kLev = clamp(k, 0, 1); look(); }, setPour(k) { kPour = clamp(k, 0, 1); look(); },
  };
}
const BTILT = .95;

// ---- leiteira ----
export const makeMilkJug = (): THREE.Group => cached('doce:leiteira', () => {
  const W = '#fbf4e8', B = '#6f9bb0', lip = (v: THREE.Vector3) => { const k = smoothstep(.72, 1.02, v.y), a = Math.atan2(v.z, -v.x), w = Math.exp(-((a / .42) ** 2)) * k; v.x -= w * .14; v.y += w * .04; v.z *= 1 - w * .25; };
  const g = glazed([[0, .02], [.3, .02, '#b98a63'], [.32, 0], [.37, 0], [.4, .04, W], [.44, .2], [.445, .34, B], [.44, .4, W], [.432, .45, B], [.425, .49, W], [.36, .72], [.335, .84], [.355, .96], [.36, 1.0], [.335, .99], [.31, .85], [.335, .72], [.36, .6]], 38, 9, lip);
  const h = paint(tidy(tube([[.35, .84, 0], [.5, .9, 0], [.62, .78, 0], [.6, .52, 0], [.42, .3, 0]], .046, 18, 8)), (_x, _y, _z, _n, o) => { o.set(W); }), pool = tidy(lathe([[.325, .8], [.2, .806], [0, .806]], 28)); weldNormals(pool);
  const milk = memo('doce:leiteM', () => new THREE.MeshStandardMaterial({ color: '#fffdf6', roughness: .35, emissive: '#fffdf6', emissiveIntensity: .1 }));
  return group(contact(.42, .42, .6), mesh(mergeGeometries([g, h])!, china()), mesh(mergeGeometries([pool, tidy(ball(.05, 10, 8)).scale(1.3, .5, .9).translate(-.44, 1.03, 0)])!, milk));
});
