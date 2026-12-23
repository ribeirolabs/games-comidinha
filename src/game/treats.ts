import * as THREE from 'three';
import { tween, type Vec3 } from '../core/engine';
import { makeBall, makeScooper, makeSweet, makeTub, JUG_LIP, type ToppingObj } from '../models/icecream';
import { makePlate } from '../models/props';
import { BATTER_FROM, BLENDER_LIP, MILK_FROM, GLASS_TOP, makeBatterBowl, makeBlender, makeCake, makeCakePan, makeCakeTop, makeFrostBowl, makeGlass, makeMilkJug, makeShakeTop, makeSiphon, makeSpatula, makeStrawJar, MILK_LIP, SIPHON_LIP, straw, whipTop } from '../models/sweets';
import { FLAVORS, FROSTS, SWEETS, type FlavorId, type FoodId, type FrostId, type SweetId } from '../models/types';
import { side, side3 } from './tall';
import { sfx } from './audio';
import { bench, type Tool } from './bench';
import { CFG } from './config';
import { CAKE, GLASS } from './food';
import { fly, nextStage } from './kitchen';
import { ovenStage } from './pizza';
import type { Cooked } from './state';

const PZ = .1, Y0 = .14, ZL = [-1.35, .25, 1.9], ZR = [-1.85, -.65, .55];
const BELL = () => side(3.35, 2.05);
const of = <T extends FoodId>(want: FoodId[], all: readonly T[]) => want.filter((i): i is T => (all as readonly FoodId[]).includes(i));
type Top = ToppingObj;

/** Granulado, calda e cereja, à direita. `s` = escala do que está no meio. `at` = outro lugar para a cobertura (casquinha): a altura e o fundo do zero dela, o raio do alvo e quem a recebe. */
export function sweetTools(stage: THREE.Group, want: SweetId[], s: number, make: (id: SweetId) => Top, at?: { y: number; z: number; r: number; put(t: Top): void }): Tool[] {
  const Z = at?.z ?? PZ;
  return SWEETS.map((id, i) => {
    const o = makeSweet(id), home = side3(3.35, 0, ZR[i]), on = want.includes(id), top = on ? make(id) : null; o.position.set(...home); stage.add(o);
    if (top) { top.setTime(0); if (at) at.put(top); else { top.obj.position.set(0, Y0, PZ); top.obj.scale.setScalar(s); stage.add(top.obj); } }
    const base = { o, home, on: false, want: on, say: id === 'sprinkles' ? 'Agora o granulado!' : id === 'syrup' ? 'Agora a calda!' : 'Agora a cereja!' }, y = (at?.y ?? Y0) + (top?.nozzle ?? 1.8) * s;
    if (id === 'cherry') return { ...base, kind: 'drop', k: 'dessert', async drop() { await fly(o, [.75, y, Z], undefined, .35, .3); await tween(.9, k => { o.rotation.z = 1.2 * Math.min(1, k * 4); top!.setTime(k); }, k => k); sfx.plop(); await Promise.all([fly(o, home, undefined, .4, .5), tween(.35, k => { o.rotation.z = 1.2 * (1 - k); })]); } };
    return { ...base, kind: 'pour', k: 'pour', pour: { tip: id === 'syrup' ? 1.2 : 2.1, lip: id === 'syrup' ? JUG_LIP : [0, .66, 0], y, r: at?.r, paint: (x, z, dt) => top!.paint(x / s, z / s, dt), got: () => top!.got(), sound: id === 'syrup' ? sfx.squeeze : sfx.grains } };
  });
}

/** Os enfeites prontos, cada um só onde ela passou. `t` = o que `sweetTools` devolveu. */
export const sweetsDone = (t: Tool[], want: SweetId[]): Cooked[] => want.map(id => ({ id, v: 1, sauce: t[SWEETS.indexOf(id)].pour?.got() }));

/** O que estas etapas usam, para preparar no carregamento. */
export function treatExtras(): THREE.Object3D[] {
  const show = (t: Top) => { t.setTime(1); return t.obj; }, bat = makeBatterBowl(), pan = makeCakePan(), cake = makeCake(1), bl = makeBlender(), gl = makeGlass(); bat.setPour(.4); pan.setFill(1); cake.setFrost('pinkfrost'); cake.fill(1); bl.setBall('vanilla', 1); bl.setMilk(1); bl.setMix(.5); gl.setFill('vanilla', 1); gl.setWhip(1); gl.setStraw(1);
  return [bat.obj, pan.obj, cake.obj, bl.obj, gl.obj, makeMilkJug(), makeSpatula(), makeSiphon(), makeStrawJar(), ...FROSTS.map(makeFrostBowl), ...SWEETS.flatMap(i => [show(makeCakeTop(i)), show(makeShakeTop(i)), show(makeShakeTop(i, false))])];
}
/** Bolo: põe a massa na forma, assa, espalha a cobertura com a espátula e enfeita. */
export async function cakeStage(want: FoodId[]): Promise<Cooked[]> {
  const [frost] = of<FrostId>(want, FROSTS), sweets = of<SweetId>(want, SWEETS), pan = makeCakePan(), bat = makeBatterBowl(), batHome = side3(-3.1, 0, PZ); pan.setFill(0); pan.setDone(0); let stage!: THREE.Group;
  await nextStage({ w: 9.6, h: 5.8, x: -.75, z: -.3 }, g => { stage = g; pan.obj.position.set(0, 0, PZ); pan.obj.scale.setScalar(1.25); bat.obj.position.set(...batHome); g.add(pan.obj, bat.obj); });
  await bench({ stage, bell: null, z: PZ, r: 1.5, top: .8 }, [{
    o: bat.obj, home: batHome, on: false, want: true, kind: 'drop', k: 'drop', say: 'Coloca a massa na forma!',
    async drop() { const o = bat.obj, T = 1.3, c = Math.cos(T), n = Math.sin(T), x = -(1.33 * c + .75 * n), y = BATTER_FROM[1] * 1.25 + 1.33 * n - .75 * c; await Promise.all([fly(o, [x, y, PZ], undefined, .5, .3), tween(.5, k => { o.rotation.z = -.75 * k; })]); sfx.cream(); await tween(1.9, k => { o.rotation.z = -.75 - (T - .75) * Math.min(1, k * 1.5); bat.setPour(k); pan.setFill(Math.max(0, (k - .15) / .85)); }, k => k); await Promise.all([fly(o, batHome, undefined, .45, .5), tween(.4, k => { o.rotation.z = -T * (1 - k); })]); },
  }]);
  pan.obj.scale.setScalar(1); const v = await ovenStage(pan, 'cake');

  const cake = makeCake(v), plate = makePlate(1.8), Y = Y0 - .01; cake.setFrost(frost);
  await nextStage({ w: 9.6, h: 6, z: -.55 }, g => { stage = g; plate.position.set(0, 0, PZ); cake.obj.position.set(0, Y, PZ); cake.obj.scale.setScalar(CAKE); g.add(plate, cake.obj); });
  const tops = sweetTools(stage, sweets, CAKE, id => makeCakeTop(id, cake.cream)), frosts = FROSTS.map((id, i): Tool => { // a espátula mora na tigela e sai com o creme
    const b = makeFrostBowl(id), o = makeSpatula(), home = side3(-3.35, .35, ZL[i]); b.position.set(home[0], 0, home[2]); o.position.set(...home); o.scale.setScalar(.9); stage.add(b, o);
    return { o, home, body: b, on: false, want: id === frost, kind: 'pour', k: 'frost', say: 'Agora espalha a cobertura!', pour: { tip: 0, lip: [0, 0, 0], y: Y + cake.top * CAKE + .08, wide: true, paint: (x, z, dt) => cake.paint(x / CAKE, z / CAKE, dt), got: cake.got, sound: sfx.spread } };
  });
  await bench({ stage, bell: BELL(), z: PZ, r: 1.55, top: Y + cake.top * CAKE }, [...frosts, ...tops]);
  return [{ id: 'cake', v }, { id: frost, v: 1, sauce: cake.got() }, ...sweetsDone(tops, sweets)];
}

/** Milk-shake: sorvete e leite no liquidificador, aperta o botão, serve no copo. Depois ela põe o chantilly (só se veio no pedido), o enfeite e, sempre, o canudo. */
export async function shakeStage(want: FoodId[]): Promise<Cooked[]> {
  const [flavor] = of<FlavorId>(want, FLAVORS), sweets = of<SweetId>(want, SWEETS), bl = makeBlender(), glass = makeGlass(), milk = makeMilkJug(), BS = 1.1, BX = .35; let stage!: THREE.Group;
  const milkHome = side3(3.3, 0, -1.1), glassHome = side3(3.3, 0, 1.3); bl.setBall(flavor, 0); bl.setMilk(0); bl.setMix(0); bl.lid.visible = false; glass.setFill(flavor, 0); glass.setWhip(0);
  await nextStage({ w: 9.8, h: 6.1, z: -.75 }, g => { stage = g; bl.obj.position.set(BX, 0, PZ); bl.obj.scale.setScalar(BS); milk.position.set(...milkHome); glass.obj.position.set(...glassHome); glass.obj.scale.setScalar(.95); g.add(bl.obj, milk, glass.obj); });
  const tubs = FLAVORS.map((id, i): Tool => {
    const t = makeTub(id), home = side3(-3.35, 0, ZL[i]), o = new THREE.Group(), b = makeBall(id), s = makeScooper(); t.obj.position.set(...home); o.position.set(...home); o.add(b, s); o.visible = false; o.scale.setScalar(1.25); stage.add(t.obj, o);
    return { o, home, body: t.obj, on: false, want: id === flavor, kind: 'drop', k: 'dessert', say: 'Coloca o sorvete no liquidificador!',
      grab() { o.visible = true; sfx.scoop(); void tween(.3, k => { t.dig(k); b.scale.setScalar(Math.max(.01, k)); }); }, undo() { void tween(.3, k => { t.dig(1 - k); b.scale.setScalar(Math.max(.01, 1 - k)); }).then(() => { o.visible = false; }); },
      async drop() { await fly(o, [BX, 3.1, PZ], undefined, .35, .3); b.visible = false; sfx.plop(); void fly(o, [2.5, 4.5, -4], undefined, .35, .3).then(() => { o.visible = false; }); await tween(.55, k => bl.setBall(flavor, k), k => k); } };
  });
  const btn: Vec3 = [BX + bl.button[0] * BS, bl.button[1] * BS - .4, PZ + bl.button[2] * BS], idle = new THREE.Object3D();
  await bench({ stage, bell: null, z: PZ, r: 1.5, top: 2 }, [...tubs,
    { o: milk, home: milkHome, on: false, want: true, kind: 'drop', k: 'drop', say: 'Agora o leite!', async drop() { const T = 1.25, c = Math.cos(T), n = Math.sin(T); await fly(milk, [BX + MILK_FROM[0] * BS - (MILK_LIP[0] * c - MILK_LIP[1] * n), MILK_FROM[1] * BS - (MILK_LIP[0] * n + MILK_LIP[1] * c), PZ + MILK_FROM[2] * BS], undefined, .4, .4); sfx.milk(); await tween(1.2, k => { milk.rotation.z = T * Math.min(1, k * 3); bl.setMilk(Math.max(0, (k - .2) / .8)); }, k => k); await Promise.all([fly(milk, milkHome, undefined, .4, .5), tween(.35, k => { milk.rotation.z = T * (1 - k); })]); bl.lid.visible = true; sfx.tap(); } },
    { o: idle, home: btn, on: false, want: true, kind: 'tap', k: 'blend', say: 'Aperta o botão!', async drop() { sfx.blend(); await tween(2.2, k => { bl.setMix(k); bl.setPress(Math.min(1, k * 12, (1 - k) * 12)); bl.obj.position.x = BX + Math.sin(k * 190) * .012; }, k => k); bl.obj.position.x = BX; sfx.plim(); bl.lid.visible = false; } },
    { o: glass.obj, home: glassHome, on: false, want: true, kind: 'drop', k: 'drop', say: 'Traz o copo!', async drop() { // o copo do liquidificador levanta e serve
      const o = bl.jug, y0 = o.position.y, x0 = o.position.x, T = 1.15, c = Math.cos(T), n = Math.sin(T), G: Vec3 = [-1.55, 0, PZ + .35]; await fly(glass.obj, G, undefined, .4, .5); sfx.dish();
      const to = [(G[0] - BX) / BS - (BLENDER_LIP[0] * c - BLENDER_LIP[1] * n), 2.15 / BS - (BLENDER_LIP[0] * n + BLENDER_LIP[1] * c), .35 / BS]; await tween(.45, k => { o.position.set(x0 + (to[0] - x0) * k, y0 + (to[1] - y0) * k + Math.sin(k * Math.PI) * .3, to[2] * k); }); sfx.cream();
      await tween(1.6, k => { o.rotation.z = T * Math.min(1, k * 2.5); bl.setPour(k); glass.setFill(flavor, Math.max(0, (k - .2) / .8)); }, k => k); const x = o.position.clone(); await tween(.45, k => { o.rotation.z = T * (1 - k); o.position.set(x.x + (x0 - x.x) * k, x.y + (y0 - x.y) * k, x.z * (1 - k)); });
    } }]);

  const cup = makeGlass(), plate = makePlate(1.4); cup.setFill(flavor, 1); cup.setWhip(0);
  await nextStage({ w: 9.6, h: 6, z: -.85 }, g => { stage = g; plate.position.set(0, 0, PZ); cup.obj.position.set(0, Y0, PZ); cup.obj.scale.setScalar(GLASS); g.add(plate, cup.obj); });
  const cream = want.includes('whipped'), can = makeSiphon(), canHome = side3(-3.35, 0, 1.15), jar = makeStrawJar(), one = straw(), strawHome = side3(-3.35, .1, -.95); let w = 0; can.position.set(...canHome); jar.position.set(strawHome[0], 0, strawHome[2]); one.position.set(...strawHome); one.scale.setScalar(GLASS * .95); stage.add(can, jar, one);
  const tops = sweetTools(stage, sweets, GLASS, id => makeShakeTop(id, cream));
  await bench({ stage, bell: BELL(), z: PZ, r: 1.2, top: Y0 + (cream ? GLASS_TOP : 1.6) * GLASS }, [
    // o chantilly sobe só enquanto ela segura a garrafa em cima do copo; soltou antes, ele espera do jeito que está
    { o: can, home: canHome, on: false, want: cream, kind: 'pour', k: 'whip', say: 'Agora o chantilly!', pour: { tip: Math.PI, lip: SIPHON_LIP, r: .22, get y() { return Y0 + (whipTop(w) + .12) * GLASS; }, paint(_x, _z, dt) { w = Math.min(1, w + dt / CFG.chantilly.segundos); cup.setWhip(w); return w < 1 ? w * CFG.calda.basta * .99 : 1; }, got: () => new Uint8Array(0), sound: sfx.squeeze } },
    ...tops,
    { o: one, home: strawHome, body: jar, on: false, want: true, kind: 'drop', k: 'straw', say: 'E o canudo!', async drop() {
      const [x, y, z] = cup.strawAt, t = cup.tilt; await Promise.all([fly(one, [x * GLASS, Y0 + y * GLASS, PZ + z * GLASS], GLASS, .35, .2), tween(.35, k => one.rotation.set(t[0] * k, 0, t[2] * k))]); one.visible = false; cup.setStraw(1e-4); await tween(.4, k => cup.setStraw(Math.max(1e-4, k)), k => k); sfx.plop(); } }]);
  return [{ id: 'shake', v: 1 }, { id: flavor, v: 1 }, ...(cream ? [{ id: 'whipped' as const, v: 1 }] : []), ...sweetsDone(tops, sweets)];
}
