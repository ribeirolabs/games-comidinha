import * as THREE from 'three';
import { plated } from '../game/food';
import { thumb } from '../game/ui';
import { makeMixBowl, makeSpoon } from '../models/carbonara';
import { GRATER, makeCheeseBlock, makeGrater, makeShreds } from '../models/grater';
import { makeMince, makeNoodles } from '../models/noodles';
import { makeLadle, makePizza, makeSauceBowl, makeWhiteBowl } from '../models/pizza';
import { BLUE, makeKitchenRoom, makeKitchenWorld, makePan, makePlate } from '../models/props';
import { NOODLES, type FoodId } from '../models/types';
import type { View } from '../vitrine';
import { grid } from './carbonara';

const near = (h: number, y = .5) => ({ t: [0, y, 0] as [number, number, number], w: h * 1.45, h, pitch: .82 });
const put = (g: THREE.Object3D, o: THREE.Object3D, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); g.add(o); return o; };
const plate = (id: FoodId, v = 1) => plated([{ id, v }]);
/** ralador em cima da comida, com o pedaço no meio do caminho */
const rub = (g: THREE.Group, y: number, k: number) => { put(g, makeGrater(), 0, y, -.5); const b = makeCheeseBlock(); b.setLeft(1 - .58 * k); b.obj.rotation.x = GRATER.tilt; put(g, b.obj, -.2, y + .05, -.5); const r = makeShreds(); g.add(r.obj); let n = 0; return (dt: number) => { for (n += dt * 34; n > 1; n--) { const a = Math.random() * 6.28, d = Math.random() * .9; r.emit(-.2 + (Math.random() - .5) * .7, y - .06, -.5, Math.cos(a) * d, Math.sin(a) * d, .2); } r.update(dt); }; };
export const views: Record<string, () => View> = {
  pratos: () => grid(4, (g, i) => { g.add(plate(NOODLES[i]).obj); }, 4, 3.9, 2, { t: [0, .3, 0], w: 12, h: 8.2, pitch: .82 }),
  ...Object.fromEntries(NOODLES.map(id => [id, () => grid(1, g => { g.add(plate(id).obj); }, 0, 0, 1, near(3.6))])),
  cru: () => grid(4, (g, i) => { g.add(plate(NOODLES[i], 0).obj); }, 4, 3.9, 2, { t: [0, .3, 0], w: 12, h: 8.2, pitch: .82 }), queimado: () => grid(4, (g, i) => { g.add(plate(NOODLES[i], 2).obj); }, 4, 3.9, 2, { t: [0, .3, 0], w: 12, h: 8.2, pitch: .82 }),
  comendo: () => grid(12, (g, i) => { const p = plate(NOODLES[Math.floor(i / 3)]); g.add(p.obj); p.bites[0].bite([.2, .5, .8][i % 3]); }, 4, 3.8, 3, { t: [0, .3, 0], w: 12.5, h: 15, pitch: .7 }),
  etapas: () => grid(6, (g, i) => { const w = i > 2, d = makeNoodles(w ? 'brocpasta' : 'meatpasta'); g.add(makePlate(1.8, w ? BLUE : undefined)); put(g, d.obj, 0, .13); if (i % 3 === 0) for (let k = -6; k < 5; k++) d.paint(k * .1, .1 * k, .1); else d.fill(1); if (i % 3 === 2) { d.setMeat(.6); d.setBroccoli(.6); } }, 4, 3.9, 3, { t: [0, .3, 0], w: 12.5, h: 8.2, pitch: .82 }),
  carne: () => grid(3, (g, i) => { g.add(makePan()); put(g, makeMince(i).obj, 0, .12); }), molhos: () => grid(4, (g, i) => { g.add([makeSauceBowl, makeWhiteBowl, () => makeLadle(), () => makeLadle('white')][i]()); }, 2.2, 1, 4, near(4)),
  ralador: () => grid(3, (g, i) => { if (i === 0) { g.add(makePlate(.95)); put(g, makeCheeseBlock().obj, 0, .08); return; } if (i === 1) { put(g, makeGrater(), 0, .4); return; } put(g, makeSpoon()); }, 3, 1, 3, near(4)),
  queijo: () => grid(1, g => { g.add(makePlate(.95)); put(g, makeCheeseBlock().obj, 0, .08); }, 0, 0, 1, near(1.8, .3)),
  ralando: () => grid(3, (g, i) => { if (i === 0) { const p = makePizza(['pepperoni']); p.fillSauce(1); p.setCheese(.5, false); g.add(p.obj); return rub(g, 1.25, .5); } if (i === 1) { const b = makeMixBowl(); for (const n of [0, 1, 2]) b.setEgg(1, n); b.setCheese(.5, false); g.add(b.obj); return rub(g, 1.5, .5); } const d = makeNoodles('redpasta'); d.fill(1); d.setCheese(.5); g.add(makePlate(1.8)); put(g, d.obj, 0, .13); return rub(g, 2, .5); }, 4, 1, 3, { t: [0, .5, 0], w: 12.5, h: 6, pitch: .84 }),
  icones: () => {
    const w = makeKitchenWorld(); w.scene.add(makeKitchenRoom()); document.body.style.margin = '0'; const box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;background:#fff8ea;display:grid;grid-template-columns:repeat(6,auto);gap:14px;place-content:center;z-index:9'; document.body.append(box);
    for (const v of [1, 0, 2]) for (const id of [...NOODLES, 'carbonara', 'mince'] as FoodId[]) { const i = new Image(); i.src = thumb(id, v); i.width = 120; box.append(i); } return { world: w, shot: near(4) };
  },
};
