import * as THREE from 'three';
import { makeCarbonara } from '../models/carbonara';
import { makeIceCream } from '../models/icecream';
import { makeFood } from '../models/foods';
import { makeCutTopping, makePizza } from '../models/pizza';
import { makePlate } from '../models/props';
import { makeSnack } from '../models/snack';
import { makeCutVeg } from '../models/prep';
import { biter } from './bite';
import { FLAVORS, SWEETS, VEG, type ExtraId, type FlavorId, type SweetId, type Food, type FoodId, type MealId, type ToppingId } from '../models/types';

/** Comidas que ela busca na tigela e corta na tábua. */
export type CutId = 'tomato' | 'carrot' | 'broccoli' | 'pepperoni' | 'mushroom';
export type Veg = 'tomato' | 'carrot' | 'broccoli';
export const isVeg = (id: FoodId): id is Veg => (VEG as FoodId[]).includes(id);
export const makeCut = (id: CutId): Food => id === 'pepperoni' || id === 'mushroom' ? makeCutTopping(id) : makeCutVeg(id);
/** Inteira, na tigela. */
export const whole = (id: CutId): THREE.Object3D => id === 'pepperoni' || id === 'mushroom' ? makeCutTopping(id).obj : makeFood(id).obj;
/** A comida como ela vai no prato: peixe em postas, legumes e recheios cortados. */
export function served(id: FoodId, v = 1): Food {
  if (isVeg(id) || id === 'pepperoni' || id === 'mushroom') { const f = makeCut(id); f.cut!.serve?.(1); return f; }
  const f = makeFood(id as MealId, v); f.cut?.setGaps([.05, .05, .05, .05]); return f;
}
/** Lugar de cada comida no prato de raio 1.8: [x, z, escala]. */
export const SLOT: Partial<Record<FoodId, [number, number, number]>> = { fish: [-.12, .55, .85], egg: [-.1, .62, .92], rice: [.72, -.68, .85], broccoli: [-.72, -.72, .95], tomato: [-.72, -.72, .95], carrot: [-.72, -.72, .95] };

/** Comida que o cliente come: `bite(k)` = quanto já comeu (0..1); `at` = onde sai a fumaça, se queimou. */
export interface Bite { bite(k: number): void; v: number; at: [number, number] }
/** Prato pronto, como sai da cozinha. */
export function plated(items: { id: FoodId; v: number }[]): { obj: THREE.Group; bites: Bite[] } {
  const obj = new THREE.Group(), bites: Bite[] = [], { id, v } = items[0], rest = items.slice(1).map(i => i.id); obj.add(makePlate(1.8));
  if (id === 'icecream') { const c = makeIceCream(rest.filter((i): i is FlavorId => (FLAVORS as FoodId[]).includes(i)), rest.filter((i): i is SweetId => (SWEETS as FoodId[]).includes(i))); c.obj.position.y = .14; c.obj.scale.setScalar(1.5); obj.add(c.obj); bites.push({ bite: c.setEaten, v, at: [0, 0] }); }
  else if (id === 'carbonara') { const b = items[1]?.v ?? 1, c = makeCarbonara(v, b); c.obj.position.y = .13; obj.add(c.obj); bites.push({ bite: c.setEaten, v: Math.max(v, b), at: [0, 0] }); }
  else if (id === 'pizza') { const p = makePizza(rest as ToppingId[]); p.complete(v); p.obj.position.y = .15; obj.add(p.obj); bites.push({ bite: p.setEaten, v, at: [0, 0] }); }
  else if (id === 'burger' || id === 'hotdog') { const o = makeSnack(id, rest as ExtraId[], v); o.position.y = .13; o.scale.setScalar(1.2); obj.add(o); bites.push({ bite: biter(o, 6), v, at: [0, 0] }); }
  else for (const i of items) { const f = served(i.id, i.v).obj, s = SLOT[i.id]!; f.position.set(s[0], .13, s[1]); f.scale.setScalar(s[2]); obj.add(f); bites.push({ bite: biter(f, items.length > 1 ? 3 : 6, i.id === 'fish' ? -1 : 1, i.id === 'rice' ? f.children.slice(0, 2) : []), v: i.v, at: [s[0], s[1]] }); }
  return { obj, bites };
}
