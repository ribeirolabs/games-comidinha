import * as THREE from 'three';

export const PI = Math.PI;
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const smooth = (k: number) => k * k * (3 - 2 * k);
export const smoothstep = (a: number, b: number, x: number) => smooth(clamp((x - a) / (b - a), 0, 1));

/** Sorteio com semente: os modelos saem iguais toda vez. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash3 = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
/** Ruído de valor 3D, 0..1. */
export function noise3(x: number, y: number, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const u = smooth(x - X), v = smooth(y - Y), w = smooth(z - Z);
  const f = (i: number, j: number, k: number) => hash3(X + i, Y + j, Z + k);
  return mix(
    mix(mix(f(0, 0, 0), f(1, 0, 0), u), mix(f(0, 1, 0), f(1, 1, 0), u), v),
    mix(mix(f(0, 0, 1), f(1, 0, 1), u), mix(f(0, 1, 1), f(1, 1, 1), u), v), w);
}
/** Ruído fractal 3D, 0..1. */
export function fbm(x: number, y: number, z = 0, oct = 4) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise3(x, y, z); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; z = z * 2.03 + 3.7; }
  return s / n;
}

/** Liga ou desliga sombra na árvore toda. */
export function shadows<T extends THREE.Object3D>(o: T, cast = true, receive = true): T {
  o.traverse(n => { if ((n as THREE.Mesh).isMesh && !n.userData.noShadow) { n.castShadow = cast; n.receiveShadow = receive; } });
  return o;
}

/** Malha curta: geometria, material, posição, rotação e escala. */
export function mesh(g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], p: readonly number[] = [0, 0, 0], r: readonly number[] = [0, 0, 0], s: number | readonly number[] = 1) {
  const o = new THREE.Mesh(g, m);
  o.position.set(p[0], p[1], p[2]); o.rotation.set(r[0], r[1], r[2]);
  if (typeof s === 'number') o.scale.setScalar(s); else o.scale.set(s[0], s[1], s[2]);
  o.castShadow = o.receiveShadow = true;
  return o;
}
export function group(...c: THREE.Object3D[]) { const g = new THREE.Group(); if (c.length) g.add(...c); return g; }

/** Solta geometrias da memória da GPU (materiais e texturas são compartilhados e ficam). */
export function dispose(o: THREE.Object3D) {
  o.removeFromParent();
  o.traverse(n => { const m = n as THREE.InstancedMesh; m.userData.free?.(); if (m.isInstancedMesh) m.dispose(); if (m.isMesh && !m.geometry.userData.shared) m.geometry.dispose(); });
}
