import * as THREE from 'three';
import { CUTTER, makeBasket, makeFries, makeFryBoxFull, makeFryCutter, makeOil } from '../models/fries';
import { makeBowl, makePlate, makePot } from '../models/props';
import type { View } from '../vitrine';
import { grid } from './carbonara';

const put = (g: THREE.Object3D, o: THREE.Object3D, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); g.add(o); return o; }, near = (h: number, y = .5) => ({ t: [0, y, 0] as [number, number, number], w: h * 1.45, h, pitch: .82 });
/** batata passando pela grade */
const press = (g: THREE.Group, k: number) => { const c = makeFryCutter(), f = makeFries(); c.setPress(k); put(g, c.obj); put(g, makePlate(.95)); put(g, f.obj, 0, .1); f.press(k, CUTTER.y - .1); };
const pot = (g: THREE.Group, v: number) => { g.add(makePot()); const o = makeOil(), b = makeBasket(), f = makeFries(v); f.to('pile', 1); f.obj.scale.setScalar(.72); put(g, o.obj, 0, .06); put(g, b, 0, .12); put(g, f.obj, 0, .16); return (dt: number, t: number) => { if (v) o.update(dt, t); }; };
export const views: Record<string, () => View> = {
  corte: () => grid(3, (g, i) => press(g, [0, .5, 1][i]), 3.6, 1, 3, { t: [0, .9, -.3], w: 11, h: 6, pitch: .84 }), corteMeio: () => grid(1, g => press(g, .45), 0, 0, 1, near(4.6, 1.2)), corteFim: () => grid(1, g => press(g, 1), 0, 0, 1, near(4.6, 1.2)),
  batata: () => grid(3, (g, i) => { const f = makeFries(); if (i === 0) { g.add(makeBowl(.9, .45, '#70a99d')); f.obj.rotation.z = -1.35; put(g, f.obj, -.72, .55); return; } g.add(makePlate(.95)); put(g, f.obj, 0, .1); if (i === 2) f.to('pile', 1); }, 2.6, 1, 3, near(5, .5)),
  monte: () => grid(3, (g, i) => { g.add(makePlate(.95)); const f = makeFries(i); f.to('pile', 1); f.obj.scale.setScalar(.85); put(g, f.obj, 0, .08); }, 2.2, 1, 3, near(4, .3)),
  oleo: () => grid(3, (g, i) => pot(g, i), 2.6, 1, 3, near(5, .5)), oleoPerto: () => grid(1, g => pot(g, 1), 0, 0, 1, near(3, .6)), oleoVazio: () => grid(1, g => { g.add(makePot()); put(g, makeOil().obj, 0, .06); put(g, makeBasket(), 0, .12); }, 0, 0, 1, near(3, .6)),
  caixa: () => grid(3, (g, i) => { g.add(makeFryBoxFull(i).obj); }, 1.7, 1, 3, near(3.6, .8)), caixaPerto: () => grid(1, g => { g.add(makeFryBoxFull(1).obj); }, 0, 0, 1, near(2.4, .8)),
  comendo: () => grid(4, (g, i) => { const b = makeFryBoxFull(1); b.fries.setEaten([.2, .5, .8, 1][i]); g.add(b.obj); }, 1.7, 1, 4, near(4.6, .8)),
};
