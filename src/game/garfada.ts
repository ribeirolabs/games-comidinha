import * as THREE from 'three';
import { onTick, tween } from '../core/engine';
import { mix, PI, smoothstep as sm } from '../core/util';
import { FORKS } from '../models/comido';
import type { Forkful } from '../models/garfada';
import type { Person } from '../models/types';
import { sfx } from './audio';

/**
 * O cliente come o macarrão em garfadas: desce, enrola, sobe com fios pendurados, boca, sluuurp. O slurp e a mastigada continuam enquanto o garfo volta.
 * Tudo depende só do tempo `t`; a pessoa acompanha a ponta do garfo e responde onde ela ficou de verdade.
 */
/** Momentos de uma garfada, em segundos: chegou no ninho, enrolou, subiu, na boca, dentro da boca. ONE = de uma garfada à outra. */
const DOWN = .19, ROLL = .7, UP = .92, LIPS = 1.03, IN = 1.1, ONE = 1.26, SLURP = .42;
/** quanto o garfo entra no ninho em cada garfada (o meio é mais alto) */
const DEEP = [.34, .24, .22, .22];
/** Prato puxado para perto, na frente do cliente. */
const NEAR = .97;
/** enrola em ritmo quase constante: os fios somem do prato enquanto o novelo cresce */
const roll = (u: number) => { const k = Math.min(1, Math.max(0, (u - DOWN + .02) / (ROLL - DOWN + .02))); return .6 * k + .4 * k * k * (3 - 2 * k); };
const NEST = new THREE.Vector3(.3, -.78, .5), SIDE = new THREE.Vector3(.86, -.12, .3), FACE = new THREE.Vector3(.72, .32, -.6);
export const eatTime = (all: boolean) => (all ? FORKS.length : 1) * ONE + .28;

/** Prepara a refeição; `at(t)` põe tudo no instante t, antes de a pessoa se mexer, e `after(dt)` prende o novelo ao garfo, depois. */
export function pastaMeal(p: Person, dish: THREE.Object3D, f: Forkful, all: boolean) {
  const N = all ? FORKS.length : 1, v = () => new THREE.Vector3(), D = p.dine = { at: v(), dir: SIDE.clone(), mouth: 0, deep: 0, spin: 0, gape: 0, wide: 1, chew: 0, lean: .1, tip: v(), aim: SIDE.clone(), lips: v() };
  const nest = v(), high = v(), tip = v(), was = v(), aim = v(), lips = v(), q = new THREE.Quaternion(), z0 = dish.position.z; let now = 0, wind = 0, slurp = 0, len = 0, inside = false, fresh = true, dx = 0, dz = 0, heard = -1;
  f.size(all ? 1 : .72);
  const spot = (i: number, y: number, o: THREE.Vector3) => f.obj.localToWorld(o.set(FORKS[i][3], y, FORKS[i][4]));
  const at = (t: number) => {
    now = t; dish.position.z = mix(z0, p.obj.position.z + NEAR, sm(0, .26, t)); f.obj.updateWorldMatrix(true, false);
    const i = Math.min(N - 1, Math.floor(t / ONE)), u = t - i * ONE, back = i ? u + ONE : 9; // back = tempo desde a garfada anterior
    // caminho: do alto para o ninho e de volta ao alto; de lá para a boca
    const h = u < ROLL ? 1 - sm(0, DOWN, u) : sm(ROLL, UP, u), nx = Math.min(N - 1, i + 1), go = sm(IN, ONE, u); spot(i, DEEP[i] + .05 * sm(DOWN, ROLL, u), nest); spot(i, 1.18, high); high.z -= .08; if (go > 0) high.lerp(spot(nx, 1.18, tip).setZ(tip.z - .08), go);
    D.at.copy(nest).lerp(high, h); D.at.z -= .05 * Math.sin(h * PI);
    D.mouth = sm(UP - .05, LIPS, u) * (1 - sm(IN + .03, ONE - .02, u)); D.deep = mix(-.07, .17, sm(LIPS - .03, IN, u)) * (1 - sm(IN + .03, IN + .12, u));
    const side = u < ROLL ? sm(DOWN, 0, u) : sm(ROLL - .04, UP - .06, u); D.dir.copy(NEST).lerp(SIDE, side).lerp(FACE, D.mouth).normalize();
    D.spin = -PI * 6 * (i + sm(DOWN - .04, UP, u)); D.lean = mix(.46, .1, Math.max(D.mouth, h * .55));
    // boca: abre para o garfo, faz bico no slurp e mastiga até a próxima
    const s = u > IN - .03 ? u - IN + .03 : back - IN + .03, open = sm(UP - .06, LIPS - .02, u) * (1 - sm(IN + .02, IN + .1, u)), o = s >= 0 && s < SLURP + .06 ? sm(.05, .12, s) * (1 - sm(SLURP - .02, SLURP + .06, s)) : 0;
    D.gape = Math.max(open * 1.2, o * .6); D.wide = mix(.38, 1.12, open); D.chew = sm(SLURP, SLURP + .1, s) * (1 - open) * (s < 5 ? 1 : 0);
    // ninho, novelo e fios pendurados
    const up = u >= UP + .02; f.eat(up ? i + 1 : i, up ? 0 : roll(u) * .999, sm(ROLL + .08, UP, u)); if (!all && up) f.eat(1, 0);
    wind = u < IN + .01 ? roll(u - .04) : 0; inside = u >= LIPS || u < ROLL; slurp = s >= 0 ? s / SLURP : 0; len = u < ROLL && s < SLURP ? .86 : .86 * sm(ROLL, UP, u);
    const k = i * 8 + (u < DOWN ? 0 : u < ROLL ? 1 : u < IN ? 2 : u < IN + .35 ? 3 : 4); if (k !== heard) { heard = k; if (k % 8 === 1) sfx.twirl(); else if (k % 8 === 3) sfx.slurp(); else if (k % 8 === 0 && i) sfx.munch(); }
  };
  const after = (dt: number) => {
    const toNest = (w: THREE.Vector3, o: THREE.Vector3) => f.obj.worldToLocal(o.copy(w)); toNest(D.tip, tip); f.obj.getWorldQuaternion(q).invert(); aim.copy(D.aim).applyQuaternion(q); toNest(D.lips, lips);
    if (fresh) { was.copy(tip); fresh = false; } const r = 1 - Math.exp(-dt * 12), g = dt > 0 ? .09 / dt : 0; dx += ((was.x - tip.x) * g - dx) * r; dz += ((was.z - tip.z) * g - dz) * r; was.copy(tip);
    f.gather(tip, aim); f.hold(tip, aim, -D.spin, wind);
    if (inside) { dx *= .8; dz *= .8; f.hang(lips, len, slurp, .05, now, dx * .3, .02); } else f.hang(aim.multiplyScalar(-.1).add(tip), len, 0, .13, now, dx, dz);
  };
  return { at, after, end() { p.dine = undefined; f.hold(tip, aim, 0, 0); f.hang(lips, 0, 1, 0, 0, 0, 0); f.eat(N, 0); } };
}
/** `all` = come tudo; senão, só prova. `last` = no último sluuurp, para a câmera já ir voltando. */
export async function eatPasta(p: Person, dish: THREE.Object3D, f: Forkful, all: boolean, last: () => void) {
  const m = pastaMeal(p, dish, f, all), T = eatTime(all), stop = onTick(dt => m.after(dt)); m.at(0); let back = false; await tween(T, k => { m.at(k * T); if (!back && k * T > T - .45) { back = true; last(); } }, k => k); stop(); m.end(); sfx.munch();
}
