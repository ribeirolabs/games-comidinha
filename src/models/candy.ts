import * as THREE from 'three';
import { memo } from '../core/textures';
import { PI, rng } from '../core/util';
import { lathe } from '../core/shapes';
import { tidy, weldNormals } from './leve';

/** Confeitos de chocolate com casquinha colorida, para a pizza doce. São sempre os mesmos: os do potinho, os que caem e os da pizza. */
const TAU = PI * 2, SLICES = 6, R = .124, HY = .064;
/** o máximo numa pizza só */
export const CANDY_MAX = 40;
const COLORS = ['#c23a30', '#e9b43a', '#3f7fa8', '#e07f30', '#5d9c4a', '#7a4628'];
export const CANDY_BAKED: [number, number, number] = [.93, .9, .88];
/** lentilha gordinha, centro na origem */
export const candyGeo = () => memo('confeito:g', () => { const p: number[][] = []; for (let i = 0; i <= 8; i++) { const a = -PI / 2 + i / 8 * PI, c = Math.cos(a), s = Math.sin(a); p.push([c ** .82 * R, Math.sign(s) * Math.abs(s) ** 1.12 * HY]); } const g = tidy(lathe(p, 16)); weldNormals(g); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); g.userData.shared = true; return g; });
export const candyMat = () => memo('confeito:m', () => new THREE.MeshPhysicalMaterial({ roughness: .4, clearcoat: .45, clearcoatRoughness: .22, vertexColors: true }));
export const candyColors = (n: number) => memo('confeito:cor' + n, () => { const r = rng(6), a = new Float32Array(n * 3), c = new THREE.Color(); let last = -1; for (let i = 0; i < n; i++) { let k = Math.floor(r() * 6); if (k === last) k = (k + 1 + Math.floor(r() * 4)) % 6; last = k; c.set(COLORS[k]).toArray(a, i * 3); } return new THREE.InstancedBufferAttribute(a, 3); });
/** Onde cai cada confeito, em ordem de fatia e sem ficar em cima do corte nem das frutas `busy`. P = como em makePizza: [x, z, giro, inclinação, tamanho, atraso]. */
export function candySpots(busy: number[][], n: number): { P: Float32Array; fat: number[] } {
  return memo('confeito:lugar' + n + busy.map(b => b[0].toFixed(2)).join(), () => {
    const r = rng(23), l: number[][] = [], goal = n < 2 ? CANDY_MAX : n < 3 ? 30 : 24;
    for (let t = 0; t < 6000 && l.length < goal; t++) {
      const q = r() * TAU, d = Math.sqrt(r()) * 1.12, x = Math.cos(q) * d, z = Math.sin(q) * d, f = q / TAU * SLICES, cut = Math.abs(f - Math.round(f)) / SLICES * TAU * d;
      if (cut < R * .8 || busy.some(b => Math.hypot(b[0] - x, b[1] - z) < .36) || l.some(p => Math.hypot(p[0] - x, p[1] - z) < R * (n < 2 ? 2.12 : 2.02))) continue; l.push([x, z, r() * TAU, (r() - .5) * .5, .95 + r() * .1, r(), Math.floor(f)]);
    }
    l.sort((a, b) => a[6] - b[6]); return { P: new Float32Array(l.flatMap(p => p.slice(0, 6))), fat: l.map(p => p[6]) };
  });
}
/** Montinho de confeitos no potinho de raio ≈.74. `show(k)` = só os k primeiros: os de cima vão embora antes. */
export function makeCandyPile(): { obj: THREE.InstancedMesh; n: number; show(k: number): void } {
  const n = CANDY_MAX, s = memo('confeito:monte', () => {
    const r = rng(9), m = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), L: [number, number, number][] = [[19, .47, .3], [13, .33, .4], [8, .19, .5]]; let i = 0;
    for (const [c, d, y] of L) for (let j = 0; j < c; j++) { const q = Math.sqrt((j + .5) / c) * d, a = j * 2.39996 + c; P.set(Math.cos(a) * q, y + .06 * (1 - (q / d) ** 2) + r() * .02, Math.sin(a) * q); Q.setFromEuler(new THREE.Euler((r() - .5) * .9 + Math.sin(a) * .3, r() * 6, (r() - .5) * .9 - Math.cos(a) * .3)); M.compose(P, Q, ONE).toArray(m.array, i++ * 16); }
    return m;
  }), o = new THREE.InstancedMesh(candyGeo(), candyMat(), 0); o.instanceMatrix = s; o.instanceColor = candyColors(n); o.count = n; o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
  return { obj: o, n, show(k) { o.count = k; o.visible = k > 0; } };
}
