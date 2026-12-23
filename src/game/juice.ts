import * as THREE from 'three';
import { onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { group, mix } from '../core/util';
import { JUICE_GLASS, JUICE_STRAW, JUICER, makeFruitHalf, makeJuiceGlass, makeJuicer, makeTray, TRAY_Y, type GlassObj, type HalfObj } from '../models/juice';
import { makeBowl } from '../models/props';
import { makeStrawJar, straw } from '../models/sweets';
import { JUICES, NAME, type JuiceId, type Person } from '../models/types';
import { sfx } from './audio';
import { CFG } from './config';
import { BOWL_C } from './cut';
import { rub } from './grate';
import { at, fly, local, nextStage } from './kitchen';
import { did, hintNow, S, say, teach, type Hint } from './state';
import { either, tall } from './tall';

/**
 * Suco: antes de cozinhar, ela pega a meia fruta do pedido, leva ao espremedor e, no mesmo arrasto, passeia com o dedo (o gesto do ralador, `rub`).
 * A fruta gira, o suco escorre pelo bico e o copo enche conforme o tempo se mexendo (`CFG.espremer`). No fim, ela põe o canudo, e a rodelinha encaixa junto.
 */
const K = 1.25, Y = JUICER.rest * K, FW = .92, ROW = [-1.3, .5, 2.3];
/** a metade deitada na tigela, com a face cortada virada para ela */
const LIE = { x: Math.PI - .55, z: .12 };

export async function juiceStage(id: JuiceId) {
  const [JX, JZ] = either<[number, number]>([-.05, .3], [-.75, -.4]), LIFT = Y + .5, tool = makeJuicer(), glass = makeJuiceGlass(id, 0, 0), half = {} as Record<JuiceId, { h: HalfObj; o: THREE.Group; home: Vec3 }>, C: Vec3 = [JX, Y, JZ]; let stage!: THREE.Group;
  await nextStage({ w: 9.3, h: 6, x: -.75, z: .05, tall: { w: 6.6, h: 8.6, z: .75 } }, g => {
    stage = g; tool.setJuice(id); tool.obj.position.set(JX, 0, JZ); tool.obj.scale.setScalar(K); glass.obj.position.set(JX + JUICER.glass * K, 0, JZ); glass.obj.scale.setScalar(K); g.add(tool.obj, glass.obj);
    JUICES.forEach((f, i) => {
      const [x, z] = tall() ? [(i - 1) * 2.05, 3.7] : [-4.05, ROW[i]], b = makeBowl(.74, .4, BOWL_C[i]), h = makeFruitHalf(f), o = group(h.obj), home: Vec3 = [x, .5, z]; b.position.set(x, 0, z); h.obj.rotation.set(LIE.x, 0, LIE.z); o.position.set(...home); o.scale.setScalar(FW); g.add(b, o); half[f] = { h, o, home };
    });
  });
  const over = (x: number, y: number) => { const q = local(x, y, LIFT); return Math.hypot(q[0] - JX, q[2] - JZ) < 1.75; }, side = (a: number) => project(at(JX + a, LIFT, JZ + .15)), { h, o, home } = half[id];
  const held = await take(id, half, over, () => ({ k: 'squeeze', a: project(at(home[0], .6, home[2])), via: side(-.7), b: side(.7) }));

  // encaixa no miolo: vira a face para baixo e cresce até o tamanho da ferramenta
  let fit = 0, turn = 0, level = 0, shown = 0, wet = 0, amp = 0, on = 0, off = 0, tick = -9, back = false; sfx.plop();
  void tween(.24, k => { fit = k; h.obj.rotation.set(LIE.x * (1 - k), 0, LIE.z * (1 - k)); o.scale.setScalar(mix(FW, K, k)); });
  const { end, stop, to } = rub({
    k: 'squeeze', o, home, c: C, top: Y, lift: LIFT, tilt: 0, rx: .1, rz: .1, slope: 0, reach: [9, 9], grip: [1.9, 1.9], secs: CFG.espremer, held, on: true, ready: () => fit >= 1,
    work(_dt, k) { h.squeeze(k); shown = k; if (T - tick > .2) { tick = T; sfx.juice(back = !back); } },
    idle(dt, busy) {
      h.turn(turn); amp += ((busy ? 1 : 0) - amp) * (1 - Math.exp(-dt * 9)); tool.splash(T, amp, h.r); wet += ((shown > 0 ? 1 : 0) * (.55 + .45 * amp) - wet) * (1 - Math.exp(-dt * 6)); tool.setFilm(wet);
      // o fio começa no bico e desce; parou de espremer, ele acaba de cair
      if (busy) { if (off > 0) on = off = 0; on = Math.min(1, on + dt * 5); } else if (on > 0) { if (on < 1) on = Math.min(1, on + dt * 5); else off = Math.min(1, off + dt * 3.2); } tool.setStream(on, off, glass.top());
      if (level < shown && on >= 1) { level = Math.min(shown, level + (shown - level) * (1 - Math.exp(-dt * 9)) + dt * .04); glass.setLevel(level); }
    },
  });
  const hd = S.handlers.squeeze!, move = hd.move!.bind(hd), down = hd.down!.bind(hd); let px = 0, py = 0; // a fruta gira com o dedo
  hd.down = (x, y) => { px = x; py = y; down(x, y); }; hd.move = (x, y) => { if (px || py) { const dx = x - px, dy = y - py; turn += Math.max(-.5, Math.min(.5, (Math.abs(dx) > Math.abs(dy) ? dx : -dy) * .016)); } px = x; py = y; move(x, y); };
  S.hint = () => ({ k: 'squeeze', a: side(0), via: side(-.7), b: side(.7) });
  await end; S.hint = null; say('Quanto suco!'); await wait(.55); // o resto ainda está caindo
  to[0] = JX - .3; to[1] = Y + 1.1; to[2] = JZ - .2; await tween(.3, k => { h.obj.rotation.x = -1.15 * k; }); await wait(.25); // mostra que ficou só a casca
  to[0] = -5.5; to[1] = 4; to[2] = -5; sfx.whoosh(); await wait(.35); stop(); o.visible = false; tool.setFilm(0); tool.setStream(0, 1, 0); tool.splash(0, 0, 1); glass.setLevel(1);
  let hit = false; const g = glass.obj, a = g.position.clone(); await tween(.35, k => { g.position.set(mix(a.x, a.x + .25, k), Math.sin(k * Math.PI) * .25, mix(a.z, a.z + .9, k)); }); sfx.dish(); // sai de baixo do bico
  await strawIn(stage, g);
  await tween(.8, k => { glass.garnish(Math.max(1e-4, k)); if (!hit && k > .5) { hit = true; sfx.plop(); } }, k => k); sfx.plim(); say('Suco pronto!'); await wait(.7);
}

/** O canudo é ela que põe: arrasta do potinho até o copo (ou toca nele). Termina com ele na boca do copo, pronto para descer. */
async function strawIn(stage: THREE.Group, g: THREE.Group) {
  const jar = makeStrawJar(), o = straw(), [jx, jz] = either<[number, number]>([3.25, -.55], [2.55, 1.75]), home: Vec3 = [jx, .1, jz], to: Vec3 = [g.position.x + JUICE_STRAW.at[0] * K, g.position.y + JUICE_STRAW.at[1] * K, g.position.z + JUICE_STRAW.at[2] * K], size = JUICE_STRAW.s * K;
  jar.position.set(jx, 0, jz); o.position.set(...home); o.scale.setScalar(size); stage.add(jar, o); await tween(.3, k => { jar.scale.setScalar(Math.max(.01, k)); o.scale.setScalar(Math.max(.01, k * size)); });
  const near = (x: number, y: number, h: number, [px, , pz]: Vec3) => { const q = local(x, y, h); return Math.hypot(q[0] - px, q[2] - pz); };
  S.mode = 'pick'; say('Agora o canudo!'); hintNow(); S.hint = () => ({ k: 'straw', a: project(at(jx, 1.2, jz)), b: project(at(g.position.x, 1.2, g.position.z)) });
  await new Promise<void>(done => {
    let held = false; S.handlers.pick = {
      down(x, y) { held = Math.min(near(x, y, .3, home), near(x, y, 1.6, home)) < 1.05; if (held) sfx.tap(); },
      move(x, y) { if (!held) return; const q = local(x, y, 1.6); o.position.set(q[0], .85, q[2]); },
      up(x, y) { if (!held) return; held = false; const tap = Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14; if (tap || Math.min(near(x, y, 1.6, to), near(x, y, .5, to)) < 1.35) done(); else void fly(o, home, undefined, .3, .4); },
    };
  });
  S.mode = 'busy'; S.hint = null; did('straw'); const q0 = o.quaternion.clone(); await Promise.all([fly(o, to, size, .35, .2), tween(.35, k => { o.quaternion.slerpQuaternions(q0, JUICE_STRAW.q, k); })]); o.visible = false;
}

/** Ela pega uma metade. A errada balança e volta, sem contar como erro. Em cima do espremedor, a certa encaixa sem soltar; devolve se o dedo ainda segura. */
function take(want: JuiceId, half: Record<JuiceId, { h: HalfObj; o: THREE.Group; home: Vec3 }>, over: (x: number, y: number) => boolean, hint: () => Hint) {
  let held: JuiceId | null = null; S.mode = 'pick'; say(`Vamos fazer ${NAME[want]}!`); hintNow(); S.hint = hint;
  return new Promise<boolean>(done => {
    S.handlers.pick = {
      down(x, y) { const q = local(x, y, .5); let m = 1.1; held = null; for (const f of JUICES) { const d = Math.hypot(q[0] - half[f].home[0], q[2] - half[f].home[2]); if (d < m) { m = d; held = f; } } if (held) sfx.tap(); },
      move(x, y) { if (!held) return; const q = local(x, y, 1.1); half[held].o.position.set(q[0], 1.1, q[2]); if (held === want && over(x, y)) { held = null; S.hint = null; done(true); } },
      async up(x, y) {
        if (!held) return; const f = held, { o, home } = half[f], tap = Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14; held = null;
        if (f === want && tap) { S.hint = null; S.mode = 'busy'; return done(false); } if (!tap && !over(x, y)) return void fly(o, home, undefined, .25, .2);
        S.mode = 'busy'; S.hint = null; sfx.nope(); const px = o.position.x; await tween(.45, k => { o.rotation.z = Math.sin(k * Math.PI * 5) * .2; o.position.x = px + Math.sin(k * Math.PI * 5) * .08; }); o.rotation.z = 0; await fly(o, home, undefined, .3, .4); S.mode = 'pick'; S.hint = hint; teach('squeeze');
      },
    };
  });
}

// ---- o copo pronto ----
let poured: JuiceId | null = null;
/** O suco deste pedido, para o copo aparecer na etapa do prato pronto. */
export const pour = (id: JuiceId | null) => { poured = id; };
export function glassAside(stage: THREE.Group, [x, z]: [number, number]) { if (!poured) return; const g = makeJuiceGlass(poured).obj; g.position.set(x, 0, z); stage.add(g); }

/** Copo ao lado do prato, no espaço dele. `plate` = o prato com a comida. */
export interface Drink { glass: GlassObj; plate: THREE.Group; left: number; /** na mão da chef, com a bandeja; ou na mesa */ carry(on: boolean): void }
/** Lugar na mesa: atrás, do lado de fora do prato, oposto ao vasinho. */
const TABLE: Vec3 = [-1.53, 0, -1.6];
export function besides(plate: THREE.Group, id: JuiceId): { obj: THREE.Group; drink: Drink } {
  const glass = makeJuiceGlass(id), tray = makeTray(), obj = group(plate, glass.obj, tray);
  const drink: Drink = { glass, plate, left: 1, carry(on) { tray.visible = on; plate.position.set(on ? .5 : 0, on ? TRAY_Y : 0, 0); if (on) glass.obj.position.set(-1.98, TRAY_Y, .3); else glass.obj.position.set(...TABLE); } };
  drink.carry(false); return { obj, drink };
}
const GULPS = 3;
/** O cliente pega o copo na mesa, leva o canudo à boca, dá até `n` goles (três no copo inteiro) e devolve no mesmo lugar. */
export async function drinkUp(p: Person, d: Drink, n: number) {
  const g = d.glass.obj, home = g.parent!, p0 = g.position.clone(), q0 = g.quaternion.clone(), s = g.getWorldScale(new THREE.Vector3()).x, { tip, grip, gripR } = JUICE_GLASS, face = p.face, pose = p.pose;
  g.localToWorld(p.sip.from.set(0, grip, 0)); p.sip.tip.set(tip[0], tip[1] - grip, tip[2]).multiplyScalar(s); p.sip.r = gripR * s; p.sip.near = 0; p.pose = 'sip'; p.face = 'ok'; await wait(.35); const h = new THREE.Vector3(); // só pega quando a mão chegou de verdade: em aparelho lento ela demora mais
  for (let t = T; T - t < 1.6 && p.hold.getWorldPosition(h).distanceTo(p.sip.from) > .025;) await wait(.03);
  d.glass.tail.visible = false; p.hold.attach(g); const a = g.position.clone(), qa = g.quaternion.clone(), b = new THREE.Vector3(0, -grip * g.scale.x, 0), q = new THREE.Quaternion(); sfx.tap();
  await tween(.5, k => { const u = Math.min(1, k * 3); p.sip.near = k; g.position.lerpVectors(a, b, u); g.quaternion.slerpQuaternions(qa, q, u); });
  for (let i = 0; i < n && d.left > .01; i++) { const from = d.left, to = d.left = Math.max(0, from - 1 / GULPS); await wait(.12); sfx.sip(to < .01); await tween(.75, k => d.glass.setLevel(mix(from, to, k))); p.face = 'chew'; await wait(.28); p.face = 'ok'; }
  await tween(.45, k => { p.sip.near = 1 - k; }); await wait(.12); home.attach(g); const c = g.position.clone(), qc = g.quaternion.clone(); await tween(.12, k => { g.position.lerpVectors(c, p0, k); g.quaternion.slerpQuaternions(qc, q0, k); }); d.glass.tail.visible = true; sfx.dish(); p.pose = pose; p.face = face;
}

/** O que o suco usa, para preparar no carregamento: a etapa, o copo cheio e a bandeja. */
export function juiceExtras(): THREE.Object3D[] {
  const t = makeJuicer(); t.setFilm(1); t.setStream(1, 0, .2); t.splash(0, 1, .6); return [t.obj, makeStrawJar(), straw(), makeTray(), ...BOWL_C.map(c => makeBowl(.74, .4, c)), ...JUICES.flatMap(i => { const h = makeFruitHalf(i); h.squeeze(1); return [h.obj, makeFruitHalf(i).obj, makeJuiceGlass(i).obj]; })];
}
