import * as THREE from 'three';
import { either, side3 } from './tall';
import { back, onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { clamp, mix } from '../core/util';
import { makeCheeseBlock } from '../models/grater';
import { makeChocoBowl, makeDough, makeLadle, makeOven, makePizza, makeRollingPin, makeSauceBowl, OVEN_IN, PIZZA_R, topCount } from '../models/pizza';
import { makePile } from '../models/slicer';
import { makeBell, makeBoard, makeBowl, makePlate, makeRing, makeSmoke } from '../models/props';
import { makeCandyPile } from '../models/candy';
import type { CandyId, FruitId, Puff, ToppingId } from '../models/types';
import { loop, sfx, stopLoop } from './audio';
import { CFG } from './config';
import { isSliced, served } from './food';
import { grate } from './grate';
import { at, fly, local, nextStage } from './kitchen';
import { did, hintNow, S, say, teach, type Cooked, type Hint } from './state';
import { outOf } from './stove';
import { gauge, type Gauge } from './ui';

const PZ = .1, tapped = (x: number, y: number) => Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14;

/** `colors` = a cor da tigela de cada recheio, a mesma da tábua. Massa: abre com o rolo, espalha o molho com o dedo, rala o queijo por cima e vira as tigelas de recheio. */
export async function pizzaStage(tops: (ToppingId | FruitId | CandyId)[], sweet = false, colors: string[] = []) {
  const dough = makeDough(), pin = makeRollingPin(), pizza = makePizza(tops, sweet), sauce = sweet ? makeChocoBowl() : makeSauceBowl(), ladle = makeLadle(sweet), halo = makeRing(PIZZA_R + .15);
  const bowls: { id: ToppingId | FruitId | CandyId; o: THREE.Group; home: Vec3; full: THREE.Object3D; on: boolean; pile?: { obj: THREE.Object3D; n: number; show(k: number): void } }[] = [], cheese = sweet ? null : makeCheeseBlock(), CH: Vec3 = side3(3.35, .07, 0), BOWL = side3(-3.3, .3, .1); let stage!: THREE.Group;
  await nextStage({ w: 9.4, h: 5.8, z: -.15 }, g => {
    stage = g; dough.obj.position.set(0, 0, PZ); dough.setOpen(0); pizza.obj.position.set(0, 0, PZ); pizza.obj.visible = false; halo.position.set(0, .02, PZ); halo.visible = false;
    pin.obj.position.set(0, .95, -1.5); sauce.position.set(BOWL[0], 0, BOWL[2]); ladle.position.set(...BOWL); g.add(dough.obj, pizza.obj, halo, pin.obj, sauce, ladle);
    const list: ('cheese' | ToppingId | FruitId | CandyId)[] = sweet ? tops : ['cheese', ...tops];
    const four = list.length > 3; list.forEach((id, i) => { // queijo e três recheios: louça um pouco menor, para caberem os quatro
      const home = side3(3.35, 0, ([[.1], [-.95, 1.15], [-1.7, .2, 2.1], [-1.95, -.62, .71, 2.04]][list.length - 1])[i]), o = new THREE.Group();
      if (id === 'cheese') { const p = makePlate(four ? .66 : .8); p.position.set(...home); CH[0] = home[0]; CH[2] = home[2]; cheese!.obj.position.set(...CH); g.add(p, cheese!.obj); return; }
      const pile = id === 'candy' ? makeCandyPile() : isSliced(id) ? makePile(id, topCount(tops, id)) : undefined, full = pile?.obj ?? served(id).obj; if (pile) pile.show(pile.n); /* as rodelas que saíram do fatiador, ou os confeitos */ else { full.position.y = .16; full.scale.setScalar(.8); } o.add(makeBowl(.74, .4, colors[tops.indexOf(id)] ?? '#70a99d'), full);
      o.position.set(...home); if (four) o.scale.setScalar(.86); g.add(o); bowls.push({ id, o, home, full, on: false, pile });
    });
  });

  // ---- massa: o rolo segue o dedo; abre aos poucos, pela distância e pelo tempo se mexendo, e o que já abriu não se perde ----
  const Z0 = -1.5, Z1 = 1.55; const LEN = (Z1 - Z0) * 2 * CFG.massa.voltas; let k = 0, went = 0, pz = Z0, drag = false, rolled!: () => void;
  const rollEnd = new Promise<void>(r => rolled = r); let step = 0;
  const stopRoll = onTick(dt => {
    if (went > 0 && k < 1) { const u = Math.min(went, LEN * dt / CFG.massa.min); went = Math.min(went - u, .5); k = Math.min(1, k + u / LEN); if (k > .999) k = 1; dough.setOpen(k); if (k >= 1 && S.mode === 'roll') { S.mode = 'busy'; drag = false; did('roll'); rolled(); } }
    const top = mix(.72, .2, k), h = drag ? top + .24 : top + .5 + Math.sin(T * 3) * .05; pin.obj.position.z = mix(pin.obj.position.z, pz, 1 - Math.exp(-dt * 28)); pin.obj.position.y = mix(pin.obj.position.y, h, 1 - Math.exp(-dt * 14)); });
  const roll = (z: number) => { const d = z - pz; pz = z; pin.roll(d); went += Math.abs(d); step += Math.abs(d); if (step > .35) { step = 0; sfx.roll(); } };
  S.handlers.roll = {
    down(x, y) { drag = true; pz = clamp(local(x, y, .5)[2], Z0, Z1); },
    move(x, y) { if (drag && S.mode === 'roll') roll(clamp(local(x, y, .5)[2], Z0, Z1)); },
    up(x, y) { drag = false; went = 0; if (S.mode !== 'roll') return; if (tapped(x, y)) teach('roll'); else hintNow(); },
  };
  S.mode = 'roll'; say('Vamos abrir a massa!'); hintNow(); S.hint = () => ({ k: 'roll', a: project(at(0, .6, Z0 + .2)), b: project(at(0, .6, Z1)) });
  await rollEnd; S.hint = null; sfx.plim(); stopRoll(); await fly(pin.obj, [0, 1.6, -7], undefined, .5, .6); pin.obj.visible = false; dough.obj.visible = false; pizza.obj.visible = true;

  // ---- molho: a colher acompanha o dedo e o molho fica só onde ela passou ----
  let on = false, sauced!: () => void, tick = 0, cover = 0, still = 0, full = 0; const sauceEnd = new Promise<void>(r => sauced = r), lad: Vec3 = [...BOWL];
  const stopLad = onTick(dt => {
    still = on ? 0 : still + dt; const { cheia, basta, espera } = CFG.molho; if (S.mode === 'sauce' && (cover >= .985 || cover >= cheia && (!on || (full += dt) > .7) || cover >= basta && !on && still > espera)) { S.mode = 'busy'; on = false; did('sauce'); sauced(); } // quase tudo coberto: ela ainda termina a passada
    const e = 1 - Math.exp(-dt * (on ? 60 : 26)); ladle.position.set(mix(ladle.position.x, lad[0], e), mix(ladle.position.y, lad[1], e), mix(ladle.position.z, lad[2], e)); });
  const spread = (x: number, y: number) => {
    const q = local(x, y, .15), dx = q[0], dz = q[2] - PZ, r = Math.hypot(dx, dz), inside = r < PIZZA_R + .1; lad[0] = q[0]; lad[1] = inside ? .16 : .6; lad[2] = q[2]; if (!inside) return;
    cover = pizza.paint(dx, dz); if (T - tick > .16) { tick = T; sfx.spread(); }
  };
  S.handlers.sauce = { down(x, y) { on = true; spread(x, y); }, move(x, y) { if (on && S.mode === 'sauce') spread(x, y); }, up(x, y) { on = false; pizza.lift(); if (S.mode !== 'sauce') return; lad[1] = .55; if (tapped(x, y)) teach('sauce'); else hintNow(); } };
  S.mode = 'sauce'; say(sweet ? 'Agora espalha o chocolate!' : 'Agora espalha o molho!'); hintNow(); S.hint = () => ({ k: 'sauce', a: project(at(-1.1, .15, -.3)), b: project(at(1.1, .15, .5)) });
  await sauceEnd; S.hint = null; [lad[0], lad[1], lad[2]] = BOWL; sfx.plim(); await wait(.45); stopLad();

  if (cheese) await grate({ stage, block: cheese, home: CH, z: PZ, r: 1.05, floor: .2, y: 1.25, set: k => pizza.setCheese(k, false) });

  // ---- depois os recheios: a tigela vira e cai tudo de uma vez ----
  let held: typeof bowls[number] | null = null, left = bowls.length, allIn!: () => void; const dropEnd = new Promise<void>(r => allIn = r);
  const next = () => bowls.find(b => !b.on), hint = (): Hint => { const b = next(); return b ? { k: 'drop', a: project(at(b.home[0], .4, b.home[2])), b: project(at(.2, .3, PZ)) } : null; };
  const pour = async (b: typeof bowls[number]) => {
    b.on = true; did('drop'); S.mode = 'busy'; S.hint = null; await fly(b.o, [1.15, 1.5, PZ - .2], undefined, .3, .3); sfx.grains(); let full = 1;
    await tween(.95, u => { b.o.rotation.z = 1.9 * Math.min(1, u * 2.4); const f = 1 - clamp(u * 2.2, 0, 1); if (b.pile) b.pile.show(Math.round(b.pile.n * (1 - clamp(u / .6, 0, 1)))); /* cada rodela que cai some da tigela */ else if (f !== full) { full = f; b.full.scale.setScalar(Math.max(.01, f * .8)); } pizza.setTopping(b.id, u); }, u => u);
    sfx.plop(); const s0 = b.o.scale.x; await tween(.25, u => b.o.scale.setScalar(Math.max(.01, s0 * (1 - u)))); b.o.visible = false;
    if (--left) { S.mode = 'drop'; S.hint = hint; hintNow(); say('E agora o recheio!'); } else allIn();
  };
  S.handlers.drop = {
    down(x, y) { const q = local(x, y, .3); let m = 1.15; held = null; for (const b of bowls) { if (b.on) continue; const d = Math.hypot(q[0] - b.home[0], q[2] - b.home[2]); if (d < m) { m = d; held = b; } } if (held) sfx.tap(); },
    move(x, y) { if (!held) return; const q = local(x, y, .8); held.o.position.set(q[0], .8, q[2]); halo.visible = true; },
    up(x, y) {
      halo.visible = false; if (!held) return; const b = held, q = local(x, y, .8), go = tapped(x, y) || Math.hypot(q[0], q[2] - PZ) < PIZZA_R + .6; held = null;
      if (go) return void pour(b); void fly(b.o, b.home, undefined, .3, .3);
    },
  };
  S.mode = 'drop'; say(sweet ? 'Agora o recheio!' : 'E agora o recheio!'); hintNow(); S.hint = hint; await dropEnd; sfx.plim(); await wait(.5); return pizza;
}

/** Forno: arrasta para dentro, espera o verde, arrasta para o prato e toca o sino. O bolo não tem sino: ainda falta enfeitar. */
export async function ovenStage(pizza: { obj: THREE.Group; setDone(v: number): void }, id: 'pizza' | 'sweetpizza' | 'cake'): Promise<number> {
  const oven = makeOven(), board = makeBoard(), plate = makePlate(1.8), bell = makeBell(), OX = either(2.05, 0), HX = either(-2.75, -.75), HZ = either(PZ + .2, 4.4), IN: Vec3 = [OX + OVEN_IN[0], OVEN_IN[1], -.35 + OVEN_IN[2]], BELL = either([2.3, 2.45], [2.3, 5.3]), home: Vec3 = [HX, .22, HZ];
  let stage!: THREE.Group, st: 'raw' | 'fly' | 'cook' | 'done' = 'raw', from: 'raw' | 'cook' | null = null, t = 0, g: Gauge | undefined, smoke: Puff | undefined, late = false, fin!: () => void; const end = new Promise<void>(r => fin = r);
  const { raw, ok: ok0 } = CFG.ponto[id] ?? CFG.ponto.pizza, ok = Math.max(CFG.okMin, ok0 - S.served * CFG.aperto), o = pizza.obj, p = { id, st: 'raw', t: 0, raw, ok }; S.its = [p]; outOf[id] = () => [at(...IN), at(HX, 1, HZ)];
  await nextStage({ w: 10.6, h: 6.3, x: -.05, z: .1, juice: either<[number, number]>([-3.55, 2.75], [-2.4, 2.75]), tall: { w: 6.7, h: 9.2, z: 1 } }, s => {
    stage = s; oven.obj.position.set(OX, 0, -.35); oven.setFire(true); board.scale.set(.72, .8, 1.15); board.position.set(HX, 0, HZ); plate.position.set(HX, 0, 18); bell.obj.position.set(BELL[0], 0, BELL[1]); bell.obj.scale.setScalar(.01); bell.obj.visible = false; o.position.set(...home); s.add(oven.obj, board, plate, bell.obj, o);
  });
  const val = () => t < raw ? t / raw * .85 : t < raw + ok ? mix(.95, 1.1, (t - raw) / ok) : Math.min(2, 1.45 + (t - raw - ok) / CFG.queima * .6);
  const stop = onTick(dt => {
    oven.update(dt, T); smoke?.update(dt, T); p.st = st; p.t = t; if (S.mode === 'bell') bell.obj.scale.setScalar(1 + Math.abs(Math.sin(T * 5)) * .1); if (st !== 'cook' || from) return;
    const a = t; t += dt; pizza.setDone(val()); g!.set(t); if (a < raw && t >= raw) { sfx.plim(); S.idle = 1e3; }
    if (!late && t >= raw + ok) { late = true; sfx.burn(); smoke = makeSmoke(); smoke.obj.position.set(IN[0], IN[1] + .4, IN[2] + .6); stage.add(smoke.obj); }
  });
  const inOven = async () => { st = 'fly'; from = null; did('bake'); await fly(o, IN, .8, .4, .3); sfx.plop(); loop('fry'); g ??= gauge(raw, ok, CFG.queima, at(IN[0], .1, 2.0), 30); st = 'cook'; };
  const out = async () => {
    st = 'fly'; from = null; did('take'); stopLoop('fry'); oven.setFire(false); g!.rm(); const v = val(); if (v > 1.35) say('Ih, queimou!'); else if (v < .9) say('Hum, ainda está cru!'); else { say('No ponto!'); sfx.coin(); }
    await fly(o, [HX, .15, HZ], 1, .35, .5); sfx.dish(); smoke?.obj.position.set(HX, .5, HZ); st = 'done'; if (id === 'cake') return void wait(.5).then(fin); bell.obj.visible = true; sfx.pop(); await tween(.35, k => bell.obj.scale.setScalar(Math.max(.01, k)), back); S.mode = 'bell'; S.hint = () => ({ k: 'bell', a: project(at(BELL[0], .5, BELL[1])) }); hintNow(); say('Agora toca o sino!');
  };
  S.handlers.oven = {
    down(x, y) { const q = local(x, y, .4); if (st === 'raw' && Math.hypot(q[0] - HX, q[2] - HZ) < 2.1) from = 'raw'; else if (st === 'cook' && t > 1 && (Math.hypot(q[0] - IN[0], q[2] - IN[2]) < 1.9 || g!.hit(x, y))) from = 'cook'; if (from) sfx.tap(); },
    move(x, y) { if (!from) return; const q = local(x, y, 1); o.position.set(q[0], 1, q[2]); },
    up(x, y) {
      if (!from) return; const f = from, q = local(x, y, 1), tap = tapped(x, y);
      if (f === 'raw') { if (tap || Math.hypot(q[0] - IN[0], q[2] - IN[2]) < 2.6) void inOven(); else { from = null; void fly(o, home, undefined, .3, .2); } return; }
      if (tap || Math.hypot(q[0] - IN[0], q[2] - IN[2]) < 1.7) { if (tap) teach('take'); void fly(o, IN, .8, .22, tap ? .4 : .1).then(() => { from = null; }); } else void out();
    },
  };
  S.handlers.bell = { down(x, y) { const q = local(x, y, .3); if (Math.hypot(q[0] - BELL[0], q[2] - BELL[1]) < 1.1) { S.mode = 'busy'; fin(); } } };
  S.mode = 'oven'; say(id === 'cake' ? 'Coloca o bolo no forno!' : 'Coloca a pizza no forno!'); hintNow();
  S.hint = () => st === 'raw' ? { k: 'bake', a: project(at(HX, .3, HZ)), b: project(at(...IN)) } : st === 'cook' && t >= raw ? { k: 'take', a: project(at(...IN)), b: project(at(HX, .3, HZ)) } : null;
  const swap = onTick(() => { if (st !== 'cook') return; swap(); void tween(.4, k => { board.position.x = mix(HX, -9, k); }).then(() => { board.visible = false; return tween(.4, k => { plate.position.z = mix(18, HZ, k); }); }); }); // enquanto assa, a tábua sai e o prato chega
  await end; S.hint = null; if (id !== 'cake') { did('bell'); sfx.bell(); await tween(.3, k => bell.press(Math.sin(k * Math.PI))); await wait(.5); } stop(); stopLoop('fry'); return val();
}
