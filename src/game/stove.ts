import type * as THREE from 'three';
import { onTick, project, T, tween, wait } from '../core/engine';
import { dispose, mix } from '../core/util';
import { makeFood, makePotRice, makeRawEgg, makeRiceBowlRaw } from '../models/foods';
import { makePan, makePlate, makePot, makeSmoke, makeSteam, makeStove } from '../models/props';
import type { FoodId, Puff } from '../models/types';
import { loop, sfx, stopLoop } from './audio';
import { CFG } from './config';
import { at, fly, local, nextStage } from './kitchen';
import { hintNow, S, say, type Cooked } from './state';
import { gauge, type Gauge } from './ui';

interface Item { id: FoodId; o: THREE.Object3D; home: [number, number, number]; x: number; z: number; st: 'raw' | 'drag' | 'fly' | 'cook' | 'out' | 'done'; t: number; raw: number; ok: number; s0: number; set?: (v: number) => void; g?: Gauge; puff?: Puff; late?: boolean }
export const STOVE_Y = .2, PZ = .1;
/** Fogão: leva a comida para a panela, espera o verde e toca para tirar. */
export async function stoveStage(ids: FoodId[]): Promise<Cooked[]> {
  let fin!: () => void, stage!: THREE.Group; const end = new Promise<void>(r => fin = r), its: Item[] = [], done: Cooked[] = [], puffs = new Set<Puff>();
  const rice = ids.includes('rice'), main = ids.find(i => i !== 'rice'), panX = rice ? -.95 : .1, potX = main ? 1.95 : .1;
  const two = rice && !!main, IN_X = two ? -3.6 : -3.1, OUT_X = two ? 4.45 : 3.3, stoveX = two ? .5 : .1, stove = makeStove(two ? 5.9 : 3.9, two ? [panX - stoveX, potX - stoveX] : [0]);
  const plateAt = (x: number, z: number) => { const p = makePlate(.95); p.position.set(x, 0, z); return p; };
  await nextStage(two ? { w: 10.6, h: 6.2, x: .4, z: -.35 } : { w: 8.8, h: 5.6, x: .1, z: -.15 }, g => {
    stage = g; stove.obj.position.set(stoveX, 0, PZ); g.add(stove.obj);
    if (main) { const p = makePan(); p.position.set(panX, STOVE_Y, PZ); g.add(p); }
    if (rice) { const p = makePot(); p.position.set(potX, STOVE_Y, PZ); g.add(p); }
    ids.forEach((id, i) => {
      const z = ids.length > 1 ? -.95 + i * 1.9 : .3; g.add(plateAt(IN_X, z), plateAt(OUT_X, z)); let o: THREE.Object3D, set: Item['set'];
      if (id === 'rice') o = makeRiceBowlRaw(); else if (id === 'egg') o = makeRawEgg(); else { const f = makeFood('fish', 0); f.fish!.setGaps([.05, .05, .05, .05]); f.obj.scale.setScalar(.78); o = f.obj; set = v => f.setDone(v); }
      o.position.set(IN_X, .08, z); g.add(o); const c = CFG.ponto[id];
      its.push({ id, o, home: [IN_X, .08, z], x: id === 'rice' ? potX : panX, z, st: 'raw', t: 0, raw: c.raw, ok: Math.max(CFG.okMin, c.ok - S.served * CFG.aperto), s0: o.scale.x, set });
    });
  });
  S.its = its;
  const val = (i: Item) => i.t < i.raw ? i.t / i.raw * .85 : i.t < i.raw + i.ok ? mix(.95, 1.1, (i.t - i.raw) / i.ok) : Math.min(2, 1.45 + (i.t - i.raw - i.ok) / CFG.queima * .6);
  const ask = () => { const r = its.find(i => i.st === 'raw'); if (r) say({ rice: 'Coloca o arroz na panela!', egg: 'Coloca o ovo na frigideira!', fish: 'Coloca o peixe na frigideira!' }[r.id as 'rice' | 'egg' | 'fish']); };
  const hint = () => {
    const k = its.find(i => i.st === 'cook' && i.t >= i.raw); if (k) return { a: project(at(k.x + .25, k.id === 'rice' ? 1 : .6, PZ - .1)), rot: -62 }; // mão vem do lado: não cobre a barra
    const r = its.find(i => i.st === 'raw'); return r ? { a: project(at(r.home[0], .4, r.home[2])), b: project(at(r.x, .6, PZ)) } : null;
  };
  S.mode = 'stove'; ask(); hintNow(); S.hint = hint;

  async function start(i: Item) {
    i.st = 'fly'; await fly(i.o, [i.x, i.id === 'rice' ? 1.7 : .34, PZ], i.id === 'fish' ? .86 : i.s0, .35, .6);
    if (i.id === 'rice') { await tween(.3, k => { i.o.rotation.z = -1.9 * k; }); dispose(i.o); const r = makePotRice(); r.setDone(0); i.o = r.obj; i.set = r.setDone; i.o.position.set(i.x, STOVE_Y + .03, PZ); stage.add(i.o); loop('boil'); }
    else {
      if (i.id === 'egg') { sfx.crack(); dispose(i.o); const e = makeFood('egg', 0); i.o = e.obj; i.set = v => e.setDone(v); i.o.position.set(i.x, STOVE_Y + .12, PZ); stage.add(i.o); }
      else i.o.position.y = STOVE_Y + .12;
      loop('fry');
    }
    sfx.plop(); stove.setFlame(i.x - stoveX, true);
    i.g = gauge(i.raw, i.ok, CFG.queima, at(i.x, .2, i.id === 'rice' ? 1.35 : 1.5), two ? 24 : 32);
    const s = makeSteam(); s.obj.position.set(i.x, i.id === 'rice' ? 1.1 : .5, PZ - .1); stage.add(s.obj); puffs.add(s); i.puff = s; i.st = 'cook'; ask();
  }
  async function take(i: Item) {
    i.st = 'out'; const v = val(i); sfx.pop(); stopLoop(i.id === 'rice' ? 'boil' : 'fry'); stove.setFlame(i.x - stoveX, false);
    puffs.delete(i.puff!); dispose(i.puff!.obj); i.g!.rm();
    if (i.id === 'rice') { dispose(i.o); i.o = makeFood('rice', v).obj; i.o.position.set(i.x, .8, PZ); stage.add(i.o); }
    if (v > 1.35) { say('Ih, queimou!'); void wait(.4).then(() => { const s = makeSmoke(); s.obj.position.set(OUT_X, .5, i.z); stage.add(s.obj); puffs.add(s); }); } else if (v < .9) say('Hum, ainda está cru!'); else { say('No ponto!'); sfx.coin(); }
    await fly(i.o, [OUT_X, .08, i.z], i.id === 'fish' ? .72 : .95, .5, 1.4); sfx.dish(); i.st = 'done'; done.push({ id: i.id, v }); if (done.length === its.length) fin();
  }
  const stop = onTick(dt => {
    for (const p of puffs) p.update(dt, T);
    for (const i of its) {
      if (i.st !== 'cook') continue; const a = i.t; i.t += dt; i.set!(val(i)); i.g!.set(i.t);
      if (a < i.raw && i.t >= i.raw) { sfx.plim(); S.idle = S.served < 2 ? 1e3 : 0; }
      if (!i.late && i.t >= i.raw + i.ok) {
        const old = i.puff!, s = makeSmoke(); i.late = true; sfx.burn(); puffs.delete(old); dispose(old.obj);
        s.obj.position.copy(old.obj.position); stage.add(s.obj); i.puff = s; puffs.add(s);
      }
      if (i.id !== 'rice') i.o.position.x = i.x + Math.sin(T * 31) * .006;
    }
  });
  let drag: Item | null = null, off = [0, 0];
  S.handlers.stove = {
    down(x, y) {
      const q = local(x, y, .4);
      for (const i of its) if (i.st === 'cook' && i.t > 1 && (Math.hypot(q[0] - i.x, q[2] - PZ) < 1.45 || i.g!.hit(x, y))) return void take(i);
      let b: Item | null = null, m = 1.35; for (const i of its) if (i.st === 'raw') { const d = Math.hypot(q[0] - i.home[0], q[2] - i.home[2]); if (d < m) { m = d; b = i; } }
      if (b) { drag = b; b.st = 'drag'; off = [x, y]; sfx.tap(); }
    },
    move(x, y) { if (!drag) return; const q = local(x, y, .8); drag.o.position.set(q[0], .8, q[2]); },
    up(x, y) {
      if (!drag) return; const i = drag, q = local(x, y, .8); drag = null;
      if (Math.hypot(x - off[0], y - off[1]) < 14 || Math.hypot(q[0] - i.x, q[2] - PZ) < 1.7) void start(i); else { i.st = 'raw'; void fly(i.o, i.home, undefined, .25, .2); }
    },
  };
  await end; S.hint = null; S.mode = 'busy'; await wait(.7); stop(); return done;
}
