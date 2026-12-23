import * as THREE from 'three';
import { photo, type Shot } from '../core/engine';
import { CREAM_FROM, makeBacon, makeCarbonara, makeMixBowl, makePanMix, makePasta, makePotPasta, makeRawPasta, makeSpoon, makeWhisk, NEST_IN_PAN, PASTA_IN_POT, RAW_IN_POT } from '../models/carbonara';
import { makeFood } from '../models/foods';
import { makeKitchenRoom, makeKitchenWorld, makePan, makePlate, makePot, makeStove } from '../models/props';
import type { View } from '../vitrine';

type Up = (dt: number, t: number) => void;
const K: Shot = { t: [0, .3, -.05], w: 11.1, h: 5.9, pitch: .82 }, near = (h = 2.6, y = .5): Shot => ({ t: [0, y, 0], w: h * 1.45, h, pitch: .82 });
const put = <T extends THREE.Object3D>(s: THREE.Object3D, o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); s.add(o); return o; };
const world = () => { const w = makeKitchenWorld(); w.scene.add(makeKitchenRoom()); return w; };
/** várias peças em grade */
export function grid(n: number, f: (g: THREE.Group, i: number) => Up | void, dx = 3.3, dz = 2.9, cols = 3, shot = K): View {
  const w = world(), ups: Up[] = [], rows = Math.ceil(n / cols);
  for (let i = 0; i < n; i++) { const g = new THREE.Group(), r = Math.floor(i / cols), c = Math.min(cols, n - r * cols); put(w.scene, g, (i % cols - (c - 1) / 2) * dx, 0, (r - (rows - 1) / 2) * dz); const u = f(g, i); if (u) ups.push(u); }
  return { world: w, shot, update: (d, t) => ups.forEach(u => u(d, t)) };
}
const pot = (g: THREE.Group, v: number): Up => { g.add(makePot()); const p = makePotPasta(); put(g, p.obj, 0, .05, 0); if (v > 0) p.setDone(v); return p.update; };
const bowl = (g: THREE.Group, i: number, whisk = true) => { const b = makeMixBowl(); g.add(b.obj); const [e, c, m] = [[.0001, 0, 0], [.27, 0, 0], [.6, 0, 0], [1, 0, 0], [1, .5, 0], [1, 1, 0], [1, 1, .1], [1, 1, .4], [1, 1, 1]][i]; for (const n of [0, 1, 2]) b.setEgg(Math.max(0, Math.min(1, e < 1 ? e * 2 - n * .6 : 1)), n); b.setCheese(c); b.setMix(m); if (m && whisk) put(g, makeWhisk(), .1, .12, .1); return b; };
const pan = (g: THREE.Group, i: number) => { g.add(makePan()); const p = makePanMix(1, 1); put(g, p.obj, 0, .12, 0); const [a, c, m] = [[.0, 0, 0], [.45, 0, 0], [1, 0, 0], [1, .5, 0], [1, 1, .3], [1, 1, 1]][i]; p.setPasta(a); p.setCream(c); p.setMix(m); };
const dish = (g: THREE.Group, v: number, e = 0) => { g.add(makePlate(1.8)); const c = makeCarbonara(v); put(g, c.obj, 0, .144, 0); if (e) { const n = e * 4 + 1e-4; c.fork.eat(Math.floor(n), n % 1, 1); } };
export const views: Record<string, () => View> = {
  tigela: () => grid(5, (g, i) => { bowl(g, [0, 2, 5, 7, 8][i]); }, 3.4, 3), tigelaPerto: () => grid(1, g => { bowl(g, 7); }, 0, 0, 1, near(3)), tigelaPronta: () => grid(1, g => { bowl(g, 8); }, 0, 0, 1, near(3)), tigela1: () => grid(1, g => { bowl(g, 1); }, 0, 0, 1, near(3.4)), tigela3: () => grid(1, g => { bowl(g, 3); }, 0, 0, 1, near(3)), tigela5: () => grid(1, g => { bowl(g, 5); }, 0, 0, 1, near(3)), tigela6: () => grid(1, g => { bowl(g, 6); }, 0, 0, 1, near(3)),
  virar: () => grid(3, (g, i) => { const b = bowl(g, 8, false); b.obj.rotation.z = -[.4, .8, 1.3][i]; b.obj.position.y = 1; b.setPour([.05, .4, .8][i]); }),
  panela: () => grid(6, (g, i) => pot(g, [0, .3, .6, 1, 1.5, 2][i])), ...Object.fromEntries([0, .04, .2, .3, .45, .6, .8, 1, 1.5, 2].map(v => ['panela' + v * 100, () => grid(1, g => pot(g, v), 0, 0, 1, near(3, .7))])),
  bacon: () => grid(3, (g, i) => { g.add(makePan()); put(g, makeBacon(i).obj, 0, .12, 0); }), baconPerto: () => grid(1, g => { g.add(makePan()); put(g, makeBacon(1).obj, 0, .12, 0); }, 0, 0, 1, near()), baconCru: () => grid(1, g => { g.add(makePan()); put(g, makeBacon(0).obj, 0, .12, 0); }, 0, 0, 1, near()),
  frigideira: () => grid(6, pan), ...Object.fromEntries([1, 2, 3, 4, 5].map(i => ['frigideira' + i, () => grid(1, g => pan(g, i), 0, 0, 1, near(3, .5))])),
  prato: () => grid(4, (g, i) => dish(g, [0, 1, 2, 1][i], i === 3 ? .5 : 0), 4, 3.9, 2, { ...K, w: 12, h: 8.4 }), pratoPerto: () => grid(1, g => dish(g, 1), 0, 0, 1, near(3.4, .4)), pratoCru: () => grid(1, g => dish(g, 0), 0, 0, 1, near(3.4, .4)), comido: () => grid(3, (g, i) => dish(g, 1, [.25, .5, .8][i]), 4, 1, 3, { ...K, w: 12.4 }), comidoPerto: () => grid(1, g => dish(g, 1, .5), 0, 0, 1, near(3.4, .4)), pratoCliente: () => grid(1, g => dish(g, 1), 0, 0, 1, { t: [.35, .8, 0], w: 5.6, h: 4, pitch: .2 }),
  monte: () => grid(3, (g, i) => { g.add(makePlate(.95)); put(g, makePasta(i), 0, .08, 0); }),
  utensilios: () => grid(3, (g, i) => { g.add([makeRawPasta, makeWhisk, makeSpoon][i]()); }, 1.9, 1, 3, near(3.6, .6)), maco: () => grid(1, g => { g.add(makeRawPasta()); }, 0, 0, 1, near(1.6, .1)),
  salao: () => grid(3, (g, i) => { dish(g, [1, 0, 2][i]); g.scale.setScalar(.28); }, 1.4, 1, 3, { t: [0, .3, 0], w: 6, h: 4, pitch: .4 }),
  mexendo: () => grid(6, (g, i) => { g.add(makePan()); const p = makePanMix(1, 1); put(g, p.obj, 0, .12, 0); p.setPasta(1); p.setCream(1); p.setMix([0, .15, .35, .5, .7, .9][i]); }),
  derramar: () => grid(6, (g, i) => { g.add(makePan()); const p = makePanMix(1, 1); put(g, p.obj, 0, .12, 0); p.setPasta([.7, .85, 1, 1, 1, 1][i]); p.setCream([0, 0, .1, .3, .7, .95][i]); }),
  /** custo: triângulos e tempo de criação, no console */
  custo: () => { const f: Record<string, () => THREE.Object3D> = { raw: makeRawPasta, pot: () => makePotPasta().obj, pasta: () => makePasta(1), bacon: () => makeBacon(1).obj, bowl: () => makeMixBowl().obj, mix: () => makePanMix(1, 1).obj, carb: () => makeCarbonara(1).obj, whisk: makeWhisk, spoon: makeSpoon }; for (const k in f) { const a = performance.now(); f[k](); const b = performance.now(), o = f[k](), c = performance.now(); let n = 0, d = 0; o.traverse(m => { const x = m as THREE.InstancedMesh; if (x.isMesh) { d++; n += (x.geometry.index?.count ?? x.geometry.attributes.position.count) / 3 * (x.isInstancedMesh ? x.count : 1); } }); console.warn(k, 'tri', n, 'malhas', d, '1a', (b - a).toFixed(1), '2a', (c - b).toFixed(1)); } return views.pratoPerto(); },
  /** trocas: em cima a peça de antes, embaixo a de depois */
  trocas: () => grid(6, (g, i) => {
    if (i % 3 === 0) { if (i) { g.add(makePot()); put(g, makePotPasta().obj, 0, .05, 0); } else { g.add(makePot()); const r = makeRawPasta(); r.children[0].visible = false; r.rotation.z = Math.PI / 2; put(g, r, RAW_IN_POT[0], .05 + RAW_IN_POT[1], 0); } return; }
    if (i % 3 === 1) { if (i > 3) { const p = makePasta(1); p.scale.set(...PASTA_IN_POT.scale); g.add(makePot()); put(g, p, 0, .05 + PASTA_IN_POT.y, 0); return; } return pot(g, 1); }
    if (i > 3) { g.add(makePan()); const c = makeCarbonara(1); c.obj.scale.set(...NEST_IN_PAN); put(g, c.obj, 0, .12, 0); } else pan(g, 5);
  }),
  /** etapa inteira do jeito do jogo */
  jogo: () => { const w = world(), s = w.scene; put(s, makeStove().obj, 0, 0, -1.2); put(s, makePot(), -1.6, .2, 0); const p = makePotPasta(); p.setDone(.2); put(s, p.obj, -1.6, .25, 0); const g = new THREE.Group(); put(s, g, 1.6, .2, 0); pan(g, 3); const b = makeMixBowl(); b.setMix(1); b.setPour(.4); b.obj.rotation.z = -.9; put(s, b.obj, 1.6 + CREAM_FROM[0] - 1.3, .32 + CREAM_FROM[1] + .55, 0); return { world: w, shot: K, update: p.update }; },
  icone: () => {
    const w = world(); document.body.style.cssText = 'margin:0'; const box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;background:#fff8ea;display:flex;gap:24px;align-items:center;justify-content:center;z-index:9'; document.body.append(box);
    const snap = (v: number) => { const g = new THREE.Group(), c = makeCarbonara(v).obj; c.position.y = .12; g.add(makePlate(1.5), c); return photo(g, { t: [0, .35, 0], w: 3.3, h: 3.3, pitch: .55 }, 224); };
    for (const [u, s] of [[snap(1), 80], [snap(0), 80], [snap(2), 80], [snap(1), 224]] as [string, number][]) { const i = new Image(); i.src = u; i.width = s; box.append(i); } const g = new THREE.Group(); g.add(makeFood('rice').obj); w.scene.add(g); return { world: w, shot: K };
  },
};
