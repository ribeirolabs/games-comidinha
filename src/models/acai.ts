import * as THREE from 'three';
import { contact, mat } from '../core/materials';
import { lathe, tube, wobble } from '../core/shapes';
import { colorTex, drawTex, hex, memo, mixRGB, normalTex } from '../core/textures';
import { clamp, fbm, group, mesh, mix, noise3, PI, rng, smoothstep } from '../core/util';
import { candyColors, candyGeo, candyMat, CANDY_MAX, makeCandyPile } from './candy';
import { ballGeo, JUG_LIP, makeScooper, makeSweet, streamMat, type Vec } from './icecream';
import { cached, tidy, weldNormals } from './leve';
import { fruitSlice } from './pizza';
import { makeBowl } from './props';
import { ACAI_TOPS, type AcaiTopId } from './types';

/**
 * Açaí na tigela de coco. O creme é uma superfície só, y = height(x, z): o redemoinho está na malha, e a calda e o leite em pó são
 * duas máscaras pintadas nela. As frutas e os confeitos são pedaços soltos que assentam na mesma altura. O mesmo modelo serve para a
 * bancada e para a mesa; nada é criado durante o jogo.
 */
type Geo = THREE.BufferGeometry;
type U<V> = { value: V };
const TAU = PI * 2, R = 1.12, share = (key: string, make: () => Geo) => memo('acai:g:' + key, () => { const g = make(); g.userData.shared = true; return g; });
/** altura do bico, no espaço da tigela, e a borda dela */
export const ACAI_NOZZLE = 1.95, ACAI_RIM = .94;
type Solid = 'banana' | 'berry' | 'candy';
const isSolid = (id: AcaiTopId): id is Solid => id !== 'milkpowder' && id !== 'syrup';

// ---- forma ----
/** parede de dentro da tigela */
const inner = (r: number) => .3 + .56 * (r / 1.13) ** 3;
/** Creme assentado: monte baixo com uma fita em caracol que termina num biquinho. */
export const height = (x: number, z: number) => {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), q = clamp(r / R, 0, 1), w = (noise3(x * 1.7 + 9, z * 1.7 + 9, 4) - .5) * .16, f = (((r + w * .5) / .4 - a / TAU) % 1 + 1) % 1;
  const lobe = Math.sqrt(1 - (2 * f - 1) ** 2), k = smoothstep(.02, .2, r) * smoothstep(1.02, .86, q);
  return .82 + .3 * (1 - q * q) ** .9 + .13 * k * (lobe - .6) + .13 * Math.exp(-(((x + .02) ** 2 + (z - .02) ** 2) / .013)) + w * .12;
};
const ROWS = 40, COLS = 112;
const pulpGeo = () => share('creme', () => {
  const P: number[] = [], X: number[] = [], I: number[] = [];
  for (let i = 0; i <= ROWS; i++) for (let j = 0; j <= COLS; j++) { const r = i / ROWS * R, a = (j % COLS) / COLS * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; P.push(x, height(x, z), z); X.push(.5 + x / R / 2, .5 - z / R / 2); }
  for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) { const a = i * (COLS + 1) + j, b = a + COLS + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(X, 2)); g.setIndex(I); tidy(g); weldNormals(g); return g;
});

// ---- textura: polpa batida e gelada ----
const TX = 512;
/** veios que acompanham o caracol, grão de gelo e furinhos */
const grain = () => memo('acai:altura', () => Float32Array.from({ length: TX * TX }, (_, i) => {
  const x = ((i % TX) / TX - .5) * 2, y = (Math.floor(i / TX) / TX - .5) * 2, r = Math.hypot(x, y), a = Math.atan2(y, x), c = Math.cos(a), s = Math.sin(a), w = fbm(x * 3 + 9, y * 3 + 9, 2, 3);
  const vein = noise3((r + w * .12) * 34 + 9, c * 2.2 + 9, s * 2.2 + 9), hair = noise3((r + w * .1) * 90 + 9, c * 5 + 9, s * 5 + 9), ice = noise3(x * 74 + 90, y * 74 + 90, 3), pit = smoothstep(.36, .24, fbm(x * 13 + 30, y * 13 + 30, 7, 3));
  return vein * .42 + hair * .2 + ice * .13 + w * .2 - pit * .08;
}));
const gAt = (u: number, v: number) => grain()[Math.min(TX - 1, Math.floor(v * TX)) * TX + Math.min(TX - 1, Math.floor(u * TX))];
const pulpMap = () => colorTex('acai', TX, TX, (u, v) => {
  const h = gAt(u, v), x = u * 2 - 1, y = v * 2 - 1, D = hex('#2b1431'), M = hex('#47264d'), L = hex('#6e4c74'), t = fbm(x * 2.4 + 5, y * 2.4 + 5, 6, 3), k = clamp((h - .5) * 1.7 + .5 + (t - .5) * .7, 0, 1);
  let p = k < .5 ? mixRGB(D, M, k * 2) : mixRGB(M, L, (k - .5) * 2);
  p = mixRGB(p, hex('#6b2747'), .3 * smoothstep(.54, .72, fbm(x * 4 + 40, y * 4 + 40, 8, 3))); // um fundo de frutinha vermelha
  return mixRGB(p, hex('#a98fb0'), .4 * smoothstep(.84, .95, noise3(x * 96 + 200, y * 96 + 200, 5))); // cristais de gelo
});
const pulpN = () => normalTex('acai', TX, TX, 4, gAt);
/** relevo do leite em pó: montinhos (R) e grão (G) */
const dust = () => colorTex('acai-po', 256, 256, (u, v) => { const n = (f: number, s: number, o: number) => { const g = (x: number, y: number) => fbm(x * f + 60, y * f + 60, s, o); return (g(u, v) * (1 - u) * (1 - v) + g(u - 1, v) * u * (1 - v) + g(u, v - 1) * (1 - u) * v + g(u - 1, v - 1) * u * v); }; return [clamp((n(7, 3, 3) - .5) * 2.4 + .5, 0, 1) * 255, clamp((n(58, 5, 2) - .5) * 2.2 + .5, 0, 1) * 255, 128]; });

// ---- colheradas ----
/** cada uma um poço arredondado: x, z, fundo e curvatura. Tiram o alto; depois o que resta vai baixando até o fundo, em quatro vezes. PACE = quantas cabem na refeição. */
const BITES: [number, number, number, number][] = [[-.42, -.42, .62, 1.5], [.46, -.34, .6, 1.5], [.05, .1, .58, 1.4], [-.52, .4, .56, 1.4], [.5, .46, .54, 1.4]], PACE = 9;
const glsl = (l: [number, number, number, number][]) => `vec3 spoon(vec2 p, float k) { vec3 m = vec3(9., 0., 0.); if (k <= 0.) return m; float s = k * ${l.length > 1 ? PACE : 1}.;
  ${l.map(([x, z, y, c], i) => `{ float t = clamp(s - ${i}., 0., 1.); vec2 d = p - vec2(${x.toFixed(3)}, ${z.toFixed(3)}); float y = mix(1.4, ${y.toFixed(3)}, t * (2. - t)) + ${c.toFixed(2)} * dot(d, d); if (t > 0. && y < m.x) m = vec3(y, ${(c * 2).toFixed(2)} * d); }`).join('\n  ')}
  ${l.length > 1 ? 'float l = clamp((k - .48) / .52, 0., 1.) * 4.; l = (floor(l) + smoothstep(0., .7, fract(l))) / 4.; vec2 d = p - vec2(.1, .16) * l; float w = p.x * 6. + p.y * 3., y = mix(.86, .24, l) + .2 * dot(d, d) + .025 * sin(w) + .015 * sin(p.y * 9. - p.x * 4.); if (l > 0. && y < m.x) m = vec3(y, .4 * d + .025 * cos(w) * vec2(6., 3.) + .015 * cos(p.y * 9. - p.x * 4.) * vec2(-4., 9.)); /* o resto vai baixando: nunca sobra uma parede fina em pé */' : ''} return m; }`;
const carved = (x: number, z: number, k: number) => { let m = 9; const s = k * PACE; BITES.forEach(([a, b, y, c], i) => { const t = clamp(s - i, 0, 1); if (t > 0) m = Math.min(m, mix(1.4, y, t * (2 - t)) + c * ((x - a) ** 2 + (z - b) ** 2)); }); return k > .5 ? Math.min(m, mix(.86, .24, (k - .5) * 2)) : m; };

// ---- material ----
const N = 128, dry = () => memo('acai:seco', () => { const t = new THREE.DataTexture(new Uint8Array(8), 2, 2, THREE.RGFormat); t.needsUpdate = true; return t; });
/** uE = colheradas, uF = quanto o creme já assentou na tigela (0 = bola), tM = calda (R) e leite em pó (G) */
interface Uni { uE: U<number>; uF: U<number>; tM: U<THREE.Texture> }
const pulpMat = (key: string, l: [number, number, number, number][], u: Uni, wall: boolean) => {
  const m = new THREE.MeshStandardMaterial({ map: pulpMap(), normalMap: pulpN(), normalScale: new THREE.Vector2(.6, .6), roughness: .66 }), head = `uniform float uE, uF; varying vec3 vO; varying float vH; ${glsl(l)}`, tP = { value: dust() }; m.customProgramCacheKey = () => 'acai:' + key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { tP });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform sampler2D tM; ${head}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vO = position; float r = length(position.xz), y = position.y;
      if (uF < 1.) { float q = r / mix(.62, ${R.toFixed(2)}, uF); y = mix(.38 + 1.02 * sqrt(max(0., 1. - q * q)), y, uF); if (q > 1.) { transformed.xz /= q; y = mix(.38, .7, uF); } } vH = y; // ainda uma bola: o que passa dela dobra para baixo
      y = min(y, spoon(position.xz, uE).x); vec2 w = texture2D(tM, uv).rg; y += (.02 * smoothstep(.4, .9, w.r) + .03 * smoothstep(.35, .9, w.g)) * step(uE, 0.);
      ${wall ? `y = max(y, .22 + .56 * pow(r / 1.13, 3.));` : ''} transformed.y = y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tM, tP; uniform mat3 normalMatrix; ${head} vec3 cutN; float cutK, wet, po; vec2 gS, gP;
        // onde há pó: a máscara dela, quebrada pelo relevo, para a beirada nunca ser um círculo
        float heapAt(float g, vec2 q) { vec2 t = texture2D(tP, q * .55).rg; return g * 1.35 + (t.r - .5) * .55 + (t.g - .5) * .3 - .42; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        cutN = spoon(vO.xz, uE); cutK = uE > 0. ? smoothstep(-.012, .012, vH - cutN.x) : 0.; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.18 + vec3(.012, .002, .014), cutK);
        const float e = ${(1.4 / N).toFixed(5)}, E = ${(1.4 / N * 2 * R).toFixed(5)}; vec2 q = vO.xz, m0 = texture2D(tM, vMapUv).rg, mx = texture2D(tM, vMapUv + vec2(e, 0.)).rg, mz = texture2D(tM, vMapUv - vec2(0., e)).rg;
        gS = vec2(mx.r - m0.r, mz.r - m0.r) / E; wet = smoothstep(.44, .5, m0.r) * (1. - cutK);
        float h = m0.g > .02 ? heapAt(m0.g, q) : -1.; gP = m0.g > .02 ? vec2(heapAt(mx.g, q + vec2(E, 0.)) - h, heapAt(mz.g, q + vec2(0., E)) - h) / E : vec2(0.); po = smoothstep(.0, .1, h) * (1. - cutK);
        float grit = m0.g > .02 ? texture2D(tP, q * 1.7).g : 0.; po = max(po, step(.62 - .3 * m0.g, grit) * smoothstep(.02, .2, m0.g) * .85 * (1. - cutK)); // poeirinha solta em volta
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.8, .69, .56), vec3(1., .94, .8), smoothstep(-.05, .35, h) * .75 + grit * .25), po);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.075, .022, .008), vec3(.125, .04, .013), smoothstep(.5, .95, m0.r)), wet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, .95, po), .26, wet);')
      .replace('#include <normal_fragment_maps>', `vec3 flat0 = normal;\n#include <normal_fragment_maps>
        if (uF < 1.) normal = normalize(mix(normalize(normalMatrix * vec3(vO.x, .5, vO.z)), normal, uF * uF));
        if (cutK > 0.) normal = normalize(mix(normal, normalize(normalMatrix * vec3(mapN.x * .55 - cutN.y, 1., -mapN.y * .55 - cutN.z)), cutK));
        normal = normalize(mix(normal, normalize(flat0 - normalMatrix * vec3(gP.x, 0., gP.y) * .11), po));
        normal = normalize(mix(normal, normalize(flat0 - normalMatrix * vec3(gS.x, 0., gS.y) * .13 * smoothstep(1., .55, texture2D(tM, vMapUv).r)), wet));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .07 * (1. - wet);');
  };
  return m;
};

// ---- tigela de coco ----
const shellMap = () => colorTex('acai-coco', 512, 256, (u, v) => { const c = Math.cos(u * TAU), s = Math.sin(u * TAU), f = noise3(c * 26 + 40, s * 26 + 40, v * 3.4 + 2), g = noise3(c * 60 + 90, s * 60 + 90, v * 7), b = fbm(c * 2.4 + 9, s * 2.4 + 9, v * 3, 3), k = clamp(f * .55 + g * .3 + (b - .5) * .7 + .08, 0, 1); return mixRGB(mixRGB(hex('#5b3520'), hex('#8c5a36'), k), hex('#c69a68'), .5 * smoothstep(.72, .9, g)); });
const shellN = () => normalTex('acai-coco', 512, 256, 2.4, (u, v) => { const c = Math.cos(u * TAU), s = Math.sin(u * TAU); return noise3(c * 26 + 40, s * 26 + 40, v * 3.4 + 2) * .6 + noise3(c * 60 + 90, s * 60 + 90, v * 7) * .4; });
/** meia casca de coco: fibra por fora, polpa branca na borda e por dentro */
export function makeCoconut(): THREE.Group {
  return cached('acaiCoco', () => {
    const out = tidy(wobble(lathe([[0, .02], [.42, .02], [.48, 0], [.58, .012], [.78, .11], [.96, .28], [1.1, .5], [1.185, .75], [1.205, .9], [1.203, .93], [1.185, .945]], 64), .02, 2.2, 3)), wall: number[][] = [];
    for (let i = 0; i <= 9; i++) { const r = i / 9 * 1.085; wall.unshift([r, inner(r) - .03]); }
    const flesh = tidy(wobble(lathe([[1.196, .93], [1.192, .952], [1.17, .966], [1.14, .964], [1.115, .94], [1.103, .88], ...wall], 64), .008, 2.6, 5)); weldNormals(out); weldNormals(flesh);
    return group(contact(.95, .95, .6), mesh(out, memo('acai:cascaM', () => new THREE.MeshStandardMaterial({ map: shellMap(), normalMap: shellN(), normalScale: new THREE.Vector2(.8, .8), roughness: .82 }))), mesh(flesh, mat.paint('#fff3dd', .62)));
  });
}

// ---- pedaços ----
const SIZE: Record<Solid, number> = { banana: .275, berry: .3, candy: .135 }, WIDE: Record<Solid, number> = { banana: 1.08, berry: .98, candy: 1.05 }, FAT: Record<Solid, number> = { banana: 1.75, berry: 1.5, candy: 1.05 };
interface Plan { n: number; id: Solid; at: Float32Array; x: Float32Array; z: Float32Array; m: THREE.Matrix4[] }
/** onde assenta cada pedaço: espalhados por igual, sem encostar um no outro nem na borda, deitados na ladeira do creme */
const plans = (l: Solid[]): Plan[] => memo('acai:lugares' + l.join(), () => {
  const r = rng(l.length * 11 + l.reduce((a, i) => a + i.charCodeAt(1), 0)), c = l.includes('candy'), f = l.length - (c ? 1 : 0), many = (i: Solid) => i === 'candy' ? [28, 14, 9][f] : f > 1 ? c ? 3 : 4 : c ? 5 : 8, P: { id: Solid; x: number; z: number; s: number }[] = [];
  const big = l.filter(i => i !== 'candy'); for (let k = 0; k < 8; k++) for (const id of big) if (k < many(id)) P.push({ id, x: 0, z: 0, s: SIZE[id] }); const nb = P.length; P.forEach((p, i) => { const q = Math.sqrt((i + .6) / nb) * .84, a = i * 2.39996 + 1.1; p.x = Math.cos(a) * q; p.z = Math.sin(a) * q; });
  if (c) for (let i = 0; i < many('candy'); i++) { const q = Math.sqrt(r()) * .95, a = r() * TAU; P.push({ id: 'candy', x: Math.cos(a) * q, z: Math.sin(a) * q, s: SIZE.candy }); }
  for (let t = 0; t < 900; t++) for (let i = 0; i < P.length; i++) {
    const a = P[i]; for (let j = 0; j < i; j++) { const b = P[j], dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz) || 1e-3, o = (a.s + b.s) * 1.03 - d; if (o > 0) { const w = a.s > b.s * 1.5 ? .1 : b.s > a.s * 1.5 ? .9 : .5, k = o * .5 / d; a.x += dx * k * w; a.z += dz * k * w; b.x -= dx * k * (1 - w); b.z -= dz * k * (1 - w); } }
    const d = Math.hypot(a.x, a.z), top = 1.07 - a.s; if (d > top) { a.x *= top / d; a.z *= top / d; }
  }
  return l.map(id => {
    const q = P.filter(p => p.id === id), m = q.map(p => {
      // plano que melhor encosta no creme embaixo dele
      let sx = 0, sz = 0, s = 0, hi = -9; const e = p.s * .85, H: number[][] = []; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, dx = Math.cos(a) * e, dz = Math.sin(a) * e, h = height(p.x + dx, p.z + dz); s += h / 12; sx += h * dx; sz += h * dz; H.push([dx, dz, h]); } H.push([0, 0, height(p.x, p.z)]); sx /= 6 * e * e; sz /= 6 * e * e; for (const [dx, dz, h] of H) hi = Math.max(hi, h - sx * dx - sz * dz);
      const nrm = new THREE.Vector3(-sx, 1, -sz).normalize(), Q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * TAU)), w = WIDE[id] * (.96 + r() * .08), y = mix(s, hi, .45) + (id === 'candy' ? .045 : .012);
      return new THREE.Matrix4().compose(new THREE.Vector3(p.x, y, p.z), Q, new THREE.Vector3(w, w * FAT[id], w));
    });
    return { id, n: q.length, x: Float32Array.from(q, p => p.x), z: Float32Array.from(q, p => p.z), at: Float32Array.from(q, () => r()), m };
  });
});
const pieceGeo = (id: Solid) => id === 'candy' ? candyGeo() : fruitSlice(id).geo, pieceMat = (id: Solid) => id === 'candy' ? candyMat() : fruitSlice(id).mat;
const NO = 1e6, FALL = .34, M4 = new THREE.Matrix4(), MR = new THREE.Matrix4(), EU = new THREE.Euler(), OFF = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

// ---- o açaí ----
export interface AcaiObj {
  obj: THREE.Group;
  /** 0 = tigela vazia; o creme cai (até .25) e assenta girando até o redemoinho pronto */
  setFill(k: number): void;
  /** chame a cada quadro com o dedo em cima: a cobertura cai só ali. Devolve quanto já tem, 0..1 (com .7 está pronto) */
  paint(id: AcaiTopId, x: number, z: number, dt: number): number;
  /** o que ela já pôs, para `makeAcai(tops, got)` repetir no prato do cliente */
  got(id: AcaiTopId): Uint8Array;
  /** o que está caindo: pedaços, fio de calda, pó. Uma vez por quadro, na bancada */
  update(dt: number): void;
  /** colheradas: o creme some de cima para baixo e leva os pedaços que estão nele */
  setEaten(k: number): void;
}
/** Tigela com as coberturas `tops`. Sem `got`, começa sem nenhuma (a bancada) ou, com `full`, completas (ícone, vitrine). */
export function makeAcai(tops: AcaiTopId[], got?: (id: AcaiTopId) => Uint8Array | undefined, full = false): AcaiObj {
  const soft = tops.some(i => !isSolid(i)), px = new Uint8Array(soft ? N * N * 2 : 0), tex = soft ? new THREE.DataTexture(px, N, N, THREE.RGFormat) : dry(), u: Uni = { uE: { value: 0 }, uF: { value: 1 }, tM: { value: tex } };
  if (soft) { tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true; }
  const cream = mesh(pulpGeo(), pulpMat('creme', BITES, u, true)), obj = group(makeCoconut(), cream); cream.castShadow = false; cream.frustumCulled = false; if (soft) obj.userData.free = () => tex.dispose();
  const solids = plans(ACAI_TOPS.filter((i): i is Solid => tops.includes(i) && isSolid(i))).map(p => {
    const o = new THREE.InstancedMesh(pieceGeo(p.id), pieceMat(p.id), p.n); if (p.id === 'candy') o.instanceColor = candyColors(CANDY_MAX); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; obj.add(o);
    for (let i = 0; i < p.n; i++) o.setMatrixAt(i, ZERO); o.visible = false; return { ...p, o, t: new Float32Array(p.n).fill(NO), from: new Float32Array(p.n * 2), next: 0 };
  });
  // no ar: fio de calda e poeira
  const live = !got && !full, fio = live && tops.includes('syrup') ? mesh(share('fio', () => tidy(new THREE.CylinderGeometry(.036, .024, 1, 10, 1, true).translate(0, .5, 0))), memo('acai:fioM', () => { const m = streamMat().clone(); m.color.setRGB(.1, .032, .011); return m; })) : null, NP = 90;
  const po = live && tops.includes('milkpowder') ? new THREE.InstancedMesh(share('grao', () => new THREE.IcosahedronGeometry(.016, 0)), memo('acai:graoM', () => new THREE.MeshStandardMaterial({ color: '#fff4dc', roughness: 1, emissive: '#4a4236' })), NP) : null, seed = rng(3), P = Array.from({ length: po ? NP : 0 }, () => [Math.sqrt(seed()) * .3, seed() * TAU, seed(), .6 + seed() * .9, 0]);
  for (const o of [fio, po]) if (o) { o.castShadow = o.receiveShadow = false; o.frustumCulled = false; o.visible = false; obj.add(o); }
  let clock = 0, lx = 9, lz = 9, since = 9, last: AcaiTopId | null = null, hx = 0, hz = 0, floor = 0; const cov = [0, 0];
  const put = (p: typeof solids[0], i: number) => { p.o.setMatrixAt(i, p.m[i]); p.o.instanceMatrix.needsUpdate = true; p.o.visible = true; };
  /** passa a calda ou o pó do ponto anterior até este */
  const brush = (ch: number, x: number, z: number, px0: number, pz0: number, dt: number) => {
    const B = ch ? .4 : .185, dx = x - px0, dz = z - pz0, L = dx * dx + dz * dz || 1, c = (v: number) => clamp(Math.floor((v / R + 1) / 2 * N), 0, N - 1), i0 = c(Math.min(x, px0) - B), i1 = c(Math.max(x, px0) + B), j0 = c(Math.min(z, pz0) - B), j1 = c(Math.max(z, pz0) + B), slow = ch ? clamp(dt * 9 / Math.max(1, Math.sqrt(L) / B), 0, 1) : 1; let ch_ = false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = ((i + .5) / N * 2 - 1) * R, Z = ((j + .5) / N * 2 - 1) * R; if (X * X + Z * Z > 1.17) continue; const t = clamp(((X - px0) * dx + (Z - pz0) * dz) / L, 0, 1), d = Math.hypot(X - px0 - dx * t, Z - pz0 - dz * t); if (d > B) continue;
      const o = ((N - 1 - j) * N + i) * 2 + ch, a = px[o], v = ch ? Math.min(255, a + Math.ceil(255 * slow * smoothstep(B, B * .15, d))) : Math.max(a, 255 * smoothstep(B, B * .2, d)); if (v <= a) continue; px[o] = v; ch_ = true; if (a < 118 && px[o] >= 118) cov[ch]++;
    }
    if (ch_) tex.needsUpdate = true;
  };
  const GOAL = [.26, .66].map(k => k * PI / 4 * N * N);
  const self: AcaiObj = {
    obj,
    setFill(k) { k = clamp(k, 0, 1); cream.visible = k > 0; const f = clamp((k - .25) / .75, 0, 1); u.uF.value = 1 - (1 - f) ** 2; cream.position.y = 1.1 * (1 - clamp(k / .25, 0, 1) ** 2); cream.rotation.y = -(1 - u.uF.value) * 3.2; },
    paint(id, x, z, dt) {
      if (id !== last || since > .12) { lx = x; lz = z; } last = id; since = 0; hx = x; hz = z; floor = Math.hypot(x, z) < R ? height(x, z) : .05; const ax = lx, az = lz; lx = x; lz = z;
      if (!isSolid(id)) { const c = id === 'syrup' ? 0 : 1; brush(c, x, z, ax, az, dt); return Math.min(1, cov[c] / GOAL[c]); }
      const p = solids.find(s => s.id === id)!, near = id === 'candy' ? .36 : .5, dx = x - ax, dz = z - az, L = dx * dx + dz * dz || 1; p.next -= dt; let done = 0; for (let i = 0; i < p.n; i++) if (p.t[i] < NO) done++;
      while (p.next <= 0) { // um de cada vez, o mais perto do dedo primeiro
        let b = -1, m = near; for (let i = 0; i < p.n; i++) { if (p.t[i] < NO) continue; const t = clamp(((p.x[i] - ax) * dx + (p.z[i] - az) * dz) / L, 0, 1), d = Math.hypot(p.x[i] - ax - dx * t, p.z[i] - az - dz * t); if (d < m) { m = d; b = i; } }
        if (b < 0) { p.next = 0; break; } p.t[b] = clock; p.from[b * 2] = x + (p.at[b] - .5) * .2; p.from[b * 2 + 1] = z + (p.at[b] * 7 % 1 - .5) * .2; p.next += id === 'candy' ? .035 : .1; done++;
      }
      return done / p.n;
    },
    got(id) { if (isSolid(id)) { const p = solids.find(s => s.id === id)!; return Uint8Array.from(p.t, t => t < NO ? 1 : 0); } const c = id === 'syrup' ? 0 : 1; return Uint8Array.from({ length: N * N }, (_, i) => px[i * 2 + c]); },
    update(dt) {
      clock += dt; since += dt;
      for (const p of solids) for (let i = 0; i < p.n; i++) {
        const e = clock - p.t[i]; if (e < 0 || e > FALL * 2 + dt) continue; const f = clamp(e / FALL, 0, 1), b = clamp(e / FALL - 1, 0, 1), m = p.m[i].elements; if (b >= 1) { put(p, i); continue; }
        M4.copy(p.m[i]).setPosition(0, 0, 0).premultiply(MR.makeRotationFromEuler(EU.set((1 - f) * (2 + p.at[i] * 3), 0, (1 - f) * (p.at[i] - .5) * 6))); OFF.set(mix(p.from[i * 2], m[12], f), mix(ACAI_NOZZLE - .1, m[13], f * f) + Math.sin(b * PI) * .05 * (1 - b), mix(p.from[i * 2 + 1], m[14], f)); M4.setPosition(OFF); p.o.setMatrixAt(i, M4); p.o.instanceMatrix.needsUpdate = true; p.o.visible = true;
      }
      if (fio) { const top = mix(ACAI_NOZZLE, floor, clamp((since - .05) / .16, 0, 1)); fio.visible = last === 'syrup' && top > floor + .02; if (fio.visible) { fio.position.set(hx, floor, hz); fio.scale.set(1, top - floor, 1); } }
      if (po) { let on = false; for (let i = 0; i < NP; i++) { const q = P[i]; if (last === 'milkpowder' && since < .05 && q[4] <= 0) q[4] = 1; if (q[4] <= 0) { po.setMatrixAt(i, ZERO); continue; } on = true; q[2] += dt * 2.4; if (q[2] >= 1) { q[2] %= 1; if (last !== 'milkpowder' || since >= .05) q[4] = 0; } const y = mix(ACAI_NOZZLE, floor, q[2] ** 1.6); M4.makeScale(q[3], q[3] * 1.5, q[3]).setPosition(hx + Math.cos(q[1]) * q[0], y, hz + Math.sin(q[1]) * q[0]); po.setMatrixAt(i, M4); } po.visible = on; po.instanceMatrix.needsUpdate = true; }
    },
    setEaten(k) {
      k = clamp(k, 0, 1); u.uE.value = k; cream.visible = k < 1;
      for (const p of solids) { let any = false; for (let i = 0; i < p.n; i++) { if (p.t[i] >= NO) continue; const m = p.m[i].elements, s = SIZE[p.id] * .55, gone = k > 0 && [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]].some(([a, b]) => carved(m[12] + a, m[14] + b, k) < m[13] - .02); p.o.setMatrixAt(i, gone ? ZERO : p.m[i]); any ||= !gone; } p.o.visible = any; p.o.instanceMatrix.needsUpdate = true; }
    },
  };
  if (got || full) for (const id of tops) { // na mesa: exatamente o que ela pôs
    const g = got?.(id); if (isSolid(id)) { const p = solids.find(s => s.id === id)!; for (let i = 0; i < p.n; i++) if (!g || g[i]) { p.t[i] = -9; put(p, i); } continue; }
    const c = id === 'syrup' ? 0 : 1; if (g) for (let i = 0; i < N * N; i++) px[i * 2 + c] = g[i];
    else for (let k = 0, a = 0, b = 0; k <= 90; k++) { const t = k / 90, x = c ? Math.cos(k * .5) * .62 * Math.sqrt(t) : Math.sin(k * .235) * Math.sqrt(1 - (t * 1.7 - .85) ** 2) * .95, z = c ? Math.sin(k * .5) * .62 * Math.sqrt(t) : t * 1.7 - .85; brush(c, x, z, k ? a : x, k ? b : z, .05); a = x; b = z; }
  }
  return self;
}

// ---- na bancada ----
const HOLE: [number, number, number, number][] = [[.02, .02, .62, .95]];
/** balde do açaí; `dig(k)` = o buraco que a colher deixa */
export function makeAcaiTub(): { obj: THREE.Group; dig(k: number): void } {
  const box = cached('acaiBalde', () => {
    const g = (l: number[][]) => { const q = tidy(lathe(l, 52)); weldNormals(q); return q; };
    return group(contact(1, 1, .6), mesh(g([[0, 0], [.92, 0], [.955, .02], [.965, .1], [1.0, .62], [1.045, .635], [1.06, .665], [1.055, .7], [1.03, .715], [1.0, .7], [.985, .6], [.97, .45]]), mat.enamel('#f3e6d3')), mesh(g([[.976, .2], [.986, .21], [1.007, .47], [.995, .48]]), mat.paint('#8a5a97', .7)));
  }), u: Uni = { uE: { value: 0 }, uF: { value: 1 }, tM: { value: dry() } }, top = mesh(pulpGeo(), pulpMat('balde', HOLE, u, false), [0, -.02, 0], [0, 0, 0], [.985 / R, .82, .985 / R]); top.castShadow = false;
  return { obj: group(box, top), dig(k) { u.uE.value = clamp(k, 0, 1); } };
}
/** Colherona com uma bola de açaí, já no tamanho dela. `ball` some quando o creme cai na tigela. */
export function makeAcaiScoop(): { obj: THREE.Group; ball: THREE.Object3D } {
  const ball = mesh(ballGeo(), memo('acai:bolaM', () => new THREE.MeshStandardMaterial({ map: pulpMap(), normalMap: pulpN(), normalScale: new THREE.Vector2(.7, .7), roughness: .66 }))); ball.scale.setScalar(1.02); const obj = group(ball, makeScooper()); return { obj, ball };
}
/** montinho de rodelas no potinho; as de cima vão embora antes */
const heap = (id: 'banana' | 'berry') => memo('acai:pote' + id, () => {
  const r = rng(id === 'banana' ? 4 : 8), l: THREE.Matrix4[] = [], L: [number, number, number][] = id === 'banana' ? [[6, .4, .24], [5, .3, .36], [2, .13, .47]] : [[6, .38, .25], [5, .28, .37], [2, .13, .47]];
  L.forEach(([n, d, y], k) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + k * .7, t = .16 + r() * .2, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)), k === 2 ? t : -t * (k ? .3 : 1)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * TAU, 0))); l.push(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * d, y + r() * .03 + i * .004, Math.sin(a) * d), q, new THREE.Vector3(1, 1.6, 1).multiplyScalar(id === 'banana' ? .92 : .9))); } }); return l;
});
/** Onde ela pega cada cobertura. `o` = o que vai na mão; `rest` = o que fica na bancada (a tigela do leite em pó); `lip` e `tip` = bico e inclinação; `left(k)` = quanto ainda tem. */
export interface AcaiSource { o: THREE.Group; rest?: THREE.Group; lip: Vec; tip: number; left(k: number): void }
const powderMat = () => memo('acai:poM', () => new THREE.MeshStandardMaterial({ color: '#fff3dc', roughness: 1, normalMap: pulpN(), normalScale: new THREE.Vector2(.5, .5) }));
const mound = (key: string, r: number, y: number, h: number) => share(key, () => { const p: number[][] = []; for (let i = 0; i <= 10; i++) { const q = i / 10; p.push([r * (1 - q), y + h * (1 - (1 - q) ** 1.8)]); } const g = tidy(wobble(lathe(p, 36), .035, 4, 7)); weldNormals(g); return g; });
export function makeAcaiSource(id: AcaiTopId): AcaiSource {
  if (id === 'syrup') return { o: makeSweet('syrup'), lip: JUG_LIP, tip: 1.2, left() { /* a jarrinha é funda */ } };
  if (id === 'milkpowder') return {
    o: cached('acaiPeneira', () => { // peneirinha de cabo de madeira, cheia
      const wire = memo('acai:tela', () => new THREE.MeshStandardMaterial({ map: drawTex('acai-tela', 256, 256, (g, w, h) => { g.fillStyle = '#f6ead2'; g.fillRect(0, 0, w, h); for (const [c, l, o] of [['#8b8f92', 7, 1.5], ['#dfe3e4', 3.5, 0]] as const) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); for (let i = 0; i <= 16; i++) { g.moveTo(i * 16 + o, 0); g.lineTo(i * 16 + o, h); g.moveTo(0, i * 16 + o); g.lineTo(w, i * 16 + o); } g.stroke(); } }), roughness: .5, side: THREE.DoubleSide }));
      const arc: number[][] = []; for (let i = 0; i <= 9; i++) { const a = -PI / 2 + i / 9 * PI / 2; arc.push([Math.cos(a) * .4, .3 + Math.sin(a) * .28]); } const net = tidy(lathe(arc, 32)), p = net.attributes.position, uv = net.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, .5 + p.getX(i) * 1.15, .5 + p.getZ(i) * 1.15); weldNormals(net);
      const hd = (t: number): Vec => [.4 + t * .8, .31 + t * .3, -.3 - t * .62];
      return group(mesh(net, wire), mesh(tidy(new THREE.TorusGeometry(.405, .03, 8, 34).rotateX(PI / 2)), mat.steel('#c9cccc', .34), [0, .31, 0]), mesh(mound('montePeneira', .385, .3, .15), powderMat()), mesh(tidy(tube([[.3, .31, -.24], hd(0), hd(.3)], .032, 6, 7)), mat.steel('#c9cccc', .34)), mesh(tidy(tube([hd(.22), hd(.5), hd(1)], t => t < .02 || t > .98 ? .03 : .07 + .012 * Math.sin(t * 3), 14, 10)), mat.wood('mel')));
    }), rest: cached('acaiPo', () => group(makeBowl(.66, .48, '#5b87a5'), mesh(mound('monteTigela', .61, .38, .13), powderMat()))), lip: [0, .02, 0], tip: .12, left() { /* a tigela é funda */ } };
  if (id === 'candy') { const p = makeCandyPile(), g = group(makeBowl(.74, .4, '#edb947'), p.obj); g.scale.setScalar(.86); return { o: group(g), lip: [-.6, .34, 0], tip: 1.35, left(k) { p.show(Math.max(k > 0 ? 1 : 0, Math.round(p.n * k))); } }; }
  const l = heap(id), o = new THREE.InstancedMesh(pieceGeo(id), pieceMat(id), l.length); l.forEach((m, i) => o.setMatrixAt(i, m)); o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
  return { o: group(makeBowl(.64, .36, id === 'banana' ? '#70a99d' : '#efe0c4'), o), lip: [-.6, .34, 0], tip: 1.35, left(k) { o.count = Math.ceil(l.length * k); o.visible = k > 0; } };
}
/** Ícone do leite em pó: a tigela cheia com a peneirinha em cima. */
export function makePowderIcon(): THREE.Group { const s = makeAcaiSource('milkpowder'); s.o.position.set(.02, .44, .0); return group(s.rest!, s.o); }
