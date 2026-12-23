import type * as THREE from 'three';
import { onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { clamp, mix } from '../core/util';
import { GRATER, makeCheeseBlock, makeGrater, makeShreds } from '../models/grater';
import { sfx } from './audio';
import { CFG } from './config';
import { at, fly, local } from './kitchen';
import { did, hintNow, S, say, teach } from './state';

/**
 * Ralar o queijo direto em cima da comida, num gesto só: ela pega o pedaço, leva ao ralador e passeia com o dedo.
 * Conta o tempo em que o dedo se mexe, não as passadas. Se soltar, o pedaço fica no ralador e o que já ralou não se perde.
 */
export interface Grate {
  stage: THREE.Group; block: ReturnType<typeof makeCheeseBlock>; home: Vec3;
  /** centro da comida (z), raio em que os fiapos caem, altura dela e altura do ralador */
  z: number; r: number; floor: number; y: number;
  /** quanto queijo já pousou, 0..1 */
  set(k: number): void;
}
const LEFT = .42; // quanto sobra do pedaço
export async function grate(g: Grate) {
  const tool = makeGrater(), rain = makeShreds(), o = g.block.obj, gz = g.z - .5, top = g.y + .05, X = GRATER.x - .42, tilt = Math.sin(GRATER.tilt); let k = 0, shown = 0, held = false, on = false, moved = -9, tick = -9, drop = 0, back = false, mx = 0, my = 0, fin!: () => void; const end = new Promise<void>(r => fin = r), to: Vec3 = [...g.home];
  tool.position.set(4, 4, -3); g.stage.add(tool, rain.obj); say('Agora rala o queijo!'); await fly(tool, [0, g.y, gz], undefined, .45, .2); sfx.dish();
  const stop = onTick(dt => {
    const rub = held && on && T - moved < .15 && k < 1, e = 1 - Math.exp(-dt * 24); o.position.set(mix(o.position.x, to[0], e), mix(o.position.y, to[1], e), mix(o.position.z, to[2], e)); if (S.mode === 'grate' || k >= 1) { o.rotation.x = mix(o.rotation.x, on ? GRATER.tilt : 0, e); tool.rotation.z = rub ? Math.sin(T * 38) * .014 : 0; }
    if (rub) {
      k = Math.min(1, k + dt / CFG.ralar); g.block.setLeft(1 - (1 - LEFT) * k); if (T - tick > .17) { tick = T; sfx.grate(back = !back); }
      for (drop += dt * 34; drop > 1; drop--) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * g.r; rain.emit(o.position.x + (Math.random() - .5) * .7, g.y - .06, gz + (Math.random() - .3) * .4, Math.cos(a) * d, g.z + Math.sin(a) * d, g.floor); }
      if (k >= 1) { S.mode = 'busy'; held = false; did('grate'); fin(); }
    }
    if (shown < k) { shown = Math.min(k, shown + (k - shown) * (1 - Math.exp(-dt * 6)) + dt * .02); g.set(shown); } rain.update(dt);
  });
  const near = (x: number, y: number) => { const q = local(x, y, o.position.y + .3); return Math.hypot(q[0] - o.position.x, q[2] - o.position.z) < 1.15; };
  const move = (x: number, y: number) => {
    const q = local(x, y, g.y + .3), dx = q[0], dz = q[2] - gz; if (Math.hypot(x - mx, y - my) > 2) { moved = T; mx = x; my = y; }
    if (Math.abs(dx) < 1.6 && Math.abs(dz) < 1.05) on = true; if (!on) { to[0] = q[0]; to[1] = g.y + .3; to[2] = q[2]; return; }
    const w = clamp(dz, -.16, .16); to[0] = clamp(dx, -X, X); to[1] = top - w * tilt; to[2] = gz + w;
  };
  S.handlers.grate = {
    down(x, y) {
      const q = local(x, y, g.y), grip = near(x, y) || (on && Math.abs(q[0]) < 1.8 && Math.abs(q[2] - gz) < 1.3); mx = x; my = y; if (grip) { held = true; sfx.tap(); return; }
      teach('grate'); sfx.nope(); void tween(.45, u => { o.rotation.z = Math.sin(u * Math.PI * 5) * .14; }); // tocou em outra coisa: o queijo se mostra
    },
    move(x, y) { if (held) move(x, y); },
    up(x, y) { if (!held) return; held = false; if (!on) { to[0] = g.home[0]; to[1] = g.home[1]; to[2] = g.home[2]; } if (Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14) { teach('grate'); if (!on) void tween(.35, u => { o.rotation.z = Math.sin(u * Math.PI * 3) * .1; }); } else hintNow(); },
  };
  S.mode = 'grate'; hintNow(); S.hint = () => ({ k: 'grate', a: project(at(o.position.x, o.position.y + .3, o.position.z)), via: project(at(-X, g.y + .3, gz)), b: project(at(X, g.y + .3, gz)) });
  await end; S.hint = null; const s0 = shown; await tween(.4, u => { shown = mix(s0, 1, u); g.set(shown); }); k = shown = 1; sfx.plim();
  to[0] = 4.5; to[1] = 4; to[2] = -4; await fly(tool, [4, 4, -4], undefined, .4, .2); stop(); tool.visible = o.visible = rain.obj.visible = false; await wait(.1);
}
/** O que esta etapa usa, para preparar no carregamento. */
export function grateExtras(): THREE.Object3D[] { return [makeGrater(), makeCheeseBlock().obj, makeShreds().obj]; }
