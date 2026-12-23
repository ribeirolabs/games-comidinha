import * as THREE from 'three';
import { onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { makeBell, makePlate, makeRing, makeSmoke } from '../models/props';
import { isSauce, makeBottle, makePart, makeSquirt, MAYO_H, SAUSAGE_Y } from '../models/snack';
import type { ExtraId, Puff, SnackId } from '../models/types';
import { side, side3, tall } from './tall';
import { sfx } from './audio';
import { CFG } from './config';
import { makeFries, makeFryBox } from '../models/fries';
import { boxAt, snackAt } from './food';
import { basketOf, BOX } from './fries';
import { at, fly, local, nextStage } from './kitchen';
import { did, hintNow, S, say, teach, type Cooked } from './state';
import { MEAT, outOf } from './stove';

type Id = 'meat' | ExtraId | 'fries' | 'top';
interface Src { id: Id; o: THREE.Object3D; home: Vec3; h: number; on: boolean; fit?: (k: number) => void }
const DZ = .1;

/** Montagem do lanche: a carne primeiro, depois o que está no pedido. O hambúrguer fecha com o pão de cima, e a maionese vai no de baixo, antes ou depois da carne. O que não está no pedido balança e volta. `fries` = ponto da batata, se veio no pedido: vai da cesta para a caixinha, a qualquer hora. */
export async function snackStage(kind: SnackId, v: number, want: ExtraId[], fries?: number): Promise<Cooked[]> {
  const [CX, cz, SNACK] = snackAt(kind, fries != null), PZ = DZ + cz, [BX, bz] = boxAt(kind), BZ = DZ + bz, card = makeFryBox(), basket = fries != null ? basketOf(makeFries(fries)) : null; // lugar do lanche e da caixinha no prato
  let fin!: () => void, stage!: THREE.Group; const end = new Promise<void>(r => fin = r), src: Src[] = [], puffs: Puff[] = [], bell = makeBell(), halo = makeRing(1.98), burger = kind === 'burger', base = makePart(burger ? 'bunBottom' : 'hotbun'), BELL = side(3.35, 1.75);
  let pile = .13 + base.h * SNACK;
  await nextStage({ w: 9.6, h: 6, z: -.1, juice: [-1.95, -1.5] }, g => {
    stage = g; const p = makePlate(1.8); p.position.set(0, 0, DZ); halo.position.set(0, .02, DZ); halo.visible = false; base.obj.position.set(CX, .13, PZ); base.obj.scale.setScalar(SNACK); g.add(p, halo, base.obj);
    const add = (id: Id, o: THREE.Object3D, x: number, z: number, h: number, dish = .95, fit?: Src['fit']) => { const home = side3(x, dish ? .08 : 0, z); if (dish) { const q = makePlate(dish); q.position.set(home[0], 0, home[2]); g.add(q); } o.position.set(...home); g.add(o); src.push({ id, o, home, h, on: false, fit }); };
    const addFries = (x: number, z: number) => { if (!basket) return; basket.obj.scale.setScalar(.88); add('fries', basket.obj, x, z, 0, .86); card.position.set(BX, .13, BZ); card.scale.setScalar(BOX); g.add(card); if (fries! > 1.35) { const s = makeSmoke(); s.obj.position.y = .6; basket.obj.add(s.obj); puffs.push(s); } };
    const meat = makePart(burger ? 'patty' : 'sausage', v); meat.obj.scale.setScalar(MEAT);
    if (burger) {
      const list = (['cheese', 'lettuce', 'tomato', 'onion'] as const).filter(i => i[0] === 'c' || i[0] === 'l' || want.includes(i)); while (list.length > 3 && list.some(i => !want.includes(i))) list.splice(list.findIndex(i => !want.includes(i)), 1); // no máximo três louças, tirando antes o que não está no pedido
      const zs = list.length < 3 ? [-1.6, .2, 2] : [-1.95, ...list.map((_, i) => -1.95 + 3.99 * (i + 1) / list.length)], big = list.length < 3; meat.obj.scale.setScalar(big ? .72 : .56);
      add('meat', meat.obj, -3.35, zs[0], meat.h, big ? .84 : .63); list.forEach((id, i) => { const q = makePart(id); q.obj.scale.setScalar(big ? .66 : .52); add(id, q.obj, -3.35, zs[i + 1], q.h, big ? .84 : .63, q.fit); });
      addFries(3.4, -.15); const t = makePart('bunTop'); t.obj.scale.setScalar(basket ? .9 : .95); add('top', t.obj, 3.35, basket ? -2.1 : -.9, t.h, 0);
      add('mayo', makeBottle('mayo'), 2.05, -2.35, MAYO_H, 0); if (tall()) { const m = src.at(-1)!; m.home = [2.62, 0, -.9]; m.o.position.set(...m.home); } // em pé, ao lado do prato: a fileira de baixo já está cheia
      src.unshift(src.pop()!); // vai no pão de baixo: na dica, vem antes da carne
    } else { add('meat', meat.obj, -3.35, basket ? -.9 : .1, 0, 1.15); addFries(-3.35, 1.55); (['ketchup', 'mustard', 'mayo'] as const).forEach((id, i) => add(id, makeBottle(id), 2.32 + i * 1.06, -1.1, 0, 0)); if (want.includes('onion')) { const o = makePart('hotonion'); add('onion', o.obj, 3.35, .2, 0, .74, o.fit); } }
    if (v > 1.35) { const s = makeSmoke(); s.obj.position.y = .4; meat.obj.add(s.obj); puffs.push(s); }
    bell.obj.position.set(BELL[0], 0, BELL[1]); g.add(bell.obj);
  });
  const get = (id: Id) => src.find(s => s.id === id), first = get('meat')!, filled = () => first.on && want.every(i => get(i)!.on), ready = () => filled() && (get('top')?.on ?? true) && (get('fries')?.on ?? true);
  const next = () => src.find(s => !s.on && (s.id === 'meat' || s.id === 'fries' || (s.id === 'top' ? filled() : want.includes(s.id)))), fits = (s: Src) => s.id === 'meat' || s.id === 'fries' || (first.on && (s.id === 'top' ? filled() : want.includes(s.id)));
  for (const s of src) outOf['p:' + s.id] = () => [at(s.home[0], .4, s.home[2]), at(CX, .4, PZ)]; // para os testes
  S.mode = 'plate'; say(burger ? 'Vamos montar o hambúrguer!' : 'Vamos montar o cachorro-quente!'); hintNow();
  // ---- molho: ela segura a bisnaga de ponta-cabeça e o risco aparece aos poucos, conforme passa por cima. A ponta do molho persegue o dedo e a bisnaga vai com ela ----
  const sauces = (['ketchup', 'mustard', 'mayo'] as const).filter(i => want.includes(i)).map(id => { const q = makeSquirt(id, burger); q.obj.position.set(CX, .13 + (burger ? base.h * SNACK : 0), PZ); q.obj.scale.setScalar(SNACK); stage.add(q.obj); return { id, q, amt: 0 }; }), sauceOf = (s: Src) => sauces.find(z => z.id === s.id), L = .84 * SNACK, H = 1.5, tip: Vec3 = [0, 0, 0], aim: Vec3 = [0, 0, 0]; let over = false, wet = false, turn = 0, kNow = 0, tipK = 0, idle = 0, tick = 0;
  const tipAt = (k: number, z: (typeof sauces)[number]) => { z.q.at(k, tip); tip[0] = CX + tip[0] * SNACK; tip[1] = z.q.obj.position.y + .06 + tip[1] * SNACK; tip[2] = PZ + tip[2] * SNACK; };
  /** Maionese depois da carne: o que já está no pão vai um pouco para trás, ela passa a bisnaga no pão, e tudo volta para cima. */
  const stack: { o: THREE.Object3D; y: number }[] = []; let back = 0; const usable = (s: Src) => burger || first.on ? sauceOf(s) : undefined;
  S.hint = () => { const n = next(), z = n && sauceOf(n); if (n && z) { const [a, b] = z.q.gap(); return { k: 'squirt', a: project(at(n.home[0], .8, n.home[2])), via: project(at(CX + L * (b * 2 - 1), 1, PZ)), b: project(at(CX + L * (a * 2 - 1), 1, PZ)) }; } /* só o que falta */ return n ? { k: 'plate', a: project(at(n.home[0], .4, n.home[2])), b: n.id === 'fries' ? project(at(BX, .5, BZ)) : project(at(CX, .4, PZ)) } : { k: 'bell', a: project(at(BELL[0], .5, BELL[1])) }; };
  /** A cesta vira em cima da caixinha e os palitos caem em pé dentro dela. */
  async function boxUp(s: Src) {
    s.on = true; did('plate'); S.mode = 'busy'; const f = basket!.fries, o = f.obj, b = s.o; await fly(b, [BX, 1.35, BZ - .1], undefined, .3, .3); stage.attach(o); sfx.grains();
    const p = o.position.clone(), q = o.quaternion.clone(), k0 = o.scale.x, up = new THREE.Quaternion(); void tween(.4, k => { b.rotation.x = Math.sin(k * Math.PI / 2) * .7; }).then(() => tween(.3, k => { b.rotation.x = .7 * (1 - k); }));
    await tween(.7, k => { f.to('box', Math.min(1, k * 1.15)); const u = k * k; o.position.set(p.x + (BX - p.x) * k, p.y + (.13 - p.y) * u, p.z + (BZ - p.z) * k); o.quaternion.slerpQuaternions(q, up, k); o.scale.setScalar(k0 + (BOX - k0) * k); }, k => k);
    sfx.plop(); void fly(b, s.home, undefined, .35, .5); if (fries! > 1.35) puffs.at(-1)!.obj.position.set(0, 1, 0), o.add(puffs.at(-1)!.obj); await tween(.2, k => { card.scale.y = BOX * (1 - .08 * Math.sin(k * Math.PI)); });
    S.mode = 'plate'; if (ready()) { sfx.plim(); say('Agora toca o sino!'); } hintNow();
  }
  async function place(s: Src) {
    if (s.id === 'fries') return boxUp(s); s.on = true; did('plate'); S.mode = 'busy'; const y = burger ? pile : .13 + SAUSAGE_Y * SNACK; await fly(s.o, [CX, y, PZ], SNACK, .3, .5); if (burger) stack.push({ o: s.o, y }); if (s.fit) void tween(.2, s.fit); pile += s.h * SNACK; sfx.plop();
    if (s.id === 'top') await tween(.25, k => { s.o.scale.y = SNACK * (1 - .16 * Math.sin(k * Math.PI)); });
    S.mode = 'plate'; if (ready()) { sfx.plim(); say('Agora toca o sino!'); } hintNow();
  }
  /** solta a bisnaga: o que caiu fica, e nada se completa. Com quase tudo está pronto; senão ela pega de novo e continua */
  async function endSauce(s: Src) {
    const z = sauceOf(s)!, a = turn, o = s.o; S.mode = 'busy'; over = wet = false;
    const enough = z.amt >= CFG.bisnaga.basta; if (enough) { s.on = true; did('squirt'); }
    await Promise.all([fly(o, s.home, undefined, .4, .6), tween(.35, k => { o.rotation.x = Math.PI * a * (1 - k); })]); turn = 0; o.rotation.x = 0;
    if (!enough) teach('squirt'); S.mode = 'plate'; if (ready()) { sfx.plim(); say('Agora toca o sino!'); } hintNow();
  }
  async function refuse(s: Src) { sfx.nope(); teach('plate'); const o = s.o; S.mode = 'busy'; await fly(o, s.home, undefined, .3, .3); await tween(.4, k => { o.rotation.z = Math.sin(k * Math.PI * 4) * .16; }); o.rotation.z = 0; S.mode = 'plate'; }
  let drag: Src | null = null;
  const stop = onTick((dt, t) => { for (const p of puffs) p.update(dt, t); if (S.mode === 'plate') bell.obj.scale.setScalar(ready() ? 1 + Math.abs(Math.sin(T * 5)) * .1 : 1); halo.visible = !!drag;
    const z = drag ? usable(drag) : undefined;
    if (stack.length && (back > .001 || (burger && z))) { back += ((burger && z ? 1 : 0) - back) * (1 - Math.exp(-dt * 11)); if (back < .004 && !z) back = 0; for (const p of stack) p.o.position.set(CX, p.y + back * .5 + Math.sin(back * Math.PI) * .3, PZ - back * 2.15); }
    if (!z) return; // a bisnaga vira e segue o risco; o dedo manda só em até onde
    const o = drag!.o, e = 1 - Math.exp(-dt * (wet ? 40 : 20)); turn += ((over ? 1 : 0) - turn) * e; o.rotation.x = Math.PI * turn; if (over) { tipAt(tipK, z); aim[0] = tip[0]; aim[1] = tip[1] + H; aim[2] = tip[2]; }
    o.position.set(o.position.x + (aim[0] - o.position.x) * e, o.position.y + (aim[1] - o.position.y) * e, o.position.z + (aim[2] - o.position.z) * e);
    if (!over) { wet = false; return; } if (!wet) { wet = turn > .9 && Math.hypot(o.position.x - aim[0], o.position.z - aim[2]) < .25; idle = 0; return; } // só sai molho com a bisnaga já virada e no lugar
    if (burger && !z.amt) { pile += MAYO_H * SNACK; for (const p of stack) p.y += MAYO_H * SNACK; z.amt = 1e-4; }
    const u = dt / CFG.bisnaga.min / (burger ? 1.5 : 1), d = Math.max(-u, Math.min(u, kNow - tipK)); if (Math.abs(d) > .0005) { z.amt = z.q.paint(tipK, tipK + d); tipK += d; idle = 0; if (T - tick > .2) { tick = T; sfx.squeeze(); } } else idle += dt;
    if (z.amt > .97 || z.amt >= CFG.bisnaga.basta && idle > .7) { const d = drag!; drag = null; void endSauce(d); }
  });
  S.handlers.plate = {
    down(x, y) {
      const q = local(x, y, .3); if (Math.hypot(q[0] - BELL[0], q[2] - BELL[1]) < .95) { if (first.on && (!burger || get('top')!.on)) { S.mode = 'busy'; fin(); } else { sfx.bell(); hintNow(); } return; }
      let m = 1.05; drag = null; for (const s of src) { if (s.on) continue; const h = isSauce(s.id) ? local(x, y, .8) : q, d = Math.hypot(h[0] - s.home[0], h[2] - s.home[2]); if (d < m) { m = d; drag = s; } } if (drag) { sfx.tap(); aim[0] = drag.home[0]; aim[1] = .3; aim[2] = drag.home[2]; over = wet = false; turn = 0; }
    },
    move(x, y) {
      if (!drag) return; const q = local(x, y, .8), z = usable(drag);
      if (z) { const e = local(x, y, 1), k = ((e[0] - CX) / L + 1) / 2, f = over ? .9 : 0, was = over; over = Math.abs(e[0] - CX) < L + .4 + f && Math.abs(e[2] - PZ) < (burger ? 1.3 : 1) + f * .5; /* passar um pouco da ponta não tira a bisnaga do lugar */ kNow = Math.min(1, Math.max(0, k)); if (over && !was) tipK = kNow; /* o risco começa onde o dedo entrou */ aim[0] = q[0]; aim[1] = .8; aim[2] = q[2]; return; }
      drag.o.position.set(q[0], .8, q[2]); },
    up(x, y) { if (!drag) return; const s = drag, q = local(x, y, .8), tap = Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14; drag = null; if (usable(s)) return void endSauce(s); if (!tap && Math.hypot(q[0], q[2] - DZ) > 2.3) return void fly(s.o, s.home, undefined, .3, .3); void (fits(s) ? place(s) : refuse(s)); },
  };
  await end; did('bell'); S.hint = null; sfx.bell(); await tween(.3, k => bell.press(Math.sin(k * Math.PI))); await wait(.5); stop();
  return [{ id: kind, v }, ...(get('fries')?.on ? [{ id: 'fries' as const, v: fries! }] : []), ...want.filter(i => get(i)!.on || (sauces.find(z => z.id === i)?.amt ?? 0) > .25).map(id => ({ id, v: 1, sauce: sauces.find(z => z.id === id)?.q.sauce }))];
}
