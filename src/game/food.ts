import * as THREE from 'three';
import { makeCarbonara } from '../models/carbonara';
import { makeNoodles, isWhite } from '../models/noodles';
import { makeIceCream } from '../models/icecream';
import { makeFood } from '../models/foods';
import { makeCutTopping, makePizza, type KnifeTop } from '../models/pizza';
import { makeHalfPep } from '../models/slicer';
import { BLUE, makePlate } from '../models/props';
import { makeCutCorn } from '../models/meals';
import { makeSnack } from '../models/snack';
import { makeCakeDone, makeShake } from '../models/sweets';
import { makeCutVeg } from '../models/prep';
import { biter } from './bite';
import { BOX, friesBite } from './fries';
import { makeFryBoxFull } from '../models/fries';
import { FLAVORS, FROSTS, FRUITS, NOODLES, SWEETS, TOPPINGS, VEG, type ExtraId, type FlavorId, type FrostId, type FruitId, type SnackId, type SweetId, type Food, type FoodId, type MealId, type NoodleId, type ToppingId } from '../models/types';

/** Tamanho do bolo e do copo de milk-shake na bancada e no prato. */
export const CAKE = 1.3, GLASS = 1.25;
export type Veg = 'tomato' | 'carrot' | 'broccoli' | 'corn';
/** Comidas que ela corta na tábua, com a faca. */
export type KnifeId = Veg | KnifeTop;
/** Comidas que ela busca na tigela: as da faca e a calabresa, que vai no fatiador. */
export type CutId = KnifeId | 'pepperoni';
const isTop = (id: FoodId): id is KnifeTop => id !== 'tomato' && id !== 'pepperoni' && ([...TOPPINGS, ...FRUITS] as FoodId[]).includes(id);
export const isNoodle = (id: FoodId): id is NoodleId => (NOODLES as FoodId[]).includes(id);
export const isVeg = (id: FoodId): id is Veg => (VEG as FoodId[]).includes(id);
export const makeCut = (id: KnifeId): Food => isTop(id) ? makeCutTopping(id) : id === 'corn' ? makeCutCorn() : makeCutVeg(id);
/** Inteira, na tigela. */
export const whole = (id: CutId): THREE.Object3D => id === 'pepperoni' ? halfInBowl() : isTop(id) ? makeCutTopping(id).obj : makeFood(id).obj;
/** A meia calabresa deitada na tigela, com a face cortada à vista. Em `userData.half`, o modelo que o fatiador gasta. */
export const LYING = { x: 0, y: .95, z: -1.25, dx: -.38, dy: .24, dz: .44 };
function halfInBowl() { const h = makeHalfPep(), g = new THREE.Group(); g.add(h.obj); h.obj.rotation.set(LYING.x, LYING.y, LYING.z, 'YXZ'); h.obj.position.set(LYING.dx, LYING.dy, LYING.dz); g.userData.half = h; return g; }
/** A comida como ela vai no prato: peixe em postas, legumes e recheios cortados. */
export function served(id: FoodId, v = 1): Food {
  if (isVeg(id) || isTop(id)) { const f = makeCut(id); f.cut!.serve?.(1); return f; }
  const f = makeFood(id as MealId, v); f.cut?.setGaps([.05, .05, .05, .05]); return f;
}
/** Lugar de cada comida no prato de raio 1.8: [x, z, escala]. */
/** Arroz e feijão juntos ficam lado a lado, no fundo do prato. */
export const slotOf = (id: FoodId, all: FoodId[]) => id === 'beans' && all.includes('rice') ? [-.72, -.68, .85] as const : SLOT[id]!;
export const SLOT: Partial<Record<FoodId, [number, number, number]>> = { fish: [-.12, .55, .85], egg: [-.1, .62, .92], rice: [.72, -.68, .85], broccoli: [-.72, -.72, .95], tomato: [-.72, -.72, .95], carrot: [-.72, -.72, .95], corn: [-.72, -.72, .95], steak: [-.12, .55, .85], beans: [.72, -.68, .85] };

/** Onde fica o lanche no prato, e o tamanho: [x, z, escala]. Com batata ele abre espaço para a caixinha. */
export const snackAt = (id: SnackId, fries: boolean): readonly [number, number, number] => !fries ? [0, 0, 1.2] : id === 'burger' ? [-.66, .12, .98] : [0, .56, 1.1];
/** Onde fica a caixinha: ao lado do hambúrguer ou atrás do cachorro-quente. */
export const boxAt = (id: SnackId): readonly [number, number] => id === 'burger' ? [1.02, -.12] : [.1, -.66];
/** Comida que o cliente come: `bite(k)` = quanto já comeu (0..1); `at` = onde sai a fumaça, se queimou. */
export interface Bite { bite(k: number): void; v: number; at: [number, number] }
/** Prato pronto, como sai da cozinha. */
export function plated(items: { id: FoodId; v: number }[]): { obj: THREE.Group; bites: Bite[] } {
  const obj = new THREE.Group(), bites: Bite[] = [], { id, v } = items[0], rest = items.slice(1).map(i => i.id); obj.add(makePlate(1.8, isNoodle(id) && isWhite(id) ? BLUE : undefined));
  if (id === 'icecream') { const c = makeIceCream(rest.filter((i): i is FlavorId => (FLAVORS as FoodId[]).includes(i)), rest.filter((i): i is SweetId => (SWEETS as FoodId[]).includes(i))); c.obj.position.y = .14; c.obj.scale.setScalar(1.5); obj.add(c.obj); bites.push({ bite: c.setEaten, v, at: [0, 0] }); }
  else if (id === 'cake') { const c = makeCakeDone(rest.find((i): i is FrostId => (FROSTS as FoodId[]).includes(i)) ?? 'whitefrost', rest.filter((i): i is SweetId => (SWEETS as FoodId[]).includes(i)), v); c.obj.position.y = .13; c.obj.scale.setScalar(CAKE); obj.add(c.obj); bites.push({ bite: c.setEaten, v, at: [0, 0] }); }
  else if (id === 'shake') { const c = makeShake(rest.find((i): i is FlavorId => (FLAVORS as FoodId[]).includes(i)) ?? 'vanilla', rest.filter((i): i is SweetId => (SWEETS as FoodId[]).includes(i))); c.obj.position.y = .13; c.obj.scale.setScalar(GLASS); obj.add(c.obj); bites.push({ bite: c.setEaten, v, at: [0, 0] }); }
  else if (id === 'carbonara') { const b = items[1]?.v ?? 1, c = makeCarbonara(v, b); c.obj.position.y = .13; obj.add(c.obj); bites.push({ bite: c.setEaten, v: Math.max(v, b), at: [0, 0] }); }
  else if (isNoodle(id)) { const b = items[1]?.v ?? 1, c = makeNoodles(id, v, b); c.complete(); c.obj.position.y = .13; obj.add(c.obj); bites.push({ bite: c.setEaten, v: Math.max(v, b), at: [0, 0] }); }
  else if (id === 'pizza' || id === 'sweetpizza') { const p = makePizza(rest as ToppingId[], id === 'sweetpizza'); p.complete(v); p.obj.position.y = .15; obj.add(p.obj); bites.push({ bite: p.setEaten, v, at: [0, 0] }); }
  else if (id === 'burger' || id === 'hotdog') { const fr = items.find(i => i.id === 'fries'), [x, z, k] = snackAt(id, !!fr), o = makeSnack(id, rest.filter(i => i !== 'fries') as ExtraId[], v); o.position.set(x, .13, z); o.scale.setScalar(k); obj.add(o); bites.push({ bite: biter(o, fr ? 3 : 6), v, at: [x, z] });
    if (fr) { const b = makeFryBoxFull(fr.v), [bx, bz] = boxAt(id); b.obj.position.set(bx, .13, bz); b.obj.scale.setScalar(BOX); obj.add(b.obj); bites.push({ bite: friesBite(b.fries), v: fr.v, at: [bx, bz] }); } }
  else for (const i of items) { const f = served(i.id, i.v).obj, s = slotOf(i.id, items.map(q => q.id)); f.position.set(s[0], .13, s[1]); f.scale.setScalar(s[2]); obj.add(f); bites.push({ bite: biter(f, items.length > 1 ? 3 : 6, i.id === 'fish' ? -1 : 1, i.id === 'rice' || i.id === 'beans' ? f.children.slice(0, 2) : []), v: i.v, at: [s[0], s[1]] }); }
  return { obj, bites };
}
