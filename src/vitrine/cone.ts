import * as THREE from 'three';
import type { Shot } from '../core/engine';
import { makeCone } from '../models/cone';
import { plated } from '../game/food';
import { GRIP } from '../models/cone';
import { makePerson } from '../models/people';
import { CHAIR_Z, makeSalon, makeSalonWorld, TABLE_H, TABLE_X, TABLE_Z } from '../models/salon';
import { makeKitchenRoom, makeKitchenWorld } from '../models/props';
import type { FlavorId, FoodId, SweetId } from '../models/types';
import type { View } from '../vitrine';

const K: Shot = { t: [0, 1.7, .1], w: 11, h: 6.4, pitch: .62 };
type C = [FlavorId[], SweetId[]?, number?];
const row = (l: C[], shot = K, dx = 2.4, s = 1.1) => (): View => { const w = makeKitchenWorld(); w.scene.add(makeKitchenRoom()); let n = 0, d = 0; l.forEach(([f, t, k], i) => { const c = makeCone(f, t ?? []); if (k) c.setEaten(k); c.obj.position.set((i - (l.length - 1) / 2) * dx, 0, .9); c.obj.scale.setScalar(s); w.scene.add(c.obj); if (!i) c.obj.traverse(m => { const q = m as THREE.Mesh; if (q.isMesh) { d++; n += (q.geometry.index?.count ?? 0) / 3; } }); }); console.warn(`${n} triângulos, ${d} malhas`); return { world: w, shot }; };
const F: FlavorId[] = ['strawberry', 'vanilla', 'chocolate'];
/** clientes com a casquinha na mão: [quantas bolas, quanto já comeu, perto da boca] */
const hand = (l: [number, number, number][], who = [1, 2, 3], shot: Shot = { t: [-1.95, 1.2, -1.2], w: 8.6, h: 3, pitch: .2 }) => (): View => {
  const w = makeSalonWorld('casa'), room = makeSalon('casa'); w.scene.add(room.obj); const P = l.map(([n, k, near], i) => {
    const p = makePerson(who[i]), d = plated((['cone', ...F.slice(0, n), 'syrup'] as FoodId[]).map(id => ({ id, v: 1 }))), h = d.bites[0].hold!; p.obj.position.set(TABLE_X[i], 0, CHAIR_Z); p.sitting = true; p.pose = 'lick'; p.face = near ? 'chew' : 'ok'; d.obj.scale.setScalar(.36); d.obj.position.set(TABLE_X[i], TABLE_H, TABLE_Z + .12); w.scene.add(p.obj, d.obj);
    d.bites[0].bite(k); p.hold.attach(h.cone); const s = h.cone.scale.x; h.cone.position.set(0, -GRIP * s, 0); h.cone.quaternion.identity(); p.lick.near = near; p.lick.reach = Math.max(.02, h.tall(k) - GRIP) * p.hold.getWorldScale(new THREE.Vector3()).x * s; return p; });
  return { world: w, shot, update(dt, t) { P.forEach(p => p.update(dt, t)); } };
};
export const views: Record<string, () => View> = {
  pilha: row([[['strawberry']], [['chocolate', 'vanilla']], [F], [['vanilla', 'chocolate', 'strawberry'], ['syrup', 'cherry']]]),
  coberturas: row([[['strawberry', 'vanilla'], ['sprinkles']], [['vanilla', 'chocolate', 'strawberry'], ['syrup']], [['chocolate'], ['cherry']], [['chocolate', 'strawberry', 'vanilla'], ['syrup', 'sprinkles', 'cherry']]]),
  perto: row([[F, ['syrup']]], { t: [0, 1.7, .9], w: 5, h: 4.4, pitch: .5 }), waffle: row([[['vanilla']]], { t: [0, 1.1, .9], w: 3, h: 2.6, pitch: .5 }),
  perfil: hand([[2, 0, 0], [2, 0, 1]], [1, 4], { t: [-3.3, 1.35, -1.6], w: 4.6, h: 2.2, pitch: .2 }), mao: hand([[1, 0, 0], [2, 0, 0], [3, 0, 0]]), boca: hand([[1, 0, 1], [2, 0, 1], [3, 0, 1]], [4, 5, 1]), maoFim: hand([[3, .33, 0], [3, .75, 0], [3, .9, 1]], [2, 3, 4]),
  comendo: row([0, 1 / 12, 2 / 12, 2.6 / 12, 5 / 12].map((k): C => [F, ['syrup', 'cherry'], k]), K, 1.95), comendoFim: row([8 / 12, 9 / 12, 9.5 / 12, 10 / 12, 11 / 12].map((k): C => [F, ['syrup'], k]), K, 1.95),
};
