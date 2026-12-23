import { draw, step } from '../core/engine';
import { plated } from '../game/food';
import { eatTime, pastaMeal } from '../game/garfada';
import { makePerson } from '../models/people';
import { ROOMS } from '../models/rooms';
import type { RoomId } from '../models/rooms/types';
import { CHAIR_Z, makeSalon, makeSalonWorld, TABLE_H, TABLE_X, TABLE_Z } from '../models/salon';
import { tintWorld } from '../core/engine';
import { loadTextures } from '../core/textures';
import type { FoodId } from '../models/types';
import type { View } from '../vitrine';
import { grid } from './carbonara';

/** Pratos sendo comidos: em cada fila, 3 momentos. */
const row = (l: FoodId[][]): View => grid(l.length * 3, (g, i) => { const p = plated(l[Math.floor(i / 3)].map(id => ({ id, v: 1 }))); g.add(p.obj); return () => p.bites.forEach(b => b.bite([1 / 6, .5, 5 / 6][i % 3])); }, 4, 3.8, 3, { t: [0, .3, 0], w: 12.5, h: 8, pitch: .6 });
const q = new URLSearchParams(location.search), room = (q.get('r') ?? 'casa') as RoomId;
if (q.get('v') === 'comer/garfada') await loadTextures(room);
/** Cliente comendo macarrão no salão: &prato=redpasta&quem=2&mesa=1&prova. window.passo(dt) anda no tempo e desenha (ferramentas/garfada.mjs). */
function garfada(): View {
  const id = (q.get('prato') ?? 'redpasta') as FoodId, i = Number(q.get('mesa') ?? 1), world = makeSalonWorld(room), s = makeSalon(room), p = makePerson(Number(q.get('quem') ?? 1)), d = plated([{ id, v: Number(q.get('ponto') ?? 1) }]), x = TABLE_X[i], all = !q.has('prova'); tintWorld(world, ROOMS[room].sky);
  p.sitting = true; p.pose = 'table'; p.obj.position.set(x, 0, CHAIR_Z); d.obj.scale.setScalar(.36); d.obj.position.set(x, TABLE_H, TABLE_Z + .12); world.scene.add(s.obj, p.obj, d.obj); for (let k = 0; k < 40; k++) p.update(1 / 30, k / 30);
  let t = 0, m: ReturnType<typeof pastaMeal> | null = pastaMeal(p, d.obj, d.bites[0].fork!, all); p.pose = 'eat'; p.face = 'chew'; const T = eatTime(all), go = (dt: number) => { if (m) { t += dt; m.at(Math.min(t, T)); } p.update(dt, 2 + t); m?.after(dt); if (m && t >= T) { m.end(); m = null; p.pose = 'yay'; p.face = 'yay'; } };
  (window as any).passo = (dt: number, n = 1) => { for (let k = 0; k < n; k++) { step(dt); go(dt); } draw(); return t; }; go(0);
  return { world, shot: { t: [x + .05, 1.28, -1.1], w: 2.7, h: 2.05, pitch: .36 } };
}
export const views: Record<string, () => View> = {
  lanche: () => row([['burger', 'cheese', 'lettuce', 'tomato'], ['hotdog', 'ketchup', 'mustard']]),
  garfada,
  pizza: () => row([['pizza', 'pepperoni', 'tomato'], ['fish', 'rice', 'tomato']]),
};
