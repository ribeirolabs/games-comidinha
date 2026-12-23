import type * as THREE from 'three';
import { onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { makeBell, makeRing } from '../models/props';
import { sfx } from './audio';
import { CFG } from './config';
import { at, fly, local } from './kitchen';
import { did, hintNow, S, say, teach, type Hint } from './state';

/** Uma coisa que ela pega na bancada e leva até o meio (o copo, a taça, o bolo). */
export interface Tool {
  o: THREE.Object3D; home: Vec3; on: boolean;
  /** está no pedido */
  want: boolean;
  /** 'drop' = leva e solta; 'pour' = segura e passa por cima, e aparece conforme passa; 'tap' = botão */
  kind: 'drop' | 'pour' | 'tap'; k: string; say?: string;
  drop?(): Promise<void>;
  pour?: Pour;
  /** ao pegar e ao desistir, se algo muda (a colher que se enche) */
  grab?(): void; undo?(): void;
  /** o que balança quando não é a vez, se não for `o` (o pote do sorvete) */
  body?: THREE.Object3D;
}
export interface Pour {
  /** inclinação de quem derrama e onde fica o bico, no espaço dele */
  tip: number; lip: readonly [number, number, number];
  /** altura do bico na etapa */
  y: number;
  /** alvo estreito (casquinha): o bico nunca se afasta mais que isto do centro */
  r?: number;
  /** alvo largo: uma passada reta não basta, e a mãozinha ensina a ir por trás e voltar pela frente, sem soltar */
  wide?: boolean;
  paint(x: number, z: number, dt: number): number; /** o que ela já passou, para o prato do cliente repetir igual */ got(): Uint8Array; sound(): void;
}
export interface Bench { stage: THREE.Group; /** sem sino, acaba quando tudo foi usado */ bell: [number, number] | null; /** centro (z), raio do alvo e altura do que está no meio */ z: number; r: number; top: number;
  /** alvo alto (casquinha): onde fica na mão o que ela arrasta, e se soltar ali vale */
  grip?(x: number, y: number): Vec3; near?(x: number, y: number): boolean }

/** Bancada: as coisas do pedido entram na ordem da lista; o que não está no pedido balança e volta. Termina no sino. */
export async function bench(b: Bench, tools: Tool[]) {
  let fin!: () => void, drag: Tool | null = null, over = false, turn = 0, tick = 0, still = 0, tx = 0, tz = 0; const end = new Promise<void>(r => fin = r), bell = makeBell(), halo = makeRing(b.r + .1), aim: Vec3 = [0, 0, 0], amt = new Map<Tool, number>();
  const B = b.bell ?? [99, 99]; bell.obj.position.set(B[0], 0, B[1]); bell.obj.visible = !!b.bell; halo.position.set(0, .02, b.z); halo.visible = false; b.stage.add(bell.obj, halo);
  const next = () => tools.find(t => t.want && !t.on), ready = () => !next(), talk = () => { const n = next(); if (!n && !b.bell) { S.mode = 'busy'; sfx.plim(); return fin(); } say(n ? n.say ?? '' : 'Agora toca o sino!'); if (!n) sfx.plim(); hintNow(); };
  S.hint = (): Hint => {
    const n = next(); if (!n) return { k: 'bell', a: project(at(B[0], .5, B[1])) }; const a = project(at(n.home[0], n.home[1] + .4, n.home[2])); if (n.kind === 'tap') return { k: n.k, a };
    const w = b.r * .5; if (n.pour?.wide) { const p = (x: number, z: number) => project(at(x * w, b.top, b.z + z * b.r)); return { k: n.k, a, via: p(1, -.25), mais: [p(-1, -.25), p(-1, .35)], b: p(1, .35) }; } return n.kind === 'pour' ? { k: n.k, a, via: project(at(w, b.top, b.z)), b: project(at(-w, b.top, b.z)) } : { k: n.k, a, b: project(at(0, b.top * .6, b.z)) };
  };
  const shake = async (t: Tool) => { sfx.nope(); teach(t.k); const o = t.body ?? t.o; await tween(.4, k => { o.rotation.z = Math.sin(k * Math.PI * 4) * .14; }); o.rotation.z = 0; };
  /** soltou: serve se é a vez dela; senão volta, e quem deveria vir antes balança */
  async function place(t: Tool) {
    S.mode = 'busy'; const n = next();
    if (t !== n) { t.undo?.(); await fly(t.o, t.home, undefined, .3, .3); await shake(t.want && n ? n : t); S.mode = 'plate'; return; }
    did(t.k); await t.drop!(); t.on = true; S.mode = 'plate'; talk();
  }
  /** soltou: nada se completa. Com quase tudo está pronto; senão ela pega de novo e continua */
  async function endPour(t: Tool) {
    const a = turn, p = t.pour!; S.mode = 'busy'; over = false; const q = amt.get(t) ?? 0, enough = q >= CFG.calda.basta; if (enough) { t.on = true; did(t.k); }
    await Promise.all([fly(t.o, t.home, undefined, .4, .5), tween(.35, k => { t.o.rotation.z = p.tip * a * (1 - k); })]); turn = 0; t.o.rotation.z = 0;
    S.mode = 'plate'; if (enough) talk(); else { teach(t.k); hintNow(); }
  }
  const pours = (t: Tool) => t.kind === 'pour' && t === next();
  const stop = onTick(dt => {
    if (S.mode === 'plate') bell.obj.scale.setScalar(ready() ? 1 + Math.abs(Math.sin(T * 5)) * .1 : 1); halo.visible = !!drag; if (!drag || !pours(drag)) return;
    const t = drag, p = t.pour!, o = t.o, e = 1 - Math.exp(-dt * 18); turn += ((over ? 1 : 0) - turn) * e; o.rotation.z = p.tip * turn; o.position.set(o.position.x + (aim[0] - o.position.x) * e, o.position.y + (aim[1] - o.position.y) * e, o.position.z + (aim[2] - o.position.z) * e);
    if (over) aim[1] = p.y - (p.lip[0] * Math.sin(p.tip) + p.lip[1] * Math.cos(p.tip)); /* o bico sobe junto com o que cresce (chantilly) */ if (!over || turn < .8) return; const a = p.paint(tx, tz - b.z, dt); still = a > (amt.get(t) ?? 0) ? 0 : still + dt; amt.set(t, a); if (T - tick > .22) { tick = T; p.sound(); } if (a > .97 || a >= CFG.calda.basta && still > CFG.calda.espera) { drag = null; void endPour(t); }
  });
  S.handlers.plate = {
    down(x, y) {
      const q = local(x, y, .3); if (Math.hypot(q[0] - B[0], q[2] - B[1]) < .85) { if (ready()) { S.mode = 'busy'; fin(); } else { sfx.bell(); hintNow(); } return; }
      let m = 1.1; drag = null; for (const t of tools) { if (t.on) continue; const h = local(x, y, t.home[1] + .4), d = Math.hypot(h[0] - t.home[0], h[2] - t.home[2]); if (d < m) { m = d; drag = t; } } if (!drag) return;
      const t = drag; if (t.kind === 'tap') { drag = null; if (t === next()) void place(t); else { sfx.nope(); hintNow(); } return; }
      over = false; turn = still = 0; aim[0] = t.home[0]; aim[1] = t.home[1] + .4; aim[2] = t.home[2]; if (t.grab) { t.grab(); this.move!(x, y); } else sfx.tap();
    },
    move(x, y) {
      if (!drag) return; const q = b.grip?.(x, y) ?? local(x, y, 1); if (!pours(drag)) return void drag.o.position.set(...q);
      const e = local(x, y, b.top), { tip, lip, y: h } = drag.pour!, c = Math.cos(tip), n = Math.sin(tip); over = b.near?.(x, y) ?? Math.hypot(e[0], e[2] - b.z) < b.r + .1; const R = drag.pour!.r, d = Math.hypot(e[0], e[2] - b.z); if (R && d > R) { e[0] *= R / d; e[2] = b.z + (e[2] - b.z) * R / d; } tx = e[0]; tz = e[2];
      aim[0] = over ? e[0] - (lip[0] * c - lip[1] * n) : q[0]; aim[1] = over ? h - (lip[0] * n + lip[1] * c) : q[1]; aim[2] = over ? e[2] - lip[2] : q[2];
    },
    up(x, y) {
      if (!drag) return; const t = drag, q = local(x, y, 1), tap = Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 14; drag = null; if (pours(t)) return void endPour(t);
      if (!tap && !(b.near?.(x, y) ?? Math.hypot(q[0], q[2] - b.z) <= b.r + .6)) { t.undo?.(); void fly(t.o, t.home, undefined, .3, .3); return; } void place(t);
    },
  };
  S.mode = 'plate'; talk(); await end; S.hint = null; if (!b.bell) { await wait(.4); return stop(); } did('bell'); sfx.bell(); await tween(.3, k => bell.press(Math.sin(k * Math.PI))); await wait(.5); stop();
}
