import * as THREE from 'three';
import { photo, type Shot } from '../core/engine';
import { biter } from '../game/bite';
import { makeFood, makeRiceBowlRaw } from '../models/foods';
import { makeBeans, makeBeansRaw, makeCorn, makeCutCorn, makePotBeans, makeSteak } from '../models/meals';
import { makeBoard, makePan, makePlate, makePot } from '../models/props';
import { makePart } from '../models/snack';
import type { View } from '../vitrine';
import { grid } from './carbonara';

const K: Shot = { t: [0, .3, -.05], w: 11.1, h: 5.9, pitch: .82 }, near = (h = 2.6, y = .3): Shot => ({ t: [0, y, 0], w: h * 1.45, h, pitch: .82 });
const put = <T extends THREE.Object3D>(s: THREE.Object3D, o: T, x: number, y: number, z: number, k = 1) => { o.position.set(x, y, z); o.scale.setScalar(k); s.add(o); return o; };
const corn = (gap: number, serve: number) => { const f = makeCutCorn(); f.cut!.setGaps([gap, gap, gap]); f.cut!.serve!(serve); return f.obj; };
/** prato montado como em game/food.ts */
const dish = (g: THREE.Group, v = 1, bite = 0) => {
  g.add(makePlate(1.8)); const s = put(g, makeSteak(v).obj, -.12, .13, .55, .85), b = put(g, makeBeans(v).obj, .72, .13, -.68, .85), c = put(g, corn(0, 1), -.72, .13, -.72, .95);
  let l: ReturnType<typeof biter>[] | undefined; if (bite) return () => { l ??= [biter(s, 3), biter(b, 3, 1, b.children.slice(0, 2)), biter(c, 3)]; l.forEach(f => f(bite)); };
};
const pot = (g: THREE.Group, v: number) => { g.add(makePot()); const p = makePotBeans(); put(g, p.obj, 0, .05, 0); p.setDone(v); return p.update; };
export const views: Record<string, () => View> = {
  bifes: () => grid(3, (g, i) => { g.add(makePan()); put(g, makeSteak(i).obj, 0, .12, 0, .86); }),
  bife: () => grid(1, g => { g.add(makeSteak(1).obj); }, 0, 0, 1, near(1.9, .1)), bifeCru: () => grid(1, g => { g.add(makeSteak(0).obj); }, 0, 0, 1, near(1.9, .1)),
  feijao: () => grid(6, (g, i) => { g.add([makeBeansRaw, () => makeBeans(1).obj, () => makeBeans(2).obj, makeRiceBowlRaw, () => makeFood('rice').obj, () => makeBeans(0).obj][i]()); }, 1.9, 1.7, 3, near(3.8)),
  feijaoPerto: () => grid(1, g => { g.add(makeBeans(1).obj); }, 0, 0, 1, near(1.7, .35)), feijaoCru: () => grid(1, g => { g.add(makeBeansRaw()); }, 0, 0, 1, near(1.7, .35)),
  panelas: () => grid(6, (g, i) => pot(g, [0, .25, .5, .75, 1, 2][i])), ...Object.fromEntries([0, .25, .5, 1].map(v => ['panela' + v * 100, () => grid(1, g => pot(g, v), 0, 0, 1, near(2.8, .6))])),
  espiga: () => grid(1, g => { g.add(makeCorn().obj); }, 0, 0, 1, near(1.4, .2)),
  milho: () => grid(4, (g, i) => { g.add([() => makeCorn().obj, () => corn(0, 0), () => corn(.13, 0), () => corn(0, 1)][i]()); }, 1.8, 1.25, 2, near(2.8, .1)),
  tabua: () => grid(1, g => { put(g, makeBoard(), 0, 0, .05); put(g, corn(.13, 0), 0, .26, 0, 2.5); }), tabuaServido: () => grid(1, g => { put(g, makeBoard(), 0, 0, .05); put(g, corn(0, 1), 0, .26, 0, 2.5); }),
  meio: () => grid(3, (g, i) => { g.add(corn(.13, [.25, .5, .75][i])); }, 1.8, 1, 3, near(3)),
  prato: () => grid(1, g => { dish(g); }, 0, 0, 1, near(4, .3)), pratos: () => grid(2, (g, i) => { dish(g, i ? 1 : 2); }, 4.4), pratoCliente: () => grid(1, g => { dish(g); }, 0, 0, 1, { t: [.35, .8, 0], w: 5.6, h: 4, pitch: .2 }),
  comido: () => grid(3, (g, i) => dish(g, 1, [1 / 6, .5, 5 / 6][i]), 4, 1, 3, { ...K, w: 12.4 }),
  carnes: () => grid(3, (g, i) => { g.add([() => makeSteak(1).obj, () => makePart('patty', 1).obj, () => makeFood('fish').obj][i]()); }, 2.5, 1, 3, near(4)),
  icones: () => {
    const v = grid(1, () => { }), div = document.createElement('div'); div.style.cssText = 'position:fixed;inset:0;background:#fff8ea;display:grid;grid-template-columns:repeat(6,90px);place-content:center;gap:24px;z-index:9'; document.body.append(div);
    const S = (o: THREE.Object3D, r: number[], w: number, y: number, n = 80) => { const g = new THREE.Group(); o.rotation.set(r[0], r[1], r[2]); g.add(o); const i = new Image(n, n); i.src = photo(g, { t: [0, y, 0], w, h: w, pitch: .3 }, 224); div.append(i); };
    for (const d of [0, 1, 2]) S(makeSteak(d).obj, [.6, 0, 0], 2.3, .1); for (const d of [0, 1, 2]) S(makeBeans(d).obj, [.5, 0, 0], 1.6, .3); S(makeCorn().obj, [.7, 0, .6], 1.7, .25); S(corn(0, 1), [.5, 0, 0], 1.5, .2); S(makePart('patty', 1).obj, [.6, 0, 0], 2, .1); S(makeBeansRaw(), [.5, 0, 0], 1.5, .3); return v;
  },
  iconeFeijao: () => { const v = views.icones(), d = document.body.lastElementChild as HTMLElement; [...d.children].forEach((c, i) => { const m = c as HTMLImageElement; if (i === 4 || i === 9) m.width = m.height = 300; else m.remove(); }); d.style.gridTemplateColumns = "300px 300px"; return v; },
  custo: () => { const f: Record<string, () => THREE.Object3D> = { bife: () => makeSteak().obj, cru: makeBeansRaw, feijao: () => makeBeans().obj, panela: () => makePotBeans().obj, milho: () => makeCorn().obj, corte: () => makeCutCorn().obj }; for (const k in f) { const a = performance.now(); f[k](); const b = performance.now(), o = f[k](), c = performance.now(); let n = 0, d = 0; o.traverse(m => { const x = m as THREE.InstancedMesh; let on = true; m.traverseAncestors(a => { on &&= a.visible; }); if (x.isMesh && x.visible && on) { d++; n += (x.geometry.index?.count ?? x.geometry.attributes.position.count) / 3 * (x.isInstancedMesh ? x.count : 1); } }); const z = new THREE.Box3().setFromObject(o); console.warn(k, 'tri', n, 'malhas', d, '1a', (b - a).toFixed(1), '2a', (c - b).toFixed(1), z.min.toArray().map(q => q.toFixed(2)).join(), z.max.toArray().map(q => q.toFixed(2)).join()); } return views.prato(); },
};
