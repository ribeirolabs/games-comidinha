import * as THREE from 'three';
import { makeWorld, type Shot, type World } from '../core/engine';
import { contact, mat } from '../core/materials';
import { ball, capsule, lathe, rbox, tube } from '../core/shapes';
import { colorTex, hex, memo, mixRGB, normalTex, tileNoise } from '../core/textures';
import { clamp, fbm, group, mesh, mix, PI, rng, smoothstep } from '../core/util';
import { cbox, coin, shadowOnly, weldNormals } from './leve';
import { makeSteam } from './props';
import type { Puff } from './types';
import { blade, box, Build, floorSheet, lightMat, M as K, plant, quad, SUN, wood, type Geo, type R3 } from './rooms/kit';
import { ROOM_IDS } from './rooms';
import type { RoomId, Sky } from './rooms/types';

/**
 * A ruazinha em miniatura onde ela escolhe o restaurante. Cada prédio nasce em madeira crua, com corrente e cadeado,
 * e vai sendo pintado de baixo para cima conforme os corações chegam. Aberto, fica todo colorido.
 */
export const LOTS: RoomId[] = ROOM_IDS;
/** Altura que cobre qualquer prédio, com coqueiro e chaminé. */
const TOP = 4.1;
export const DAY: Sky = { bg: '#bfe6f2', sun: '#ffe8c8', sunPower: 3.1, ambient: .46, bench: '#fff', light: .9, ao: 1.6 };
export const DUSK: Sky = { bg: '#6a5f9c', sun: '#ff9270', sunPower: 1.7, ambient: .34, bench: '#fff', ao: 1.4 };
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
/** Como a `wobble` de shapes.ts, mais rápida: aqui são centenas de peças pequenas. */
function wobble<T extends Geo>(g: T, amp: number, freq = 2, seed = 0): T {
  const a = g.attributes.position, m = g.attributes.normal; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), d = (fbm(x * freq + 50 + seed, y * freq + 50, z * freq + 50, 2) - .5) * 2 * amp; a.setXYZ(i, x + m.getX(i) * d, y + m.getY(i) * d, z + m.getZ(i) * d); }
  weldNormals(g); return g;
}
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
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); weldNormals(g); return g;
}
/** Coração fofo, de frente para +z, com cerca de 1 de largura. */
export const heartGeo = () => memo('rua:heart', () => {
  const s = new THREE.Shape(); s.moveTo(0, -.4); s.bezierCurveTo(-.2, -.22, -.44, -.04, -.44, .17); s.bezierCurveTo(-.44, .4, -.12, .46, 0, .2); s.bezierCurveTo(.12, .46, .44, .4, .44, .17); s.bezierCurveTo(.44, -.04, .2, -.22, 0, -.4);
  const g = new THREE.ExtrudeGeometry(s, { depth: .1, bevelThickness: .11, bevelSize: .07, bevelSegments: 4, curveSegments: 9 }).translate(0, 0, -.05); weldNormals(g); g.userData.shared = true; return g;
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
// ---- casa na árvore ----
function arvore(b: Build, soft: Build, flat: Build) {
  const bark = mat.clay('#a06c42'), dark = mat.clay('#875833'), deck = wood('claro'), r = rng(31), P = 1.5, leafs = ['#6fae47', '#83c057', '#5c9b3e', '#97cd68'].map(c => mat.paint(c, .95));
  flat.add(mat.clay('#b98a5a'), patch(1.5, 1.15, .04, 4), [0, 0, .35]);
  // tronco grosso com raízes, galhos e uma portinha
  b.add(bark, wobble(lathe([[0, 0], [.86, 0], [.68, .14], [.55, .42], [.5, .9], [.54, 1.4], [.62, 1.8], [.4, 2.4], [0, 2.4]], 26), .06, 2.4, 3), [0, 0, -.25]); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + .35, c = Math.cos(a), s = Math.sin(a); b.add(bark, tube([[c * .4, .42, s * .4], [c * .72, .16, s * .72], [c * 1.05, .02, s * 1.05]], t => .17 - t * .11, 8, 7), [0, 0, -.25]); }
  for (const s of [-1, 1]) b.add(bark, tube([[s * .25, 1.0, -.2], [s * .75, 1.35, -.1], [s * 1.18, 1.62, -.05]], t => .16 - t * .06, 8, 8)); b.add(bark, tube([[0, 2, -.5], [-.7, 2.6, -.7], [-1.2, 3, -.65]], t => .17 - t * .08, 8, 8)); b.add(bark, tube([[.1, 2, -.5], [.75, 2.5, -.75], [1.2, 2.95, -.7]], t => .17 - t * .08, 8, 8));
  const ds = new THREE.Shape(); ds.moveTo(-.24, 0); ds.lineTo(.24, 0); ds.lineTo(.24, .52); ds.absarc(0, .52, .24, 0, PI, false); const slab = (k: number) => new THREE.ExtrudeGeometry(ds, { depth: .07, bevelThickness: .02, bevelSize: k, bevelSegments: 2, curveSegments: 12 });
  b.add(wood('mel'), slab(.08), [0, .06, .32]); b.add(mat.paint('#e2574a', .75), slab(.005), [0, .06, .37]); b.add(M.glass(), new THREE.CircleGeometry(.1, 18), [0, .6, .465]); b.add(mat.brass(), ball(.03, 8, 6), [.15, .38, .47]);
  // tablado com guarda-corpo
  for (let i = 0; i < 11; i++) { const x = (i - 5) * .27, z = 1.05 * Math.sqrt(Math.max(.12, 1 - (x / 1.62) ** 2)); b.add(deck, box(.255, .08, z * 2, .02, 2), [x, P, .1]); } b.add(wood('mel'), box(2.7, .12, .12, .02), [0, P - .1, .7]); b.add(wood('mel'), box(2.7, .12, .12, .02), [0, P - .1, -.4]);
  for (const s of [-1, 1]) { b.add(wood('mel'), box(.1, .95, .1, .02, 1), [s * 1.12, P - .5, .5], [0, 0, s * -.62]); }
  const rail: R3[] = [[-1.42, .38, -.3], [-1.38, .38, .45], [-1.0, .38, .93], [-.35, .38, 1.08], [.42, .38, 1.08]]; b.add(wood('mel'), tube(rail, .04, 24, 7), [0, P, 0]); for (const [x, , z] of rail) b.add(wood('mel'), capsule(.04, .34, 8), [x, P + .2, z]); for (let i = 0; i < 6; i++) b.add(wood('claro'), capsule(.022, .3, 6), [-.9 + i * .23, P + .18, .98 + Math.min(.09, i * .03)]);
  // casinha de tábuas
  const W = 1.5, D = 1.05, H = .92, z0 = .0, zf = z0 + D / 2, y0 = P + .04; b.add(M.board('#f0b765'), uvScale(prism([[-W / 2, 0], [W / 2, 0], [W / 2, H], [0, H + .62], [-W / 2, H]], D), .9), [0, y0, z0]);
  const t = M.trim(); for (const s of [-1, 1]) b.add(t, box(.09, H, .09, .02), [s * W / 2, y0 + H / 2, zf]); const a = Math.atan2(.62, W / 2), L = Math.hypot(.62, W / 2) + .3;
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const k = (i + .5) / 4 * L; b.add(mat.paint(['#d8574b', '#e56a58', '#c94c42'][(i + (s > 0 ? 1 : 0)) % 3], .88), box(L / 4 * 1.3, .07, D + .4, .025, 2), [s * Math.cos(a) * k, y0 + H + .68 - Math.sin(a) * k, z0], [0, 0, -s * (a - .1)]); }
  b.add(mat.paint('#c94c42', .88), capsule(.07, D + .28, 8), [0, y0 + H + .7, z0], [PI / 2, 0, 0]);
  windowAt(b, -.36, y0 + .5, zf, .42, .4); b.add(mat.paint('#4f9d89', .7), box(.42, .74, .06, .02), [.36, y0 + .37, zf + .02]); b.add(t, box(.56, .07, .09, .015), [.36, y0 + .78, zf + .03]); for (const s of [-1, 1]) b.add(t, box(.07, .78, .08, .015), [.36 + s * .25, y0 + .39, zf + .03]); b.add(mat.brass(), ball(.028, 8, 6), [.48, y0 + .36, zf + .07]);
  b.add(M.glass(), new THREE.CircleGeometry(.14, 20), [0, y0 + H + .16, zf + .015]); b.add(t, new THREE.TorusGeometry(.155, .035, 7, 22), [0, y0 + H + .16, zf + .02]);
  // copa fofa por trás e dos lados
  for (const [x, y, z, q] of [[0, 3.35, -.75, .82], [-.85, 3.1, -.7, .72], [.88, 3.05, -.72, .74], [-1.4, 2.5, -.6, .56], [1.42, 2.48, -.58, .58], [-.45, 3.75, -.6, .5], [.5, 3.7, -.65, .52], [1.15, 3.45, -.55, .42], [-1.2, 3.5, -.6, .4]]) b.add(leafs[Math.floor(r() * 4)], wobble(ball(q, 18, 13), .1, 2.8, x * 3 + y), [x, y, z]);
  for (let i = 0; i < 9; i++) b.add(mat.paint('#ee5a48', .6), ball(.075, 9, 7), [-1.5 + r() * 3, 2.55 + r() * 1.2, -.02 - r() * .1]);
  // escada de corda e balanço
  const rope = mat.clay('#d9b77a'); for (const s of [-1, 1]) b.add(rope, tube([[1.02 + s * .19, P + .05, .98], [1.04 + s * .19, .8, 1.14], [1.08 + s * .2, .04, 1.26]], .024, 10, 6)); for (let i = 0; i < 6; i++) { const k = (i + .6) / 6; b.add(wood('mel'), capsule(.036, .36, 7), [1.03 + k * .05, mix(P, .06, k), mix(1.0, 1.26, k)], [0, 0, PI / 2]); }
  for (const s of [-1, 1]) b.add(rope, capsule(.016, .92, 6), [-1.12 + s * .2, .92, .8]); b.add(wood('claro'), box(.52, .05, .22, .02), [-1.12, .44, .8]);
  // lanternas e cogumelos
  for (const [x, y, z] of [[-1.3, 1.95, .35], [1.38, 1.98, .3], [0, 1.28, 1.12], [-.62, 1.28, 1.05]]) { b.add(mat.paint('#5b4636', .7), capsule(.01, .16, 5), [x, y + .2, z]); b.add(M.glass(), ball(.085, 12, 9), [x, y + .02, z], [0, 0, 0], [1, 1.2, 1]); b.add(mat.paint('#c98a3c', .6), lathe([[.1, 0], [.05, .06], [0, .07]], 10), [x, y + .1, z]); }
  for (const [x, z, s] of [[-.75, 1.2, 1], [-.95, 1.05, .7], [.62, 1.12, .75]]) { b.add(mat.paint('#fff3df', .9), lathe([[0, 0], [.055, 0], [.045, .12], [0, .13]], 10), [x, .04, z], [0, 0, 0], [s, s, s]); b.add(mat.paint('#e2503f', .7), lathe([[.14, 0], [.135, .04], [.08, .1], [0, .12]], 16), [x, .04 + .1 * s, z], [0, 0, 0], [s, s, s]); for (let i = 0; i < 4; i++) b.add(mat.paint('#fff8ea', .8), ball(.019 * s, 6, 5), [x + Math.cos(i * 1.7) * .08 * s, .04 + .185 * s, z + Math.sin(i * 1.7) * .06 * s + .03]); }
  void soft; void dark;
}

// ---- vagão-restaurante ----
function wheel(b: Build, x: number, z: number, R: number, c: string) { b.add(mat.paint('#4b4650', .6), coin(R, .1, .025, 26, true), [x, R + .13, z], [PI / 2, 0, 0]); b.add(mat.paint(c, .7), coin(R * .74, .05, .02, 22, true), [x, R + .13, z + .08], [PI / 2, 0, 0]); b.add(mat.paint(C.sun, .6), ball(R * .24, 10, 7), [x, R + .13, z + .13]); for (let i = 0; i < 4; i++) b.add(mat.paint('#fff1da', .8), box(R * 1.3, R * .13, .03, .01), [x, R + .13, z + .125], [0, 0, i * PI / 4]); }
function trem(b: Build, soft: Build, flat: Build) {
  const blue = mat.paint('#2b4f8c', .7), cream = mat.paint('#fff0d2', .78), red = mat.paint('#c23b36', .7), gold = mat.paint('#e6ab3a', .5), iron = mat.paint('#4b4650', .6), zc = .05, D = 1.25, zf = zc + D / 2;
  flat.add(mat.clay('#cdbfae'), patch(1.86, 1.12, .07, 6, .03), [0, 0, .05]);
  for (let i = 0; i < 11; i++) b.add(wood('mel'), box(.17, .07, 1.72, .02, 2), [(i - 5) * .345, .09, zc]); for (const s of [-1, 1]) { b.add(mat.steel('#c8ccd2', .4), box(3.72, .06, .07, .015), [0, .15, zc + s * .56]); }
  // vagão: azul embaixo, creme em cima, filete dourado
  const X = -.72, W = 2.2, y0 = .52; b.add(iron, box(W - .1, .16, D - .2, .04), [X, .45, zc]); b.add(blue, rbox(W, .66, D, .07, 3), [X, y0 + .33, zc]); b.add(cream, rbox(W - .04, .74, D - .04, .06, 3), [X, y0 + .98, zc]); b.add(gold, box(W + .03, .06, D + .03, .02), [X, y0 + .64, zc]); b.add(gold, box(W + .02, .045, D + .02, .015), [X, y0 + .1, zc]);
  b.add(red, prism(Array.from({ length: 21 }, (_, i) => [Math.cos(i / 20 * PI) * (D / 2 + .12), Math.sin(i / 20 * PI) * .36]), W + .22, true), [X, y0 + 1.34, zc]); b.add(red, box(W + .22, .07, D + .24, .03), [X, y0 + 1.33, zc]); b.add(gold, box(W + .26, .05, .05, .02), [X, y0 + 1.33, zf + .1]);
  for (const x of [-.62, .1, .72]) b.add(cream, rbox(.34, .18, .34, .05, 2), [X + x, y0 + 1.72, zc]);
  // janelas com cortina e porta no meio
  for (const x of [-.72, .72]) { windowAt(b, X + x, y0 + .98, zf - .02, .54, .44); for (const s of [-1, 1]) b.add(mat.paint('#c23b36', .9), new THREE.ConeGeometry(.12, .36, 10, 1), [X + x + s * .19, y0 + 1.03, zf + .02], [0, 0, s * -.12], [1, 1, .22]); b.add(gold, new THREE.CircleGeometry(.12, 20), [X + x, y0 + .36, zf + .008]); }
  b.add(red, rbox(.5, 1.12, .07, .03, 2), [X, y0 + .68, zf + .02]); b.add(M.glass(), new THREE.CircleGeometry(.15, 22), [X, y0 + .96, zf + .062]); b.add(gold, new THREE.TorusGeometry(.165, .03, 7, 24), [X, y0 + .96, zf + .062]); b.add(gold, ball(.035, 8, 6), [X + .17, y0 + .55, zf + .09]);
  for (let i = 0; i < 2; i++) b.add(wood('claro'), box(.66, .09, .24, .02), [X, .34 - i * .2, zf + .16 + i * .2]);
  for (const x of [-.75, .75]) wheel(b, X + x, zf - .03, .22, '#c23b36');
  // toldinho listrado sobre a porta
  for (let i = 0; i < 5; i++) b.add(i % 2 ? cream : red, cbox(.15, .03, .3, .01), [X + (i - 2) * .148, y0 + 1.33, zf + .2], [.45, 0, 0]);
  // locomotiva: cabine, caldeira, chaminé, farol e limpa-trilhos
  const lx = 1.2; b.add(gold, box(.1, .08, .3, .02), [.47, .46, zc]); b.add(iron, box(1.12, .16, .9, .03), [lx - .03, .5, zc]); b.add(blue, rbox(.52, 1.12, 1.0, .06, 3), [lx - .32, 1.12, zc]); b.add(red, rbox(.68, .1, 1.16, .04, 2), [lx - .32, 1.72, zc]); b.add(M.glass(), new THREE.PlaneGeometry(.28, .3), [lx - .32, 1.36, zc + .51]); for (const s of [-1, 1]) { b.add(cream, box(.04, .36, .04, .01), [lx - .32 + s * .16, 1.36, zc + .51]); b.add(cream, box(.36, .04, .04, .01), [lx - .32, 1.36 + s * .17, zc + .51]); }
  b.add(red, new THREE.CylinderGeometry(.36, .36, .74, 28).rotateZ(PI / 2), [lx + .27, .96, zc]); b.add(gold, new THREE.TorusGeometry(.365, .03, 7, 28), [lx + .1, .96, zc], [0, PI / 2, 0]); b.add(gold, new THREE.TorusGeometry(.355, .035, 7, 28), [lx + .6, .96, zc], [0, PI / 2, 0]); b.add(iron, new THREE.SphereGeometry(.34, 22, 12), [lx + .62, .96, zc], [0, 0, 0], [.28, 1, 1]);
  b.add(iron, lathe([[0, 0], [.1, 0], [.085, .3], [.16, .44], [.17, .52], [.12, .53], [0, .5]], 18), [lx + .38, 1.28, zc]); b.add(gold, lathe([[0, .1], [.1, 0], [.11, .08], [.06, .17], [0, .18]], 14), [lx + .08, 1.3, zc]); b.add(gold, new THREE.CylinderGeometry(.11, .11, .13, 16).rotateZ(PI / 2), [lx + .62, 1.42, zc]); b.add(M.glass(), ball(.095, 12, 9), [lx + .68, 1.42, zc], [0, 0, 0], [.5, 1, 1]);
  for (let i = 0; i < 5; i++) b.add(red, box(.05, .34, .07, .015), [lx + .66, .28, zc + (i - 2) * .2], [0, 0, .5]); wheel(b, lx - .3, zc + .5, .27, '#2b4f8c'); wheel(b, lx + .32, zc + .5, .19, '#2b4f8c'); b.add(mat.steel('#c8ccd2', .4), box(.68, .06, .05, .02), [lx, .36, zc + .68]);
  // plaquinha com sino e canteiro
  b.add(iron, capsule(.03, 1.0, 7), [-1.78, .58, 1.05]); b.add(red, coin(.17, .05, .02, 24, true), [-1.78, 1.2, 1.03], [PI / 2, 0, 0]); b.add(cream, coin(.115, .02, .008, 22, true), [-1.78, 1.2, 1.08], [PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) flower(b, .35 + i * .3, .2 + (i % 2) * .05, 1.1, .085, ['#ffd45e', '#fff4e2', '#ef8fa0'][i % 3]); b.add(mat.leaf('#6aa84b'), wobble(ball(1, 14, 8), .1, 4), [.8, .1, 1.06], [0, 0, 0], [.62, .13, .13]); void soft;
}

// ---- castelinho ----
function castelo(b: Build, soft: Build, flat: Build) {
  const st = mat.paint('#f0dcc2', .92), st2 = mat.paint('#dcc1a4', .92), lil = ['#9460c4', '#a471d2', '#8653b5'].map(c => mat.paint(c, .85)), pink = ['#ee86ae', '#f59abd', '#e0739f'].map(c => mat.paint(c, .85)), gold = mat.paint('#f5bd3d', .5), r = rng(17);
  flat.add(M.sea(), patch(1.95, 1.5, .06, 9), [0, 0, .1]); flat.add(mat.paint('#a7cf74', .95), patch(1.72, 1.12, .15, 4), [0, 0, -.12]);
  // pedras em relevo espalhadas
  const bricks = (R: number, x: number, z: number, y0: number, y1: number, n: number, clear: number) => { b.mini = true; for (let i = 0; i < n; i++) { const a = -.5 + r() * 2.2 - .6, y = mix(y0, y1, r()); if (Math.abs(a) < .5 && y > clear - .16 && y < clear + .5) continue; b.add(r() < .5 ? st2 : mat.paint('#fbeedb', .92), cbox(.17 + r() * .07, .09, .05, .02), [x + Math.sin(a) * R, y, z + Math.cos(a) * R], [0, a, 0]); } b.mini = false; };
  const crown = (R: number, x: number, y: number, z: number, n: number) => { b.add(st2, lathe([[0, 0], [R - .05, 0], [R + .06, .1], [R + .06, .2], [0, .2]], 26), [x, y, z]); for (let i = 0; i < n; i++) { const a = i / n * PI * 2; b.add(st, cbox(.15, .16, .1, .025), [x + Math.sin(a) * R, y + .27, z + Math.cos(a) * R], [0, a, 0]); } };
  const roof = (R: number, H: number, x: number, y: number, z: number, m: THREE.Material[], flag: string) => {
    for (let i = 0; i < 4; i++) { const k = i / 4, q = (i + 1.28) / 4, r0 = R * (1 - k), r1 = R * Math.max(0, 1 - q); b.add(m[i % 3], lathe([[r1, H * Math.min(1, q)], [r0 + .035, H * k + .015], [r0, H * k - .03], [0, H * k - .03]].reverse(), 22), [x, y, z]); }
    b.add(gold, ball(.055, 10, 8), [x, y + H + .02, z]); b.add(gold, capsule(.014, .34, 5), [x, y + H + .2, z]); const g = new THREE.PlaneGeometry(.34, .2, 8, 1).translate(.17, 0, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getX(i) / .34; p.setZ(i, Math.sin(k * 7) * .03 * (k + .3)); p.setY(i, p.getY(i) * (1 - k * .55)); } g.computeVertexNormals(); b.add(mat.leaf(flag), g, [x, y + H + .28, z]);
  };
  const slit = (x: number, y: number, z: number, a: number, s = 1) => { const w = new THREE.Shape(); w.moveTo(-.09, 0); w.lineTo(.09, 0); w.lineTo(.09, .2); w.absarc(0, .2, .09, 0, PI, false); b.add(st2, new THREE.ExtrudeGeometry(w, { depth: .02, bevelThickness: .02, bevelSize: .05, bevelSegments: 2, curveSegments: 10 }), [x, y, z], [0, a, 0], [s, s, 1]); b.add(M.glass(), new THREE.ShapeGeometry(w, 10), [x + Math.sin(a) * .045, y, z + Math.cos(a) * .045], [0, a, 0], [s, s, 1]); };
  // torre alta atrás, muralha e torres da frente
  b.add(st, new THREE.CylinderGeometry(.52, .58, 2.6, 28), [0, 1.4, -.5]); crown(.54, 0, 2.62, -.5, 10); roof(.6, .82, 0, 2.9, -.5, pink, '#f5bd3d'); slit(0, 1.98, .05, 0, 1.15); bricks(.545, 0, -.5, 1.7, 2.55, 11, 1.98);
  b.add(st, box(2.0, 1.42, 1.1, .03), [0, .81, -.05]); b.add(st2, box(2.06, .1, 1.16, .03), [0, 1.5, -.05]); for (let i = 0; i < 6; i++) b.add(st, cbox(.2, .19, .14, .03), [(i - 2.5) * .33, 1.64, .47]); b.add(st2, box(2.1, .16, 1.2, .04), [0, .2, -.05]);
  for (const s of [-1, 1]) { const x = s * 1.12, z = .32; b.add(st, new THREE.CylinderGeometry(.4, .45, 1.95, 26), [x, 1.08, z]); b.add(st2, new THREE.CylinderGeometry(.48, .5, .2, 26), [x, .2, z]); crown(.42, x, 1.98, z, 9); roof(.48, .72, x, 2.25, z, lil, s > 0 ? '#ee7c66' : '#4fb3a4'); slit(x, 1.32, z + .4, 0); bricks(.43, x, z, .45, 1.85, 12, 1.32); }
  // portão em arco com ferragem, brasão e ponte
  const zf = .52, gs = new THREE.Shape(); gs.moveTo(-.36, 0); gs.lineTo(.36, 0); gs.lineTo(.36, .58); gs.absarc(0, .58, .36, 0, PI, false); const arch = (k: number, d: number) => new THREE.ExtrudeGeometry(gs, { depth: d, bevelThickness: .02, bevelSize: k, bevelSegments: 2, curveSegments: 16 });
  b.add(st2, arch(.12, .06), [0, .15, zf - .02]); b.add(wood('mel'), arch(.0, .09), [0, .15, zf]); b.mini = true; for (let i = 0; i < 4; i++) b.add(mat.paint('#7b5236', .85), box(.022, .86, .02, .005, 1), [(i - 1.5) * .18, .55, zf + .115]); for (const y of [.36, .76]) b.add(gold, box(.68, .06, .03, .012), [0, y, zf + .115]); b.mini = false; for (const s of [-1, 1]) b.add(gold, new THREE.TorusGeometry(.05, .015, 6, 14), [s * .1, .54, zf + .135]);
  const h = heartGeo().clone(); h.userData = {}; b.add(pink[0], h, [0, 1.3, zf + .06], [0, 0, 0], [.36, .36, .36]);
  for (let i = 0; i < 6; i++) b.add(wood('claro'), box(.86, .07, .17, .02), [0, .17 - i * .012, .86 + i * .18]); for (const s of [-1, 1]) b.add(gold, tube([[s * .4, .95, zf + .02], [s * .42, .6, 1.2], [s * .42, .2, 1.72]], .018, 12, 5));
  for (const s of [-1, 1]) { const f = new THREE.Shape(); f.moveTo(-.12, 0); f.lineTo(.12, 0); f.lineTo(.12, -.42); f.lineTo(0, -.54); f.lineTo(-.12, -.42); const g = (k: number, d: number) => new THREE.ExtrudeGeometry(f, { depth: d, bevelThickness: .008, bevelSize: k, bevelSegments: 1 }); b.add(gold, g(.022, .012), [s * .57, 1.36, zf - .005]); b.add(s < 0 ? lil[2] : pink[2], g(0, .03), [s * .57, 1.35, zf]); b.add(gold, new THREE.CircleGeometry(.055, 5), [s * .57, 1.13, zf + .042]); }
  // arbustos em bola e nenúfares
  for (const s of [-1, 1]) { b.add(mat.clay('#c4684a'), lathe([[0, 0], [.12, 0], [.16, .2], [0, .2]], 14), [s * .68, .12, 1.0]); b.add(mat.paint('#6fae47', .95), wobble(ball(.2, 14, 10), .02, 5), [s * .68, .46, 1.0]); b.add(mat.paint('#7dbb50', .95), wobble(ball(.13, 12, 9), .015, 5), [s * .68, .7, 1.0]); b.add(mat.leaf('#6fb65a'), coin(.15, .015, .005, 16, true), [s * 1.45, .08, 1.18]); flower(b, s * 1.45, .13, 1.18, .07, '#ffd0de'); } void soft;
}

// ---- cúpula do fundo do mar ----
const domeGlass = () => memo('rua:dome', () => new THREE.MeshPhysicalMaterial({ color: '#d5f5ff', transparent: true, opacity: .13, roughness: .08, clearcoat: 1, clearcoatRoughness: .1, depthWrite: false }));
function fish(b: Build, x: number, y: number, z: number, s: number, c: string, d: string, yaw: number) {
  const k = Math.cos(yaw), q = Math.sin(yaw), P = (u: number, v: number, w: number): R3 => [x + (u * k + w * q) * s, y + v * s, z + (-u * q + w * k) * s]; b.add(mat.paint(c, .6), ball(1, 16, 11), P(0, 0, 0), [0, yaw, 0], [.24 * s, .17 * s, .1 * s]); b.add(mat.paint(d, .6), ball(1, 12, 9), P(.03, 0, 0), [0, yaw, 0], [.06 * s, .172 * s, .103 * s]);
  for (const v of [-1, 1]) b.add(mat.paint(d, .6), ball(1, 9, 7), P(-.27, v * .07, 0), [0, yaw, v * -.7], [.11 * s, .055 * s, .03 * s]); b.add(mat.paint(d, .6), ball(1, 9, 7), P(-.02, .16, 0), [0, yaw, .3], [.1 * s, .05 * s, .025 * s]); for (const w of [-1, 1]) { b.add(mat.paint('#ffffff', .4), ball(.036 * s, 9, 7), P(.13, .04, w * .075)); b.add(mat.paint('#2b2320', .3), ball(.021 * s, 8, 6), P(.147, .042, w * .096)); }
}
function coral(b: Build, x: number, z: number, s: number, c: string, seed: number) { const r = rng(seed), m = mat.clay(c); for (let i = 0; i < 6; i++) { const a = (i / 6 - .5) * 1.9, h = (.5 + r() * .3) * s, q: R3 = [x + Math.sin(a) * h * .75, .08 + Math.cos(a) * h, z + (r() - .5) * .16 * s]; b.add(m, tube([[x, .04, z], [x + Math.sin(a) * h * .25, .08 + h * .45, z], q], t => (.062 - t * .018) * s, 7, 7)); b.add(m, ball(.058 * s, 9, 7), q); if (i % 2) { const e: R3 = [q[0] + (a > 0 ? .13 : -.13) * s, q[1] - .1 * s, q[2] + .03]; b.add(m, tube([[mix(x, q[0], .55), mix(.08, q[1], .55), z], e], .036 * s, 4, 6)); b.add(m, ball(.045 * s, 8, 6), e); } } }
function mar(b: Build, soft: Build, flat: Build) {
  const R = 1.5, V = 1.3, zc = -.15, stone = mat.paint('#b9cfe0', .9), brass = mat.paint('#eebb4d', .45); flat.add(M.sea(), patch(1.97, 1.72, .08, 13), [0, 0, 0]);
  b.add(stone, lathe([[0, 0], [1.72, 0], [1.74, .12], [1.66, .24], [0, .24]], 44), [0, .02, zc]); for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2; b.add(mat.paint(['#a9c2d6', '#c9dbe8', '#b6b9e0'][i % 3], .9), wobble(ball(.17, 9, 7), .02, 5, i), [Math.sin(a) * 1.68, .15, zc + Math.cos(a) * 1.68], [0, a, 0], [1.1, .8, .7]); } b.add(brass, new THREE.TorusGeometry(R + .02, .05, 8, 56), [0, .28, zc], [PI / 2, 0, 0]);
  // fundo azul, areia e o que mora lá dentro
  const inner = new THREE.SphereGeometry(R - .04, 34, 14, PI, PI, 0, PI / 2); b.mini = true; b.add(mat.leaf('#38a5cf'), inner, [0, .26, zc], [0, 0, 0], [1, V, 1]); b.mini = false; b.add(mat.clay('#f7e2ae'), wobble(lathe([[0, .1], [.8, .08], [1.42, 0]].reverse(), 34), .03, 2.5), [0, .27, zc]);
  // mesinha e cadeira-concha
  b.add(mat.paint('#fff4e2', .7), coin(.4, .05, .02, 28, true), [.3, .72, zc + .1]); b.add(brass, lathe([[0, 0], [.17, 0], [.04, .05], [.035, .4], [0, .4]], 14), [.3, .33, zc + .1]); b.add(mat.paint('#ee7c66', .7), lathe([[0, 0], [.08, 0], [.12, .07], [0, .07]], 12), [.24, .77, zc + .15]); b.add(mat.paint('#fff8ea', .6), ball(.07, 10, 8), [.24, .87, zc + .15]);
  for (const [x, c] of [[-.32, '#f39ab4'], [.92, '#b593dc']] as const) { for (let i = 0; i < 7; i++) { const a = (i - 3) * .3; b.add(mat.paint(c, .7), capsule(.066, .4, 8), [x + Math.sin(a) * .26, .74 + Math.cos(a) * .2, zc - .16], [0, 0, -a]); } b.add(mat.paint('#fff0e2', .8), ball(1, 16, 9), [x, .52, zc + .02], [0, 0, 0], [.27, .09, .22]); }
  coral(b, -1.0, zc + .35, .85, '#f27e5e', 3); coral(b, .98, zc + .55, .62, '#e96a9c', 5); b.add(mat.paint('#f7f0ff', .3), ball(.09, 12, 9), [-.45, .42, zc + .72]);
  fish(b, -.55, 1.62, zc + .45, .95, '#f7923a', '#fff6e6', .35); fish(b, .55, 1.86, zc + .2, .8, '#f6cf45', '#3e93cf', PI - .4); fish(b, .05, 1.36, zc + .55, .55, '#ef6f8e', '#ffe0e6', .2);
  for (const [x, z, h] of [[-.75, -.7, 1.0], [-.55, -.85, .75], [.55, -.9, .9], [1.0, -.5, .7]]) for (const k of [-1, 1]) soft.add(K.leaf(), blade(h, .16, .35, k > 0 ? '#4fb075' : '#6bc68a', 5), [x + k * .05, .3, zc + z], [0, k * 1.2, 0]);
  for (const [x, y, z, q] of [[-.85, 1.0, .6, .05], [-.78, 1.18, .62, .035], [.95, .98, .72, .045], [.3, 1.36, .6, .04]]) b.add(mat.ceramic('#e9fbff', .15), ball(q, 10, 8), [x, y, zc + z]);
  // vidro e frisos de latão
  b.add(domeGlass(), new THREE.SphereGeometry(R, 40, 18, 0, PI * 2, 0, PI / 2), [0, .28, zc], [0, 0, 0], [1, V, 1]); for (const a of [0, PI / 3, -PI / 3]) b.add(brass, new THREE.TorusGeometry(R + .005, .028, 6, 40, PI), [0, .28, zc], [0, a + PI / 2, 0], [1, V, 1]); b.add(brass, new THREE.TorusGeometry(R * .8, .024, 6, 46), [0, .28 + R * .6 * V, zc], [PI / 2, 0, 0]);
  b.add(brass, lathe([[0, .1], [.2, 0], [.2, .06], [.1, .13], [0, .15]], 20), [0, .24 + R * V, zc]); const sp = new THREE.Shape(); for (let i = 0; i < 10; i++) { const q = i % 2 ? .1 : .24, w = i / 10 * PI * 2 + PI / 2; if (i) sp.lineTo(Math.cos(w) * q, Math.sin(w) * q); else sp.moveTo(Math.cos(w) * q, Math.sin(w) * q); } const star = () => new THREE.ExtrudeGeometry(sp, { depth: .03, bevelThickness: .05, bevelSize: .05, bevelSegments: 3 });
  b.add(mat.paint('#f2705c', .8), star(), [0, .6 + R * V, zc]);
  const G = (a: number, e: number): R3 => [Math.sin(a) * Math.cos(e) * R * 1.01, .28 + Math.sin(e) * R * V * 1.01, zc + Math.cos(a) * Math.cos(e) * R * 1.01], glint = memo('rua:glint', () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .75, depthWrite: false })); b.add(glint, tube([G(-.75, .5), G(-.68, .72), G(-.55, .92)], t => .05 * Math.sin(PI * (.12 + t * .76)), 12, 7)); b.add(glint, tube([G(-.8, .3), G(-.79, .36), G(-.77, .42)], t => .042 * Math.sin(PI * (.15 + t * .7)), 6, 7)); b.add(glint, tube([G(.95, .55), G(.88, .72), G(.78, .86)], t => .03 * Math.sin(PI * (.12 + t * .76)), 10, 6));
  // entrada: túnel com escotilha redonda
  b.add(stone, new THREE.CylinderGeometry(.56, .56, .6, 30).rotateX(PI / 2), [0, .66, 1.28]); b.add(brass, new THREE.TorusGeometry(.52, .075, 9, 34), [0, .66, 1.58]); b.add(mat.paint('#2f8fb8', .6), coin(.48, .06, .02, 32, true), [0, .66, 1.54], [PI / 2, 0, 0]); b.add(M.glass(), new THREE.CircleGeometry(.24, 26), [0, .72, 1.607]); b.add(brass, new THREE.TorusGeometry(.25, .04, 8, 26), [0, .72, 1.605]); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + .2; b.add(mat.paint('#c98f2e', .5), ball(.032, 8, 6), [Math.sin(a) * .52, .66 + Math.cos(a) * .52, 1.65]); }
  // do lado de fora: coral, estrela e concha
  coral(b, -1.5, 1.22, .9, '#e96a9c', 8); coral(b, 1.55, 1.15, .95, '#f6a13c', 9); b.add(mat.paint('#f7b23f', .8), star(), [-.95, .14, 1.52], [-1.2, 0, .3], [.7, .7, .7]);
}

// ---- foguete ----
function espaco(b: Build, soft: Build, flat: Build) {
  const w = mat.steel('#c3cad2', .5), red = mat.paint('#e07b36', .6), blue = mat.paint('#3a8592', .6), gold = mat.paint('#e07b36', .55), moon = mat.clay('#b9b4d2'), met = mat.steel('#8d99a7', .5), dark = mat.steel('#5f6b7a', .55), bolt = mat.steel('#e6eaee', .4), r = rng(5), X = .28, zc = -.1;
  flat.add(moon, patch(1.95, 1.72, .1, 14, .08), [0, 0, 0]); for (const [x, z, q] of [[-1.5, 1.2, .24], [-.75, 1.45, .13], [1.6, 1.2, .2], [1.65, -.6, .26], [-1.55, -1.1, .22]]) b.add(mat.clay('#a29cc4'), new THREE.TorusGeometry(q, .06, 7, 22), [x, .13, z], [PI / 2, 0, 0], [1, 1, .8]);
  // plataforma com luzinhas
  b.add(met, lathe([[0, 0], [1.22, 0], [1.2, .14], [1.1, .2], [0, .2]], 40), [X, .1, zc]); b.add(dark, coin(.92, .02, .008, 36, true), [X, .295, zc]); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; b.add(M.glass(), ball(.06, 9, 7), [X + Math.sin(a) * 1.14, .3, zc + Math.cos(a) * 1.14]); }
  // corpo
  const body = [[0, .62], [.42, .62], [.56, .95], [.64, 1.5], [.62, 2.05], [.5, 2.6], [.42, 2.84]]; b.add(w, lathe([...body, [0, 2.84]], 40), [X, 0, zc]); b.add(red, lathe([[.44, 2.8], [.445, 2.86], [.34, 3.15], [.2, 3.42], [.07, 3.6], [0, 3.62]], 36), [X, 0, zc]); b.add(gold, ball(.085, 12, 9), [X, 3.66, zc]); b.add(gold, capsule(.02, .2, 6), [X, 3.8, zc]);
  b.add(blue, lathe([[.555, .92], [.585, .93], [.62, 1.16], [.6, 1.17]], 40), [X, 0, zc]); b.add(red, lathe([[.625, 2.02], [.64, 2.03], [.6, 2.25], [.58, 2.25]], 40), [X, 0, zc]); b.add(gold, new THREE.TorusGeometry(.445, .03, 7, 36), [X, 2.82, zc], [PI / 2, 0, 0]);
  b.add(met, lathe([[0, .3], [.4, .3], [.3, .5], [.36, .64], [0, .64]], 26), [X, 0, zc]);
  b.mini = true; const rad = (y: number) => { for (let i = 1; i < body.length; i++) if (y <= body[i][1]) return mix(body[i - 1][0], body[i][0], (y - body[i - 1][1]) / Math.max(.01, body[i][1] - body[i - 1][1])); return .42; };
  for (const y of [1.36, 1.98, 2.58]) { b.add(dark, new THREE.TorusGeometry(rad(y) + .002, .011, 5, 44), [X, y, zc], [PI / 2, 0, 0]); for (const v of [-.07, .07]) for (let i = 0; i < 17; i++) { const a = (i - 8) * .19, R = rad(y + v) + .004; b.add(bolt, ball(.02, 6, 5), [X + Math.sin(a) * R, y + v, zc + Math.cos(a) * R]); } }
  for (const a of [-1.15, -.45, .45, 1.15]) b.add(dark, tube([1.36, 1.6, 1.8, 1.98].map(y => [X + Math.sin(a) * (rad(y) + .002), y, zc + Math.cos(a) * (rad(y) + .002)] as R3), .01, 8, 5)); b.mini = false;
  // canos do lado do casco
  for (const s of [-1, 1]) b.add(met, tube([[X + s * .5, .75, zc + .42], [X + s * .6, 1.05, zc + .42], [X + s * .62, 1.5, zc + .32], [X + s * .55, 1.6, zc + .2]], .035, 14, 7));
  // aletas
  const f = new THREE.Shape(); f.moveTo(0, 1.35); f.bezierCurveTo(.42, 1.2, .62, .8, .62, .22); f.bezierCurveTo(.5, .4, .3, .5, 0, .56); const fin = () => new THREE.ExtrudeGeometry(f, { depth: .08, bevelThickness: .035, bevelSize: .035, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, -.04);
  for (const a of [.32, PI - .32, -PI / 2, -PI / 2 + 2.3]) { if (a > 0 && a < PI) b.add(red, fin(), [X + Math.cos(a) * .48, .08, zc + Math.sin(a) * -.48 * (a > 1.5 ? -1 : -1)], [0, -a, 0]); else b.add(red, fin(), [X + Math.cos(a) * .48, .08, zc + Math.sin(a) * .48], [0, -a, 0]); }
  // escotilhas acesas
  const mx0 = -1.12, zAt = (y: number) => { for (let i = 1; i < body.length; i++) if (y <= body[i][1]) return mix(body[i - 1][0], body[i][0], (y - body[i - 1][1]) / Math.max(.01, body[i][1] - body[i - 1][1])); return .4; };
  for (const [y, q, a] of [[2.42, .15, 0], [1.72, .2, 0], [1.75, .12, .85], [1.75, .12, -.85]]) { const R = zAt(y) + .02; b.add(gold, new THREE.TorusGeometry(q + .02, .042, 8, 26), [X + Math.sin(a) * R, y, zc + Math.cos(a) * R], [0, a, 0]); b.add(M.glass(), ball(1, 18, 10), [X + Math.sin(a) * (R - .02), y, zc + Math.cos(a) * (R - .02)], [0, a, 0], [q, q, .06]); }
  // porta e rampa
  b.add(blue, rbox(.5, .62, .12, .12, 3), [X, 1.0, zc + .57]); b.add(gold, rbox(.6, .72, .08, .14, 3), [X, 1.0, zc + .54]); b.add(gold, ball(.04, 8, 6), [X + .15, .98, zc + .65]); b.add(met, box(.62, .06, 1.02, .02, 2), [X, .42, zc + 1.06], [.52, 0, 0]); b.mini = true; for (let i = 0; i < 5; i++) b.add(gold, box(.52, .03, .05, .01), [X, .62 - i * .095, zc + .8 + i * .165], [.52, 0, 0]); b.mini = false;
  for (let i = 0; i < 7; i++) b.add(bolt, ball(.024, 6, 5), [mx0 + Math.sin((i - 3) * .42) * .6, .2, -.05 + Math.cos((i - 3) * .42) * .6]);
  // módulo redondo ao lado, com antena
  const mx = -1.12, mz = -.05; b.add(w, new THREE.CylinderGeometry(.17, .17, .7, 18).rotateZ(PI / 2), [-.5, .5, mz]); for (const x of [-.62, -.42]) b.add(blue, new THREE.TorusGeometry(.175, .03, 7, 20), [x, .5, mz], [0, PI / 2, 0]); b.add(w, new THREE.SphereGeometry(.56, 30, 14, 0, PI * 2, 0, PI / 2), [mx, .3, mz]); b.add(blue, lathe([[0, 0], [.6, 0], [.6, .2], [.56, .24], [0, .24]], 32), [mx, .1, mz]);
  b.add(gold, new THREE.TorusGeometry(.17, .04, 8, 24), [mx, .58, mz + .49], [-.42, 0, 0]); b.add(M.glass(), ball(1, 16, 9), [mx, .58, mz + .475], [-.42, 0, 0], [.155, .155, .05]);
  b.add(met, capsule(.022, .4, 6), [mx, 1.02, mz]); b.add(w, lathe([[0, 0], [.14, .03], [.25, .12], [.24, .13], [.13, .05], [0, .02]], 22), [mx, 1.2, mz], [.6, 0, .35]); b.add(red, ball(.045, 9, 7), [mx - .07, 1.38, mz + .11]);
  // planetinha e robozinho
  const p: R3 = [-1.35, 2.35, -.7]; b.add(met, capsule(.022, 1.9, 6), [p[0], 1.2, p[2]]); b.add(mat.paint('#f3a74c', .8), ball(.3, 22, 15), p); b.add(mat.paint('#f7c987', .8), new THREE.TorusGeometry(.45, .05, 6, 34), p, [1.25, .3, 0], [1, 1, .4]);
  const q: R3 = [1.42, .14, 1.05]; b.add(mat.paint('#7fc8c0', .6), rbox(.32, .32, .26, .08, 2), [q[0], q[1] + .26, q[2]]); b.add(mat.steel('#d5dbe1', .5), rbox(.38, .28, .3, .1, 3), [q[0], q[1] + .58, q[2]]); b.add(mat.paint('#38406a', .4), rbox(.29, .16, .04, .06, 2), [q[0], q[1] + .58, q[2] + .145]); for (const s of [-1, 1]) { b.add(mat.paint('#8ff0d8', .3), ball(.03, 8, 6), [q[0] + s * .07, q[1] + .59, q[2] + .17]); b.add(met, capsule(.035, .06, 6), [q[0] + s * .09, q[1] + .05, q[2]]); b.add(met, capsule(.028, .16, 6), [q[0] + s * .21, q[1] + .27, q[2] + .02], [0, 0, s * .5]); } b.add(met, capsule(.012, .1, 5), [q[0], q[1] + .78, q[2]]); b.add(red, ball(.035, 8, 6), [q[0], q[1] + .87, q[2]]); void r; void soft;
}
const BUILD: Record<string, (b: Build, soft: Build, flat: Build) => void> = { casa, praia, fazenda, neve, arvore, trem, castelo, mar, espaco };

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
        vec3 w=mix(uTone*vec3(.86,.8,.76),uTone,.35+.4*g+.25*sqrt(l))*(.62+.42*sqrt(l)); w=mix(w,diffuseColor.rgb,.07); diffuseColor.a=mix(max(diffuseColor.a,.5),diffuseColor.a,kRua); diffuseColor.rgb=mix(w,diffuseColor.rgb,kRua); }`)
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
const FRONT: Record<string, number> = { casa: 1.72, praia: 1.12, fazenda: 1.2, neve: 1.3, arvore: 1.42, trem: 1.2, castelo: 1.0, mar: 1.75, espaco: 1.15 };
/** Boca da chaminé de quem solta fumaça. */
const SMOKE: Record<string, R3> = { casa: [.85, 3.45, -.36], neve: [.68, 3.2, -.3], trem: [1.58, 1.8, .05] };
/** Tom claro de cada prédio antes de ser pintado. */
const TONE: Record<string, string> = { casa: '#f2d3a4', praia: '#a9e0dc', fazenda: '#f3b3a0', neve: '#c3d9f2', arvore: '#dcefc2', trem: '#fdedc4', castelo: '#f3d3ea', mar: '#9fcdf0', espaco: '#d6ccf7' };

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
  const mg = new THREE.ExtrudeGeometry(ms, { depth: .12, bevelThickness: .1, bevelSize: .06, bevelSegments: 4, curveSegments: 26 }); weldNormals(mg); const lum = memo('rua:moon', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0b8').multiplyScalar(1.5) })), moon = mesh(mg, lum, [6.6, 6.6, -15], [0, 0, .5], 1); night.add(moon);
  const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const q = i % 2 ? .5 : 1, w = i / 10 * PI * 2 + PI / 2; if (i) st.lineTo(Math.cos(w) * q, Math.sin(w) * q); else st.moveTo(Math.cos(w) * q, Math.sin(w) * q); } const sg = new THREE.ExtrudeGeometry(st, { depth: .1, bevelThickness: .1, bevelSize: .12, bevelSegments: 2 });
  const stars = [[-8.4, 6.4, .22], [-5.2, 7.4, .17], [-2.2, 6.6, .21], [.8, 7.6, .16], [3.4, 6.7, .2], [9.4, 7.6, .18], [-6.9, 8.2, .14], [-.8, 8.3, .14], [4.7, 8.1, .15]].map(([x, y, s]) => mesh(sg, lum, [x, y, -14], [0, 0, x], s)); night.add(...stars); night.traverse(o => { o.castShadow = o.receiveShadow = false; }); night.visible = false;
  const cloud = memo('rua:cloud', () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: .32 })), clouds = [[-6.6, 6.5, 1.15], [-1.0, 7.3, .85], [2.7, 6.2, .75], [10.4, 7, 1]].map(([x, y, s], i) => { const k = new Build(); k.mini = true; for (const [px, py, q] of [[0, 0, .62], [-.62, -.12, .44], [.62, -.1, .48], [1.08, -.22, .3], [-1.02, -.24, .28], [.2, .28, .46]]) k.add(cloud, wobble(ball(q, 18, 12), .05, 2, i + px), [px, py, 0], [0, 0, 0], [1, .8, .7]); const o = group(); k.done(o, false); o.children.forEach(c => { (c as THREE.Mesh).receiveShadow = false; }); o.position.set(x, y, -13); o.userData.y = y; o.scale.setScalar(s); return o; });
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
  /** câmera baixa da tela inicial: céu também em pé, e o prédio da fileira da frente que taparia `id` só cresce, como num livro que abre, quando `k` vai de 0 (perto) a 1 (rua de sempre) */
  air(on: boolean, id: RoomId, k: number): void;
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
    air(on, id, k) {
      dim.color.set(on ? '#fff0de' : '#8f8cff'); dim.groundColor.set(on ? '#ffdcb8' : '#8a6bb8'); dim.intensity = on ? .75 * (1 - k) : dusk * 1.5; // sol de frente, para o rosto dela não ficar na sombra do chapéu
      // em pé, a rua não mostra o céu: no fim do recuo as colinas descem e as nuvens sobem, para nada sumir de repente
      const away = tall && on ? smoothstep(.6, 1, k) : 0; sky.obj.visible = on || !tall; sky.hills.position.y = tall ? -2.2 - 4 * away : 0; for (const c of sky.clouds) c.position.y = c.userData.y + away * 9; const i = LOTS.indexOf(id), f = i % 2 ? lots[LOTS[i - 1]] : null;
      if (f) { const g = smoothstep(.45, .9, k); f.scale.set(1, on && tall ? Math.max(.001, g + .16 * Math.sin(g * PI)) : 1, 1); if (on && tall && g <= 0) f.visible = false; }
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
