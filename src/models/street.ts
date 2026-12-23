import * as THREE from 'three';
import { makeWorld, type Shot, type World } from '../core/engine';
import { contact, mat } from '../core/materials';
import { ball, capsule, lathe, rbox, smoothNormals, tube, wobble } from '../core/shapes';
import { colorTex, hex, memo, mixRGB, normalTex, tileNoise } from '../core/textures';
import { clamp, fbm, group, mesh, mix, PI, rng, smoothstep } from '../core/util';
import { cbox, coin, shadowOnly } from './leve';
import { makeSteam } from './props';
import type { Puff } from './types';
import { blade, box, Build, floorSheet, lightMat, M as K, plant, quad, SUN, wood, type Geo, type R3 } from './rooms/kit';
import { ROOM_IDS } from './rooms';
import type { RoomId, Sky } from './rooms/types';

/**
 * A ruazinha em miniatura onde ela escolhe o restaurante. Cada prédio nasce em madeira crua, com corrente e cadeado,
 * e vai sendo pintado de baixo para cima conforme os corações chegam. Aberto, fica todo colorido.
 */
export const LOTS: RoomId[] = ROOM_IDS.slice(0, 4);
/** Altura que cobre qualquer prédio, com coqueiro e chaminé. */
const TOP = 4.1;
export const DAY: Sky = { bg: '#bfe6f2', sun: '#ffe8c8', sunPower: 3, ambient: .64, bench: '#fff' };
export const DUSK: Sky = { bg: '#6a5f9c', sun: '#ff9270', sunPower: 1.7, ambient: .34, bench: '#fff' };
/** Deitado: uma fileira. Em pé: duas, uma atrás da outra. Nos dois, um pedaço do próximo aparece na borda e a rua desliza com o dedo. */
export const STREET_SHOT = { wide: { t: [0, 2.0, .5], w: 14.2, h: 7.6, pitch: .19 } as Shot, tall: { t: [0, .55, -3.05], w: 9.3, h: 11.6, pitch: .56 } as Shot };
/** Distância entre os prédios, e a fileira de trás com o tablet em pé. */
const GAP = { wide: 3.75, tall: 4.15 }, BACK = -8;
const spot = (i: number, tall: boolean): R3 => tall ? [Math.floor(i / 2) * GAP.tall, i % 2 ? BACK : 0, i % 2 ? -.04 : .04] : [i * GAP.wide, i % 2 ? -.12 : .1, i % 2 ? -.04 : .04];
/** Onde a chef para, na frente do prédio, e o miolo da rua. */
const STAND = 2.25, ROAD = 3.05;

const C = { plaster: '#f8e2b6', sage: '#8fb894', teal: '#4f9d89', terra: '#d0694a', trim: '#fbf3e4', red: '#c03a30', snow: '#ffffff', straw: '#f3c75f', coral: '#ee7c66', aqua: '#36adb6', sun: '#f6c23f' };
const M = {
  trim: () => mat.paint(C.trim, .72),
  /** tábuas em pé; a cor do material tinge */
  board: (color: string) => memo('rua:board' + color, () => {
    const N = 6, f = (u: number) => { const k = u * N % 1; return Math.min(k, 1 - k); };
    const map = colorTex('rua-tabuas', 256, 128, (u, v) => { const i = Math.floor(u * N), s = (.96 + (i * 37 % 5 - 2) * .02 + .07 * (tileNoise(u, v, 5, 3, 3) - .5)) * mix(.5, 1, smoothstep(.02, .09, f(u))) * 255; return [s, s * .99, s * .97]; });
    const m = new THREE.MeshStandardMaterial({ map, normalMap: normalTex('lambri', 384, 128, 1.6, u => smoothstep(.01, .07, f(u))), color, normalScale: new THREE.Vector2(.8, .8), roughness: .8 }); m.userData.tint = true; return m;
  }),
  grass: () => memo('rua:grass', () => {
    const a = hex('#8fbf59'), b = hex('#79ad49'), c = hex('#a6cf6c');
    const map = colorTex('rua-grama', 256, 256, (u, v) => mixRGB(mixRGB(a, b, smoothstep(.45, .7, tileNoise(u, v, 6, 3, 4))), c, smoothstep(.5, .75, tileNoise(u, v, 30, 8, 2)) * .6));
    return new THREE.MeshStandardMaterial({ map, normalMap: normalTex('fine', 256, 256, 1.6, (u, v) => tileNoise(u, v, 48, 1, 3)), normalScale: new THREE.Vector2(.7, .7), roughness: .95 });
  }),
  /** calçamento de pedrinhas arredondadas */
  cobble: () => memo('rua:cobble', () => {
    const N = 8, s = rng(4), R = Array.from({ length: 64 }, () => s()), f = (u: number, v: number) => { const y = v * N, j = Math.floor(y) % N, x = u * N + (j % 2) * .5 + R[j] * .2, i = Math.floor(x) % N, a = Math.abs(x % 1 - .5) * 2, b = Math.abs(y % 1 - .5) * 2; return { d: (a ** 4 + b ** 4) ** .25, id: j * N + i }; };
    const g = hex('#b99a70'), A = hex('#ecd9b6'), B = hex('#d8b98c'), D = hex('#e5c19a');
    const map = colorTex('rua-pedras', 256, 256, (u, v) => { const q = f(u, v), p = mixRGB(mixRGB(A, B, R[q.id]), D, R[(q.id + 9) % 64] * .7), n = .96 + .08 * tileNoise(u, v, 12, 2, 2); return mixRGB([p[0] * n, p[1] * n, p[2] * n], g, smoothstep(.84, .96, q.d)); });
    return new THREE.MeshStandardMaterial({ map, normalMap: normalTex('rua-pedras', 256, 256, 2.2, (u, v) => 1 - smoothstep(.55, 1, f(u, v).d)), normalScale: new THREE.Vector2(.6, .6), roughness: .9 });
  }),
  straw: () => memo('rua:straw', () => new THREE.MeshStandardMaterial({ color: C.straw, vertexColors: true, roughness: .92, side: THREE.DoubleSide })),
  /** vidraça: clara de dia, acesa ao entardecer */
  glass: () => memo('rua:glass', () => { const m = new THREE.MeshStandardMaterial({ color: '#a9d3d8', roughness: .3, emissive: '#ff9f2a', emissiveIntensity: .1 }); return m; }),
  /** água rasa */
  sea: () => memo('rua:sea', () => new THREE.MeshPhysicalMaterial({ color: '#4cc3d0', roughness: .32, normalMap: normalTex('soft', 256, 256, 2.2, (u, v) => tileNoise(u, v, 7, 2, 4)), normalScale: new THREE.Vector2(.5, .5), clearcoat: .4, clearcoatRoughness: .3 })),
  sky: () => memo('rua:sky', () => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })),
};

// ---- peças ----
const uvScale = (g: Geo, k: number) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / k, u.getY(i) / k); return g; };
/** Bloco com o perfil dado, de frente para +z (ou para +x), centrado na profundidade. */
function prism(pts: number[][], depth: number, side = false) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2); return side ? g.rotateY(PI / 2) : g; }
/** Tapete de chão com contorno mole e borda baixinha: areia, neve, canteiro. */
function patch(rx: number, rz: number, h: number, seed: number, bump = 0) {
  const N = 48, R = [[0, 1], [.3, 1], [.6, 1], [.85, 1], [.95, .8], [1, 0]], p: number[] = [], uv: number[] = [], id: number[] = [];
  for (const [k, y] of R) for (let i = 0; i <= N; i++) {
    const a = i / N * PI * 2, c = Math.cos(a), s = Math.sin(a), q = (Math.abs(c) ** 3.6 + Math.abs(s) ** 3.6) ** (-1 / 3.6) * (1 + .1 * (fbm(c * 1.6 + 9, s * 1.6 + 9, seed, 2) - .5)), x = c * q * rx * k, z = s * q * rz * k;
    p.push(x, h * y + (y === 1 ? bump * fbm(x * 1.1 + 20, z * 1.1 + 20, seed, 3) : 0), z); uv.push(x / 2, z / 2);
  }
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; id.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); smoothNormals(g); return g;
}
/** Coração fofo, de frente para +z, com cerca de 1 de largura. */
export const heartGeo = () => memo('rua:heart', () => {
  const s = new THREE.Shape(); s.moveTo(0, -.4); s.bezierCurveTo(-.2, -.22, -.44, -.04, -.44, .17); s.bezierCurveTo(-.44, .4, -.12, .46, 0, .2); s.bezierCurveTo(.12, .46, .44, .4, .44, .17); s.bezierCurveTo(.44, -.04, .2, -.22, 0, -.4);
  const g = new THREE.ExtrudeGeometry(s, { depth: .1, bevelThickness: .11, bevelSize: .07, bevelSegments: 4, curveSegments: 9 }).translate(0, 0, -.05); smoothNormals(g); g.userData.shared = true; return g;
});
export const heartMat = () => mat.enamel('#e2432f');

function windowAt(b: Build, x: number, y: number, z: number, w: number, h: number) {
  const t = M.trim(); b.add(M.glass(), new THREE.PlaneGeometry(w, h), [x, y, z + .015]);
  for (const s of [-1, 1]) { b.add(t, box(.08, h + .12, .09, .015), [x + s * w / 2, y, z + .03]); b.add(t, box(w + .16, .08, .09, .015), [x, y + s * h / 2, z + .03]); }
  b.add(t, box(.05, h, .06, .01), [x, y, z + .03]); b.add(t, box(w, .045, .06, .01), [x, y + h * .12, z + .03]); b.add(t, box(w + .24, .06, .17, .015), [x, y - h / 2 - .05, z + .06]);
}
/** Flor simples de miolo redondo. */
function flower(b: Build, x: number, y: number, z: number, r: number, c: string) { for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2; b.add(mat.paint(c, .85), ball(1, 6, 4), [x + Math.cos(a) * r * .8, y + Math.sin(a) * r * .5, z + Math.sin(a) * r * .5], [.5, 0, a], [r * .62, r * .42, r * .36]); } b.add(mat.paint('#e8a93a', .8), ball(r * .42, 6, 5), [x, y + r * .1, z + r * .15]); }

// ---- casinha ----
function casa(b: Build, soft: Build) {
  const W = 2.75, D = 2, H = 1.95, R = .98, zf = D / 2, t = M.trim(), tile = ['#d0694a', '#dc7a55', '#c25c40', '#d97250'].map(c => mat.clay(c)), r = rng(3);
  b.add(mat.paint('#d8cbb3', .95), box(W + .14, .14, D + .14, .03), [0, .07, 0]);
  b.add(mat.paint(C.plaster, .92), prism([[-zf, .1], [zf, .1], [zf, H], [0, H + R], [-zf, H]], W, true));
  const low = (w: number, x: number, z: number, ry: number) => b.add(M.board(C.sage), uvScale(new THREE.PlaneGeometry(w, .6).translate(0, .44, 0), 1), [x, 0, z], [0, ry, 0]);
  low(W + .02, 0, zf + .012, 0); low(D + .02, W / 2 + .012, 0, PI / 2); low(D + .02, -W / 2 - .012, 0, -PI / 2);
  b.add(t, box(W + .08, .07, .07, .02), [0, .76, zf + .02]); for (const s of [-1, 1]) { b.add(t, box(.07, .07, D + .06, .02), [s * (W / 2 + .02), .76, 0]); b.add(t, box(.12, H - .1, .12, .02), [s * W / 2, .1 + (H - .1) / 2, zf]); }
  // telhado de telhas soltas
  const a = Math.atan2(R + .14, zf + .34), L = Math.hypot(R + .14, zf + .34), rows = 6, cols = 12, tw = (W + .5) / cols;
  for (const s of [1, -1]) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const d = (j + .5) / rows * L; b.add(tile[Math.floor(r() * 4)], cbox(tw * .97, .085, L / rows * 1.34, .035), [(i - (cols - 1) / 2) * tw, H + R + .1 - Math.sin(a) * d + r() * .012, s * Math.cos(a) * d], [s * (a - .1), 0, 0]); }
  for (let i = 0; i < 9; i++) b.add(tile[i % 4], capsule(.095, .24, 9), [(i - 4) * .36, H + R + .12, 0], [0, 0, PI / 2]);
  for (const s of [-1, 1]) for (const q of [-1, 1]) b.add(t, box(.09, .13, L - .24, .02, 2), [s * (W / 2 + .17), H + R + .01 - Math.sin(a) * (L / 2 - .1), q * Math.cos(a) * (L / 2 - .1)], [q * a, 0, 0]);
  // chaminé de tijolo
  b.add(mat.clay('#c9785a'), box(.36, .8, .36, .02), [.85, H + R + .06, -.36]); b.add(mat.clay('#b0634a'), box(.48, .1, .48, .02), [.85, H + R + .48, -.36]);
  // porta com almofadas e degrau
  const dx = -.78, door = mat.paint(C.teal, .66), z = zf + .02; b.add(door, box(.66, 1.32, .08, .02), [dx, .8, z]); for (const s of [-1, 1]) b.add(t, box(.1, 1.44, .11, .02), [dx + s * .38, .84, z + .01]); b.add(t, box(.9, .11, .13, .02), [dx, 1.53, z + .01]);
  b.add(door, box(.46, .44, .05, .03), [dx, .48, z + .035]); b.add(M.glass(), new THREE.CircleGeometry(.19, 24), [dx, 1.12, z + .046]); b.add(t, new THREE.TorusGeometry(.2, .035, 7, 26), [dx, 1.12, z + .045]); b.add(mat.brass(), ball(.045, 10, 7), [dx + .24, .78, z + .08]);
  b.add(mat.paint('#e4d6bd', .95), box(.98, .12, .42, .03), [dx, .06, zf + .24]);
  // vitrine, floreira e toldo listrado
  windowAt(b, .5, 1.16, zf, 1.2, .64); b.add(wood('mel'), box(1.24, .17, .2, .03), [.5, .66, zf + .15]); const fl = ['#ee7c66', '#ffd45e', '#fff4e2', '#ef8fa0'];
  for (let i = 0; i < 8; i++) { const x = .5 + (i - 3.5) * .15; b.add(mat.leaf('#5f9d4d'), wobble(ball(.085, 7, 5), .02, 6, i), [x, .77, zf + .15 + (i % 2) * .03]); flower(b, x, .86 + (i % 3) * .035, zf + .18 + (i % 2) * .04, .062, fl[i % 4]); }
  const n = 11, sw = (W - .1) / n, aw = [mat.cloth('#3f9c84', 6), mat.cloth('#fff3df', 6)];
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * sw, m = aw[i % 2]; b.add(m, cbox(sw * 1.01, .035, .74, .012), [x, 1.735, zf + .32], [.5, 0, 0]); b.add(m, new THREE.CylinderGeometry(sw / 2, sw / 2, .03, 14, 1, false, -PI / 2, PI).rotateX(PI / 2), [x, 1.535, zf + .645]); b.add(m, box(sw * 1.01, .07, .03, .008), [x, 1.56, zf + .645]); }
  plant(b, soft, -1.36, zf + .42, .72, 5, 11); plant(b, soft, 1.3, zf + .4, .58, 8, 12, 0, 1, '#4f9d89');
}

// ---- quiosque da praia ----
function frond(L: number, bend: number, tone: string, n = 10) {
  const p: number[] = [], sw: number[] = [], c: number[] = [], A = new THREE.Color(tone), k = new THREE.Color(), at = (t: number): R3 => [0, L * (.42 * t - bend * t * t), L * (t - .22 * t * t)];
  const put = (v: R3, t: number, f: number) => { p.push(v[0], v[1], v[2]); sw.push(t * 1.8); k.copy(A).multiplyScalar(f).toArray(c, c.length); };
  for (let i = 0; i < n; i++) { const t = i / n, a = at(t), q = at(t + 1.3 / n), w = L * .34 * Math.sin(PI * (.16 + t * .78)) ** .7, e = at(Math.min(1.1, t + .18)); for (const s of [-1, 1]) { const tip: R3 = [s * w, e[1] - w * .42, e[2]], v = i % 2 ? .92 : 1.08, l: [R3, number][] = s > 0 ? [[a, .8], [tip, 1.1], [q, .88]] : [[a, .8], [q, .88], [tip, 1.1]]; l.forEach(([x, f]) => put(x, t, f * v)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(sw, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(p.length / 3 * 2).fill(.5), 2)); g.computeVertexNormals(); return g;
}
/** Uma saia de palha em volta do quiosque, com as pontas desiguais. Cada fio é uma fitinha. */
function thatch(r0: number, y0: number, r1: number, y1: number, n: number, seed: number, sx: number, sz: number) {
  const r = rng(seed), p: number[] = [], c: number[] = [], P = (a: number, q: number, y: number) => { const x = Math.cos(a), z = Math.sin(a), k = q * (x ** 6 + z ** 6) ** (-1 / 6); return [x * k * sx, y, z * k * sz]; };
  const v = (q: number[], k: number) => { p.push(...q); c.push(k, k * .96, k * .88); };
  for (let i = 0; i < n; i++) {
    const a = i / n * PI * 2, d = PI * 2 / n * (.62 + r() * .14), e = .9 + r() * .12, k = .86 + r() * .22, o = r() * .035, yl = mix(y0, y1, e), rl = mix(r0, r1, e) + o, A = P(a - d, r0, y0), B = P(a + d, r0, y0), D = P(a - d * .8, rl, yl), E = P(a + d * .8, rl, yl), T = P(a + (r() - .5) * d, rl + .03, yl - .1 - r() * .05);
    v(A, k * .55); v(B, k * .55); v(E, k); v(A, k * .55); v(E, k); v(D, k); v(D, k); v(E, k); v(T, k * 1.08);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(p.length / 3 * 2).fill(.5), 2)); g.computeVertexNormals(); return g;
}
function bamboo(b: Build, x: number, z: number, y0: number, y1: number, R = .065) { const p: [number, number][] = [[R, 0]], h = y1 - y0, n = 5; for (let i = 1; i < n; i++) { const y = i / n * h; p.push([R * .97, y - .025], [R * 1.22, y], [R, y + .03]); } p.push([R, h]); b.add(mat.paint('#e3bb6c', .65), lathe(p, 10), [x, y0, z]); }
function praia(b: Build, soft: Build, flat: Build) {
  flat.add(mat.clay('#f6dfa6'), patch(1.98, 1.78, .07, 3, .05), [0, 0, -.1]);
  // marzinho no fundo e na lateral, com espuma
  flat.add(M.sea(), patch(1.98, 1.3, .1, 8), [0, 0, -2.75]); b.mini = true;
  const foam: number[][] = Array.from({ length: 13 }, (_, i) => [(i - 6) * .31, .1, -1.52 + Math.sin(i * 1.7) * .07]); b.add(mat.paint('#ffffff', .9), tube(foam, .045, 40, 6)); b.mini = false;
  const X = 1.12, zf = .72, zb = -.72, fy = .2;
  b.add(wood('claro'), box(2.7, .14, 2.0, .03), [0, .13, .02]); for (let i = 0; i < 9; i++) b.add(wood('claro'), box(.285, .05, 2.06, .012, 2), [(i - 4) * .3, .21, .02]);
  for (const x of [-X, X]) for (const z of [zf, zb]) bamboo(b, x, z, fy, 2.05);
  // parede do fundo com prateleira e garrafinhas
  b.add(M.board('#fdf6e6'), uvScale(new THREE.PlaneGeometry(X * 2, 1.7).translate(0, .85 + fy, 0), 1), [0, 0, zb + .02]); b.add(M.board('#fdf6e6'), uvScale(new THREE.PlaneGeometry(X * 2, 1.7).translate(0, .85 + fy, 0), 1), [0, 0, zb - .02], [0, PI, 0]);
  b.add(wood('mel'), box(1.9, .05, .24, .01), [0, 1.42, zb + .14]); [C.coral, C.aqua, C.sun, '#fff3dc', C.aqua, C.coral, C.sun].forEach((c, i) => b.add(mat.ceramic(c, .45), lathe(i % 2 ? [[0, 0], [.07, 0], [.08, .05], [.07, .16], [.03, .2], [.032, .27], [0, .27]] : [[0, 0], [.06, 0], [.095, .08], [.09, .14], [.08, .14], [0, .1]], 12), [(i - 3) * .26, 1.445, zb + .14]));
  // balcão de tábuas coloridas
  const cols = [C.coral, '#fff3dc', C.aqua, '#fff3dc', C.sun, '#fff3dc', C.coral, '#fff3dc', C.aqua, '#fff3dc', C.sun]; cols.forEach((c, i) => b.add(mat.paint(c, .8), box(.196, .82, .07, .02), [(i - 5) * .203, fy + .43, zf + .02]));
  b.add(wood('claro'), box(2.5, .09, .52, .03), [0, 1.08, zf + .02]);
  b.add(mat.ceramic('#fff3dc', .5), lathe([[0, 0], [.12, 0], [.24, .1], [.26, .16], [.23, .15], [.1, .04], [0, .04]], 20), [-.55, 1.125, zf + .04]); for (const [x, z, c] of [[-.63, .02, '#ef8a34'], [-.47, .0, '#e8503c'], [-.55, .12, '#f3bb30']] as const) b.add(mat.paint(c, .6), ball(.095, 12, 9), [x, 1.28, zf + z]);
  b.add(mat.clay('#7a4c2e'), lathe([[0, 0], [.1, .02], [.15, .12], [.13, .22], [.11, .23], [.12, .13], [0, .05]], 16), [.55, 1.125, zf + .03]); b.add(mat.paint('#fff8ea'), coin(.115, .02, .008, 14, true), [.55, 1.32, zf + .03]); b.add(mat.paint(C.coral), tube([[0, 0, 0], [.05, .2, 0], [.13, .26, 0]], .014, 6, 5), [.57, 1.3, zf + .03]);
  // telhado de palha em camadas
  for (const [r0, y0, r1, y1, n, s] of [[1.0, 2.36, 1.5, 1.9, 74, 1], [.72, 2.78, 1.24, 2.27, 62, 2], [.4, 3.14, .92, 2.64, 48, 3], [.03, 3.5, .6, 2.98, 30, 4]] as const) b.add(M.straw(), thatch(r0, y0, r1, y1, n, s, 1.12, .84));
  b.add(mat.clay('#d9ac5c'), ball(.11, 12, 8), [0, 3.49, 0]); b.add(wood('mel'), box(2.7, .09, .09, .02), [0, 2.03, zf]); b.add(wood('mel'), box(.09, .09, 1.6, .02), [X, 2.03, 0]); b.add(wood('mel'), box(.09, .09, 1.6, .02), [-X, 2.03, 0]);
  // coqueiro
  const path: R3[] = [[-1.55, .02, -.75], [-1.66, .9, -.72], [-1.6, 1.9, -.6], [-1.38, 2.85, -.4], [-1.22, 3.3, -.3]], top = path[4], r = rng(6); b.add(mat.clay('#b98c5c'), tube(path, t => .125 * (1.25 - .45 * t) * (1 + .16 * (t * 11 % 1)), 24, 9)); for (let i = 0; i < 3; i++) b.add(mat.clay('#8a5a36'), ball(.12, 9, 7), [top[0] + Math.sin(i * 2.1 - 1) * .15, top[1] - .1, top[2] + .13]);
  for (let i = 0; i < 10; i++) soft.add(K.leaf(), frond(1.0 + r() * .22, .62 + (i % 3) * .2 + r() * .1, ['#5fa552', '#7dbd5e', '#4e9550'][i % 3]).rotateX(i % 3 === 1 ? -.35 : 0).rotateY(i / 10 * PI * 2 + r() * .3), top);
  // prancha e bola
  b.add(mat.paint(C.aqua, .5), ball(1, 22, 14), [1.62, .98, .62], [-.16, -.25, .1], [.24, .92, .05]); b.add(mat.paint(C.sun, .5), ball(1, 14, 12), [1.625, .985, .645], [-.16, -.25, .1], [.07, .88, .045]);
  b.add(mat.paint('#fff6e6', .5), ball(.24, 20, 14), [-1.15, .3, 1.35]); for (let i = 0; i < 3; i++) b.add(mat.paint([C.coral, C.aqua, C.sun][i], .5), new THREE.SphereGeometry(.243, 8, 14, i * PI * 2 / 3, PI / 3), [-1.15, .3, 1.35], [.5, .3, .4]);
}

// ---- celeiro ----
function sunflower(b: Build, soft: Build, x: number, z: number, h: number, R: number, yaw: number, seed: number) {
  const g = mat.leaf('#6aa84b'), s = Math.sin(seed * 5) * .06; b.add(g, tube([[0, 0, 0], [s, h * .5, 0], [s * .4, h, .02]], .028, 7, 6), [x, 0, z]);
  const c = Math.cos(yaw), q = Math.sin(yaw), P = (u: number, v: number, w: number): R3 => [x + s * .4 + u * c + w * q, h + v, z + .04 - u * q + w * c];
  for (let k = 0; k < 13; k++) { const a = k / 13 * PI * 2; b.add(mat.paint(k % 2 ? '#fbc02c' : '#f3aa1f', .85), ball(1, 6, 4), P(Math.cos(a) * R * .78, Math.sin(a) * R * .78, .03), [0, yaw, a], [R * .4, R * .17, R * .08]); }
  b.add(mat.clay('#6b3f22'), ball(1, 14, 8), P(0, 0, .05), [0, yaw, 0], [R * .5, R * .5, R * .2]);
  for (const k of [-1, 1]) soft.add(K.leaf(), blade(.34, .2, .9, '#67a04a', 4), [x + s * .8, h * (.4 + k * .1), z], [0, k * 1.3 + yaw, 0]);
}
function fazenda(b: Build, soft: Build, flat: Build) {
  const W = 1.32, E = 1.5, K1 = [.98, 2.32], P = 2.92, D = 2, zf = D / 2, t = M.trim(), red = M.board(C.red), roof = ['#8d7466', '#9a8172', '#816a5e'].map(c => mat.paint(c, .9));
  flat.add(M.board('#e2c38c'), patch(1.7, .42, .03, 5), [0, 0, 1.3], [0, 0, 0]);
  b.add(mat.paint('#cfc0a8', .95), box(W * 2 + .12, .14, D + .12, .03), [0, .07, 0]);
  b.add(red, uvScale(prism([[-W, .1], [W, .1], [W, E], [K1[0], K1[1]], [0, P], [-K1[0], K1[1]], [-W, E]], D), 1.05));
  // telhado de duas águas quebradas, em fiadas
  const slab = (x0: number, y0: number, x1: number, y1: number, n: number) => { for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const k = (i + .5) / n, a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0) / n; b.add(roof[(i + (s > 0 ? 1 : 0)) % 3], box(L * 1.28, .09, D + .44, .03, 2), [s * (mix(x0, x1, k) + .03), mix(y0, y1, k) + .05, 0], [0, 0, s * (a + .09)]); } };
  slab(0, P + .02, K1[0] + .06, K1[1] - .02, 4); slab(K1[0] + .02, K1[1] + .02, W + .16, E - .12, 3); b.add(roof[2], capsule(.085, D + .3, 9), [0, P + .1, 0], [PI / 2, 0, 0]);
  const strip = (x0: number, y0: number, x1: number, y1: number, w = .1, z = zf + .03, d = .07) => b.add(t, box(Math.hypot(x1 - x0, y1 - y0) + w * .5, w, d, .015, 0), [(x0 + x1) / 2, (y0 + y1) / 2, z], [0, 0, Math.atan2(y1 - y0, x1 - x0)]);
  for (const s of [-1, 1]) { strip(s * W * .97, .14, s * W * .97, E, .11); strip(s * W * .97, E, s * K1[0] * .97, K1[1] - .05, .11, zf + .2); strip(s * K1[0] * .97, K1[1] - .05, 0, P - .06, .11, zf + .2); }
  // porteira com X
  const gw = .62, gh = 1.22; b.add(M.board('#a83028'), uvScale(new THREE.PlaneGeometry(gw * 2, gh), 1), [0, .14 + gh / 2, zf + .02]);
  for (const s of [-1, 1]) { const x = s * gw / 2, y0 = .2, y1 = .14 + gh - .06, e = gw / 2 - .06; strip(x - e, y0, x - e, y1, .08); strip(x + e, y0, x + e, y1, .08); strip(x - e, y0, x + e, y0, .08); strip(x - e, y1, x + e, y1, .08); strip(x - e, y0, x + e, y1, .07, zf + .025); strip(x - e, y1, x + e, y0, .07, zf + .022); }
  strip(-gw - .1, gh + .22, gw + .1, gh + .22, .12, zf + .05, .12);
  // palheiro: janelinha com feno saindo
  b.add(mat.paint('#5a2a20', .95), new THREE.PlaneGeometry(.6, .52), [0, 2.05, zf + .012]); for (const s of [-1, 1]) { strip(s * .33, 1.76, s * .33, 2.34, .08); } strip(-.36, 1.76, .36, 1.76, .09, zf + .06, .12); strip(-.36, 2.34, .36, 2.34, .09);
  const hay = mat.clay('#edc65c'), r = rng(9); b.add(hay, wobble(ball(1, 16, 10), .12, 3, 2), [0, 1.88, zf - .02], [0, 0, 0], [.29, .16, .16]); b.mini = true;
  for (let i = 0; i < 26; i++) b.add(mat.paint(i % 2 ? '#f6d678' : '#dcae42', .9), new THREE.ConeGeometry(.014, .24, 3), [(r() - .5) * .5, 1.84 + r() * .1, zf + .08 + r() * .06], [1.2 + r(), 0, (r() - .5) * 2]); b.mini = false;
  // fardos, cerca e girassóis
  const bale = (x: number, y: number, z: number, yaw: number, s = 1) => { b.add(hay, wobble(rbox(.66 * s, .42 * s, .44 * s, .06, 2), .025, 6, x), [x, y + .21 * s, z], [0, yaw, 0]); for (const k of [-.17, .17]) b.add(mat.paint('#b5653f', .9), box(.03, .435 * s, .455 * s, .008), [x + k * Math.cos(yaw), y + .212 * s, z - k * Math.sin(yaw)], [0, yaw, 0]); };
  bale(-1.42, 0, 1.18, .25); bale(-1.4, .41, 1.12, -.12, .88); bale(-.98, 0, 1.52, -.3, .8);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = s * (1.42 + i * .22); b.add(t, box(.09, .6, .06, .02), [x, .3, .25]); b.add(t, new THREE.ConeGeometry(.062, .08, 4), [x, .63, .25], [0, PI / 4, 0]); } for (const s of [-1, 1]) for (const y of [.22, .44]) b.add(t, box(.62, .07, .035, .012), [s * 1.64, y, .28]);
  sunflower(b, soft, 1.32, 1.12, 1.3, .27, -.1, 1); sunflower(b, soft, 1.72, .9, 1.62, .3, -.15, 2); sunflower(b, soft, 1.68, 1.42, .92, .23, .05, 3); sunflower(b, soft, -1.78, .72, 1.5, .27, .15, 4);
  // galinha
  const h: R3 = [.92, .03, 1.62], w = mat.paint('#fffaf0', .95); b.add(w, wobble(ball(1, 14, 10), .03, 3), [h[0], .2, h[2]], [0, .4, .15], [.19, .15, .14]); b.add(w, ball(1, 10, 8), [h[0] + .15, .3, h[2] + .02], [0, .4, -.5], [.13, .07, .06]); b.add(w, ball(.082, 12, 9), [h[0] - .14, .37, h[2] + .05]); b.add(mat.paint('#df4634', .8), ball(1, 8, 6), [h[0] - .14, .455, h[2] + .05], [0, .4, 0], [.06, .035, .02]); b.add(mat.paint('#eda535', .7), new THREE.ConeGeometry(.026, .07, 6), [h[0] - .225, .36, h[2] + .08], [0, .3, PI / 2]); for (const s of [-1, 1]) b.add(mat.paint('#eda535', .7), capsule(.014, .08, 5), [h[0] + s * .05, .06, h[2] + s * .02]); b.add(mat.paint('#33241c', .4), ball(.013, 6, 5), [h[0] - .175, .39, h[2] + .122]);
}

// ---- chalé ----
function pine(b: Build, x: number, z: number, s: number, snow = true) {
  b.add(mat.clay('#8a5a3a'), new THREE.CylinderGeometry(.08, .1, .4, 9), [x, .2 * s, z], [0, 0, 0], [s, s, s]);
  for (let i = 0; i < 3; i++) { const r = .56 - i * .14, h = .72 - i * .08, y = .3 + i * .4; b.add(mat.paint(['#3f7f5a', '#4a8d64', '#56996d'][i], .92), wobble(new THREE.ConeGeometry(r, h, 18, 4).translate(0, h / 2, 0), .03, 5, i), [x, y * s, z], [0, i, 0], [s, s, s]); if (snow) b.add(mat.paint(C.snow, .85), wobble(new THREE.ConeGeometry(r * .66, h * .62, 16, 3).translate(0, h * .73, 0), .035, 6, i + 4), [x, y * s + .012, z], [0, i, 0], [s, s, s]); }
}
function neve(b: Build, soft: Build, flat: Build) {
  const W = 1.2, D = 1.9, zf = D / 2, E = 1.42, P = 3.0, t = M.trim(), r = rng(7), sn = mat.paint(C.snow, .85), logs = ['#c98f56', '#bd8149', '#d39b62'].map(c => mat.clay(c));
  flat.add(sn, patch(1.98, 1.85, .1, 11, .12), [0, 0, -.2]);
  b.add(mat.paint('#9a6a40', .95), prism([[-W + .04, .1], [W - .04, .1], [W - .04, E], [0, P - .1], [-W + .04, E]], D - .1));
  // troncos deitados, com as pontas cruzadas
  const H = .235, log = (L: number, p: R3, rot: R3, i: number) => { b.add(logs[i % 3], new THREE.CapsuleGeometry(H / 2, L, 3, 9), p, rot); };
  for (let i = 0; i < 6; i++) { const y = .22 + i * H; log(W * 2 + .16, [0, y, zf], [0, 0, PI / 2], i); for (const s of [-1, 1]) log(D + .14, [s * W, y + H / 2 - .04, 0], [PI / 2, 0, 0], i + 1); }
  for (let i = 0; i < 5; i++) { const y = E + .2 + i * H, w = W * (1 - (y - E + .1) / (P - E)); if (w > .1) log(w * 2 - .1, [0, y, zf], [0, 0, PI / 2], i); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.add(mat.paint('#efcf9d', .8), coin(H / 2 - .02, .02, .008, 12, true), [s * W, .22 + i * H + H / 2 - .04, zf + .185], [PI / 2, 0, 0]);
  // telhado com neve grossa
  const ex = W + .42, ey = E - .5, a = Math.atan2(P - ey, ex), L = Math.hypot(P - ey, ex);
  for (const s of [-1, 1]) {
    b.add(wood('mel'), box(L, .09, D + .5, .02, 2), [s * ex / 2, (P + ey) / 2 + .02, 0], [0, 0, -s * a]);
    const n = [Math.sin(a), Math.cos(a)]; b.add(sn, wobble(rbox(L * .95, .24, D + .56, .11, 4), .05, 2.2, s + 4), [s * ex / 2 + s * n[0] * .14 - s * .02, (P + ey) / 2 + .02 + n[1] * .14, 0], [0, 0, -s * a]);
    for (let i = 0; i < 7; i++) { const k = (i + .6) / 7.4, h = .1 + r() * .16; b.add(mat.ceramic('#dcf0f8', .35), new THREE.ConeGeometry(.034, h, 7), [s * ex * k, mix(P, ey, k) - .06 - h / 2, zf + .25], [PI, 0, 0]); }
    for (let i = 0; i < 6; i++) { const k = (i + .5) / 6; b.add(sn, ball(.1 + r() * .05, 10, 7), [s * ex * k + s * n[0] * .1, mix(P, ey, k) + .09, zf + .26], [0, 0, 0], [1.25, .9, .7]); }
  }
  b.add(sn, wobble(capsule(.16, D + .3, 12), .04, 3), [0, P + .13, 0], [PI / 2, 0, 0], [1.2, 1, .8]);
  // chaminé de pedra
  const cx = .68, cz = -.3; for (let j = 0; j < 7; j++) for (let i = 0; i < 4; i++) { const q = i * PI / 2 + (j % 2) * .4; b.add(mat.clay(['#b9b0a6', '#a39a92', '#cbc2b6'][Math.floor(r() * 3)]), wobble(rbox(.27, .16, .22, .05, 1), .015, 5, j * 4 + i), [cx + Math.cos(q) * .12, 2.0 + j * .165, cz + Math.sin(q) * .12], [0, -q + PI / 2, 0]); }
  b.add(sn, wobble(ball(1, 14, 9), .05, 3), [cx, 3.16, cz], [0, 0, 0], [.27, .09, .25]);
  // porta arredondada com guirlanda, janela e lanterninha
  const dx = -.42, z = zf + .1, ds = new THREE.Shape(); ds.moveTo(-.32, 0); ds.lineTo(.32, 0); ds.lineTo(.32, .85); ds.absarc(0, .85, .32, 0, PI, false);
  const slab = (k: number, d: number) => new THREE.ExtrudeGeometry(ds, { depth: d, bevelThickness: .02, bevelSize: k, bevelSegments: 2, curveSegments: 14 }); b.add(t, slab(.09, .04), [dx, .14, z]); b.add(mat.paint('#c5402f', .7), slab(.005, .07), [dx, .16, z + .02]); b.add(mat.brass(), ball(.042, 9, 7), [dx + .22, .62, z + .12]);
  b.add(mat.leaf('#3f8658'), wobble(new THREE.TorusGeometry(.15, .05, 8, 22), .03, 9), [dx, .98, z + .13]); for (let i = 0; i < 5; i++) { const q = i / 5 * PI * 2 + .3; b.add(mat.paint(i % 2 ? '#fbd257' : '#ee5240', .6), ball(.03, 8, 6), [dx + Math.cos(q) * .15, .98 + Math.sin(q) * .15, z + .18]); }
  windowAt(b, .5, .92, zf + .1, .6, .56); b.add(sn, wobble(capsule(.05, .58, 8), .012, 6), [.5, .66, zf + .2], [0, 0, PI / 2]); b.add(M.glass(), new THREE.CircleGeometry(.2, 24), [0, 2.02, zf + .13]); b.add(t, new THREE.TorusGeometry(.21, .045, 7, 26), [0, 2.02, zf + .13]); b.add(t, box(.4, .035, .05, .01), [0, 2.02, zf + .13]); b.add(t, box(.035, .4, .05, .01), [0, 2.02, zf + .13]);
  pine(b, -1.62, -.55, 1.18); pine(b, 1.66, -.75, 1.0); pine(b, -1.72, .42, .66);
  // boneco de neve
  const m: R3 = [1.42, .1, 1.12], S = (q: number, y: number) => b.add(sn, wobble(ball(q, 18, 13), .012, 4, y), [m[0], m[1] + y, m[2]]); S(.31, .26); S(.22, .66); S(.17, .97);
  b.add(mat.paint('#f0862e', .8), new THREE.ConeGeometry(.032, .2, 8), [m[0] - .02, m[1] + .97, m[2] + .24], [PI / 2, 0, 0]); for (const s of [-1, 1]) { b.add(mat.paint('#2e2723', .5), ball(.024, 7, 6), [m[0] + s * .065, m[1] + 1.03, m[2] + .15]); b.add(mat.clay('#8a5a36'), tube([[s * .2, .7, 0], [s * .36, .8, .04], [s * .46, .94, .05]], .016, 5, 5), m); } for (const y of [.62, .74]) b.add(mat.paint('#2e2723', .5), ball(.022, 7, 6), [m[0], m[1] + y, m[2] + .215]);
  b.add(mat.paint('#3b9d8c', .95), new THREE.TorusGeometry(.16, .05, 8, 20), [m[0], m[1] + .82, m[2]], [PI / 2, 0, 0]); b.add(mat.paint('#3b9d8c', .95), box(.09, .3, .04, .015), [m[0] + .1, m[1] + .68, m[2] + .2], [-.1, 0, .12]);
  b.add(mat.paint('#cf4034', .95), ball(1, 14, 9), [m[0], m[1] + 1.08, m[2]], [0, 0, .1], [.17, .15, .17]); b.add(sn, new THREE.TorusGeometry(.155, .038, 7, 18), [m[0], m[1] + 1.08, m[2]], [PI / 2, .1, 0]); b.add(sn, ball(.055, 9, 7), [m[0] - .02, m[1] + 1.25, m[2]]);
  void soft;
}
const BUILD: Record<string, (b: Build, soft: Build, flat: Build) => void> = { casa, praia, fazenda, neve };

// ---- madeira crua que ganha tinta ----
type Paint = { value: number };
/** Cópia do material que só mostra a cor abaixo da altura `u`; acima, madeira clara sem tinta. */
function painted(m: THREE.Material, u: Paint, tone: string) {
  const s = m as THREE.MeshStandardMaterial, q = s.clone(), first = s.onBeforeCompile;
  q.onBeforeCompile = (sh, r) => {
    first.call(s, sh, r); sh.uniforms.uPaint = u; sh.uniforms.uTone = { value: new THREE.Color(tone) }; sh.vertexShader = 'varying vec3 vRua;\n' + sh.vertexShader.replace('#include <project_vertex>', 'vRua=transformed;\n#include <project_vertex>');
    sh.fragmentShader = 'uniform float uPaint;uniform vec3 uTone;varying vec3 vRua;float kRua;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float e=vRua.y+sin(vRua.x*5.+vRua.z*2.)*.05+sin(vRua.x*11.-vRua.z*7.)*.025; kRua=smoothstep(uPaint+.03,uPaint-.03,e);
        float l=dot(diffuseColor.rgb,vec3(.3,.59,.11)),g=.5+.5*sin(vRua.y*34.+sin(vRua.x*4.+vRua.z*3.)*2.6);
        vec3 w=mix(uTone*vec3(.86,.8,.76),uTone,.35+.4*g+.25*sqrt(l))*(.62+.42*sqrt(l)); w=mix(w,diffuseColor.rgb,.07); diffuseColor.rgb=mix(w,diffuseColor.rgb,kRua); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=kRua;');
  };
  q.customProgramCacheKey = () => 'rua' + first.toString(); return q;
}

// ---- corrente e cadeado ----
const chainGeo = () => memo('rua:chain', () => {
  const b = new Build(), m = mat.steel('#b9bcc4', .42), n = 21; b.mini = true;
  for (const s of [-1, 1]) for (let i = 0; i <= n; i++) { const k = i / n * 2 - 1; b.add(m, new THREE.TorusGeometry(.068, .021, 5, 9), [k * 1.22, 1.02 + s * k * .56 - (1 - k * k) * .05, .06 * (1 - k * k) + (s > 0 ? .05 : 0)], [i % 2 ? 1.1 : 0, 0, s * .43], [1.35, 1, 1]); }
  const g = group(); b.done(g, false); return (g.children[0] as THREE.Mesh);
});
export interface Lock { obj: THREE.Group; chain: THREE.Object3D; pad: THREE.Group; bow: THREE.Object3D; heart: THREE.Mesh }
function makeLock(z: number): Lock {
  const gold = memo('rua:gold', () => new THREE.MeshPhysicalMaterial({ color: '#f2b43a', roughness: .38, metalness: .35, clearcoat: .4, clearcoatRoughness: .3 }));
  const src = chainGeo(), chain = new THREE.Mesh(src.geometry, src.material); chain.geometry.userData.shared = true; chain.castShadow = chain.receiveShadow = true;
  const pad = group(mesh(memo('rua:padG', () => rbox(.74, .62, .25, .13, 4)), gold)), bow = mesh(memo('rua:bowG', () => tube([[-.21, 0, 0], [-.21, .2, 0], [-.15, .36, 0], [0, .43, 0], [.15, .36, 0], [.21, .2, 0], [.21, 0, 0]], .06, 26, 11)), mat.steel('#d3d6dc', .34), [0, .24, 0]);
  const heart = mesh(heartGeo(), heartMat(), [0, -.01, .13], [0, 0, 0], [.42, .42, .34]); pad.add(bow, heart); pad.position.set(0, .92, .24); pad.scale.setScalar(1.12); const obj = group(chain, pad); obj.position.set(0, 0, z); return { obj, chain, pad, bow, heart };
}
const FRONT: Record<string, number> = { casa: 1.72, praia: 1.12, fazenda: 1.2, neve: 1.3 };
/** Boca da chaminé de quem solta fumaça. */
const SMOKE: Record<string, R3> = { casa: [.85, 3.45, -.36], neve: [.68, 3.2, -.3] };
/** Tom claro de cada prédio antes de ser pintado. */
const TONE: Record<string, string> = { casa: '#f2d3a4', praia: '#a9e0dc', fazenda: '#f3b3a0', neve: '#c3d9f2', arvore: '#c4e09a', trem: '#f8d98a', castelo: '#edc3e3', mar: '#9fcdf0', espaco: '#c9bdf2' };

// ---- a rua ----
function tree(b: Build, x: number, z: number, s: number, seed: number) {
  const r = rng(seed), g = ['#79b254', '#8cc263', '#69a24c']; b.add(mat.clay('#a0704a'), tube([[0, 0, 0], [.03, .5, 0], [-.02, 1.1, 0]], t => .13 - t * .04, 5, 8), [x, 0, z], [0, 0, 0], [s, s, s]);
  for (const [px, py, pz, q] of [[0, 1.6, 0, .72], [-.42, 1.32, .15, .48], [.44, 1.38, .1, .5], [.1, 2.1, -.05, .5]]) b.add(mat.paint(g[Math.floor(r() * 3)], .95), wobble(ball(q, 18, 13), .09, 2.6, seed + px), [x + px * s, py * s, z + pz * s], [0, 0, 0], [s, s, s]);
}
/** Gramado e calçamento, compridos. */
function base(tall: boolean) {
  const g = group(), flat = new Build(), X0 = -30, X1 = LOTS.length * 4 + 30; flat.add(M.grass(), floorSheet(X0, X1, -36, 12, 2.6)); for (const z of tall ? [0, BACK] : [0]) flat.add(M.cobble(), floorSheet(X0, X1, z + 1.78, z + 4.3, 1.7), [0, .012, 0]); flat.done(g, false); return g;
}
/** Enfeites de um trecho da rua, da largura de um prédio: guia, poste, árvores e flores. Há três desenhos, que se repetem. */
function stretch(tall: boolean, v: number) {
  const g = group(), b = new Build(), flat = new Build(), W = GAP[tall ? 'tall' : 'wide'], r = rng(v * 7 + (tall ? 21 : 12)), curb = mat.paint('#fbf1dc', .92), side = (x0: number, x1: number, z: number) => { const n = Math.round((x1 - x0) / .74), w = (x1 - x0) / n; for (let i = 0; i < n; i++) b.add(curb, cbox(w - .025, .13, .2, .04), [x0 + (i + .5) * w, .045, z]); };
  b.mini = true; side(-W / 2, W / 2, 4.36); if (tall) { side(-W / 2, W / 2, BACK + 1.72); side(-W / 2 + .48, W / 2 - .48, 1.72); side(-W / 2 + .48, W / 2 - .48, BACK + 4.36); flat.add(M.cobble(), floorSheet(W / 2 - .48, W / 2 + .48, BACK + 4.3, 1.8, 1.7), [0, .014, 0]); } else side(-W / 2, W / 2, 1.72);
  b.mini = false; const iron = mat.paint('#4d6a62', .6), x = W / 2, z = tall ? BACK + 1.5 : 1.36;
  b.add(iron, lathe([[0, 0], [.14, 0], [.15, .05], [.08, .12], [.05, .2], [.045, 1.5], [.075, 1.53], [.04, 1.58], [.11, 1.66], [0, 1.66]], 12), [x, 0, z]); b.add(M.glass(), lathe([[.1, 0], [.15, .24], [0, .24]], 8), [x, 1.67, z]); b.add(iron, lathe([[.2, 0], [.19, .03], [.06, .14], [.03, .17], [.03, .2], [0, .21]], 12), [x, 1.9, z]);
  // moitinhas floridas e árvores
  const bush = (x: number, z: number, s: number) => { for (let k = 0; k < 3; k++) b.add(mat.paint(['#76ad52', '#86bb5e', '#699f49'][k], .95), wobble(ball(.3 - k * .03, 12, 9), .05, 4, x + k), [x + (k - 1) * .27 * s, .16 * s, z + (k % 2) * .1], [0, 0, 0], [s, s * .85, s]); for (let k = 0; k < 5; k++) flower(b, x + (r() - .5) * .8 * s, (.34 + r() * .1) * s, z + .3 * s + r() * .05, .095 * s, ['#fff2da', '#f38a78', '#ffd35c'][k % 3]); };
  bush([-.9, .7, -.2][v], tall ? 5.3 : 5.15 + (v % 2) * .5, [1.1, 1.35, 1][v]); if (tall) { tree(b, [-1.2, -.7, -1.5][v], BACK - 4.4, 1.25, v * 5 + 2); tree(b, [.9, 1.5, .6][v], BACK - 4.9 - v * .5, 1.35, v * 7 + 1); }
  else { tree(b, x + .02, -1.95 - v * .15, 1.12, v * 5 + 1); tree(b, [.3, -.6, -1.1][v], -4.1 - v * .3, 1.2, v * 3 + 8); }
  b.mini = true; for (let i = 0; i < 9; i++) { const x = (r() - .5) * W, z = 4.7 + r() * 2.1; if (i % 3) for (let k = -1; k < 2; k++) b.add(mat.paint(['#7fb553', '#93c665'][i % 2], .95), new THREE.ConeGeometry(.022, .17, 4), [x + k * .045, .07, z], [0, 0, -k * .35]); else flower(b, x, .07, z, .06, ['#fff6e2', '#ffd663', '#f6a09a'][i / 3]); }
  b.done(g); flat.done(g, false); const pool = quad([x - 1.2, .03, z + 1.4], [2.4, 0, 0], [0, 0, -2.4], lightMat(1.5, true)); pool.userData.pool = true; g.add(pool); return g;
}
/** Céu em degradê, com sol, nuvens de algodão, lua e estrelas. */
function skyDome() {
  const N = 14, geo = new THREE.PlaneGeometry(120, 16, 1, N).translate(0, 8, -34), col = new Float32Array((N + 1) * 2 * 3); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); const m = new THREE.Mesh(geo, M.sky()), a = new THREE.Color(), b = new THREE.Color();
  const day = ['#ffe9b8', '#bfe9ee', '#6fc4ea', '#3fa3df'], dusk = ['#ffb37a', '#f58f86', '#9a6fb0', '#4b4c98'], at = (l: string[], k: number, o: THREE.Color) => { const x = clamp(k, 0, .999) * 3, i = Math.floor(x); return o.set(l[i]).lerp(b.clone().set(l[i + 1]), x - i); };
  const sun = mesh(ball(1, 28, 20), memo('rua:sun', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd766').multiplyScalar(1.7) })), [6.6, 6.6, -15], [0, 0, 0], .95); sun.castShadow = sun.receiveShadow = false;
  const night = group(), ms = new THREE.Shape(); ms.absarc(0, 0, 1, .55, PI * 2 - .55 + .001, false); ms.absarc(.62, 0, .56, PI * 2 - 1.18, 1.18, true);
  const mg = new THREE.ExtrudeGeometry(ms, { depth: .12, bevelThickness: .1, bevelSize: .06, bevelSegments: 4, curveSegments: 26 }); smoothNormals(mg); const lum = memo('rua:moon', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0b8').multiplyScalar(1.5) })), moon = mesh(mg, lum, [6.6, 6.6, -15], [0, 0, .5], 1); night.add(moon);
  const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const q = i % 2 ? .5 : 1, w = i / 10 * PI * 2 + PI / 2; if (i) st.lineTo(Math.cos(w) * q, Math.sin(w) * q); else st.moveTo(Math.cos(w) * q, Math.sin(w) * q); } const sg = new THREE.ExtrudeGeometry(st, { depth: .1, bevelThickness: .1, bevelSize: .12, bevelSegments: 2 });
  const stars = [[-8.4, 6.4, .22], [-5.2, 7.4, .17], [-2.2, 6.6, .21], [.8, 7.6, .16], [3.4, 6.7, .2], [9.4, 7.6, .18], [-6.9, 8.2, .14], [-.8, 8.3, .14], [4.7, 8.1, .15]].map(([x, y, s]) => mesh(sg, lum, [x, y, -14], [0, 0, x], s)); night.add(...stars); night.traverse(o => { o.castShadow = o.receiveShadow = false; }); night.visible = false;
  const cloud = memo('rua:cloud', () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: .32 })), clouds = [[-6.6, 6.5, 1.15], [-1.0, 7.3, .85], [2.7, 6.2, .75], [10.4, 7, 1]].map(([x, y, s], i) => { const k = new Build(); k.mini = true; for (const [px, py, q] of [[0, 0, .62], [-.62, -.12, .44], [.62, -.1, .48], [1.08, -.22, .3], [-1.02, -.24, .28], [.2, .28, .46]]) k.add(cloud, wobble(ball(q, 18, 12), .05, 2, i + px), [px, py, 0], [0, 0, 0], [1, .8, .7]); const o = group(); k.done(o, false); o.children.forEach(c => { (c as THREE.Mesh).receiveShadow = false; }); o.position.set(x, y, -13); o.scale.setScalar(s); return o; });
  const land = new Build(), hills = group(); ([['#8fc062', -9, -1.2, -17, 11, 5.1], ['#7db352', 8.5, -1.4, -16, 13, 5.2], ['#a9d383', 1, -1.5, -21, 15, 5.9], ['#8fc062', 28, -1.3, -17, 12, 5.2], ['#a9d383', 21, -1.5, -21, 14, 5.8], ['#7db352', -26, -1.4, -16, 12, 5]] as const).forEach(([c, x, y, z, w, h]) => land.add(mat.paint(c, .97), ball(1, 36, 14), [x, y, z], [0, 0, 0], [w, h, 5])); land.done(hills, false);
  return { obj: group(m, sun, night, hills, ...clouds), hills, clouds, stars, set(k: number) { for (let j = 0; j <= N; j++) { const v = clamp(((1 - j / N) * 16 - 3.2) / 5.4, 0, 1); at(day, v, a); const c = a.clone().lerp(at(dusk, v, new THREE.Color()), k).multiplyScalar(.95); c.toArray(col, j * 6); c.toArray(col, j * 6 + 3); } geo.attributes.color.needsUpdate = true; sun.visible = k < .5; night.visible = k >= .5; cloud.color.set('#ffffff').lerp(a.set('#f0a9b8'), k); cloud.emissiveIntensity = mix(.32, .12, k); } };
}

export interface Street {
  obj: THREE.Group; world: World; locks: Record<string, Lock>;
  /** tablet em pé (duas fileiras) ou deitado (uma) */
  setTall(tall: boolean): void;
  /** quanto do prédio já tem tinta: 0 = nada, 1 = quase até a ponta, 2 = tudo */
  setPaint(id: RoomId, k: number): void;
  /** centro da câmera ao longo da rua: esconde o que está longe e leva a luz e o céu junto */
  look(x: number, half: number): void;
  /** de onde até onde a câmera pode deslizar, e o centro que mostra bem um prédio */
  range(half: number): [number, number]; focus(id: RoomId, half: number): number;
  /** 0 = dia, 1 = entardecer */
  setDusk(k: number): void;
  /** fumaça e luzes só no que está aberto */
  setOpen(id: RoomId, open: boolean): void;
  /** um ponto no espaço do prédio, no mundo */
  at(id: RoomId, x: number, y: number, z: number): [number, number, number];
  /** onde a chef para, e o caminho até lá */
  stand(id: RoomId): [number, number]; route(from: readonly number[], id: RoomId): [number, number][];
  update(dt: number, t: number): void;
}
export function makeStreet(): Street {
  const world = makeWorld({ ...DAY, dir: SUN }), obj = group(), sky = skyDome(), paint = {} as Record<string, Paint>, lots = {} as Record<string, THREE.Group>, locks = {} as Record<string, Lock>, glow: THREE.MeshStandardMaterial[] = [M.glass()], leaf = K.leaf(), smoke: { id: string; p: Puff }[] = []; let tall = false, sx = 1e9, dusk = 0;
  for (const id of LOTS) {
    const g = lots[id] = group(), b = new Build(), soft = new Build(), flat = new Build(), u = paint[id] = { value: TOP }, seen = new Map<THREE.Material, THREE.Material>(); BUILD[id](b, soft, flat); b.done(g); soft.done(g, false, leaf); flat.done(g, false);
    g.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || m.userData.sombra) return; const s = m.material as THREE.Material; if (!seen.has(s)) { const q = painted(s, u, TONE[id]) as THREE.MeshStandardMaterial; seen.set(s, q); if (s === M.glass()) glow.push(q); } m.material = seen.get(s)!; });
    const c = contact(1.75, 1.35, .32); c.position.set(0, .02, .1); g.add(c); g.children.forEach(o => { o.updateMatrix(); o.matrixAutoUpdate = false; });
    locks[id] = makeLock(FRONT[id]); locks[id].obj.visible = false; g.add(locks[id].obj); obj.add(g);
    const f = SMOKE[id]; if (f) { const p = makeSteam(); p.obj.position.set(f[0], f[1], f[2]); p.obj.scale.setScalar(.5); g.add(p.obj); smoke.push({ id, p }); }
  }
  // trechos da rua: cada desenho é montado uma vez e repetido
  const side = (k: boolean) => { const g = group(base(k)), kit = [0, 1, 2].map(v => stretch(k, v)), n = k ? Math.ceil(LOTS.length / 2) : LOTS.length, list: THREE.Group[] = []; for (let i = -2; i < n + 2; i++) { const q = kit[(i + 3) % 3].clone(); q.traverse(o => { if (o.userData.sombra) shadowOnly(o as THREE.Mesh); if (o.userData.pool) o.onBeforeRender = kit[0].children.find(c => c.userData.pool)!.onBeforeRender; }); q.position.x = i * GAP[k ? 'tall' : 'wide']; list.push(q); g.add(q); } g.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; }); obj.add(g); return { g, list }; };
  const row = { wide: side(false), tall: side(true) }, pools: THREE.Object3D[] = []; for (const k of [row.wide, row.tall]) k.g.traverse(o => { if (o.userData.pool) pools.push(o); });
  const dim = new THREE.HemisphereLight('#8f8cff', '#8a6bb8', 0); obj.add(sky.obj); world.scene.add(obj, dim);
  const s: Street = {
    obj, world, locks,
    setTall(k) { tall = k; row.wide.g.visible = !k; row.tall.g.visible = k; sky.obj.visible = !k; LOTS.forEach((id, i) => { const [x, z, r] = spot(i, k); lots[id].position.set(x, 0, z); lots[id].rotation.y = r; }); sx = 1e9; },
    look(x, half) {
      const far = half + 3.4; for (const id of LOTS) lots[id].visible = Math.abs(lots[id].position.x - x) < far; for (const q of row[tall ? 'tall' : 'wide'].list) q.visible = Math.abs(q.position.x - x) < far + 1.5;
      sky.obj.position.x = x; sky.hills.position.x = -x * .32; const q = Math.round(x / 1.5) * 1.5; if (q !== sx) { sx = q; SC[0] = q; SC[2] = tall ? -3.5 : 0; world.setShadow(SC, Math.max(10.6, half + 3.6)); }
    },
    range(half) { const a = half - (tall ? 2.35 : 2.25), e = lots[LOTS[LOTS.length - 1]].position.x - a; return e < a ? [(a + e) / 2, (a + e) / 2] : [a, e]; },
    focus(id, half) { const [a, e] = s.range(half); return clamp(lots[id].position.x + (tall ? .8 : 1.9), a, e); },
    setPaint(id, k) { paint[id].value = k <= 0 ? -1 : mix(.14, 3.5, k); },
    setDusk(k) { dusk = k; sky.set(k); dim.intensity = k * 1.5; for (const m of glow) m.emissiveIntensity = mix(.1, 1.15, k); for (const p of pools) p.visible = dusk > .5; },
    setOpen(id, open) { for (const q of smoke) if (q.id === id) q.p.obj.visible = open; },
    at(id, x, y, z) { const g = lots[id], c = Math.cos(g.rotation.y), n = Math.sin(g.rotation.y); return [g.position.x + x * c + z * n, y, g.position.z - x * n + z * c]; },
    stand(id) { const g = lots[id]; return [g.position.x + .12, (g.position.z < -3 ? BACK : 0) + STAND + .2]; },
    route(from, id) { const [x, z] = s.stand(id), a = tall && from[1] < -3 ? BACK : 0, b = z < -3 ? BACK : 0; if (a === b) return [[x, z]]; const l = x + (from[0] < x - .3 ? -.5 : .5) * GAP.tall; return [[l, a + ROAD], [l, b + ROAD], [x, z]]; },
    update(dt, t) { leaf.userData.t.value = t; for (const q of smoke) if (q.p.obj.visible && lots[q.id].visible) q.p.update(dt, t); for (let i = 0; i < sky.clouds.length; i++) sky.clouds[i].position.x += Math.sin(t * .12 + i * 2) * .0012; if (dusk > .5) for (let i = 0; i < sky.stars.length; i++) sky.stars[i].rotation.z = i + Math.sin(t * 1.3 + i) * .25; },
  };
  s.setTall(false); s.setDusk(0); return s;
}
const SC: [number, number, number] = [0, 1, 0];
