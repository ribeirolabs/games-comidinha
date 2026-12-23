import * as THREE from 'three';
import { makeBasket, makeFries, makeOil } from '../models/fries';
import { GRIDDLE, makeGriddle, makeSizzle } from '../models/griddle';
import { makePart } from '../models/snack';
import type { View } from '../vitrine';
import { grid } from './carbonara';

/** A chapa com carne ou salsicha e a cesta no óleo. */
const chapa = (g: THREE.Group, id: 'patty' | 'sausage' | null, v = 1, fries = true) => {
  const s = makeGriddle(), [[mx, mz], [fx, fz]] = GRIDDLE.spots, o = makeOil(), b = makeBasket(), z = id === 'sausage' ? makeSizzle(.95, .3) : makeSizzle(.84, .84), put = (q: THREE.Object3D, x: number, y: number, zz: number, k = 1) => { q.position.set(x, y, zz); q.scale.setScalar(k); g.add(q); };
  g.add(s.obj); put(o.obj, fx, GRIDDLE.fry, fz); put(b, fx, GRIDDLE.fry + .07, fz); if (id) { put(makePart(id, v).obj, mx, GRIDDLE.y, mz, .8); put(z.obj, mx, GRIDDLE.y + .008, mz); s.setFlame(0, true); } if (fries && id) { const f = makeFries(v); f.to('pile', 1); put(f.obj, fx, GRIDDLE.fry + .11, fz, .72); s.setFlame(1, true); }
  return (dt: number, t: number) => { if (!id) return; z.update(dt, v); if (fries) o.update(dt, t); };
};
const near = { t: [0, .3, 0] as [number, number, number], w: 8, h: 5.4, pitch: .86 };
export const views: Record<string, () => View> = {
  vazia: () => grid(1, g => chapa(g, null), 0, 0, 1, near), carne: () => grid(1, g => chapa(g, 'patty'), 0, 0, 1, near), crua: () => grid(1, g => chapa(g, 'patty', 0), 0, 0, 1, near), queimada: () => grid(1, g => chapa(g, 'patty', 2), 0, 0, 1, near), salsicha: () => grid(1, g => chapa(g, 'sausage', 1, false), 0, 0, 1, near),
};
