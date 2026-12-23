import * as THREE from 'three';
import type { Shot } from '../core/engine';
import { makeRiceBowlRaw } from '../models/foods';
import { makeKitchenRoom, makeKitchenWorld, makePlate, makePot, makeStove, BURNER } from '../models/props';
import { makeJug, makePotRice, makePotWater, makeRiceDrop, POUR_JUG, pourLevel } from '../models/water';
import type { View } from '../vitrine';

const K: Shot = { t: [.1, .3, -.15], w: 8.8, h: 5.6, pitch: .84 }, WIDE: Shot = { t: [0, .5, -.1], w: 10.4, h: 6.4, pitch: .84 };
const put = <T extends THREE.Object3D>(s: THREE.Object3D, o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); s.add(o); return o; };
const world = () => { const w = makeKitchenWorld(); w.scene.add(makeKitchenRoom()); return w; };
type Up = (dt: number, t: number) => void;
/** várias panelas em grade, 3 por fila */
function pots(n: number, f: (s: THREE.Group, i: number) => Up | void, shot = WIDE, dx = 3.3, dz = 2.9): View {
  const w = world(), ups: Up[] = [], rows = Math.ceil(n / 3);
  for (let i = 0; i < n; i++) { const g = new THREE.Group(), c = Math.min(3, n - Math.floor(i / 3) * 3); put(w.scene, g, (i % 3 - (c - 1) / 2) * dx, 0, (Math.floor(i / 3) - (rows - 1) / 2) * dz); g.add(makePot()); const q = new THREE.Group(); q.position.y = .05; g.add(q); const u = f(q, i); if (u) ups.push(u); }
  return { world: w, shot, update: (d, t) => ups.forEach(u => u(d, t)) };
}
const pour = (g: THREE.Group, k: number): Up => { const j = makeJug(), a = makePotWater(); put(g, j.obj, ...POUR_JUG); g.add(a.obj); j.setPour(k); return () => { a.setLevel(Math.max(0, pourLevel(k) - .02)); a.setLevel(pourLevel(k)); }; };
const drop = (g: THREE.Group, k: number): Up => { const a = makePotWater(), d = makeRiceDrop(); a.setLevel(1); g.add(a.obj, d.obj); d.setTime(k); return () => d.setTime(k); };
const cook = (g: THREE.Group, v: number): Up => { const r = makePotRice(); g.add(r.obj); r.setDone(v); return r.update; };
const near = (h = 2.6): Shot => ({ t: [-.2, .8, -.1], w: h * 1.45, h, pitch: .84 });
/** etapa do fogão como no jogo */
function scene(f: (g: THREE.Group) => Up | void, extra = true, shot = K): View {
  const w = world(), s = w.scene, g = new THREE.Group(); put(s, makeStove().obj, .1 - BURNER[0][0], 0, .1 - BURNER[0][1]); put(s, makePot(), .1, .2, .1); put(s, g, .1, .25, .1);
  if (extra) { put(s, makeJug().obj, -3.1, 0, -.95); put(s, makePlate(.95), -3.1, 0, .95); put(s, makeRiceBowlRaw(), -3.1, .08, .95); }
  const u = f(g); return { world: w, shot, update: (d, t) => u?.(d, t) };
}
const P = [.12, .34, .46, .6, .74, .84], D = [.15, .3, .45, .6, .8, 1], V = [0, .3, .6, 1, 1.45, 2];
export const views: Record<string, () => View> = {
  jarra: () => scene(() => {}), jarraPerto: () => scene(() => {}, true, { t: [-3, .5, 0], w: 4.6, h: 3.2, pitch: .84 }),
  despejar: () => pots(6, (g, i) => pour(g, P[i])), despejarJogo: () => scene(g => pour(g, .52)), despejarPerto: () => pots(1, g => pour(g, .5), near(3.2)),
  agua: () => pots(1, g => { const a = makePotWater(); a.setLevel(1); g.add(a.obj); }, near()),
  cair: () => pots(6, (g, i) => drop(g, D[i])), cairPerto: () => pots(1, g => drop(g, .45), near(3)),
  arroz: () => pots(6, (g, i) => cook(g, V[i])), arrozJogo: () => scene(g => cook(g, .3)),
  arroz0: () => pots(1, g => cook(g, 0), near()), arroz3: () => pots(1, g => cook(g, .3), near()), arroz6: () => pots(1, g => cook(g, .6), near()), arroz8: () => pots(1, g => cook(g, .8), near()), arroz1: () => pots(1, g => cook(g, 1), near()), arroz14: () => pots(1, g => cook(g, 1.45), near()), arroz2: () => pots(1, g => cook(g, 2), near()),
};
