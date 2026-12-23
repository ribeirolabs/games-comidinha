import * as THREE from 'three';
import { onTick, tween } from '../core/engine';
import { ACAI_NOZZLE, ACAI_RIM, makeAcai, makeAcaiScoop, makeAcaiSource, makeAcaiTub } from '../models/acai';
import { makePlate } from '../models/props';
import { ACAI_TOPS, type AcaiTopId, type FoodId } from '../models/types';
import { sfx } from './audio';
import { bench, type Tool } from './bench';
import { ACAI, acaiTops } from './food';
import { fly, nextStage } from './kitchen';
import type { Cooked } from './state';
import { either, side, side3 } from './tall';

const PZ = .1, Y0 = .14, SAY: Record<AcaiTopId, string> = { milkpowder: 'Agora o leite em pó!', syrup: 'Agora a calda!', banana: 'Agora a banana!', berry: 'Agora o morango!', candy: 'Agora os confeitos!' };
/** O que esta etapa usa, para preparar no carregamento. */
export const acaiExtras = (): THREE.Object3D[] => [makeAcai(ACAI_TOPS).obj, makeAcaiTub().obj, makeAcaiScoop().obj, ...ACAI_TOPS.flatMap(id => { const s = makeAcaiSource(id); return s.rest ? [s.o, s.rest] : [s.o]; })];
/** Três coberturas à vista: as do pedido e mais alguma, sorteada, sem mudar a ordem. */
function shown(want: AcaiTopId[]) { const rest = ACAI_TOPS.filter(i => !want.includes(i)); while (rest.length && rest.length + want.length > 3) rest.splice(Math.floor(Math.random() * rest.length), 1); return ACAI_TOPS.filter(i => want.includes(i) || rest.includes(i)); }

/**
 * Açaí: um arrasto leva a colherada do balde para a tigela, e ele assenta sozinho; depois ela passa cada cobertura por cima, já pronta no potinho.
 * Cai só onde ela passou, e fica assim até a mesa (`Cooked.sauce`). Potinho que não está no pedido, ou fora da vez, volta e o certo balança (`bench`).
 */
export async function acaiStage(want: FoodId[]): Promise<Cooked[]> {
  const tops = acaiTops(want), a = makeAcai(tops), tub = makeAcaiTub(), scoop = makeAcaiScoop(), home = side3(-3.3, 0, .25), ZR = either([-1.85, -.6, .65], [-2.15, -.78, .58]), TUB = either(1.12, .98); home[2] += either(0, .08); let stage!: THREE.Group; a.setFill(0);
  await nextStage({ w: 9.6, h: 6, z: -.5 }, g => {
    stage = g; const p = makePlate(1.8); p.position.set(0, 0, PZ); a.obj.position.set(0, Y0, PZ); a.obj.scale.setScalar(ACAI); tub.obj.position.set(...home); tub.obj.scale.setScalar(TUB);
    scoop.obj.position.set(...home); scoop.obj.scale.setScalar(1.35); scoop.obj.visible = false; g.add(p, a.obj, tub.obj, scoop.obj);
  });
  const o = scoop.obj, size = (k: number) => scoop.ball.scale.setScalar(Math.max(.01, k * 1.02)), first: Tool = {
    o, home, body: tub.obj, on: false, want: true, kind: 'drop', k: 'dessert', say: 'Coloca o açaí na tigela!',
    grab() { o.visible = true; sfx.scoop(); void tween(.3, k => { tub.dig(k); size(k); }); }, undo() { void tween(.3, k => { tub.dig(1 - k); size(1 - k); }).then(() => { o.visible = false; }); },
    async drop() {
      await fly(o, [0, Y0 + 1.9 * ACAI, PZ], undefined, .35, .3); scoop.ball.visible = false; let hit = false; void fly(o, [2.5, 5.5, -3], undefined, .45, .3).then(() => { o.visible = false; });
      await tween(1.5, k => { a.setFill(k); if (k > .25 && !hit) { hit = true; sfx.plop(); sfx.cream(); } }, k => k);
    },
  };
  const tools = shown(tops).map((id, i): Tool => {
    const s = makeAcaiSource(id), h = side3(3.35, 0, ZR[i]), on = tops.includes(id), hold = new THREE.Group(); hold.add(s.o); let pouring = 0, seen = 0;
    if (s.rest) { s.rest.position.set(...h); stage.add(s.rest); h[1] = .46; } hold.position.set(...h); stage.add(hold);
    shakes.push(dt => { pouring = Math.max(0, pouring - dt); s.o.position.x = pouring && id !== 'syrup' ? Math.sin(seen += dt * 34) * .035 : 0; });
    return { o: hold, home: h, body: s.rest && !on ? s.rest : undefined, on: false, want: on, kind: 'pour', k: 'pour', say: SAY[id], pour: {
      tip: s.tip, lip: s.lip, y: Y0 + (ACAI_NOZZLE + .03) * ACAI, wide: true, sound: id === 'syrup' ? sfx.squeeze : id === 'milkpowder' ? sfx.spread : sfx.grains, got: () => a.got(id),
      paint(x, z, dt) { pouring = .12; const k = a.paint(id, x / ACAI, z / ACAI, dt); s.left(1 - k); return k; },
    } };
  });
  const stop = onTick(dt => { a.update(dt); for (const f of shakes) f(dt); });
  await bench({ stage, bell: side(3.35, 2.05), z: PZ, r: 1.35, top: Y0 + (ACAI_RIM + .15) * ACAI }, [first, ...tools]);
  stop(); shakes.length = 0; return [{ id: 'acai', v: 1 }, ...tops.map(id => ({ id, v: 1, sauce: a.got(id) }))];
}
/** o potinho treme enquanto a cobertura cai */
const shakes: ((dt: number) => void)[] = [];
