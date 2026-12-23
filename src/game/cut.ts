import * as THREE from 'three';
import { onTick, project, T, tween, VH, wait } from '../core/engine';
import { mat } from '../core/materials';
import { ball } from '../core/shapes';
import { clamp, mesh, mix } from '../core/util';
import { makeFood } from '../models/foods';
import { makeBoard, makeBowl, makeKnifeHand } from '../models/props';
import { sfx } from './audio';
import { CFG } from './config';
import { at, nextStage } from './kitchen';
import { hintNow, S } from './state';

/**
 * Corte do peixe, um de cada vez e sem mirar: a faca espera sobre a linha acesa.
 * Encostou e arrastou (em qualquer direção), ela desce; no fim do corte pula sozinha para a próxima linha.
 * Dá para seguir arrastando sem soltar o dedo. Um toque simples também faz um corte.
 */
export async function cutStage() {
  const Q = 1.75, FY = .26, FZ = .1, N = 4;
  const fish = makeFood('fish', 0), f = fish.fish!, knife = makeKnifeHand(), dots: THREE.Mesh[] = [];
  await nextStage({ w: 8.2, h: 5, x: -.35, z: .15 }, g => {
    const board = makeBoard(); board.position.set(0, 0, .05);
    fish.obj.scale.setScalar(Q); fish.obj.position.set(-.2, FY, FZ); g.add(board, fish.obj);
    for (let i = 0; i < 9; i++) { const m = mat.glow('#ffd84a').clone(); m.depthTest = false; const d = mesh(ball(.066, 12, 8), m); d.renderOrder = 5; d.castShadow = d.receiveShadow = false; g.add(d); dots.push(d); }
    knife.position.set(-1, 2.4, 1); g.add(knife);
    const b = makeBowl(.72, .42, '#7f9f94'); b.position.set(-3.55, 0, 1); g.add(b);
    for (const [x, z, r] of [[-.2, .06, 1.1], [.24, -.1, 1]]) { const t = makeFood('tomato'); t.obj.scale.setScalar(.72 * r); t.obj.position.set(-3.55 + x, .12, 1 + z); t.obj.rotation.y = x * 9; g.add(t.obj); }
  });
  const lineX = (i: number) => fish.obj.position.x + f.cutX(i) * Q, size = (i: number) => { const s = f.cutSize(i); return { top: s.top * Q, half: s.half * Q }; };
  let n = 0, p = 0, auto = false, hop = 0, drag = false, moved = 0, last = [0, 0], lastSlice = 0, fin!: () => void;
  const end = new Promise<void>(r => fin = r), gaps = [0, 0, 0, 0];
  const cut = () => { sfx.cut(); n++; p = 0; auto = false; hop = .32; moved = 0; if (n >= N) { S.mode = 'busy'; fin(); } };
  const stop = onTick(dt => {
    hop = Math.max(0, hop - dt); const i = Math.min(n, N - 1), s = size(i), k = 1 - Math.exp(-dt * 20);
    if (auto && !hop && n < N) p += dt * 3.2;
    if (n < N && p >= 1) cut();
    const down = clamp(p, 0, 1), up = FY + s.top + .3 + Math.sin(T * 3) * .05, x = n < N ? lineX(n) : 3.6;
    // logo depois do corte a faca fica embaixo um instante, sobe e só então vai para o lado
    if (n < N || hop < .2) {
      const kx = hop > .2 ? 0 : k, y = hop > .2 ? FY + .02 : n >= N ? 2.6 : mix(up, FY + .02, down);
      knife.position.x = mix(knife.position.x, x, kx); knife.position.y = mix(knife.position.y, y, hop > .2 ? .6 : k);
      knife.position.z = mix(knife.position.z, FZ + (n < N && !drag && !auto ? .75 : .1) - Math.sin(down * Math.PI * 2) * .3, k); knife.rotation.x = mix(knife.rotation.x, down > 0 ? .02 : .1, k);
    }
    for (let j = 0; j < N; j++) gaps[j] = mix(gaps[j], j < n ? .13 : j === n ? .03 * down : 0, 1 - Math.exp(-dt * 12)); f.setGaps(gaps);
    dots.forEach((d, j) => {
      d.visible = n < N && !hop; if (!d.visible) return; const u = j / 4 - 1, r = size(n);
      d.position.set(lineX(n), FY + .05 + Math.sqrt(Math.max(0, 1 - u * u)) * r.top * (1 - down), FZ + u * (r.half + .16)); d.scale.setScalar(1 + .35 * Math.max(0, Math.sin(T * 6 - j * .6)));
    });
  });
  S.mode = 'cut'; hintNow();
  S.hint = () => n < N ? { a: project(at(lineX(n), FY + .9, FZ - .9)), b: project(at(lineX(n), FY + .4, FZ + 1.1)) } : null;
  S.handlers.cut = {
    down(x, y) { drag = true; moved = 0; last = [x, y]; },
    move(x, y) {
      if (!drag || n >= N) return; const d = Math.hypot(x - last[0], y - last[1]); last = [x, y]; if (hop || auto) return;
      moved += d; p += d / (VH * CFG.arrasteCorte); if (moved > 6 && T - lastSlice > .11) { lastSlice = T; sfx.slice(); }
    },
    up() { drag = false; if (n < N && !hop) auto = true; if (n < 2 && S.served < 2) hintNow(); },
  };
  await end; S.hint = null; await wait(.45); sfx.plim();
  await tween(.5, k => { fish.obj.position.y = FY + Math.sin(k * Math.PI) * .35; }); await wait(.35); stop();
}
