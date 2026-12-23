import * as THREE from 'three';
import type { Shot } from '../core/engine';
import { mat } from '../core/materials';
import { ball } from '../core/shapes';
import { mesh } from '../core/util';
import { makeBadge, makeBell, makeBoard, makeBowl, makeKitchenRoom, makeKitchenWorld, makeKnifeHand, makePan, makePlate, makePot, makeRing, makeSmoke, makeSteam, makeStove } from '../models/props';
import type { View } from '../vitrine';

const K: Shot = { t: [0, .3, -.05], w: 11.1, h: 5.9, pitch: .82 };
const put = <T extends THREE.Object3D>(s: THREE.Object3D, o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); s.add(o); return o; };
const world = () => { const w = makeKitchenWorld(); w.scene.add(makeKitchenRoom()); return w; };
/** peixe de mentira, só para medir o quanto a faca esconde */
const dummy = () => mesh(ball(1), mat.paint('#c98f7c'), [.2, .26 + .45, .15], [0, 0, 0], [2, .48, .95]);

function cut(y: number, x: number, z = .35, shot = K): View {
  const w = world(); put(w.scene, makeBoard(), 0, 0, .05); w.scene.add(dummy()); put(w.scene, makeKnifeHand(), x, y, z);
  put(w.scene, makeBowl(.62, .42, '#7f9f94'), -3.9, 0, 1); return { world: w, shot };
}
function cook(shot = K, burnt = false): View {
  const w = world(), s = w.scene, f = makeStove(5.9, [-1.45, 1.45]); put(s, f.obj, .5, 0, .1); f.setFlame(-1.45, true); f.setFlame(1.45, true);
  put(s, makePan(), -.95, .2, .1); put(s, makePot(), 1.95, .2, .1); for (const x of [-3.75, 4.3]) for (const z of [-.95, .95]) put(s, makePlate(.95), x, 0, z);
  const p = [makeSteam(), burnt ? makeSmoke() : makeSteam()]; put(s, p[0].obj, 1.95, .9, 0); put(s, p[1].obj, -.95, .5, 0);
  return { world: w, shot, update: (dt, t) => p.forEach(q => q.update(dt, t)) };
}
function dish(shot = K): View {
  const w = world(), s = w.scene; put(s, makePlate(1.8), 0, 0, .1); put(s, makeRing(1.95), 0, 0, .1);
  ['#c98a6c', '#7f9f94', '#d6b069'].forEach((c, i) => put(s, makeBowl(.72, .4, c), -3.4, 0, -1.55 + i * 1.6)); put(s, makePlate(.95), 3.35, 0, -.9); put(s, makeBell().obj, 3.35, 0, 1.75);
  return { world: w, shot };
}
export const views: Record<string, () => View> = {
  corte: () => cut(1.3, .4), corte2: () => cut(.5, -.5), mao: () => cut(1.3, 0, .35, { t: [.2, 1.6, 1.5], w: 4, h: 2.8, pitch: .82 }), maoLado: () => cut(1.3, 0, .35, { t: [0, 1.6, 1.4], w: 3.4, h: 2.3, pitch: .3, yaw: -1.1 }),
  fogao: () => cook(), queimou: () => cook(K, true), fogaoPerto: () => cook({ t: [.5, .3, .1], w: 6, h: 4, pitch: .6 }),
  montar: () => dish(), montarPerto: () => dish({ t: [2.3, .2, .8], w: 5, h: 3.4, pitch: .7 }),
  fundo: () => { const w = world(); w.setShadow([15, 0, 0], 7.5); return { world: w, shot: { t: [15, .8, -2.4], w: 12, h: 5, pitch: .4 } }; },
  fundo3: () => { const w = world(); w.setShadow([30, 0, 0], 7.5); return { world: w, shot: { t: [30, .8, -2.4], w: 12, h: 5, pitch: .4 } }; },
  prateleira: () => ({ world: world(), shot: { t: [-2.6, 2.6, -3], w: 2.4, h: 1.6, pitch: .4 } }),
  selos: () => { const w = world(), a = makeBadge(true), b = makeBadge(false); put(w.scene, a, -.8, .8, 0); put(w.scene, b, .8, .8, 0); return { world: w, shot: { t: [0, .7, 0], w: 4, h: 2.4, pitch: .2 } }; },
};
