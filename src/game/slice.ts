import type * as THREE from 'three';
import { onTick, project, T, tween, wait, type Vec3 } from '../core/engine';
import { mix } from '../core/util';
import { makeHalf, makePile, makeSlicer, SLICER, type SliceId } from '../models/slicer';
import { sfx } from './audio';
import { CFG } from './config';
import { LYING } from './food';
import { rub } from './grate';
import { at, fly, local } from './kitchen';
import { S, say, type Hint } from './state';

/**
 * Calabresa, tomate e cebola no fatiador: um arrasto só, da tigela até a rampa e para lá e para cá em cima da lâmina (o mesmo gesto do ralador, `rub`).
 * As rodelas caem uma a uma na tigela de onde a metade saiu. São as mesmas que depois vão para a pizza, o prato ou o pão, na mesma conta. Com mais de um no pedido, o fatiador fica e só troca o alimento.
 */
const K = 1.2, /** altura e lugar da lâmina */ Y = SLICER.y * K, Z = -.35, /** tamanho da calabresa e da tigela embaixo do fatiador */ BIG = 1.32 * K, BOWL: Vec3 = [0, 0, 1.55], RUN = .62 * K, LIFT = Y + .8;
const TOP = Y - .12, SLOPE = Math.tan(SLICER.tilt);
/** ponto da rampa, no espaço da tigela já embaixo dela */
const under = (d: number, y: number): Vec3 => [0, (Y + (y - Math.sin(SLICER.tilt) * d) * K) / BIG, (Z + Math.cos(SLICER.tilt) * d * K - BOWL[2]) / BIG];

export async function setSlicer(stage: THREE.Group) {
  const tool = makeSlicer(); tool.position.set(0, 4.5, -5); tool.scale.setScalar(K); stage.add(tool); await fly(tool, [0, Y, Z], undefined, .45, .2); sfx.dish();
  return {
    /** o dedo está em cima da rampa? */
    over(x: number, y: number) { const q = local(x, y, LIFT); return Math.abs(q[0]) < 1.3 && Math.abs(q[2] - Z) < 1.5; },
    hint: (home: Vec3) => (): Hint => ({ k: 'slice', a: project(at(home[0], .5, home[2])), via: project(at(0, LIFT, Z - RUN)), b: project(at(0, LIFT, Z + RUN)) }),
    async run(id: SliceId, n: number, o: THREE.Object3D, bowl: THREE.Object3D, held: boolean, burger = false) {
      const pile = makePile(id, n, burger, under(.1, -.12), under(SLICER.down + .1, -.2)), still = onTick(dt => pile.update(dt)), L = LYING[id], { obj, setLeft, setGrip } = o.userData.half as ReturnType<typeof makeHalf>, home: Vec3 = bowl.position.toArray(), s0 = o.scale.x, p0 = obj.position.clone(); let there = false, last = -9; bowl.add(pile.obj);
      void tween(.22, k => { setGrip(k); obj.rotation.set(L.x * (1 - k), L.y * (1 - k), L.z * (1 - k)); obj.position.copy(p0).multiplyScalar(1 - k); o.scale.setScalar(mix(s0, BIG, k)); }); // levanta e encaixa na rampa
      void fly(bowl, BOWL, BIG, .32, .1).then(() => { there = true; }); sfx.plop();
      const { end, stop, to } = rub({
        k: 'slice', o, home, c: [0, Y, Z], top: TOP, lift: LIFT, tilt: 0, rx: 0, rz: RUN, slope: SLOPE, reach: [9, 9], grip: [1.4, 1.8], secs: CFG.fatiar, held, on: true, ready: () => there,
        work(_dt, k) { setLeft(1 - k); while (pile.out < Math.floor(k * n + 1e-6)) { pile.drop(); if (T - last > .06) { last = T; sfx.thin(pile.out); } } },
        idle(_dt, busy) { tool.rotation.z = busy ? Math.sin(T * 40) * .006 : 0; },
      });
      S.hint = () => ({ k: 'slice', a: project(at(0, LIFT, Z)), via: project(at(0, LIFT, Z - RUN)), b: project(at(0, LIFT, Z + RUN)) });
      await end; S.hint = null; say('Quanta rodelinha!'); await wait(.55); sfx.plim(); // as últimas ainda estão caindo
      to[0] = 4.5; to[1] = 4; to[2] = -4; await wait(.3); stop(); still(); o.visible = false; await fly(bowl, home, 1, .45, .5); sfx.dish();
    },
    async away() { await fly(tool, [0, 4.5, -6], undefined, .45, .2); tool.visible = false; },
  };
}
/** O que esta etapa usa, para preparar no carregamento. */
export function sliceExtras(): THREE.Object3D[] { return [makeSlicer(), ...([['pepperoni', false], ['tomato', false], ['tomato', true], ['onion', false], ['onion', true]] as const).flatMap(([id, b]) => { const p = makePile(id, 8, b), h = makeHalf(id, b); p.show(8); h.setGrip(.5); return [h.obj, p.obj]; })]; }
