import * as THREE from 'three';
import { moveShot, pick, setShot, setWorld, tintWorld, tween, type Shot, type Vec3, type World } from '../core/engine';
import { dispose, mix } from '../core/util';
import { makeFood, makeRawEgg, makeRiceBowlRaw } from '../models/foods';
import { makeEggBreak } from '../models/prep';
import { makeBacon, makeCarbonara, makeMixBowl, makePanMix, makePasta, makePotPasta, makeRawPasta, makeSpoon, makeWhisk } from '../models/carbonara';
import { makeBall, makeCup, makeIceCream, makeScooper, makeSweet, makeTopping, makeTub } from '../models/icecream';
import { makeChocoBowl, makeCutTopping, makeDough, makeLadle, makeOven, makePizza, makeRollingPin, makeSauceBowl, makeWhiteBowl, topCount } from '../models/pizza';
import { makeMince, makeNoodles } from '../models/noodles';
import { makeBeansRaw, makePotBeans } from '../models/meals';
import { makeBottle, makePart, makeSquirt, type PartId } from '../models/snack';
import { COOK, EXTRAS, FLAVORS, NOODLES, SWEETS, TOPPINGS, VEG, type ExtraId, type FoodId, type ToppingId, FILLS, FRUITS, type CandyId, type FruitId } from '../models/types';
import { makeCandyPile } from '../models/candy';
import { ROOMS } from '../models/rooms';
import type { RoomId } from '../models/rooms/types';
import { BLUE, makeBell, makeBoard, makeBowl, makeKitchenRoom, makeKitchenWorld, makeKnifeHand, makePan, makePlate, makePot, makeRing, makeSmoke, makeSteam, makeStove } from '../models/props';
import { makeJug, makePotRice, makePotWater, makeRiceDrop } from '../models/water';
import { sfx } from './audio';
import { BOWL_C, cutStage } from './cut';
import { dessertStage } from './dessert';
import { coneExtras, coneStage } from './cone';
import { cakeStage, shakeStage, treatExtras } from './treats';
import { isNoodle, isVeg, served, type CutId } from './food';
import { friesExtras, friesStage } from './fries';
import { grateExtras } from './grate';
import { joinStage, mixStage, noodleStage } from './pasta';
import { ovenStage, pizzaStage } from './pizza';
import { plateStage } from './plate';
import { sliceExtras } from './slice';
import { snackStage } from './snack';
import type { Cooked } from './state';
import { stoveStage } from './stove';
import { iris } from './ui';

/** Cozinha em primeira pessoa: cada etapa fica 15 unidades à direita da anterior e a câmera desliza. */
let world: World, room: THREE.Group | undefined, stage: THREE.Group | null = null, SX = 0;
export function initKitchen(id: RoomId) { world = makeKitchenWorld(); dressKitchen(id); return world; }
/** A bancada com as cores do restaurante. Devolve a antiga, para quem chamou soltar da memória. */
export function dressKitchen(id: RoomId) { const old = room; if (old) world.scene.remove(old); world.scene.add(room = makeKitchenRoom(ROOMS[id].look)); tintWorld(world, ROOMS[id].sky, true); return old; }
/** Tudo que ainda vai aparecer na cozinha, para preparar no carregamento. */
export function kitchenExtras(): THREE.Object3D[] {
  return [makeBoard(), makeKnifeHand(), makePan(), makePot(), makePlate(1.8), makePlate(.95), makeBowl(.74, .4, '#e58560'), makeBowl(.74, .4, '#70a99d'), makeBowl(.74, .4, '#edb947'), makeStove().obj, makeBell().obj, makeRing(1.98), makeSteam().obj, makeSmoke().obj,
    ...[...COOK, ...VEG].flatMap(i => [makeFood(i, 0).obj, served(i).obj]), makeRawEgg(), makeRiceBowlRaw(), makeEggBreak().obj, makeJug().obj, makePotWater().obj, makePotRice().obj, makeRiceDrop().obj,
    makeRawPasta(), makePotPasta().obj, makePasta(1), makeBacon(0).obj, fullBowl(), fullPan(), makeWhisk(), makeSpoon(), makeCarbonara(1).obj,
    makeCup(), makeScooper(), makeIceCream(FLAVORS.slice(0, 2), SWEETS).obj, ...FLAVORS.flatMap(i => [makeTub(i).obj, makeBall(i)]), ...SWEETS.flatMap(i => { const q = makeTopping(i, 1); q.setTime(1); return [makeSweet(i), q.obj]; }),
    makeBeansRaw(), makePotBeans().obj, makeChocoBowl(), readyPizza(true), ...(['ham', 'olive', 'berry', 'banana'] as const).map(i => makeCutTopping(i).obj),
    makeCandyPile().obj, ...coneExtras(), ...treatExtras(),
    makeDough().obj, makeRollingPin().obj, makeSauceBowl(), makeWhiteBowl(), makeLadle('white'), makePlate(1.8, BLUE), makePlate(.8), makeMince(0).obj, ...NOODLES.map(i => { const n = makeNoodles(i); n.paint(0, 0, .1); n.complete(); return n.obj; }), ...grateExtras(), makeLadle(), makeLadle(true), makeOven().obj, readyPizza(), makeCutTopping('mushroom').obj, ...sliceExtras(), ...friesExtras(),
    ...(['bunBottom', 'bunTop', 'patty', 'cheese', 'lettuce', 'tomato', 'hotbun', 'sausage'] as PartId[]).map(i => makePart(i, 0).obj), ...EXTRAS.hotdog.flatMap(i => { const q = makeSquirt(i as 'ketchup'); q.setTime(1); return [makeBottle(i as 'ketchup'), q.obj]; })];
}
const fullBowl = () => { const b = makeMixBowl(); b.setEgg(1); b.setCheese(.6); b.setMix(.5); return b.obj; }, fullPan = () => { const p = makePanMix(1, 1); p.setPasta(1); p.setCream(.6); p.setMix(.5); return p.obj; };
const readyPizza = (sweet = false) => { const p = makePizza(sweet ? FILLS : TOPPINGS, sweet); p.complete(1); return p.obj; };
export const at = (x: number, y: number, z: number): Vec3 => [SX + x, y, z];
/** Dedo -> ponto da etapa atual, na altura h. */
export function local(x: number, y: number, h: number): Vec3 { const q = pick(x, y, h); return [q[0] - SX, q[1], q[2]]; }
/** Enquadramento de cada etapa: o mais perto que mostra tudo. */
export interface Frame { w: number; h: number; x?: number; z?: number; /** câmera mais baixa, para o que é alto */ pitch?: number }
const view = (x: number, f: Frame): Shot => ({ t: [x + (f.x ?? 0), .3, f.z ?? .1], w: f.w, h: f.h, pitch: f.pitch ?? .84 });

export const kitchenWorld = () => world;
export const KITCHEN_SHOT = view(0, { w: 11, h: 6 });

export async function nextStage(frame: Frame, build: (g: THREE.Group) => void) {
  const old = stage; if (old) SX += 15;
  stage = new THREE.Group(); stage.position.x = SX; build(stage); world.scene.add(stage);
  if (!old) { world.setShadow([SX, 0, 0], 7.5); setShot(view(SX, frame)); setWorld(world); await iris(false); }
  else { world.setShadow([SX - 7, 0, 0], 14); sfx.whoosh(); await moveShot(view(SX, frame), .8); world.setShadow([SX, 0, 0], 7.5); dispose(old); }
  return stage;
}
/** Leva um objeto em arco até `to`. */
export function fly(o: THREE.Object3D, to: Vec3, s?: number, d = .45, h = 1.2) {
  const a = o.position.clone(), z = o.scale.x;
  return tween(d, k => { o.position.set(mix(a.x, to[0], k), mix(a.y, to[1], k) + Math.sin(k * Math.PI) * h, mix(a.z, to[2], k)); if (s != null) o.scale.setScalar(mix(z, s, k)); });
}
const VEGS: CutId[] = ['tomato', 'carrot', 'broccoli', 'corn'];
/** Até três tigelas: o que está no pedido e mais alguma coisa, sorteada, sem mudar a ordem. */
function bowlsFor(want: CutId[], all: readonly CutId[]): CutId[] {
  const rest = all.filter(i => !want.includes(i)); while (rest.length + want.length > 3) rest.splice(Math.floor(Math.random() * rest.length), 1); return all.filter(i => want.includes(i) || rest.includes(i));
}
/** Prepara o pedido inteiro e devolve o que ficou pronto, com o ponto de cada coisa. */
export async function kitchen(items: FoodId[]): Promise<Cooked[]> {
  SX = 0; stage = null; let out: Cooked[]; const [main] = items, extras = items.slice(1);
  if (main === 'pizza' || main === 'sweetpizza') { const sweet = main === 'sweetpizza', tops = extras as (ToppingId | FruitId | CandyId)[], cut = tops.filter((i): i is ToppingId | FruitId => i !== 'candy'), bowls = bowlsFor(cut, sweet ? FRUITS : TOPPINGS); if (cut.length) /* só confeito: nada para cortar */ await cutStage(false, cut, bowls, { pepperoni: topCount(tops, 'pepperoni'), tomato: topCount(tops, 'tomato') }); const p = await pizzaStage(tops, sweet, tops.map(id => BOWL_C[id === 'candy' ? 2 : bowls.indexOf(id)])), v = await ovenStage(p, main); out = [{ id: main, v, sauce: p.sauce }, ...tops.map(id => ({ id, v: 1 }))]; }
  else if (main === 'carbonara') { await mixStage(); const c = await stoveStage(['bacon', 'pasta']), v = (id: FoodId) => c.find(x => x.id === id)!.v; out = await joinStage(v('pasta'), v('bacon')); }
  else if (isNoodle(main)) {
    if (main === 'brocpasta') await cutStage(false, ['broccoli'], ['broccoli']);
    const c = await stoveStage(main === 'meatpasta' ? ['mince', 'pasta'] : ['pasta']); out = await noodleStage(main, c.find(x => x.id === 'pasta')!.v, c.find(x => x.id === 'mince')?.v);
  }
  else if (main === 'icecream') out = await dessertStage(items);
  else if (main === 'cone') out = await coneStage(items);
  else if (main === 'cake') out = await cakeStage(items);
  else if (main === 'shake') out = await shakeStage(items);
  else if (main === 'burger' || main === 'hotdog') {
    if (extras.includes('tomato')) await cutStage(false, ['tomato'], bowlsFor(['tomato'], VEGS), { tomato: 3, burger: true }); /* três, como as que vão no pão */
    const fries = extras.includes('fries'); if (fries) await friesStage(); // a carne primeiro: fica pronta antes, e a batata espera a vez
    const c = await stoveStage(fries ? [main, 'fries'] : [main]), v = (id: FoodId) => c.find(x => x.id === id)?.v; out = await snackStage(main, v(main)!, extras.filter((i): i is ExtraId => i !== 'fries'), v('fries'));
  } else {
    const cook = items.filter(i => (COOK as FoodId[]).includes(i)), veg = items.filter(isVeg);
    if (items.includes('fish') || veg.length) await cutStage(items.includes('fish'), veg, veg.length ? bowlsFor(veg, VEGS) : []);
    out = await plateStage([...veg.map(id => ({ id, v: 1 })), ...await stoveStage(cook)], items);
  }
  await iris(true); if (stage) dispose(stage); stage = null; return out;
}
