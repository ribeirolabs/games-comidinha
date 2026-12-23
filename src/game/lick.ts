import * as THREE from 'three';
import { tween, wait } from '../core/engine';
import { dispose } from '../core/util';
import { GRIP } from '../models/cone';
import type { Person } from '../models/types';
import { sfx } from './audio';
import type { Bite } from './food';

/** O cliente tira a casquinha do suporte, segura e come de cima para baixo: três lambidas por bola, cereja na primeira, e a casquinha por último, em três mordidas. */
export async function lickCone(p: Person, { bite, hold }: Bite) {
  const { cone, n, tall } = hold!, q = new THREE.Quaternion(), to = new THREE.Vector3(), up = cone.position.y;
  await tween(.3, k => { cone.position.y = up + k * .55; }); // sai do furo
  p.hold.attach(cone); const s = cone.scale.x, a = cone.position.clone(), qa = cone.quaternion.clone(); const reach = (k: number) => { p.lick.reach = Math.max(.02, tall(k) - GRIP) * p.hold.getWorldScale(to).x * s; };
  p.lick.near = 0; reach(0); p.pose = 'lick'; p.face = 'ok'; await tween(.55, k => { cone.position.lerpVectors(a, to.set(0, -GRIP * s, 0), k); cone.quaternion.slerpQuaternions(qa, q, k); });
  for (let r = 0; r <= n; r++) {
    p.lick.near = 1; await wait(.32); p.face = 'chew'; if (r < n) sfx.plop(); else sfx.munch();
    for (let i = 0; i < 3; i++) { const from = (r * 3 + i) / ((n + 1) * 3); await tween(.2, k => { const t = from + k / ((n + 1) * 3); bite(t); reach(t); }); await wait(.16); }
    p.lick.near = 0; sfx.munch(); await wait(.5); // mastiga com ela longe da boca, para dar para ver o que falta
  }
  p.pose = 'table'; dispose(cone);
}
