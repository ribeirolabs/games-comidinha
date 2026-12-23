import * as THREE from 'three';
import { makeWorld, photo, type Shot } from '../core/engine';
import { ballAt, digAt, makeBall, makeCup, makeIceCream, makeScooper, makeSweet, makeTopping, makeTub } from '../models/icecream';
import { makeKitchenRoom, makeKitchenWorld, makePlate } from '../models/props';
import { FLAVORS, SWEETS, type FlavorId, type SweetId } from '../models/types';
import type { View } from '../vitrine';

const K: Shot = { t: [0, .3, .1], w: 11, h: 6, pitch: .84 }, S = 1.5;
const N = (w: number, t: [number, number, number] = [0, .8, 0], pitch = .84): Shot => ({ t, w, h: w * .66, pitch });
const world = () => { const w = makeKitchenWorld(); w.scene.add(makeKitchenRoom()); return w; };
type W = ReturnType<typeof world>;
const put = <T extends THREE.Object3D>(w: W, o: T, x: number, y: number, z: number, s = 1) => { o.position.set(x, y, z); o.scale.setScalar(s); w.scene.add(o); return o; };
const tris = (n: string, o: THREE.Object3D) => { let k = 0, d = 0; o.traverse(m => { const q = m as THREE.InstancedMesh; if (q.isMesh && q.visible) { d++; k += (q.geometry.index?.count ?? q.geometry.attributes.position.count) / 3 * (q.isInstancedMesh ? q.count : 1); } }); console.warn(n, `${k} triângulos, ${d} malhas`); };
/** montada em pedaços, como na partida */
const built = (fl: FlavorId[], sw: SweetId[] = [], k = 1) => { const g = new THREE.Group(); g.add(makeCup()); fl.forEach((f, i) => { const b = makeBall(f); b.position.set(...ballAt(i, fl.length)); g.add(b); }); for (const s of sw) { const t = makeTopping(s, fl.length); t.setTime(k); g.add(t.obj); } return g; };
const ready = (fl: FlavorId[], sw: SweetId[], e = 0) => { const c = makeIceCream(fl, sw); c.setEaten(e); return c.obj; };
const scene = (shot: Shot, f: (w: W) => void) => (): View => { const w = world(); f(w); return { world: w, shot }; };
const three = (w: W, l: THREE.Object3D[], d = 3.2, s = S, z = .2) => l.forEach((o, i) => { const x = (i - (l.length - 1) / 2) * d; put(w, makePlate(1.4), x, 0, z); put(w, o, x, .14, z, s); });
/** dedo passando de x0 a x1 em meio segundo (o tempo da foto); no fim ainda está pintando */
const finger = (shot: Shot, l: { fl: FlavorId[]; sw: SweetId; x0: number; x1: number; z?: number; stop?: number; fill?: boolean }[]) => (): View => {
  const w = world(), t = l.map(q => { const o = makeTopping(q.sw, q.fl.length); o.setTime(0); return o; }), c = l.map(() => 0); let n = 0; three(w, l.map((q, i) => { const g = built(q.fl); g.add(t[i].obj); return g; }));
  return { world: w, shot, update(dt) { n += dt; l.forEach((q, i) => { const k = n / .5; if (k <= (q.stop ?? 2)) c[i] = t[i].paint(q.x0 + (q.x1 - q.x0) * Math.min(1, k), q.z ?? 0, dt * 2); else if (q.fill) t[i].fill(1); }); if (n > .48) console.warn('cobertura', c.map(v => v.toFixed(2)).join(' ')); } };
};
const icons = (px: number) => (): View => {
  const w = makeWorld(), box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;background:#fdf3e4;display:flex;flex-wrap:wrap;align-items:flex-start;gap:6px;padding:8px;z-index:9;align-content:flex-start';
  const add = (o: THREE.Object3D, s: Shot) => { for (const q of [px, 170]) { const i = new Image(); i.src = photo(o, s, q); i.style.cssText = `width:${q}px;height:${q}px`; box.append(i); } };
  for (const f of FLAVORS) add(makeBall(f), { t: [0, -.03, 0], w: 1.15, h: 1.15, pitch: .6 }); add(makeCup(), { t: [0, .4, 0], w: 1.7, h: 1.7, pitch: .5 }); for (const s of SWEETS) add(makeSweet(s), { t: [0, .33, 0], w: 1.3, h: 1.3, pitch: .7 }); add(ready(['strawberry', 'chocolate'], SWEETS), { t: [0, .75, 0], w: 2, h: 2, pitch: .5 });
  document.body.append(box); return { world: w, shot: K };
};
export const views: Record<string, () => View> = {
  potes: scene(K, w => FLAVORS.forEach((f, i) => [0, .5, 1].forEach((k, j) => { const t = makeTub(f); t.dig(k); put(w, t.obj, (i - 1) * 3.4 + (j - 1) * .85, 0, j === 1 ? 1.3 : -.5); if (!i && !j) tris('pote', t.obj); }))),
  potePerto: scene(N(3.4, [0, .3, 0]), w => [0, 1].forEach(k => { const t = makeTub(k ? 'strawberry' : 'vanilla'); t.dig(k); put(w, t.obj, k * 1.6 - .8, 0, 0); })),
  boleador: scene(K, w => { put(w, makeScooper(), -3.4, 1, .5, S); tris('boleador', makeScooper()); put(w, makeScooper(), .2, 1, .5, S); put(w, makeBall('strawberry'), .2, 1, .5, S); const t = makeTub('chocolate'), d = digAt(.7); t.dig(.7); put(w, t.obj, 3.2, 0, .6); put(w, makeScooper(), 3.2 + d[0], d[1], .6 + d[2], .6); }),
  conchaPerto: scene(N(3.4, [.3, .9, 0]), w => { put(w, makeScooper(), 0, .9, .2); }),
  uma: scene(K, w => { three(w, FLAVORS.map(f => built([f]))); tris('bola', makeBall('vanilla')); tris('taça', makeCup()); }),
  duas: scene(K, w => three(w, [built(['strawberry', 'chocolate']), built(['chocolate', 'vanilla']), built(['vanilla', 'strawberry'])])),
  iguais: scene(K, w => three(w, FLAVORS.map(f => built([f, f])))),
  bolaPerto: scene(N(4.2, [0, .4, 0]), w => FLAVORS.forEach((f, i) => put(w, makeBall(f), (i - 1) * 1.3, .45, 0, 1.2))),
  granulado: scene(K, w => three(w, [.35, .7, 1].map(k => built(['vanilla', 'chocolate'], ['sprinkles'], k)))),
  calda: scene(K, w => three(w, [.3, .65, 1].map(k => built(['vanilla', 'chocolate'], ['syrup'], k)))), calda1: scene(K, w => three(w, [.3, .65, 1].map((k, i) => built([FLAVORS[i]], ['syrup'], k)))),
  cereja: scene(K, w => three(w, [.3, .65, 1].map(k => built(['strawberry', 'vanilla'], ['cherry'], k)))), cereja1: scene(K, w => three(w, [.3, .65, 1].map(k => built(['chocolate'], ['cherry'], k)))),
  /** só um lado pintado, com o dedo ainda ali */
  metade: finger(K, [{ fl: ['vanilla', 'strawberry'], sw: 'syrup', x0: -.7, x1: -.25 }, { fl: ['vanilla', 'chocolate'], sw: 'sprinkles', x0: -.7, x1: -.25 }, { fl: ['strawberry'], sw: 'syrup', x0: -.45, x1: -.12 }]),
  metadePerto: finger(N(6, [0, 1, .2]), [{ fl: ['vanilla', 'strawberry'], sw: 'syrup', x0: -.7, x1: -.25 }, { fl: ['vanilla', 'chocolate'], sw: 'sprinkles', x0: -.7, x1: -.25 }]),
  /** passada inteira de um lado ao outro (o console diz quanto cobriu) */
  passada: finger(K, [{ fl: ['vanilla', 'chocolate'], sw: 'syrup', x0: -.75, x1: .75 }, { fl: ['vanilla', 'chocolate'], sw: 'sprinkles', x0: -.75, x1: .75 }, { fl: ['strawberry'], sw: 'syrup', x0: -.4, x1: .4 }]),
  /** pintou metade e completou: tem que ficar igual à taça do lado (setTime 1) */
  completa: (): View => { const v = finger(N(8.6, [0, .9, .2]), [{ fl: ['vanilla', 'strawberry'], sw: 'syrup', x0: -.7, x1: -.2, stop: .6, fill: true }, { fl: ['vanilla', 'strawberry'], sw: 'syrup', x0: 9, x1: 9, stop: .1, fill: true }])(); return v; },
  prontas: scene(K, w => { three(w, [ready(['strawberry', 'chocolate'], SWEETS), ready(['chocolate'], ['syrup', 'cherry']), ready(['vanilla', 'chocolate'], ['syrup', 'sprinkles'])]); const a = performance.now(), c = makeIceCream(['strawberry', 'chocolate'], SWEETS).obj; console.warn('outra taça', performance.now() - a, 'ms'); tris('taça pronta', c); }),
  perto: scene(N(3.4, [0, 1.1, .2]), w => three(w, [ready(['strawberry', 'chocolate'], SWEETS)])),
  igual: scene(N(6.4, [0, .9, .2]), w => three(w, [built(['strawberry', 'chocolate'], SWEETS), ready(['strawberry', 'chocolate'], SWEETS)])),
  comida: scene(K, w => three(w, [.3, .55, .85].map(k => ready(['strawberry', 'chocolate'], SWEETS, k)))), comida1: scene(K, w => three(w, [.25, .55, .85].map(k => ready(['vanilla'], ['syrup', 'sprinkles'], k)))), comidaFim: scene(K, w => three(w, [.05, .7, 1].map(k => ready(['vanilla', 'strawberry'], SWEETS, k)))), comidaPerto: scene(N(5.6, [0, .8, .2]), w => three(w, [.35, .65].map(k => ready(['strawberry', 'chocolate'], ['syrup', 'sprinkles'], k)), 2.8)),
  fontes: scene(K, w => { SWEETS.forEach((s, i) => { put(w, makeSweet(s), (i - 1) * 2.6, 0, .2); tris(s, makeSweet(s)); }); }), fontesPerto: scene(N(4.2, [0, .3, 0]), w => SWEETS.forEach((s, i) => put(w, makeSweet(s), (i - 1) * 1.25, 0, 0))),
  salao: scene({ t: [0, .5, 0], w: 13.3, h: 7.1, pitch: .5 }, w => ([[['strawberry'], ['cherry']], [['chocolate', 'vanilla'], ['syrup']], [['vanilla', 'strawberry'], SWEETS]] as [FlavorId[], SweetId[]][]).forEach(([f, s], i) => { put(w, makePlate(.55), -1.5 + i * 1.5, 0, 0); put(w, ready(f, s), -1.5 + i * 1.5, .05, 0, .5); })),
  icones: icons(80),
};
