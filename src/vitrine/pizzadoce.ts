import * as THREE from 'three';
import { makeWorld, photo, type Shot } from '../core/engine';
import { mat } from '../core/materials';
import { ball } from '../core/shapes';
import { mesh } from '../core/util';
import { makeChocoBowl, makeCutTopping, makeLadle, makeOven, makePizza, makeSauceBowl, OVEN_IN, type TopId, type KnifeTop } from '../models/pizza';
import { makeCandyPile } from '../models/candy';
import { makeBoard, makeBowl, makeKitchenRoom, makeKitchenWorld, makePlate } from '../models/props';
import type { View } from '../vitrine';

type New = KnifeTop;
const K: Shot = { t: [0, .3, .1], w: 11, h: 6, pitch: .84 }, NEW: New[] = ['ham', 'olive', 'berry', 'banana'];
const world = () => { const w = makeKitchenWorld(); w.scene.add(makeKitchenRoom()); return w; };
type W = ReturnType<typeof world>;
const put = <T extends THREE.Object3D>(w: W, o: T, x: number, y: number, z: number, s = 1) => { o.position.set(x, y, z); o.scale.setScalar(s); w.scene.add(o); return o; };
const whole = (tops: TopId[], v: number, sweet = false) => { const p = makePizza(tops, sweet); p.complete(v); return p; };
const tris = (n: string, o: THREE.Object3D) => { let k = 0, d = 0; o.traverse(m => { const q = m as THREE.InstancedMesh; if (q.isMesh && q.visible) { d++; k += (q.geometry.index?.count ?? 0) / 3 * (q.isInstancedMesh ? q.count : 1); } }); console.warn(n, `${k} triângulos, ${d} malhas`); };
/** inteiro na tigela, cortando com as marcas da faca, servido */
const cut = (id: New, shot: Shot, S = 2.1) => (): View => {
  const w = world(); put(w, makeBoard(), 0, 0, .05); const f = makeCutTopping(id), c = f.cut!; c.setGaps([.1, .1, 0]); put(w, f.obj, 0, .26, .1, S); tris(id, f.obj);
  for (let i = 0; i < 3; i++) { const e = c.cutSize(i), m = mat.glow('#ffd84a').clone(); m.depthTest = false; for (const [y, h] of [[e.top, 0], [.03, e.half], [.03, -e.half]]) { const d = mesh(ball(.03, 8, 6), m, [c.cutX(i) * S, .26 + y * S, .1 + h * S]); d.renderOrder = 9; w.scene.add(d); } }
  for (const [x, s] of [[-3.7, 0], [3.7, 1]]) { put(w, makeBowl(.74, .4, '#7f9f94'), x, 0, .2, 1.2); const q = makeCutTopping(id); q.cut!.serve!(s); put(w, q.obj, x, .22, .2, 1); } return { world: w, shot };
};
const row = (sets: [TopId[], number, boolean][], shot = K) => (): View => { const w = world(), n = sets.length; sets.forEach(([t, v, s], i) => put(w, whole(t, v, s).obj, (i - (n - 1) / 2) * 3.5, 0, .2)); return { world: w, shot }; };
/** Ícone enquadrado como em ui.ts, no tamanho da tela e ampliado. */
function snap(o: THREE.Object3D, pitch: number, px: number) {
  const g = new THREE.Group(); g.add(o); g.updateMatrixWorld(true); const b = new THREE.Box3(); o.traverseVisible(m => { if ((m as THREE.Mesh).isMesh && !m.userData.noShadow) b.expandByObject(m, true); });
  const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), h = s.y * Math.cos(pitch) + s.z * Math.sin(pitch), w = Math.max(s.x, h) * 1.16; return photo(g, { t: [c.x, c.y, c.z], w, h: w, pitch }, px);
}
const icons = (): View => {
  const w = makeWorld(), box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;background:#fdf3e4;display:flex;flex-wrap:wrap;gap:4px;padding:6px;z-index:9;align-content:flex-start';
  const add = (o: THREE.Object3D, p: number, x = 0, y = 0) => { o.rotation.set(x, y, 0); for (const q of [80, 130]) { const i = new Image(); i.src = snap(o, p, q * 2); i.style.cssText = `width:${q}px;height:${q}px`; box.append(i); } };
  const P: Record<string, [number, number]> = { ham: [.6, .5], olive: [.6, .5], berry: [.85, .25], banana: [.8, .2], mushroom: [.8, 0] };
  for (const id of [...NEW, 'mushroom'] as New[]) { const f = makeCutTopping(id); add(f.obj, P[id][0], 0, P[id][1]); }
  for (const id of NEW) { const f = makeCutTopping(id); f.cut!.serve!(1); add(f.obj, .9); }
  for (const [t, v, s] of [[['ham'], 1, false], [['olive'], 1, false], [['ham', 'pepperoni'], 1, false], [['berry'], 1, true], [['banana'], 1, true], [['berry', 'banana'], 0, true], [['berry', 'banana'], 1, true], [['berry', 'banana'], 2, true]] as [TopId[], number, boolean][]) add(whole(t, v, s).obj, .9);
  document.body.append(box); return { world: w, shot: K };
};
export const views: Record<string, () => View> = {
  ham: cut('ham', K), olive: cut('olive', K), berry: cut('berry', K), banana: cut('banana', K),
  sal: row([[['ham'], 1, false], [['olive'], 1, false], [['ham', 'olive'], 1, false]]),
  misto: row([[['ham', 'pepperoni'], 1, false], [['ham', 'tomato'], 1, false], [['olive', 'mushroom'], 1, false]]),
  doce: row([[['berry'], 1, true], [['banana'], 1, true], [['berry', 'banana'], 1, true]]),
  ponto: row([[['berry', 'banana'], 0, true], [['berry', 'banana'], 1, true], [['berry', 'banana'], 2, true]]),
  pontoSal: row([[['ham', 'olive'], 0, false], [['ham', 'olive'], 1, false], [['ham', 'olive'], 2, false]]),
  perto: row([[['berry', 'banana'], 1, true]], { t: [0, .1, .2], w: 3.8, h: 2.7, pitch: .84 }), pertoSal: row([[['ham', 'olive'], 1, false]], { t: [0, .1, .2], w: 3.8, h: 2.7, pitch: .84 }),
  creme: () => { const w = world(), p = makePizza(['berry'], true); for (let i = 0; i < 30; i++) { const t = i / 60; p.paint(-1.1 + 2.2 * (.5 - .5 * Math.cos(t * 9)), -1 + t * 2); } put(w, p.obj, 0, 0, .1, 1.3); put(w, makeLadle(true), .7, .2, .3); put(w, makeChocoBowl(), -3.6, 0, .2, 1.2); put(w, makeSauceBowl(), 3.6, 0, .2, 1.2); return { world: w, shot: K }; },
  caindo: () => { const w = world(), p = makePizza(['berry', 'banana'], true); p.fill(); p.setCheese(1); p.setTopping('banana', 1); p.setTopping('berry', .6); put(w, p.obj, 0, 0, .1, 1.3); return { world: w, shot: K }; },
  comida: () => { const w = world(); [.2, .5, .84].forEach((k, i) => { const p = whole(['berry', 'banana'], 1, true); p.setEaten(k); put(w, makePlate(1.8), -3.6 + i * 3.6, 0, .2); put(w, p.obj, -3.6 + i * 3.6, .14, .2); }); return { world: w, shot: { ...K, w: 12 } }; },
  forno: () => { const w = world(), o = makeOven(); put(w, o.obj, 0, 0, 0); o.setFire(true); put(w, whole(['berry', 'banana'], .95, true).obj, ...OVEN_IN, .8); return { world: w, shot: K, update: o.update }; },
  confeito: row([[['berry'], 1, true], [['candy'], 1, true], [['berry', 'candy'], 1, true]]), confeitoPerto: row([[['berry', 'candy'], 1, true]], { t: [0, .1, .2], w: 3.8, h: 2.7, pitch: .84 }), confeitoTodos: row([[['candy'], 0, true], [['berry', 'banana', 'candy'], 1, true], [['banana', 'candy'], 2, true]]),
  confeitoPote: () => { const w = world(), p = makePizza(['berry', 'candy'], true); p.fill(); p.setTopping('berry', 1); p.setTopping('candy', .6); put(w, p.obj, 0, 0, .1, 1.3); put(w, makeBowl(.74, .4, '#edb947'), 3.6, 0, .1); put(w, makeCandyPile().obj, 3.6, 0, .1); const q = whole(['berry', 'candy'], 1, true); q.setEaten(.5); put(w, makePlate(1.8), -3.8, 0, .2); put(w, q.obj, -3.8, .14, .2); return { world: w, shot: K }; },
  icones: icons,
};
