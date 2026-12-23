import * as THREE from 'three';
import { whole } from '../game/food';
import { thumb } from '../game/ui';
import { makePizza } from '../models/pizza';
import { makeBowl, makePlate } from '../models/props';
import { makeHalf, makeOnionIcon, makePepIcon, makePile, makeSlicer, makeTomatoSlices, SLICER, type SliceId } from '../models/slicer';
import type { FoodId } from '../models/types';
import { makeSnack } from '../models/snack';
import type { View } from '../vitrine';
import { grid } from './carbonara';

const put = (g: THREE.Object3D, o: THREE.Object3D, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); g.add(o); return o; }, near = (h: number, y = .5) => ({ t: [0, y, 0] as [number, number, number], w: h * 1.45, h, pitch: .82 });
/** fatiador no meio do trabalho: k = quanto já fatiou, w = onde a calabresa está na rampa */
const work = (g: THREE.Group, k: number, w: number, id: SliceId = 'pepperoni', n = 14, burger = false, S = 1.32) => { put(g, makeSlicer(), 0, SLICER.y, -.55); const b = makeBowl(.74, .4, '#e58560'), p = makePile(id, n, burger), h = makeHalf(id, burger); h.setGrip(1); b.scale.setScalar(S); put(g, b, 0, 0, 1.05); b.add(p.obj); p.show(Math.round(k * n)); h.setLeft(1 - k); h.obj.scale.setScalar(S); put(g, h.obj, 0, SLICER.y - .1 - w * Math.tan(SLICER.tilt), -.55 + w); };
export const views: Record<string, () => View> = {
  etapas: () => grid(3, (g, i) => work(g, [0, .5, 1][i], [-.6, .1, .5][i]), 3.6, 1, 3), perto: () => grid(1, g => work(g, .4, .2), 0, 0, 1, near(4.6, .9)), lado: () => grid(1, g => work(g, .4, .2), 0, 0, 1, { ...near(4.6, .9), pitch: .3 }),
  tigela: () => grid(3, (g, i) => { g.add(makeBowl(.74, .4, '#70a99d')); if (!i) return void put(g, whole('pepperoni'), .04, .2, .04); const p = makePile('pepperoni', i > 1 ? 14 : 8); p.show(p.n); g.add(p.obj); }, 1.8, 1, 3, near(3.4, .2)),
  tomate: () => grid(3, (g, i) => work(g, [0, .5, 1][i], [-.6, .1, .5][i], 'tomato'), 3.6, 1, 3), tomateFim: () => grid(3, (g, i) => work(g, [.7, .85, 1][i], [-.3, .1, .5][i], 'tomato'), 3.6, 1, 3), tomatePerto: () => grid(1, g => work(g, .5, .1, 'tomato', 14), 0, 0, 1, near(4.6, .9)), tomatePao: () => grid(1, g => work(g, .7, .1, 'tomato', 3, true), 0, 0, 1, near(4.6, .9)),
  tomates: () => grid(4, (g, i) => { if (i === 3) { g.add(makePlate(.95)); return void put(g, makeTomatoSlices(), 0, .08); } g.add(makeBowl(.74, .4, '#70a99d')); if (!i) return void put(g, whole('tomato'), .04, .2, .04); const p = makePile('tomato', i > 1 ? 14 : 6); p.show(p.n); g.add(p.obj); }, 1.9, 1, 4, near(4.6, .2)),
  pizza: () => grid(2, (g, i) => { const p = makePizza(i ? ['pepperoni', 'mushroom'] : ['pepperoni']); p.complete(1); g.add(makePlate(1.8)); put(g, p.obj, 0, .15); }, 4, 1, 2, near(5, .1)),
  cebola: () => grid(3, (g, i) => work(g, [0, .5, 1][i], [-.6, .1, .5][i], 'onion'), 3.6, 1, 3), cebolaPao: () => grid(1, g => work(g, .7, .1, 'onion', 3, true), 0, 0, 1, near(4.6, .9)),
  cebolas: () => grid(4, (g, i) => { if (i === 3) return void g.add(makeOnionIcon()); g.add(makeBowl(.74, .4, '#70a99d')); if (!i) return void put(g, whole('onion'), .04, .2, .04); const p = makePile('onion', i > 1 ? 14 : 6); p.show(p.n); g.add(p.obj); }, 1.9, 1, 4, near(4.6, .2)),
  cebolaPizza: () => grid(3, (g, i) => { const p = makePizza((i ? i > 1 ? ['onion', 'pepperoni', 'olive'] : ['pepperoni', 'onion'] : ['onion']) as 'onion'[]); p.complete(1); g.add(makePlate(1.8)); put(g, p.obj, 0, .15); }, 3.8, 1, 3, near(7.5, .1)),
  cebolaLanche: () => grid(2, (g, i) => { g.add(makePlate(1.45)); put(g, makeSnack('burger', i ? ['tomato', 'onion', 'lettuce'] : ['cheese', 'onion']), 0, .12); }, 3.1, .5, 2, near(4.4, .3)),
  cebolaCachorro: () => grid(2, (g, i) => { g.add(makePlate(1.45)); put(g, makeSnack('hotdog', i ? ['ketchup', 'mustard', 'mayo', 'onion'] : ['onion']), 0, .12); }, 3.1, .5, 2, near(4.4, .3)),
  icone: () => grid(1, g => { g.add(makePepIcon()); }, 0, 0, 1, near(1.6, .2)),
  icones: () => { const v = grid(1, () => { /* só os desenhos */ }), box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;background:#fff8ea;display:flex;gap:14px;place-content:center;align-items:center;z-index:9'; document.body.append(box); for (const id of ['pepperoni', 'onion', 'mushroom', 'ham', 'olive'] as FoodId[]) for (const w of [180, 70]) { const i = new Image(); i.src = thumb(id); i.width = w; box.append(i); } return v; },
};
