import * as THREE from 'three';
import { onTick, project, T, tween, wait } from '../core/engine';
import { mat } from '../core/materials';
import { ball } from '../core/shapes';
import { clamp, dispose, mesh, mix } from '../core/util';
import { makeFood } from '../models/foods';
import { makeBoard, makeBowl, makeKnifeHand, makePlate } from '../models/props';
import { TOMATO_N, type SliceId } from '../models/slicer';
import { NAME, type CutParts } from '../models/types';
import { sfx } from './audio';
import { CFG } from './config';
import { isSliced, makeCut, whole, type CutId, type KnifeId } from './food';
import { at, fly, local, nextStage } from './kitchen';
import { setSlicer } from './slice';
import { either, tall } from './tall';
import { did, helping, hintNow, S, say, teach, type Hint } from './state';

const FY = .26, FZ = .1, BX = -4.1;
/** Escala de cada um na tábua, onde fica maior que na tigela. */
const BIG: Record<KnifeId, number> = { carrot: 2.5, broccoli: 2.2, mushroom: 2.5, corn: 2.4, ham: 2.4, olive: 2.5, berry: 2.1, banana: 2.4 };
const BOWL_Z = [-1.1, .45, 2];
/** cor da tigela de cada lugar; a mesma na bancada da pizza */
export const BOWL_C = ['#e58560', '#70a99d', '#edb947'];

/**
 * Tábua: corta o peixe e depois cada item do pedido, que ela mesma busca na tigela (`bowls` = o que tem em cada uma).
 * Um gesto só: passar o dedo ao longo da linha, de cima para baixo. A faca anda junto com o dedo e corta enquanto passa.
 * Chegou ao fim, o corte abre e a faca vai para a próxima linha, onde ela repete. De baixo para cima também vale, então dá para ir e voltar sem soltar.
 * Calabresa, tomate e cebola não passam pela faca: a tábua dá lugar ao fatiador (slice.ts), que solta `slices[id]` rodelas; `burger` = as rodelas grossas do pão.
 */
export async function cutStage(withFish: boolean, todo: CutId[], bowls: CutId[], slices: Partial<Record<SliceId, number>> & { burger?: boolean } = {}) {
  const thin = todo.filter(isSliced), rest = todo.filter(i => !isSliced(i)); todo = withFish ? [...rest, ...thin] : [...thin, ...rest]; // o que vai no fatiador fica junto, para ele entrar uma vez só
  const first = !withFish && !!thin.length, board = makeBoard(), dishes = {} as Record<CutId, THREE.Group>, knife = makeKnifeHand(), dots: THREE.Mesh[] = [], full = {} as Record<CutId, THREE.Object3D>, home = {} as Record<CutId, [number, number, number]>;
  const fish = withFish ? makeFood('fish', 0) : null; let food: THREE.Object3D | null = null, c: CutParts | null = null, Q = 1;
  let stage!: THREE.Group;
  const bowlAt = (z: number): [number, number] => tall() ? [(z - .45) * 1.42, 3.35] : [BX, z], REST = either([3, 2.6, 7], [9, 2.6, 7]), FISH: [number, number] = either([3.35, -1.5], [0, 5.3]);
  await nextStage({ w: 9.6, h: 5.7, x: -.75, z: -.2, tall: { w: 7.3, h: 8, z: .2 } }, g => {
    stage = g; board.position.set(0, 0, first ? -9 : .05); g.add(board);
    if (fish) { fish.obj.scale.setScalar(1.75); fish.obj.position.set(-.2, FY, FZ); g.add(fish.obj); }
    const dm = mat.glow('#ffd84a').clone(); dm.depthTest = false; const dg = ball(.066, 12, 8);
    for (let i = 0; i < 9; i++) { const d = mesh(dg, dm); d.renderOrder = 5; d.visible = d.castShadow = d.receiveShadow = false; g.add(d); dots.push(d); }
    if (first) knife.position.set(REST[0], REST[1], REST[2]); else knife.position.set(4.5, 2.6, 1.2); g.add(knife);
    bowls.forEach((id, i) => { const b = makeBowl(.74, .4, BOWL_C[i]), o = whole(id, slices.burger), z = BOWL_Z[bowls.length < 2 ? 1 : i], p = bowlAt(z); b.position.set(p[0], 0, p[1]); home[id] = [p[0] + .04, .2, p[1] + .04]; o.position.set(...home[id]); o.scale.setScalar(.88); g.add(b, o); full[id] = o; dishes[id] = b; });
  });

  // pos = onde a faca está na linha (0 = longe, 1 = perto); lo..hi = o trecho já percorrido neste corte
  let n = 0, pos = 0, lo = 0, hi = 0, auto = 0, hop = 0, drag = false, lastSlice = 0, fin: (() => void) | null = null; const gaps = [0, 0, 0, 0];
  const N = () => c?.cuts.length ?? 0, lineX = (i: number) => food!.position.x + c!.cutX(i) * Q, size = (i: number) => { const s = c!.cutSize(i); return { top: s.top * Q, half: s.half * Q }; };
  const zAt = (u: number) => FZ + (u * 2 - 1) * (size(n).half + .16), done = () => clamp((hi - lo) / CFG.corte, 0, 1);
  const uAt = (x: number, y: number) => clamp((local(x, y, FY + size(n).top * .5)[2] - zAt(0)) / (zAt(1) - zAt(0)), 0, 1);
  const reset = (u: number) => { pos = lo = hi = u; };
  const doCut = () => { sfx.cut(); n++; auto = 0; hop = .26; if (n >= N()) { did('cut'); S.mode = 'busy'; fin?.(); } else reset(drag ? pos : 0); };
  const go = (u: number) => { if (Math.abs(u - pos) > .02 && T - lastSlice > .11) { lastSlice = T; sfx.slice(); } pos = u; lo = Math.min(lo, u); hi = Math.max(hi, u); };
  const stop = onTick(dt => {
    hop = Math.max(0, hop - dt); const work = !!c && n < N();
    if (work && auto && !hop) { go(clamp(pos + auto * dt * 4, 0, 1)); if (pos <= 0 || pos >= 1) hi = lo + 1; }
    if (work && !hop && hi - lo >= CFG.corte) doCut();
    const on = !!c && n < N(), down = on ? done() : 0;
    if (hop > .16) knife.position.y = mix(knife.position.y, FY + .02, .6); // fica embaixo um instante depois do corte
    else if (on) {
      const k = 1 - Math.exp(-dt * (drag || auto ? 30 : 12)), top = FY + size(n).top, rest = !drag && !auto;
      knife.position.x = mix(knife.position.x, lineX(n), k); knife.position.y = mix(knife.position.y, rest ? top + .3 + Math.sin(T * 3) * .05 : mix(top - .05, FY + .02, down), k);
      knife.position.z = mix(knife.position.z, mix(FZ, zAt(pos), .75), k); knife.rotation.x = mix(knife.rotation.x, down > 0 ? .02 : .1, k);
    } else { const e = 1 - Math.exp(-dt * 7); knife.position.x = mix(knife.position.x, REST[0], e); knife.position.y = mix(knife.position.y, REST[1], e); knife.position.z = mix(knife.position.z, REST[2], e); }
    if (c) { const open = .23 / Q; for (let j = 0; j < N(); j++) gaps[j] = mix(gaps[j], j < n ? open : j === n ? open * .4 * down : 0, 1 - Math.exp(-dt * 12)); c.setGaps(gaps); }
    const help = on && !hop && helping('cut');
    dots.forEach((d, j) => {
      const u = j / 8; d.visible = help && (u < lo || u > hi || hi === lo); if (!d.visible) return; const r = size(n), a = u * 2 - 1;
      d.position.set(lineX(n), FY + .05 + Math.sqrt(Math.max(0, 1 - a * a)) * r.top * (1 - down), zAt(u)); d.scale.setScalar(1 + .5 * Math.max(0, Math.sin(T * 6 - j * .7)));
    });
  });
  S.handlers.cut = {
    down(x, y) { drag = true; auto = 0; if (!hop && n < N()) reset(uAt(x, y)); },
    move(x, y) { if (!drag || n >= N()) return; const u = uAt(x, y); if (hop) reset(u); else go(u); },
    up(x, y) {
      if (!drag) return; drag = false; if (n >= N() || hop) return;
      if (hi - lo >= CFG.corteMeio) auto = pos - lo > hi - pos ? 1 : -1; // passou de um bom pedaço: a faca termina sozinha
      else { const tap = Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14; reset(0); if (tap) teach('cut'); else hintNow(); }
    },
  };
  /** Espera todos os cortes da comida que está na tábua. */
  const cutAll = async (o: THREE.Object3D, parts: CutParts, q: number) => {
    food = o; c = parts; Q = q; n = 0; reset(0); gaps.fill(0); auto = 0; drag = false; S.mode = 'cut'; hintNow();
    S.hint = () => c && n < N() ? { k: 'cut', a: project(at(lineX(n), FY + size(n).top * .5, zAt(-.1))), b: project(at(lineX(n), FY + size(n).top * .5, zAt(1.1))) } : null;
    await new Promise<void>(r => fin = r); S.hint = null; await wait(.45); sfx.plim();
  };

  if (fish) {
    say('Vamos cortar o peixe!'); await cutAll(fish.obj, fish.cut!, 1.75); await tween(.45, k => { fish.obj.position.y = FY + Math.sin(k * Math.PI) * .35; }); c = null;
    if (todo.length) { const d = makePlate(.85); d.position.set(FISH[0], 0, FISH[1]); stage.add(d); await fly(fish.obj, [FISH[0], .08, FISH[1]], .6, .5, 1); sfx.dish(); }
  }
  let onBoard = !first; const slide = async (inn: boolean) => { if (inn === onBoard) return; onBoard = inn; if (inn) board.visible = true; sfx.whoosh(); await fly(board, [0, 0, inn ? .05 : -9], undefined, .4, 0); board.visible = inn; };
  if (first) board.visible = false;
  let tool: Awaited<ReturnType<typeof setSlicer>> | null = null, left = thin.length;
  for (const id of todo) {
    if (isSliced(id)) { await slide(false); const s = tool ??= await setSlicer(stage), held = await choose(id, s.over, s.hint(home[id])); await s.run(id, slices[id] ?? TOMATO_N, full[id], dishes[id], held, slices.burger); dispose(full[id]); if (!--left) await s.away(); continue; }
    await slide(true); await choose(id); const f = makeCut(id), o = f.obj; o.scale.copy(full[id].scale); o.position.copy(full[id].position); stage.add(o); dispose(full[id]);
    await cutAll(o, f.cut!, BIG[id]); const parts = c!; c = null; await tween(.35, k => parts.serve?.(k)); await wait(.25);
    await fly(o, [home[id][0], .16, home[id][2]], .8, .5, 1); sfx.plop();
  }
  S.mode = 'busy'; await wait(.3); stop(); knife.visible = false;

  /**
   * Ela pega o que está no pedido. Se pegar outro, ele balança e volta: não conta como erro.
   * `over` = o dedo já está em cima do fatiador: a comida encaixa ali e o arrasto continua, sem soltar. Devolve se o dedo ainda está segurando.
   */
  function choose(want: CutId, over?: (x: number, y: number) => boolean, guide?: () => Hint) {
    let held: CutId | null = null; S.mode = 'pick'; say(over ? `Agora pega ${NAME[want]} e passa no fatiador!` : 'Agora pega o que está no pedido!'); hintNow();
    const h = home[want], hint = guide ?? ((): Hint => ({ k: 'pick', a: project(at(h[0], .5, h[2])), b: project(at(0, .4, .1)) })), key = guide ? 'slice' : 'pick'; S.hint = hint;
    return new Promise<boolean>(done => {
      S.handlers.pick = {
        down(x, y) { const q = local(x, y, .4); let m = 1; held = null; for (const id of bowls) { if (!full[id].parent) continue; const d = Math.hypot(q[0] - home[id][0], q[2] - home[id][2]); if (d < m) { m = d; held = id; } } if (held) sfx.tap(); },
        move(x, y) { if (!held) return; const q = local(x, y, .9); full[held].position.set(q[0], .9, q[2]); if (held === want && over?.(x, y)) { held = null; S.hint = null; done(true); } },
        async up(x, y) {
          if (!held) return; const id = held, o = full[id], q = local(x, y, .9), tap = Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14; held = null;
          if (!tap && !over?.(x, y) && Math.hypot(q[0] / 1.5, q[2]) > 2.1) return void fly(o, home[id], undefined, .25, .2);
          S.mode = 'busy'; S.hint = null;
          if (id !== want) { sfx.nope(); const z = o.rotation.z, px = o.position.x; await tween(.45, k => { o.rotation.z = z + Math.sin(k * Math.PI * 5) * .22; o.position.x = px + Math.sin(k * Math.PI * 5) * .08; }); o.rotation.z = z; await fly(o, home[id], undefined, .3, .4); S.mode = 'pick'; S.hint = hint; teach(key); return; }
          if (over) return done(false); did('pick'); await fly(o, [-.05, FY, FZ], BIG[id as KnifeId], .4, .7); sfx.plop(); done(false);
        },
      };
    });
  }
}
