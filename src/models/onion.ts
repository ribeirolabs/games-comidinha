import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lathe, paint } from '../core/shapes';
import { memo } from '../core/textures';
import { clamp, fbm, group, mesh, mix, noise3, PI, rng, smooth, smoothstep } from '../core/util';
import { tidy, weldNormals } from './leve';

/** Cebola roxa: a metade que vai no fatiador, a rodela de anéis soltos (pizza), a rodela grossa do pão e os anéis do cachorro-quente. */
type Geo = THREE.BufferGeometry;
type V3 = [number, number, number];
const share = (key: string, f: () => Geo): Geo => memo('cebola:' + key, () => { const g = tidy(f()); g.userData.shared = true; g.computeBoundingSphere(); return g; });
const C = (s: string) => new THREE.Color(s), SKIN = C('#7c2f5a'), DARK = C('#54203f'), PINK = C('#b9709a'), LILAC = C('#ecd3df'), WHITE = C('#fbf2ee'), STRAW = C('#c79a62');
/** carne e pele: a mesma tinta em tudo, sem textura */
export const onionM = () => memo('cebola:M', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42 }));

/** Um anel: por fora roxo, por cima branco com a beirinha roxa, por dentro lilás. */
function ring(R: number, t: number, h: number, at: V3, tip: number, turn: number, seed: number): Geo {
  const p: [number, number][] = [[R - t * .5, 0], [R - .008, 0], [R, h * .2], [R + .004, h * .55], [R - .006, h * .88], [R - t * .3, h], [R - t * .72, h], [R - t, h * .84], [R - t, h * .16], [R - t * .8, 0], [R - t * .5, 0]], M = p.length, g = lathe(p, 26), a = g.attributes.position, u = g.attributes.uv, c = new Float32Array(a.count * 3), k = new THREE.Color();
  for (let i = 0; i < a.count; i++) {
    const j = Math.min(M - 1, Math.round(u.getY(i) * (M - 1))), x = a.getX(i), z = a.getZ(i), q = Math.atan2(z, x), w = 1 + .035 * Math.cos(q * 2 + seed) + (noise3(Math.cos(q) + 5, Math.sin(q) + 5, seed) - .5) * .07;
    a.setXYZ(i, x * w, a.getY(i) + Math.cos(q * 2 + seed * 2) * .008, z * w); const n = noise3(Math.cos(q) * 3 + 9, Math.sin(q) * 3 + 9, seed + 4);
    if (j === 5) k.copy(PINK).lerp(WHITE, .45); else if (j === 6) k.copy(WHITE); else if (j >= 7) k.copy(LILAC).lerp(PINK, n * .3); else k.copy(SKIN).lerp(PINK, .12 + n * .4).lerp(DARK, j < 2 ? .4 : 0); c.set([k.r, k.g, k.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); weldNormals(g); return g.rotateZ(tip).rotateY(turn).translate(...at);
}
/** rodela de anéis meio soltos: dá para ver o que está embaixo pelos vãos */
const rings = (R: number, h: number, loose: number, seed: number) => mergeGeometries([ring(R, R * .17, h, [0, 0, 0], 0, seed, seed), ring(R * .72, R * .17, h * .96, [R * .07 * loose, .012 * loose, -R * .05 * loose], .06 * loose, 1 + seed, seed + 2), ring(R * .43, R * .19, h * .94, [-R * .07 * loose, .02 * loose, R * .06 * loose], -.09 * loose, 2 + seed, seed + 5)])!;
/** a rodela da pizza e da tigela */
export const onionSliceG = () => share('rodela', () => rings(.325, .072, 1, 1).translate(0, -.012, 0));
/** Rodela grossa do pão, com raio `r`, igual à que vai no hambúrguer. */
export const burgerOnion = (r: number) => ({ g: share('so' + r, () => rings(.5, OH, .5, 3).scale(r / .5, r / .5, r / .5)), m: onionM() });
/** quanto as rodelas sobem a pilha do hambúrguer */
export const OH = .12;
const AT = [1.5, 3.55, 5.62]; // uma bem na frente, entre os tomates
export const makeBurgerOnion = () => mesh(share('pao', () => mergeGeometries(AT.map((a, i) => rings(.5 - i * .012, OH, .5, 3 + i).rotateY(i * 1.7).translate(Math.cos(a) * .7, i * .004, Math.sin(a) * .7)))!), onionM());

// ---- metade ----
export const ONI = { r: .33, l: .74, cut: .6 };
/** Casca da meia cebola, com as riscas da pele e a pontinha seca. A face cortada é `onionFaceG`. */
export const onionHalfG = () => share('meia', () => {
  const { r: R, l: L } = ONI, g = lathe([[R * .985, 0], [R, .06], [R * 1.03, .17], [R * 1.02, .29], [R * .95, .4], [R * .8, .5], [R * .57, .58], [R * .35, .635], [R * .22, .68], [R * .19, .71], [R * .22, L], [R * .1, L - .008], [.001, L - .03]], 48), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 - .022 * smoothstep(.05, .6, y) * (.5 + .5 * Math.cos(a * 11 + 1)) - (y > .66 ? .2 * (.5 + .5 * Math.cos(a * 7)) : 0); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); weldNormals(g);
  return paint(g, (x, y, z, _n, o) => { const a = Math.atan2(z, x), v = .5 + .5 * Math.sin(a * 24 + fbm(x * 5 + 5, y * 5, z * 5 + 5, 2) * 5); o.copy(SKIN).lerp(PINK, v * .42 * (1 - y)).lerp(DARK, smoothstep(.45, .6, y) * .5).lerp(STRAW, smoothstep(.6, .68, y) * .85); });
});
/** Face cortada, virada para baixo: camadas brancas com as linhas roxas. */
export const onionFaceG = () => share('face', () => {
  const { r: R } = ONI, m = 44, n = 40, P: number[] = [], c: number[] = [], I: number[] = [], N: number[] = [], k = new THREE.Color();
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { const a = j / n * PI * 2, d = i / m, w = d * 5 + .12 * Math.sin(a * 2 + 1) * d, f = Math.abs(w - Math.round(w)); P.push(Math.cos(a) * d * R * .985, 0, Math.sin(a) * d * R * .985); N.push(0, -1, 0); k.copy(WHITE).lerp(LILAC, .45).lerp(SKIN, d < .09 ? .25 : (1 - smoothstep(.05, .17, f)) * .85); if (d > .95) k.copy(SKIN); c.push(k.r, k.g, k.b); if (i && j) { const q = i * (n + 1) + j, o = q - n - 1; I.push(o - 1, o, q - 1, q - 1, o, q); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.filter((_, i) => i % 3 !== 1), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.setIndex(I);
  const y = new THREE.Vector3(), q = [0, 1, 2].map(i => new THREE.Vector3(P[I[i + 300] * 3], 0, P[I[i + 300] * 3 + 2])); y.crossVectors(q[1].sub(q[0]), q[2].sub(q[0])); if (y.y > 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.setIndex(I); return g;
});

// ---- cachorro-quente ----
/** quantas rodelas vão no cachorro-quente, e onde: encostadas atrás da salsicha, para os molhos continuarem aparecendo */
export const HOT_N = 6;
/** Anéis do cachorro-quente. `fit(0)` = monte na louça, `fit(1)` = encaixados entre a salsicha e o pão. Origem na base da salsicha. */
export function makeHotOnion(): { obj: THREE.Group; fit(k: number): void } {
  const r = rng(5), Q = new THREE.Quaternion(), E = new THREE.Euler(), L = Array.from({ length: HOT_N }, (_, i) => { const x = mix(-.74, .74, i / (HOT_N - 1)), a = i / (HOT_N - 1) * PI * 2, mid = i === HOT_N - 1; return { o: mesh(onionSliceG(), onionM()), a: (mid ? [0, .1, 0] : [Math.cos(a) * .27, .02 + (i % 2) * .04, Math.sin(a) * .27]) as V3, qa: new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * .2, r() * 6, r() * .2)), b: [x, .37 + (i % 2) * .025, -.17 + .055 * (1 - 2 * x * x)] as V3, qb: new THREE.Quaternion().setFromEuler(new THREE.Euler(-.62 + (r() - .5) * .3, 0, (i % 2 ? .22 : -.16))).multiply(Q.setFromEuler(E.set(0, r() * 6, 0))) }; });
  const fit = (k: number) => { for (const { o, a, b, qa, qb } of L) { const q = smooth(clamp(k, 0, 1)); o.position.set(mix(a[0], b[0], q), mix(a[1], b[1], q), mix(a[2], b[2], q)); o.quaternion.slerpQuaternions(qa, qb, q); o.scale.setScalar(mix(1, .74, q)); } };
  fit(0); return { obj: group(...L.map(l => l.o)), fit };
}
