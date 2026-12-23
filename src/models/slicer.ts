import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from '../core/materials';
import { lathe } from '../core/shapes';
import { clamp, group, mesh, mix, PI, rng, smooth } from '../core/util';
import { worn } from './grater';
import { cached, cbox, coin } from './leve';
import { PEP, pepFaceG, pepHalfG, pepM, pepSliceG } from './pizza';

/** Fatiar a calabresa: uma rampinha de madeira com uma lâmina só, a meia calabresa com pegador e as rodelas caindo na tigela. */
type Geo = THREE.BufferGeometry;
type V3 = [number, number, number];
/** inclinação da rampa (rotation.x), quanto ela sobe e desce a partir da lâmina, e a altura da lâmina na bancada */
export const SLICER = { tilt: .42, up: 1.45, down: .82, y: 1.2 };
/** Fatiador em pé na bancada. Origem no meio da lâmina: ponha em y = SLICER.y. A rampa desce para a câmera. */
export const makeSlicer = (): THREE.Group => cached('fatiador', () => {
  const { tilt, up, down, y: Y } = SLICER, W = .66, wood: Geo[] = [], box = (w: number, h: number, d: number, x: number, y: number, z: number, r = .03) => cbox(w, h, d, r).translate(x, y, z), L = up + down, mid = (down - up) / 2;
  for (const s of [-1, 1]) wood.push(box(.17, .3, L + .1, s * (W + .085), .02, mid, .05)); wood.push(box(W * 2 + .34, .24, .16, 0, .01, -up, .05));
  const plate = mergeGeometries([box(W * 2, .07, up - .14, 0, -.035, -up / 2 - .05, .02), box(W * 2, .07, down - .16, 0, -.075, down / 2 + .07, .02)])!;
  const blade = new THREE.BufferGeometry(); { // lâmina: fio para cima e para trás, de lado a lado
    const P: number[] = [], q = (a: number[], b: number[], c: number[], d: number[]) => P.push(...a, ...b, ...c, ...a, ...c, ...d), w = W; q([-w, .035, -.03], [-w, .012, .17], [w, .012, .17], [w, .035, -.03]); q([-w, .035, -.03], [w, .035, -.03], [w, -.03, .17], [-w, -.03, .17]); q([-w, .012, .17], [-w, -.03, .17], [w, -.03, .17], [w, .012, .17]);
    blade.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); blade.setAttribute('uv', new THREE.Float32BufferAttribute(P.filter((_, i) => i % 3 !== 1), 2)); blade.computeVertexNormals();
  }
  const screws = [-1, 1].map(s => coin(.05, .03, .01, 14, true).translate(s * (W + .085), .165, .06)), ramp = group(mesh(mergeGeometries(wood)!, mat.wood('mel')), mesh(plate, mat.enamel('#5f9c92')), mesh(blade, mat.steel('#e2e6e8', .22)), mesh(mergeGeometries(screws)!, mat.steel())); ramp.rotation.x = tilt;
  // pernas: altas atrás, baixas na frente
  const legs: Geo[] = [], foot = (z: number) => { const h = Y - Math.sin(tilt) * z - .08, d = Math.cos(tilt) * z; for (const s of [-1, 1]) legs.push(box(.17, h, .2, s * (W + .2), h / 2 - Y, d, .04)); return d; }, zb = foot(-up + .2), zf = foot(down - .16); for (const s of [-1, 1]) legs.push(box(.13, .13, zf - zb, s * (W + .2), .16 - Y, (zf + zb) / 2, .03)); legs.push(box(W * 2 + .4, .13, .13, 0, .42 - Y, zb, .03));
  return group(ramp, mesh(mergeGeometries(legs)!, mat.wood('claro')));
});

/** Meia calabresa em pé com o pegador na ponta. Origem na face cortada. `setLeft(k)`: gasta por baixo, na inclinação da rampa (1 = metade inteira, 0 = só o que cabe no pegador). */
export function makeHalfPep(): { obj: THREE.Group; setLeft(k: number): void } {
  const { u, m } = worn(pepM().clone() as THREE.MeshStandardMaterial, 0, -Math.tan(SLICER.tilt)), body = mesh(pepHalfG(), m), face = mesh(pepFaceG(), pepM(), [0, .004, 0]), grip = holder(), all = group(body, grip); grip.position.y = PEP.l - .2; face.castShadow = false;
  return { obj: group(all, face), setLeft(k) { const c = (1 - clamp(k, 0, 1)) * PEP.cut, t = Math.min(1, c / .1); u.value = c > 0 ? c : -9; all.position.y = -c; face.rotation.x = SLICER.tilt * t; face.scale.z = mix(1, 1 / Math.cos(SLICER.tilt), t); } };
}
/** Pegador: copinho com aba, que cobre a ponta e protege o dedo, e uma bolinha de segurar. */
const holder = (): THREE.Group => cached('pegador', () => group(
  mesh(lathe([[.255, 0], [.32, -.005], [.335, .02], [.325, .045], [.285, .06], [.275, .14], [.23, .215], [.12, .24], [0, .24]], 40), mat.enamel('#f0e4cf')),
  mesh(lathe([[.07, .22], [.06, .27], [.1, .31], [.135, .37], [.13, .44], [.08, .49], [0, .505]], 28), mat.wood('escuro'))));

/** Lugar de cada rodela na tigela de raio .74: cinco em volta e uma no meio, camada por camada. */
const lay = (n: number) => { const r = rng(12); return Array.from({ length: n }, (_, i) => { const c = Math.floor(i / 6), j = i % 6, mid = j === 5, a = (j + c * .5) / 5 * PI * 2 + r() * .3, d = mid ? .04 : .31 + c * .03 + r() * .03; return { p: [Math.cos(a) * d, .13 + c * .078 + (mid ? .05 : 0) + r() * .012, Math.sin(a) * d] as V3, e: [mid ? .16 : Math.sin(a) * -.42 + (r() - .5) * .16, r() * 6.3, mid ? .1 : Math.cos(a) * .42 + (r() - .5) * .16] as V3 }; }); };
const FALL = .52, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), NIL = new THREE.Vector3(0, 0, 0);
/**
 * As `n` rodelas de uma pizza, no espaço da tigela. São as que caem do fatiador, as que ficam na tigela e as que vão para a pizza.
 * `drop()` solta a próxima: desliza por baixo da rampa, de `a` até `b`, e cai no lugar dela. `show(k)` = só as `k` primeiras, já pousadas.
 */
export function makePepPile(n: number, a: V3 = [0, 1, -1], b: V3 = [0, .8, -.4]) {
  const o = new THREE.InstancedMesh(pepSliceG(), pepM(), n), L = lay(n), t = new Float32Array(n).fill(-1); let next = 0; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const put = (i: number) => {
    const { p, e } = L[i], k = clamp(t[i], 0, 1), s = clamp(k / .28, 0, 1), f = clamp((k - .28) / .72, 0, 1), y0 = mix(a[1], b[1], s), q = clamp(f * 1.15, 0, 1), x = mix(a[0], b[0], s), z = mix(a[2], b[2], s);
    P.set(mix(x, p[0], q), f < .87 ? mix(y0, p[1], (f / .87) ** 2) : p[1] + Math.sin((f - .87) / .13 * PI) * .03, mix(z, p[2], q)); Q.setFromEuler(E.set(SLICER.tilt, 0, 0)).slerp(Q2.setFromEuler(E.set(e[0], e[1], e[2])), smooth(q)); if (f > 0 && f < .87) Q.multiply(Q2.setFromEuler(E.set(Math.sin(f / .87 * PI) * .9, 0, 0)));
    o.setMatrixAt(i, M.compose(P, Q, t[i] < 0 ? NIL : ONE)); o.instanceMatrix.needsUpdate = true;
  };
  for (let i = 0; i < n; i++) put(i);
  return { obj: o, n, get out() { return next; }, get still() { return next === n && t[n - 1] >= 1; }, drop() { if (next < n) t[next++] = 0; },
    update(dt: number) { for (let i = 0; i < next; i++) if (t[i] < 1) { t[i] = Math.min(1, t[i] + dt / FALL); put(i); } },
    show(k: number) { if (k === next && (k === 0 || t[k - 1] >= 1)) return; next = k; for (let i = 0; i < n; i++) { t[i] = i < k ? 1 : -1; put(i); } } };
}
/** Para o desenho do pedido: a meia calabresa deitada e três rodelas. */
export function makePepIcon(): THREE.Group {
  const h = makeHalfPep(), g = group(h.obj); h.obj.rotation.set(0, .55, -PI / 2 + .02, 'YXZ'); h.obj.position.set(-.3, PEP.r, -.12);
  for (const [x, y, z, rx, rz] of [[-.52, .1, .12, .5, .35], [-.3, .13, .42, .55, .1], [.12, .1, .5, .6, -.15]]) { const s = mesh(pepSliceG(), pepM(), [x, y, z], [rx, 0, rz]); g.add(s); } h.obj.children[0].children[1].removeFromParent(); return g;
}

