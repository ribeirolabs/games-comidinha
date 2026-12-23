import * as THREE from 'three';
import { makeWorld, photo, type Shot } from '../core/engine';
import { contact, mat } from '../core/materials';
import { lathe, rbox } from '../core/shapes';
import { rep, woodTex } from '../core/textures';
import { mesh } from '../core/util';
import { makeFood, makePotRice, makeRawEgg, makeRiceBowlRaw } from '../models/foods';
import type { MealId } from '../models/types';
import type { View } from '../vitrine';

const bench = (r = 5) => {
  const w = makeWorld(), f = woodTex('banc', '#d9b083', '#b98752', 5);
  w.scene.add(mesh(new THREE.PlaneGeometry(24, 14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: rep(f.map, 3, 2), normalMap: rep(f.normalMap, 3, 2), roughness: .65 })));
  w.scene.add(mesh(new THREE.PlaneGeometry(24, 8), mat.paint('#a9c2b4'), [0, 4, -3.3])); w.setShadow([0, 0, 0], r); return w;
};
type W = ReturnType<typeof makeWorld>;
const put = (w: W, o: THREE.Object3D, x: number, z: number, y = 0, s = 1, ry = 0, c = .5) => { o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = ry; w.scene.add(o); if (c) { const k = contact(c * s); k.position.set(x, y + .006, z); w.scene.add(k); } return o; };
const plate = (r: number) => mesh(lathe([[0, 0], [r * .6, 0], [r * .7, .03], [r, .13], [r * .99, .155], [r * .72, .07], [0, .06]], 64), mat.ceramic('#f4ece0'));
const three = (id: MealId, dx: number, shot: Shot, y = 0) => (): View => { const w = bench(3.5); [0, 1, 2].forEach(i => put(w, makeFood(id, i).obj, (i - 1) * dx, 0, y, 1, 0, 0)); return { world: w, shot }; };

export const views: Record<string, () => View> = {
  todas: () => {
    const w = bench(4);
    put(w, makeFood('fish').obj, -1.9, -.7, 0, 1, 0, 0); put(w, makeFood('egg').obj, .3, -.7, 0, 1, 0, 0); put(w, makeFood('rice').obj, 1.95, -.8); put(w, makeRiceBowlRaw(), 3.4, -.8);
    put(w, makeFood('broccoli').obj, -2.6, .9, 0, 1, 0, .25); put(w, makeFood('tomato').obj, -1.3, .9, 0, 1, 0, .4); put(w, makeFood('carrot').obj, .2, .95, 0, 1, 0, 0); put(w, makeRawEgg(), 1.6, .9, 0, 1, 0, .25);
    const p = makePotRice(); p.setDone(1); put(w, p.obj, 3, .9, -.5, 1, 0, 0);
    return { world: w, shot: { t: [.3, .3, .05], w: 8, h: 4.2, pitch: .7 } };
  },
  peixes: () => { const w = bench(3.5); [0, 1, 2].forEach(i => put(w, makeFood('fish', i).obj, (i - 1) * 2.5 - .15, 0, 0, 1, 0, 0)); return { world: w, shot: { t: [0, .2, 0], w: 7.7, h: 3, pitch: .82 } }; },
  meio: () => { const w = bench(3.5); [.35, .7, 1.4, 1.7].forEach((v, i) => put(w, makeFood('fish', v).obj, (i % 2 - .5) * 2.6 - .15, i < 2 ? -.8 : .8, 0, 1, 0, 0)); return { world: w, shot: { t: [0, .2, 0], w: 5.4, h: 3.6, pitch: .82 } }; },
  perto: () => { const w = bench(2); put(w, makeFood('fish', 0).obj, -.15, 0, 0, 1, 0, 0); return { world: w, shot: { t: [0, .2, 0], w: 2.7, h: 1.6, pitch: .75 } }; },
  pertoPonto: () => { const w = bench(2); put(w, makeFood('fish', 1).obj, -.15, 0, 0, 1, 0, 0); return { world: w, shot: { t: [0, .2, 0], w: 2.7, h: 1.6, pitch: .75 } }; },
  zoom: () => { const w = bench(2); const f = makeFood('fish', 1); f.cut!.setGaps([.13, .13, .13, .13]); put(w, f.obj, -.15, 0, 0, 1, 0, 0); return { world: w, shot: { t: [.35, .2, 0], w: 1.8, h: 1.2, pitch: .6, yaw: .35 } }; },
  aberto: () => { const w = bench(3); [0, 1].forEach(i => { const f = makeFood('fish', i); f.cut!.setGaps([.13, .13, .13, .13]); put(w, f.obj, -.15, i ? .8 : -.7, 0, 1, 0, 0); }); return { world: w, shot: { t: [0, .2, 0], w: 3.4, h: 3, pitch: .6, yaw: .35 } }; },
  cozinha: () => {
    const w = bench(5); w.scene.add(mesh(rbox(5.4, .26, 3.1, .08), mat.wood('claro'), [0, .13, 0]));
    const f = makeFood('fish', 0); f.cut!.setGaps([.13, .13, 0, 0]); put(w, f.obj, -.25, 0, .26, 1.75, 0, 0);
    put(w, makeFood('rice').obj, 4, -.6); put(w, makeFood('broccoli').obj, -4.1, -.8, 0, 1, 0, .25); put(w, makeFood('tomato').obj, -4.3, .4, 0, 1, 0, .4); put(w, makeFood('carrot').obj, 4.1, .9, 0, 1, .4, 0);
    return { world: w, shot: { t: [0, .3, -.05], w: 11.1, h: 5.9, pitch: .82 } };
  },
  prato: () => {
    const w = bench(3); w.scene.add(plate(1.9)); put(w, makeFood('fish').obj, -.35, .45, .1, 1, 0, 0); put(w, makeFood('rice').obj, .75, -.75, .08, .9, 0, .45); put(w, makeFood('broccoli').obj, -.7, -.75, .08, .8, 0, .2); put(w, makeFood('tomato').obj, 1.25, .35, .1, .7, 0, .3);
    return { world: w, shot: { t: [0, .3, 0], w: 5, h: 3.6, pitch: .7 } };
  },
  ovos: three('egg', 1.8, { t: [0, .1, 0], w: 5.6, h: 2.6, pitch: .8 }),
  arroz: () => {
    const w = bench(4); [0, 1, 2].forEach(i => { put(w, makeFood('rice', i).obj, (i - 1) * 1.9, -1); const p = makePotRice(); p.setDone([0, 1, 2][i]); w.scene.add(mesh(lathe([[.95, 0], [.95, .87], [.88, .87], [.86, 0]], 48), mat.enamel('#c9553f'), [(i - 1) * 2.1, 0, 1.1])); put(w, p.obj, (i - 1) * 2.1, 1.1, 0, 1, 0, 0); });
    return { world: w, shot: { t: [0, .4, .1], w: 6.8, h: 4.6, pitch: .85 } };
  },
  legumes: () => { const w = bench(3); put(w, makeFood('broccoli').obj, -1.5, 0, 0, 1, 0, .25); put(w, makeFood('tomato').obj, -.4, 0, 0, 1, 0, .4); put(w, makeFood('carrot').obj, .95, .05, 0, 1, 0, 0); put(w, makeRawEgg(), 2, 0, 0, 1, 0, .25); return { world: w, shot: { t: [.2, .4, 0], w: 4.8, h: 2, pitch: .55 } }; },
  icones: () => {
    const ids: [MealId, number][] = [['fish', 0], ['fish', 1], ['fish', 2], ['egg', 0], ['egg', 1], ['egg', 2], ['rice', 0], ['rice', 1], ['rice', 2], ['broccoli', 1], ['tomato', 1], ['carrot', 1]];
    const div = document.createElement('div'); div.style.cssText = 'position:fixed;inset:0;background:#fff6e6;display:grid;grid-template-columns:repeat(6,110px);place-content:center;gap:20px;z-index:9';
    for (const [id, d] of ids) { const o = makeFood(id, d).obj, S: Partial<Record<MealId, Shot>> = { fish: { t: [.15, .2, 0], w: 2.4, h: 1.9, pitch: .95 }, egg: { t: [0, .1, 0], w: 1.75, h: 1.6, pitch: .95 }, rice: { t: [0, .42, 0], w: 1.5, h: 1.4, pitch: .45 }, broccoli: { t: [0, .47, 0], w: 1.2, h: 1.15, pitch: .35 }, tomato: { t: [0, .36, 0], w: 1.05, h: 1, pitch: .5 }, carrot: { t: [0, .18, 0], w: 1.4, h: 1.2, pitch: .9 } };
      const im = new Image(100, 100); im.src = photo(o, S[id]!, 200); div.append(im); }
    document.body.append(div); return { world: bench(), shot: { t: [0, 0, 0], w: 5, h: 5, pitch: .5 } };
  },
};
