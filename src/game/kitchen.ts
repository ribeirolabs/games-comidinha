import * as THREE from 'three';
import { breath, moveShot, pick, prewarm, setShot, setWorld, tintWorld, tween, upright, type Shot, type Vec3, type World } from '../core/engine';
import { dispose, mix } from '../core/util';
import { makeFood, makeRawEgg, makeRiceBowlRaw } from '../models/foods';
import { makeEggBreak } from '../models/prep';
import { makeBacon, makeCarbonara, makeMixBowl, makePanMix, makePasta, makePotPasta, makeRawPasta, makeSpoon, makeWhisk } from '../models/carbonara';
import { makeBall, makeCup, makeIceCream, makeScooper, makeSweet, makeTopping, makeTub } from '../models/icecream';
import { makeChocoBowl, makeCutTopping, makeDough, makeLadle, makeOven, makePizza, makeRollingPin, makeSauceBowl, makeWhiteBowl, topCount } from '../models/pizza';
import { HOT_N } from '../models/onion';
import { makeMince, makeNoodles } from '../models/noodles';
import { makeBeansRaw, makePotBeans } from '../models/meals';
import { makeGriddle, makeSizzle } from '../models/griddle';
import { isSauce, makeBottle, makePart, makeSquirt, type PartId } from '../models/snack';
import { isJuice, COOK, EXTRAS, FLAVORS, NOODLES, SWEETS, TOPPINGS, VEG, type ExtraId, type FoodId, type MealId, type NoodleId, type ToppingId, FILLS, FRUITS, type CandyId, type FruitId } from '../models/types';
import { makeCandyPile } from '../models/candy';
import { ROOMS } from '../models/rooms';
import type { RoomId } from '../models/rooms/types';
import { BLUE, makeBell, makeBoard, makeBowl, makeKitchenRoom, makeKitchenWorld, makeKnifeHand, makePan, makePlate, makePot, makeRing, makeSmoke, makeSteam, makeStove } from '../models/props';
import { makeJug, makePotRice, makePotWater, makeRiceDrop } from '../models/water';
import { setTall, tall } from './tall';
import { sfx } from './audio';
import { BOWL_C, cutStage } from './cut';
import { dessertStage } from './dessert';
import { coneExtras, coneStage } from './cone';
import { cakeStage, shakeStage, treatExtras } from './treats';
import { acaiExtras, acaiStage } from './acai';
import { isNoodle, isSliced, isVeg, served, type CutId } from './food';
import { friesExtras, friesStage } from './fries';
import { grateExtras } from './grate';
import { joinStage, mixStage, noodleStage } from './pasta';
import { ovenStage, pizzaStage } from './pizza';
import { glassAside, juiceExtras, juiceStage, pour } from './juice';
import { plateStage } from './plate';
import { sliceExtras } from './slice';
import { snackStage } from './snack';
import { type Cooked } from './state';
import { stoveStage } from './stove';
import { iris } from './ui';

/** Cozinha em primeira pessoa: cada etapa fica 15 unidades à direita da anterior e a câmera desliza. */
let world: World, room: THREE.Group | undefined, stage: THREE.Group | null = null, SX = 0;
export function initKitchen(id: RoomId) { world = makeKitchenWorld(); dressKitchen(id); return world; }
/** A bancada com as cores do restaurante. Devolve a antiga, para quem chamou soltar da memória. */
export function dressKitchen(id: RoomId) { ready.delete(shell); const old = room; if (old) world.scene.remove(old); world.scene.add(room = makeKitchenRoom(ROOMS[id].look)); tintWorld(world, ROOMS[id].sky, true); return old; }
/** O que cada coisa do pedido usa na cozinha, para preparar só isso, com a tela coberta. Modelo novo de uma etapa entra aqui, na receita dele. */
type Part = () => THREE.Object3D[];
const cheese: Part = () => grateExtras(), oven: Part = () => [makeOven().obj, makePlate(1.8)], stove: Part = () => [makeStove().obj, makePan(), makePot(), makeSteam().obj, makeSmoke().obj, makePlate(.95)];
const water: Part = () => [makeJug().obj, makePotWater().obj], noodles: Part = () => [makeRawPasta(), makePotPasta().obj, makePasta(1), makePlate(1.8, BLUE), makePlate(.8), makeSauceBowl(), makeWhiteBowl(), makeLadle(), makeLadle('white')];
const board: Part = () => [makeBoard(), makeKnifeHand(), makeBowl(.74, .4, '#e58560'), makeBowl(.74, .4, '#70a99d'), makeBowl(.74, .4, '#edb947')], sweets: Part = () => SWEETS.flatMap(i => { const q = makeTopping(i, 1); q.setTime(1); return [makeSweet(i), q.obj]; });
const scoops: Part = () => [makeScooper(), ...FLAVORS.flatMap(i => [makeTub(i).obj, makeBall(i)])], cup: Part = () => [makeCup(), makeIceCream(FLAVORS.slice(0, 2), SWEETS).obj], pizza: Part = () => [makeDough().obj, makeRollingPin().obj, makeSauceBowl(), makeLadle()], choco: Part = () => [makeChocoBowl(), makeLadle(true), readyPizza(true)], tops: Part = () => TOPPINGS.filter(i => !isSliced(i)).map(i => makeCutTopping(i as 'ham').obj), fruits: Part = () => FRUITS.map(i => makeCutTopping(i).obj), candy: Part = () => [makeCandyPile().obj];
const base: Part = () => [makePlate(1.8), makePlate(.95), makeBell().obj, makeRing(1.98)], vegs: Part = () => VEG.flatMap(i => [makeFood(i, 0).obj, served(i).obj]), cooked = (i: MealId): Part => PARTS[i] ??= () => [makeFood(i, 0).obj, served(i).obj], PARTS: Partial<Record<MealId, Part>> = {};
const parts = (...l: PartId[]): THREE.Object3D[] => l.map(i => makePart(i, 0).obj), bun: Part = () => [...parts('bunBottom', 'bunTop', 'patty', 'cheese', 'lettuce', 'tomato', 'onion'), ...squirt('mayo', true)], squirt = (i: 'ketchup' | 'mustard' | 'mayo', flat = false) => { const q = makeSquirt(i, flat); q.setTime(1); return [makeBottle(i), q.obj]; }, dog: Part = () => [...parts('hotbun', 'sausage', 'hotonion'), ...EXTRAS.hotdog.filter(isSauce).flatMap(i => squirt(i as 'ketchup'))], grill: Part = () => [makeGriddle().obj, makeSizzle(1, 1).obj, makeSteam().obj, makeSmoke().obj, makePlate(.95)];
const egg: Part = () => [makeRawEgg(), makeEggBreak().obj], rice: Part = () => [makeRiceBowlRaw(), makePotRice().obj, makeRiceDrop().obj], beans: Part = () => [makeBeansRaw(), makePotBeans().obj], mince: Part = () => [makeMince(0).obj], redTop: Part = () => [readyPizza()];
const carb: Part = () => [makeRawEgg(), makeRawPasta(), makePotPasta().obj, makePasta(1), makeBacon(0).obj, fullBowl(), fullPan(), makeWhisk(), makeSpoon(), makeCarbonara(1).obj], noodle = {} as Record<NoodleId, Part>;
for (const i of NOODLES) noodle[i] = () => { const n = makeNoodles(i); n.paint(0, 0, .1); n.complete(); return [n.obj]; };
/** As partes de um pedido. */
function needs(items: FoodId[]): Part[] {
  if (items.some(isJuice)) return [juiceExtras, ...needs(items.filter(i => !isJuice(i)))];
  const m = items[0], tomato = items.includes('tomato');
  if (m === 'pizza') return [base, board, vegs, tops, pizza, redTop, cheese, oven, ...(items.some(isSliced) ? [sliceExtras] : [])]; if (m === 'sweetpizza') return [base, ...(items.some(i => (FRUITS as FoodId[]).includes(i)) ? [board, fruits] : []), ...(items.includes('candy') ? [candy] : []), pizza, choco, oven];
  if (m === 'carbonara') return [base, stove, water, carb, cheese]; if (isNoodle(m)) return [base, stove, water, noodles, noodle[m], cheese, ...(m === 'meatpasta' ? [mince] : m === 'brocpasta' ? [board, vegs] : [])];
  if (m === 'icecream') return [base, scoops, cup, sweets]; if (m === 'cone') return [base, scoops, coneExtras, sweets]; if (m === 'cake') return [base, oven, scoops, sweets, treatExtras]; if (m === 'shake') return [base, scoops, sweets, treatExtras];
  if (m === 'acai') return [base, acaiExtras];
  if (m === 'burger' || m === 'hotdog') return [base, grill, friesExtras, m === 'burger' ? bun : dog, ...(items.some(isSliced) ? [board, vegs, sliceExtras] : [])];
  return [base, stove, ...(items.includes('fish') || items.some(isVeg) ? [board] : []), ...(items.some(isVeg) ? [vegs] : []), ...(tomato ? [sliceExtras] : []), ...(items.includes('rice') || items.includes('beans') ? [water] : []), ...items.flatMap(i => [...((COOK as FoodId[]).includes(i) ? [cooked(i as MealId)] : []), ...(i === 'egg' ? [egg] : i === 'rice' ? [rice] : i === 'beans' ? [beans] : [])])];
}
const ready = new Set<Part>();
/** Prepara o que este pedido usa e ainda não foi usado. Com a tela coberta. */
export async function prepareKitchen(items: FoodId[]) {
  const l = needs(items).filter(p => !ready.has(p)), extra: THREE.Object3D[] = []; if (!l.length && ready.has(shell)) return;
  for (const p of l) { extra.push(...p()); await breath(); } await prewarm(world, KITCHEN_SHOT, extra); extra.forEach(dispose); for (const p of [shell, ...l]) ready.add(p);
}
/** A bancada mudou de restaurante: precisa ser preparada de novo. */
const shell: Part = () => [];
/** Todas as partes, para o `npm run assar` passar por todas as texturas. */
export const allParts = () => [base, board, vegs, tops, fruits, candy, pizza, choco, redTop, cheese, oven, stove, grill, water, noodles, ...Object.values(noodle), carb, mince, scoops, cup, coneExtras, sweets, treatExtras, acaiExtras, bun, dog, sliceExtras, friesExtras, juiceExtras, egg, rice, beans, ...COOK.map(cooked)].forEach(p => p());
const fullBowl = () => { const b = makeMixBowl(); b.setEgg(1); b.setCheese(.6); b.setMix(.5); return b.obj; }, fullPan = () => { const p = makePanMix(1, 1); p.setPasta(1); p.setCream(.6); p.setMix(.5); return p.obj; };
const readyPizza = (sweet = false) => { const p = makePizza(sweet ? FILLS : TOPPINGS, sweet); p.complete(1); return p.obj; };
export const at = (x: number, y: number, z: number): Vec3 => [SX + x, y, z];
/** Dedo -> ponto da etapa atual, na altura h. */
export function local(x: number, y: number, h: number): Vec3 { const q = pick(x, y, h); return [q[0] - SX, q[1], q[2]]; }
/** Enquadramento de cada etapa: o mais perto que mostra tudo. */
export interface Frame { w: number; h: number; x?: number; z?: number; /** câmera mais baixa, para o que é alto */ pitch?: number; /** etapa com o prato pronto: onde fica o copo de suco, se veio no pedido */ juice?: [number, number]; /** enquadramento com o aparelho em pé; sem nada, o das duas fileiras (tall.ts) */ tall?: { w: number; h: number; x?: number; z: number; pitch?: number } }
const ROWS = { w: 6.7, h: 8.8, z: 1 };
const view = (x: number, f: Frame): Shot => { if (tall()) f = f.tall ?? ROWS as Frame; return { t: [x + (f.x ?? 0), .3, f.z ?? .1], w: f.w, h: f.h, pitch: f.pitch ?? (tall() ? .92 : .84) }; };

export const kitchenWorld = () => world;
export const KITCHEN_SHOT: Shot = { t: [0, .3, .1], w: 11, h: 6, pitch: .84 };

export async function nextStage(frame: Frame, build: (g: THREE.Group) => void) {
  const old = stage; if (old) SX += 15;
  stage = new THREE.Group(); stage.position.x = SX; build(stage); if (frame.juice) glassAside(stage, frame.juice); world.scene.add(stage);
  if (!old) { world.setShadow([SX, 0, 0], 7.5); setShot(view(SX, frame)); setWorld(world); await iris(false); }
  else { world.setShadow([SX - 7, 0, 0], 14); sfx.whoosh(); await moveShot(view(SX, frame), .8); world.setShadow([SX, 0, 0], 7.5); dispose(old); }
  return stage;
}
/** Leva um objeto em arco até `to`. */
export function fly(o: THREE.Object3D, to: Vec3, s?: number, d = .45, h = 1.2) {
  const a = o.position.clone(), z = o.scale.x;
  return tween(d, k => { o.position.set(mix(a.x, to[0], k), mix(a.y, to[1], k) + Math.sin(k * Math.PI) * h, mix(a.z, to[2], k)); if (s != null) o.scale.setScalar(mix(z, s, k)); });
}
const VEGS: CutId[] = ['tomato', 'carrot', 'broccoli', 'corn'], SNACKS: CutId[] = ['tomato', 'onion', 'carrot', 'broccoli', 'corn'];
/** Até três tigelas: o que está no pedido e mais alguma coisa, sorteada, sem mudar a ordem. */
function bowlsFor(want: CutId[], all: readonly CutId[]): CutId[] {
  const rest = all.filter(i => !want.includes(i)); while (rest.length + want.length > 3) rest.splice(Math.floor(Math.random() * rest.length), 1); return all.filter(i => want.includes(i) || rest.includes(i));
}
/** Prepara o pedido inteiro e devolve o que ficou pronto, com o ponto de cada coisa. */
export async function kitchen(items: FoodId[]): Promise<Cooked[]> {
  SX = 0; stage = null; setTall(upright()); let out: Cooked[]; const juice = items.find(isJuice); pour(null); if (juice) { items = items.filter(i => i !== juice); await juiceStage(juice); pour(juice); } /* antes de cozinhar; daqui para baixo, o pedido é só a comida */
  const [main] = items, extras = items.slice(1);
  if (main === 'pizza' || main === 'sweetpizza') { const sweet = main === 'sweetpizza', tops = extras as (ToppingId | FruitId | CandyId)[], cut = tops.filter((i): i is ToppingId | FruitId => i !== 'candy'), bowls = bowlsFor(cut, sweet ? FRUITS : TOPPINGS); if (cut.length) /* só confeito: nada para cortar */ await cutStage(false, cut, bowls, { pepperoni: topCount(tops, 'pepperoni'), tomato: topCount(tops, 'tomato'), onion: topCount(tops, 'onion') }); const p = await pizzaStage(tops, sweet, tops.map(id => BOWL_C[id === 'candy' ? 2 : bowls.indexOf(id)])), v = await ovenStage(p, main); out = [{ id: main, v, sauce: p.sauce }, ...tops.map(id => ({ id, v: 1 }))]; }
  else if (main === 'carbonara') { await mixStage(); const c = await stoveStage(['bacon', 'pasta']), v = (id: FoodId) => c.find(x => x.id === id)!.v; out = await joinStage(v('pasta'), v('bacon')); }
  else if (isNoodle(main)) {
    if (main === 'brocpasta') await cutStage(false, ['broccoli'], ['broccoli']);
    const c = await stoveStage(main === 'meatpasta' ? ['mince', 'pasta'] : ['pasta']); out = await noodleStage(main, c.find(x => x.id === 'pasta')!.v, c.find(x => x.id === 'mince')?.v);
  }
  else if (main === 'icecream') out = await dessertStage(items);
  else if (main === 'cone') out = await coneStage(items);
  else if (main === 'cake') out = await cakeStage(items);
  else if (main === 'shake') out = await shakeStage(items);
  else if (main === 'acai') out = await acaiStage(items);
  else if (main === 'burger' || main === 'hotdog') {
    const cut = extras.filter(isSliced); if (cut.length) await cutStage(false, cut, bowlsFor(cut, SNACKS), { tomato: 3, onion: main === 'burger' ? 3 : HOT_N, burger: main === 'burger' }); /* tantas quantas vão no pão */
    const fries = extras.includes('fries'); if (fries) await friesStage(); // a carne primeiro: fica pronta antes, e a batata espera a vez
    const c = await stoveStage(fries ? [main, 'fries'] : [main]), v = (id: FoodId) => c.find(x => x.id === id)?.v; out = await snackStage(main, v(main)!, extras.filter((i): i is ExtraId => i !== 'fries'), v('fries'));
  } else {
    const cook = items.filter(i => (COOK as FoodId[]).includes(i)), veg = items.filter(isVeg);
    if (items.includes('fish') || veg.length) await cutStage(items.includes('fish'), veg, veg.length ? bowlsFor(veg, VEGS) : []);
    out = await plateStage([...veg.map(id => ({ id, v: 1 })), ...await stoveStage(cook)], items);
  }
  if (juice) out.push({ id: juice, v: 1 }); await iris(true); if (stage) dispose(stage); stage = null; return out;
}
