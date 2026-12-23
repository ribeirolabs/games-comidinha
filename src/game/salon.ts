import * as THREE from 'three';
import { back, breath, chooseLevel, moveShot, onTick, onTurn, pick, prewarm, quality, project, safePoint, setShot, setWorld, shot, tintWorld, tween, upright, VH, VW, wait, type Shot, type World } from '../core/engine';
import { mat } from '../core/materials';
import { disc } from '../core/shapes';
import { clamp, dispose, mesh, mix } from '../core/util';
import { plated, type Bite } from './food';
import { makePerson } from '../models/people';
import { makeBadge, makeRing, makeSmoke, makeStar } from '../models/props';
import { CHAIR_Z, makeSalon, makeSalonWorld, TABLE_H, TABLE_X, TABLE_Z } from '../models/salon';
import { ROOMS } from '../models/rooms';
import type { RoomId } from '../models/rooms/types';
import { NAME, type FoodId, type Person, type Puff, type Salon } from '../models/types';
import { sfx } from './audio';
import { confetti } from './confetti';
import { eatPasta } from './garfada';
import { bag, CFG, randomDessert, randomOrder, wantsDessert } from './config';
import { dressKitchen, initKitchen, kitchen, prepareKitchen } from './kitchen';
import { addHeart, cheerDay, dayOver, enterRoom, learnDish, level, newDay, P, paintDay } from './progress';
import { playStreet, showStreet } from './street';
import { did, helping, S, say, type Cooked, type Menu } from './state';
import { $, bubble, busyWith, iconsReady, img, imgs, iris, mark, ticket, type Bubble } from './ui';
import { drinkUp, type Drink } from './juice';
import { lickCone } from './lick';
import { stroll } from './walk';

const PI = Math.PI;
export const SHOT: Record<'salon' | 'title', Shot> = { salon: { t: [.35, 1.45, -.8], w: 12.7, h: 6.6, pitch: .5 }, title: { t: [.2, .95, 1.7], w: 5.4, h: 4.5, pitch: .14 } };
/** O salão inteiro. Com o aparelho em pé não cabe tudo grande: a câmera chega perto de onde ela vai agora (o cliente ou a cozinha). */
const roomShot = (): Shot => { if (!upright()) return SHOT.salon; const c = carry ? order?.c : cust.find(c => c.st === 'wait'); return { t: [order && !carry ? 3.5 : c ? c.x + .7 : -1.6, 1.3, -.8], w: 7.4, h: 6.6, pitch: .46 }; };
const near = (c: Customer): Shot => ({ t: [c.x + .35, 1.45, -.6], w: 4.7, h: 3.3, pitch: .2 });
/** de cima e mais perto, para ver o garfo no macarrão */
const plateShot = (c: Customer): Shot => ({ t: [c.x + .05, 1.28, -1.1], w: 2.7, h: 2.05, pitch: .36 });
const KIT = [4.75, -1.55], LANE = 1.25;

interface Customer { i: number; x: number; p: Person; st: 'in' | 'wait' | 'ordered' | 'out'; b?: Bubble; items?: FoodId[]; sweet?: boolean }
const cust: Customer[] = [], puffs = new Set<Puff>(), trail: THREE.Mesh[] = [];
let shown: RoomId, world: World, room: Salon, chef: Person, ring: THREE.Object3D, ringS = [1, 1], spot = '';
let order: { c: Customer; items: FoodId[] } | null = null, carry: Cooked[] | null = null, dish: THREE.Group | null = null, eat: Bite[] = [], drink: Drink | undefined; const nOrd: Record<Menu, number> = { meal: 0, pizza: 0, snack: 0 };
const forced = new URLSearchParams(location.search).get('admin-pedido')?.split(',') as FoodId[] | undefined; // ?admin-pedido=egg,rice,tomato fixa o pedido (testes)
const forcedSweet = new URLSearchParams(location.search).get('admin-sobremesa')?.split(',') as FoodId[] | undefined; // ?admin-sobremesa=icecream,vanilla,cherry: sobremesa já no primeiro cliente (vazio = sorteada). Casquinha: cone,strawberry,vanilla,chocolate,syrup = de 1 a 3 bolas, de baixo para cima, e a cobertura
const nextLook = bag([1, 2, 3, 4, 5]);

export function initSalon() {
  world = makeSalonWorld(P.room); shown = P.room; room = makeSalon(P.room); chef = makePerson(0); chef.obj.position.set(.2, 0, 1.8); chef.pose = 'wave'; ring = makeRing(1.18); 
  world.scene.add(room.obj, chef.obj, ring);
  for (let i = 0; i < 9; i++) { const d = mesh(disc(.1, .02, .008, 16), mat.glow('#ffd45a')); d.visible = d.castShadow = false; world.scene.add(d); trail.push(d); }
  onTick((dt, t) => { if (!active) return; room.update(dt, t); chef.update(dt, t); for (const c of cust) c.p.update(dt, t); for (const p of puffs) p.update(dt, t); ring.visible = !!spot && S.mode === 'salon' && helping(spot); if (ring.visible) { const k = 1 + Math.sin(t * 5) * .04; ring.scale.set(ringS[0] * k, 1, ringS[1] * k); } });
  S.handlers.salon = input; onTurn.add(() => { if (active && S.mode === 'salon') setShot(roomShot()); });
}
/** Gente, balões e festa que ainda vão entrar no salão, para preparar antes. O prato é preparado quando fica pronto. */
export const salonExtras = (): THREE.Object3D[] => [...[1, 2, 3, 4, 5].map(i => makePerson(i).obj), makeBadge(true), makeBadge(false), makeStar(), makeSmoke().obj, confetti([0, 0, 0]).obj];
/** Um prato de cada, para o `npm run assar` passar por todas as texturas. */
const MEALS: FoodId[][] = [['fish', 'rice', 'tomato'], ['egg', 'broccoli'], ['egg', 'carrot'], ['carbonara'], ['redpasta'], ['meatpasta'], ['whitepasta'], ['brocpasta'], ['icecream', 'strawberry', 'sprinkles'], ['cone', 'strawberry', 'chocolate', 'vanilla', 'syrup'], ['pizza', 'pepperoni', 'mushroom', 'tomato'], ['burger', 'cheese', 'lettuce', 'tomato'], ['hotdog', 'ketchup', 'mustard'], ['burger', 'fries'], ['burger', 'mayo'], ['hotdog', 'mayo'], ['steak', 'beans', 'corn'], ['egg', 'rice', 'beans'], ['pizza', 'ham', 'olive'], ['sweetpizza', 'berry', 'banana', 'candy'], ['cake', 'pinkfrost', 'sprinkles'], ['shake', 'chocolate', 'cherry'], ['egg', 'rice', 'orangejuice'], ['egg', 'rice', 'limejuice'], ['egg', 'rice', 'melonjuice'], ['acai', 'milkpowder', 'syrup', 'banana', 'berry', 'candy']];
export const allDishes = () => MEALS.map(m => plated(m.map(id => ({ id, v: 1 }))).obj);
let active = false; // só depois que ela entra
export const debug = { get order() { return order; }, get cust() { return cust; }, get carry() { return carry; }, chef: () => project([chef.obj.position.x, 1, chef.obj.position.z]) };

/** Guarda e devolve o progresso quando a página recarrega sozinha por ter versão nova. */
export const progress = () => ({ served: S.served });
export function restore(d?: { served?: number }) { if (d?.served) S.served = d.served; }

/** Troca de restaurante com a tela coberta: monta o novo, prepara tudo e solta o antigo. */
export async function changeRoom(id: RoomId) {
  enterRoom(id); shown = id; const old = room, oldK = dressKitchen(id); room = makeSalon(id); world.scene.remove(old.obj); world.scene.add(room.obj); tintWorld(world, ROOMS[id].sky);
  free([old.obj, oldK!], [room.obj]); await prewarm(world, SHOT.salon); // a bancada nova é preparada no próximo pedido
}
/** Solta malhas e texturas do restaurante antigo; o que o novo também usa fica. As texturas voltam sozinhas se ela voltar. */
function free(old: THREE.Object3D[], now: THREE.Object3D[]) {
  const tex = (l: THREE.Object3D[]) => { const s = new Set<THREE.Texture>(); for (const r of l) r.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.map) s.add(m.map); }); return s; }, keep = tex(now);
  for (const t of tex(old)) if (!keep.has(t)) t.dispose(); old.forEach(dispose);
}
/** A primeira vez que ela entra num restaurante: monta o salão e a bancada. */
async function firstTime(id: RoomId) {
  enterRoom(id); initSalon(); await breath(); initKitchen(id); await breath(); const ex = salonExtras(), q = quality; await prewarm(world, SHOT.salon, ex);
  setWorld(world); setShot(SHOT.salon); chooseLevel(); if (q > 0 !== quality > 0) await prewarm(world, SHOT.salon, ex); ex.forEach(dispose);
}
/** Ela escolheu um restaurante na rua: monta (se for outro) e prepara a escolha da comida. Com a tela coberta. */
export async function arrive(id: RoomId) { await busyWith(async () => { if (!world) await firstTime(id); else if (id !== shown) await changeRoom(id); else enterRoom(id); }); chef.obj.position.set(.2, 0, 1.8); chef.obj.rotation.y = 0; chef.pose = 'wave'; chef.face = 'ok'; active = true; safePoint(); setWorld(world); setShot(SHOT.title); say('O que vamos cozinhar?'); }

/** Começo do jogo: ela escolheu o que vai cozinhar. */
export async function begin(menu: Menu) {
  S.menu = menu; $('casa').hidden = true; paintDay(); room.setKitchen(menu === 'pizza' ? 'oven' : menu === 'snack' ? 'griddle' : 'stove'); sfx.yay(); say('Oi! Vamos cozinhar?'); chef.face = 'yay';
  await moveShot(roomShot, 1.1); chef.face = 'ok'; chef.pose = 'idle'; await spawn(); S.mode = 'salon'; say('Um cliente chegou! Toca nele!'); hint();
}
/** Volta para a rua e esvazia o salão. `end` = acabou o expediente; senão, o dia continua de onde parou. */
export async function leave(end = false) {
  busy(); if (!end) sfx.tap(); await iris(true); era++; for (const c of cust) { c.b?.rm(); dispose(c.p.obj); } cust.length = 0; if (dish) dispose(dish); puffs.clear(); order = carry = dish = null; ticket(null);
  if (dayOver()) newDay(); $('day').hidden = $('start').hidden = true; active = false; safePoint(); showStreet(end); await iris(false); await playStreet();
}
/** Cabe mais um cliente no salão, sem passar do expediente. */
const more = () => cust.length < 2 && P.day.length + cust.length < CFG.expediente;
let era = 0; // muda a cada volta ao início: cliente atrasado da partida anterior não entra

let lastSeat = -1; // mesa de quem acabou de sair: a chef ainda está lá, então o próximo senta em outra
async function spawn() {
  const free = [0, 1, 2].filter(i => i !== lastSeat && !cust.some(c => c.i === i)); if (!free.length) return;
  const i = free[Math.floor(Math.random() * free.length)], p = makePerson(nextLook()), x = TABLE_X[i];
  p.sitting = true; p.pose = 'table'; p.obj.position.set(x, 0, CHAIR_Z); p.obj.scale.setScalar(.01); world.scene.add(p.obj);
  const c: Customer = { i, x, p, st: 'in' }; cust.push(c); sfx.door(); await tween(.5, k => p.obj.scale.setScalar(Math.max(.01, k)), back);
  c.st = 'wait'; p.pose = 'wave'; c.b = bubble(() => [x + .4, 2.35, CHAIR_Z], [mark('!')]); sfx.pop();
}
const newItems = () => { const o = forced ? [...forced] : randomOrder(S.menu, Math.max(nOrd[S.menu], P.xp[S.menu]), level(S.menu)); nOrd[S.menu]++; return o; };
const lista = (a: FoodId[]) => a.map(i => NAME[i]).join(', ').replace(/, ([^,]*)$/, ' e $1');

// ---- andar ----
const walk = (pts: number[][], face?: number) => stroll(chef, pts, face);
function route(x: number, z: number) { const p: number[][] = [], c = chef.obj.position; if (c.z < LANE - .1) p.push([c.x, LANE]); if (z < LANE - .1) p.push([x, Math.max(LANE, Math.min(c.z, LANE + .3))]); p.push([x, z]); return p; }
const toTable = (c: Customer) => walk(route(c.x + 1.24, TABLE_Z + .1), -1.2);

// ---- pedido e entrega ----
/** O balão do cliente mostra o pedido em desenhos, um de cada vez. */
async function showOrder(c: Customer, items: FoodId[]) {
  const b = bubble(() => [c.x - .42, 2.12, CHAIR_Z + .3], [], true, true); for (const m of imgs(items)) { m.className = 'pop'; b.inn.append(m); sfx.pop(); await wait(.6); }
  await wait(1.7); b.rm();
}
const busy = () => { S.mode = 'busy'; S.hint = null; spot = ''; $('casa').hidden = true; };
async function goCustomer(c: Customer) {
  busy(); sfx.tap(); did(carry ? 'deliver' : 'customer'); await toTable(c);
  if (carry) { if (c === order!.c) return deliver(c); say('Esse não é meu!'); await tween(.6, k => { c.p.obj.rotation.y = Math.sin(k * PI * 4) * .25; }); }
  else if (order && c !== order.c) { say('Já, já eu volto!'); await wait(1.1); }
  else {
    c.b?.rm(); chef.pose = 'note'; c.p.pose = 'table'; await moveShot(near(c)); order ??= { c, items: c.items ??= newItems() }; await iconsReady(order.items);
    say(`Eu quero ${lista(order.items)}, por favor!`); await showOrder(c, order.items); c.st = 'ordered'; ticket(order.items); chef.pose = 'idle'; await moveShot(roomShot); say('Agora vamos para a cozinha!');
  }
  S.mode = 'salon'; hint();
}
function hint() {
  S.idle = S.served < 1 ? 1e3 : 0; $('casa').hidden = false; if (upright() && Math.abs(shot.t[0] - roomShot().t[0]) > .2) { S.mode = 'busy'; void moveShot(roomShot, .6).then(() => { S.mode = 'salon'; }); } // em pé: a câmera vai até o próximo destino, e só então vale o toque
  if (order && !carry) { ring.position.set(4.75, .03, -1.1); ringS = [1.35, .8]; spot = 'kitchen'; S.hint = () => ({ k: 'kitchen', a: project([4.75, 1.2, -2.4]) }); return; }
  const c = carry ? order!.c : cust.find(c => c.st === 'wait'); if (!c) { spot = ''; S.hint = null; return; }
  ringS = [1, 1]; ring.position.set(c.x, .03, TABLE_Z); spot = carry ? 'deliver' : 'customer'; const k = spot; S.hint = () => ({ k, a: project([c.x, .85, TABLE_Z + .1]) });
}
async function goKitchen() {
  busy(); sfx.tap(); if (order && !carry) did('kitchen'); await walk(route(KIT[0], KIT[1]), PI);
  if (!order) say('Primeiro, vamos pegar o pedido!');
  else if (carry) say('O prato está pronto! Leva para a mesa!');
  else {
    await iris(true); active = false; safePoint(); $('bubs').style.visibility = 'hidden'; const o = order.items; await busyWith(() => prepareKitchen(o)); carry = await kitchen(o);
    active = true; safePoint(); $('bubs').style.visibility = ''; setWorld(world); setShot(roomShot()); chef.pose = 'carry'; chef.obj.rotation.y = 0; dish = makeDish(carry); chef.carry.add(dish); await busyWith(() => prewarm(world, SHOT.salon)); await iris(false); say('Leva o prato para o cliente!');
  }
  S.mode = 'salon'; hint();
}
function makeDish(items: Cooked[]) {
  const q = plated(items), { obj, bites } = q; eat = bites; drink = q.drink; drink?.carry(true); /* na mão da chef, prato e copo vão na bandeja */ for (const b of bites) if (b.v > 1.6) { const k = makeSmoke(); k.obj.position.set(b.at[0], .6, b.at[1]); (drink?.plate ?? obj).add(k.obj); puffs.add(k); }
  obj.scale.setScalar(.36); return obj;
}
/** Compara o prato com o pedido. `show` = o que mostrar no balão quando dá errado. */
export function judge(want: FoodId[], got: Cooked[]): { ok: boolean; s: string; show?: [FoodId, number]; q?: boolean } {
  const art = (i: FoodId) => NAME[i][0].toUpperCase() + NAME[i].slice(1);
  const b = got.find(g => g.v > 1.35); if (b) return { ok: false, s: `Eca! ${art(b.id)} queimou!`, show: [b.id, 2] };
  const r = got.find(g => g.v < .8); if (r) return { ok: false, s: `Eca! ${art(r.id)} está cru!`, show: [r.id, 0] };
  const m = want.find(w => !got.some(g => g.id === w)); if (m) return { ok: false, s: `Ué, faltou ${NAME[m]}!`, show: [m, 1], q: true };
  const x = got.find(g => !want.includes(g.id) && g.id !== 'bacon' && g.id !== 'mince'); if (x) return { ok: false, s: `Ué, eu não pedi ${NAME[x.id]}!`, show: [x.id, 1] };
  return { ok: true, s: ['Hummm! Que delícia!', 'Nossa, que gostoso!', 'Uau! Adorei!'][S.served % 3] };
}
/** Ganhou uma estrela: ela desce girando até ficar em cima do cliente, sem tampar ninguém, brilha e voa para o alto. Os próximos pedidos vêm mais completos. */
async function giveStar(c: Customer) {
  const s = makeStar(), x = c.x - .02, y = 2.32, z = TABLE_Z - .1, big = .72; world.scene.add(s); sfx.whoosh(); chef.pose = 'yay'; chef.face = 'yay';
  await tween(.7, k => { s.position.set(x, mix(3.5, y, k), z); s.rotation.y = (1 - k) * PI * 3; s.scale.setScalar(Math.max(.01, k * big)); }, back); sfx.yay(); sfx.plim(); const f = confetti([x, y, z], world.scene);
  await tween(1.5, k => { s.rotation.y = Math.sin(k * PI * 2) * .4; s.scale.setScalar(big * (1 + Math.sin(k * PI) * .12)); }, k => k);
  await tween(.5, k => { s.position.y = mix(y, 3.6, k * k); s.rotation.y = k * PI * 2; s.scale.setScalar(Math.max(.01, (1 - k) * big)); }, k => k); f.stop(); dispose(s);
}
async function deliver(c: Customer) {
  const d = dish!, cup = drink; d.removeFromParent(); cup?.carry(false); d.position.set(c.x, TABLE_H, TABLE_Z + .12); d.rotation.set(0, 0, 0); world.scene.add(d); sfx.dish(); chef.pose = 'proud'; c.b?.rm(); ticket(null); c.p.pose = 'table'; say('Aqui está!');
  const fork = eat[0].fork; await moveShot(fork ? plateShot(c) : near(c)); const j = judge(order!.items, carry!); await wait(fork ? .1 : .4); c.p.face = 'chew'; c.p.pose = eat[0].hold ? 'table' : 'eat';
  // gostou: come tudo, uma comidinha por vez, em três mordidas; não gostou: só prova
  if (fork) await eatPasta(c.p, d, fork, j.ok, () => void moveShot(near(c), .5)); // macarrão: garfadas de verdade
  else if (j.ok && eat[0].hold) await lickCone(c.p, eat[0]); // casquinha: ele segura e come de cima para baixo
  else if (j.ok) { for (const f of eat) for (let n = 0, N = eat.length > 1 ? 1 : 2; n < N; n++) { sfx.munch(); for (let i = 0; i < 3; i++) { const a = (n * 3 + i) / (N * 3); await wait(.22); await tween(.14, u => f.bite(a + u / (N * 3))); } if (cup && f === eat[0] && !n && order!.items[0] !== 'burger') await drinkUp(c.p, cup, 1); } if (cup) await drinkUp(c.p, cup, 3); } // com suco: um gole no meio e o resto no fim; atrás do hambúrguer não daria para ver
  else { sfx.munch(); await wait(1.6); }
  c.p.face = j.ok ? 'yay' : 'yuck'; c.p.pose = j.ok ? 'yay' : 'no'; chef.face = j.ok ? 'yay' : 'ok'; say(j.s);
  const b = makeBadge(j.ok); b.position.set(c.x - 1.4, 1.95, TABLE_Z - .1); world.scene.add(b); void tween(.45, k => b.scale.setScalar(Math.max(.01, k)), back); let bb: Bubble | undefined, conf: { stop(): void } | undefined;
  if (j.ok) { sfx.yay(); conf = confetti([c.x, 2.1, -.7], world.scene); S.served++; await wait(.5); addHeart(!c.sweet); cheerDay(); sfx.coin(); const star = !c.sweet && learnDish(S.menu); await wait(star ? 1.3 : 2.3); if (star) await giveStar(c); }
  else { sfx.sad(); if (j.show) bb = bubble(() => [c.x - 1.95, .75, TABLE_Z + .3], [img(...j.show!), ...(j.q ? [mark('?')] : [])]); await wait(3); }
  bb?.rm(); dispose(b); dispose(d); conf?.stop(); puffs.clear(); carry = dish = null; chef.pose = 'idle'; chef.face = 'ok';
  if (j.ok && !c.sweet && (forcedSweet || wantsDessert(S.served))) { // gostou e fica para a sobremesa
    c.sweet = true; c.p.face = 'ok'; c.p.pose = 'table'; chef.pose = 'note'; order = { c, items: c.items = forcedSweet?.[0] ? [...forcedSweet] : randomDessert(level(S.menu)) }; await iconsReady(order.items); say('Agora eu quero a sobremesa!'); await showOrder(c, order.items);
    ticket(order.items); chef.pose = 'idle'; await moveShot(roomShot); S.mode = 'salon'; hint();
  } else if (j.ok) {
    order = null; c.st = 'out'; say('Tchau! Obrigado!'); c.p.pose = 'wave'; c.p.face = 'ok'; await moveShot(roomShot); await tween(.4, k => c.p.obj.scale.setScalar(Math.max(.01, 1 - k))); dispose(c.p.obj); cust.splice(cust.indexOf(c), 1); lastSeat = c.i;
    paintDay(); if (dayOver()) { sfx.plim(); say('Acabou o dia! Muito bem!'); chef.pose = 'yay'; chef.face = 'yay'; await wait(1.4); return leave(true); }
    if (!cust.length) await spawn(); S.mode = 'salon'; hint(); if (S.served >= 2 && more()) { const e = era; void wait(4).then(() => { if (e === era && more()) return spawn(); }); }
  } else { c.p.face = 'ok'; c.p.pose = 'table'; await moveShot(roomShot); ticket(order!.items); say('Vamos fazer de novo?'); S.mode = 'salon'; hint(); }
}

// ---- toque no salão: tocar no destino ou arrastar a chef até ele ----
let dragChef = false;
function customerAt(x: number, y: number) { let b: Customer | null = null, m = Math.max(80, Math.min(VH, VW) * .17); for (const c of cust) { if (c.st === 'in' || c.st === 'out') continue; for (const h of [.75, 1.6]) { const p = project([c.x, h, CHAIR_Z + .5]), d = Math.hypot(p[0] - x, p[1] - y); if (d < m) { m = d; b = c; } } } return b; }
const input = {
  down(x: number, y: number) { const p = debug.chef(); dragChef = Math.hypot(p[0] - x, p[1] - y) < VH * .17; },
  move(x: number, y: number) { if (!dragChef) return; const q = pick(x, y, .05); trail.forEach((d, i) => { const k = (i + 1) / 9; d.visible = true; d.position.set(mix(chef.obj.position.x, q[0], k), .03, mix(chef.obj.position.z, q[2], k)); }); },
  async up(x: number, y: number) {
    trail.forEach(d => { d.visible = false; }); if (pick(x, y, .9)[0] > 2.5) return goKitchen(); /* antes do cliente: em tela estreita a área dele chega até o fogão */ const c = customerAt(x, y); if (c) return goCustomer(c);
    const q = pick(x, y, 0); if (q[2] > -1 && Math.hypot(x - S.downAt[0], y - S.downAt[1]) + (dragChef ? 0 : 99) > 20) { const h = S.hint, r = spot; busy(); await walk(route(clamp(q[0], -5.8, 5.8), clamp(q[2], LANE, 2.5)), 0); S.mode = 'salon'; S.hint = h; spot = r; $('casa').hidden = false; }
  },
};
