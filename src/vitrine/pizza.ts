import * as THREE from 'three';
import { makeWorld, photo, type Shot } from '../core/engine';
import { mat } from '../core/materials';
import { ball } from '../core/shapes';
import { mesh } from '../core/util';
import { makeCheeseBowl, makeCutTopping, makeDough, makeLadle, makeOven, makePizza, makeRollingPin, makeSauceBowl, OVEN_IN, type PizzaObj } from '../models/pizza';
import { makeBoard, makeKitchenRoom, makeKitchenWorld, makePlate } from '../models/props';
import type { ToppingId } from '../models/types';
import type { View } from '../vitrine';

const K: Shot = { t: [0, .3, .1], w: 11, h: 6, pitch: .84 };
const world = () => { const w = makeKitchenWorld(); w.scene.add(makeKitchenRoom()); return w; };
type W = ReturnType<typeof world>;
const put = <T extends THREE.Object3D>(w: W, o: T, x: number, y: number, z: number, s = 1) => { o.position.set(x, y, z); o.scale.setScalar(s); w.scene.add(o); return o; };
const tris = (n: string, o: THREE.Object3D) => { let k = 0, d = 0; o.traverse(m => { const q = m as THREE.InstancedMesh; if (q.isMesh && q.visible) { d++; k += (q.geometry.index?.count ?? q.geometry.attributes.position.count) / 3 * (q.isInstancedMesh ? q.count : 1); } }); console.warn(n, `${k} triângulos, ${d} malhas`); };
const ALL: ToppingId[] = ['pepperoni', 'mushroom', 'tomato'];
const whole = (tops: ToppingId[], v: number) => { const p = makePizza(tops); p.complete(v); return p; };
const zig = (p: PizzaObj, n: number) => { let c = 0; for (let i = 0; i < n; i++) { const t = i / 60; c = p.paint(-1.1 + 2.2 * (.5 - .5 * Math.cos(t * 9)), -1 + t * 2); } return c; };
const near = (o: Shot = K): Shot => o;
const cutView = (id: 'mushroom', shot: Shot, S = 1.9) => (): View => {
  const w = world(); put(w, makeBoard(), 0, 0, .05); [[-1.6, 0, 0, .6], [0, .13, 0, -.6], [1.65, 0, 1, .5]].forEach(([x, g, s, z], i) => {
    const f = makeCutTopping(id); f.cut!.setGaps([g, g, g]); f.cut!.serve!(s); const q = i === 1 ? S : S * .85; put(w, f.obj, x, .26, z, q); if (i !== 1) return; tris(id, f.obj);
    for (let c = 0; c < 3; c++) { const e = f.cut!.cutSize(c), m = mat.glow('#ffd84a').clone(); m.depthTest = false; for (const [y, h] of [[e.top, 0], [.03, e.half]]) { const d = mesh(ball(.04, 8, 6), m, [x + f.cut!.cutX(c) * q, .26 + y * q, z + h * q]); d.renderOrder = 9; w.scene.add(d); } }
  }); return { world: w, shot };
};
const oven = (shot: Shot, v: number, fire = true) => (): View => {
  const w = world(), o = makeOven(), t0 = performance.now(); makeOven(); console.warn('segundo forno', performance.now() - t0, 'ms'); put(w, o.obj, 0, 0, 0); o.setFire(fire); tris('forno', o.obj);
  if (v >= 0) { const p = whole(['pepperoni', 'mushroom'], v); put(w, p.obj, ...OVEN_IN, .8); } return { world: w, shot, update: o.update };
};
/** ícone de verdade, no tamanho da tela e ampliado */
const icons = (px: number) => (): View => {
  const w = makeWorld(), sets: [ToppingId[], number][] = [[['pepperoni'], 1], [['mushroom'], 1], [['tomato'], 1], [ALL, 1], [ALL, 0], [ALL, 2]], box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;background:#fdf3e4;display:flex;flex-wrap:wrap;align-items:flex-start;gap:6px;padding:8px;z-index:9;align-content:flex-start';
  const add = (o: THREE.Object3D, s: Shot) => { for (const q of [px, 200]) { const i = new Image(); i.src = photo(o, s, q); i.style.cssText = `width:${q}px;height:${q}px`; box.append(i); } };
  for (const [t, v] of sets) add(whole(t, v).obj, { t: [0, .1, 0], w: 3.3, h: 3.3, pitch: .95 }); for (const id of ['mushroom'] as const) { const f = makeCutTopping(id); f.cut!.serve!(1); add(f.obj, { t: [0, .1, 0], w: 1.6, h: 1.6, pitch: .95 }); }
  document.body.append(box); return { world: w, shot: K };
};
export const views: Record<string, () => View> = {
  massa: () => { const w = world(); [0, .3, .5].forEach((k, i) => { const d = makeDough(); d.setOpen(k); put(w, d.obj, -3.5 + i * 3.5, 0, .2); if (!i) tris('massa', d.obj); }); return { world: w, shot: K }; },
  massa2: () => { const w = world(), d = makeDough(), e = makeDough(), r = makeRollingPin(); d.setOpen(.75); put(w, d.obj, -2.2, 0, .3); e.setOpen(1); put(w, e.obj, 2.4, 0, .3); r.roll(1); put(w, r.obj, -2.2, .43, .5); tris('rolo', r.obj); return { world: w, shot: K }; },
  rolo: () => { const w = world(), d = makeDough(), r = makeRollingPin(); d.setOpen(.6); put(w, d.obj, 0, 0, .1); r.roll(1); put(w, r.obj, 0, .5, .3); return { world: w, shot: { t: [0, .3, .1], w: 7, h: 4, pitch: .84 } }; },
  molho: () => { const w = world(), p = makePizza(ALL); put(w, p.obj, 0, 0, .1, 1.3); console.warn('cobertura', zig(p, 32)); put(w, makeLadle(), .7, .2, .3); put(w, makeSauceBowl(), -3.6, 0, .2, 1.2); put(w, makeCheeseBowl(), 3.7, 0, .4, 1.2); tris('concha', makeLadle()); tris('queijo', makeCheeseBowl()); return { world: w, shot: K }; },
  queijo: () => { const w = world(); [.35, .7, 1].forEach((k, i) => { const p = makePizza(ALL); p.fill(); p.setCheese(k); put(w, p.obj, -3.5 + i * 3.5, 0, .2); }); return { world: w, shot: K }; },
  recheios: () => { const w = world(); ALL.forEach((id, i) => put(w, whole([id], 1).obj, -3.5 + i * 3.5, 0, .2)); return { world: w, shot: K }; },
  recheiosCrus: () => { const w = world(); ALL.forEach((id, i) => put(w, whole([id], 0).obj, -3.5 + i * 3.5, 0, .2)); return { world: w, shot: K }; },
  caindo: () => { const w = world(), p = makePizza(['pepperoni', 'tomato']); p.fill(); p.setCheese(1); p.setTopping('pepperoni', .6); p.setTopping('tomato', 1); put(w, p.obj, 0, 0, .1, 1.3); return { world: w, shot: K }; },
  /** molho só onde ela passou: espalhado, com queijo, assada e com fatias comidas */
  parcial: () => { const w = world(), src = makePizza(['pepperoni']); for (let i = 0; i < 46; i++) { const t = i / 45; src.paint(-1.1 + t * 1.55, Math.sin(t * 30) * 1.05); } [0, 1, 2, 3].forEach(i => { const p = makePizza(['pepperoni']); if (i < 2) { p.sauce.set(src.sauce); p.paint(-1, 0); if (i) p.setCheese(1); } else { p.complete(1, src.sauce); if (i > 2) p.setEaten(.34); } put(w, p.obj, (i % 2 ? 1.9 : -1.9), 0, i < 2 ? -1.35 : 1.95, .98); }); return { world: w, shot: { t: [0, 0, .3], w: 9, h: 6.6, pitch: .95 } }; },
  ponto: () => { const w = world(); [0, 1, 2].forEach((v, i) => { const p = whole(ALL, v); put(w, p.obj, -3.5 + i * 3.5, 0, .2); if (i < 2) tris('pizza ' + v, p.obj); }); const t = performance.now(); makePizza(ALL); console.warn('outra pizza', performance.now() - t, 'ms'); return { world: w, shot: K }; },
  meioPonto: () => { const w = world(); [.35, .65, 1.5].forEach((v, i) => put(w, whole(ALL, v).obj, -3.5 + i * 3.5, 0, .2)); return { world: w, shot: K }; },
  perto: () => { const w = world(); put(w, whole(ALL, 1).obj, 0, 0, .1); return { world: w, shot: near({ t: [0, .1, .1], w: 3.8, h: 2.7, pitch: .84 }) }; },
  comida: () => { const w = world(); [.2, .5, .84].forEach((k, i) => { const p = whole(['pepperoni', 'tomato'], 1); p.setEaten(k); put(w, makePlate(1.8), -3.6 + i * 3.6, 0, .2); put(w, p.obj, -3.6 + i * 3.6, .14, .2); }); return { world: w, shot: { ...K, w: 12 } }; },
  forno: oven(K, .7), fornoFrio: oven(K, 0, false), fornoFrente: oven({ t: [0, 1.2, 0], w: 7, h: 4.4, pitch: .25 }, 1), fornoMini: oven({ t: [0, 1.2, 0], w: 40, h: 26, pitch: .5 }, 1), fornoPerto: oven({ t: [0, .8, .2], w: 6, h: 4, pitch: .84 }, 1),
  salao: () => { const w = world(); ALL.forEach((id, i) => { put(w, makePlate(.55), -1.5 + i * 1.5, 0, 0); put(w, whole([id], 1).obj, -1.5 + i * 1.5, .06, 0, .3); }); return { world: w, shot: { t: [0, .5, 0], w: 13.3, h: 7.1, pitch: .5 } }; },
  cogumelo: cutView('mushroom', K), cogumeloPerto: cutView('mushroom', { t: [0, .3, 0], w: 5.6, h: 3.6, pitch: .84 }),
  icones: icons(80),
};
