import * as THREE from 'three';
import { back, onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { mix } from '../core/util';
import { makeCarbonara, NEST_IN_PAN, makeMixBowl, makePanMix, makePasta, makeSpoon, makeWhisk } from '../models/carbonara';
import { makeRawEgg } from '../models/foods';
import { makeCheeseBlock } from '../models/grater';
import { isWhite, makeMince, makeNoodles, SAUCE_Y } from '../models/noodles';
import { makeLadle, makeSauceBowl, makeWhiteBowl } from '../models/pizza';
import { EGG_CUES } from '../models/prep';
import { BLUE, makeBell, makePan, makePlate, makeRing, makeSmoke } from '../models/props';
import type { NoodleId, Puff } from '../models/types';
import { either, side, side3 } from './tall';
import { sfx } from './audio';
import { bench, type Tool } from './bench';
import { CFG } from './config';
import { served } from './food';
import { grate } from './grate';
import { at, fly, local, nextStage } from './kitchen';
import { did, hintNow, S, say, teach, type Cooked } from './state';

/** Macarrões. Carbonara: bater ovo com queijo, cozinhar o macarrão e o bacon (fogão), e juntar tudo na frigideira. Os outros: cozinhar (fogão), molho por cima com a concha e queijo ralado na hora. */
const PZ = .1, tapped = (x: number, y: number) => Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14;
const NEST = [[-.33, .12], [.33, .16], [0, -.36]];
interface Thing { o: THREE.Object3D; home: Vec3; done?: boolean; drop(): Promise<void> }

/** Leva as coisas até o meio, na ordem: a de depois volta e a da vez balança. Termina quando todas entraram. */
function bring(list: Thing[], X: number, R: number, halo: THREE.Object3D) {
  let held: Thing | null = null; const next = () => list.find(t => !t.done)!;
  return new Promise<void>(fin => {
    const ask = () => { S.mode = 'drop'; hintNow(); S.hint = () => { const n = next(); return n ? { k: 'drop', a: project(at(n.home[0], .4, n.home[2])), b: project(at(X, .5, PZ)) } : null; }; };
    S.handlers.drop = {
      down(x, y) { const q = local(x, y, .3); let m = 1.3; held = null; for (const t of list) { if (t.done) continue; const d = Math.hypot(q[0] - t.home[0], q[2] - t.home[2]); if (d < m) { m = d; held = t; } } if (held) sfx.tap(); },
      move(x, y) { if (!held) return; const q = local(x, y, .9); held.o.position.set(q[0], .9, q[2]); halo.visible = true; },
      async up(x, y) {
        halo.visible = false; if (!held) return; const t = held, n = next(), q = local(x, y, .9), go = tapped(x, y) || Math.hypot(q[0] - X, q[2] - PZ) < R + .6; held = null;
        if (go && t === n) { S.mode = 'busy'; S.hint = null; did('drop'); await t.drop(); t.done = true; if (next()) ask(); else fin(); return; }
        if (go) { sfx.nope(); teach('drop'); const r = n.o.rotation.z; void tween(.5, u => { n.o.rotation.z = r + Math.sin(u * Math.PI * 5) * .12; }); } void fly(t.o, t.home, undefined, .3, .3);
      },
    };
    ask();
  });
}

/** Mexer: um gesto só, com o dedo passeando dentro da tigela. O que já mexeu não se perde. */
async function stir(tool: THREE.Object3D, X: number, Y: number, R: number, set: (k: number) => void) {
  const to: Vec3 = [X + .25, Y, PZ]; let k = 0, on = false, last: Vec3 | null = null, tick = 0; tool.visible = true; tool.position.set(X + 2, 3.5, -2); await fly(tool, to, undefined, .4, .2); sfx.dish();
  const stop = onTick(dt => { const e = 1 - Math.exp(-dt * 24); tool.position.set(mix(tool.position.x, to[0], e), mix(tool.position.y, to[1] + (on ? 0 : .12 + Math.sin(T * 3) * .04), e), mix(tool.position.z, to[2], e)); });
  await new Promise<void>(fin => {
    const go = (x: number, y: number) => {
      const q = local(x, y, Y + .2), dx = q[0] - X, dz = q[2] - PZ, d = Math.max(1, Math.hypot(dx, dz) / R); to[0] = X + dx / d; to[2] = PZ + dz / d;
      if (last) { const m = Math.min(.6, Math.hypot(to[0] - last[0], to[2] - last[2])); k = Math.min(1, k + m / CFG.mexer); set(k); if (m > .03 && T - tick > .17) { tick = T; sfx.stir(); } } last = [...to];
      if (k >= 1 && S.mode === 'stir') { S.mode = 'busy'; did('stir'); fin(); }
    };
    S.handlers.stir = { down(x, y) { on = true; last = null; go(x, y); }, move(x, y) { if (on && S.mode === 'stir') go(x, y); }, up(x, y) { on = false; if (S.mode !== 'stir') return; if (tapped(x, y)) teach('stir'); else hintNow(); } };
    S.mode = 'stir'; hintNow(); S.hint = () => { const a = project(at(X, Y + .2, PZ)), b = project(at(X + R * .75, Y + .2, PZ)); return { k: 'stir', a, turn: b[0] - a[0] }; };
  });
  S.hint = null; sfx.plim(); stop(); await fly(tool, [X + 2, 3.5, -3], undefined, .4, .2); tool.visible = false;
}

/** Tigela: ovo, queijo ralado e batedor. */
export async function mixStage() {
  const bowl = makeMixBowl(), eggs = [0, 1, 2].map(makeRawEgg), tray = new THREE.Group(), cheese = makeCheeseBlock(), whisk = makeWhisk(), halo = makeRing(1.6), TRAY = side3(-3.2, 0, .1), CH = side3(3.2, .08, .1); let stage!: THREE.Group;
  await nextStage({ w: 9.4, h: 5.8, z: -.15 }, g => {
    eggs.forEach((e, i) => { e.scale.setScalar(.86); e.position.set(NEST[i][0], .08, NEST[i][1]); }); tray.add(makePlate(.95), ...eggs); tray.position.set(...TRAY); const dish = makePlate(.95); dish.position.set(CH[0], 0, CH[2]); cheese.obj.position.set(...CH); bowl.obj.position.set(0, 0, PZ); halo.position.set(0, .02, PZ); halo.visible = whisk.visible = false; stage = g; g.add(tray, dish, cheese.obj, bowl.obj, halo, whisk);
  });
  say('Vamos fazer macarrão! Primeiro os ovos!');
  await bring([
    { o: tray, home: TRAY, async drop() { // arrasta uma vez; os três quebram sozinhos, um atrás do outro
      await fly(tray, either<Vec3>([-2.75, .25, .1], [0, .25, 2.9]), undefined, .3, .2); const g = tray.parent!; eggs.forEach(e => g.attach(e));
      await Promise.all(eggs.map(async (e, i) => {
        await wait(i * 1.15); await fly(e, [0, 1.7, PZ], 1, .35, .3); e.visible = false; let c = 0; const cues: [number, () => void][] = [...EGG_CUES.knock.map((k): [number, () => void] => [k, sfx.knock]), [EGG_CUES.open, sfx.crack], [EGG_CUES.plop, sfx.plop]];
        await tween(1.8, k => { bowl.setEgg(k, i); while (c < cues.length && k >= cues[c][0]) cues[c++][1](); }, k => k);
      })); void fly(tray, TRAY, undefined, .3, .1);
    } },
  ], 0, 1.35, halo);
  await grate({ stage, block: cheese, home: CH, z: PZ, r: .7, floor: .25, y: 1.5, set: k => bowl.setCheese(k, false) });
  say('Mexe, mexe!'); await stir(whisk, 0, .22, .8, bowl.setMix); await wait(.4);
}

/** Frigideira: macarrão, creme, mexer, prato e sino. */
export async function joinStage(vPasta: number, vBacon: number): Promise<Cooked[]> {
  const PX = either(-.35, 0), [OX, OZ] = either([3.15, -.35], [-.7, 5.75]), IN = .12, BELL = side(3.15, 2.15), NEST_AT = side3(-3.6, .08, -1.05), BOWL_AT = side3(-3.6, 0, 1.35);
  const pan = makePan(), inPan = makePanMix(vPasta, vBacon), pasta = makePasta(vPasta), bowl = makeMixBowl(), spoon = makeSpoon(), bell = makeBell(), halo = makeRing(1.4), dish = makeCarbonara(vPasta, vBacon), puffs: Puff[] = [];
  bowl.setEgg(1); bowl.setCheese(1); bowl.setMix(1); const HOME: Vec3 = [PX, IN, PZ], S1 = .8;
  await nextStage({ w: 9.8, h: 6, z: -.05 }, g => {
    const p = makePlate(.95), out = makePlate(1.5); p.position.set(NEST_AT[0], 0, NEST_AT[2]); out.position.set(OX, 0, OZ); pan.position.set(PX, 0, PZ); inPan.obj.position.set(...HOME); pasta.position.set(...NEST_AT); bowl.obj.position.set(...BOWL_AT); bowl.obj.scale.setScalar(.66);
    halo.position.set(PX, .02, PZ); halo.visible = spoon.visible = dish.obj.visible = bell.obj.visible = false; dish.obj.scale.setScalar(S1); bell.obj.position.set(BELL[0], 0, BELL[1]); g.add(p, out, pan, inPan.obj, pasta, bowl.obj, spoon, bell.obj, halo, dish.obj);
    if (Math.max(vPasta, vBacon) > 1.35) { const s = makeSmoke(); s.obj.position.set(PX, .6, PZ); g.add(s.obj); puffs.push(s); }
  });
  const stop = onTick((dt, t) => { for (const p of puffs) p.update(dt, t); if (S.mode === 'bell') bell.obj.scale.setScalar(1 + Math.abs(Math.sin(T * 5)) * .1); });
  say('Junta o macarrão!');
  await bring([
    { o: pasta, home: NEST_AT, async drop() { await fly(pasta, [PX, 1.1, PZ], 1, .3, .3); pasta.visible = false; sfx.plop(); await tween(.4, inPan.setPasta); say('Agora o creme!'); } },
    { o: bowl.obj, home: BOWL_AT, async drop() {
      const o = bowl.obj; await fly(o, [PX - 1.13, IN + 1.8, PZ], undefined, .35, .3); sfx.cream(); await tween(1.2, k => { o.rotation.z = -Math.min(1, k * 2.2); bowl.setPour(k); inPan.setCream(k); }, k => k);
      await tween(.25, k => o.scale.setScalar(Math.max(.01, .66 * (1 - k)))); o.visible = false;
    } },
  ], PX, 1.12, halo);
  say('Mexe tudo!'); await stir(spoon, PX, IN + .1, .68, inPan.setMix);

  // ---- da frigideira para o prato, arrastando como nas panelas ----
  let held = false; await new Promise<void>(fin => {
    const o = dish.obj; S.handlers.plate = {
      down(x, y) { const q = local(x, y, .4); if (Math.hypot(q[0] - PX, q[2] - PZ) < 1.5) { held = true; inPan.obj.visible = false; o.visible = true; o.position.set(PX, IN, PZ); const N = NEST_IN_PAN; o.scale.set(...N); void tween(.25, k => o.scale.set(mix(N[0], S1, k), mix(N[1], S1, k), mix(N[2], S1, k))); sfx.pop(); } },
      move(x, y) { if (!held) return; const q = local(x, y, 1); o.position.set(q[0], 1, q[2]); },
      up(x, y) {
        if (!held) return; held = false; const q = local(x, y, 1), tap = tapped(x, y);
        if (tap || Math.hypot(q[0] - PX, q[2] - PZ) < 1.25) { if (tap) teach('take'); S.mode = 'busy'; void fly(o, HOME, undefined, .22, tap ? .6 : .1).then(() => { o.visible = false; inPan.obj.visible = true; S.mode = 'plate'; }); return; }
        S.mode = 'busy'; did('take'); void fly(o, [OX, .13, OZ], S1, .3, .4).then(() => { sfx.dish(); puffs.forEach(p => p.obj.position.set(OX, .7, OZ)); fin(); });
      },
    };
    S.mode = 'plate'; say('Coloca no prato!'); hintNow(); S.hint = () => ({ k: 'take', a: project(at(PX, .5, PZ)), b: project(at(OX, .3, OZ)) });
  });
  await ring(bell, BELL); stop(); return [{ id: 'carbonara', v: vPasta }, { id: 'bacon', v: vBacon }];
}
/** O sino aparece quando o prato está pronto; ela toca e acaba. */
async function ring(bell: ReturnType<typeof makeBell>, BELL: number[]) {
  S.hint = null; bell.obj.visible = true; sfx.pop(); await tween(.35, k => bell.obj.scale.setScalar(Math.max(.01, k)), back);
  await new Promise<void>(fin => {
    S.handlers.bell = { down(x, y) { const q = local(x, y, .3); if (Math.hypot(q[0] - BELL[0], q[2] - BELL[1]) < 1.1) { S.mode = 'busy'; fin(); } } };
    S.mode = 'bell'; say('Agora toca o sino!'); hintNow(); S.hint = () => ({ k: 'bell', a: project(at(BELL[0], .5, BELL[1])) });
  });
  did('bell'); S.hint = null; sfx.bell(); await tween(.3, k => bell.press(Math.sin(k * Math.PI))); await wait(.5);
}

/** Prato: o macarrão já chega nele. Molho com a concha, passando por cima; carne ou brócolis; queijo ralado na hora; sino. */
export async function noodleStage(id: NoodleId, vPasta: number, vMeat = 1): Promise<Cooked[]> {
  const Y = .13, dish = makeNoodles(id, vPasta, vMeat), white = isWhite(id), extra = id === 'meatpasta' ? 'mince' : id === 'brocpasta' ? 'broccoli' : null, ladle = makeLadle(white && 'white'), cheese = makeCheeseBlock(), bell = makeBell(), BELL = side(3.35, 1.95), puffs: Puff[] = [], tools: Tool[] = [];
  const LAD = side3(-3.35, .3, extra ? -.95 : .1), TOP = side3(-3.35, .08, 1.35), CH = side3(3.35, .08, -.35); let stage!: THREE.Group;
  await nextStage({ w: 9.6, h: 6, z: -.35 }, g => {
    stage = g; const p = makePlate(1.8, white ? BLUE : undefined), pot = white ? makeWhiteBowl() : makeSauceBowl(), small = makePlate(.95); p.position.set(0, 0, PZ); pot.position.set(LAD[0], 0, LAD[2]); ladle.position.set(...LAD); small.position.set(CH[0], 0, CH[2]); cheese.obj.position.set(...CH); dish.obj.position.set(0, Y, PZ); bell.obj.visible = false; bell.obj.position.set(BELL[0], 0, BELL[1]); g.add(p, pot, ladle, small, cheese.obj, dish.obj, bell.obj);
    tools.push({ o: ladle, home: LAD, on: false, want: true, kind: 'pour', k: 'pour', say: 'Agora o molho!', pour: { tip: .75, lip: [-.34, .24, 0], y: Y + SAUCE_Y, wide: true, paint: dish.paint, got: dish.got, sound: sfx.spread } });
    if (extra) {
      const q = makePlate(.95), o = extra === 'mince' ? makeMince(vMeat).obj : served('broccoli').obj; q.position.set(TOP[0], 0, TOP[2]); o.position.set(...TOP); o.scale.setScalar(.9); g.add(q, o);
      tools.push({ o, home: TOP, on: false, want: true, kind: 'drop', k: 'drop', say: extra === 'mince' ? 'Agora a carne!' : 'Agora o brócolis!', async drop() { await fly(o, [0, 1.95, PZ], .8, .3, .3); o.visible = false; await tween(.8, k => { if (extra === 'mince') dish.setMeat(k); else dish.setBroccoli(k); }, k => k); sfx.plop(); } });
    }
    if (Math.max(vPasta, vMeat) > 1.35) { const s = makeSmoke(); s.obj.position.set(0, .9, PZ); g.add(s.obj); puffs.push(s); }
  });
  const stop = onTick((dt, t) => { for (const p of puffs) p.update(dt, t); if (S.mode === 'bell') bell.obj.scale.setScalar(1 + Math.abs(Math.sin(T * 5)) * .1); });
  await bench({ stage, bell: null, z: PZ, r: 1.5, top: .75 }, tools);
  await grate({ stage, block: cheese, home: CH, z: PZ, r: .75, floor: .8, y: 2, set: dish.setCheese });
  await tween(.5, dish.setHerb); await ring(bell, BELL); stop(); const main = { id, v: vPasta, sauce: dish.got() }; return extra === 'mince' ? [main, { id: 'mince', v: vMeat }] : [main];
}
