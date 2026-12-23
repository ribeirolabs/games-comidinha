import type * as THREE from 'three';
import { onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { clamp, mix } from '../core/util';
import { GRATER, makeCheeseBlock, makeGrater, makeShreds } from '../models/grater';
import { sfx } from './audio';
import { CFG } from './config';
import { at, fly, local } from './kitchen';
import { did, hintNow, S, say, teach } from './state';

/** Ralar o queijo direto em cima da comida, num gesto só: ela pega o pedaço, leva ao ralador e passeia com o dedo. */
export interface Grate {
  stage: THREE.Group; block: ReturnType<typeof makeCheeseBlock>; home: Vec3;
  /** centro da comida (z), raio em que os fiapos caem, altura dela e altura do ralador */
  z: number; r: number; floor: number; y: number;
  /** quanto queijo já pousou, 0..1 */
  set(k: number): void;
}
const LEFT = .42; // quanto sobra do pedaço

/**
 * O gesto de esfregar uma comida numa ferramenta, num arrasto só: serve para o ralador, o fatiador (slice.ts) e o espremedor (juice.ts).
 * Conta o tempo em que o dedo se mexe, não as passadas. Se soltar, a comida fica na ferramenta e o que já fez não se perde. Só tocar ensina de novo.
 */
export interface Rub {
  k: 'grate' | 'slice' | 'squeeze'; o: THREE.Object3D; home: Vec3;
  /** centro da ferramenta, altura da comida apoiada nela e altura em que o dedo é lido */
  c: Vec3; top: number; lift: number; tilt: number;
  /** quanto a comida anda para os lados e para a frente, e quanto desce ao vir para a frente */
  rx: number; rz: number; slope: number;
  /** meia largura e meia profundidade em que ela encaixa na ferramenta, e em que o dedo já segura */
  reach: [number, number]; grip: [number, number];
  /** segundos com o dedo se mexendo */
  secs: number;
  /** ela já chegou arrastando (o dedo continua embaixo), ou a comida já está na ferramenta */
  held?: boolean; on?: boolean;
  ready?(): boolean; work(dt: number, k: number): void; idle?(dt: number, busy: boolean, k: number): void;
}
export function rub(r: Rub) {
  const { o, c: [cx, , cz] } = r, to: Vec3 = [...r.home], put = (dx: number, dz: number) => { const x = clamp(dx, -r.rx, r.rx), w = clamp(dz, -r.rz, r.rz); to[0] = cx + x; to[1] = r.top - w * r.slope; to[2] = cz + w; };
  let k = 0, held = !!r.held, on = !!r.on, moved = -9, mx = S.downAt[0], my = S.downAt[1], fin!: () => void; const end = new Promise<void>(f => fin = f); if (on) put(0, 0);
  const stop = onTick(dt => {
    const go = held && on && T - moved < .15 && k < 1 && (r.ready?.() ?? true), e = 1 - Math.exp(-dt * 24); o.position.set(mix(o.position.x, to[0], e), mix(o.position.y, to[1], e), mix(o.position.z, to[2], e)); if (S.mode === r.k || k >= 1) o.rotation.x = mix(o.rotation.x, on ? r.tilt : 0, e);
    if (go) { k = Math.min(1, k + dt / r.secs); r.work(dt, k); if (k >= 1) { S.mode = 'busy'; held = false; did(r.k); fin(); } }
    r.idle?.(dt, go, k);
  });
  const near = (x: number, y: number) => { const q = local(x, y, o.position.y + .3); return Math.hypot(q[0] - o.position.x, q[2] - o.position.z) < 1.15; };
  const move = (x: number, y: number) => {
    const q = local(x, y, r.lift), dx = q[0] - cx, dz = q[2] - cz; if (Math.hypot(x - mx, y - my) > 2) { moved = T; mx = x; my = y; }
    if (Math.abs(dx) < r.reach[0] && Math.abs(dz) < r.reach[1]) on = true; if (!on) { to[0] = q[0]; to[1] = r.lift; to[2] = q[2]; return; } put(dx, dz);
  };
  S.handlers[r.k] = {
    down(x, y) {
      const q = local(x, y, r.c[1]), grip = near(x, y) || (on && Math.abs(q[0] - cx) < r.grip[0] && Math.abs(q[2] - cz) < r.grip[1]); mx = x; my = y; if (grip) { held = true; sfx.tap(); return; }
      teach(r.k); sfx.nope(); void tween(.45, u => { o.rotation.z = Math.sin(u * Math.PI * 5) * .14; }); // tocou em outra coisa: a comida se mostra
    },
    move(x, y) { if (held) move(x, y); },
    up(x, y) { if (!held) return; held = false; if (!on) { to[0] = r.home[0]; to[1] = r.home[1]; to[2] = r.home[2]; } if (Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14) { teach(r.k); if (!on) void tween(.35, u => { o.rotation.z = Math.sin(u * Math.PI * 3) * .1; }); } else hintNow(); },
  };
  S.mode = r.k; hintNow(); return { end, stop, to };
}

export async function grate(g: Grate) {
  const tool = makeGrater(), rain = makeShreds(), o = g.block.obj, gz = g.z - .5, X = GRATER.x - .42; let shown = 0, tick = -9, drop = 0, back = false;
  tool.position.set(4, 4, -3); g.stage.add(tool, rain.obj); say('Agora rala o queijo!'); await fly(tool, [0, g.y, gz], undefined, .45, .2); sfx.dish();
  const { end, stop, to } = rub({
    k: 'grate', o, home: g.home, c: [0, g.y, gz], top: g.y + .05, lift: g.y + .3, tilt: GRATER.tilt, rx: X, rz: .16, slope: Math.sin(GRATER.tilt), reach: [1.6, 1.05], grip: [1.8, 1.3], secs: CFG.ralar,
    work(dt, k) {
      g.block.setLeft(1 - (1 - LEFT) * k); if (T - tick > .17) { tick = T; sfx.grate(back = !back); }
      for (drop += dt * 34; drop > 1; drop--) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * g.r; rain.emit(o.position.x + (Math.random() - .5) * .7, g.y - .06, gz + (Math.random() - .3) * .4, Math.cos(a) * d, g.z + Math.sin(a) * d, g.floor); }
    },
    idle(dt, busy, k) { tool.rotation.z = busy ? Math.sin(T * 38) * .014 : 0; if (shown < k) { shown = Math.min(k, shown + (k - shown) * (1 - Math.exp(-dt * 6)) + dt * .02); g.set(shown); } rain.update(dt); },
  });
  S.hint = () => ({ k: 'grate', a: project(at(o.position.x, o.position.y + .3, o.position.z)), via: project(at(-X, g.y + .3, gz)), b: project(at(X, g.y + .3, gz)) });
  await end; S.hint = null; const s0 = shown; await tween(.4, u => { shown = mix(s0, 1, u); g.set(shown); }); shown = 1; sfx.plim();
  to[0] = 4.5; to[1] = 4; to[2] = -4; await fly(tool, [4, 4, -4], undefined, .4, .2); stop(); tool.visible = o.visible = rain.obj.visible = false; await wait(.1);
}
/** O que esta etapa usa, para preparar no carregamento. */
export function grateExtras(): THREE.Object3D[] { return [makeGrater(), makeCheeseBlock().obj, makeShreds().obj]; }
