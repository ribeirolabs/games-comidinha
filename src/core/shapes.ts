import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, fbm } from './util';

/** Caixa de cantos arredondados (tamanhos inteiros, não metades). */
export const rbox = (w: number, h: number, d: number, r = .05, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
export const ball = (r = 1, w = 32, h = 20) => new THREE.SphereGeometry(r, w, h);
export const capsule = (r: number, len: number, seg = 16) => new THREE.CapsuleGeometry(r, len, 6, seg);
/** Cilindro com as bordas arredondadas, base em y=0. */
export function disc(r: number, h: number, bevel = .02, seg = 48) {
  const b = Math.min(bevel, h / 2, r), p: [number, number][] = [[0, 0]];
  for (let i = 0; i <= 4; i++) { const a = -Math.PI / 2 + i / 4 * Math.PI / 2; p.push([r - b + b * Math.cos(a), b + b * Math.sin(a)]); }
  for (let i = 0; i <= 4; i++) { const a = i / 4 * Math.PI / 2; p.push([r - b + b * Math.cos(a), h - b + b * Math.sin(a)]); }
  p.push([0, h]); return lathe(p, seg);
}
/** Peça de revolução a partir de pontos [raio, altura]. */
export const lathe = (pts: readonly (readonly number[])[], seg = 48) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(1e-4, p[0]), p[1])), seg);
/** Tubo ao longo de pontos. `radius` pode variar com t (0..1). */
export function tube(pts: readonly (readonly number[])[], radius: number | ((t: number) => number), seg = 24, rad = 10, closed = false) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), closed);
  const g = new THREE.TubeGeometry(c, seg, 1, rad, closed), a = g.attributes.position, v = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { const t = i / seg, r = typeof radius === 'number' ? radius : radius(t); c.getPointAt(closed ? t % 1 : t, o); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; v.fromBufferAttribute(a, k).sub(o).multiplyScalar(r).add(o); a.setXYZ(k, v.x, v.y, v.z); } }
  g.computeVertexNormals(); return g;
}
/** Deforma a geometria com ruído suave, para tirar a cara de forma perfeita. */
export function wobble<T extends THREE.BufferGeometry>(g: T, amp: number, freq = 2, seed = 0): T {
  const a = g.attributes.position, m = g.attributes.normal, d: number[] = [];
  for (let i = 0; i < a.count; i++) d.push((fbm(a.getX(i) * freq + 50 + seed, a.getY(i) * freq + 50, a.getZ(i) * freq + 50, 3) - .5) * 2 * amp);
  for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) + m.getX(i) * d[i], a.getY(i) + m.getY(i) * d[i], a.getZ(i) + m.getZ(i) * d[i]);
  smoothNormals(g); return g;
}
/** Recalcula normais sem deixar a emenda de uv aparecendo. */
export function smoothNormals(g: THREE.BufferGeometry) {
  g.computeVertexNormals(); const a = g.attributes.position, n = g.attributes.normal, m = new Map<string, number[]>();
  for (let i = 0; i < a.count; i++) { const k = `${Math.round(a.getX(i) * 1e4)},${Math.round(a.getY(i) * 1e4)},${Math.round(a.getZ(i) * 1e4)}`; const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); }
  for (const l of m.values()) if (l.length > 1) { let x = 0, y = 0, z = 0; for (const i of l) { x += n.getX(i); y += n.getY(i); z += n.getZ(i); } const q = 1 / (Math.hypot(x, y, z) || 1); for (const i of l) n.setXYZ(i, x * q, y * q, z * q); }
}
/** Pinta os vértices: f(x,y,z,normalY) => cor. O material precisa de vertexColors. */
export function paint<T extends THREE.BufferGeometry>(g: T, f: (x: number, y: number, z: number, ny: number, out: THREE.Color) => void, name = 'color'): T {
  const a = g.attributes.position, n = g.attributes.normal, c = new Float32Array(a.count * 3), k = new THREE.Color();
  for (let i = 0; i < a.count; i++) { f(a.getX(i), a.getY(i), a.getZ(i), n.getY(i), k); c[i * 3] = clamp(k.r, 0, 1); c[i * 3 + 1] = clamp(k.g, 0, 1); c[i * 3 + 2] = clamp(k.b, 0, 1); }
  g.setAttribute(name, new THREE.BufferAttribute(c, 3)); return g;
}
export { mergeVertices };
