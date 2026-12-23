import { tintWorld, type Shot } from '../core/engine';
import { mat } from '../core/materials';
import { capsule, ball } from '../core/shapes';
import { group, mesh } from '../core/util';
import { CHAIR_Z, makeSalon, makeSalonWorld, SEAT_H, TABLE_H, TABLE_X } from '../models/salon';
import { makeKitchenRoom, makeKitchenWorld } from '../models/props';
import { ROOMS } from '../models/rooms';
import { makePerson } from '../models/people';
import { loadTextures } from '../core/textures';
import type { RoomId } from '../models/rooms/types';
import type { View } from '../vitrine';

/** Boneco provisório de 2.1 de altura, só para conferir a escala. */
function dummy(x: number, z: number, c: string, sit = false) {
  const g = group(mesh(capsule(.33, .62), mat.cloth(c), [0, .85, 0]), mesh(ball(.46), mat.skin('#e0a981'), [0, 1.62, 0]));
  if (sit) { g.children[0].scale.y = .75; g.children[0].position.y = SEAT_H + .42; g.children[1].position.y = SEAT_H + 1.02; for (const s of [-1, 1]) g.add(mesh(ball(.1), mat.skin('#e0a981'), [s * .36, TABLE_H + .08, .42])); }
  g.position.set(x, 0, z); return g;
}
const room = (new URLSearchParams(location.search).get('r') ?? 'casa') as RoomId; // &r=praia mostra outro restaurante
const kit = new URLSearchParams(location.search).get('k'); // &k=griddle (lanche) ou &k=oven (pizza)
await loadTextures(room);
function view(shot: Shot, people = true): View {
  const world = makeSalonWorld(room), t0 = performance.now(), s = makeSalon(room), ms = Math.round(performance.now() - t0); world.scene.add(s.obj); if (kit) s.setKitchen(kit as 'stove');
  if (people) world.scene.add(dummy(TABLE_X[0], CHAIR_Z, '#b7654f', true), dummy(TABLE_X[2], CHAIR_Z, '#47617f', true), dummy(2.3, 1.2, '#efe7da'));
  let n = 0, d = 0; s.obj.traverse(o => { const g = (o as any).isMesh && (o as any).geometry; if (g) d++, n += (g.index?.count ?? g.attributes.position.count) / 3; }); console.info(`salão: ${Math.round(n)} triângulos, ${d} malhas, ${ms} ms`);
  return { world, shot, update: (dt, t) => s.update(dt, t) };
}
const near = (i: number): Shot => ({ t: [TABLE_X[i] + .35, 1.6, -.6], w: 5.6, h: 4, pitch: .2 });
/** Com as pessoas de verdade, como no jogo. */
function gente(shot: Shot): View {
  const v = view(shot, false), chef = makePerson(0), a = makePerson(1), b = makePerson(2), all = [chef, a, b];
  chef.obj.position.set(2.3, 0, 1.2); a.obj.position.set(TABLE_X[0], 0, CHAIR_Z); b.obj.position.set(TABLE_X[1], 0, CHAIR_Z);
  a.sitting = b.sitting = true; a.pose = 'wave'; b.pose = 'table'; v.world.scene.add(...all.map(p => p.obj));
  return { ...v, update(dt, t) { v.update!(dt, t); all.forEach(p => p.update(dt, t)); } };
}
export const views: Record<string, () => View> = {
  gente: () => gente({ t: [.05, 1.3, -.8], w: 13.3, h: 7.1, pitch: .5 }),
  gentePerto: () => gente(near(1)),
  jogo: () => view({ t: [.05, 1.3, -.8], w: 13.3, h: 7.1, pitch: .5 }),
  /** tablet em pé */
  emPe: () => gente({ t: [.35, 1.45, -.8], w: 12.7, h: 6.6, pitch: .5 }),
  /** bancada de preparo com as cores do restaurante */
  bancada: () => { const w = makeKitchenWorld(); tintWorld(w, ROOMS[room].sky, true); w.scene.add(makeKitchenRoom(ROOMS[room].look)); return { world: w, shot: { t: [0, .3, .1], w: 11.6, h: 7.3, pitch: .84 } }; },
  vazio: () => view({ t: [.05, 1.3, -.8], w: 13.3, h: 7.1, pitch: .5 }, false),
  mesa0: () => view(near(0)), mesa1: () => view(near(1)), mesa2: () => view(near(2)),
  titulo: () => view({ t: [.2, .95, 1.7], w: 5.2, h: 3.7, pitch: .2 }),
  cozinha: () => view({ t: [4.9, 1.5, -2.6], w: 5.2, h: 3.6, pitch: .4 }, false),
};
