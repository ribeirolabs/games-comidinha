import type * as THREE from 'three';
import { tall } from './tall';
import { onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { dispose, mix } from '../core/util';
import { makeBacon, makePasta, makePotPasta, makeRawPasta, PASTA_IN_POT, RAW_IN_POT } from '../models/carbonara';
import { makeMince } from '../models/noodles';
import { makeFood, makeRawEgg, makeRiceBowlRaw } from '../models/foods';
import { EGG_CUES, makeEggBreak } from '../models/prep';
import { makePan, makePlate, makePot, makeSmoke, makeSteam, makeStove, BURNER, STOVE_Z } from '../models/props';
import { makeBeansRaw, makePotBeans } from '../models/meals';
import { makePart } from '../models/snack';
import { makeBasket, makeFries, makeOil } from '../models/fries';
import { GRIDDLE, makeGriddle, makeSizzle } from '../models/griddle';
import type { FoodId, Puff } from '../models/types';
import { makeJug, makePotRice, makePotWater, makeRiceDrop, POUR_JUG, pourLevel } from '../models/water';
import { loop, sfx, stopLoop } from './audio';
import { CFG } from './config';
import { basketOf, PILE } from './fries';
import { at, fly, local, nextStage } from './kitchen';
import { did, hintNow, S, say, teach, type Cooked } from './state';
import { gauge, type Gauge } from './ui';

/** O que ela leva para as panelas. A água não tem ponto: só libera o arroz. */
interface Item { id: FoodId | 'water'; o: THREE.Object3D; home: Vec3; /** boca, e onde ela fica na bancada */ spot: number; x: number; pz: number; /** z do pratinho de saída */ z: number; st: 'raw' | 'drag' | 'fly' | 'cook' | 'held' | 'out' | 'done'; pot?: THREE.Object3D; t: number; raw: number; ok: number; s0: number; set?: (v: number) => void; tick?: (dt: number, t: number) => void; g?: Gauge; puff?: Puff; late?: boolean }
/** escala da carne e da salsicha na frigideira e no prato */
export const MEAT = .8;
/** o que cozinha na panela com água */
const inPot = (id: Item['id']) => id === 'rice' || id === 'pasta' || id === 'beans';
/** o que fica dentro de uma panela alta: o dedo mira mais em cima */
const deep = (id: Item['id']) => inPot(id) || id === 'fries';
/** fundo da cesta dentro da panela */
const BASKET = .07;
const STOVE_Y = .2, X0 = .4, PAN = STOVE_Y + .12, POT = STOVE_Y + .06;
/** o que vai direto na chapa */
const onGrill = (id: Item['id']) => id === 'burger' || id === 'hotdog';
/** De onde tirar e onde soltar cada comida, para os testes. */
export const outOf: Record<string, () => Vec3[]> = {};
const skill = (id: Item['id']) => id === 'water' ? 'water' : inPot(id) ? 'rice' : 'put';
/** Fogão de quatro bocas: frigideira na frente à esquerda, panelas à direita. Leva a comida para a panela, espera o verde e arrasta para o prato. O arroz e o feijão pedem água antes: a jarra enche todas as panelas numa vez só. No lanche não há panela: a carne vai direto na chapa e a batata na fritadeira ao lado, com o mesmo ponto e os mesmos gestos. */
export async function stoveStage(ids: FoodId[]): Promise<Cooked[]> {
  let fin!: () => void, stage!: THREE.Group; const end = new Promise<void>(r => fin = r), its: Item[] = [], done: Cooked[] = [], puffs = new Set<Puff>();
  const boil = ids.filter(inPot), rice = boil.length > 0, main = ids.find(i => !deep(i)), fry = ids.includes('fries') ? { oil: makeOil(), raw: makeFries(), in: basketOf() } : null, grill = ids.some(onGrill), FRY = grill ? GRIDDLE.fry : POT, sizzle = grill ? makeSizzle(...(main === 'hotdog' ? [.95, .3] : [.84, .84]) as [number, number]) : null, stove = grill ? makeGriddle() : makeStove(), SPOT = grill ? GRIDDLE.spots : BURNER;
  /** lugar do que entra (à esquerda) e do que sai (à direita); em pé, a primeira e a segunda fileira embaixo do fogão */
  const row = (z: number, y: number): [number, number] => [X0 + (z - .5) * 1.28, y], inAt = (z: number) => tall() ? row(z, 4.1) : [-3.85, z] as [number, number], outAt = (z: number) => tall() ? row(z, 6.05) : [4.6, z] as [number, number];
  const bx = (n: number) => X0 + SPOT[n][0], bz = (n: number) => STOVE_Z + SPOT[n][1], spots = [1, 2].slice(0, boil.length); // panelas: frente direita e, se forem duas, fundo direita
  const jug = rice ? makeJug() : null, waters = spots.map(n => { const o = makePotWater(); o.setLevel(0); o.obj.visible = false; o.obj.position.set(bx(n), POT, bz(n)); return { n, ...o }; }); let wet = !rice, wiggle = 0;
  const plateAt = ([x, z]: [number, number]) => { const p = makePlate(.95); p.position.set(x, 0, z); return p; };
  const outZ = (id: Item['id']) => { const i = ids.indexOf(id as FoodId), n = ids.length; return [[.3], [-.65, 1.25], [-1.2, .7, 2.6]][n - 1][Math.max(0, i)]; };
  const add = (id: Item['id'], o: THREE.Object3D, home: Vec3, spot: number, set?: Item['set']) => { const c = CFG.ponto[id] ?? { raw: 0, ok: 0 }, z = outZ(id), i: Item = { id, o, home, spot, x: bx(spot), pz: bz(spot), z, st: 'raw', t: 0, raw: c.raw, ok: Math.max(ids.length > 2 ? CFG.okMinTres : fry ? CFG.okMinBatata : CFG.okMin, c.ok - S.served * CFG.aperto), s0: o.scale.x, set }; o.position.set(...home); stage.add(o); outOf[id] = () => [at(i.x, deep(id) ? 1 : .5, i.pz), at(outAt(z)[0], 1, outAt(z)[1])]; its.push(i); };
  await nextStage({ w: 11.6, h: 7.3, x: .4, z: -.6, tall: { w: 8.1, h: 9.8, x: .4, z: 1.1 } }, g => {
    stage = g; stove.obj.position.set(X0, 0, STOVE_Z); g.add(stove.obj);
    if (sizzle) { sizzle.obj.position.set(bx(0), GRIDDLE.y + .008, bz(0)); g.add(sizzle.obj); if (!fry) { const o = makeOil().obj, b = makeBasket(); o.position.set(bx(1), FRY, bz(1)); b.position.set(bx(1), FRY + BASKET, bz(1)); g.add(o, b); } } // sem batata no pedido, a cesta fica vazia no óleo
    else if (main) { const p = makePan(); p.position.set(bx(0), STOVE_Y, bz(0)); g.add(p); }
    for (const w of waters) { const p = makePot(); p.position.set(bx(w.n), STOVE_Y, bz(w.n)); g.add(p, w.obj); }
    if (fry) { if (!grill) { const p = makePot(); p.position.set(bx(1), STOVE_Y, bz(1)); g.add(p); } fry.oil.obj.position.set(bx(1), FRY, bz(1)); fry.in.obj.position.set(bx(1), FRY + BASKET, bz(1)); fry.in.fries.obj.visible = false; g.add(fry.oil.obj, fry.in.obj); } // a cesta já espera dentro do óleo
    ids.forEach(id => g.add(plateAt(outAt(outZ(id)))));
    const zs = [[.3], [-.8, 1.2], [-1.35, .4, 2.2], [-1.75, -.25, 1.2, 2.75]][(rice ? 1 : 0) + ids.length - 1]; let k = 0;
    if (rice) { const p = inAt(zs[k++]); add('water', jug!.obj, [p[0], 0, p[1]], spots[0]); } // a água primeiro; arroz antes da frigideira: demora mais, e nada queima enquanto ela cuida da água
    boil.forEach((id, n) => { const p = inAt(zs[k++]); add(id, id === 'pasta' ? makeRawPasta() : id === 'beans' ? makeBeansRaw() : makeRiceBowlRaw(), [p[0] + (id === 'pasta' ? .1 : 0), 0, p[1]], spots[n]); });
    if (main) {
      const p = inAt(zs[k]); g.add(plateAt(p)); const home: Vec3 = [p[0], .08, p[1]];
      if (main === 'egg') add('egg', makeRawEgg(), home, 0);
      else if (main === 'bacon' || main === 'mince') { const f = main === 'mince' ? makeMince(0) : makeBacon(0); f.obj.scale.setScalar(.95); add(main, f.obj, home, 0, f.setDone); }
      else if (main === 'steak' || main === 'fish') { const f = makeFood(main, 0); f.cut?.setGaps([.05, .05, .05, .05]); f.obj.scale.setScalar(.78); add(main, f.obj, home, 0, v => f.setDone(v)); }
      else { const f = makePart(main === 'burger' ? 'patty' : 'sausage', 0); f.obj.scale.setScalar(MEAT); add(main, f.obj, home, 0, f.setDone); its[its.length - 1].tick = dt => sizzle!.update(dt, val(its.find(i => i.id === main)!)); } k++;
    }
    if (fry) { const f = fry.raw; f.to('pile', 1); f.obj.scale.setScalar(PILE); const p = inAt(zs[k]); g.add(plateAt(p)); add('fries', f.obj, [p[0], .08, p[1]], 1, v => fry.in.fries.setDone(v)); }
  });
  S.its = its;
  const val = (i: Item) => i.t < i.raw ? i.t / i.raw * .85 : i.t < i.raw + i.ok ? mix(.95, 1.1, (i.t - i.raw) / i.ok) : Math.min(2, 1.45 + (i.t - i.raw - i.ok) / CFG.queima * .6);
  const next = () => its.some(i => i.id === 'water' && i.st === 'fly') ? undefined : its.find(i => i.st === 'raw' && (!inPot(i.id) || wet));
  const ask = () => { const r = next(); if (r) say({ water: 'Primeiro, coloca a água na panela!', rice: 'Agora coloca o arroz!', egg: 'Coloca o ovo na frigideira!', fish: 'Coloca o peixe na frigideira!', burger: 'Coloca a carne na chapa!', hotdog: 'Coloca a salsicha na chapa!', pasta: 'Agora coloca o macarrão!', bacon: 'Coloca o bacon na frigideira!', mince: 'Coloca a carne na frigideira!', steak: 'Coloca o bife na frigideira!', beans: 'Agora coloca o feijão!', fries: 'Agora coloca a batata no óleo!' }[r.id as 'water']); };
  const hint = () => {
    const k = its.find(i => i.st === 'cook' && i.t >= i.raw); if (k) return { k: 'take', a: project(at(k.x, deep(k.id) ? 1 : .6, k.pz - .1)), b: project(at(outAt(k.z)[0], .3, outAt(k.z)[1])) };
    const r = next(); return r ? { k: skill(r.id), a: project(at(r.home[0], .4, r.home[2])), b: project(at(r.x, .6, r.pz)) } : null;
  };
  S.mode = 'stove'; ask(); hintNow(); S.hint = hint;

  /** Um arrasto só: a jarra enche uma panela e segue sozinha para a outra. */
  async function pour(i: Item) {
    for (const w of waters) {
      await fly(i.o, [bx(w.n) + POUR_JUG[0], POT + POUR_JUG[1], bz(w.n) + POUR_JUG[2]], undefined, .4, w === waters[0] ? .5 : .15); w.obj.visible = true; loop('pour');
      await tween(waters.length > 1 ? 1.5 : 1.9, k => { jug!.setPour(k); w.setLevel(pourLevel(k)); if (k > .8) stopLoop('pour'); }, k => k);
    }
    void fly(i.o, i.home, undefined, .45, .6); wet = true; i.st = 'done'; sfx.plim(); hintNow(); ask();
  }
  async function start(i: Item) {
    i.st = 'fly'; did(skill(i.id)); if (i.id === 'water') return pour(i);
    if (i.id === 'rice') {
      await fly(i.o, [i.x - .75, 1.75, i.pz], undefined, .4, .5); const d = makeRiceDrop(), r = makePotRice(), o = i.o; d.obj.position.set(i.x, POT, i.pz); stage.add(d.obj); sfx.grains();
      await tween(.85, k => { o.rotation.z = -1.9 * Math.min(1, k * 2.2); d.setTime(k); }); dispose(d.obj); dispose(waters.find(w => w.n === i.spot)!.obj);
      r.setDone(0); i.o = r.obj; i.set = r.setDone; i.tick = r.update; i.o.position.set(i.x, POT, i.pz); stage.add(i.o); loop('boil'); sfx.plop();
      void tween(.25, k => { o.scale.setScalar(Math.max(.01, 1 - k)); }).then(() => dispose(o));
    } else if (i.id === 'beans') {
      await fly(i.o, [i.x - .75, 1.75, i.pz], undefined, .4, .5); const r = makePotBeans(), o = i.o; r.setDone(0); sfx.grains(); await tween(.4, k => { o.rotation.z = -1.9 * k; });
      dispose(waters.find(w => w.n === i.spot)!.obj); i.o = r.obj; i.set = r.setDone; i.tick = r.update; i.o.position.set(i.x, POT, i.pz); stage.add(i.o); loop('boil'); sfx.plop(); void tween(.3, k => { o.scale.setScalar(Math.max(.01, 1 - k)); }).then(() => dispose(o));
    } else if (i.id === 'pasta') { // o maço fica em pé, mergulha e abre
      const o = i.o; await Promise.all([fly(o, [i.x + RAW_IN_POT[0], 1.9, i.pz], undefined, .4, .4), tween(.4, k => { o.rotation.z = Math.PI / 2 * k; })]); const r = makePotPasta(); r.setDone(0); r.obj.position.set(i.x, POT, i.pz); await fly(o, [i.x + RAW_IN_POT[0], POT + RAW_IN_POT[1], i.pz], undefined, .22, 0);
      dispose(o); dispose(waters.find(w => w.n === i.spot)!.obj); i.o = r.obj; i.set = r.setDone; i.tick = r.update; stage.add(i.o); loop('boil'); sfx.plop();
    } else if (i.id === 'egg') {
      await fly(i.o, [i.x, PAN + 1.4, i.pz], 1, .35, .3); dispose(i.o); const b = makeEggBreak(); b.setTime(0); b.obj.position.set(i.x, PAN, i.pz); stage.add(b.obj); let c = 0;
      const cues: [number, () => void][] = [...EGG_CUES.knock.map((k): [number, () => void] => [k, sfx.knock]), [EGG_CUES.open, sfx.crack], [EGG_CUES.plop, () => { sfx.plop(); loop('fry'); }]];
      await tween(2.2, k => { b.setTime(k); while (c < cues.length && k >= cues[c][0]) cues[c++][1](); }, k => k);
      dispose(b.obj); const e = makeFood('egg', 0); i.o = e.obj; i.set = v => e.setDone(v); i.o.position.set(i.x, PAN, i.pz); stage.add(i.o);
    } else if (i.id === 'fries') { // o monte cai na cesta, que já está no óleo
      const b = fry!.in, raw = i.o; await fly(raw, [i.x, FRY + BASKET + .04, i.pz], b.fries.obj.scale.x, .4, .9); dispose(raw); b.fries.obj.visible = true; i.o = b.obj; i.tick = fry!.oil.update; loop('fry'); sfx.sizzle(); void tween(.35, k => { b.obj.position.y = FRY + BASKET - Math.sin(k * Math.PI) * .06; });
    } else { await fly(i.o, [i.x, onGrill(i.id) ? GRIDDLE.y : PAN, i.pz], i.id === 'fish' || i.id === 'steak' ? .86 : i.id === 'bacon' || i.id === 'mince' ? 1 : MEAT, .35, .6); loop('fry'); sfx.plop(); }
    stove.setFlame(i.spot, true); i.g = gauge(i.raw, i.ok, CFG.queima, i.spot > 1 ? at(i.x, 1.2, i.pz - 1.15) : at(i.x, .2, i.pz + (grill ? 1.75 : 1.35)), 22);
    const s = makeSteam(); s.obj.position.set(i.x, deep(i.id) ? 1.1 : .5, i.pz - .1); stage.add(s.obj); puffs.add(s); i.puff = s; i.st = 'cook'; ask();
  }
  async function take(i: Item) {
    i.st = 'out'; did('take'); const v = val(i), id = i.id as FoodId; puffs.delete(i.puff!); dispose(i.puff!.obj); i.g!.rm(); if (i.pot) dispose(i.pot);
    if (v > 1.35) { say('Ih, queimou!'); void wait(.4).then(() => { const s = makeSmoke(); s.obj.position.set(outAt(i.z)[0], .5, outAt(i.z)[1]); stage.add(s.obj); puffs.add(s); }); } else if (v < .9) say('Hum, ainda está cru!'); else { say('No ponto!'); sfx.coin(); }
    await fly(i.o, [outAt(i.z)[0], .08, outAt(i.z)[1]], id === 'fish' || id === 'steak' ? .72 : id === 'burger' || id === 'hotdog' ? MEAT : id === 'fries' ? 1 : .95, .3, .4); sfx.dish(); i.st = 'done'; done.push({ id, v }); if (done.length === ids.length) fin();
  }
  /** Tirou da panela: o fogo apaga e o ponto para de andar. O arroz já sai na tigela. */
  function lift(i: Item) {
    i.st = 'held'; sfx.pop(); if (i.id === 'fries') fry!.oil.still(); else if (onGrill(i.id)) sizzle!.still(); if (!its.some(o => o.st === 'cook' && inPot(o.id) === inPot(i.id))) stopLoop(inPot(i.id) ? 'boil' : 'fry'); /* o outro continua chiando */ stove.setFlame(i.spot, false); i.puff!.obj.visible = false;
    if (inPot(i.id)) { i.pot = i.o; i.pot.visible = false; i.o = i.id === 'pasta' ? makePasta(val(i)) : makeFood(i.id === 'beans' ? 'beans' : 'rice', val(i)).obj; i.o.position.set(i.x, .8, i.pz); if (i.id === 'pasta') { const o = i.o, N = PASTA_IN_POT.scale; o.position.y = POT + PASTA_IN_POT.y; o.scale.set(...N); void tween(.25, k => { if (i.st === 'held') o.scale.set(mix(N[0], 1, k), mix(N[1], 1, k), mix(N[2], 1, k)); }); } stage.add(i.o); }
  }
  /** Duas panelas livres: vale aquela em que ela soltou, e a outra comida fica com a que sobrou. */
  function swap(i: Item, x: number, z: number) {
    const o = its.find(o => o !== i && inPot(o.id) && o.st === 'raw'); if (!o || Math.hypot(x - o.x, z - o.pz) > 1.3 || Math.hypot(x - i.x, z - i.pz) < Math.hypot(x - o.x, z - o.pz)) return;
    [i.spot, o.spot] = [o.spot, i.spot]; for (const q of [i, o]) { q.x = bx(q.spot); q.pz = bz(q.spot); }
  }
  /** Soltou em cima da panela (ou só tocou): volta a cozinhar. */
  async function lower(i: Item, tap: boolean) {
    await fly(i.o, [i.x, inPot(i.id) ? .8 : i.id === 'fries' ? FRY + BASKET : onGrill(i.id) ? GRIDDLE.y : PAN, i.pz], undefined, .22, tap ? .6 : .1); if (i.pot) { dispose(i.o); i.o = i.pot; i.pot = undefined; i.o.visible = true; }
    i.puff!.obj.visible = true; stove.setFlame(i.spot, true); loop(inPot(i.id) ? 'boil' : 'fry'); i.st = 'cook'; if (tap) teach('take');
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
      if (i.id === 'fries') i.o.position.y = FRY + BASKET + Math.sin(T * 9) * .008; else if (!inPot(i.id)) i.o.position.x = i.x + Math.sin(T * 31) * .006;
    }
  });
  let drag: Item | null = null, held: Item | null = null, off = [0, 0];
  S.handlers.stove = {
    down(x, y) {
      const q = local(x, y, .4), hot = its.filter(i => i.st === 'cook' && i.t > 1), away = (i: Item) => { const h = deep(i.id) ? local(x, y, .85) : q; return Math.hypot(h[0] - i.x, h[2] - i.pz); }; // a mais perto do dedo, contando a altura da panela
      const c = hot.find(i => i.g!.hit(x, y)) ?? hot.filter(i => away(i) < 1.4).sort((a, b) => away(a) - away(b))[0]; if (c) { held = c; off = [x, y]; return lift(c); }
      let b: Item | null = null, m = 1.1; for (const i of its) if (i.st === 'raw') { const d = Math.hypot(q[0] - i.home[0], q[2] - i.home[2]); if (d < m) { m = d; b = i; } }
      if (b) { drag = b; b.st = 'drag'; off = [x, y]; sfx.tap(); }
    },
    move(x, y) { if (held) { const q = local(x, y, 1); held.o.position.set(q[0], 1, q[2]); return; } if (!drag) return; const q = local(x, y, .8); drag.o.position.set(q[0], .8, q[2]); },
    up(x, y) {
      if (held) { const i = held, q = local(x, y, 1), tap = Math.hypot(x - off[0], y - off[1]) < 14; held = null; if (tap || Math.hypot(q[0] - i.x, q[2] - i.pz) < 1.25) void lower(i, tap); else void take(i); return; }
      if (!drag) return; const i = drag, q = local(x, y, .8); if (inPot(i.id)) swap(i, q[0], q[2]); const go = Math.hypot(x - off[0], y - off[1]) < 14 || Math.hypot(q[0] - i.x, q[2] - i.pz) < 1.7; drag = null;
      if (go && (!inPot(i.id) || wet)) return void start(i);
      if (go) { sfx.nope(); wiggle = 1; teach('water'); say('Primeiro a água!'); } i.st = 'raw'; void fly(i.o, i.home, undefined, .3, .3); // arroz ou macarrão sem água: volta, e a jarra balança
    },
  };
  await end; S.hint = null; S.mode = 'busy'; await wait(.7); stop(); return done;
}
