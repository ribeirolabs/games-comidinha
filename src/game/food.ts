import * as THREE from 'three';
import { makeCarbonara } from '../models/carbonara';
import { makeNoodles, isWhite } from '../models/noodles';
import { FORKS } from '../models/comido';
import type { Forkful } from '../models/garfada';
import { makeIceCream } from '../models/icecream';
import { makeFood } from '../models/foods';
import { makeCutTopping, makePizza, type KnifeTop } from '../models/pizza';
import { makeHalf, makeTomatoSlices, type SliceId } from '../models/slicer';
import { BLUE, makePlate } from '../models/props';
import { makeCutCorn } from '../models/meals';
import { makeSnack } from '../models/snack';
import { makeCone } from '../models/cone';
import { makeCakeDone, makeShake } from '../models/sweets';
import { besides, type Drink } from './juice';
import { makeAcai } from '../models/acai';
import { makeCutVeg } from '../models/prep';
import { ACAI_TOPS, type AcaiTopId } from '../models/types';
import { biter } from './bite';
import { BOX, friesBite } from './fries';
import { makeFryBoxFull } from '../models/fries';
import { isJuice, FLAVORS, FROSTS, FRUITS, NOODLES, SWEETS, TOPPINGS, VEG, type ExtraId, type FlavorId, type FrostId, type FruitId, type SnackId, type SweetId, type Food, type JuiceId, type FoodId, type MealId, type NoodleId, type ToppingId } from '../models/types';

/** Tamanho do bolo e do copo de milk-shake na bancada e no prato. */
export const CAKE = 1.3, GLASS = 1.25;
/** Tamanho da tigela de açaí na bancada e no prato. */
export const ACAI = 1.2;
/** Coberturas de um pedido de açaí, na ordem em que ela põe. */
export const acaiTops = (items: FoodId[]): AcaiTopId[] => ACAI_TOPS.filter(i => items.includes(i));
export type Veg = 'tomato' | 'carrot' | 'broccoli' | 'corn';
/** Comidas que ela corta na tábua, com a faca. */
export type KnifeId = Exclude<Veg, 'tomato'> | KnifeTop;
/** Comidas que ela busca na tigela: as da faca e as do fatiador (calabresa, tomate e cebola). */
export type CutId = KnifeId | SliceId;
export const isSliced = (id: FoodId): id is SliceId => id === 'pepperoni' || id === 'tomato' || id === 'onion';
const isTop = (id: FoodId): id is KnifeTop => !isSliced(id) && ([...TOPPINGS, ...FRUITS] as FoodId[]).includes(id);
export const isNoodle = (id: FoodId): id is NoodleId => (NOODLES as FoodId[]).includes(id);
export const isVeg = (id: FoodId): id is Veg => (VEG as FoodId[]).includes(id);
export const makeCut = (id: KnifeId): Food => isTop(id) ? makeCutTopping(id) : id === 'corn' ? makeCutCorn() : makeCutVeg(id);
/** Inteira, na tigela. */
export const whole = (id: CutId, burger = false): THREE.Object3D => isSliced(id) ? halfInBowl(id, burger) : isTop(id) ? makeCutTopping(id).obj : makeFood(id).obj;
/** Meia calabresa, meio tomate ou meia cebola, deitados na tigela com a face cortada à vista. Em `userData.half`, o modelo que o fatiador gasta. */
export const LYING: Record<SliceId, { x: number; y: number; z: number; dx: number; dy: number; dz: number }> = { pepperoni: { x: 0, y: .95, z: -1.25, dx: -.38, dy: .24, dz: .44 }, tomato: { x: 0, y: 1.05, z: -1.9, dx: -.16, dy: .47, dz: .26 }, onion: { x: 0, y: 1.05, z: -1.9, dx: -.16, dy: .48, dz: .26 } };
function halfInBowl(id: SliceId, burger: boolean) { const h = makeHalf(id, burger), g = new THREE.Group(); g.add(h.obj); const l = LYING[id]; h.obj.rotation.set(l.x, l.y, l.z, 'YXZ'); h.obj.position.set(l.dx, l.dy, l.dz); g.userData.half = h; return g; }
/** A comida como ela vai no prato: peixe em postas, legumes e recheios cortados. */
export function served(id: FoodId, v = 1): Food {
  if (id === 'tomato') return { obj: makeTomatoSlices(), id, done: 1, setDone() { /* não vai ao fogo */ } };
  if (isVeg(id) || isTop(id)) { const f = makeCut(id as KnifeId); f.cut!.serve?.(1); return f; }
  const f = makeFood(id as MealId, v); f.cut?.setGaps([.05, .05, .05, .05]); return f;
}
/** Lugar de cada comida no prato de raio 1.8: [x, z, escala]. */
/** Arroz e feijão juntos ficam lado a lado, no fundo do prato. */
export function slotOf(id: FoodId, all: FoodId[]): readonly [number, number, number] {
  const big = !isVeg(id) && id !== 'rice' && id !== 'beans', sides = all.filter(i => isVeg(i) || i === 'rice' || i === 'beans');
  if (sides.length > 2) return big ? [-.05, .74, .76] : ([[-1.02, -.36, .7], [0, -.95, .7], [1.02, -.36, .7]] as const)[sides.indexOf(id)]; // prato cheio: três acompanhamentos em arco atrás
  if (sides.length > 1 && isVeg(id) && isVeg(sides[0]) && id === sides[1]) return [.72, -.7, .95]; // dois legumes: o segundo à direita
  return id === 'beans' && all.includes('rice') ? [-.72, -.68, .85] : SLOT[id]!;
}
export const SLOT: Partial<Record<FoodId, [number, number, number]>> = { fish: [-.12, .55, .85], egg: [-.1, .62, .92], rice: [.72, -.68, .85], broccoli: [-.72, -.72, .95], tomato: [-.72, -.72, .95], carrot: [-.72, -.72, .95], corn: [-.72, -.72, .95], steak: [-.12, .55, .85], beans: [.72, -.68, .85] };

/** Onde fica o lanche no prato, e o tamanho: [x, z, escala]. Com batata ele abre espaço para a caixinha. */
export const snackAt = (id: SnackId, fries: boolean): readonly [number, number, number] => !fries ? [0, 0, 1.2] : id === 'burger' ? [-.66, .12, .98] : [0, .56, 1.1];
/** Onde fica a caixinha: ao lado do hambúrguer ou atrás do cachorro-quente. */
export const boxAt = (id: SnackId): readonly [number, number] => id === 'burger' ? [1.02, -.12] : [.1, -.66];
/** Casquinha no prato, por número de bolas: a mais alta é menor, para caber entre a mesa e a boca. */
const IN_HAND = [.72, .64, .57];
/** Sabores (de baixo para cima, até três) e coberturas de um pedido de casquinha. */
export function coneOf(items: FoodId[]): [FlavorId[], SweetId[]] { const f = items.filter((i): i is FlavorId => (FLAVORS as FoodId[]).includes(i)).slice(0, 3); return [f.length ? f : ['vanilla'], items.filter((i): i is SweetId => (SWEETS as FoodId[]).includes(i))]; }
/** Comida que o cliente come: `bite(k)` = quanto já comeu (0..1); `at` = onde sai a fumaça, se queimou. */
/** `fork` = macarrão, que se come em garfadas (garfada.ts), no lugar de `bite`. */
export interface Bite { bite(k: number): void; v: number; at: [number, number]; fork?: Forkful; /** casquinha: o cliente segura e come em `n` + 1 partes (cada bola e a casquinha), ver lick.ts */ hold?: { cone: THREE.Group; n: number; tall(k: number): number } }
/** Só o prato, sem ninguém comendo: garfadas de 0 a 1 (vitrine). */
const byFork = (f: Forkful) => (k: number) => { const n = k * FORKS.length + 1e-4, i = Math.floor(n); f.eat(i, n - i, 1); };
/** Prato pronto, como sai da cozinha. */
export function plated(items: { id: FoodId; v: number; sauce?: Uint8Array }[]): { obj: THREE.Group; bites: Bite[]; drink?: Drink } {
  const juice = items.find(i => isJuice(i.id)); if (juice) { const r = plated(items.filter(i => i !== juice)); return { ...r, ...besides(r.obj, juice.id as JuiceId) }; } // o suco fica fora do prato, ao lado
  const obj = new THREE.Group(), bites: Bite[] = [], { id, v } = items[0], rest = items.slice(1).map(i => i.id), got = (e: FoodId) => items.find(i => i.id === e)?.sauce; obj.add(makePlate(id === 'cone' ? 1.25 : 1.8, isNoodle(id) && isWhite(id) ? BLUE : undefined));
  if (id === 'icecream') { const c = makeIceCream(rest.filter((i): i is FlavorId => (FLAVORS as FoodId[]).includes(i)), rest.filter((i): i is SweetId => (SWEETS as FoodId[]).includes(i)), got); c.obj.position.y = .14; c.obj.scale.setScalar(1.5); obj.add(c.obj); bites.push({ bite: c.setEaten, v, at: [0, 0] }); }
  else if (id === 'cone') { const c = makeCone(...coneOf(rest), got), n = c.count; c.obj.position.y = .13; c.obj.scale.setScalar(IN_HAND[n - 1]); obj.add(c.obj); bites.push({ bite: c.setEaten, v, at: [0, 0], hold: { cone: c.cone, n, tall: c.tall } }); }
  else if (id === 'cake') { const c = makeCakeDone(rest.find((i): i is FrostId => (FROSTS as FoodId[]).includes(i)) ?? 'whitefrost', rest.filter((i): i is SweetId => (SWEETS as FoodId[]).includes(i)), v, got); c.obj.position.y = .13; c.obj.scale.setScalar(CAKE); obj.add(c.obj); bites.push({ bite: c.setEaten, v, at: [0, 0] }); }
  else if (id === 'shake') { const c = makeShake(rest.find((i): i is FlavorId => (FLAVORS as FoodId[]).includes(i)) ?? 'vanilla', rest.filter((i): i is SweetId => (SWEETS as FoodId[]).includes(i)), got, rest.includes('whipped')); c.obj.position.y = .13; c.obj.scale.setScalar(GLASS); obj.add(c.obj); bites.push({ bite: c.setEaten, v, at: [0, 0] }); }
  else if (id === 'acai') { const c = makeAcai(acaiTops(rest), got, !items.some(i => i.sauce)); c.obj.position.y = .14; c.obj.scale.setScalar(ACAI); obj.add(c.obj); bites.push({ bite: c.setEaten, v, at: [0, 0] }); }
  else if (id === 'carbonara') { const b = items[1]?.v ?? 1, c = makeCarbonara(v, b); c.obj.position.y = .13; obj.add(c.obj); bites.push({ bite: byFork(c.fork), fork: c.fork, v: Math.max(v, b), at: [0, 0] }); }
  else if (isNoodle(id)) { const b = items[1]?.v ?? 1, c = makeNoodles(id, v, b); c.complete(items[0].sauce); c.obj.position.y = .13; obj.add(c.obj); bites.push({ bite: byFork(c.fork), fork: c.fork, v: Math.max(v, b), at: [0, 0] }); }
  else if (id === 'pizza' || id === 'sweetpizza') { const p = makePizza(rest as ToppingId[], id === 'sweetpizza'); p.complete(v, items[0].sauce); p.obj.position.y = .15; obj.add(p.obj); bites.push({ bite: p.setEaten, v, at: [0, 0] }); }
  else if (id === 'burger' || id === 'hotdog') { const fr = items.find(i => i.id === 'fries'), [x, z, k] = snackAt(id, !!fr), o = makeSnack(id, rest.filter(i => i !== 'fries') as ExtraId[], v, got); o.position.set(x, .13, z); o.scale.setScalar(k); obj.add(o); bites.push({ bite: biter(o, fr ? 3 : 6), v, at: [x, z] });
    if (fr) { const b = makeFryBoxFull(fr.v), [bx, bz] = boxAt(id); b.obj.position.set(bx, .13, bz); b.obj.scale.setScalar(BOX); obj.add(b.obj); bites.push({ bite: friesBite(b.fries), v: fr.v, at: [bx, bz] }); } }
  else for (const i of items) { const f = served(i.id, i.v).obj, s = slotOf(i.id, items.map(q => q.id)); f.position.set(s[0], .13, s[1]); f.scale.setScalar(s[2]); obj.add(f); bites.push({ bite: biter(f, items.length > 1 ? 3 : 6, i.id === 'fish' ? -1 : 1, i.id === 'rice' || i.id === 'beans' ? f.children.slice(0, 2) : []), v: i.v, at: [s[0], s[1]] }); }
  return { obj, bites };
}
