import * as THREE from 'three';
import { onTick, tween, type Vec3 } from '../core/engine';
import { coneBall, coneTop, makeCone } from '../models/cone';
import { makeBall, makeScooper, makeTopping, makeTub } from '../models/icecream';
import { FLAVORS, type FlavorId, type FoodId } from '../models/types';
import { sfx } from './audio';
import { bench, type Bench, type Tool } from './bench';
import { coneOf } from './food';
import { fly, local, nextStage } from './kitchen';
import type { Cooked } from './state';
import { side, side3, tall } from './tall';
import { sweetsDone, sweetTools } from './treats';

/** Casquinha na bancada: tamanho, lugar e o plano, na frente dela, por onde anda o que está na mão. */
const S = 1.12, ZL = [-1.55, .1, 1.8];
/** O que esta etapa usa, para preparar no carregamento. */
export const coneExtras = (): THREE.Object3D[] => [makeCone(FLAVORS).obj];

/**
 * Sorvete de casquinha: ela leva cada bola do pote até a pilha, na ordem do desenho, de baixo para cima; depois a cobertura e o sino.
 * Bola fora da vez volta para o pote e quem balança é o pote certo (regra da bancada, `bench`): nada se perde e não conta como erro.
 */
export async function coneStage(want: FoodId[]): Promise<Cooked[]> {
  const CZ = tall() ? .5 : 1.05, FRONT = CZ + .7, BELL = side(3.35, 2.05), tubAt = (i: number) => side3(-3.35, 0, ZL[i]); // em pé, mais para trás: as fileiras ficam na frente
  const [flavors, sweets] = coneOf(want), n = flavors.length, c = makeCone(flavors), tubs = {} as Record<FlavorId, ReturnType<typeof makeTub>>; let stage!: THREE.Group;
  for (let i = 0; i < n; i++) c.show(i, false);
  await nextStage({ w: 9.6, h: 6.6, z: -.45, pitch: .7, tall: { w: 6.7, h: 8.8, z: .9, pitch: .82 } }, g => {
    stage = g; c.obj.position.set(0, 0, CZ); c.obj.scale.setScalar(S); g.add(c.obj);
    FLAVORS.forEach((id, i) => { const t = tubs[id] = makeTub(id); t.obj.position.set(...tubAt(i)); g.add(t.obj); });
  });
  // a pilha balança quando a bola senta e para sozinha; quanto mais alta, mais balança
  let amp = 0, t = 9; const stop = onTick(dt => { if (t > 3) return; t += dt; const e = amp * Math.exp(-t * 1.7) * (t > 3 ? 0 : 1); c.sway(Math.cos(t * 7) * e * .35, Math.sin(t * 8.5) * e); });
  const b: Bench = {
    stage, bell: BELL, z: CZ, r: .75, top: S * .9,
    /** anda rente à bancada e, na altura da casquinha, sobe por um plano na frente dela: o que está na mão nunca passa por trás da pilha */
    grip(x, y) { const q = local(x, y, 1); if (q[2] >= FRONT) return q; const p = local(x, y, 2), k = Math.min(4.4, (FRONT - q[2]) / (p[2] - q[2])); return [q[0] + (p[0] - q[0]) * k, 1 + k, q[2] + (p[2] - q[2]) * k]; },
    near(x, y) { const q = b.grip!(x, y); return Math.abs(q[0]) < 1.5 && (!tall() || q[2] < FRONT + .7); },
  };
  const scoop = (id: FlavorId, i: number): Tool => { // i = lugar na pilha; -1 = sabor que não está no pedido
    const tub = tubs[id], home = tubAt(FLAVORS.indexOf(id)), o = new THREE.Group(), ball = makeBall(id); o.add(ball, makeScooper()); o.position.set(...home); o.scale.setScalar(S); o.visible = false; stage.add(o);
    return { o, home, body: tub.obj, on: false, want: i >= 0, kind: 'drop', k: 'dessert', say: i ? 'Mais uma bola em cima!' : 'Coloca a bola na casquinha!',
      grab() { o.visible = true; sfx.scoop(); void tween(.3, k => { tub.dig(k); ball.scale.setScalar(Math.max(.01, k)); }); }, undo() { void tween(.3, k => { tub.dig(1 - k); ball.scale.setScalar(Math.max(.01, 1 - k)); }).then(() => { o.visible = false; }); },
      async drop() {
        const p = coneBall(i), to: Vec3 = [p[0] * S, p[1] * S, CZ + p[2] * S]; await fly(o, [to[0], to[1] + .55, to[2]], undefined, .32, .1); await fly(o, to, undefined, .16, 0); ball.visible = false; c.show(i, true); sfx.plop(); b.top = S * coneTop(i + 1); amp = .05 + .045 * i; t = 0;
        void fly(o, [2.5, 5.5, -3], undefined, .4, .3).then(() => { o.visible = false; });
        await tween(.42, k => { const q = Math.sin(k * Math.PI) * (1 - k) * 1.7; for (let j = 0; j <= i; j++) c.squash(j, q * (j === i ? .2 : .07)); }, k => k);
      } };
  };
  const top = coneBall(n - 1), tops = sweetTools(stage, sweets, S, id => makeTopping(id, 1), { y: (top[1] - .87) * S, z: CZ, r: .4 * S, put: t => c.top(t) });
  await bench(b, [...flavors.map(scoop), ...FLAVORS.filter(f => !flavors.includes(f)).map(f => scoop(f, -1)), ...tops]);
  stop(); return [{ id: 'cone', v: 1 }, ...flavors.map(id => ({ id, v: 1 })), ...sweetsDone(tops, sweets)];
}
