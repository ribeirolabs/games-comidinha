import * as THREE from 'three';
import { onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { clamp, mix } from '../core/util';
import { CUTTER, makeBasket, makeFries, makeFryBoxFull, makeFryCutter, makeOil, POTATO, STICKS } from '../models/fries';
import { makeBowl, makePlate } from '../models/props';
import { sfx } from './audio';
import { CFG } from './config';
import { at, fly, local, nextStage } from './kitchen';
import { either } from './tall';
import { did, hintNow, S, say, teach, type Hint } from './state';

const CZ = .35, PLATE = .08, tapped = (x: number, y: number) => Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14;
/** Batata: ela leva a batata descascada ao cortador e empurra o topo para baixo, num arrasto só. O que já empurrou não volta. Os palitos caem no prato e são os mesmos que vão para o óleo. */
export async function friesStage() {
  const cut = makeFryCutter(), f = makeFries(), o = f.obj, [IX, IZ] = either([-3.4, .5], [0, 4.2]), home: Vec3 = [IX - POTATO.h * .94, .5, IZ + .05], onGrid: Vec3 = [0, CUTTER.y, CZ]; let held = false, turn = 1, fin!: () => void; const end = new Promise<void>(r => fin = r);
  await nextStage({ w: 9.4, h: 6, z: -.35 }, g => {
    const b = makeBowl(.9, .45, '#70a99d'), p = makePlate(.95); b.position.set(IX, 0, IZ); p.position.set(0, 0, CZ); cut.obj.position.set(0, 0, CZ); o.position.set(...home); o.rotation.z = -1.3; g.add(b, p, cut.obj, o);
  });
  // ---- a batata vai para cima da grade ----
  let there!: () => void; const ready = new Promise<void>(r => there = r);
  const tilt = onTick(dt => { turn += ((held || S.mode === 'busy' ? 0 : 1) - turn) * (1 - Math.exp(-dt * 14)); o.rotation.z = -1.3 * turn; });
  S.handlers.pick = {
    down(x, y) { const q = local(x, y, .6); if (Math.hypot(q[0] - IX, q[2] - IZ) < 1.3) { held = true; sfx.tap(); } else { teach('potato'); sfx.nope(); } },
    move(x, y) { if (!held) return; const q = local(x, y, 1.2); o.position.set(q[0], 1.2 - POTATO.h * (1 - turn), q[2]); },
    up(x, y) { if (!held) return; held = false; const q = local(x, y, 1.2); if (!tapped(x, y) && Math.hypot(q[0], q[2] - CZ) > 2) return void fly(o, home, undefined, .3, .3); S.mode = 'busy'; S.hint = null; did('potato'); void fly(o, onGrid, undefined, .4, .5).then(() => { sfx.plop(); there(); }); },
  };
  S.mode = 'pick'; say('Vamos fazer batata frita! Coloca a batata no cortador!'); hintNow(); S.hint = (): Hint => ({ k: 'potato', a: project(at(IX, .7, IZ)), b: project(at(0, CUTTER.y + .5, CZ)) });
  await ready; tilt(); o.rotation.z = 0; const y = CUTTER.y - PLATE; o.position.y = PLATE; f.press(0, y);
  // ---- empurra o topo ----
  let k = 0, shown = 0, y0 = 0, k0 = 0, on = false, tick = 0; const h: Vec3 = [0, 0, 0], grip = (u: number) => { cut.handle(u, h); return project(at(h[0], h[1], CZ)); }, stroke = () => grip(1)[1] - grip(0)[1];
  const stop = onTick(dt => { if (S.mode === 'press' && !on && !k) { cut.setPress(-.05 * Math.abs(Math.sin(T * 2.6))); return; } if (shown >= k) return; const a = shown; shown = Math.min(k, shown + (k - shown) * (1 - Math.exp(-dt * 26)) + dt * .05); cut.setPress(shown); f.press(shown, y); if (Math.floor(a * 7) < Math.floor(shown * 7) && T - tick > .05) { tick = T; sfx.crunch(); } if (shown >= 1) fin(); });
  S.handlers.press = {
    down(x, y) { const p = grip(shown), r = Math.max(90, Math.abs(stroke())); on = Math.hypot(x - p[0], y - p[1]) < r; y0 = y; k0 = k; if (on) { sfx.tap(); return; } teach('press'); sfx.nope(); },
    move(_x, yy) { if (!on || S.mode !== 'press') return; k = clamp(Math.max(k, k0 + (yy - y0) / stroke()), 0, 1); if (k >= CFG.empurrar) { k = 1; on = false; S.mode = 'busy'; S.hint = null; did('press'); } },
    up(x, yy) { if (!on) return; on = false; if (tapped(x, yy)) teach('press'); else hintNow(); },
  };
  S.mode = 'press'; say('Empurra para baixo!'); hintNow(); S.hint = () => ({ k: 'press', a: grip(shown), b: grip(1) });
  await end; stop(); cut.setPress(1); f.press(1, y); say('Virou palitinho!'); sfx.grains(); await wait(.25);
  void tween(.4, u => { cut.obj.position.set(0, 4 * u, mix(CZ, -7, u)); }).then(() => { cut.obj.visible = false; }); sfx.whoosh(); await tween(.75, u => { f.to('pile', u); o.scale.setScalar(mix(1, PILE, u)); }, u => u); sfx.plim(); await wait(.35);
}
/** tamanho do monte cru no prato, dentro da cesta, e da caixinha no prato do cliente */
export const PILE = .85, IN_OIL = .72, BOX = .8;
/** Cesta com os palitos dentro: é o que ela tira do óleo e leva até a caixinha. Origem no fundo da cesta. */
export function basketOf(fries = makeFries()) { const g = new THREE.Group(); fries.to('pile', 1); fries.obj.position.set(0, .04, 0); fries.obj.scale.setScalar(IN_OIL); g.add(makeBasket(), fries.obj); return { obj: g, fries }; }
/** Os palitos comidos um a um; não encolhem. */
export const friesBite = (f: ReturnType<typeof makeFries>) => (k: number) => f.setEaten(Math.ceil(k * STICKS - 1e-4) / STICKS);
/** O que a batata usa, para preparar no carregamento. */
export function friesExtras(): THREE.Object3D[] { const o = makeOil(); o.update(.01, 0); return [makeFries().obj, makeFryCutter().obj, o.obj, makeBasket(), makeFryBoxFull(1).obj, makeBowl(.9, .45, '#70a99d')]; }
