import * as THREE from 'three';
import { onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { makeBell, makePlate, makeRing, makeSmoke } from '../models/props';
import { makeBottle, makePart, makeSquirt, SAUSAGE_Y, squirtAt } from '../models/snack';
import type { ExtraId, Puff, SnackId } from '../models/types';
import { sfx } from './audio';
import { CFG } from './config';
import { at, fly, local, nextStage } from './kitchen';
import { did, hintNow, S, say, teach, type Cooked } from './state';
import { MEAT } from './stove';

/** Tamanho do lanche no prato. */
export const SNACK = 1.2;
type Id = 'meat' | ExtraId | 'top';
interface Src { id: Id; o: THREE.Object3D; home: Vec3; h: number; on: boolean; fit?: (k: number) => void }
const BELL = [3.35, 1.75], PZ = .1;

/** Montagem do lanche: a carne primeiro, depois o que está no pedido. O hambúrguer fecha com o pão de cima. O que não está no pedido balança e volta. */
export async function snackStage(kind: SnackId, v: number, want: ExtraId[]): Promise<Cooked[]> {
  let fin!: () => void, stage!: THREE.Group; const end = new Promise<void>(r => fin = r), src: Src[] = [], puffs: Puff[] = [], bell = makeBell(), halo = makeRing(1.98), burger = kind === 'burger', base = makePart(burger ? 'bunBottom' : 'hotbun');
  let pile = .13 + base.h * SNACK;
  await nextStage({ w: 9.6, h: 6, z: -.1 }, g => {
    stage = g; const p = makePlate(1.8); p.position.set(0, 0, PZ); halo.position.set(0, .02, PZ); halo.visible = false; base.obj.position.set(0, .13, PZ); base.obj.scale.setScalar(SNACK); g.add(p, halo, base.obj);
    const add = (id: Id, o: THREE.Object3D, x: number, z: number, h: number, dish = .95, fit?: Src['fit']) => { const home: Vec3 = [x, dish ? .08 : 0, z]; if (dish) { const q = makePlate(dish); q.position.set(x, 0, z); g.add(q); } o.position.set(...home); g.add(o); src.push({ id, o, home, h, on: false, fit }); };
    const meat = makePart(burger ? 'patty' : 'sausage', v); meat.obj.scale.setScalar(MEAT);
    if (burger) {
      const list = ['cheese', 'lettuce', ...(want.includes('tomato') ? ['tomato'] : [])] as ('cheese' | 'lettuce' | 'tomato')[], zs = list.length > 2 ? [-1.95, -.62, .71, 2.04] : [-1.6, .2, 2], big = list.length < 3; meat.obj.scale.setScalar(big ? .72 : .56);
      add('meat', meat.obj, -3.35, zs[0], meat.h, big ? .84 : .63); list.forEach((id, i) => { const q = makePart(id); q.obj.scale.setScalar(big ? .66 : .52); add(id, q.obj, -3.35, zs[i + 1], q.h, big ? .84 : .63, q.fit); });
      const t = makePart('bunTop'); t.obj.scale.setScalar(.95); add('top', t.obj, 3.35, -.9, t.h, 0);
    } else { add('meat', meat.obj, -3.35, .1, 0, 1.15); (['ketchup', 'mustard'] as const).forEach((id, i) => add(id, makeBottle(id), 2.7 + i * 1.35, -1.1, 0, 0)); }
    if (v > 1.35) { const s = makeSmoke(); s.obj.position.y = .4; meat.obj.add(s.obj); puffs.push(s); }
    bell.obj.position.set(BELL[0], 0, BELL[1]); g.add(bell.obj);
  });
  const get = (id: Id) => src.find(s => s.id === id), filled = () => src[0].on && want.every(i => get(i)!.on), ready = () => filled() && (get('top')?.on ?? true);
  const next = () => src.find(s => !s.on && (s.id === 'meat' || (s.id === 'top' ? filled() : want.includes(s.id)))), fits = (s: Src) => s.id === 'meat' || (src[0].on && (s.id === 'top' ? filled() : want.includes(s.id)));
  S.mode = 'plate'; say(burger ? 'Vamos montar o hambúrguer!' : 'Vamos montar o cachorro-quente!'); hintNow();
  // ---- molho: ela segura a bisnaga de ponta-cabeça e o risco aparece conforme passa por cima ----
  const sauces = (['ketchup', 'mustard'] as const).filter(i => want.includes(i)).map(id => { const q = makeSquirt(id); q.obj.position.set(0, .13, PZ); q.obj.scale.setScalar(SNACK); if (!burger) stage.add(q.obj); return { id, q, amt: 0 }; }), sauceOf = (s: Src) => sauces.find(z => z.id === s.id), L = .84 * SNACK, H = 1.5, tip: Vec3 = [0, 0, 0], aim: Vec3 = [0, 0, 0]; let over = false, turn = 0, kNow = 0, kLast = 0, tick = 0;
  const tipAt = (k: number, id: 'ketchup' | 'mustard') => { squirtAt(k, id, tip); tip[0] *= SNACK; tip[1] = .19 + tip[1] * SNACK; tip[2] = PZ + tip[2] * SNACK; };
  S.hint = () => { const n = next(), z = n && sauceOf(n); if (n && z) return { k: 'squirt', a: project(at(n.home[0], .8, n.home[2])), via: project(at(L, 1, PZ)), b: project(at(-L, 1, PZ)) }; return n ? { k: 'plate', a: project(at(n.home[0], .4, n.home[2])), b: project(at(0, .4, PZ)) } : { k: 'bell', a: project(at(BELL[0], .5, BELL[1])) }; };
  async function place(s: Src) {
    s.on = true; did('plate'); S.mode = 'busy'; const y = burger ? pile : .13 + SAUSAGE_Y * SNACK; await fly(s.o, [0, y, PZ], SNACK, .3, .5); if (s.fit) void tween(.2, s.fit); pile += s.h * SNACK; sfx.plop();
    if (s.id === 'top') await tween(.25, k => { s.o.scale.y = SNACK * (1 - .16 * Math.sin(k * Math.PI)); });
    S.mode = 'plate'; if (ready()) { sfx.plim(); say('Agora toca o sino!'); } hintNow();
  }
  /** solta a bisnaga: se já passou bastante, o resto se completa; senão ela volta e o que caiu fica */
  async function endSauce(s: Src) {
    const z = sauceOf(s)!, a = turn, o = s.o; S.mode = 'busy'; if (over) z.amt = z.q.paint(kLast, kNow); over = false; // passada muito rápida também vale
    const enough = z.amt > CFG.risco; if (enough) { s.on = true; did('squirt'); }
    await Promise.all([fly(o, s.home, undefined, .4, .6), tween(.35, k => { o.rotation.x = Math.PI * a * (1 - k); }), enough ? tween(.35, k => { z.q.paint(0, k); }, k => k) : wait(0)]); turn = 0; o.rotation.x = 0;
    if (!enough) teach('squirt'); S.mode = 'plate'; if (ready()) { sfx.plim(); say('Agora toca o sino!'); } hintNow();
  }
  async function refuse(s: Src) { sfx.nope(); teach('plate'); const o = s.o; S.mode = 'busy'; await fly(o, s.home, undefined, .3, .3); await tween(.4, k => { o.rotation.z = Math.sin(k * Math.PI * 4) * .16; }); o.rotation.z = 0; S.mode = 'plate'; }
  let drag: Src | null = null;
  const stop = onTick((dt, t) => { for (const p of puffs) p.update(dt, t); if (S.mode === 'plate') bell.obj.scale.setScalar(ready() ? 1 + Math.abs(Math.sin(T * 5)) * .1 : 1); halo.visible = !!drag;
    const z = drag && src[0].on && sauceOf(drag); if (!z) return; // a bisnaga vira e segue o risco; o dedo manda só no quanto
    const o = drag!.o, e = 1 - Math.exp(-dt * 20); turn += ((over ? 1 : 0) - turn) * e; o.rotation.x = Math.PI * turn; if (over) { tipAt(kNow, z.id); aim[0] = tip[0]; aim[1] = tip[1] + H; aim[2] = tip[2]; }
    o.position.set(o.position.x + (aim[0] - o.position.x) * e, o.position.y + (aim[1] - o.position.y) * e, o.position.z + (aim[2] - o.position.z) * e);
    if (over && turn > .85 && Math.abs(kNow - kLast) > .004) { z.amt = z.q.paint(kLast, kNow); kLast = kNow; if (T - tick > .2) { tick = T; sfx.squeeze(); } if (z.amt > .97) { const d = drag!; drag = null; void endSauce(d); } }
  });
  S.handlers.plate = {
    down(x, y) {
      const q = local(x, y, .3); if (Math.hypot(q[0] - BELL[0], q[2] - BELL[1]) < .95) { if (src[0].on && (!burger || get('top')!.on)) { S.mode = 'busy'; fin(); } else { sfx.bell(); hintNow(); } return; }
      let m = 1.05; drag = null; for (const s of src) { if (s.on) continue; const h = s.id === 'ketchup' || s.id === 'mustard' ? local(x, y, .8) : q, d = Math.hypot(h[0] - s.home[0], h[2] - s.home[2]); if (d < m) { m = d; drag = s; } } if (drag) { sfx.tap(); aim[0] = drag.home[0]; aim[1] = .3; aim[2] = drag.home[2]; over = false; turn = 0; }
    },
    move(x, y) {
      if (!drag) return; const q = local(x, y, .8), z = src[0].on && sauceOf(drag);
      if (z) { const e = local(x, y, 1), k = (e[0] / L + 1) / 2, on = Math.abs(e[0]) < L + .4 && Math.abs(e[2] - PZ) < 1; kNow = Math.min(1, Math.max(0, k)); if (on && !over) kLast = kNow; over = on; aim[0] = q[0]; aim[1] = .8; aim[2] = q[2]; return; }
      drag.o.position.set(q[0], .8, q[2]); },
    up(x, y) { if (!drag) return; const s = drag, q = local(x, y, .8), tap = Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14; drag = null; if (src[0].on && sauceOf(s)) return void endSauce(s); if (!tap && Math.hypot(q[0], q[2] - PZ) > 2.3) return void fly(s.o, s.home, undefined, .3, .3); void (fits(s) ? place(s) : refuse(s)); },
  };
  await end; did('bell'); S.hint = null; sfx.bell(); await tween(.3, k => bell.press(Math.sin(k * Math.PI))); await wait(.5); stop();
  return [{ id: kind, v }, ...want.filter(i => get(i)!.on || (sauces.find(z => z.id === i)?.amt ?? 0) > .25).map(id => ({ id, v: 1 }))];
}
