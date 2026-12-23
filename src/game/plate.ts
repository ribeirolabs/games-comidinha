import type * as THREE from 'three';
import { onTick, project, T, tween, wait } from '../core/engine';
import { makeFood } from '../models/foods';
import { makeBell, makeBowl, makePlate, makeRing, makeSmoke } from '../models/props';
import { VEG, type FoodId, type Puff } from '../models/types';
import { sfx } from './audio';
import { at, fly, local, nextStage } from './kitchen';
import { hintNow, S, say, type Cooked } from './state';

/** Lugar de cada comida no prato de raio 1.8: [x, z, escala]. */
export const SLOT: Record<FoodId, [number, number, number]> = { fish: [-.12, .55, .85], egg: [-.1, .62, .92], rice: [.72, -.68, .85], broccoli: [-.7, -.72, .95], tomato: [1.2, .3, .75], carrot: [-1.12, -.05, .72] };
interface Src { id: FoodId; v: number; o: THREE.Object3D; home: [number, number, number]; s0: number; on: boolean }
const BELL = [3.35, 1.75];

/** Montagem: põe no prato o que foi pedido e toca o sino. */
export async function plateStage(done: Cooked[], want: FoodId[]): Promise<Cooked[]> {
  let fin!: () => void; const end = new Promise<void>(r => fin = r), src: Src[] = [], puffs: Puff[] = [], bell = makeBell(), halo = makeRing(1.98);
  await nextStage({ w: 9.4, h: 6, z: -.3 }, g => {
    const p = makePlate(1.8); p.position.set(0, 0, .1); halo.position.set(0, .02, .1); halo.visible = false; g.add(p, halo);
    VEG.forEach((id, i) => {
      const z = -1.55 + i * 1.6, b = makeBowl(.74, .4, ['#c98a6c', '#7f9f94', '#d6b069'][i]); b.position.set(-3.4, 0, z); g.add(b);
      if (i < 2) { const f = makeFood(id); f.obj.position.set(-3.6, .1, z - .2); f.obj.scale.setScalar(.7); f.obj.rotation.y = 2; g.add(f.obj); }
      const f = makeFood(id); f.obj.position.set(-3.28, .2, z + .1); f.obj.scale.setScalar(.85); g.add(f.obj); src.push({ id, v: 1, o: f.obj, home: [-3.28, .2, z + .1], s0: .85, on: false });
    });
    done.forEach((d, i) => {
      const z = done.length > 1 ? -1.6 + i * 1.65 : -.9, f = makeFood(d.id, d.v), q = makePlate(.95), s0 = d.id === 'fish' ? .72 : .9; f.fish?.setGaps([.05, .05, .05, .05]);
      q.position.set(3.35, 0, z); f.obj.position.set(3.35, .08, z); f.obj.scale.setScalar(s0); g.add(q, f.obj); src.push({ ...d, o: f.obj, home: [3.35, .08, z], s0, on: false });
      if (d.v > 1.35) { const s = makeSmoke(); s.obj.position.y = .4; f.obj.add(s.obj); puffs.push(s); }
    });
    bell.obj.position.set(BELL[0], 0, BELL[1]); g.add(bell.obj);
  });
  S.mode = 'plate'; say('Monta o prato igual ao pedido!'); hintNow();
  const ready = () => want.every(i => src.some(s => s.id === i && s.on));
  S.hint = () => { const n = src.find(s => !s.on && want.includes(s.id)); return n ? { a: project(at(n.home[0], .4, n.home[2])), b: project(at(0, .2, .1)) } : src.some(s => s.on) ? { a: project(at(BELL[0], .5, BELL[1])) } : null; };
  const place = async (s: Src) => { s.on = true; const q = SLOT[s.id]; await fly(s.o, [q[0], .13, q[1] + .1], q[2], .3, .5); sfx.dish(); if (S.served < 2) hintNow(); if (ready()) say('Agora toca o sino!'); };
  const put = (s: Src) => { s.on = false; void fly(s.o, s.home, s.s0, .3, .4); };
  let drag: Src | null = null, off = [0, 0];
  const stop = onTick((dt, t) => { for (const p of puffs) p.update(dt, t); if (S.mode === 'plate') bell.obj.scale.setScalar(ready() ? 1 + Math.abs(Math.sin(T * 5)) * .1 : 1); halo.visible = !!drag; });
  S.handlers.plate = {
    down(x, y) {
      const q = local(x, y, .3); if (Math.hypot(q[0] - BELL[0], q[2] - BELL[1]) < .95) { if (src.some(s => s.on)) { S.mode = 'busy'; fin(); } else { sfx.bell(); say('O prato está vazio!'); } return; }
      let b: Src | null = null, m = .95; for (const s of src) { const d = Math.hypot(q[0] - s.o.position.x, q[2] - s.o.position.z); if (d < m) { m = d; b = s; } } if (b) { drag = b; off = [x, y]; sfx.tap(); }
    },
    move(x, y) { if (!drag) return; const q = local(x, y, .7); drag.o.position.set(q[0], .7, q[2]); },
    up(x, y) { if (!drag) return; const s = drag, q = local(x, y, .7), tap = Math.hypot(x - off[0], y - off[1]) < 14; drag = null; if (tap ? !s.on : Math.hypot(q[0], q[2] - .1) < 2.15) void place(s); else put(s); },
  };
  await end; S.hint = null; sfx.bell(); await tween(.3, k => bell.press(Math.sin(k * Math.PI))); await wait(.5); stop();
  return src.filter(s => s.on).map(({ id, v }) => ({ id, v }));
}
