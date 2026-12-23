import * as THREE from 'three';
import { makeWorld, photo, type Shot } from '../core/engine';
import { makeKitchenRoom, makeKitchenWorld, makePlate } from '../models/props';
import { makeOven, OVEN_IN } from '../models/pizza';
import { BLENDER_LIP, makeBatterBowl, makeBlender, makeCake, makeCakeDone, makeCakePan, makeCakeTop, makeFrostBowl, makeGlass, makeMilkJug, makeShake, makeShakeTop, makeSiphon, makeSpatula, makeStrawJar, makeWhipIcon } from '../models/sweets';
import { FLAVORS, FROSTS, SWEETS, type FlavorId, type FrostId, type SweetId } from '../models/types';
import type { View } from '../vitrine';

const K: Shot = { t: [0, .3, .1], w: 11, h: 6, pitch: .84 };
const N = (w: number, t: [number, number, number] = [0, .6, 0], pitch = .84): Shot => ({ t, w, h: w * .66, pitch });
const world = () => { const w = makeKitchenWorld(); w.scene.add(makeKitchenRoom()); return w; };
type W = ReturnType<typeof world>;
const put = <T extends THREE.Object3D>(w: W, o: T, x: number, y: number, z: number, s = 1) => { o.position.set(x, y, z); o.scale.setScalar(s); w.scene.add(o); return o; };
const tris = (n: string, f: () => THREE.Object3D) => { const a = performance.now(), o = f(), b = performance.now(); f(); const c = performance.now(); let k = 0, d = 0; o.traverse(m => { const q = m as THREE.InstancedMesh; if (q.isMesh) { d++; k += (q.geometry.index?.count ?? q.geometry.attributes.position.count) / 3 * (q.isInstancedMesh ? q.count : 1); } }); console.warn(n, `${k} triângulos, ${d} malhas, ${(b - a).toFixed(1)} ms, de novo ${(c - b).toFixed(1)} ms`); };
const scene = (shot: Shot, f: (w: W) => void) => (): View => { const w = world(); f(w); return { world: w, shot }; };
const row = (w: W, l: THREE.Object3D[], d = 3.2, s = 1.3, z = .2, dish = 1.55) => l.forEach((o, i) => { const x = (i - (l.length - 1) / 2) * d; if (dish) put(w, makePlate(dish), x, 0, z); put(w, o, x, dish ? .13 : 0, z, s); });
/** montado em pedaços, como na partida */
const built = (f: FrostId | null, sw: SweetId[] = [], v = 1, k = 1) => { const c = makeCake(v), g = new THREE.Group(); g.add(c.obj); if (f) { c.setFrost(f); c.fill(1); } for (const s of sw) { const t = makeCakeTop(s); t.setTime(k); g.add(t.obj); } return g; };
const done = (f: FrostId, sw: SweetId[], e = 0, v = 1) => { const c = makeCakeDone(f, sw, v); c.setEaten(e); return c.obj; };
const glass = (f: FlavorId, k: number, w: number, sw: SweetId[] = [], q = 1) => { const c = makeGlass(), g = new THREE.Group(); c.setFill(f, k); c.setWhip(w / .7); c.setStraw((w - .7) / .3); g.add(c.obj); for (const s of sw) { const t = makeShakeTop(s); t.setTime(q); g.add(t.obj); } return g; };
const shake = (f: FlavorId, sw: SweetId[], e = 0) => { const c = makeShake(f, sw); c.setEaten(e); return c.obj; };
/** dedo passando em meio segundo */
type P = { g: THREE.Object3D; paint(x: number, z: number, dt: number): number; fill(k: number): void; way: number[][]; stop?: number; fillAt?: boolean };
const finger = (shot: Shot, make: () => P[], d = 3.3, s = 1.3, dish = 1.55) => (): View => {
  const w = world(), l = make(), c = l.map(() => 0); let n = 0; row(w, l.map(q => q.g), d, s, .2, dish);
  return { world: w, shot, update(dt) { n += dt; l.forEach((q, i) => { const k = n / .5; if (k <= (q.stop ?? 2)) { const u = Math.min(.9999, k) * (q.way.length - 1), a = Math.floor(u), f = u - a; c[i] = q.paint(q.way[a][0] + (q.way[a + 1][0] - q.way[a][0]) * f, q.way[a][1] + (q.way[a + 1][1] - q.way[a][1]) * f, dt * 3); } else if (q.fillAt) q.fill(1); }); if (n > .48) console.warn('cobertura', c.map(v => v.toFixed(2)).join(' ')); } };
};
const frosted = (f: FrostId, way: number[][], o: Partial<P> = {}): P => { const c = makeCake(); c.setFrost(f); return { g: c.obj, paint: c.paint, fill: c.fill, way, ...o }; };
const topped = (f: FrostId, s: SweetId, way: number[][], o: Partial<P> = {}): P => { const g = built(f), t = makeCakeTop(s); t.setTime(0); g.add(t.obj); return { g, paint: t.paint, fill: t.fill, way, ...o }; };
const whipped = (f: FlavorId, s: SweetId, way: number[][], o: Partial<P> = {}): P => { const g = glass(f, 1, 1), t = makeShakeTop(s); t.setTime(0); g.add(t.obj); return { g, paint: t.paint, fill: t.fill, way, ...o }; };
const blender = (f: FlavorId, b: number, m = 0, x = 0, lid = true, l = 1) => { const q = makeBlender(); q.setBall(f, b); q.setMilk(m); q.setMix(x); q.setLevel(l); q.lid.visible = lid; return q; };
const icons = (): View => {
  const w = makeWorld(), box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;background:#fdf3e4;display:flex;flex-wrap:wrap;align-items:flex-start;gap:6px;padding:8px;z-index:9;align-content:flex-start';
  const add = (o: THREE.Object3D, s: Shot) => { for (const q of [80, 170]) { const i = new Image(); i.src = photo(o, s, q); i.style.cssText = `width:${q}px;height:${q}px`; box.append(i); } }, C: Shot = { t: [0, .45, 0], w: 2.5, h: 2.5, pitch: .5 }, G: Shot = { t: [0, 1.45, 0], w: 3, h: 3, pitch: .3 };
  add(done('pinkfrost', ['cherry'], .13), C); add(done('whitefrost', ['cherry']), C); for (const f of FLAVORS) add(shake(f, f === 'strawberry' ? ['cherry'] : []), G); for (const f of FROSTS) add(makeFrostBowl(f), { t: [0, .25, 0], w: 1.6, h: 1.6, pitch: .7 }); add(makeMilkJug(), { t: [0, .5, 0], w: 1.6, h: 1.6, pitch: .5 });
  document.body.append(box); return { world: w, shot: K };
};
export const views: Record<string, () => View> = {
  bolos: scene(K, w => { row(w, FROSTS.map(f => built(f))); }), nus: scene(K, w => row(w, [0, 1, 2].map(v => built(null, [], v)))),
  boloPerto: scene(N(4.4, [0, .5, .1]), w => row(w, [built('pinkfrost')])), nuPerto: scene(N(4.4, [0, .5, .1], .6), w => row(w, [built(null)])),
  massa: scene(K, w => { [0, .5, 1].forEach((k, i) => { const b = makeBatterBowl(); b.setPour(k * .6); put(w, b.obj, (i - 1) * 3.4, i ? 1.2 : 0, .2).rotation.z = -Math.min(1, k * .6 * 2.2); }); }),
  forma: scene(K, w => { [[.3, 0], [.7, 0], [1, 0], [1, .5], [1, 1], [1, 2]].forEach(([f, v], i) => { const p = makeCakePan(); p.setFill(f); p.setDone(v); put(w, p.obj, (i % 3 - 1) * 3, 0, i < 3 ? -1.2 : 1.6); }); }),
  formaPerto: scene(N(5.6, [0, .4, 0]), w => { [.7, 1].forEach((v, i) => { const p = makeCakePan(); p.setFill(v); p.setDone(i); put(w, p.obj, i * 2.6 - 1.3, 0, 0); }); }),
  forno: () => { const w = world(), o = makeOven(), p = makeCakePan(); put(w, o.obj, 0, 0, -.35); o.setFire(true); p.setFill(1); p.setDone(.9); put(w, p.obj, OVEN_IN[0], OVEN_IN[1], OVEN_IN[2] - .35, .8); return { world: w, shot: K, update: o.update }; },
  tigelas: scene(N(7, [0, .4, 0]), w => { FROSTS.forEach((f, i) => put(w, makeFrostBowl(f), (i - 1.5) * 1.7, 0, 0)); put(w, makeSpatula(), 1.6, .3, .6); }),
  metade: finger(K, () => FROSTS.map((f, i) => frosted(f, [[[-.9, -.3], [-.2, .5]], [[-1, 0], [0, 0]], [[-.8, .7], [.6, .7]]][i]))),
  metadePerto: finger(N(4.6, [0, .5, .1]), () => [frosted('chocofrost', [[-.9, -.3], [-.2, .5]])]),
  passada: finger(K, () => [frosted('pinkfrost', [[-1, .3], [1, .3]]), frosted('chocofrost', [[-.9, -.45], [.8, -.45], [.8, .45], [-.9, .45]]), frosted('whitefrost', [[-1, .3], [1, .3]], { stop: .8, fillAt: true })]),
  enfeites: scene(K, w => row(w, [built('whitefrost', ['sprinkles']), built('pinkfrost', ['syrup']), built('chocofrost', ['cherry'])])), enfeitesMeio: scene(K, w => row(w, [built('whitefrost', ['sprinkles'], 1, .5), built('pinkfrost', ['syrup'], 1, .5), built('chocofrost', ['cherry'], 1, .5)])),
  enfeitesDedo: finger(K, () => [topped('whitefrost', 'sprinkles', [[-1, .2], [.2, .2]]), topped('pinkfrost', 'syrup', [[-1, .2], [.2, .2]]), topped('chocofrost', 'syrup', [[-1, .2], [1, .2]])]),
  enfeitePerto: scene(N(4.4, [0, .5, .1]), w => row(w, [built('whitefrost', ['syrup', 'cherry'])])),
  igual: scene(N(7, [0, .5, .1]), w => row(w, [built('pinkfrost', SWEETS), done('pinkfrost', SWEETS)])),
  comido: scene(K, w => row(w, [done('pinkfrost', ['cherry'], .13), done('chocofrost', ['sprinkles'], .4), done('whitefrost', ['syrup'], .8)])), comidoPerto: scene(N(4.4, [0, .5, .1], .6), w => row(w, [done('pinkfrost', SWEETS, .26)])),
  pontos: scene(K, w => row(w, [done('pinkfrost', [], .26, 0), done('pinkfrost', [], .26, 1), done('pinkfrost', [], .26, 2)])),
  liquidificador: scene(K, w => { [blender('strawberry', 1, .5, 0, false), blender('strawberry', 1, 1, .2), blender('strawberry', 1, 1, 1)].forEach((b, i) => put(w, b.obj, (i - 1) * 3, 0, .4, 1.3)); }),
  liquidPerto: scene(N(5, [0, 1.3, 0], .7), w => { [blender('chocolate', 1, 0, 0, false), blender('chocolate', 1, 1, .5, false)].forEach((b, i) => put(w, b.obj, i * 2.2 - 1.1, 0, 0, 1.2)); }),
  servir: scene(K, w => { [0, .35, .7].forEach((k, i) => { const b = blender('strawberry', 1, 1, 1), x = (i - 1) * 3.6, a = .5 + k; b.jug.rotation.z = a; b.jug.scale.setScalar(1.2 / 1.2); b.setPour(k + .1); put(w, b.obj, x + .6, 0, .2, 1.2); const c = Math.cos(a), n = Math.sin(a); b.jug.position.set(-.5 - (BLENDER_LIP[0] * c - BLENDER_LIP[1] * n), 2.3 - (BLENDER_LIP[0] * n + BLENDER_LIP[1] * c), 0); b.obj.children[0].visible = b.obj.children[1].visible = false; put(w, glass('strawberry', k + .1, 0), x, 0, .2, 1.2); }); }),
  copos: scene(K, w => [glass('strawberry', .5, 0), glass('chocolate', 1, .35), glass('vanilla', 1, 1), glass('chocolate', 1, 1)].forEach((g, i) => put(w, g, (i - 1.5) * 2.2, 0, .8, 1.5))),
  coposTopo: scene(K, w => [glass('strawberry', 1, 1, ['syrup']), glass('chocolate', 1, 1, ['sprinkles']), glass('vanilla', 1, 1, ['cherry', 'syrup'])].forEach((g, i) => put(w, g, (i - 1) * 2.8, 0, .8, 1.5))),
  semChantilly: scene(N(4.6, [.1, 1.5, 0], .6), w => (['syrup', 'sprinkles', 'cherry'] as const).forEach((s, i) => put(w, makeShake((['strawberry', 'vanilla', 'chocolate'] as const)[i], [s], undefined, false).obj, i * 1.6 - 1.6, 0, 0, 1.2))),
  garrafa: scene(N(3.6, [0, 1, 0], .5), w => { put(w, makeSiphon(), -1.5, 0, 0); put(w, makeStrawJar(), 0, 0, 0); put(w, makeWhipIcon(), 1.7, 0, 0); }),
  copoPerto: scene(N(4.6, [.1, 1.5, 0], .5), w => [shake('strawberry', ['cherry', 'syrup']), glass('strawberry', 1, 1, ['cherry', 'syrup'])].forEach((g, i) => put(w, g, i * 1.9 - .95, 0, 0, 1.2))),
  copoDedo: finger(K, () => [whipped('strawberry', 'syrup', [[-.5, 0], [0, 0]]), whipped('strawberry', 'syrup', [[-.5, 0], [.5, 0]]), whipped('chocolate', 'sprinkles', [[-.5, 0], [.4, 0]])], 2.8, 1.5, 0),
  bebido: scene(K, w => [.2, .38, .7, 1].forEach((k, i) => put(w, shake((['strawberry', 'chocolate', 'vanilla', 'strawberry'] as const)[i], ['cherry', 'syrup'], k), (i - 1.5) * 2.2, 0, .8, 1.5))),
  leiteira: scene(N(4.4, [0, .4, 0]), w => { put(w, makeMilkJug(), -.8, 0, 0, 1.2); put(w, makeMilkJug(), .9, .5, 0, 1.2).rotation.z = 1; }),
  salao: scene({ t: [0, .5, 0], w: 13.3, h: 7.1, pitch: .5 }, w => { put(w, makePlate(.6), -1.5, 0, 0); put(w, done('pinkfrost', ['cherry']), -1.5, .05, 0, .5); put(w, shake('chocolate', ['cherry']), 0, .05, 0, .5); put(w, makePlate(.6), 1.5, 0, 0); put(w, done('whitefrost', ['syrup'], .4), 1.5, .05, 0, .5); }),
  peso: scene(K, () => { tris('bolo', () => makeCake().obj); for (const s of SWEETS) { tris('bolo ' + s, () => makeCakeTop(s).obj); tris('copo ' + s, () => makeShakeTop(s).obj); } tris('bolo pronto', () => makeCakeDone('pinkfrost', SWEETS).obj); tris('forma', () => makeCakePan().obj); tris('tigela massa', () => makeBatterBowl().obj); tris('liquidificador', () => makeBlender().obj); tris('copo', () => makeGlass().obj); tris('milk-shake', () => makeShake('vanilla', SWEETS).obj); tris('cobertura', () => makeFrostBowl('pinkfrost')); tris('espátula', makeSpatula); tris('leiteira', makeMilkJug); }),
  icones: icons,
};
