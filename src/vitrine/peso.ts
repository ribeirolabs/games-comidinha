import * as THREE from 'three';
import { camera, placeCamera, renderer, type Shot, type World } from '../core/engine';
import { mat } from '../core/materials';
import { ball } from '../core/shapes';
import { mesh } from '../core/util';
import { makeFood, makePotRice, makeRawEgg, makeRiceBowlRaw } from '../models/foods';
import { makePerson } from '../models/people';
import { makeBadge, makeBell, makeBoard, makeBowl, makeKitchenRoom, makeKitchenWorld, makeKnifeHand, makePan, makePlate, makePot, makeRing, makeSmoke, makeSteam, makeStove } from '../models/props';
import { CHAIR_Z, makeSalon, makeSalonWorld, TABLE_H, TABLE_X, TABLE_Z } from '../models/salon';
import type { MealId, Person, Puff } from '../models/types';
import type { View } from '../vitrine';

/**
 * Peso dos modelos nos enquadramentos do jogo. Cada vista deixa `window.peso()` com triângulos e chamadas de desenho,
 * com e sem sombra, e `window.pecas` com o peso e o tempo de criação (1ª e 2ª vez) de cada peça.
 */
Math.random = () => .5; // fotos de antes e depois na mesma pose
type Piece = { nome: string; tri: number; malhas: number; ms: number[] };
const pecas: Piece[] = []; (window as any).pecas = pecas;
const count = (o: THREE.Object3D) => {
  let tri = 0, malhas = 0; o.traverse(q => { const m = q as THREE.InstancedMesh; if (!m.isMesh) return; malhas++; tri += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); });
  return { tri: Math.round(tri), malhas };
};
/** Cria duas vezes (a segunda mede o cache) e anota. */
function make<T>(nome: string, f: () => T, obj: (t: T) => THREE.Object3D): T {
  const a = performance.now(), r = f(), b = performance.now(); f(); const c = performance.now();
  pecas.push({ nome, ...count(obj(r)), ms: [+(b - a).toFixed(1), +(c - b).toFixed(1)] }); return r;
}
const self = <T extends THREE.Object3D>(o: T) => o, ofObj = (o: { obj: THREE.Object3D }) => o.obj;
/** Atalhos: criam a peça já anotada. */
const G = (nome: string, f: () => THREE.Group) => make(nome, f, self);
const food = (id: MealId, v = 1) => { const f = make(`${id} ${v}`, () => makeFood(id, v), ofObj); return f; };

function meter(w: World) {
  (window as any).peso = () => {
    const i = renderer.info, out: Record<string, number> = {}, auto0 = renderer.shadowMap.autoUpdate; i.autoReset = false; placeCamera();
    for (const [k, auto] of [['', true], ['SemSombra', false]] as const) { renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = auto; i.reset(); renderer.setRenderTarget(null); renderer.render(w.scene, camera); out['tri' + k] = i.render.triangles; out['draw' + k] = i.render.calls; }
    renderer.shadowMap.autoUpdate = auto0; i.autoReset = true; return out;
  };
}
const put = <T extends THREE.Object3D>(s: THREE.Object3D, o: T, x: number, y: number, z: number, k = 1) => { o.position.set(x, y, z); o.scale.setScalar(k); s.add(o); return o; };
const who = (i: number, x: number, z: number, o: Partial<Person> = {}, ry = 0) => { const p = make('pessoa ' + i, () => makePerson(i), ofObj); p.obj.position.set(x, 0, z); p.obj.rotation.y = ry; return Object.assign(p, o); };

/** Salão do jogo, com quem for preciso. */
function salon(shot: Shot, people: () => Person[], extra?: (w: World, p: Person[]) => void): View {
  const w = makeSalonWorld(), s = make('salão', makeSalon, ofObj); w.scene.add(s.obj); const l = people(); l.forEach(p => w.scene.add(p.obj)); extra?.(w, l); meter(w);
  return { world: w, shot, update: (dt, t) => { s.update(dt, t); l.forEach(p => p.update(dt, t)); } };
}
const near = (i: number): Shot => ({ t: [TABLE_X[i] + .35, 1.45, -.6], w: 4.7, h: 3.3, pitch: .2 });
const client = (i: number, t: number, o: Partial<Person> = {}) => who(i, TABLE_X[t], CHAIR_Z, { sitting: true, pose: 'table', ...o });
const DISH: [MealId, number, number, number][] = [['fish', -.12, .55, .85], ['rice', .72, -.68, .85], ['broccoli', -.7, -.72, .95]];
const dish = () => { const g = new THREE.Group(); g.add(makePlate(1.8)); for (const [id, x, z, k] of DISH) put(g, makeFood(id).obj, x, .13, z, k); g.scale.setScalar(.36); return g; };

/** Etapas da cozinha, montadas como no jogo. */
function kitchen(f: { w: number; h: number; x?: number; z?: number }, build: (s: THREE.Scene) => ((dt: number, t: number) => void) | void): View {
  const w = makeKitchenWorld(); w.scene.add(G('cenário da cozinha', makeKitchenRoom)); const u = build(w.scene); meter(w);
  return { world: w, shot: { t: [f.x ?? 0, .3, f.z ?? .1], w: f.w, h: f.h, pitch: .84 }, update: u || undefined };
}
const fishAt = (v = 1, gap = .05) => { const f = food('fish', v); f.cut?.setGaps([gap, gap, gap, gap]); return f; };
const plate = (r: number) => G('prato ' + r, () => makePlate(r)), bowl = (r: number, h: number, c: string) => G('tigela ' + r, () => makeBowl(r, h, c));
function stove(done: number) {
  return kitchen({ w: 10.6, h: 6.2, x: .4, z: -.35 }, s => {
    const f = make('fogão', () => makeStove(5.9, [-1.45, 1.45]), ofObj), puffs: Puff[] = [make('vapor', makeSteam, ofObj), make('fumaça', makeSmoke, ofObj)]; put(s, f.obj, .5, 0, .1); f.setFlame(-1.45, true); f.setFlame(1.45, true);
    put(s, G('frigideira', makePan), -.95, .2, .1); put(s, G('panela', makePot), 1.95, .2, .1);
    for (const x of [-3.6, 4.45]) for (const z of [-.95, .95]) put(s, plate(.95), x, 0, z);
    put(s, fishAt(done).obj, -.95, .32, .1, .86); const r = make('arroz na panela', makePotRice, ofObj); r.setDone(done); put(s, r.obj, 1.95, .23, .1);
    put(s, G('tigela de arroz cru', makeRiceBowlRaw), -3.6, .08, -.95); put(s, G('ovo cru', makeRawEgg), -3.6, .08, .95); put(s, food('egg').obj, 4.45, .08, .95, .9);
    put(s, puffs[0].obj, 1.95, 1.1, 0); put(s, puffs[1].obj, -.95, .5, 0); return (dt, t) => puffs.forEach(p => p.update(dt, t));
  });
}
const showcase = (shot: Shot, items: () => [THREE.Object3D, number, number, number?][]) => (): View => {
  const w = makeKitchenWorld(); w.scene.add(makeKitchenRoom()); for (const [o, x, z, k] of items()) put(w.scene, o, x, 0, z, k ?? 1); w.setShadow([0, 0, 0], 4); meter(w); return { world: w, shot };
};

export const views: Record<string, () => View> = {
  salao: () => salon({ t: [.35, 1.45, -.8], w: 12.7, h: 6.6, pitch: .5 }, () => [who(0, 2.3, 1.2), client(1, 0, { pose: 'wave' }), client(2, 1), client(3, 2)]),
  titulo: () => salon({ t: [.2, 1.15, 1.7], w: 5, h: 3.5, pitch: .16 }, () => [who(0, .2, 1.8, { pose: 'wave' })]),
  perto: () => salon(near(1), () => [who(0, TABLE_X[1] + 1.24, TABLE_Z + .1, { pose: 'note' }, -1.2), client(1, 1)]),
  perto2: () => salon(near(0), () => [who(0, TABLE_X[0] + 1.24, TABLE_Z + .1, { pose: 'proud', face: 'yay' }, -1.2), client(5, 0, { pose: 'yay', face: 'yay' })], w => { put(w.scene, dish(), TABLE_X[0], TABLE_H, TABLE_Z + .12, .36); put(w.scene, G('selo', () => makeBadge(true)), TABLE_X[0] - 1.4, 1.95, TABLE_Z - .1); }),
  perto3: () => salon(near(2), () => [who(0, TABLE_X[2] + 1.24, TABLE_Z + .1, { pose: 'carry' }, -1.2), client(4, 2, { pose: 'eat', face: 'chew' })], (_w, p) => { p[0].carry.add(dish()); }),
  perto4: () => salon(near(2), () => [client(3, 2, { pose: 'no', face: 'yuck' }), client(2, 1, { pose: 'wave' })]),
  rosto: () => salon({ t: [.2, 1.75, 1.8], w: 1.9, h: 1.5, pitch: .1 }, () => [who(0, .2, 1.8)]),
  fogaoSalao: () => salon({ t: [4.9, 1.5, -2.6], w: 5.2, h: 3.6, pitch: .4 }, () => []),
  corte: () => kitchen({ w: 8.2, h: 5, x: -.35, z: .15 }, s => {
    put(s, G('tábua', makeBoard), 0, 0, .05); put(s, fishAt(0, .06).obj, -.2, .26, .1, 1.75); put(s, G('mão com faca', makeKnifeHand), .4, 1.35, .3); put(s, bowl(.72, .42, '#7f9f94'), -3.55, 0, 1);
    put(s, food('tomato').obj, -3.75, .12, 1.06, .79); put(s, makeFood('tomato').obj, -3.31, .12, .9, .72); for (let i = 0; i < 5; i++) put(s, mesh(ball(.066, 12, 8), mat.glow('#ffd84a')), -.2, 1.2, -.8 + i * .4);
  }),
  fogao: () => stove(1), fogaoCru: () => stove(0), fogaoQueimado: () => stove(2),
  montar: () => kitchen({ w: 9.4, h: 6, z: -.3 }, s => {
    put(s, plate(1.8), 0, 0, .1); put(s, G('anel', () => makeRing(1.98)), 0, .02, .1).scale.setScalar(1); (['broccoli', 'tomato', 'carrot'] as MealId[]).forEach((id, i) => { put(s, bowl(.74, .4, ['#c98a6c', '#7f9f94', '#d6b069'][i]), -3.4, 0, -1.55 + i * 1.6); put(s, food(id).obj, -3.28, .2, -1.45 + i * 1.6, .85); if (i < 2) put(s, makeFood(id).obj, -3.6, .1, -1.75 + i * 1.6, .7).rotation.y = 2; });
    put(s, plate(.95), 3.35, 0, -1.6); put(s, food('rice').obj, 3.35, .08, -1.6, .9); put(s, makePlate(.95), 3.35, 0, .05); put(s, food('egg').obj, 3.35, .08, .05, .9); put(s, make('sino', makeBell, ofObj).obj, 3.35, 0, 1.75);
    put(s, fishAt().obj, -.12, .13, .65, .85); put(s, makeFood('carrot').obj, .7, .13, -.6, .72);
  }),
  comidas: showcase({ t: [0, .3, 0], w: 6, h: 3.6, pitch: .75 }, () => [[food('fish').obj, -1.7, -.8], [food('egg').obj, .4, -.8], [food('rice').obj, 2.1, -.8], [food('broccoli').obj, -2.1, .8], [food('tomato').obj, -.9, .8], [food('carrot').obj, .4, .8], [makeRawEgg(), 1.4, .8], [makeRiceBowlRaw(), 2.3, .8]]),
  legumes: showcase({ t: [0, .4, 0], w: 3.6, h: 2.2, pitch: .6 }, () => [[food('broccoli').obj, -1.1, 0], [food('tomato').obj, -.1, 0], [food('carrot').obj, 1.1, 0]]),
  graos: showcase({ t: [0, .4, 0], w: 3.6, h: 2.2, pitch: .7 }, () => [[food('rice').obj, -1.1, 0], [makeRiceBowlRaw(), .3, 0], [food('egg', 1).obj, 1.6, 0, .8]]),
  louca: showcase({ t: [0, .3, 0], w: 6, h: 3.6, pitch: .7 }, () => [[makePan(), -1.8, .1], [makePot(), .3, .1], [makeBell().obj, 1.9, -.6], [makeBowl(.72, .42, '#7f9f94'), 1.9, .9], [makeBadge(true), -.7, 1.5], [makeBadge(false), .6, 1.5]]),
  pessoasA: () => { const v = salon({ t: [0, 1.15, 1.7], w: 6.9, h: 3, pitch: .12 }, () => [0, 1, 2, 3, 4, 5].map(i => who(i, (i - 2.5) * 1.1, 1.7))); return v; },
  pessoasB: () => salon({ t: [0, 1.15, 1.7], w: 6.9, h: 3, pitch: .12 }, () => [0, 1, 2, 3, 4, 5].map(i => who(i, (i - 2.5) * 1.1, 1.7, {}, 2.6))),
};
