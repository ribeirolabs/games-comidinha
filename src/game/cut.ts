import * as THREE from 'three';
import { onTick, project, T, tween, VH, wait } from '../core/engine';
import { mat } from '../core/materials';
import { ball } from '../core/shapes';
import { clamp, dispose, mesh, mix } from '../core/util';
import { makeFood } from '../models/foods';
import { makeCutVeg } from '../models/prep';
import { makeBoard, makeBowl, makeKnifeHand, makePlate } from '../models/props';
import type { CutParts } from '../models/types';
import { sfx } from './audio';
import { CFG } from './config';
import type { Veg } from './food';
import { at, fly, local, nextStage } from './kitchen';
import { hintNow, S, say, type Hint } from './state';

const FY = .26, FZ = .1, BX = -4.1;
/** Escala de cada legume na tábua, onde ele fica maior que na tigela. */
const BIG: Record<Veg, number> = { tomato: 2.3, carrot: 2.5, broccoli: 2.2 };
const BOWLS: [Veg, number, string][] = [['broccoli', -1.1, '#c98a6c'], ['tomato', .45, '#7f9f94'], ['carrot', 2, '#d6b069']];

/**
 * Tábua: corta o peixe e depois cada legume do pedido, que ela mesma busca na tigela.
 * Um corte de cada vez e sem mirar: a faca espera sobre a linha acesa. Encostou e arrastou (em qualquer direção), ela desce;
 * no fim do corte pula sozinha para a próxima linha. Dá para seguir sem soltar o dedo. Um toque simples também faz um corte.
 */
export async function cutStage(withFish: boolean, veg: Veg[]) {
  const knife = makeKnifeHand(), dots: THREE.Mesh[] = [], whole = {} as Record<Veg, THREE.Object3D>, home = {} as Record<Veg, [number, number, number]>;
  const fish = withFish ? makeFood('fish', 0) : null; let food: THREE.Object3D | null = null, c: CutParts | null = null, Q = 1;
  let stage!: THREE.Group;
  await nextStage({ w: 9.6, h: 5.7, x: -.75, z: -.2 }, g => {
    stage = g; const board = makeBoard(); board.position.set(0, 0, .05); g.add(board);
    if (fish) { fish.obj.scale.setScalar(1.75); fish.obj.position.set(-.2, FY, FZ); g.add(fish.obj); }
    const dm = mat.glow('#ffd84a').clone(); dm.depthTest = false; const dg = ball(.066, 12, 8);
    for (let i = 0; i < 9; i++) { const d = mesh(dg, dm); d.renderOrder = 5; d.visible = d.castShadow = d.receiveShadow = false; g.add(d); dots.push(d); }
    knife.position.set(4.5, 2.6, 1.2); g.add(knife);
    for (const [id, z, color] of BOWLS) {
      const b = makeBowl(.74, .4, color), f = makeFood(id); b.position.set(BX, 0, z); home[id] = [BX + .04, .2, z + .04]; f.obj.position.set(...home[id]); f.obj.scale.setScalar(.88); g.add(b, f.obj); whole[id] = f.obj;
    }
  });

  let n = 0, p = 0, auto = false, hop = 0, drag = false, moved = 0, last = [0, 0], lastSlice = 0, fin: (() => void) | null = null; const gaps = [0, 0, 0, 0];
  const N = () => c?.cuts.length ?? 0, lineX = (i: number) => food!.position.x + c!.cutX(i) * Q, size = (i: number) => { const s = c!.cutSize(i); return { top: s.top * Q, half: s.half * Q }; };
  const doCut = () => { sfx.cut(); n++; p = 0; auto = false; hop = .32; moved = 0; if (n >= N()) { S.mode = 'busy'; fin?.(); } };
  const stop = onTick(dt => {
    hop = Math.max(0, hop - dt); const k = 1 - Math.exp(-dt * 20), work = !!c && n < N();
    if (work && auto && !hop) p += dt * 3.2; if (work && p >= 1) doCut();
    const down = clamp(p, 0, 1), on = !!c && n < N();
    if (hop > .2) knife.position.y = mix(knife.position.y, FY + .02, .6); // fica embaixo um instante depois do corte
    else if (on) {
      const up = FY + size(n).top + .3 + Math.sin(T * 3) * .05;
      knife.position.x = mix(knife.position.x, lineX(n), k); knife.position.y = mix(knife.position.y, mix(up, FY + .02, down), k);
      knife.position.z = mix(knife.position.z, FZ + (!drag && !auto ? .75 : .1) - Math.sin(down * Math.PI * 2) * .3, k); knife.rotation.x = mix(knife.rotation.x, down > 0 ? .02 : .1, k);
    } else { const e = 1 - Math.exp(-dt * 7); knife.position.x = mix(knife.position.x, 3, e); knife.position.y = mix(knife.position.y, 2.6, e); knife.position.z = mix(knife.position.z, 7, e); }
    if (c) { const open = .23 / Q; for (let j = 0; j < N(); j++) gaps[j] = mix(gaps[j], j < n ? open : j === n ? open * .25 * down : 0, 1 - Math.exp(-dt * 12)); c.setGaps(gaps); }
    dots.forEach((d, j) => {
      d.visible = on && !hop; if (!d.visible) return; const u = j / 4 - 1, r = size(n);
      d.position.set(lineX(n), FY + .05 + Math.sqrt(Math.max(0, 1 - u * u)) * r.top * (1 - down), FZ + u * (r.half + .16)); d.scale.setScalar(1 + .35 * Math.max(0, Math.sin(T * 6 - j * .6)));
    });
  });
  S.handlers.cut = {
    down(x, y) { drag = true; moved = 0; last = [x, y]; },
    move(x, y) {
      if (!drag || n >= N()) return; const d = Math.hypot(x - last[0], y - last[1]); last = [x, y]; if (hop || auto) return;
      moved += d; p += d / (VH * CFG.arrasteCorte); if (moved > 6 && T - lastSlice > .11) { lastSlice = T; sfx.slice(); }
    },
    up() { if (drag && n < N() && !hop) auto = true; drag = false; if (n < 2 && S.served < 2) hintNow(); },
  };
  /** Espera todos os cortes da comida que está na tábua. */
  const cutAll = async (o: THREE.Object3D, parts: CutParts, q: number) => {
    food = o; c = parts; Q = q; n = p = 0; gaps.fill(0); auto = drag = false; S.mode = 'cut'; hintNow();
    S.hint = () => c && n < N() ? { a: project(at(lineX(n), FY + .9, FZ - .9)), b: project(at(lineX(n), FY + .4, FZ + 1.1)) } : null;
    await new Promise<void>(r => fin = r); S.hint = null; await wait(.45); sfx.plim();
  };

  if (fish) {
    say('Vamos cortar o peixe!'); await cutAll(fish.obj, fish.cut!, 1.75); await tween(.45, k => { fish.obj.position.y = FY + Math.sin(k * Math.PI) * .35; }); c = null;
    if (veg.length) { const d = makePlate(.85); d.position.set(3.35, 0, -1.5); stage.add(d); await fly(fish.obj, [3.35, .08, -1.5], .6, .5, 1); sfx.dish(); }
  }
  for (const id of veg) {
    await choose(id); const cutv = makeCutVeg(id), o = cutv.obj; o.scale.copy(whole[id].scale); o.position.copy(whole[id].position); stage.add(o); dispose(whole[id]);
    await cutAll(o, cutv.cut!, BIG[id]); const parts = c!; c = null; await tween(.35, k => parts.serve?.(k)); await wait(.25);
    await fly(o, [home[id][0], .16, home[id][2]], .8, .5, 1); sfx.plop();
  }
  S.mode = 'busy'; await wait(.3); stop(); knife.visible = false;

  /** Ela pega o legume do pedido. Se pegar outro, ele balança e volta: não conta como erro. */
  function choose(want: Veg) {
    let held: Veg | null = null, off = [0, 0]; S.mode = 'pick'; say('Agora pega o legume do pedido!'); hintNow();
    const h = home[want]; S.hint = (): Hint => ({ a: project(at(h[0], .5, h[2])), b: project(at(0, .4, .1)) });
    return new Promise<void>(done => {
      S.handlers.pick = {
        down(x, y) { const q = local(x, y, .4); let m = 1; held = null; for (const [id] of BOWLS) { if (!whole[id].parent) continue; const d = Math.hypot(q[0] - home[id][0], q[2] - home[id][2]); if (d < m) { m = d; held = id; } } off = [x, y]; if (held) sfx.tap(); },
        move(x, y) { if (!held) return; const q = local(x, y, .9); whole[held].position.set(q[0], .9, q[2]); },
        async up(x, y) {
          if (!held) return; const id = held, o = whole[id], q = local(x, y, .9), tap = Math.hypot(x - off[0], y - off[1]) < 14; held = null;
          if (!tap && Math.hypot(q[0] / 1.5, q[2]) > 2.1) return void fly(o, home[id], undefined, .25, .2);
          S.mode = 'busy'; S.hint = null;
          if (id !== want) { sfx.nope(); const z = o.rotation.z, px = o.position.x; await tween(.45, k => { o.rotation.z = z + Math.sin(k * Math.PI * 5) * .22; o.position.x = px + Math.sin(k * Math.PI * 5) * .08; }); o.rotation.z = z; await fly(o, home[id], undefined, .3, .4); S.mode = 'pick'; S.hint = () => ({ a: project(at(h[0], .5, h[2])), b: project(at(0, .4, .1)) }); hintNow(); return; }
          await fly(o, [-.05, FY, FZ], BIG[id], .4, .7); sfx.plop(); done();
        },
      };
    });
  }
}
