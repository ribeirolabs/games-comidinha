import * as THREE from 'three';
import { whole } from '../game/food';
import { thumb } from '../game/ui';
import { makePizza } from '../models/pizza';
import { makeBowl, makePlate } from '../models/props';
import { makeHalfPep, makePepIcon, makePepPile, makeSlicer, SLICER } from '../models/slicer';
import type { FoodId } from '../models/types';
import type { View } from '../vitrine';
import { grid } from './carbonara';

const put = (g: THREE.Object3D, o: THREE.Object3D, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); g.add(o); return o; }, near = (h: number, y = .5) => ({ t: [0, y, 0] as [number, number, number], w: h * 1.45, h, pitch: .82 });
/** fatiador no meio do trabalho: k = quanto já fatiou, w = onde a calabresa está na rampa */
const work = (g: THREE.Group, k: number, w: number, n = 20, S = 1.32) => { put(g, makeSlicer(), 0, SLICER.y, -.55); const b = makeBowl(.74, .4, '#e58560'), p = makePepPile(n), h = makeHalfPep(); b.scale.setScalar(S); put(g, b, 0, 0, 1.05); b.add(p.obj); p.show(Math.round(k * n)); h.setLeft(1 - k); h.obj.scale.setScalar(S); put(g, h.obj, 0, SLICER.y - .1 - w * Math.tan(SLICER.tilt), -.55 + w); };
export const views: Record<string, () => View> = {
  etapas: () => grid(3, (g, i) => work(g, [0, .5, 1][i], [-.6, .1, .5][i]), 3.6, 1, 3), perto: () => grid(1, g => work(g, .4, .2), 0, 0, 1, near(4.6, .9)), lado: () => grid(1, g => work(g, .4, .2), 0, 0, 1, { ...near(4.6, .9), pitch: .3 }),
  tigela: () => grid(3, (g, i) => { g.add(makeBowl(.74, .4, '#70a99d')); if (!i) return void put(g, whole('pepperoni'), .04, .2, .04); const p = makePepPile(i > 1 ? 20 : 8); p.show(p.n); g.add(p.obj); }, 1.8, 1, 3, near(3.4, .2)),
  pizza: () => grid(2, (g, i) => { const p = makePizza(i ? ['pepperoni', 'mushroom'] : ['pepperoni']); p.complete(1); g.add(makePlate(1.8)); put(g, p.obj, 0, .15); }, 4, 1, 2, near(5, .1)),
  icone: () => grid(1, g => { g.add(makePepIcon()); }, 0, 0, 1, near(1.6, .2)),
  icones: () => { const v = grid(1, () => { /* só os desenhos */ }), box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;background:#fff8ea;display:flex;gap:14px;place-content:center;align-items:center;z-index:9'; document.body.append(box); for (const id of ['pepperoni', 'mushroom', 'ham', 'olive'] as FoodId[]) for (const w of [180, 70]) { const i = new Image(); i.src = thumb(id); i.width = w; box.append(i); } return v; },
};
