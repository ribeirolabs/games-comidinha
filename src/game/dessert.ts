import type * as THREE from 'three';
import { onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { ballAt, JUG_LIP, makeBall, makeCup, makeScooper, makeSweet, makeTopping, makeTub } from '../models/icecream';
import { makeBell, makePlate, makeRing } from '../models/props';
import { FLAVORS, SWEETS, type FlavorId, type FoodId, type SweetId } from '../models/types';
import { side, side3 } from './tall';
import { sfx } from './audio';
import { CFG } from './config';
import { at, fly, local, nextStage } from './kitchen';
import { did, hintNow, S, say, teach, type Cooked } from './state';

/** Tamanho da taça na bancada e no prato. */
export const CUP = 1.5;
type Src = { o: THREE.Object3D; home: Vec3; on: boolean } & ({ kind: 'tub'; id: FlavorId; dig(k: number): void } | { kind: 'sweet'; id: SweetId });
/** calda e granulado: inclinação de quem derrama e onde fica o bico, no espaço dele */
const POUR = { syrup: { tip: 1.2, lip: JUG_LIP }, sprinkles: { tip: 2.1, lip: [0, .66, 0] } } as const, TOP = 1.6;
const PZ = .1, Y0 = .14, ZT = [-1.35, .25, 1.9], ZS = [-1.85, -.65, .55];

/** Sobremesa: arrasta do pote para a taça e a bola vem na colher; depois a cobertura. O que não está no pedido balança e volta. */
export async function dessertStage(want: FoodId[]): Promise<Cooked[]> {
  const flavors = want.filter((i): i is FlavorId => (FLAVORS as FoodId[]).includes(i)), sweets = want.filter((i): i is SweetId => (SWEETS as FoodId[]).includes(i));
  let stage!: THREE.Group, fin!: () => void, balls = 0; const end = new Promise<void>(r => fin = r), src: Src[] = [], bell = makeBell(), halo = makeRing(1.6), scoop = makeScooper(), BELL = side(3.35, 2.05);
  await nextStage({ w: 9.6, h: 6, z: -.55 }, g => {
    stage = g; const p = makePlate(1.4), c = makeCup(); p.position.set(0, 0, PZ); c.position.set(0, Y0, PZ); c.scale.setScalar(CUP); halo.position.set(0, .02, PZ); halo.visible = scoop.visible = false; scoop.scale.setScalar(CUP); g.add(p, c, halo, scoop);
    FLAVORS.forEach((id, i) => { const t = makeTub(id), home = side3(-3.35, 0, ZT[i]); t.obj.position.set(...home); g.add(t.obj); src.push({ kind: 'tub', id, o: t.obj, home, on: false, dig: t.dig }); });
    SWEETS.forEach((id, i) => { const o = makeSweet(id), home = side3(3.35, 0, ZS[i]); o.position.set(...home); g.add(o); src.push({ kind: 'sweet', id, o, home, on: false }); });
    bell.obj.position.set(BELL[0], 0, BELL[1]); g.add(bell.obj);
  });
  const wanted = (s: Src) => want.includes(s.id), next = () => src.find(s => !s.on && wanted(s)), ready = () => !next(), full = () => balls >= flavors.length;
  S.mode = 'plate'; say('Vamos fazer um sorvete!'); hintNow();
  S.hint = () => { const n = next(), w = flavors.length > 1 ? 1 : .6; if (n && pours(n)) return { k: 'pour', a: project(at(n.home[0], .5, n.home[2])), via: project(at(w, TOP, PZ)), b: project(at(-w, TOP, PZ)) }; return n ? { k: 'dessert', a: project(at(n.home[0], .5, n.home[2])), b: project(at(0, 1, PZ)) } : { k: 'bell', a: project(at(BELL[0], .5, BELL[1])) }; };

  // calda e granulado: ela segura o vidrinho virado e passa por cima; cai onde o dedo anda
  const tops = sweets.filter(i => i !== 'cherry').map(id => ({ id, t: null as ReturnType<typeof makeTopping> | null, amt: 0 })), topOf = (s: Src) => tops.find(z => z.id === s.id), pours = (s: Src) => full() && !!topOf(s), pos: Vec3 = [0, 0, 0], aim: Vec3 = [0, 0, 0]; let over = false, turn = 0, tick = 0, still = 0, topNoz = 1.8;
  const addTop = (id: SweetId) => { const t = makeTopping(id, flavors.length); t.obj.position.set(0, Y0, PZ); t.obj.scale.setScalar(CUP); t.setTime(0); topNoz = t.nozzle; stage.add(t.obj); return t; };
  let drag: Src | null = null, ball: THREE.Object3D | null = null;
  const shake = async (s: Src) => { sfx.nope(); teach('dessert'); await tween(.4, k => { s.o.rotation.z = Math.sin(k * Math.PI * 4) * .14; }); s.o.rotation.z = 0; };
  /** a colher passa no pote e sai com a bola */
  const dig = (s: Src & { kind: 'tub' }) => { const b: THREE.Object3D = ball = makeBall(s.id); b.scale.setScalar(.01); stage.add(b); scoop.visible = true; sfx.scoop(); void tween(.35, k => { s.dig(k); b.scale.setScalar(Math.max(.01, k * CUP)); }); };
  /** desiste: a bola volta para o pote */
  const undo = async (s: Src & { kind: 'tub' }) => { const b = ball!; ball = null; await Promise.all([fly(b, [s.home[0], .4, s.home[2]], .01, .3, .3), fly(scoop, [s.home[0], .5, s.home[2]], undefined, .3, .3), tween(.3, k => s.dig(1 - k))]); b.removeFromParent(); scoop.visible = false; };
  async function place(s: Src) {
    S.mode = 'busy';
    if (s.kind === 'tub') {
      if (!wanted(s) || s.on) { await undo(s); await shake(s); S.mode = 'plate'; return; }
      balls++; const p = ballAt(flavors.indexOf(s.id as FlavorId), flavors.length), to: Vec3 = [p[0] * CUP, Y0 + p[1] * CUP, PZ + p[2] * CUP], b = ball!; ball = null; s.on = true; did('dessert');
      await Promise.all([fly(b, to, CUP, .35, .5), fly(scoop, [to[0], to[1] + .15, to[2]], undefined, .35, .5)]); sfx.plop(); void fly(scoop, [2.5, 3.5, -3], undefined, .35, .3).then(() => { scoop.visible = false; });
      await tween(.22, k => { const q = Math.sin(k * Math.PI) * .1; b.scale.set(CUP * (1 + q), CUP * (1 - q), CUP * (1 + q)); });
    } else {
      if (!wanted(s) || s.on || !full()) { const early = wanted(s) && !s.on; await fly(s.o, s.home, undefined, .3, .3); await shake(early ? next()! : s); S.mode = 'plate'; return; }
      s.on = true; did('dessert'); const top = addTop(s.id), o = s.o;
      await fly(o, [.75, 2.7, PZ], undefined, .35, .3); await tween(.9, k => { o.rotation.z = 1.2 * Math.min(1, k * 4); top.setTime(k); }, k => k); sfx.plop(); // a cereja
      await Promise.all([fly(o, s.home, undefined, .4, .5), tween(.35, k => { o.rotation.z = 1.2 * (1 - k); })]);
    }
    S.mode = 'plate'; if (ready()) { sfx.plim(); say('Agora toca o sino!'); } hintNow();
  }
  /** solta: o que caiu fica, e nada se completa. Com quase tudo está pronto; senão ela pega de novo e continua */
  async function endPour(s: Src) {
    const z = topOf(s)!, a = turn, o = s.o; S.mode = 'busy'; over = false; const enough = z.amt >= CFG.calda.basta; if (enough) { s.on = true; did('pour'); }
    await Promise.all([fly(o, s.home, undefined, .4, .5), tween(.35, k => { o.rotation.z = POUR[z.id as 'syrup'].tip * a * (1 - k); })]); turn = 0; o.rotation.z = 0;
    if (!enough) teach('pour'); S.mode = 'plate'; if (ready()) { sfx.plim(); say('Agora toca o sino!'); } hintNow();
  }
  const stop = onTick(dt => { if (S.mode === 'plate') bell.obj.scale.setScalar(ready() ? 1 + Math.abs(Math.sin(T * 5)) * .1 : 1); halo.visible = !!drag;
    if (!drag || !pours(drag)) return; const o = drag.o, z = topOf(drag)!, e = 1 - Math.exp(-dt * 18); turn += ((over ? 1 : 0) - turn) * e; o.rotation.z = POUR[z.id as 'syrup'].tip * turn;
    o.position.set(o.position.x + (aim[0] - o.position.x) * e, o.position.y + (aim[1] - o.position.y) * e, o.position.z + (aim[2] - o.position.z) * e);
    if (over && turn > .8) { z.t ??= addTop(z.id); const a = z.t.paint(pos[0] / CUP, (pos[2] - PZ) / CUP, dt); still = a > z.amt ? 0 : still + dt; z.amt = a; if (T - tick > .22) { tick = T; if (z.id === 'syrup') sfx.squeeze(); else sfx.grains(); } if (z.amt > .97 || z.amt >= CFG.calda.basta && still > CFG.calda.espera) { const d = drag; drag = null; void endPour(d); } }
  });
  S.handlers.plate = {
    down(x, y) {
      const q = local(x, y, .3); if (Math.hypot(q[0] - BELL[0], q[2] - BELL[1]) < .85) { if (ready()) { S.mode = 'busy'; fin(); } else { sfx.bell(); hintNow(); } return; }
      let m = 1.05; drag = null; for (const s of src) { if (s.on) continue; const h = local(x, y, .5), d = Math.hypot(h[0] - s.home[0], h[2] - s.home[2]); if (d < m) { m = d; drag = s; } }
      if (!drag) return; if (drag.kind === 'tub') { dig(drag); this.move!(x, y); } else { sfx.tap(); over = false; turn = still = 0; aim[0] = drag.home[0]; aim[1] = .4; aim[2] = drag.home[2]; }
    },
    move(x, y) {
      if (drag && pours(drag)) { const e = local(x, y, TOP), q = local(x, y, 1); over = Math.hypot(e[0], e[2] - PZ) < 1.75; pos[0] = e[0]; pos[2] = e[2]; const { tip, lip } = POUR[topOf(drag)!.id as 'syrup'], c = Math.cos(tip), n = Math.sin(tip); aim[0] = over ? e[0] - (lip[0] * c - lip[1] * n) : q[0]; aim[1] = over ? Y0 + topNoz * CUP - (lip[0] * n + lip[1] * c) : 1; aim[2] = over ? e[2] : q[2]; return; }
      if (!drag) return; const q = local(x, y, 1), o = drag.kind === 'tub' ? ball! : drag.o; o.position.set(q[0], 1, q[2]); if (drag.kind === 'tub') scoop.position.set(q[0], 1.1, q[2]); },
    up(x, y) { if (!drag) return; const s = drag, q = local(x, y, 1), tap = Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14; drag = null; if (pours(s)) return void endPour(s); if (!tap && Math.hypot(q[0], q[2] - PZ) > 2.1) { if (s.kind === 'tub') { S.mode = 'busy'; void undo(s).then(() => { S.mode = 'plate'; }); } else void fly(s.o, s.home, undefined, .3, .3); return; } void place(s); },
  };
  await end; did('bell'); S.hint = null; sfx.bell(); await tween(.3, k => bell.press(Math.sin(k * Math.PI))); await wait(.5); stop();
  return want.map(id => ({ id, v: 1, sauce: tops.find(z => z.id === id)?.t?.got() }));
}
