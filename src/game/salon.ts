import * as THREE from 'three';
import { back, moveShot, onTick, pick, prewarm, project, safePoint, setShot, setWorld, T, tintWorld, tween, VH, VW, wait, type Shot, type World } from '../core/engine';
import { mat } from '../core/materials';
import { disc, rbox } from '../core/shapes';
import { loadTextures } from '../core/textures';
import { clamp, dispose, mesh, mix } from '../core/util';
import { plated, type Bite } from './food';
import { makePerson } from '../models/people';
import { makeBadge, makeRing, makeSmoke } from '../models/props';
import { CHAIR_Z, makeSalon, makeSalonWorld, TABLE_H, TABLE_X, TABLE_Z } from '../models/salon';
import { ROOMS } from '../models/rooms';
import type { RoomId } from '../models/rooms/types';
import { NAME, type FoodId, type Person, type Puff, type Salon } from '../models/types';
import { sfx } from './audio';
import { bag, randomDessert, randomOrder, wantsDessert } from './config';
import { dressKitchen, kitchen, KITCHEN_SHOT, kitchenWorld } from './kitchen';
import { addHeart, celebrate, enterRoom, fresh, P, paintHearts, paintRooms } from './progress';
import { did, helping, S, say, type Cooked, type Menu } from './state';
import { $, bubble, img, imgs, iris, mark, ticket, type Bubble } from './ui';

const PI = Math.PI;
export const SHOT: Record<'salon' | 'title', Shot> = { salon: { t: [.35, 1.45, -.8], w: 12.7, h: 6.6, pitch: .5 }, title: { t: [.2, .95, 1.7], w: 5.4, h: 4.5, pitch: .14 } };
const near = (c: Customer): Shot => ({ t: [c.x + .35, 1.45, -.6], w: 4.7, h: 3.3, pitch: .2 });
const KIT = [4.75, -1.55], LANE = 1.25;

interface Customer { i: number; x: number; p: Person; st: 'in' | 'wait' | 'ordered' | 'out'; b?: Bubble; items?: FoodId[]; sweet?: boolean }
const cust: Customer[] = [], puffs = new Set<Puff>(), trail: THREE.Mesh[] = [];
let world: World, room: Salon, chef: Person, ring: THREE.Object3D, ringS = [1, 1], spot = '';
let order: { c: Customer; items: FoodId[] } | null = null, carry: Cooked[] | null = null, dish: THREE.Group | null = null, eat: Bite[] = []; const nOrd: Record<Menu, number> = { meal: 0, pizza: 0, snack: 0 };
const forced = new URLSearchParams(location.search).get('admin-pedido')?.split(',') as FoodId[] | undefined; // ?admin-pedido=egg,rice,tomato fixa o pedido (testes)
const forcedSweet = new URLSearchParams(location.search).get('admin-sobremesa')?.split(',') as FoodId[] | undefined; // ?admin-sobremesa=icecream,vanilla,cherry: sobremesa já no primeiro cliente (vazio = sorteada)
const nextLook = bag([1, 2, 3, 4, 5]);

export function initSalon() {
  world = makeSalonWorld(P.room); room = makeSalon(P.room); chef = makePerson(0); chef.obj.position.set(.2, 0, 1.8); chef.pose = 'wave'; ring = makeRing(1.18); 
  world.scene.add(room.obj, chef.obj, ring);
  for (let i = 0; i < 9; i++) { const d = mesh(disc(.1, .02, .008, 16), mat.glow('#ffd45a')); d.visible = d.castShadow = false; world.scene.add(d); trail.push(d); }
  onTick((dt, t) => { if (!active) return; room.update(dt, t); chef.update(dt, t); for (const c of cust) c.p.update(dt, t); for (const p of puffs) p.update(dt, t); ring.visible = !!spot && S.mode === 'salon' && helping(spot); if (ring.visible) { const k = 1 + Math.sin(t * 5) * .04; ring.scale.set(ringS[0] * k, 1, ringS[1] * k); } });
  setWorld(world); setShot(SHOT.title); S.handlers.salon = input; return world;
}
/** Tudo que ainda vai entrar no salão, para preparar no carregamento. */
const MEALS: FoodId[][] = [['fish', 'rice', 'tomato'], ['egg', 'broccoli'], ['egg', 'carrot'], ['carbonara'], ['redpasta'], ['meatpasta'], ['whitepasta'], ['brocpasta'], ['icecream', 'strawberry', 'sprinkles'], ['pizza', 'pepperoni', 'mushroom', 'tomato'], ['burger', 'cheese', 'lettuce', 'tomato'], ['hotdog', 'ketchup', 'mustard'], ['steak', 'beans', 'corn'], ['egg', 'rice', 'beans'], ['pizza', 'ham', 'olive'], ['sweetpizza', 'berry', 'banana'], ['cake', 'pinkfrost', 'sprinkles'], ['shake', 'chocolate', 'cherry']];
export function salonExtras(): THREE.Object3D[] { const l = [1, 2, 3, 4, 5].map(i => makePerson(i).obj); return [...l, makeBadge(true), makeBadge(false), makeSmoke().obj, confetti(0, true), ...MEALS.map(m => plated(m.map(id => ({ id, v: 1 }))).obj)]; }
let active = true;
export const debug = { get order() { return order; }, get cust() { return cust; }, get carry() { return carry; }, chef: () => project([chef.obj.position.x, 1, chef.obj.position.z]) };

/** Guarda e devolve o progresso quando a página recarrega sozinha por ter versão nova. */
export const progress = () => ({ served: S.served });
export function restore(d?: { served?: number }) { if (d?.served) S.served = d.served; }

/** Troca de restaurante com a tela coberta: monta o novo, prepara tudo e solta o antigo. */
export async function changeRoom(id: RoomId) {
  enterRoom(id); await loadTextures(id); const old = room, oldK = dressKitchen(id); room = makeSalon(id); world.scene.remove(old.obj); world.scene.add(room.obj); tintWorld(world, ROOMS[id].sky);
  free([old.obj, oldK!], [room.obj]); await prewarm(world, SHOT.salon); await prewarm(kitchenWorld(), KITCHEN_SHOT);
}
/** Solta malhas e texturas do restaurante antigo; o que o novo também usa fica. As texturas voltam sozinhas se ela voltar. */
function free(old: THREE.Object3D[], now: THREE.Object3D[]) {
  const tex = (l: THREE.Object3D[]) => { const s = new Set<THREE.Texture>(); for (const r of l) r.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.map) s.add(m.map); }); return s; }, keep = tex(now);
  for (const t of tex(old)) if (!keep.has(t)) t.dispose(); old.forEach(dispose);
}
/** Casinhas da tela de início. */
export const showRooms = () => paintRooms(id => void (async () => { if (S.mode !== 'title') return; S.mode = 'busy'; sfx.tap(); await iris(true); await changeRoom(id); showRooms(); setWorld(world); setShot(SHOT.title); S.mode = 'title'; await iris(false); })());

/** Começo do jogo: ela escolheu o que vai cozinhar. */
export async function begin(menu: Menu) {
  S.menu = menu; paintHearts(); room.setKitchen(menu === 'pizza' ? 'oven' : 'stove'); sfx.yay(); say('Oi! Vamos cozinhar?'); chef.face = 'yay';
  await moveShot(SHOT.salon, 1.1); chef.face = 'ok'; chef.pose = 'idle'; await spawn(); S.mode = 'salon'; say('Um cliente chegou! Toca nele!'); hint();
}
/** Volta para a tela inicial e esvazia o salão. */
export async function leave(to?: RoomId) {
  busy(); sfx.tap(); await iris(true); if (to) { $('abriu').hidden = true; await changeRoom(to); } era++; for (const c of cust) { c.b?.rm(); dispose(c.p.obj); } cust.length = 0; if (dish) dispose(dish); puffs.clear(); order = carry = dish = null; ticket(null);
  chef.obj.position.set(.2, 0, 1.8); chef.obj.rotation.y = 0; chef.pose = 'wave'; setWorld(world); setShot(SHOT.title); S.mode = 'title'; showRooms(); $('hearts').hidden = true; $('start').hidden = false; await iris(false);
}
let era = 0; // muda a cada volta ao início: cliente atrasado da partida anterior não entra

async function spawn() {
  const free = [0, 1, 2].filter(i => !cust.some(c => c.i === i)); if (!free.length) return;
  const i = free[Math.floor(Math.random() * free.length)], p = makePerson(nextLook()), x = TABLE_X[i];
  p.sitting = true; p.pose = 'table'; p.obj.position.set(x, 0, CHAIR_Z); p.obj.scale.setScalar(.01); world.scene.add(p.obj);
  const c: Customer = { i, x, p, st: 'in' }; cust.push(c); sfx.door(); await tween(.5, k => p.obj.scale.setScalar(Math.max(.01, k)), back);
  c.st = 'wait'; p.pose = 'wave'; c.b = bubble(() => [x + .4, 2.35, CHAIR_Z], [mark('!')]); sfx.pop();
}
const newItems = () => { const o = forced ? [...forced] : randomOrder(S.menu, nOrd[S.menu]); nOrd[S.menu]++; return o; };
const lista = (a: FoodId[]) => a.map(i => NAME[i]).join(', ').replace(/, ([^,]*)$/, ' e $1');

// ---- andar ----
const turn = (to: number) => { const e = to - chef.obj.rotation.y; return Math.atan2(Math.sin(e), Math.cos(e)); };
async function walk(pts: number[][], face?: number) {
  chef.walking = true; const o = chef.obj; let stepT = 0;
  for (const q of pts) { const ax = o.position.x, az = o.position.z, d = Math.hypot(q[0] - ax, q[1] - az); if (d < .05) continue; const an = Math.atan2(q[0] - ax, q[1] - az);
    await tween(d / 4, k => { o.position.x = mix(ax, q[0], k); o.position.z = mix(az, q[1], k); o.rotation.y += turn(an) * .2; if (T - stepT > .28) { stepT = T; sfx.step(); } }, k => k); }
  chef.walking = false; if (face != null) { const a = o.rotation.y, e = turn(face); await tween(.2, k => { o.rotation.y = a + e * k; }); }
}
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
    c.b?.rm(); chef.pose = 'note'; c.p.pose = 'table'; await moveShot(near(c)); order ??= { c, items: c.items ??= newItems() };
    say(`Eu quero ${lista(order.items)}, por favor!`); await showOrder(c, order.items); c.st = 'ordered'; ticket(order.items); chef.pose = 'idle'; await moveShot(SHOT.salon); say('Agora vamos para a cozinha!');
  }
  S.mode = 'salon'; hint();
}
function hint() {
  S.idle = S.served < 1 ? 1e3 : 0; $('casa').hidden = false;
  if (order && !carry) { ring.position.set(4.75, .03, -1.1); ringS = [1.35, .8]; spot = 'kitchen'; S.hint = () => ({ k: 'kitchen', a: project([4.75, 1.2, -2.4]) }); return; }
  const c = carry ? order!.c : cust.find(c => c.st === 'wait'); if (!c) { spot = ''; S.hint = null; return; }
  ringS = [1, 1]; ring.position.set(c.x, .03, TABLE_Z); spot = carry ? 'deliver' : 'customer'; const k = spot; S.hint = () => ({ k, a: project([c.x, .85, TABLE_Z + .1]) });
}
async function goKitchen() {
  busy(); sfx.tap(); if (order && !carry) did('kitchen'); await walk(route(KIT[0], KIT[1]), PI);
  if (!order) say('Primeiro, vamos pegar o pedido!');
  else if (carry) say('O prato está pronto! Leva para a mesa!');
  else {
    await iris(true); active = false; safePoint(); $('bubs').style.visibility = 'hidden'; carry = await kitchen(order.items);
    active = true; safePoint(); $('bubs').style.visibility = ''; setWorld(world); setShot(SHOT.salon); chef.pose = 'carry'; chef.obj.rotation.y = 0; dish = makeDish(carry); chef.carry.add(dish); await iris(false); say('Leva o prato para o cliente!');
  }
  S.mode = 'salon'; hint();
}
function makeDish(items: Cooked[]) {
  const { obj, bites } = plated(items); eat = bites; for (const b of bites) if (b.v > 1.6) { const k = makeSmoke(); k.obj.position.set(b.at[0], .6, b.at[1]); obj.add(k.obj); puffs.add(k); }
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
async function deliver(c: Customer) {
  const d = dish!; d.removeFromParent(); d.position.set(c.x, TABLE_H, TABLE_Z + .12); d.rotation.set(0, 0, 0); world.scene.add(d); sfx.dish(); chef.pose = 'proud'; c.b?.rm(); ticket(null); c.p.pose = 'table'; say('Aqui está!');
  await moveShot(near(c)); const j = judge(order!.items, carry!); await wait(.4); c.p.face = 'chew'; c.p.pose = 'eat';
  // gostou: come tudo, uma comidinha por vez, em três mordidas; não gostou: só prova
  if (j.ok) for (const f of eat) for (let n = 0, N = eat.length > 1 ? 1 : 2; n < N; n++) { sfx.munch(); for (let i = 0; i < 3; i++) { const a = (n * 3 + i) / (N * 3); await wait(.22); await tween(.14, u => f.bite(a + u / (N * 3))); } }
  else { sfx.munch(); await wait(1.6); }
  c.p.face = j.ok ? 'yay' : 'yuck'; c.p.pose = j.ok ? 'yay' : 'no'; chef.face = j.ok ? 'yay' : 'ok'; say(j.s);
  const b = makeBadge(j.ok); b.position.set(c.x - 1.4, 1.95, TABLE_Z - .1); world.scene.add(b); void tween(.45, k => b.scale.setScalar(Math.max(.01, k)), back); let bb: Bubble | undefined, conf: (() => void) | undefined;
  if (j.ok) { sfx.yay(); conf = confetti(c.x); S.served++; await wait(.5); addHeart(); sfx.coin(); await wait(2.3); }
  else { sfx.sad(); if (j.show) bb = bubble(() => [c.x - 1.95, .75, TABLE_Z + .3], [img(...j.show!), ...(j.q ? [mark('?')] : [])]); await wait(3); }
  bb?.rm(); dispose(b); dispose(d); conf?.(); puffs.clear(); carry = dish = null; chef.pose = 'idle'; chef.face = 'ok';
  if (j.ok && !c.sweet && (forcedSweet || wantsDessert(S.served))) { // gostou e fica para a sobremesa
    c.sweet = true; c.p.face = 'ok'; c.p.pose = 'table'; chef.pose = 'note'; order = { c, items: c.items = forcedSweet?.[0] ? [...forcedSweet] : randomDessert() }; say('Agora eu quero a sobremesa!'); await showOrder(c, order.items);
    ticket(order.items); chef.pose = 'idle'; await moveShot(SHOT.salon); S.mode = 'salon'; hint();
  } else if (j.ok) {
    order = null; c.st = 'out'; say('Tchau! Obrigado!'); c.p.pose = 'wave'; c.p.face = 'ok'; await moveShot(SHOT.salon); await tween(.4, k => c.p.obj.scale.setScalar(Math.max(.01, 1 - k))); dispose(c.p.obj); cust.splice(cust.indexOf(c), 1);
    const novo = fresh(); if (novo) { say('Abriu um restaurante novo!'); await celebrate(novo); return leave(novo); }
    if (!cust.length) await spawn(); S.mode = 'salon'; hint(); if (S.served >= 2 && cust.length < 2) { const e = era; void wait(4).then(() => { if (e === era && cust.length < 2) return spawn(); }); }
  } else { c.p.face = 'ok'; c.p.pose = 'table'; await moveShot(SHOT.salon); ticket(order!.items); say('Vamos fazer de novo?'); S.mode = 'salon'; hint(); }
}
const COLORS = ['#d8503f', '#e9b949', '#4f8f86', '#e79a8c', '#fff6e6'].map(c => new THREE.Color(c)), O = new THREE.Object3D();
/** Confete num desenho só. Com `still`, devolve a malha parada (para o preparo). */
function confetti(x: number): () => void;
function confetti(x: number, still: true): THREE.Object3D;
function confetti(x: number, still = false): THREE.Object3D | (() => void) {
  const N = 46, m = new THREE.InstancedMesh(rbox(.1, .012, .06, .004, 1), mat.paint('#ffffff'), N); m.frustumCulled = false;
  const a = Array.from({ length: N }, (_, i) => { m.setColorAt(i, COLORS[i % 5]); return { p: [x + (Math.random() - .5) * .5, 2.1, -.7], v: [(Math.random() - .5) * 4.6, 2.5 + Math.random() * 3, (Math.random() - .3) * 2], r: Math.random() * 6 }; });
  if (still) return m; world.scene.add(m);
  const stop = onTick(dt => { a.forEach((c, i) => { c.v[1] -= 6 * dt; c.v[0] *= .985; c.p[0] += c.v[0] * dt; c.p[1] += c.v[1] * dt * (c.v[1] < 0 ? .45 : 1); c.p[2] += c.v[2] * dt; c.r += dt * 7; O.position.set(c.p[0], c.p[1], c.p[2]); O.rotation.set(c.r, 0, c.r * .7); O.updateMatrix(); m.setMatrixAt(i, O.matrix); }); m.instanceMatrix.needsUpdate = true; });
  return () => { stop(); dispose(m); m.dispose(); };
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
