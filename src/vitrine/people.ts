import * as THREE from 'three';
import { makeWorld, type Shot } from '../core/engine';
import { contact, mat } from '../core/materials';
import { capsule, disc, rbox } from '../core/shapes';
import { rep, woodTex } from '../core/textures';
import { mesh, shadows } from '../core/util';
import { makePerson, PEOPLE } from '../models/people';
import type { Face, Person, Pose } from '../models/types';
import type { View } from '../vitrine';

/** Cenário provisório: piso e parede, só para julgar as pessoas. */
function stage(shot: Shot, list: Person[], wall = -3.6): View {
  const w = makeWorld(), s = w.scene, f = woodTex('piso', '#c99a66', '#9c6b3d', 8);
  s.add(mesh(new THREE.PlaneGeometry(24, 14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: rep(f.map, 4, 3), normalMap: rep(f.normalMap, 4, 3), roughness: .6 }), [0, 0, 2]), mesh(new THREE.PlaneGeometry(24, 12), mat.paint('#e3cbb4'), [0, 6, wall]), mesh(rbox(24, 1.5, .08), mat.paint('#7fa598'), [0, .75, wall]));
  for (const p of list) { s.add(p.obj); const c = contact(.3); c.position.x = p.obj.position.x; c.position.z = p.obj.position.z; s.add(c); }
  w.setShadow(shot.t, Math.max(shot.w, shot.h) * .6);
  return { world: w, shot, update: (dt, t) => { for (const p of list) p.update(dt, t); } };
}
const who = (i: number, x: number, z = 0, pose: Pose = 'idle', face: Face = 'ok', o: Partial<Person> = {}, ry = 0) => { const p = makePerson(i); p.obj.position.set(x, 0, z); p.obj.rotation.y = ry; p.pose = pose; p.face = face; Object.assign(p, o); return p; };
const six = [0, 1, 2, 3, 4, 5].slice(0, PEOPLE);
/** Mesa e cadeira provisórias nas medidas do contrato. */
function table(v: View, x: number) {
  const g = new THREE.Group(); g.position.set(x, 0, -.9);
  g.add(mesh(disc(.85, .07), mat.wood('mel'), [0, .73, 0]), mesh(capsule(.08, .55), mat.wood('escuro'), [0, .38, 0]), mesh(disc(.36, .06), mat.wood('escuro')), mesh(rbox(.7, .07, .62), mat.wood('claro'), [0, .465, -1.12]), mesh(rbox(.66, .5, .06), mat.wood('claro'), [0, .95, -1.44]));
  v.world.scene.add(shadows(g));
}
const seated = (ps: [number, number, Pose, Face][], shot: Shot, extra: Person[] = []) => { const v = stage(shot, [...ps.map(([i, x, p, f]) => who(i, x, -2, p, f, { sitting: true })), ...extra]); for (const q of ps) table(v, q[1]); return v; };
const plate = (p: Person) => { p.carry.add(mesh(disc(.34, .035), mat.ceramic('#f4ece0'))); return p; };
const near = (x: number): Shot => ({ t: [x + .35, 1.6, -.6], w: 5.6, h: 4, pitch: .2 });
const POSES: Pose[] = ['idle', 'table', 'wave', 'yay', 'carry', 'note', 'proud', 'no', 'eat'];
const FACES: Face[] = ['ok', 'yay', 'yuck', 'chew'];

export const views: Record<string, () => View> = {
  /** ícone do jogo instalado: foto 512x512 -> public/icone-*.png */
  icone: () => stage({ t: [0, 1.98, 0], w: 1.75, h: 1.75, pitch: .04 }, [who(0, 0, 0, 'idle', 'yay')]),
  todos: () => stage({ t: [0, 1.15, 0], w: 6.9, h: 3, pitch: .12 }, six.map(i => who(i, (i - 2.5) * 1.1))),
  costas: () => stage({ t: [0, 1.15, 0], w: 6.9, h: 3, pitch: .12 }, six.map(i => who(i, (i - 2.5) * 1.1, 0, 'idle', 'ok', {}, Math.PI * .85))),
  rosto: () => stage({ t: [0, 1.72, 0], w: 1.7, h: 1.6, pitch: .08 }, [who(0, 0)]),
  perfil: () => stage({ t: [0, 1.72, 0], w: 3.6, h: 1.6, pitch: .08 }, [who(0, -.6, 0, 'idle', 'ok', {}, -.9), who(1, .6, 0, 'idle', 'ok', {}, 1.4)]),
  rostosA: () => stage({ t: [0, 1.75, 0], w: 3, h: 1.4, pitch: .08 }, [1, 2, 3].map((i, k) => who(i, (k - 1) * .95))),
  rostosB: () => stage({ t: [0, 1.6, 0], w: 3, h: 1.4, pitch: .08 }, [4, 5].map((i, k) => who(i, (k - .5) * 1))),
  cliente: () => seated([[1, -1.95, 'table', 'ok']], near(-1.95), [who(0, -.75, -.7, 'note', 'ok', {}, -.9)]),
  clientes: () => seated([[2, -4.6, 'table', 'ok'], [3, -1.95, 'eat', 'chew'], [4, .7, 'yay', 'yay']], { t: [-1.95, 1.2, -.9], w: 8, h: 4, pitch: .25 }),
  clientes2: () => seated([[5, -4.6, 'wave', 'ok'], [1, -1.95, 'no', 'yuck'], [2, .7, 'eat', 'chew']], { t: [-1.95, 1.2, -.9], w: 8, h: 4, pitch: .25 }),
  salao: () => seated([[1, -4.6, 'wave', 'ok'], [4, -1.95, 'table', 'yuck'], [3, .7, 'yay', 'yay']], { t: [.05, 1.3, -.8], w: 13.3, h: 7.1, pitch: .5 }, [who(0, 2.8, 1.4, 'idle', 'ok', { walking: true }, .8)]),
  expressoes: () => stage({ t: [0, 1.75, 0], w: 4.1, h: 2.2, pitch: .08 }, FACES.map((f, k) => who(0, (k - 1.5) * 1, 0, 'idle', f))),
  expressoes2: () => stage({ t: [0, 1.72, 0], w: 4.1, h: 2.2, pitch: .08 }, FACES.map((f, k) => who([1, 2, 3, 5][k], (k - 1.5) * 1, 0, 'idle', FACES[(k + 1) % 4]))),
  posesA: () => stage({ t: [0, 1.25, 0], w: 6.6, h: 3.4, pitch: .14 }, POSES.filter(p => p !== 'table' && p !== 'eat' && p !== 'idle').map((p, k) => { const q = who(0, (k - 2.5) * 1.12, 0, p, p === 'yay' ? 'yay' : 'ok'); return p === 'carry' ? plate(q) : q; })),
  nota: () => stage({ t: [0, 1.4, 0], w: 3.4, h: 1.9, pitch: .14 }, [who(0, -.75, 0, 'note'), who(0, .55, 0, 'note', 'ok', {}, -1)]),
  comer: () => { const v = seated([[2, 0, 'eat', 'chew'], [5, 1.8, 'eat', 'chew']], { t: [.9, 1.4, -1.6], w: 3.8, h: 2, pitch: .2 }); return v; },
  andar: () => stage({ t: [0, 1.2, 0], w: 5, h: 3, pitch: .14 }, [who(0, -1.6, 0, 'idle', 'ok', { walking: true }, 0), who(0, -.4, 0, 'idle', 'ok', { walking: true }, 1.2), plate(who(0, .8, 0, 'carry', 'ok', { walking: true }, -1.1)), who(4, 1.9, 0, 'idle', 'ok', { walking: true }, 1.4)]),
  lado: () => stage({ t: [0, 1.2, 0], w: 5, h: 3, pitch: .14 }, [plate(who(0, -1.6, 0, 'carry', 'ok', {}, 1.2)), who(0, -.4, 0, 'note', 'ok', {}, 1.2), who(0, .8, 0, 'proud', 'ok', {}, 1.2), who(1, 1.9, 0, 'idle', 'ok', { sitting: true }, 1.2)]),
  titulo: () => stage({ t: [.2, .95, 1.7], w: 5.2, h: 3.7, pitch: .2 }, [who(0, .2, 1.7, 'wave')]),
};
