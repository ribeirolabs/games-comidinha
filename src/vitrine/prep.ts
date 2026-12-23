import * as THREE from 'three';
import { makeWorld, type Shot } from '../core/engine';
import { mat } from '../core/materials';
import { ball } from '../core/shapes';
import { mesh } from '../core/util';
import { makeFood, makeRawEgg } from '../models/foods';
import { makeCutVeg, makeEggBreak, type VegId } from '../models/prep';
import { makeBoard, makePan, makePlate } from '../models/props';
import type { View } from '../vitrine';

type W = ReturnType<typeof makeWorld>;
const bench = (r: number) => { const w = makeWorld(); w.scene.add(mesh(new THREE.PlaneGeometry(40, 20).rotateX(-Math.PI / 2), mat.paint('#c79a68'))); w.setShadow([0, 0, 0], r); return w; };
const put = (w: W, o: THREE.Object3D, x: number, y: number, z: number, s = 1) => { o.position.set(x, y, z); o.scale.setScalar(s); w.scene.add(o); return o; };
const tris = (o: THREE.Object3D) => { let n = 0, d = 0; o.traverse(m => { const k = m as THREE.InstancedMesh; if (k.isMesh) { d++; n += (k.geometry.index?.count ?? k.geometry.attributes.position.count) / 3 * (k.isInstancedMesh ? k.count : 1); } }); return `${n} triângulos, ${d} malhas`; };
/** gaps e serve de uma vez */
const veg = (id: VegId, gap: number, serve: number) => { const f = makeCutVeg(id); f.cut!.setGaps([gap, gap, gap]); f.cut!.serve!(serve); return f; };
/** No jogo: inteiro (com os pontos do corte), aberto e servido sobre a tábua. */
const game = (id: VegId) => (): View => {
  const w = bench(5); put(w, makeBoard(), 0, 0, .05); const S = 1.9;
  [[-1.75, 0, 0], [0, .13, 0], [1.75, 0, 1]].forEach(([x, g, s], i) => {
    const f = veg(id, g, s); put(w, f.obj, x * (i ? 1 : 1), .26, i === 1 ? -.55 : .55, i === 1 ? S : S * .8); if (i !== 1) return; console.warn(id, tris(f.obj));
    for (let c = 0; c < 3; c++) { const z = f.cut!.cutSize(c), m = mat.glow('#ffd84a').clone(); m.depthTest = false; for (const [y, q] of [[z.top, 0], [.03, z.half]]) { const d = mesh(ball(.05, 8, 6), m, [x + f.cut!.cutX(c) * S, .26 + y * S, -.55 + q * S]); d.renderOrder = 9; w.scene.add(d); } }
  });
  return { world: w, shot: { t: [0, .3, -.05], w: 11.1, h: 5.9, pitch: .82 } };
};
/** De perto: em cima, inteiro de foods.ts e o cortável fechado; embaixo, aberto e servido. */
const near = (id: VegId, dx = .85) => (): View => {
  const w = bench(3), o = makeFood(id).obj; put(w, o, -dx, 0, -.75); if (id === 'broccoli') { o.rotation.order = 'YXZ'; o.rotation.set(0, 0, Math.PI / 2); o.position.set(-dx + .47, .44, -.75); }
  put(w, veg(id, 0, 0).obj, dx, 0, -.75); put(w, veg(id, .13, 0).obj, -dx, 0, .6); put(w, veg(id, 0, 1).obj, dx, 0, .6);
  return { world: w, shot: { t: [0, .15, 0], w: 3.8, h: 2.7, pitch: .82 } };
};
const ovo = (ks: number[], shot: Shot) => (): View => {
  const w = bench(6); ks.forEach((k, i) => { const x = (i % 4 - 1.5) * 3.1, z = (Math.floor(i / 4) - .5) * 3.3, e = makeEggBreak(); e.setTime(k); put(w, makePan(), x, 0, z); put(w, e.obj, x, .12, z); if (!i) console.warn('ovo', tris(e.obj)); });
  return { world: w, shot };
};
export const views: Record<string, () => View> = {
  tomate: game('tomato'), cenoura: game('carrot'), brocolis: game('broccoli'),
  tomatePerto: near('tomato'), cenouraPerto: near('carrot', .9), brocolisPerto: near('broccoli', .9),
  meio: () => { const w = bench(4); (['tomato', 'carrot', 'broccoli'] as VegId[]).forEach((id, j) => [.25, .5, .75].forEach((k, i) => put(w, veg(id, .13, k).obj, (i - 1) * 1.9, 0, (j - 1) * 1.4))); return { world: w, shot: { t: [0, .2, 0], w: 6.4, h: 4.4, pitch: .82 } }; },
  pratos: () => { const w = bench(4); (['tomato', 'carrot', 'broccoli'] as VegId[]).forEach((id, i) => { put(w, makePlate(1), (i - 1) * 2.4, 0, 0); put(w, veg(id, 0, 1).obj, (i - 1) * 2.4, .08, 0); }); return { world: w, shot: { t: [0, .2, 0], w: 12, h: 5, pitch: .3 } }; },
  ovo: ovo([.08, .2, .4, .5, .57, .62, .66, .72], { t: [0, .4, .1], w: 12.8, h: 7.4, pitch: .82 }),
  ovo2: ovo([.33, .5, .55, .6, .68, .74, .88, 1], { t: [0, .4, .1], w: 12.8, h: 7.4, pitch: .82 }),
  ovoFim: () => { const w = bench(4), e = makeEggBreak(), a = makeEggBreak(), r = makeRawEgg(); e.setTime(1); put(w, makePan(), -1.5, 0, .4); put(w, e.obj, -1.5, .12, .4); put(w, makePan(), 1.3, 0, .4); put(w, makeFood('egg', 0).obj, 1.3, .12, .4); put(w, a.obj, -1.2, -1.4, -1.6); put(w, r, 1.2, 0, -1.6); return { world: w, shot: { t: [0, .3, -.2], w: 6, h: 4.4, pitch: .82 } }; },
};
