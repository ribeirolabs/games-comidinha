import type * as THREE from 'three';
import { onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { dispose, mix } from '../core/util';
import { makeBacon, makePasta, makePotPasta, makeRawPasta, PASTA_IN_POT, RAW_IN_POT } from '../models/carbonara';
import { makeFood, makeRawEgg, makeRiceBowlRaw } from '../models/foods';
import { EGG_CUES, makeEggBreak } from '../models/prep';
import { makePan, makePlate, makePot, makeSmoke, makeSteam, makeStove } from '../models/props';
import { makeBeansRaw, makePotBeans } from '../models/meals';
import { makePart } from '../models/snack';
import type { FoodId, Puff } from '../models/types';
import { makeJug, makePotRice, makePotWater, makeRiceDrop, POUR_JUG, pourLevel } from '../models/water';
import { loop, sfx, stopLoop } from './audio';
import { CFG } from './config';
import { at, fly, local, nextStage } from './kitchen';
import { did, hintNow, S, say, teach, type Cooked } from './state';
import { gauge, type Gauge } from './ui';

/** O que ela leva para as panelas. A água não tem ponto: só libera o arroz. */
interface Item { id: FoodId | 'water'; o: THREE.Object3D; home: Vec3; x: number; z: number; st: 'raw' | 'drag' | 'fly' | 'cook' | 'held' | 'out' | 'done'; pot?: THREE.Object3D; t: number; raw: number; ok: number; s0: number; set?: (v: number) => void; tick?: (dt: number, t: number) => void; g?: Gauge; puff?: Puff; late?: boolean }
/** escala da carne e da salsicha na frigideira e no prato */
export const MEAT = .8;
/** o que cozinha na panela com água */
const inPot = (id: Item['id']) => id === 'rice' || id === 'pasta' || id === 'beans';
const STOVE_Y = .2, PZ = .1, PAN = STOVE_Y + .12, POT = STOVE_Y + .06;
/** De onde tirar e onde soltar cada comida, para os testes. */
export const outOf: Record<string, () => Vec3[]> = {};
const skill = (id: Item['id']) => id === 'water' ? 'water' : inPot(id) ? 'rice' : 'put';
/** Fogão: leva a comida para a panela, espera o verde e arrasta para o prato. O arroz pede água antes. */
export async function stoveStage(ids: FoodId[]): Promise<Cooked[]> {
  let fin!: () => void, stage!: THREE.Group; const end = new Promise<void>(r => fin = r), its: Item[] = [], done: Cooked[] = [], puffs = new Set<Puff>();
  const rice = ids.some(inPot), main = ids.find(i => !inPot(i)), two = rice && !!main, IN_X = two ? -3.7 : -3.1, OUT_X = two ? 4.45 : 3.3, panX = rice ? -.95 : .1, potX = main ? 1.95 : .1;
  const stoveX = two ? .5 : .1, stove = makeStove(two ? 5.9 : 3.9, two ? [panX - stoveX, potX - stoveX] : [0]), jug = rice ? makeJug() : null, water = rice ? makePotWater() : null; let wet = !rice, wiggle = 0;
  const plateAt = (x: number, z: number) => { const p = makePlate(.95); p.position.set(x, 0, z); return p; };
  const add = (id: Item['id'], o: THREE.Object3D, home: Vec3, x: number, z: number, set?: Item['set']) => { const c = CFG.ponto[id] ?? { raw: 0, ok: 0 }; o.position.set(...home); stage.add(o); outOf[id] = () => [at(x, inPot(id) ? 1 : .5, PZ), at(OUT_X, 1, z)]; its.push({ id, o, home, x, z, st: 'raw', t: 0, raw: c.raw, ok: Math.max(CFG.okMin, c.ok - S.served * CFG.aperto), s0: o.scale.x, set }); };
  await nextStage(two ? { w: 10.6, h: 6.2, x: .35, z: -.1 } : { w: 8.8, h: 5.6, x: .1, z: -.15 }, g => {
    stage = g; stove.obj.position.set(stoveX, 0, PZ); g.add(stove.obj);
    if (main) { const p = makePan(); p.position.set(panX, STOVE_Y, PZ); g.add(p); }
    if (rice) { const p = makePot(); p.position.set(potX, STOVE_Y, PZ); g.add(p); water!.obj.position.set(potX, POT, PZ); water!.setLevel(0); water!.obj.visible = false; g.add(water!.obj); }
    const mz = two ? -1.35 : .3; ids.forEach((_, i) => g.add(plateAt(OUT_X, ids.length > 1 ? -.95 + i * 1.9 : .3)));
    if (rice) { /* arroz primeiro: demora mais, e nada queima enquanto ela cuida da água */ add('water', jug!.obj, [IN_X, 0, .3], potX, 0); if (ids.includes('pasta')) add('pasta', makeRawPasta(), [IN_X + .1, 0, 1.75], potX, .95); else if (ids.includes('beans')) add('beans', makeBeansRaw(), [IN_X, 0, 1.75], potX, .95); else add('rice', makeRiceBowlRaw(), [IN_X, 0, 1.75], potX, .95); }
    if (main) {
      g.add(plateAt(IN_X, mz)); const z = ids.length > 1 ? -.95 : .3;
      if (main === 'egg') add('egg', makeRawEgg(), [IN_X, .08, mz], panX, z);
      else if (main === 'bacon') { const f = makeBacon(0); f.obj.scale.setScalar(.95); add('bacon', f.obj, [IN_X, .08, mz], panX, z, f.setDone); }
      else if (main === 'steak') { const f = makeFood('steak', 0); f.obj.scale.setScalar(.78); add('steak', f.obj, [IN_X, .08, mz], panX, z, v => f.setDone(v)); }
      else if (main !== 'fish') { const f = makePart(main === 'burger' ? 'patty' : 'sausage', 0); f.obj.scale.setScalar(MEAT); add(main!, f.obj, [IN_X, .08, mz], panX, z, f.setDone); }
      else { const f = makeFood('fish', 0); f.cut!.setGaps([.05, .05, .05, .05]); f.obj.scale.setScalar(.78); add('fish', f.obj, [IN_X, .08, mz], panX, z, v => f.setDone(v)); }
    }
  });
  S.its = its;
  const val = (i: Item) => i.t < i.raw ? i.t / i.raw * .85 : i.t < i.raw + i.ok ? mix(.95, 1.1, (i.t - i.raw) / i.ok) : Math.min(2, 1.45 + (i.t - i.raw - i.ok) / CFG.queima * .6);
  const next = () => its.some(i => i.id === 'water' && i.st === 'fly') ? undefined : its.find(i => i.st === 'raw' && (!inPot(i.id) || wet));
  const ask = () => { const r = next(); if (r) say({ water: 'Primeiro, coloca a água na panela!', rice: 'Agora coloca o arroz!', egg: 'Coloca o ovo na frigideira!', fish: 'Coloca o peixe na frigideira!', burger: 'Coloca a carne na frigideira!', hotdog: 'Coloca a salsicha na frigideira!', pasta: 'Agora coloca o macarrão!', bacon: 'Coloca o bacon na frigideira!', steak: 'Coloca o bife na frigideira!', beans: 'Agora coloca o feijão!' }[r.id as 'water']); };
  const hint = () => {
    const k = its.find(i => i.st === 'cook' && i.t >= i.raw); if (k) return { k: 'take', a: project(at(k.x, inPot(k.id) ? 1 : .6, PZ - .1)), b: project(at(OUT_X, .3, k.z)) };
    const r = next(); return r ? { k: skill(r.id), a: project(at(r.home[0], .4, r.home[2])), b: project(at(r.x, .6, PZ)) } : null;
  };
  S.mode = 'stove'; ask(); hintNow(); S.hint = hint;

  async function pour(i: Item) { // jarra
    await fly(i.o, [i.x + POUR_JUG[0], POT + POUR_JUG[1], PZ + POUR_JUG[2]], undefined, .4, .5); water!.obj.visible = true; loop('pour');
    await tween(1.9, k => { jug!.setPour(k); water!.setLevel(pourLevel(k)); if (k > .8) stopLoop('pour'); }, k => k);
    void fly(i.o, i.home, undefined, .45, .6); wet = true; i.st = 'done'; sfx.plim(); hintNow(); ask();
  }
  async function start(i: Item) {
    i.st = 'fly'; did(skill(i.id)); if (i.id === 'water') return pour(i);
    if (i.id === 'rice') {
      await fly(i.o, [i.x - .75, 1.75, PZ], undefined, .4, .5); const d = makeRiceDrop(), r = makePotRice(), o = i.o; d.obj.position.set(i.x, POT, PZ); stage.add(d.obj); sfx.grains();
      await tween(.85, k => { o.rotation.z = -1.9 * Math.min(1, k * 2.2); d.setTime(k); }); dispose(d.obj); dispose(water!.obj);
      r.setDone(0); i.o = r.obj; i.set = r.setDone; i.tick = r.update; i.o.position.set(i.x, POT, PZ); stage.add(i.o); loop('boil'); sfx.plop();
      void tween(.25, k => { o.scale.setScalar(Math.max(.01, 1 - k)); }).then(() => dispose(o));
    } else if (i.id === 'beans') {
      await fly(i.o, [i.x - .75, 1.75, PZ], undefined, .4, .5); const r = makePotBeans(), o = i.o; r.setDone(0); sfx.grains(); await tween(.4, k => { o.rotation.z = -1.9 * k; });
      dispose(water!.obj); i.o = r.obj; i.set = r.setDone; i.tick = r.update; i.o.position.set(i.x, POT, PZ); stage.add(i.o); loop('boil'); sfx.plop(); void tween(.3, k => { o.scale.setScalar(Math.max(.01, 1 - k)); }).then(() => dispose(o));
    } else if (i.id === 'pasta') { // o maço fica em pé, mergulha e abre
      const o = i.o; await Promise.all([fly(o, [i.x + RAW_IN_POT[0], 1.9, PZ], undefined, .4, .4), tween(.4, k => { o.rotation.z = Math.PI / 2 * k; })]); const r = makePotPasta(); r.setDone(0); r.obj.position.set(i.x, POT, PZ); await fly(o, [i.x + RAW_IN_POT[0], POT + RAW_IN_POT[1], PZ], undefined, .22, 0);
      dispose(o); dispose(water!.obj); i.o = r.obj; i.set = r.setDone; i.tick = r.update; stage.add(i.o); loop('boil'); sfx.plop();
    } else if (i.id === 'egg') {
      await fly(i.o, [i.x, PAN + 1.4, PZ], 1, .35, .3); dispose(i.o); const b = makeEggBreak(); b.setTime(0); b.obj.position.set(i.x, PAN, PZ); stage.add(b.obj); let c = 0;
      const cues: [number, () => void][] = [...EGG_CUES.knock.map((k): [number, () => void] => [k, sfx.knock]), [EGG_CUES.open, sfx.crack], [EGG_CUES.plop, () => { sfx.plop(); loop('fry'); }]];
      await tween(2.2, k => { b.setTime(k); while (c < cues.length && k >= cues[c][0]) cues[c++][1](); }, k => k);
      dispose(b.obj); const e = makeFood('egg', 0); i.o = e.obj; i.set = v => e.setDone(v); i.o.position.set(i.x, PAN, PZ); stage.add(i.o);
    } else { await fly(i.o, [i.x, PAN, PZ], i.id === 'fish' || i.id === 'steak' ? .86 : i.id === 'bacon' ? 1 : MEAT, .35, .6); loop('fry'); sfx.plop(); }
    stove.setFlame(i.x - stoveX, true); i.g = gauge(i.raw, i.ok, CFG.queima, at(i.x, .2, inPot(i.id) ? 1.35 : 1.5), two ? 24 : 32);
    const s = makeSteam(); s.obj.position.set(i.x, inPot(i.id) ? 1.1 : .5, PZ - .1); stage.add(s.obj); puffs.add(s); i.puff = s; i.st = 'cook'; ask();
  }
  async function take(i: Item) {
    i.st = 'out'; did('take'); const v = val(i), id = i.id as FoodId; puffs.delete(i.puff!); dispose(i.puff!.obj); i.g!.rm(); if (i.pot) dispose(i.pot);
    if (v > 1.35) { say('Ih, queimou!'); void wait(.4).then(() => { const s = makeSmoke(); s.obj.position.set(OUT_X, .5, i.z); stage.add(s.obj); puffs.add(s); }); } else if (v < .9) say('Hum, ainda está cru!'); else { say('No ponto!'); sfx.coin(); }
    await fly(i.o, [OUT_X, .08, i.z], id === 'fish' || id === 'steak' ? .72 : id === 'burger' || id === 'hotdog' ? MEAT : .95, .3, .4); sfx.dish(); i.st = 'done'; done.push({ id, v }); if (done.length === ids.length) fin();
  }
  /** Tirou da panela: o fogo apaga e o ponto para de andar. O arroz já sai na tigela. */
  function lift(i: Item) {
    i.st = 'held'; sfx.pop(); stopLoop(inPot(i.id) ? 'boil' : 'fry'); stove.setFlame(i.x - stoveX, false); i.puff!.obj.visible = false;
    if (inPot(i.id)) { i.pot = i.o; i.pot.visible = false; i.o = i.id === 'pasta' ? makePasta(val(i)) : makeFood(i.id === 'beans' ? 'beans' : 'rice', val(i)).obj; i.o.position.set(i.x, .8, PZ); if (i.id === 'pasta') { const o = i.o, N = PASTA_IN_POT.scale; o.position.y = POT + PASTA_IN_POT.y; o.scale.set(...N); void tween(.25, k => { if (i.st === 'held') o.scale.set(mix(N[0], 1, k), mix(N[1], 1, k), mix(N[2], 1, k)); }); } stage.add(i.o); }
  }
  /** Soltou em cima da panela (ou só tocou): volta a cozinhar. */
  async function lower(i: Item, tap: boolean) {
    await fly(i.o, [i.x, inPot(i.id) ? .8 : PAN, PZ], undefined, .22, tap ? .6 : .1); if (i.pot) { dispose(i.o); i.o = i.pot; i.pot = undefined; i.o.visible = true; }
    i.puff!.obj.visible = true; stove.setFlame(i.x - stoveX, true); loop(inPot(i.id) ? 'boil' : 'fry'); i.st = 'cook'; if (tap) teach('take');
  }
  const stop = onTick(dt => {
    for (const p of puffs) p.update(dt, T); wiggle = Math.max(0, wiggle - dt); if (jug && its.some(i => i.id === 'water' && i.st === 'raw')) jug.obj.rotation.z = Math.sin(T * 22) * .12 * Math.min(1, wiggle * 2);
    for (const i of its) {
      if (i.st !== 'cook') continue; const a = i.t; i.t += dt; i.set!(val(i)); i.tick?.(dt, T); i.g!.set(i.t);
      if (a < i.raw && i.t >= i.raw) { sfx.plim(); S.idle = S.served < 2 ? 1e3 : 0; }
      if (!i.late && i.t >= i.raw + i.ok) {
        const old = i.puff!, s = makeSmoke(); i.late = true; sfx.burn(); puffs.delete(old); dispose(old.obj);
        s.obj.position.copy(old.obj.position); stage.add(s.obj); i.puff = s; puffs.add(s);
      }
      if (!inPot(i.id)) i.o.position.x = i.x + Math.sin(T * 31) * .006;
    }
  });
  let drag: Item | null = null, held: Item | null = null, off = [0, 0];
  S.handlers.stove = {
    down(x, y) {
      const q = local(x, y, .4);
      for (const i of its) if (i.st === 'cook' && i.t > 1 && (Math.hypot(q[0] - i.x, q[2] - PZ) < 1.45 || i.g!.hit(x, y))) { held = i; off = [x, y]; return lift(i); }
      let b: Item | null = null, m = 1.2; for (const i of its) if (i.st === 'raw') { const d = Math.hypot(q[0] - i.home[0], q[2] - i.home[2]); if (d < m) { m = d; b = i; } }
      if (b) { drag = b; b.st = 'drag'; off = [x, y]; sfx.tap(); }
    },
    move(x, y) { if (held) { const q = local(x, y, 1); held.o.position.set(q[0], 1, q[2]); return; } if (!drag) return; const q = local(x, y, .8); drag.o.position.set(q[0], .8, q[2]); },
    up(x, y) {
      if (held) { const i = held, q = local(x, y, 1), tap = Math.hypot(x - off[0], y - off[1]) < 14; held = null; if (tap || Math.hypot(q[0] - i.x, q[2] - PZ) < 1.25) void lower(i, tap); else void take(i); return; }
      if (!drag) return; const i = drag, q = local(x, y, .8), go = Math.hypot(x - off[0], y - off[1]) < 14 || Math.hypot(q[0] - i.x, q[2] - PZ) < 1.7; drag = null;
      if (go && (!inPot(i.id) || wet)) return void start(i);
      if (go) { sfx.nope(); wiggle = 1; teach('water'); say('Primeiro a água!'); } i.st = 'raw'; void fly(i.o, i.home, undefined, .3, .3); // arroz ou macarrão sem água: volta, e a jarra balança
    },
  };
  await end; S.hint = null; S.mode = 'busy'; await wait(.7); stop(); return done;
}
