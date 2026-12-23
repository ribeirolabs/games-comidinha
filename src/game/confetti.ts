import * as THREE from 'three';
import { onTick } from '../core/engine';
import { mat } from '../core/materials';
import { rbox } from '../core/shapes';
import { dispose } from '../core/util';

const COLORS = ['#d8503f', '#e9b949', '#4f8f86', '#e79a8c', '#fff6e6'].map(c => new THREE.Color(c)), O = new THREE.Object3D();
/** Confete num desenho só, saindo do ponto dado. Sem cena, devolve só a malha parada (para o preparo). */
export function confetti(at: readonly number[], scene?: THREE.Scene): { obj: THREE.Object3D; stop(): void } {
  const N = 46, m = new THREE.InstancedMesh(rbox(.1, .012, .06, .004, 1), mat.paint('#ffffff'), N); m.frustumCulled = false;
  const a = Array.from({ length: N }, (_, i) => { m.setColorAt(i, COLORS[i % 5]); return { p: [at[0] + (Math.random() - .5) * .5, at[1], at[2]], v: [(Math.random() - .5) * 4.6, 2.5 + Math.random() * 3, (Math.random() - .3) * 2], r: Math.random() * 6 }; });
  if (!scene) return { obj: m, stop() { /* parado */ } }; scene.add(m);
  const stop = onTick(dt => { a.forEach((c, i) => { c.v[1] -= 6 * dt; c.v[0] *= .985; c.p[0] += c.v[0] * dt; c.p[1] += c.v[1] * dt * (c.v[1] < 0 ? .45 : 1); c.p[2] += c.v[2] * dt; c.r += dt * 7; O.position.set(c.p[0], c.p[1], c.p[2]); O.rotation.set(c.r, 0, c.r * .7); O.updateMatrix(); m.setMatrixAt(i, O.matrix); }); m.instanceMatrix.needsUpdate = true; });
  return { obj: m, stop() { stop(); dispose(m); m.dispose(); } };
}
