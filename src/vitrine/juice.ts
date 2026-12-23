import * as THREE from 'three';
import { tintWorld } from '../core/engine';
import { group } from '../core/util';
import { plated } from '../game/food';
import { thumb } from '../game/ui';
import { JUICE_GLASS, JUICER, makeFruitHalf, makeJuiceGlass, makeJuicer } from '../models/juice';
import { makePerson } from '../models/people';
import { makeBowl, makePlate } from '../models/props';
import { ROOMS } from '../models/rooms';
import type { RoomId } from '../models/rooms/types';
import { CHAIR_Z, makeSalon, makeSalonWorld, TABLE_H, TABLE_X, TABLE_Z } from '../models/salon';
import { JUICES, type FoodId } from '../models/types';
import type { View } from '../vitrine';
import { grid } from './carbonara';

const q = new URLSearchParams(location.search), room = (q.get('r') ?? 'casa') as RoomId, near = (h: number, y = .5, pitch = .84) => ({ t: [0, y, 0] as [number, number, number], w: h * 1.45, h, pitch });
/** espremedor no meio do trabalho: k = quanto já espremeu; sem fruta, k = -1 */
const work = (g: THREE.Group, i: number, k: number) => {
  const id = JUICES[i], t = makeJuicer(), c = makeJuiceGlass(id, Math.max(0, k), 0); t.setJuice(id); c.obj.position.x = JUICER.glass; g.add(t.obj, c.obj); if (k < 0) return;
  const h = makeFruitHalf(id); h.squeeze(k); h.obj.position.y = JUICER.rest; g.add(h.obj); t.setFilm(1); t.setStream(1, 0, c.top()); return (_d: number, T: number) => t.splash(T, 1, h.r);
};
const dish = (l: FoodId[]) => plated(l.map(id => ({ id, v: 1 })));
/** Cliente com o copo, no salão: n = 0 na mesa, 1 na mão ainda na mesa, 2 no meio do caminho, 3 na boca. &quem=1..5 */
function table(n: number, l: FoodId[]): View {
  const w = makeSalonWorld(room), s = makeSalon(room), x = TABLE_X[1], p = makePerson(Number(q.get('quem') ?? 1)), d = dish(l), g = d.drink!.glass.obj, { tip, grip, gripR } = JUICE_GLASS, S = .36; tintWorld(w, ROOMS[room].sky);
  p.sitting = true; p.pose = n ? 'sip' : 'table'; p.obj.position.set(x, 0, CHAIR_Z); d.obj.scale.setScalar(S); d.obj.position.set(x, TABLE_H, TABLE_Z + .12); w.scene.add(s.obj, p.obj, d.obj); w.scene.updateMatrixWorld(true);
  if (n) { g.localToWorld(p.sip.from.set(0, grip, 0)); p.sip.tip.set(tip[0], tip[1] - grip, tip[2]).multiplyScalar(S); p.sip.r = gripR * S; p.sip.near = [0, 0, .5, 1][n]; for (let k = 0; k < 60; k++) p.update(1 / 30, k / 30); w.scene.updateMatrixWorld(true); p.hold.attach(g); const u = g.scale.x; g.position.set(0, -grip * u, 0); g.quaternion.identity(); d.drink!.glass.setLevel(n > 2 ? .5 : 1); }
  return { world: w, shot: { t: [x + .35, 1.45, -.6], w: 4.7, h: 3.3, pitch: .2 }, update: (dt, t) => p.update(dt, t) };
}
export const views: Record<string, () => View> = {
  espremedor: () => grid(3, (g, i) => work(g, i, [.1, .5, .95][i]), 3.6, 1, 3, near(6.6, .8)), vazio: () => grid(1, g => { work(g, 0, -1); }, 0, 0, 1, near(4, .8)), lado: () => grid(1, g => work(g, 0, .6), 0, 0, 1, near(4, .9, .3)), perto: () => grid(1, g => work(g, Number(q.get('f') ?? 0), .6), 0, 0, 1, near(4, .8)),
  frutas: () => grid(6, (g, i) => { const h = makeFruitHalf(JUICES[i % 3]), o = group(h.obj); if (i < 3) { g.add(makeBowl(.74, .4, '#e58560')); h.obj.rotation.set(Math.PI - .55, 0, .12); o.position.y = .5; o.scale.setScalar(.92); } else { h.squeeze(1); h.obj.rotation.x = -1.4; o.position.y = .8; } g.add(o); }, 1.9, 2, 3, near(4.4, .3)),
  copos: () => grid(6, (g, i) => { g.add(makeJuiceGlass(JUICES[i % 3], i < 3 ? 1 : .35).obj); }, 1.5, 1.9, 3, near(4.6, .6, .5)), copo: () => grid(1, g => { g.add(makeJuiceGlass(JUICES[Number(q.get('f') ?? 0)]).obj); }, 0, 0, 1, near(2.4, .9, .3)),
  pratos: () => grid(4, (g, i) => { g.add(dish([['burger', 'cheese', 'melonjuice'], ['pizza', 'pepperoni', 'limejuice'], ['hotdog', 'ketchup', 'orangejuice'], ['egg', 'rice', 'orangejuice']][i] as FoodId[]).obj); }, 5, 4.4, 2, near(9.6, .3)),
  mesa: () => table(0, ['burger', 'cheese', 'melonjuice']), pega: () => table(1, ['egg', 'rice', 'orangejuice']), sobe: () => table(2, ['pizza', 'pepperoni', 'limejuice']), bebe: () => table(3, ['egg', 'rice', 'orangejuice']),
  chef: () => { const w = makeSalonWorld(room), s = makeSalon(room), p = makePerson(0), d = dish(['pizza', 'pepperoni', 'limejuice']); d.drink!.carry(true); d.obj.scale.setScalar(.36); p.pose = 'carry'; p.obj.position.set(0, 0, 1); p.carry.add(d.obj); w.scene.add(s.obj, p.obj); return { world: w, shot: q.has('longe') ? { t: [.35, 1.45, -.8], w: 12.7, h: 6.6, pitch: .5 } : { t: [0, 1.1, 1], w: 4.6, h: 3.2, pitch: .5 }, update: (dt, t) => p.update(dt, t) }; },
  bandeja: () => grid(1, g => { const d = dish(['burger', 'cheese', 'melonjuice']); d.drink!.carry(true); g.add(d.obj); }, 0, 0, 1, near(5, .3)),
  icones: () => { const v = grid(1, g => { g.add(makePlate(1)); }), box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;background:#fff8ea;display:flex;gap:14px;place-content:center;align-items:center;z-index:9'; document.body.append(box); for (const id of [...JUICES, 'rice'] as FoodId[]) for (const w of [160, 56]) { const i = new Image(); i.src = thumb(id); i.width = w; i.style.cssText = 'background:radial-gradient(circle at 50% 40%,#fdf2d8,#f6deb0);border-radius:22%'; box.append(i); } return v; },
};
