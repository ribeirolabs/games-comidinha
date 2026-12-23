import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, lathe, paint } from '../core/shapes';
import { bumps, colorTex, drawTex, hex, memo, mixRGB, normalTex, rep, tileNoise } from '../core/textures';
import { clamp, fbm, group, mesh, mix, noise3, PI, rng, smoothstep } from '../core/util';
import { makeBurgerOnion, makeHotOnion, OH } from './onion';
import { tidy, weldNormals } from './leve';
import type { ExtraId, SnackId } from './types';

/**
 * Modo lanche: hambúrguer em camadas e cachorro-quente com molhos.
 * Cada recheio sai do pão num lugar próprio (pontas do queijo na frente e dos lados, tomates nas diagonais,
 * alface com ondas maiores entre os tomates), então todos aparecem vistos de cima, em qualquer ordem.
 */
type RGB = [number, number, number];
type V3 = [number, number, number];
type Three<T> = [T, T, T];
type Geo = THREE.BufferGeometry;
export type PartId = 'bunBottom' | 'bunTop' | 'patty' | 'cheese' | 'lettuce' | 'tomato' | 'onion' | 'hotonion' | 'hotbun' | 'sausage';
export interface Part {
  obj: THREE.Group;
  /** quanto sobe a pilha */
  h: number;
  /** 0 cru, 1 no ponto, 2 queimado (só carne e salsicha mudam) */
  setDone(v: number): void;
  /** queijo e alface: 0 = solto na bancada, 1 = caído por cima da pilha */
  fit?(k: number): void;
}
export type SauceId = 'ketchup' | 'mustard' | 'mayo';
export const isSauce = (id: string): id is SauceId => id === 'ketchup' || id === 'mustard' || id === 'mayo';

const N2 = (k: number) => new THREE.Vector2(k, k);
const share = <T extends Geo>(key: string, f: () => T): T => memo('snack:g:' + key, () => { const g = tidy(f()); g.userData.shared = true; g.computeBoundingSphere(); return g; });
const C = (...c: string[]) => c.map(hex);
/** Ruído em tabela, que repete: rápido por pixel. */
function N(u: number, v: number) {
  const S = 128, t = memo('snack:ruido', () => Float32Array.from({ length: S * S }, (_, i) => tileNoise((i % S) / S, Math.floor(i / S) / S, 7, 3, 4)));
  u = (u - Math.floor(u)) * S; v = (v - Math.floor(v)) * S; const x = Math.floor(u), y = Math.floor(v), a = u - x, b = v - y, X = (x + 1) % S, Y = (y + 1) % S, p = (y % S) * S, q = Y * S;
  return clamp((mix(mix(t[p + x % S], t[p + X], a), mix(t[q + x % S], t[q + X], a), b) - .5) * 1.8 + .5, 0, 1);
}
/** Grãos irregulares: [distância ao centro 0..1, sorteio do grão]. */
function cell(x: number, y: number): [number, number] {
  const X = Math.floor(x), Y = Math.floor(y); let d = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const a = X + i, b = Y + j, q = Math.hypot(a + .15 + noise3(a, b, 7) * .7 - x, b + .15 + noise3(a, b, 19) * .7 - y); if (q < d) { d = q; id = noise3(a, b, 31); }
  }
  return [clamp(d / .8, 0, 1), id];
}

// ---- material de três estados (cru, no ponto, queimado), com a mudança entrando em manchas ----
interface Tri { m: THREE.MeshPhysicalMaterial; set(v: number): void }
const mix3 = (a: Three<number>, v: number) => v < 1 ? mix(a[0], a[1], v) : mix(a[1], a[2], v - 1);
function tri(o: { maps: Three<THREE.Texture>; normal: THREE.Texture; rough: Three<number>; coat: Three<number>; bump: Three<number>; glow: Three<number>; freq: number }): Tri {
  const uDone = { value: 0 }, uG = { value: 0 }, m = new THREE.MeshPhysicalMaterial({ map: o.maps[0], normalMap: o.normal, clearcoat: .5, clearcoatRoughness: .3 });
  m.customProgramCacheKey = () => 'snack:tri';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uDone, uG, uF: { value: o.freq }, uM1: { value: o.maps[1] }, uM2: { value: o.maps[2] } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTp = transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vTp; uniform float uDone, uF, uG; uniform sampler2D uM1, uM2;
        float th(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float tn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(th(i), th(i + vec3(1,0,0)), f.x), mix(th(i + vec3(0,1,0)), th(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(th(i + vec3(0,0,1)), th(i + vec3(1,0,1)), f.x), mix(th(i + vec3(0,1,1)), th(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `
        float tN = tn((vTp + 7.) * uF) * .65 + tn((vTp + 3.) * uF * 2.7) * .35;
        float tA = smoothstep(0., 1., clamp(uDone * 1.5 - tN * .5, 0., 1.)), tB = smoothstep(0., 1., clamp((uDone - 1.) * 1.5 - tN * .5, 0., 1.));
        diffuseColor.rgb *= mix(mix(texture2D(map, vMapUv).rgb, texture2D(uM1, vMapUv).rgb, tA), texture2D(uM2, vMapUv).rgb, tB);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uG;');
  };
  return { m, set(v) { uDone.value = v; uG.value = mix3(o.glow, v); m.roughness = mix3(o.rough, v); m.clearcoat = Math.max(.01, mix3(o.coat, v)); m.normalScale.setScalar(mix3(o.bump, v)); } };
}

// ---- geometria ----
/** Curva suave por pontos [raio, altura], em n trechos. */
const soft = (p: [number, number][], n: number) => new THREE.SplineCurve(p.map(q => new THREE.Vector2(q[0], q[1]))).getSpacedPoints(n).map(v => [Math.max(0, v.x), v.y] as [number, number]);
/** Peça redonda com textura vista de cima: o desenho continua descendo pela lateral. `uv` = raio da textura; `move` deforma. */
function round(p: [number, number][], seg: number, uv: number, move?: (x: number, y: number, z: number, o: THREE.Vector3) => void): Geo {
  const g = lathe(p, seg), a = g.attributes.position, t = g.attributes.uv, n = p.length, d = [0], v = new THREE.Vector3(); for (let j = 1; j < n; j++) d.push(d[j - 1] + Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]));
  const start = p[0][0], end = p[n - 1][0]; // peça aberta: conta a distância a partir do lado que chega ao centro
  for (let i = 0; i < a.count; i++) {
    const j = i % n, w = Math.floor(i / n) / seg * PI * 2, q = Math.min(start < .01 ? d[j] : 9, end < .01 ? d[n - 1] - d[j] : 9) / uv * .5; t.setXY(i, .5 + Math.sin(w) * q, .5 - Math.cos(w) * q);
    if (move) { v.set(a.getX(i), a.getY(i), a.getZ(i)); move(v.x, v.y, v.z, v); a.setXYZ(i, v.x, v.y, v.z); }
  }
  weldNormals(g); return g;
}
/** Folha de pontos f(i, j), com normais suaves. */
function sheet(nu: number, nv: number, f: (u: number, v: number) => V3, uv: (u: number, v: number, p: V3) => [number, number], flip = false): Geo {
  const p: number[] = [], t: number[] = [], ix: number[] = [], W = nv + 1;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = f(i / nu, j / nv); p.push(...q); t.push(...uv(i / nu, j / nv, q)); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * W + j, b = a + W; if (flip) ix.push(a, a + 1, b, b, a + 1, b + 1); else ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix); weldNormals(g); return g;
}
/** Guarda a forma `b` como destino da forma `a`: a placa de vídeo faz a passagem, sem mexer em vértice. */
function morph(a: Geo, b: Geo): Geo {
  a = tidy(a); const d = (k: string) => { const p = a.attributes[k].array, q = b.attributes[k].array, r = new Float32Array(p.length); for (let i = 0; i < r.length; i++) r[i] = q[i] - p[i]; return new THREE.BufferAttribute(r, 3); };
  a.morphAttributes.position = [d('position')]; a.morphAttributes.normal = [d('normal')]; a.morphTargetsRelative = true; return a;
}
const still = () => { /* não muda no fogo */ };

// ---- pão ----
const crust = () => memo('snack:casca', () => new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: .56, normalScale: N2(.5),
  map: colorTex('snack:casca', 512, 512, (u, v) => { const n = N(u * 2, v * 2), f = N(u * 7, v * 7), k = 1 - smoothstep(.35, .95, n) * .16 - smoothstep(.6, 1, f) * .14; return [255 * k, 250 * k * k, 244 * k * k * k]; }),
  normalMap: normalTex('snack:casca', 256, 256, 1.6, (u, v) => N(u * 2, v * 2) * .5 + N(u * 6, v * 6) * .35),
}));
/** Miolo: creme, com furinhos e a beirada tostada na chapa. */
const crumb = () => memo('snack:miolo', () => {
  const [A, B, T, D, H] = C('#fbe9c2', '#f3d69d', '#d99b4f', '#c98a45', '#d9b071');
  const hole = (u: number, v: number) => { const [d, id] = cell(u * 26, v * 26), [e, ie] = cell(u * 60 + 9, v * 60); return Math.max((1 - smoothstep(.12 + id * .3, .3 + id * .38, d)) * (id > .45 ? 1 : .25), (1 - smoothstep(.2, .5, e)) * (ie > .5 ? .5 : 0)); };
  return new THREE.MeshStandardMaterial({
    roughness: .92, normalScale: N2(.8), emissive: '#5a3c18', emissiveIntensity: .22,
    map: colorTex('snack:miolo', 512, 512, (u, v) => { const r = Math.hypot(u - .5, v - .5) * 2, n = N(u, v); let c = mixRGB(A, B, n); c = mixRGB(c, T, smoothstep(.62, 1.02, r + (n - .5) * .3) * .62); c = mixRGB(c, D, smoothstep(.93, 1, r) * .6); return mixRGB(c, H, hole(u, v) * .6); }),
    normalMap: normalTex('snack:miolo', 512, 512, 2.4, (u, v) => .6 - hole(u, v) * .55 + N(u * 3, v * 3) * .2),
  });
});
const col = (c: string) => new THREE.Color(c);
/** Casca dourada: clara embaixo, bem assada em cima. t = 0 (clara) .. 1 (assada). */
function bake(g: Geo, t: (x: number, y: number, z: number) => number): Geo {
  const k = [col('#f3cf92'), col('#e5a452'), col('#c87a2e'), col('#ac5d1f')];
  return paint(g, (x, y, z, _n, o) => { const q = clamp(t(x, y, z) + (fbm(x * 2.2 + 9, y * 2.2, z * 2.2 + 9, 3) - .5) * .5, 0, .999) * 3, i = Math.floor(q); o.copy(k[i]).lerp(k[i + 1], q - i); });
}
const lump = (amp: number, f = 1.5, s = 0) => (x: number, y: number, z: number, o: THREE.Vector3) => { const k = 1 + (fbm(x * f + 20 + s, y * f + 20, z * f + 20, 2) - .5) * 2 * amp; o.set(x * k, y * (1 + (k - 1) * .6), z * k); };
const TOP_H = .64, domeP: [number, number][] = [[.86, .0], [.94, .035], [.985, .13], [.965, .25], [.86, .4], [.66, .53], [.36, .615], [0, TOP_H]];
function bunTopGeo(): Geo {
  const mv = lump(.035, 1.3), g = bake(round(soft(domeP, 15), 48, .9, mv), (_x, y) => smoothstep(.03, .6, y) * .95), l = [g], r = rng(8), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), t = new THREE.Quaternion(), M = new THREE.Matrix4();
  // gergelim: gotinhas creme deitadas na casca, na mesma malha
  const prof = new THREE.SplineCurve(domeP.map(p => new THREE.Vector2(...p))), at = (rad: number) => { let a = 0, b = 1; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (prof.getPoint(m).x > rad || m < .3) a = m; else b = m; } return prof.getPoint(a).y; };
  const seed = ball(1, 6, 4); { const p = seed.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) * (1 - x * .35)); } seed.computeVertexNormals(); } tidy(seed);
  const NS = 56;
  for (let i = 0; i < NS; i++) {
    const R = .84 * Math.sqrt((i + .5) / NS) + (r() - .5) * .05, a = i * 2.39996 + (r() - .5) * .4, y = at(R), e = .02, sl = (at(R + e) - at(Math.max(0, R - e))) / (2 * e); v.set(-sl * Math.cos(a), 1, -sl * Math.sin(a)).normalize();
    q.setFromUnitVectors(up, v).multiply(t.setFromAxisAngle(up, r() * 7)); const s = .85 + r() * .3, p = new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R); mv(p.x, p.y, p.z, p); p.addScaledVector(v, .008);
    const c = col('#fff0cc').lerp(col('#f0cf90'), r() * .7), b = paint(seed.clone().applyMatrix4(M.compose(p, q, new THREE.Vector3(.056 * s, .021, .034 * s))), (_x, _y, _z, _n, o) => { o.copy(c); });
    const w = b.attributes.uv; for (let k = 0; k < w.count; k++) w.setXY(k, .5, .5); l.push(b);
  }
  return mergeGeometries(l)!;
}
const makeBunTop = () => group(mesh(share('paoCima', bunTopGeo), crust()), mesh(share('paoCimaMiolo', () => round([[0, .004], [.45, .004], [.8, .004], [.87, .008]], 40, .9)), crumb()));
/** miolo tostado do pão de baixo: a maionese aparece bem em cima dele */
const toasted = () => memo('snack:tostado', () => { const m = (crumb() as THREE.MeshStandardMaterial).clone(); m.color.set('#f2cf9b'); return m; });
const makeBunBottom = () => group(
  mesh(share('paoBaixo', () => bake(round(soft([[.0, 0], [.4, 0], [.78, .0], [.92, .045], [.965, .14], [.955, .23], [.925, .285]], 14), 46, .9, lump(.03, 1.3, 5)), (_x, y) => .62 - smoothstep(.02, .24, y) * .5)), crust()),
  mesh(share('paoBaixoMiolo', () => round([[.93, .278], [.915, .298], [.88, .306], [.6, .3], [.3, .3], [0, .3]], 46, .92, lump(.03, 1.3, 5))), toasted()));

// ---- carne ----
const PATTY_H = .28;
function pattyTex() {
  const R = 1.25, S = 512;
  const info = memo('snack:carneInfo', () => ({ d: null as Float32Array | null })); // calculado uma vez só, e só se precisar gerar
  const at = (u: number, v: number) => {
    info.d ??= (() => { const a = new Float32Array(S * S * 3); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const p = x / S * 2 * R, q = y / S * 2 * R, w = N(p * .6, q * .6) * .1, [e, id] = cell((p + w) * 12.5, (q - w) * 12.5); a.set([e, id, N(p * .5 + .3, q * .5)], (y * S + x) * 3); } return a; })();
    const i = (Math.min(S - 1, Math.round(v * S)) * S + Math.min(S - 1, Math.round(u * S))) * 3; return { d: info.d[i], id: info.d[i + 1], n: info.d[i + 2], f: N(u * 9, v * 9), x: (u - .5) * 2 * R, z: (v - .5) * 2 * R };
  };
  const [rA, rB, rF, rD] = C('#cf5f58', '#b8403d', '#efc3b6', '#9c2f30'), [cA, cB, cL, cD, cX] = C('#85492a', '#683519', '#a5653a', '#45210f', '#2a1208'), [bA, bB, bG, bK] = C('#2a2220', '#1a1514', '#6f6660', '#0a0808');
  return {
    maps: [
      colorTex('snack:carneCrua', S, S, (u, v) => { const i = at(u, v); let c = mixRGB(rA, rB, i.id * .7 + i.n * .3); c = mixRGB(c, rD, smoothstep(.6, 1, i.d) * .7); return mixRGB(c, rF, (i.id > .66 ? 1 - smoothstep(.3, .75, i.d) : 0) * .9 + smoothstep(.75, 1, i.f) * .3); }),
      colorTex('snack:carnePonto', S, S, (u, v) => {
        const i = at(u, v); let c = mixRGB(cA, cB, i.id * .5 + i.n * .5); c = mixRGB(c, cL, (i.id > .6 ? 1 - smoothstep(.2, .8, i.d) : 0) * .75); c = mixRGB(c, cD, smoothstep(.55, 1, i.d) * .75);
        let m = 0; const q = i.x * .8 + i.z * .6 + (i.f - .5) * .05; for (const b of [-.6, -.2, .2, .6]) m = Math.max(m, 1 - smoothstep(.035, .085, Math.abs(q - b))); // marcas de chapa
        return mixRGB(c, cX, m * (.6 + i.n * .3) * (1 - smoothstep(.86, .98, Math.hypot(i.x, i.z))));
      }),
      colorTex('snack:carneQueimada', S, S, (u, v) => { const i = at(u, v); let c = mixRGB(bA, bB, i.n); c = mixRGB(c, bK, smoothstep(.45, .95, i.d)); return mixRGB(c, bG, (i.id > .72 ? 1 - smoothstep(.1, .7, i.d) : 0) * .55 + smoothstep(.7, 1, i.f) * .2); }),
    ] as Three<THREE.Texture>,
    normal: normalTex('snack:carne', S, S, 3, (u, v) => { const i = at(u, v); return (1 - i.d * i.d) * .55 * (.6 + i.id * .5) + i.f * .2; }),
  };
}
function makePatty(): [THREE.Group, (v: number) => void] {
  const t = pattyTex(), m = tri({ ...t, rough: [.42, .6, .95], coat: [.45, .25, 0], bump: [.7, 1, 1.4], glow: [.12, .1, 0], freq: 4 });
  const g = share('carne', () => round(soft([[0, .01], [.45, .01], [.8, .015], [.9, .06], [.935, .14], [.9, .225], [.8, .27], [.45, .272], [0, .27]], 18), 50, 1.25, (x, y, z, o) => {
    const r = Math.hypot(x, z), a = Math.atan2(z, x), k = 1 + (fbm(Math.cos(a) * 2.4 + 9, y * 3, Math.sin(a) * 2.4 + 9, 3) - .5) * .13 * smoothstep(.3, .9, r); // borda irregular, moldada à mão
    o.set(x * k, y + (fbm(x * 5 + 9, y * 5, z * 5 + 9, 2) - .5) * .05 * (y > .1 ? 1 : 0), z * k);
  }));
  const o = mesh(g, m.m); return [group(o), v => { m.set(v); const s = mix3([1.02, 1, .94], v); o.scale.set(s, mix3([.92, 1, .86], v), s); }]; // encolhe um pouco no fogo
}

// ---- queijo ----
const CH = .065, CS = 1;
const HOLES = [[-.55, -.62, .13], [.1, -.3, .09], [.62, -.68, .1], [-.72, .1, .08], [.45, .3, .15], [-.25, .4, .1], [-.68, .72, .12], [.76, .78, .1], [.12, .8, .07], [.82, .02, .07], [-.1, -.8, .07]];
const makeCheese = () => {
  const m = memo('snack:queijo', () => {
    const hole = (u: number, v: number) => { let d = 9; for (const [x, y, r] of HOLES) d = Math.min(d, Math.hypot(u * 2 - 1 - x, v * 2 - 1 - y) / r); return d; };
    const [A, B, D, L] = C('#fbb927', '#f5a81a', '#cf7c0c', '#ffd766');
    return new THREE.MeshPhysicalMaterial({
      roughness: .46, clearcoat: .22, clearcoatRoughness: .45, normalScale: N2(.55), emissive: '#7a4200', emissiveIntensity: .2,
      map: colorTex('snack:queijo', 256, 256, (u, v) => { const d = hole(u, v), c = mixRGB(A, B, N(u, v)); return mixRGB(mixRGB(c, L, (1 - smoothstep(0, .22, Math.abs(d - 1.12))) * .6), D, 1 - smoothstep(.8, 1.02, d)); }),
      normalMap: normalTex('snack:queijo', 256, 256, 4, (u, v) => smoothstep(.55, 1.08, hole(u, v)) * .6 + N(u * 2, v * 2) * .08),
    });
  });
  // placa fina de quinas arredondadas, uma ponta virada para a frente
  const make = (k: number) => {
    const n = 12, rot = PI / 4 + .1, c = Math.cos(rot), s = Math.sin(rot);
    const place = (x: number, z: number, y: number): V3 => {
      const X = x * c + z * s, Z = z * c - x * s, r = Math.hypot(X, Z), a = Math.atan2(Z, X), over = Math.max(0, r - .84); // o que passa da carne dobra e cai
      const fall = k * Math.min(1.0 * over ** 1.4, .4) * (.9 + .15 * Math.sin(a * 2 + 1)), back = 1 - k * over * .16 / Math.max(r, .1); return [X * back, y - fall + (1 - k) * .02 * over * (1 + Math.sin(a * 3)), Z * back];
    };
    const sq = (u: number, v: number): [number, number] => { const e = (q: number) => Math.sin((q * 2 - 1) * PI / 2 * .92) / Math.sin(PI / 2 * .92); let x = e(u), z = e(v); const m2 = Math.min(Math.abs(x), Math.abs(z)), j = 1 - .055 * m2 ** 8; x *= j; z *= j; return [x * CS, z * CS]; };
    const UV = (x: number, z: number): [number, number] => [x / CS * .49 + .5, z / CS * .49 + .5];
    const face = (y: number, flip: boolean, inset: number) => sheet(n, n, (u, v) => { const [x, z] = sq(u, v); return place(x * inset, z * inset, y); }, (u, v) => UV(...sq(u, v)), flip);
    // lateral arredondada em volta
    const ring = sheet(n * 4, 3, (t, w) => { const q = (t * 4) % 4, i = Math.floor(q), f = q - i, [x, z] = i === 0 ? sq(f, 0) : i === 1 ? sq(1, f) : i === 2 ? sq(1 - f, 1) : sq(0, 1 - f), b = 1 - .014 * (1 - Math.sin(w * PI)); return place(x * b, z * b, w * CH); }, (t, _w) => { const q = (t * 4) % 4, i = Math.floor(q), f = q - i; return UV(...(i === 0 ? sq(f, 0) : i === 1 ? sq(1, f) : i === 2 ? sq(1 - f, 1) : sq(0, 1 - f))); }, true);
    return mergeGeometries([face(CH, true, .986), face(0, false, .986), ring])!;
  };
  return mesh(share('queijo', () => morph(make(0), make(1))), m);
};

// ---- alface ----
const LH = .1;
/** Folha crespa: nervura clara no meio e borda bem verde. */
const lettuceTex = () => drawTex('snack:alface', 512, 512, (g, w) => {
  const r = rng(6), R = w / 2; g.fillStyle = '#6fae33'; g.fillRect(0, 0, w, w); g.translate(R, R); g.scale(R, R);
  const f = g.createRadialGradient(0, 0, .1, 0, 0, 1); f.addColorStop(0, '#cfe08a'); f.addColorStop(.5, '#a0cb54'); f.addColorStop(.75, '#6fb032'); f.addColorStop(.92, '#489023'); f.addColorStop(1, '#37791c'); g.fillStyle = f; g.fillRect(-1, -1, 2, 2);
  for (let i = 0; i < 260; i++) { const a = r() * 7, d = Math.sqrt(r()); g.fillStyle = r() < .5 ? 'rgba(220,240,140,.13)' : 'rgba(50,110,20,.12)'; g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, .03 + r() * .06, .02 + r() * .03, r() * 7, 0, 7); g.fill(); }
  g.lineCap = 'round'; const vein = (x: number, y: number, a: number, l: number, t: number) => { // nervuras que se dividem
    const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.strokeStyle = 'rgba(238,247,190,.8)'; g.lineWidth = t; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + .15) * l * .5, y + Math.sin(a + .15) * l * .5, X, Y); g.stroke();
    if (t > .009) for (const s of [-1, 1]) vein(X, Y, a + s * (.32 + r() * .25), l * .74, t * .62);
  };
  g.strokeStyle = '#f2f7cf'; g.lineWidth = .085; g.beginPath(); g.moveTo(0, -1); g.lineTo(0, .35); g.stroke(); // nervura central, saindo de trás
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) vein(0, -.85 + i * .24, PI / 2 - s * (1.05 - i * .1), .3, .026); vein(0, .3, PI / 2, .26, .05);
});
const angd = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** ângulos (a partir de +x, indo para +z) em que os tomates e as pontas do queijo saem do pão */
const TOM = [.72, 2.42, 4.6], TIPS = [-.1, 1.47, 3.04, 4.61];
const makeLettuce = () => {
  const m = memo('snack:alfaceM', () => new THREE.MeshStandardMaterial({ map: lettuceTex(), side: THREE.DoubleSide, roughness: .55, normalMap: rep(bumps.soft(), 2), normalScale: N2(.45), emissive: '#2c5a08', emissiveIntensity: .18 }));
  const make = (k: number) => sheet(150, 8, (u, v) => {
    const a = u * 2 * PI, t = 1 - (1 - v) ** 1.5; let near = 9, tip = 9; for (const q of TOM) near = Math.min(near, angd(a, q)); for (const q of TIPS) tip = Math.min(tip, angd(a, q));
    const n = noise3(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9, 3), ph = 13 * a + 1.6 * Math.sin(3 * a) + n * 2, edge = smoothstep(.62, 1, t);
    const R = 1.19 - .2 * (1 - smoothstep(.2, .5, near)) - .1 * (1 - smoothstep(.06, .25, tip)) + .05 * Math.sin(5 * a + 1) + .035 * Math.sin(ph * 2) * edge + (n - .5) * .06;
    const ruf = (Math.sin(ph) * .085 + Math.sin(ph * 2.1 + 1) * .03) * edge * edge, r = R * t + Math.cos(ph) * .03 * edge;
    return [Math.cos(a) * r, .05 + (noise3(Math.cos(a) * t * 3 + 5, Math.sin(a) * t * 3 + 5) - .5) * .05 + ruf + edge * mix(.07, -.02, k), Math.sin(a) * r];
  }, (u, v) => { const a = u * 2 * PI, t = 1 - (1 - v) ** 1.5; return [.5 + Math.cos(a) * t * .49, .5 + Math.sin(a) * t * -.49]; });
  return mesh(share('alface', () => morph(make(0), make(1))), m);
};

// ---- tomate ----
const TM = .13;
/** Rodela: casca, polpa e gomos com sementes, bem contrastados para ler de longe. */
const tomatoTex = () => drawTex('snack:tomate', 256, 256, (g, w) => {
  const r = rng(9), R = w / 2; g.fillStyle = '#c3210f'; g.fillRect(0, 0, w, w); g.translate(R, R); g.scale(R, R);
  const f = g.createRadialGradient(0, 0, .1, 0, 0, .95); f.addColorStop(0, '#f39a78'); f.addColorStop(.45, '#ec6a4a'); f.addColorStop(1, '#d93a20'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, .9, 0, 7); g.fill();
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * 2 * PI + .3, d = .5; g.save(); g.rotate(a); g.translate(d, 0);
    const blob = (k: number) => { g.beginPath(); g.moveTo(-.24 * k, 0); g.bezierCurveTo(-.2 * k, -.16 * k, .06 * k, -.33 * k, .2 * k, -.27 * k); g.bezierCurveTo(.31 * k, -.18 * k, .31 * k, .18 * k, .2 * k, .27 * k); g.bezierCurveTo(.06 * k, .33 * k, -.2 * k, .16 * k, -.24 * k, 0); g.fill(); };
    g.fillStyle = '#f9b394'; blob(1.1); const q = g.createLinearGradient(-.25, 0, .3, 0); q.addColorStop(0, '#e8803a'); q.addColorStop(1, '#c9341a'); g.fillStyle = q; blob(.96);
    for (const [x, y] of [[-.06, -.06], [-.05, .07], [.09, -.15], [.1, .01], [.09, .16]]) { g.save(); g.translate(x + (r() - .5) * .03, y); g.rotate((r() - .5) * 1.2); g.fillStyle = '#ffe6a6'; g.beginPath(); g.ellipse(0, 0, .055, .032, 0, 0, 7); g.fill(); g.restore(); }
    g.restore();
  }
});
const tomatoM = () => memo('snack:tomateM', () => new THREE.MeshPhysicalMaterial({ map: tomatoTex(), roughness: .4, clearcoat: .4, clearcoatRoughness: .3, normalMap: bumps.soft(), normalScale: N2(.2), emissive: '#5a0c04', emissiveIntensity: .25 }));
const tomSlice = (S: number) => round([[0, 0], [S - .05, 0], [S - .01, .025], [S, TM / 2], [S - .01, TM - .025], [S - .045, TM], [S * .5, TM - .004], [0, TM - .004]], 32, S + .015, (x, y, z, o) => { const q = Math.atan2(z, x), k = 1 - .025 * (1 + Math.cos(q * 5 + .4)) * .5; o.set(x * k, y, z * k); });
/** Uma rodela do hambúrguer sozinha, com raio `r`, para sair do fatiador igual à que vai no pão. */
export const burgerTomato = (r: number) => ({ g: share('tomateSo' + r, () => tomSlice(.5).scale(r / .5, r / .5, r / .5)), m: tomatoM() });
const makeTomato = () => {
  return mesh(share('tomate', () => mergeGeometries(TOM.map((a, i) => { // três rodelas, cada uma saindo do pão de um lado
    return tomSlice(.5 - i * .008).rotateY(i * 1.9 + .4).translate(Math.cos(a) * .7, 0, Math.sin(a) * .7);
  }))!), tomatoM());
};

// ---- cachorro-quente ----
const BL = 1; // meia medida do pão
/** Altura da base da salsicha dentro do pão. */
export const SAUSAGE_Y = .15;
const SR = .205, SL = 1.07, bend = (x: number) => .055 * (1 - 2 * x * x);
/** Contorno do pão aberto, de baixo até o vão, um lado. */
const HOT: [number, number][] = [[0, 0], [.2, 0], [.34, .012], [.45, .09], [.495, .22], [.475, .36], [.41, .45], [.34, .46]], IN: [number, number][] = [[.34, .46], [.285, .425], [.225, .3], [.14, .18], [0, .13]];
function hotGeo(inside: boolean): Geo {
  const nv = inside ? 7 : 13, c = soft(inside ? IN : HOT, nv);
  const half = (s: number) => {
    const f = (u: number, v: number): V3 => {
      const e = Math.sin((u - .5) * PI), x = e * BL, p = c[Math.round(v * nv)], w = Math.pow(Math.max(0, 1 - Math.abs(e) ** 3.4), .5), h = .3 + .7 * w, n = (fbm(x * 2 + 9, p[1] * 2 + s, p[0] * 2 * s + 9, 2) - .5) * .05;
      return [x * (1 - .045 * (1 - p[1] / .46) * Math.abs(e) ** 6), p[1] * mix(h, 1, .15) * (1 + n), s * p[0] * w * (1 + n) + 0];
    };
    return sheet(34, nv, f, (_u, _v, p) => inside ? [p[0] / BL * .36 + .5, p[2] * .75 + .5] : [p[0] * .5 + .5, (p[2] + p[1] * s) * .5 + .5], s < 0);
  };
  return mergeGeometries([half(1), half(-1)])!;
}
const makeHotbun = () => group(mesh(share('paoQuente', () => bake(hotGeo(false), (x, y, z) => .1 + smoothstep(.02, .4, y) * .72 - smoothstep(.4, .33, Math.abs(z)) * smoothstep(.4, .45, y) * .5 + smoothstep(.7, .94, Math.abs(x)) * .15)), crust()), mesh(share('paoQuenteMiolo', () => hotGeo(true)), crumb()));

function sausageTex() {
  const [rA, rB, rL] = C('#efb0a2', '#e2968a', '#f9d3c8'), [cA, cB, cL, cX] = C('#a34c25', '#87381a', '#c9793f', '#35160a'), [bA, bB, bG] = C('#2b2220', '#120d0d', '#7a706a');
  const top = (v: number) => smoothstep(-.35, .2, Math.sin(v * 2 * PI)), W = 512, H = 256;
  const cut = (u: number, v: number) => { const s = (v - .25) * 1.1; let m = 0; for (let i = 0; i < 5; i++) m = Math.max(m, 1 - smoothstep(.011, .024, Math.abs(u - .2 - i * .15 - s * .28 + (N(u * 6, v * 6) - .5) * .008))); return m * (1 - smoothstep(.13, .19, Math.abs(v - .25))); };
  return {
    maps: [
      colorTex('snack:salsichaCrua', W, H, (u, v) => { const n = N(u * 2, v), f = N(u * 8, v * 4); return mixRGB(mixRGB(rA, rB, n), rL, smoothstep(.65, 1, f) * .5); }),
      colorTex('snack:salsichaPonto', W, H, (u, v) => { const n = N(u * 2, v), f = N(u * 8, v * 4); let c = mixRGB(cA, cB, n * .8); c = mixRGB(c, cL, smoothstep(.55, 1, f) * .45); c = mixRGB(c, cX, smoothstep(.09, .02, Math.min(u, 1 - u)) * .4); return mixRGB(c, cX, cut(u, v) * .85); }),
      colorTex('snack:salsichaQueimada', W, H, (u, v) => { const n = N(u * 2, v), f = N(u * 8, v * 4); let c = mixRGB(bA, bB, n); c = mixRGB(c, bG, smoothstep(.62, 1, f) * .6 * top(v)); return mixRGB(c, [8, 6, 6], cut(u, v) * .8); }),
    ] as Three<THREE.Texture>,
    normal: normalTex('snack:salsicha', W, H, 2, (u, v) => N(u * 3, v * 1) * .3 + N(u * 9, v * 5) * .25 - cut(u, v) * .5),
  };
}
function makeSausage(): [THREE.Group, (v: number) => void] {
  const m = tri({ ...sausageTex(), rough: [.45, .38, .92], coat: [.3, .45, 0], bump: [.15, .4, 1.5], glow: [.14, .12, 0], freq: 3.5 });
  const g = share('salsicha', () => sheet(46, 20, (u, v) => {
    const e = Math.sin((u - .5) * PI), a = v * 2 * PI, k = Math.abs(e), x = e * SL, body = SR * Math.pow(Math.max(0, 1 - Math.max(0, (k - .8) / .165) ** 2.6), .5), nub = .04 * Math.sqrt(Math.max(0, 1 - k ** 40)), r = k > .8 ? Math.max(k < .965 ? body : 0, nub) : body * (1 + (noise3(x * 3 + 9, 1) - .5) * .05); // pontinha amarrada nos lados
    return [x, SR + r * Math.sin(a), bend(x) + r * Math.cos(a)];
  }, (u, v) => [u, 1 - v]));
  const o = mesh(g, m.m); return [group(o), v => { m.set(v); const s = mix3([.96, 1, .92], v); o.scale.set(mix3([.98, 1, .97], v), s, s); }];
}

/** Peça solta do lanche, apoiada em y=0. */
export function makePart(id: PartId, done = 1): Part {
  if (id === 'patty' || id === 'sausage') {
    const [obj, set] = id === 'patty' ? makePatty() : makeSausage(); let now = -1; const setDone = (v: number) => { v = clamp(v, 0, 2); if (v !== now) set(now = v); }; setDone(done); return { obj, h: id === 'patty' ? PATTY_H : SR * 2, setDone };
  }
  if (id === 'cheese' || id === 'lettuce') { const o = id === 'cheese' ? makeCheese() : makeLettuce(); return { obj: group(o), h: id === 'cheese' ? CH : LH, setDone: still, fit(k) { o.morphTargetInfluences![0] = k; } }; }
  if (id === 'tomato') return { obj: group(makeTomato()), h: TM, setDone: still };
  if (id === 'onion') return { obj: group(makeBurgerOnion()), h: OH, setDone: still }; if (id === 'hotonion') { const o = makeHotOnion(); return { obj: o.obj, h: 0, setDone: still, fit: o.fit }; }
  return { obj: id === 'bunTop' ? makeBunTop() : id === 'bunBottom' ? makeBunBottom() : makeHotbun(), h: id === 'bunTop' ? TOP_H : id === 'bunBottom' ? .3 : .46, setDone: still };
}

// ---- molhos ----
const SAUCE: Record<SauceId, string> = { ketchup: '#c9150c', mustard: '#f6b90c', mayo: '#fff6de' };
const sauceMat = (id: SauceId) => memo('snack:molho' + id, () => new THREE.MeshPhysicalMaterial({ color: SAUCE[id], roughness: .36, clearcoat: .4, clearcoatRoughness: .3, normalMap: bumps.soft(), normalScale: N2(.08), emissive: SAUCE[id], emissiveIntensity: id === 'mayo' ? .06 : .12 }));
const QR = .057, WAVES = 4.5;
/** Ponta do risco no momento k. Cada molho faz a onda para um lado, então os dois se cruzam e continuam aparecendo. `out` evita criar lista a cada quadro. */
export function squirtAt(k: number, id: SauceId = 'ketchup', out: V3 = [0, 0, 0]): V3 {
  if (id === 'mayo') { const x = mix(-.84, .84, clamp(k, 0, 1)), d = .125 + .035 * Math.sin((x / .84) * PI * 9); out[0] = x; out[1] = SAUSAGE_Y + SR + Math.sqrt(SR * SR - d * d) + .022; out[2] = bend(x) + d; return out; } // babadinho na beira da frente: ketchup e mostarda continuam aparecendo no meio
  const x = mix(-.84, .84, clamp(k, 0, 1)), d = (id === 'ketchup' ? 1 : -1) * .125 * Math.sin((x / .84) * PI * WAVES);
  out[0] = x; out[1] = SAUSAGE_Y + SR + Math.sqrt(SR * SR - d * d) + (id === 'ketchup' ? .012 : .034); out[2] = bend(x) + d; return out;
}
/** Maionese no hambúrguer: vai e vem de um lado ao outro e corre um pedaço pela beirada, para aparecer na borda depois de fechado. Origem na face do pão de baixo. */
const at0 = squirtAt;
const mayoAt = (k: number, out: V3 = [0, 0, 0]): V3 => {
  const x = mix(-.8, .8, clamp(k, 0, 1)), c = (Math.cos(x / .6 * PI * 2) + .6) * 2, f = clamp(c, -.8, 1), z = (Math.sqrt(Math.max(0, .99 - x * x)) + .012 * Math.sin(x * 24)) * (f - .06 * smoothstep(.5, 1, f) * Math.max(0, 1.6 - c)), r = Math.hypot(x, z);
  out[0] = x; out[1] = .03 - smoothstep(.9, 1.02, r) * .03; out[2] = z; return out;
};
/** quanto a maionese sobe a pilha */
export const MAYO_H = .07;
const QV = 8;
function squirtGeo(id: SauceId, QN: number, burger: boolean): Geo {
  const QR = burger ? .076 : .057, squirtAt = (k: number, _id: SauceId) => burger ? mayoAt(k) : at0(k, id);
  const pts = Array.from({ length: QN + 1 }, (_, i) => new THREE.Vector3(...squirtAt(i / QN, id))), t = new THREE.Vector3(), s = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const cap = ball(QR, 10, 6).translate(pts[0].x, pts[0].y, pts[0].z); tidy(cap);
  const body = sheet(QN, QV, (u, v) => { const i = Math.round(u * QN), a = v * 2 * PI, r = QR * (1 + .1 * Math.sin(i * (burger ? .16 : .5))); t.subVectors(pts[Math.min(QN, i + 1)], pts[Math.max(0, i - 1)]).normalize(); s.crossVectors(t, up).normalize(); n.crossVectors(s, t); const c = Math.cos(a) * r, y = Math.sin(a) * r; return [pts[i].x + s.x * c + n.x * y, pts[i].y + s.y * c + n.y * y, pts[i].z + s.z * c + n.z * y]; }, (u, v) => [u * 6, v]);
  const g = mergeGeometries([cap, body])!; g.userData.start = cap.index!.count; return g;
}
/** Risco de molho. `setTime` cresce de -x para +x; `paint(a, b)` mostra só o trecho entre a e b (0..1) e devolve quanto já tem molho; `sauce` = os trechos com molho, para `show(sauce)` repetir o mesmo risco no prato; `gap()` = de onde até onde ainda falta. */
export function makeSquirt(id: SauceId, burger = false): { at(k: number, out: V3): V3; obj: THREE.Group; setTime(k: number): void; paint(a: number, b: number): number; sauce: Uint8Array; show(sauce: Uint8Array): void; gap(): [number, number] } {
  const QN = burger ? 260 : 150, E = burger ? .076 / .057 : 1, squirtAt = (k: number, _id: SauceId, out: V3) => burger ? mayoAt(k, out) : at0(k, id, out), src = memo('snack:risco' + id + burger, () => { const g = squirtGeo(id, QN, burger); g.userData.shared = true; g.computeBoundingSphere(); return g; }), g = new THREE.BufferGeometry(); // mesmos vértices, trechos desenhados próprios
  for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]); g.boundingSphere = src.boundingSphere; g.userData.shared = true;
  const from = src.index!.array, start = src.userData.start as number, SEG = QV * 6, idx = new THREE.BufferAttribute(from.slice(start), 1), has = new Uint8Array(QN); idx.setUsage(THREE.DynamicDrawUsage); g.setIndex(idx);
  const m = sauceMat(id), line = mesh(g, m), ends = new THREE.InstancedMesh(share('ponta', () => ball(QR * 1.06, 10, 6)), m, 24), obj = group(line, ends), p: V3 = [0, 0, 0], M = new THREE.Matrix4(); let n = 0; ends.castShadow = true; ends.frustumCulled = false; // uma ponta redonda em cada começo e fim de trecho
  const paint = (a: number, b: number) => {
    const i0 = Math.max(0, Math.floor(Math.min(a, b) * QN)), i1 = Math.min(QN, Math.ceil(Math.max(a, b) * QN)); let ch = false;
    for (let i = i0; i < i1; i++) if (!has[i]) { has[i] = 1; for (let q = 0, o = n * SEG, f = start + i * SEG; q < SEG; q++) idx.array[o + q] = from[f + q]; n++; ch = true; }
    if (ch) { idx.needsUpdate = true; let c = 0; for (let i = 0; i <= QN && c < 24; i++) if ((has[i - 1] ?? 0) !== (has[i] ?? 0)) { squirtAt(i / QN, id, p); ends.setMatrixAt(c++, M.makeScale(E, E, E).setPosition(p[0], p[1], p[2])); } ends.count = c; ends.instanceMatrix.needsUpdate = true; }
    obj.visible = n > 0; g.setDrawRange(0, n * SEG); return n / QN;
  };
  const setTime = (k: number) => { has.fill(0); n = 0; paint(0, clamp(k, 0, 1)); };
  const show = (s: Uint8Array) => { setTime(0); for (let i = 0; i < QN; i++) if (s[i]) paint((i + .3) / QN, (i + .7) / QN); };
  const gap = (): [number, number] => { const a = has.indexOf(0); return a < 0 ? [0, 1] : [a / QN, (has.lastIndexOf(0) + 1) / QN]; };
  obj.userData.free = () => { for (const k of Object.keys(g.attributes)) g.deleteAttribute(k); g.dispose(); ends.dispose(); }; // os vértices são de todos; só o índice é deste
  setTime(0); return { obj, setTime, paint, sauce: has, show, gap, at: (k, out) => squirtAt(k, id, out) };
}
const bottleM = () => memo('snack:bisnagaM', () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .5, clearcoat: .15, clearcoatRoughness: .5, normalMap: bumps.soft(), normalScale: N2(.08) }));
/** Rótulo sem texto: tomate no ketchup, flor na mostarda, ovinho na maionese. */
const label = (id: SauceId) => memo('snack:rotulo' + id, () => new THREE.MeshStandardMaterial({ roughness: .8, map: drawTex('snack:rotulo' + id, 256, 256, (g, w) => {
  g.fillStyle = id === 'mayo' ? '#6fa7bd' : '#fbf0da'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.scale(w / 2, w / 2);
  if (id === 'ketchup') {
    g.fillStyle = '#c92a17'; g.beginPath(); g.ellipse(0, .1, .62, .54, 0, 0, 7); g.fill(); g.fillStyle = '#e2523a'; g.beginPath(); g.ellipse(-.22, -.05, .2, .14, -.6, 0, 7); g.fill();
    g.fillStyle = '#4d8a34'; for (let i = 0; i < 5; i++) { g.save(); g.translate(0, -.36); g.rotate(i / 5 * 2 * PI + .3); g.beginPath(); g.ellipse(.17, 0, .2, .07, 0, 0, 7); g.fill(); g.restore(); } g.fillRect(-.04, -.66, .08, .3);
  } else if (id === 'mayo') { // ovo frito, com a gema bem amarela
    g.fillStyle = '#fffaf0'; g.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * 2 * PI, r = .66 + .07 * Math.sin(a * 3 + .5) + .04 * Math.sin(a * 5); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill();
    g.fillStyle = '#f3a81c'; g.beginPath(); g.arc(.02, .02, .33, 0, 7); g.fill(); g.fillStyle = '#ffd36b'; g.beginPath(); g.ellipse(-.09, -.1, .11, .07, -.6, 0, 7); g.fill();
  } else {
    g.strokeStyle = '#5b8f3a'; g.lineWidth = .09; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, .8); g.quadraticCurveTo(.06, .4, 0, .0); g.stroke(); g.fillStyle = '#5b8f3a'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * .24, .52, .24, .1, -s * .5, 0, 7); g.fill(); }
    g.fillStyle = '#f0b010'; for (let i = 0; i < 4; i++) { g.save(); g.translate(0, -.2); g.rotate(i * PI / 2 + PI / 4); g.beginPath(); g.ellipse(.3, 0, .29, .23, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#c9780f'; g.beginPath(); g.arc(0, -.2, .15, 0, 7); g.fill();
  }
}) }));
/** Bisnaga em pé, bico para cima. */
export function makeBottle(id: SauceId): THREE.Group {
  const c = col(id === 'mayo' ? '#fbedc6' : SAUCE[id]), dark = id === 'mayo' ? col('#3f86a3') : c.clone().multiplyScalar(.78),  prof: [number, number][] = [[0, 0], [.25, 0], [.31, .02], [.335, .08], [.325, .3], [.3, .5], [.325, .72], [.335, .86], [.3, .97], [.235, 1.03], [.235, 1.05]];
  const body = share('bisnaga' + id, () => {
    const a = paint(round(soft(prof, 30), 36, 1), (_x, _y, _z, _n, o) => { o.copy(c); });
    const b = paint(round([[.25, 1.035], [.262, 1.045], [.262, 1.13], [.25, 1.15], [.15, 1.19], [.1, 1.27], [.06, 1.47], [.048, 1.5], [.03, 1.5], [.028, 1.46]], 28, 1), (_x, _y, _z, _n, o) => { o.copy(dark); });
    return mergeGeometries([a, b])!;
  });
  const tag = share('rotulo', () => sheet(18, 8, (u, v) => { const a = (u - .5) * 1.9, y = .27 + v * .5, r = .3355 - .026 * Math.exp(-(((y - .5) / .17) ** 2)); return [Math.sin(a) * r, y, Math.cos(a) * r]; }, (u, v) => [u, v]));
  return group(mesh(body, bottleM()), mesh(tag, label(id)));
}

// ---- montado ----
/** Lanche pronto. A ordem dos recheios é a da lista; se `patty` vier na lista, a carne fica no lugar pedido, senão vai logo depois do pão. */
export function makeSnack(id: SnackId, extras: (ExtraId | 'patty')[], v = 1, sauce?: (id: SauceId) => Uint8Array | undefined): THREE.Group {
  const g = group();
  if (id === 'hotdog') {
    const s = makePart('sausage', v).obj; s.position.y = SAUSAGE_Y; g.add(makePart('hotbun').obj, s);
    for (const e of extras) if (e === 'onion') { const o = makePart('hotonion'); o.fit!(1); o.obj.position.y = SAUSAGE_Y; g.add(o.obj); } else if (isSauce(e)) { const q = makeSquirt(e), s = sauce?.(e); if (s) q.show(s); else q.setTime(1); g.add(q.obj); }
    return g;
  }
  const mid = extras.filter(e => !isSauce(e)) as PartId[]; let y = 0;
  // a maionese vai no pão de baixo
  for (const e of ['bunBottom', ...(mid.includes('patty') ? [] : ['patty']), ...mid, 'bunTop'] as PartId[]) { const p = makePart(e, v); p.fit?.(1); p.obj.position.y = y; y += p.h; g.add(p.obj); if (e === 'bunBottom' && extras.includes('mayo')) { const q = makeSquirt('mayo', true), s = sauce?.('mayo'); if (s) q.show(s); else q.setTime(1); q.obj.position.y = y; y += MAYO_H; g.add(q.obj); } }
  return g;
}
