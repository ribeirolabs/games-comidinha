import * as THREE from 'three';
import { makeWorld, type Shot } from '../core/engine';
import { mat } from '../core/materials';
import { mesh } from '../core/util';
import { makeBoard, makePan, makePlate } from '../models/props';
import { makeBottle, makePart, makeSnack, makeSquirt, MAYO_H, squirtAt, SAUSAGE_Y, type PartId } from '../models/snack';
import type { ExtraId } from '../models/types';
import { biter } from '../game/bite';
import type { View } from '../vitrine';

type W = ReturnType<typeof makeWorld>;
const KIT: Shot = { t: [0, .3, -.05], w: 11.1, h: 5.9, pitch: .84 };
const bench = (r = 6, c = '#d3c2ad') => { const w = makeWorld(); w.scene.add(mesh(new THREE.PlaneGeometry(40, 20).rotateX(-Math.PI / 2), mat.paint(c))); w.setShadow([0, 0, 0], r); return w; };
const put = (w: W, o: THREE.Object3D, x: number, y: number, z: number, s = 1) => { o.position.set(x, y, z); o.scale.setScalar(s); w.scene.add(o); return o; };
const tris = (o: THREE.Object3D) => { let n = 0, d = 0; o.traverse(m => { const k = m as THREE.Mesh; if (k.isMesh) { d++; n += (k.geometry.index?.count ?? k.geometry.attributes.position.count) / 3; } }); return `${n} triângulos, ${d} malhas`; };
const ALL: PartId[] = ['bunBottom', 'bunTop', 'patty', 'cheese', 'lettuce', 'tomato', 'hotbun', 'sausage'];
/** Pilha parcial, como a criança monta no prato. */
const stack = (l: PartId[]) => { const g = new THREE.Group(); let y = 0; for (const id of l) { const p = makePart(id); p.fit?.(1); p.obj.position.y = y; y += p.h; g.add(p.obj); } return g; };
const plates = (l: THREE.Object3D[], shot: Shot, dx = 2.7, r = 1.45, cols = 4) => (): View => { const w = bench(7); l.forEach((o, i) => { const n = Math.min(cols, l.length), x = (i % cols - (n - 1) / 2) * dx, z = l.length > cols ? (Math.floor(i / cols) - .5) * 2.9 : 0; put(w, makePlate(r), x, 0, z); put(w, o, x, .08 * r, z); }); return { world: w, shot }; };
const B = (...e: (ExtraId | 'patty')[]) => makeSnack('burger', e), H = (...e: ExtraId[]) => makeSnack('hotdog', e);
const icons = (): THREE.Object3D[] => [B(), B('cheese'), B('lettuce'), B('tomato'), B('cheese', 'lettuce', 'tomato'), H(), H('ketchup'), H('mustard'), H('ketchup', 'mustard'), ...ALL.map(i => makePart(i).obj), makePart('patty', 0).obj, makePart('patty', 2).obj, makePart('sausage', 0).obj, makePart('sausage', 2).obj, makeBottle('ketchup'), makeBottle('mustard')];
export const views: Record<string, () => View> = {
  pecas: () => {
    const w = bench(); for (const a of [0, 1]) { const t = performance.now(); for (const i of ALL) makePart(i); makeSnack('hotdog', ['ketchup', 'mustard']); console.warn(a ? 'segunda' : 'primeira', 'criação ms', (performance.now() - t).toFixed(1)); }
    ALL.forEach((id, i) => { const p = makePart(id).obj; put(w, p, (i % 4 - 1.5) * 2.7, 0, i < 4 ? -1.3 : 1.35); console.warn(id, tris(p)); }); console.warn('hambúrguer', tris(B('cheese', 'lettuce', 'tomato')), '| cachorro', tris(H('ketchup', 'mustard')), '| bisnaga', tris(makeBottle('ketchup'))); return { world: w, shot: KIT };
  },
  pilha: () => { const l: PartId[] = ['bunBottom', 'patty', 'cheese', 'lettuce', 'tomato', 'bunTop']; return plates([2, 3, 4, 5, 6].map(n => stack(l.slice(0, n))), { ...KIT, w: 11.6, h: 6.4 }, 2.9, 1.4, 3)(); },
  extras: () => plates([B(), B('cheese'), B('lettuce'), B('tomato'), B('cheese', 'lettuce', 'tomato'), B('tomato', 'cheese', 'lettuce'), B('lettuce', 'tomato', 'cheese'), B('tomato', 'lettuce', 'patty', 'cheese')], { ...KIT, h: 6.2 })(),
  todos: () => { const w = bench(); put(w, makeBoard(), 0, 0, .05); put(w, makePlate(1.45), 0, .26, 0); put(w, B('cheese', 'lettuce', 'tomato'), 0, .38, 0); put(w, B('lettuce', 'cheese'), -4, 0, 0); put(w, B('tomato', 'cheese'), 4, 0, 0); return { world: w, shot: KIT }; },
  perto: () => { const w = bench(3); put(w, makePlate(1.45), 0, 0, 0); put(w, B('cheese', 'lettuce', 'tomato'), 0, .12, 0); return { world: w, shot: { t: [0, .6, 0], w: 3.6, h: 2.9, pitch: .84 } }; },
  lado: () => { const w = bench(3); put(w, makePlate(1.45), 0, 0, 0); put(w, B('cheese', 'lettuce', 'tomato'), 0, .12, 0); return { world: w, shot: { t: [0, .7, 0], w: 3.6, h: 2.6, pitch: .25 } }; },
  cachorro: () => { const half = makePart('hotbun').obj, s = makePart('sausage').obj, q = makeSquirt('ketchup'); s.position.y = SAUSAGE_Y; q.setTime(.55); half.add(s, q.obj); const b = makeBottle('ketchup'), p = squirtAt(.55); b.scale.setScalar(.8); b.rotation.x = Math.PI; b.position.set(p[0], p[1] + 1.25, p[2]); half.add(b); return plates([makePart('hotbun').obj, H(), H('ketchup'), H('ketchup', 'mustard'), H('mustard'), half], { ...KIT, h: 6.2 }, 3.1, 1.4, 3)(); },
  maionese: () => { const w = bench(4); [H('mayo'), H('ketchup', 'mayo'), H('mustard', 'mayo')].forEach((o, i) => { put(w, makePlate(1.4), (i - 1) * 3, 0, 0); put(w, o, (i - 1) * 3, .11, 0); }); return { world: w, shot: { t: [0, .3, 0], w: 9, h: 4, pitch: .84 } }; },
  maionesePao: () => { const w = bench(4); [[], ['patty'], ['patty', 'cheese'], ['patty', 'cheese', 'bunTop']].forEach((l, i) => { const g = new THREE.Group(), q = makeSquirt('mayo', true), b = makePart('bunBottom'); q.setTime(1); q.obj.position.y = b.h; g.add(b.obj, q.obj); let y = b.h + MAYO_H; for (const e of l as PartId[]) { const p = makePart(e); p.fit?.(1); p.obj.position.y = y; y += p.h; g.add(p.obj); } const x = i % 2 ? 1.6 : -1.6, z = i < 2 ? -1.35 : 1.6; put(w, makePlate(1.4), x, 0, z); put(w, g, x, .11, z); }); return { world: w, shot: { t: [0, .3, .1], w: 7, h: 6.2, pitch: .8 } }; },
  mordida: () => { const w = bench(4); [.35, .7].forEach((k, i) => { const x = i * 3 - 1.5, o = B('cheese', 'mayo'); put(w, makePlate(1.4), x, 0, 0); put(w, o, x, .11, 0); biter(o, 4)(k); }); return { world: w, shot: { t: [0, .3, 0], w: 6.5, h: 4, pitch: .7 } }; },
  cachorroPerto: () => { const w = bench(3); put(w, makePlate(1.4), 0, 0, 0); put(w, H('ketchup', 'mustard'), 0, .11, 0); return { world: w, shot: { t: [0, .3, 0], w: 3.4, h: 2.4, pitch: .84 } }; },
  frigideiras: () => { const w = bench(7); (['patty', 'sausage'] as PartId[]).forEach((id, j) => [0, 1, 2].forEach(v => { const x = (v - 1) * 3.4, z = (j - .5) * 2.9 + .2; put(w, makePan(), x, 0, z); put(w, makePart(id, v).obj, x, .12, z); })); return { world: w, shot: { ...KIT, h: 6.3 } }; },
  meio: () => { const w = bench(7); (['patty', 'sausage'] as PartId[]).forEach((id, j) => [.35, .65, 1.35, 1.65].forEach((v, i) => put(w, makePart(id, v).obj, (i - 1.5) * 2.4, 0, (j - .5) * 2))); return { world: w, shot: { ...KIT, h: 5 } }; },
  bisnagas: () => { const w = bench(3); put(w, makeBottle('ketchup'), -1, 0, 0); put(w, makeBottle('mustard'), 0, 0, 0); put(w, makeBottle('mayo'), 1, 0, 0); return { world: w, shot: { t: [0, .6, 0], w: 3.6, h: 2.5, pitch: .5 } }; },
  /** fotografe em 640 x 400: cada peça ocupa 80 px */
  icones: () => { const w = bench(12, '#fff3df'); icons().forEach((o, i) => { put(w, o, (i % 8 - 3.5) * 2.7, 0, (Math.floor(i / 8) - 1) * 3.5, i > 20 ? 1.2 : 1); }); return { world: w, shot: { t: [0, .3, 0], w: 21.6, h: 9, pitch: .84 } }; },
  salao: () => { const w = bench(4); [B('cheese', 'lettuce', 'tomato'), B(), H('ketchup'), H('mustard')].forEach((o, i) => { const g = new THREE.Group(); g.add(makePlate(1.45), o); o.position.y = .12; put(w, g, (i - 1.5) * 1.6, 0, 0, .42); }); return { world: w, shot: { t: [0, .5, 0], w: 13.3, h: 7.1, pitch: .5 } }; },
};
