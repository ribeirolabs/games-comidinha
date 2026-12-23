import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from '../core/materials';
import { ball, paint, tube } from '../core/shapes';
import { bumps, drawTex, memo } from '../core/textures';
import { clamp, fbm, mix, PI, rng, smooth, smoothstep } from '../core/util';
import { cbox, shadowGeo, shadowOnly, tidy, weldNormals } from './leve';
import type { Face, Person, Pose } from './types';

/**
 * Pessoas do jogo: 0 = a chef, 1..5 = clientes.
 * Corpo e cabeça em malhas com esqueleto (juntas dobram sem buraco), uma por material, e mais uma só para a sombra.
 * A cabeça fica na malha da pele, com deformações para bochecha e queixo; as sobrancelhas, na do cabelo.
 * Olhos e pálpebras são duas malhas instanciadas (um par cada) e giram no shader. Os braços usam alvos de mão (IK),
 * então a mão sempre pousa na mesa, seja qual for o tamanho da pessoa.
 * As geometrias ficam em cache por pessoa: criar de novo o mesmo cliente é barato.
 */
export const PEOPLE = 6;

type V3 = [number, number, number];
type Hair = 'braids' | 'bun' | 'short' | 'granny' | 'curly' | 'long';
interface Look {
  skin: string; hair: string; eye: string; style: Hair;
  /** tamanho do corpo, da cabeça e largura do tronco */
  size: number; head: number; wide: number;
  /** formato do rosto */
  jaw: number; cheek: number; nose: number; lip: string; lipK: number; blush: number; eyeSize: number;
}
const LOOK: Look[] = [
  { skin: '#f0bd97', hair: '#8a4f2f', eye: '#7a4a26', style: 'braids', size: 1, head: 1.10, wide: 1, jaw: .03, cheek: 1, nose: .85, lip: '#d9776c', lipK: .3, blush: 1, eyeSize: 1.14 },
  { skin: '#c68a60', hair: '#43291f', eye: '#5a3520', style: 'bun', size: 1.03, head: 1.04, wide: 1, jaw: .02, cheek: .75, nose: .9, lip: '#b8483f', lipK: .9, blush: .8, eyeSize: 1.10 },
  { skin: '#efbd9a', hair: '#a5683a', eye: '#4f7a86', style: 'short', size: 1.07, head: 1.04, wide: 1.17, jaw: .02, cheek: .7, nose: 1.35, lip: '#c97a68', lipK: .3, blush: .8, eyeSize: 0.97 },
  { skin: '#eec1a2', hair: '#dcd8d8', eye: '#6d7f93', style: 'granny', size: .96, head: 1.10, wide: 1.1, jaw: .03, cheek: 1.1, nose: 1.1, lip: '#cc6a68', lipK: .6, blush: 1.1, eyeSize: 0.97 },
  { skin: '#8f5d40', hair: '#3a2620', eye: '#4a2c1c', style: 'curly', size: .9, head: 1.21, wide: .97, jaw: .03, cheek: 1, nose: 1, lip: '#a9574c', lipK: .3, blush: .8, eyeSize: 1.14 },
  { skin: '#f6cdb0', hair: '#e2b45c', eye: '#4c8a8c', style: 'long', size: .93, head: 1.19, wide: .96, jaw: .03, cheek: 1, nose: .8, lip: '#dc7f78', lipK: .3, blush: 1.1, eyeSize: 1.17 },
];

// ---- medidas (corpo de tamanho 1) ----
const HIP = .8, KNEE = .43, ANKLE = .1, SHOULDER = 1.235, NECK = 1.41, UP = .24, FORE = .225, LEGX = .095;
const HX = .29, HY = .318, HZ = .295;
const EYE: V3 = [.116, -.036, 0], MOUTH = -.187;
const TABLE = .8, SEAT = .5;
const shoulderX = (L: Look) => .172 * L.wide + .008;
/** ossos */
const B = { hips: 0, chest: 1, head: 2, armU: [3, 4], armF: [5, 6], hand: [7, 8], fing: [9, 10], legU: [11, 12], legL: [13, 14], foot: [15, 16], skirt: [17, 18], braid: [19, 20], brow: [21, 22] } as const;
const SIDES = [-1, 1] as const;

type W = [number, number][];
type Weight = (x: number, y: number, z: number) => W;
type Paint = string | ((x: number, y: number, z: number, c: THREE.Color) => void);
type MatKey = 'skin' | 'hair' | 'cloth' | 'trim';
const col = (h: string) => new THREE.Color(h);
const gauss = (x: number, s: number) => Math.exp(-(x * x) / (s * s));

/** Junta peças por material, já com pesos e cor nos vértices. */
class Kit {
  parts: Record<MatKey, THREE.BufferGeometry[]> = { skin: [], hair: [], cloth: [], trim: [] };
  shade: THREE.BufferGeometry[] = [];
  /** shade = projeta sombra (miudezas não) */
  add(m: MatKey, g: THREE.BufferGeometry, w: number | Weight, c?: Paint, shade = true) {
    if (typeof c === 'string') { const k = col(c); paint(g, (_x, _y, _z, _n, o) => o.copy(k)); }
    else if (c) paint(g, (x, y, z, _n, o) => c(x, y, z, o));
    else if (!g.attributes.color) paint(g, (_x, _y, _z, _n, o) => o.setRGB(1, 1, 1));
    const p = g.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const l: W = typeof w === 'number' ? [[w, 1]] : w(p.getX(i), p.getY(i), p.getZ(i)); let s = 0;
      for (const q of l) s += q[1];
      l.forEach((q, j) => { si[i * 4 + j] = q[0]; sw[i * 4 + j] = q[1] / s; });
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    this.parts[m].push(tidy(plain(g))); if (shade) this.shade.push(shadowGeo(g));
  }
  merge() {
    const o: Partial<Record<MatKey, THREE.BufferGeometry>> = {};
    // só a cabeça se deforma, mas numa malha junta todas as peças precisam das deformações
    for (const g of this.parts.skin) if (!g.morphAttributes.position) { const z = () => Array.from({ length: 3 }, () => new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)); g.morphAttributes = { position: z(), normal: z() }; g.morphTargetsRelative = true; }
    for (const k in this.parts) { const l = this.parts[k as MatKey]; if (l.length) { const g = mergeGeometries(l)!; g.userData.shared = true; o[k as MatKey] = g; } }
    return o;
  }
}
/** Deixa toda geometria com índice e só com os atributos usados. */
function plain(g: THREE.BufferGeometry) {
  if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
  return g;
}
const move = <T extends THREE.BufferGeometry>(g: T, p: readonly number[], r: readonly number[] = [0, 0, 0], s: readonly number[] = [1, 1, 1]): T => {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])), new THREE.Vector3(s[0], s[1], s[2]))); return g;
};

/** Superfície em grade: f(u,v) em 0..1; flip inverte a face. */
function grid(nu: number, nv: number, f: (u: number, v: number) => readonly number[], uv: (u: number, v: number) => [number, number] = (u, v) => [u, v], flip = false) {
  const p: number[] = [], t: number[] = [], ix: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv), k = uv(i / nu, j / nv); p.push(q[0], q[1], q[2]); t.push(k[0], k[1]); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) ix.push(a, b, c, b, d, c); else ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix); weldNormals(g); return g;
}

// ---- roupas: anéis empilhados ----
/** [y, raio x, raio z, centro z] de cima para baixo */
type Ring = readonly number[];
const cr = (a: number, b: number, c: number, d: number, k: number) => { const m = (c - a) * .4, n = (d - b) * .4, q = k * k, u = q * k; return (2 * u - 3 * q + 1) * b + (u - 2 * q + k) * m + (3 * q - 2 * u) * c + (u - q) * n; };
function ringAt(R: readonly Ring[], t: number) {
  const f = clamp(t, 0, 1) * (R.length - 1), i = Math.min(R.length - 2, Math.floor(f)), k = f - i, at = (j: number, c: number) => R[clamp(j, 0, R.length - 1)][c] ?? 0;
  return [0, 1, 2, 3].map(c => cr(at(i - 1, c), at(i, c), at(i + 1, c), at(i + 2, c), k));
}
/** ponto no anel; a = 0 na frente, positivo para +x */
function onRing(r: number[], a: number, off = 0): V3 {
  const s = Math.sin(a), c = Math.cos(a), k = Math.pow(Math.abs(s) ** 2.3 + Math.abs(c) ** 2.3, -1 / 2.3);
  return [s * k * (Math.max(0, r[1]) + off), r[0], r[3] + c * k * (Math.max(0, r[2]) + off)];
}
function loft(R: readonly Ring[], rows: number, seg: number, disp?: (a: number, y: number) => number) {
  const len = Math.abs(R[0][0] - R[R.length - 1][0]) + .1;
  return grid(Math.max(9, Math.round(seg * .5)), Math.max(R.length - 1, Math.round(rows * .42)), (u, v) => { const r = ringAt(R, v), a = (u - .5) * 2 * PI; return onRing(r, a, disp && r[1] > .01 ? disp(a, r[0]) : 0); }, (u, v) => [u * 8, v * len * 7], false);
}
/** Superfície do anel na altura y. */
type Surf = (a: number, y: number, off?: number) => V3;
const surface = (R: readonly Ring[], disp?: (a: number, y: number) => number): Surf => (a, y, off = 0) => {
  let lo = 0, hi = 1; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (ringAt(R, m)[0] > y) lo = m; else hi = m; }
  return onRing(ringAt(R, (lo + hi) / 2), a, off + (disp?.(a, y) ?? 0));
};
/** Retalho costurado por cima de uma superfície, com a borda virada para dentro. */
function patch(S: Surf, a0: number, a1: number, top: (k: number) => number, bot: (k: number) => number, off = .012, nu = 14, nv = 8) {
  nu = Math.max(4, Math.round(nu * .55)); nv = Math.max(3, Math.round(nv * .5));
  return grid(nu + 2, nv + 2, (u, v) => {
    const i = Math.round(u * (nu + 2)), j = Math.round(v * (nv + 2)), k = clamp((i - 1) / nu, 0, 1), q = clamp((j - 1) / nv, 0, 1), edge = i === 0 || j === 0 || i === nu + 2 || j === nv + 2;
    const round = Math.min(k, 1 - k, q, 1 - q) < .02 ? .55 : 1;
    return S(mix(a0, a1, k), mix(top(k), bot(k), q), edge ? -.012 : off * round);
  }, (u, v) => [u * 2, v * 2]);
}
const seam = (S: Surf, pts: [number, number][], r = .004, off = .003, seg = 14) => tube(pts.map(p => S(p[0], p[1], off)), r, seg, 4);

// ---- rosto ----
interface Morph { puff: number; cheek: number; jaw: number }
const M0: Morph = { puff: 0, cheek: 0, jaw: 0 };
/** Direção na esfera -> superfície do rosto. */
function skull(L: Look, x: number, y: number, z: number, m = M0): V3 {
  const lo = smoothstep(-.1, -1, y);
  let X = x * HX * (1 + .05 * gauss(y + .38, .3) - L.jaw * lo), Y = y * HY, Z = z > 0 ? HZ * Math.pow(z, .85) * .97 * (1 - .05 * lo) : z * HZ * (1.03 - .3 * lo);
  const w = smoothstep(0, .35, z), ax = Math.abs(X), px = X, py = Y;
  if (w > 0) {
    const e = gauss(ax - EYE[0], .072) * gauss(py - EYE[1], .062), ch = gauss(ax - .155, .08) * gauss(py + .145, .07);
    let d = -.012 * e + .008 * gauss(py - .075, .04) * gauss(ax - .1, .1)                      // órbita e arcada
      + L.nose * (.006 * gauss(px, .03) * gauss(py + .06, .05) + .04 * gauss(px, .032) * gauss(py + .108, .026) + .015 * gauss(ax - .027, .016) * gauss(py + .112, .016))
      + ch * .02 * L.cheek + .012 * gauss(px, .085) * gauss(py - MOUTH, .045)                  // bochecha e boca
      + .009 * gauss(px, .045) * gauss(py + .228, .016) - .005 * gauss(px, .05) * gauss(py + .252, .014) + .016 * gauss(px, .06) * gauss(py + .29, .035);
    d += m.cheek * .02 * gauss(ax - .135, .06) * gauss(py + .105, .045);
    Z += d * w; X += Math.sign(px) * ch * .012 * L.cheek * w;
    if (m.puff) { const f = gauss(px - .15, .085) * gauss(py + .165, .075) * w * m.puff; Z += f * .035; X += f * .045; }
  }
  if (m.jaw) Y -= m.jaw * .045 * smoothstep(-.17, -.31, Y);
  return [X, Y, Z];
}
/** Ponto do rosto visto de frente em (x, y), afastado `off` da pele. */
function faceAt(L: Look, x: number, y: number, off = 0, m = M0): V3 {
  let a = x, b = y, p: V3 = [0, 0, 0];
  for (let i = 0; i < 8; i++) { const u = a / HX, v = b / HY; p = skull(L, u, v, Math.sqrt(Math.max(.01, 1 - u * u - v * v)), m); a += x - p[0]; b += y - p[1]; }
  return [x, y, p[2] + off];
}
const dirOf = (az: number, el: number): V3 => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
/** Ponto da cabeça em graus (az: 0 = frente, + = x; el: altura), afastado `off`. */
const onHead = (L: Look, az: number, el: number, off = 0): V3 => { const d = dirOf(az * PI / 180, el * PI / 180), p = skull(L, ...d); return [p[0] + d[0] * off, p[1] + d[1] * off, p[2] + d[2] * off]; };

function headGeo(L: Look) {
  // malha mais fina no meio do rosto
  const warp = (k: number, c: number, s: number) => { const q = (k - .5) * 2; return c + s * (q * (1 - .66) + .66 * q * q * q); };
  const NU = 38, NV = 30, elev = (v: number) => clamp(PI / 2 - (v * PI + .34 * Math.sin(v * 2 * PI + .55) - .34 * Math.sin(.55)), -PI / 2, PI / 2);
  const build = (m: Morph) => grid(NU, NV, (u, v) => skull(L, ...dirOf(warp(u, 0, PI), v === 0 ? PI / 2 : v === 1 ? -PI / 2 : elev(v)), m), (u, v) => [u * 2, v]);
  const g = build(M0), blush = new THREE.Color(1, .66, .6), lip = col(L.lip), sk = col(L.skin), tint = new THREE.Color(Math.min(1, lip.r / sk.r), Math.min(1, lip.g / sk.g), Math.min(1, lip.b / sk.b)), one = new THREE.Color(1, 1, 1);
  paint(g, (x, y, z, _n, c) => {
    c.copy(one); if (z < 0) return; const ax = Math.abs(x);
    c.lerp(blush, clamp(.8 * L.blush * gauss(ax - .168, .05) * gauss(y + .14, .038) + .3 * gauss(x, .035) * gauss(y + .115, .028) * L.blush, 0, .9));
    const my = MOUTH + .03 * (x / .08) ** 2; // lábios em volta da linha do sorriso
    c.lerp(tint, L.lipK * smoothstep(.085, .05, ax) * smoothstep(.026, .012, Math.abs(y - my + .004)));
    c.multiplyScalar(1 - .12 * gauss(ax - EYE[0], .07) * gauss(y - EYE[1] - .035, .04));
  });
  g.morphAttributes.position = []; g.morphAttributes.normal = []; g.morphTargetsRelative = true;
  for (const m of [{ ...M0, puff: 1 }, { ...M0, cheek: 1 }, { ...M0, jaw: 1 }]) {
    const h = build(m); for (const k of ['position', 'normal'] as const) { const a = g.attributes[k].array, b = h.attributes[k].array, d = new Float32Array(a.length); for (let i = 0; i < d.length; i++) d[i] = b[i] - a[i]; g.morphAttributes[k]!.push(new THREE.BufferAttribute(d, 3)); }
  }
  // o couro cabeludo fica sempre coberto pelo cabelo: não precisa existir
  const hid = (i: number) => { const az = Math.abs(warp((i % (NU + 1)) / NU, 0, 180)), e = elev(Math.floor(i / (NU + 1)) / NV) * 180 / PI; return e > 14 + (az < 62 ? mix(42, 16, smoothstep(20, 62, az)) : az < 100 ? mix(16, -8, smoothstep(68, 98, az)) : mix(-8, -20, smoothstep(100, 135, az))); };
  return tidy(g, (a, b, c) => !(hid(a) && hid(b) && hid(c)));
}

/** Desenho do olho visto de frente (projetado na esfera). */
const eyeTex = (iris: string) => drawTex('olho' + iris, 256, 256, (g, w) => {
  const c = w / 2, I = col(iris), dark = '#' + I.clone().multiplyScalar(.28).getHexString(), light = '#' + I.clone().lerp(col('#ffd9a0'), .35).getHexString();
  g.fillStyle = '#fbf6f0'; g.fillRect(0, 0, w, w);
  const r = w * .43; let q = g.createRadialGradient(c, c + r * .45, r * .1, c, c, r);
  q.addColorStop(0, light); q.addColorStop(.6, iris); q.addColorStop(1, dark);
  g.fillStyle = q; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,230,190,.16)'; g.lineWidth = 1.6; for (let i = 0; i < 44; i++) { const a = i / 44 * 2 * PI; g.beginPath(); g.moveTo(c + Math.cos(a) * r * .5, c + Math.sin(a) * r * .5); g.lineTo(c + Math.cos(a) * r * .88, c + Math.sin(a) * r * .88); g.stroke(); }
  g.strokeStyle = dark; g.lineWidth = 6; g.beginPath(); g.arc(c, c, r - 2, 0, 7); g.stroke();
  g.fillStyle = '#1a0f0c'; g.beginPath(); g.arc(c, c, r * .56, 0, 7); g.fill();
  // sombra da pálpebra e brilhos
  q = g.createLinearGradient(0, w * .08, 0, w * .42); q.addColorStop(0, 'rgba(70,35,25,.6)'); q.addColorStop(1, 'rgba(70,35,25,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(c - r * .34, c - r * .36, r * .27, 0, 7); g.fill();
  g.globalAlpha = .75; g.beginPath(); g.arc(c + r * .4, c + r * .42, r * .13, 0, 7); g.fill(); g.globalAlpha = 1;
});

/** Mancha que acompanha o rosto: u em -1..1, entre top(u) e bot(u). */
const spot = (L: Look, m: Morph, w: number, top: (u: number) => number, bot: (u: number) => number, off: number, c: (u: number, v: number) => THREE.Color, dome = 0) => {
  const nu = 14, nv = 5, g = grid(nu, nv, (u, v) => { const a = u * 2 - 1; return faceAt(L, a * w, mix(top(a), bot(a), v), off + dome * (1 - a * a) * 4 * v * (1 - v), m); });
  const k = new Float32Array((nu + 1) * (nv + 1) * 3); for (let j = 0, i = 0; j <= nv; j++) for (let q = 0; q <= nu; q++, i += 3) c(q / nu * 2 - 1, j / nv).toArray(k, i);
  g.setAttribute('color', new THREE.BufferAttribute(k, 3)); return plain(g);
};
const line = (L: Look, m: Morph, pts: [number, number][], r: number, c: string, off = .002, taper = .45) => {
  const k = col(c); return plain(paint(tube(pts.map(p => faceAt(L, p[0], p[1], off, m)), t => r * mix(taper, 1, Math.sqrt(Math.sin(clamp(t, .02, .98) * PI))), 14, 5), (_x, _y, _z, _n, o) => o.copy(k)));
};
const INK = '#3b2019', LIP = '#94403c';
function faces(L: Look) {
  const out = {} as Record<Face, { mouth: THREE.BufferGeometry; marks?: THREE.BufferGeometry }>, done = (l: THREE.BufferGeometry[], cy = 0) => { const g = mergeGeometries(l)!; if (cy) g.translate(0, -cy, 0); g.userData.shared = true; return g; };
  const curve = (w: number, f: (u: number) => number, n = 9): [number, number][] => Array.from({ length: n }, (_, i) => { const u = i / (n - 1) * 2 - 1; return [u * w, f(u)]; });
  const dark = col('#5a1c1f'), deep = col('#3a1013'), pink = col('#dd7a78'), pink2 = col('#c95f62'), white = col('#fffaf2');
  // sorriso
  out.ok = { mouth: done([line(L, M0, curve(.078, u => MOUTH - .014 + .037 * u * u), .0092, LIP), ...SIDES.map(s => line(L, M0, [[s * .07, MOUTH + .026], [s * .078, MOUTH + .023], [s * .084, MOUTH + .015]], .005, LIP, 0))], MOUTH) };
  // muito feliz: boca aberta, dentes e língua; olhos em arco
  {
    const m = { ...M0, cheek: 1, jaw: 1 }, w = .1, top = (u: number) => MOUTH + .012 + .026 * u * u, low = (u: number) => top(u) - .118 * Math.pow(Math.max(0, 1 - u * u), .55), bot = (u: number) => Math.max(low(u), low(0));
    const ring: [number, number][] = [...curve(w, top, 9), ...curve(w, bot, 11).reverse().slice(1, -1)];
    const rim = paint(tube(ring.map(p => faceAt(L, p[0], p[1], .004, m)), .0075, 34, 5, true), (_x, _y, _z, _n, o) => o.set(LIP));
    out.yay = {
      mouth: done([spot(L, m, w, top, bot, .005, (_u, v) => dark.clone().lerp(deep, 1 - v)), spot(L, m, w * .86, u => top(u * .86) - .002, u => top(u * .86) - .026 * (1 - .35 * u * u), .009, () => white, .003),
        spot(L, m, .058, u => bot(u * .58) + .012 + .036 * Math.sqrt(Math.max(0, 1 - u * u)), u => bot(u * .58) + .006, .009, (_u, v) => pink.clone().lerp(pink2, v), .008), plain(rim)], MOUTH),
      marks: done(SIDES.map(s => line(L, M0, curve(.064, u => EYE[1] + .022 - .048 * u * u).map(p => [p[0] + s * EYE[0], p[1]]), .0135, INK, .03, .5))),
    };
  }
  // eca: olhos apertados, boca para baixo e língua de fora
  {
    const top = (u: number) => MOUTH + .008 - .04 * u * u + .006 * Math.cos(u * 9), bot = (u: number) => MOUTH - .05 + .006 * u * u, w = .078;
    const ring: [number, number][] = [...curve(w, top, 11), ...curve(w, u => mix(bot(u), top(u), u ** 6), 9).reverse().slice(1, -1)];
    out.yuck = {
      mouth: done([spot(L, M0, w, top, u => mix(bot(u), top(u), u ** 6), .004, (_u, v) => dark.clone().lerp(deep, 1 - v)), plain(paint(tube(ring.map(p => faceAt(L, p[0], p[1], .004)), .0075, 34, 5, true), (_x, _y, _z, _n, o) => o.set(LIP)))], MOUTH),
      marks: done(SIDES.map(s => line(L, M0, [[.056, .04], [.02, .021], [-.034, .002], [-.036, -.004], [.02, -.022], [.056, -.04]].map(p => [s * (EYE[0] + p[0]), EYE[1] + p[1]]), .0125, INK, .03, .6))),
    };
  }
  // mastigando: boquinha fechada em bico
  out.chew = { mouth: done([line(L, M0, [[-.046, MOUTH + .006], [-.03, MOUTH - .008], [-.012, MOUTH - .004], [0, MOUTH + .003], [.012, MOUTH - .004], [.03, MOUTH - .008], [.046, MOUTH + .006]], .0098, LIP)], MOUTH) };
  return out;
}
/** Língua pendurada: nasce na boca e dobra sobre o lábio. */
function tongueGeo(L: Look) {
  const p = faceAt(L, .012, MOUTH - .018, 0), a = col('#e58583'), b = col('#c8606a');
  const g = grid(12, 8, (u, v) => { const t = v, w = .036 * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - .72) / .28) ** 2)) * mix(.92, 1.08, t), q = u * 2 * PI, cx = Math.cos(q), sy = Math.sin(q), bend = smooth(t); return [cx * w, -.092 * bend * t, .004 + .032 * Math.sin(Math.min(1, t * 1.3) * PI / 2) + sy * .011 - (sy > 0 ? .006 * gauss(cx, .25) : 0)]; }, (u, v) => [u, v], true);
  paint(g, (x, y, _z, _n, c) => { c.copy(a).lerp(b, .7 * gauss(x, .008) + (y > -.02 ? .3 : 0)); }); g.userData.shared = true; return { g, p };
}
function lids(up: boolean) {
  const g = new THREE.SphereGeometry(1.045, 18, 5, 0, 2 * PI, 0, PI / 2); if (!up) g.rotateZ(PI);
  paint(g, (_x, y, _z, _n, c) => { const k = 1 - .1 * smoothstep(.5, 0, Math.abs(y)); c.setRGB(1, k, k); });
  if (!up) return g;
  const e = tube(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * PI; return [Math.cos(a) * 1.06, 0, Math.sin(a) * 1.06]; }), t => .1 * mix(.5, 1, Math.sin(clamp(t, .02, .98) * PI)), 12, 4);
  paint(e, (_x, _y, _z, _n, c) => { c.setRGB(.1, .07, .06); });
  return mergeGeometries([plain(g), plain(e)])!;
}

// ---- cabelo ----
/** Mecha achatada: caminho na cabeça, largura e espessura; `n` é a direção "para fora". */
function lock(pts: readonly V3[], w: number, h: number, o: { tip?: number; root?: number; seg?: number; seed?: number; axis?: boolean; ridges?: number; flat?: boolean } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg = Math.round((o.seg ?? 14) * .52), sd = o.seed ?? 0;
  const P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3();
  const rows = Array.from({ length: seg + 1 }, (_, j) => {
    const t = j / seg; c.getPointAt(t, P); c.getTangentAt(t, T); N.set(P.x, o.axis ? 0 : P.y, P.z + .02).normalize(); S.crossVectors(T, N).normalize(); N.crossVectors(S, T).normalize();
    const k = mix(o.root ?? .55, 1, Math.sqrt(smoothstep(0, .35, t))) * mix(o.tip ?? .12, 1, Math.pow(1 - smoothstep(.45, 1, t), .8)); return { p: P.clone(), n: N.clone(), s: S.clone(), k: j === 0 || j === seg ? .02 : k };
  });
  const g = grid(8, seg, (u, v) => {
    const r = rows[Math.round(v * seg)], a = u * 2 * PI, x = Math.cos(a), y = Math.sin(a), rd = 1 + (y > 0 ? .16 * Math.cos(x * (o.ridges ?? 4.5) + sd) : 0);
    return [0, 1, 2].map(i => { const q = i === 0 ? 'x' : i === 1 ? 'y' : 'z'; return r.p[q] + r.s[q] * x * w * r.k + r.n[q] * y * h * rd * (.3 + .7 * r.k); });
  }, (u, v) => [v * .5 + sd * .13, u * .4 + sd * .37]);
  const base = .86 + .2 * ((Math.sin(sd * 12.9) + 1) / 2); let i = 0;
  paint(g, (_x, _y, _z, _n, k) => { const u = (i % 9) / 8, t = Math.floor(i / 9) / seg; i++; const e = .74 + .26 * Math.max(0, Math.sin(u * 2 * PI)); k.setScalar(Math.min(1, base * e * mix(.8, 1.04, t))); });
  if (o.flat) tidy(g, (a, b, c) => { const m = Math.min(a % 9, b % 9, c % 9); return m !== 5 && m !== 6; }); // o lado colado na cabeça não aparece
  return g;
}
/** Casca de cabelo: a cabeça com espessura dentro da linha do cabelo e escondida fora dela. */
function shell(L: Look, line: (az: number) => number, thick: (az: number, el: number) => number, whorl: V3, waves = 26, amp = .006, hat = 999) {
  const w = new THREE.Vector3(...whorl).normalize(), e1 = new THREE.Vector3(0, 0, 1).cross(w).normalize(), e2 = new THREE.Vector3().crossVectors(w, e1), d = new THREE.Vector3();
  const flow = (q: V3) => { d.set(...q); return { a: Math.atan2(d.dot(e2), d.dot(e1)), r: Math.acos(clamp(d.dot(w), -1, 1)) }; };
  const f = (u: number, v: number) => {
    const az = (u - .5) * 2 * PI, el = PI / 2 - v * PI, q = dirOf(az, el), p = skull(L, ...q), deg = az * 180 / PI, e = el * 180 / PI, k = smoothstep(-4, 9, e - line(deg)), { a, r } = flow(q);
    const rg = Math.cos(a * waves / 2 + 3 * fbm(q[0] * 2 + 5, q[1] * 2 + 5, q[2] * 2 + 5, 2)) * amp * smoothstep(.05, .5, r) * k, o = mix(-.05, thick(deg, e), k) + rg;
    return [p[0] + q[0] * o, p[1] + q[1] * o, p[2] + q[2] * o];
  };
  const NU = 40, NV = 24, g = grid(NU, NV, f, (u, v) => { const { a, r } = flow(dirOf((u - .5) * 2 * PI, PI / 2 - v * PI)); return [r * .5, a / PI * .9]; });
  // fora da linha do cabelo (e debaixo do chapéu) a casca fica escondida dentro da cabeça: não precisa existir
  const out = (i: number) => { const e = 90 - Math.floor(i / (NU + 1)) / NV * 180; return e - line(((i % (NU + 1)) / NU - .5) * 360) > -4 ? e > hat ? 1 : 0 : 2; };
  tidy(g, (a, b, c) => { const k = out(a); return !k || k !== out(b) || k !== out(c); });
  paint(g, (x, y, z, _n, c) => { const l = Math.hypot(x, y, z), { a } = flow([x / l, y / l, z / l]); c.setScalar(.8 + .14 * Math.cos(a * waves / 2 + 3 * fbm(x / l * 2 + 5, y / l * 2 + 5, z / l * 2 + 5, 2))); });
  return g;
}
/** Trança de três mechas de verdade, da raiz até a ponta. */
function braid(pts: readonly V3[], w: number, turns: number) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), out: THREE.BufferGeometry[] = [], n = 25;
  for (let k = 0; k < 3; k++) {
    const p: V3[] = []; for (let i = 0; i <= n; i++) { const t = i / n, q = c.getPointAt(t), f = t * turns * 2 * PI + k * 2 * PI / 3, z = mix(1, .7, t); p.push([q.x + Math.sin(f) * w * .62 * z, q.y, q.z + Math.sin(2 * f) * w * .34 * z]); }
    const g = tube(p, t => w * .6 * mix(1, .72, t), n, 5); let i = 0;
    paint(g, (_x, _y, _z, _n, o) => { const a = (i++ % 6) / 5 * 2 * PI; o.setScalar(.88 + .1 * Math.cos(a * 3 + k)); }); out.push(g);
  }
  return out;
}
/** Cachinho: espiral curta deitada na cabeça. */
function curl(L: Look, az: number, el: number, off: number, r: number, s: number) {
  const p = new THREE.Vector3(...onHead(L, az, el, off)), n = new THREE.Vector3(...dirOf(az * PI / 180, el * PI / 180)), a = new THREE.Vector3(0, 1, .3).cross(n).normalize(), b = new THREE.Vector3().crossVectors(n, a), q: V3[] = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10, f = t * PI * 2.6 + s, k = r * mix(1, .3, t); q.push(p.clone().addScaledVector(a, Math.cos(f) * k).addScaledVector(b, Math.sin(f) * k).addScaledVector(n, r * .9 * t).toArray() as V3); }
  const g = tube(q, t => r * .5 * Math.pow(Math.sin(clamp(t, .004, .996) * PI), .3), 10, 4), k = .82 + .18 * ((Math.sin(s * 9) + 1) / 2);
  return paint(g, (_x, _y, _z, ny, c) => c.setScalar(k * (.85 + .15 * ny)));
}

function hair(K: Kit, L: Look, put: <T extends THREE.BufferGeometry>(g: T) => T) {
  const H = (az: number, el: number, off = .04) => onHead(L, az, el, off), add = (g: THREE.BufferGeometry, b: number = B.head) => K.add('hair', put(g), b), R = rng(7);
  /** linha do cabelo: altura (graus) na testa, na têmpora e na nuca */
  const line = (front: number, temple: number, nape: number) => (az: number) => { const a = Math.abs(az); return a < 62 ? mix(front, temple, smoothstep(20, 62, a)) : a < 100 ? mix(temple, -8, smoothstep(68, 98, a)) : mix(-8, nape, smoothstep(100, 135, a)); };
  /** mechas em leque saindo de uma risca */
  const strand = (a: [number, number, number][], w: number, h: number, seed: number, tip = .12) => add(lock(a.map(q => under(q[0], q[1], q[2])), w, h, { seed, tip, flat: true }));
  const st = L.style;
  /** debaixo do chapéu o cabelo fica baixinho */
  const under = (az: number, el: number, off: number) => st === 'braids' && el > 30 ? H(az, 30 + (el - 30) * .55, mix(off, .012, smoothstep(30, 44, el))) : H(az, el, off);
  if (st === 'braids' || st === 'long') {
    add(shell(L, line(38, 12, -38), (_a, e) => st === 'braids' ? mix(.038, .012, smoothstep(22, 40, e)) : .036, [.18, 1, .25], 26, .006, st === 'braids' ? 60 : 999));
    // franja de lado, a partir da risca
    const px = 14;
    for (let i = 0; i < 6; i++) { const k = i / 5; strand([[px - 4 - i * 3, 66 - i * 3, .034], [px - 22 - k * 34, 46 - k * 6, .056], [-26 - k * 42, 31 - k * 9, .05], [-44 - k * 34, 17 - k * 16, .036]], .056, .026, i + 1, .2); }
    for (let i = 0; i < 4; i++) { const k = i / 3; strand([[px + 3 + i * 5, 66 - i * 4, .034], [px + 20 + k * 26, 47 - k * 6, .054], [44 + k * 26, 30 - k * 10, .048], [58 + k * 20, 14 - k * 14, .034]], .054, .026, i + 9, .2); }
    if (st === 'braids') {
      SIDES.forEach((s, i) => {
        const b = B.braid[i]; // o cabelo é puxado até a orelha e vira trança
        for (let j = 0; j < 4; j++) strand([[s * (74 + j * 16), 34 - j * 4, .036], [s * (86 + j * 10), 8, .042], [s * (96 + j * 4), -16, .045]], .06, .03, j + 20 + i, .5);
        const top: V3 = [s * .285, -.115, -.045];
        for (const g of braid([top, [s * .322, -.21, -.015], [s * .315, -.36, .05], [s * .295, -.52, .095]], .062, 2.3)) add(g, b);
        for (let j = 0; j < 5; j++) { const a = j / 5 * 2 * PI; add(lock([[s * .295 + Math.cos(a) * .012, -.525, .097 + Math.sin(a) * .012], [s * .297 + Math.cos(a) * .032, -.575, .1 + Math.sin(a) * .03], [s * .298 + Math.cos(a) * .008, -.645, .104 + Math.sin(a) * .008]], .023, .02, { seed: j, seg: 8, axis: true }), b); }
        for (const [y, z, r, x] of [[-.535, .097, .037, .295], [-.105, -.045, .055, .287]] as const) {
          const t = new THREE.TorusGeometry(r, .017, 5, 12); t.rotateX(PI / 2); K.add('cloth', put(move(t, [s * x, y, z], [.1, 0, s * .1])), b, '#c9513f');
        }
      });
    } else {
      // cabelo comprido: camadas largas caindo pelas costas e pelos ombros
      for (let i = 0; i < 13; i++) {
        const az = 88 + i * (184 / 12), a = az * PI / 180, r = .295 + .012 * Math.sin(i * 5), low = -.6 - .05 * Math.sin(i * 2.6), x = Math.sin(a), z = Math.cos(a), f = 1.12;
        add(lock([H(az, 40, .02), H(az, 6, .046), [x * r * 1.03, -.2, z * r * .95 - .02], [x * r * f, -.42, z * r * .88 - .03], [x * r * (f + .06), low, z * r * .95 - .035]], .098, .042, { seed: i + 3, seg: 18, tip: .34, axis: true }));
      }
      SIDES.forEach((s, i) => { for (let j = 0; j < 2; j++) add(lock([H(s * (70 + j * 12), 30, .036), H(s * (80 + j * 9), 2, .05), [s * (.302 + j * .006), -.17, .03 - j * .06], [s * (.31 + j * .012), -.36, .07 - j * .06], [s * (.27 + j * .03), -.55 - j * .03, .115 - j * .06]], .062, .036, { seed: i * 4 + j + 40, seg: 18, tip: .3, axis: true })); });
      // tiara
      const p = Array.from({ length: 15 }, (_, i) => { const a = (i / 14 - .5) * 178 * PI / 180; return skullBand(L, a, .052); });
      K.add('cloth', put(tube(p, .017, 20, 5)), B.head, '#cf5a48');
      for (const s of [-1, 1]) K.add('cloth', put(move(ball(.052, 10, 7), [.17 + s * .058, .305 - s * .028, .11], [0, .5, s * .3 - .45], [1.25, .85, .55])), B.head, '#cf5a48');
      K.add('cloth', put(move(ball(.024, 8, 6), [.172, .306, .14])), B.head, '#b84a3a');
    }
  }
  if (st === 'bun' || st === 'granny') {
    const g = st === 'granny';
    add(shell(L, line(g ? 40 : 38, 14, -34), (_a, e) => mix(.004, .03, smoothstep(-36, 14, e)) + (g ? .016 : .008) * smoothstep(0, 60, e), [0, .85, -.5], g ? 34 : 40, g ? .007 : .005));
    for (let i = 0; i < 6; i++) { const k = i / 5; strand([[-6 - i * 2, 58 - i * 2, .03], [-26 - k * 22, 43 - k * 8, g ? .056 : .046], [-54 - k * 20, 26 - k * 12, .046], [-88 - k * 10, 8 - k * 8, .036]], .052, .022, i + 1, .3); strand([[4 + i * 2, 58 - i * 2, .03], [22 + k * 22, 44 - k * 8, g ? .056 : .046], [52 + k * 20, 27 - k * 12, .046], [88 + k * 10, 8 - k * 8, .036]], .052, .022, i + 11, .3); }
    // coque: mechas enroladas em espiral
    const c: V3 = g ? [0, .335, -.15] : [0, .385, -.1], r = g ? .115 : .135;
    add(move(paint(ball(r * .93, 10, 6), (_x, _y, _z, _n, o) => o.setScalar(.72)), c));
    for (let i = 0; i < 7; i++) { const q: V3[] = []; for (let j = 0; j <= 10; j++) { const t = j / 10, a = i / 7 * 2 * PI + t * 2.6, e = mix(-.75, 1.42, t), k = r * 1.0; q.push([c[0] + Math.cos(a) * Math.cos(e) * k, c[1] + Math.sin(e) * k * .95, c[2] + Math.sin(a) * Math.cos(e) * k]); } const s = .86 + .12 * Math.sin(i * 3); add(paint(tube(q, t => r * .3 * mix(.5, 1, Math.sin(clamp(t, .05, .9) * PI)), 11, 5), (_x, _y, _z, _n, o) => o.setScalar(s))); }
    const t = new THREE.TorusGeometry(r * .8, .018, 5, 20); t.rotateX(PI / 2 - .35); K.add('cloth', put(move(t, [c[0], c[1] - r * .72, c[2] + r * .22])), B.head, g ? '#9b7bb0' : '#d9694f');
  }
  if (st === 'short') {
    add(shell(L, line(42, 16, -22), (_a, e) => mix(.004, .026, smoothstep(-26, 12, e)) + .02 * smoothstep(10, 60, e), [.3, 1, -.35], 30, .006));
    // topete penteado para o lado
    for (let i = 0; i < 7; i++) { const k = i / 6; strand([[24 - i * 2, 62 + k * 10, .03], [6 - k * 16, 52 + k * 8, .085], [-22 - k * 22, 42 + k * 6, .08], [-50 - k * 22, 30 + k * 2, .04]], .06, .032, i + 1, .3); }
    for (let i = 0; i < 4; i++) { const k = i / 3; strand([[28 + i * 5, 60, .03], [44 + k * 14, 46, .05], [62 + k * 14, 28, .044], [74 + k * 12, 12, .028]], .05, .022, i + 12, .35); }
    // costeletas e bigode
    for (const s of SIDES) { strand([[s * 80, 16, .02], [s * 80, 0, .022], [s * 79, -14, .008]], .03, .014, 5, .4);
      for (let j = 0; j < 3; j++) { const y = MOUTH + .042 - j * .009; add(lock([faceAt(L, s * .004, y + .006, .012), faceAt(L, s * .04, y + .004, .024), faceAt(L, s * .082, y - .012, .018), faceAt(L, s * (.118 - j * .012), y + .004 - j * .012, .012)], .02, .017, { seed: j + s, seg: 10, tip: .15, root: .8 })); } }
  }
  if (st === 'curly') {
    add(shell(L, line(40, 16, -30), (_a, e) => .035 + .03 * smoothstep(0, 60, e), [0, 1, -.2], 18, .008));
    const hl = line(38, 14, -30);
    for (let i = 0, n = 84; i < n; i++) { const y = 1 - (i + .5) / n * 1.5, el = Math.asin(clamp(y, -1, 1)) * 180 / PI, az = ((i * 137.5 + 180) % 360) - 180; if (el < hl(az) - 1) continue; add(curl(L, az + R() * 8, el + R() * 5, .05 + .025 * smoothstep(0, 70, el), .048 + R() * .012, i * 1.7)); }
  }
}
/** Ponto da tiara: arco de orelha a orelha por cima da cabeça. */
const skullBand = (L: Look, a: number, off: number): V3 => { const d: V3 = [Math.sin(a), Math.cos(a) * .97, Math.cos(a) * .24], l = Math.hypot(...d), q: V3 = [d[0] / l, d[1] / l, d[2] / l], p = skull(L, ...q); return [p[0] + q[0] * off, p[1] + q[1] * off, p[2] + q[2] * off]; };

// ---- corpo ----
/** Mão: palma, quatro dedos e polegar, dedos para -y, palma virada para o corpo. */
function hand(K: Kit, s: number, i: number, x: number) {
  const y = SHOULDER - UP - FORE, put = (g: THREE.BufferGeometry) => { if (s < 0) { g.scale(-1, 1, 1); const ix = g.index!; for (let k = 0; k < ix.count; k += 3) { const a = ix.getX(k); ix.setX(k, ix.getX(k + 1)); ix.setX(k + 1, a); } } return g.translate(s * x, y, 0); };
  const pal = ball(1, 10, 7), a = pal.attributes.position; for (let k = 0; k < a.count; k++) { const q = Math.max(0, a.getX(k)); a.setX(k, a.getX(k) * (1 - .25 * q)); } move(pal, [0, -.052, 0], [0, 0, 0], [.031, .058, .049]); weldNormals(pal);
  K.add('skin', put(pal), B.hand[i]);
  K.add('skin', put(loft([[.03, .034, .036], [0, .034, .037], [-.03, .03, .036]], 4, 12)), B.hand[i]);
  [[-.036, .052, .0145], [-.0125, .064, .0155], [.012, .066, .0155], [.036, .058, .0145]].forEach(([z, l, r]) => {
    const g = tube([[0, -.075, z * .9], [-.001, -.1, z], [-.006, -.1 - l * .5, z * 1.03], [-.016, -.1 - l, z * 1.02]], t => r * 1.12 * Math.sqrt(1 - smoothstep(.84, 1.02, t) * .9), 5, 5); K.add('skin', put(g), B.fing[i], (_x, yy, _z, c) => { const k = smoothstep(y - .12, y - .17, yy) * .12; c.setRGB(1, 1 - k, 1 - k); }, false);
  });
  K.add('skin', put(tube([[-.004, -.03, .03], [-.012, -.055, .056], [-.018, -.085, .068], [-.02, -.106, .07]], t => .0185 * Math.sqrt(1 - smoothstep(.8, 1.02, t) * .9), 5, 5)), B.hand[i]);
}
/** Manga ou braço: do ombro até `end` (0 = cotovelo, 1 = punho). */
function sleeve(K: Kit, m: MatKey, s: number, i: number, x: number, r: readonly number[], end: number, c?: Paint, fold = .006, puff = 0) {
  const y1 = SHOULDER - UP - FORE * end + (end < .01 ? .03 : 0), S = SHOULDER, e = S - UP, sx = s * x;
  const R: Ring[] = [[S + r[0], .002, .002], [S + r[0] * .84, r[0] * .55 + puff * .3, r[0] * .55 + puff * .3], [S + r[0] * .35, r[0] * .97 + puff, r[0] * .97 + puff], [S - .05, r[0] + puff, r[0] + puff], [mix(S, y1, .45), mix(r[0], r[1], .5) + puff * .3, mix(r[0], r[1], .5) + puff * .3], [mix(S, y1, .75), r[1], r[1]], [y1 + .012, r[1] * .97, r[1] * .97], [y1, r[1] * .9, r[1] * .9], [y1 + .012, r[1] * .7, r[1] * .7]];
  const g = loft(R, 30, 16, (a, y) => { const n = gauss(y - e, .08) * .9 + gauss(y - y1 - .05, .05) * .7 + .25; return fold * n * Math.sin(y * 95 + Math.sin(a + s) * 2.2 + 2 * fbm(a + 9, y * 9 + 4, i, 2)) * (.6 + .4 * Math.sin(a * 2)); });
  g.translate(sx, 0, 0);
  K.add(m, g, (_x, y) => { const k = smoothstep(e + .055, e - .055, y); return [[B.armU[i], 1 - k], [B.armF[i], k]]; }, c);
}
const torsoW: Weight = (_x, y) => { const k = smoothstep(.86, 1.06, y); return [[B.hips, 1 - k], [B.chest, k]]; };
const skirtW: Weight = (x, y) => { const t = torsoW(x, y, 0), k = smoothstep(.9, .68, y), r = smoothstep(-.09, .09, x); return [[t[0][0], t[0][1] * (1 - k)], [t[1][0], t[1][1] * (1 - k)], [B.skirt[0], k * (1 - r)], [B.skirt[1], k * r]]; };
function leg(K: Kit, m: MatKey, s: number, i: number, r: readonly number[], end: number, c?: Paint, fold = .004) {
  const R: Ring[] = [[HIP + .06, r[0] * .7, r[0] * .7], [HIP, r[0], r[0] * 1.08], [mix(HIP, KNEE, .55), mix(r[0], r[1], .6), mix(r[0], r[1], .6) * 1.04], [KNEE, r[1], r[1]], [mix(KNEE, ANKLE, .4), r[2] * 1.08, r[2] * 1.12, -.008], [ANKLE + .03, r[2], r[2]], [ANKLE - .02, r[2] * .95, r[2] * .95]];
  const cut = end < 1 ? R.filter(q => q[0] > end + .02).concat([[end, r[1] * 1.06, r[1] * 1.06], [end + .012, r[1] * .8, r[1] * .8]]) : R;
  const g = loft(cut, 22, 16, (a, y) => fold * Math.sin(y * 80 + Math.sin(a) * 2) * (gauss(y - KNEE, .07) + gauss(y - ANKLE - .04, .05) + .2)); g.translate(s * LEGX, 0, 0);
  K.add(m, g, (_x, y) => { const h = smoothstep(HIP + .05, HIP - .06, y), k = smoothstep(KNEE + .06, KNEE - .06, y); return [[B.hips, 1 - h], [B.legU[i], h * (1 - k)], [B.legL[i], h * k]]; }, c);
}
function shoe(K: Kit, s: number, i: number, c: string, sole: string, high = false) {
  const X = s * LEGX * 1.05, g = ball(1, 11, 7), a = g.attributes.position;
  for (let k = 0; k < a.count; k++) { let x = a.getX(k), y = a.getY(k), z = a.getZ(k); if (y < 0) y *= .45; else if (z > .1) y *= 1 - .3 * smoothstep(.1, .8, z); x *= 1 + .12 * smoothstep(-.2, .7, z); a.setXYZ(k, x, y, z); }
  move(g, [X, .05, .045], [0, s * .1, 0], [.068, high ? .075 : .062, .125]); weldNormals(g); K.add('trim', g, B.foot[i], c);
  const b = cbox(.13, .034, .25, .012), p = b.attributes.position; for (let k = 0; k < p.count; k++) { const z = p.getZ(k); p.setX(k, p.getX(k) * (1 - .35 * (z / .125) ** 4) * (1 + .1 * z / .125)); }
  K.add('trim', move(b, [X, .018, .046], [0, s * .1, 0]), B.foot[i], sole);
}

function clothes(K: Kit, L: Look, n: number) {
  const q = L.wide, X = shoulderX(L), neck: Ring[] = [[NECK + .05, .078, .078, .0], [NECK - .02, .074, .076], [NECK - .09, .086, .086]];
  K.add('skin', loft(neck, 8, 20), (_x, y) => { const k = smoothstep(NECK - .07, NECK + .02, y); return [[B.chest, 1 - k], [B.head, k]]; }, (_x, y, _z, c) => c.setScalar(1 - .14 * smoothstep(NECK - .04, NECK + .03, y)));
  SIDES.forEach((s, i) => hand(K, s, i, X));
  /** tronco: do pescoço até o quadril; `open` = raio da gola */
  const trunk = (o: { open?: number; y?: number; hem?: number; waist?: number; hip?: number; belly?: number; neckY?: number } = {}): Ring[] => {
    const w = o.waist ?? .168, h = o.hip ?? .2, hem = o.hem ?? .74, b = o.belly ?? 0, ny = o.neckY ?? 1.375, op = o.open ?? .092;
    return [[ny - .02, op - .02, op - .02, .0], [ny, op, op, .0], [ny - .03, op + .035, op + .012, 0], [1.305, .17 * q, .112, -.004], [1.25, .213 * q, .134, 0], [1.14, .208 * q, .15 + b * .4, .004 + b * .3], [1.0, mix(w, .2, .4) * q, .146 + b, .006 + b * .5], [.92, w * q, .142 + b, .006 + b * .5], [.82, h * q, .165 + b * .6, .002 + b * .3], [hem + .015, (h + .012) * q, .172 + b * .4, 0], [hem, (h + .004) * q, .165 + b * .4, 0], [hem + .02, h * .9 * q, .15, 0]];
  };
  /** dobras macias na cintura e nas laterais */
  const folds = (k = 1) => (a: number, y: number) => k * (.005 * gauss(y - .95, .07) * Math.sin(y * 75 + Math.abs(Math.sin(a)) * 5 + 3 * fbm(a * 1.3 + 9, y * 5, n, 2)) + .009 * (fbm(Math.sin(a) * 2.5 + 7, y * 4 + 3, Math.cos(a) * 2.5 + n * 3 + 7, 3) - .5));
  const button = (S: Surf, a: number, y: number, r: number, c: string, b: number | Weight = torsoW) => { const g = new THREE.CylinderGeometry(r, r * .92, .012, 10); g.rotateX(PI / 2); g.rotateY(a * .9); K.add('trim', move(g, S(a, y, .018)), b, c, false); };
  const dress = (R: readonly Ring[], hem: number, w: number, waves: number, amp: number): { R: Ring[]; d: (a: number, y: number) => number } => {
    const up = R.filter(r => r[0] >= .92) as Ring[], z = w * .86; // saia rodada
    return { R: [...up, [.86, mix(.18, w, .3) * q, mix(.15, z, .3), .003], [.7, mix(.18, w, .72) * q, mix(.15, z, .72)], [hem + .03, w * q, z], [hem, w * q * .995, z * .995], [hem + .015, w * .93 * q, z * .93], [.62, w * .6 * q, z * .6]], d: (a, y) => folds(.8)(a, y) + amp * smoothstep(.92, hem + .06, y) * (Math.cos(a * waves + 1.2 * Math.sin(a * 2 + n)) + .3 * Math.cos(a * waves * 1.7 + 2)) };
  };
  const shade = (c: string, dark = .75): ((x: number, y: number, z: number, o: THREE.Color) => void) => { const k = col(c); return (_x, y, _z, o) => { o.copy(k).multiplyScalar(mix(1, dark, .5 * gauss(y - 1.37, .02))); }; };
  const pants = (c: string, r = [.108, .088, .076]) => { K.add('cloth', loft([[.93, .165 * q, .14], [.84, .195 * q, .16], [.76, .19 * q, .155], [.7, .12 * q, .11], [.68, .02, .02]], 10, 26), torsoW, c); SIDES.forEach((s, i) => leg(K, 'cloth', s, i, r, 1, c, .005)); };
  const bareLegs = () => SIDES.forEach((s, i) => leg(K, 'skin', s, i, [.085, .064, .05], 1, undefined, 0));

  if (n === 0) { // chef: dólmã trespassado, lenço, avental na cintura
    const white = '#f3ece0', teal = '#3f8079', red = '#c9513f', R = trunk({ hip: .212, hem: .72, open: .088, neckY: 1.4 }), f = folds(), S = surface(R, f);
    K.add('cloth', loft(R, 40, 44, f), torsoW, shade(white));
    K.add('cloth', patch(S, -.62, .66, k => 1.335 - .02 * Math.abs(k - .5), () => .86, .013, 16, 14), torsoW, white);
    K.add('cloth', loft([[1.445, .09, .09, .004], [1.45, .1, .1, .006], [1.4, .106, .102, .006], [1.36, .112, .104, .004], [1.35, .09, .09]], 10, 28), B.chest, white);
    for (const y of [1.2, 1.11, 1.02]) for (const s of SIDES) button(S, s * .44, y, .0165, red);
    SIDES.forEach((s, i) => {
      sleeve(K, 'cloth', s, i, X, [.074, .06], .9, white, .0065);
      const y = SHOULDER - UP - FORE * .86; const g = loft([[y + .05, .06, .06], [y + .048, .068, .068], [y, .07, .07], [y - .012, .066, .066], [y, .05, .05]], 8, 20); g.translate(s * X, 0, 0); K.add('cloth', g, B.armF[i], teal);
    });
    // lenço com nó
    K.add('cloth', loft([[1.43, .085, .085, .008], [1.42, .118, .118, .012], [1.385, .13, .126, .014], [1.355, .112, .11, .012]], 10, 30, (a, y) => .005 * Math.sin(y * 170 + a * 2)), B.chest, red);
    K.add('cloth', move(ball(.03, 10, 7), [0, 1.372, .146], [0, 0, 0], [1.05, .9, .8]), B.chest, red);
    for (const s of SIDES) K.add('cloth', lockCloth([[s * .008, 1.365, .15], [s * .03, 1.325, .166], [s * .055, 1.27, .168]], .032, .009), B.chest, red);
    pants('#46557a'); SIDES.forEach((s, i) => shoe(K, s, i, '#b9493a', '#e9ddcc'));
    // avental: faixa, pano aberto atrás e bolso
    const A: Ring[] = [[1.0, .19, .166, .008], [.93, .19, .168, .008], [.82, .232, .194, .006], [.66, .252, .212, .006], [.5, .262, .222, .008]], AF = (a: number, y: number) => .007 * smoothstep(.9, .55, y) * Math.cos(a * 9 + Math.sin(a * 3)) + .5 * f(a, y), AS = surface(A, AF);
    K.add('cloth', patch(AS, -2.35, 2.35, () => .97, k => .5 + .06 * Math.pow(Math.abs(k - .5) * 2, 4), .008, 46, 16), skirtW, (_x, y, _z, o) => o.set(teal).multiplyScalar(y < .535 ? .86 : 1));
    K.add('cloth', loft([[.985, .18, .16, .008], [.982, .2, .178, .008], [.935, .203, .18, .008], [.932, .18, .16, .008]], 8, 36), torsoW, '#33706a');
    K.add('cloth', patch(AS, -.42, .42, () => .79, k => .645 + .02 * (Math.abs(k - .5) * 2) ** 4, .018, 12, 8), skirtW, '#4a8f87');
    K.add('cloth', seam(AS, [[-.4, .772], [0, .772], [.4, .772]], .003, .02), skirtW, '#cfe0d6');
    for (const s of SIDES) { K.add('cloth', move(ball(.05, 10, 7), [s * .05, .96, -.185], [0, 0, s * -.35], [1.15, .7, .45]), torsoW, teal); K.add('cloth', lockCloth([[s * .01, .955, -.19], [s * .03, .86, -.225], [s * .05, .76, -.235]], .024, .008), torsoW, teal); }
    K.add('cloth', move(ball(.022, 8, 6), [0, .958, -.2]), torsoW, '#33706a');
  }
  if (n === 1) { // moça: vestido coral, cinto, colar
    const c = '#cf6650', D = dress(trunk({ waist: .152, open: .137, neckY: 1.342 }), .44, .33, 9, .012), S = surface(D.R, D.d);
    chestSkin(K); K.add('cloth', loft(D.R, 46, 64, D.d), skirtW, c); bareLegs(); SIDES.forEach((s, i) => { shoe(K, s, i, '#5b3a35', '#3d2724'); sleeve(K, 'skin', s, i, X, [.055, .046], 1, undefined, 0); sleeve(K, 'cloth', s, i, X, [.072, .066], .22, c, .006, .008); });
    K.add('trim', loft([[.965, .14, .13, .006], [.962, .166, .156, .006], [.925, .168, .158, .006], [.922, .14, .13, .006]], 8, 34), torsoW, '#8a5240'); { const g = cbox(.055, .05, .014, .006); K.add('trim', move(g, S(0, .943, .018)), torsoW, '#d9ac55'); }
    for (let i = 0; i < 25; i++) { const a = (i / 24 - .5) * 3.6; K.add('trim', move(ball(.0135, 6, 3), [Math.sin(a) * .098, 1.376 - .022 * Math.cos(a), .004 + Math.cos(a) * .1]), B.chest, '#f6ecdc', false); }
    K.add('cloth', seam(S, Array.from({ length: 13 }, (_, i) => [(i / 12 - .5) * 2 * PI, 1.33] as [number, number]), .007, .002, 26), torsoW, '#b95541');
  }
  if (n === 2) { // senhor: paletó, camisa, gravata-borboleta
    const navy = '#46587c', R = trunk({ waist: .19, hip: .2, belly: .022, hem: .7, open: .1, neckY: 1.375 }), f = folds(1.1), S = surface(R, f);
    K.add('cloth', loft(R, 40, 44, f), torsoW, navy);
    K.add('cloth', patch(S, -.34, .34, () => 1.365, k => 1.03 + .2 * Math.pow(Math.abs(k - .5) * 2, 1.6), .006, 14, 10), B.chest, '#f2ede2');
    K.add('cloth', loft([[1.41, .083, .083], [1.4, .088, .088], [1.35, .1, .108], [1.3, .1, .1]], 8, 24), B.chest, '#f2ede2');
    for (const s of SIDES) { // lapelas e gola da camisa
      K.add('cloth', grid(6, 10, (u, v) => { const y = mix(1.37, 1.02, v), a0 = mix(.36, .03, v), w = .36 * Math.sin(PI * clamp(v * .9 + .1, 0, 1)) + .05; return S(s * (a0 + w * u), y + .02 * u * (v < .4 ? 1 : 0), u === 0 || u === 1 ? .004 : .02); }, (u, v) => [u, v * 2], s < 0), torsoW, '#3b4b6c');
      K.add('cloth', grid(6, 5, (u, v) => { const a = s * (.1 + u * 1.5), y = 1.425 - v * (.07 + .025 * gauss(u, .4)); return [Math.sin(a) * (.092 + v * .034), y, .008 + Math.cos(a) * (.092 + v * .04)]; }, (u, v) => [u, v * .6], s < 0), B.chest, '#f7f2e8');
      const b = ball(1, 11, 8), p = b.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k); p.setY(k, p.getY(k) * (.42 + .58 * smoothstep(-.9, .7, x * s))); } K.add('cloth', move(b, [s * .05, 1.352, .15], [0, s * .3, 0], [.05, .042, .022]), B.chest, '#b5483c');
    }
    K.add('cloth', move(ball(.019, 8, 6), [0, 1.352, .163]), B.chest, '#9c3b31');
    button(S, 0, .965, .016, '#2a3247'); button(S, 0, .87, .016, '#2a3247'); K.add('cloth', seam(S, [[0, 1.02], [.015, .9], [.05, .72]], .004), torsoW, '#334160');
    K.add('cloth', patch(S, .42, .82, () => 1.17, () => 1.142, .012, 8, 3), B.chest, '#3b4b6c'); K.add('cloth', move(ball(.028, 8, 6), S(.62, 1.178, .01), [0, .6, .2], [1, .9, .4]), B.chest, '#f2ede2');
    SIDES.forEach((s, i) => { sleeve(K, 'cloth', s, i, X, [.077, .063], .9, navy, .0065); const y = SHOULDER - UP - FORE * .96, g = loft([[y + .05, .052, .052], [y + .01, .057, .057], [y, .055, .055], [y + .01, .04, .04]], 6, 18); g.translate(s * X, 0, 0); K.add('cloth', g, B.armF[i], '#f2ede2'); shoe(K, s, i, '#4b352b', '#2f221d'); });
    pants('#5a5552', [.112, .092, .08]);
  }
  if (n === 3) { // vovó: cardigã lilás, blusa creme, colar
    const lil = '#9a80b0', D = dress(trunk({ waist: .19, belly: .02, open: .095, neckY: 1.375 }), .34, .29, 7, .009); K.add('cloth', loft(D.R, 44, 54, D.d), skirtW, (_x, y, _z, o) => o.set(y > .93 ? '#f0e6d6' : '#6f6a86'));
    K.add('cloth', loft([[1.41, .082, .082], [1.4, .087, .087], [1.35, .1, .1], [1.3, .1, .1]], 8, 24), B.chest, '#f0e6d6');
    const R = trunk({ waist: .208, hip: .225, belly: .03, hem: .72, open: .1, neckY: 1.37 }).map(r => [r[0], r[1] + .01, r[2] + .01, r[3]]), f = folds(1.3), S = surface(R, f), rib = (a: number, y: number) => f(a, y) + .0022 * Math.cos(a * 46) + (y < .77 ? -.006 : 0);
    const SR = surface(R, rib);
    K.add('cloth', grid(46, 14, (u, v) => { const k = u * 2 - 1, y = mix(1.355, .72, v), open = mix(.62, .16, smoothstep(0, .42, v)); return SR(PI + k * (PI - open), y, 0); }, (u, v) => [u * 8, v * 5], false), torsoW, lil);
    for (const s of SIDES) K.add('cloth', tube(Array.from({ length: 11 }, (_, i) => { const v = i / 10, y = mix(1.36, .722, v); return S(s * mix(.62, .16, smoothstep(0, .42, v)), y, .004); }), .017, 16, 5), torsoW, '#846a9b');
    for (const y of [1.0, .9, .8]) button(S, .16, y, .015, '#f2e4c8');
    for (const s of SIDES) { K.add('cloth', patch(S, s * .5 - .2, s * .5 + .2, () => .89, () => .8, .014, 8, 6), torsoW, '#8d73a4'); K.add('cloth', grid(8, 6, (u, v) => { const a = s * (.06 + u * 1.7), w = .06 * Math.sqrt(Math.sin(clamp(u * .92 + .08, 0, 1) * PI) + .1); return [Math.sin(a) * (.09 + v * w), 1.41 - v * w * .62, .01 + Math.cos(a) * (.094 + v * w * 1.05)]; }, (u, v) => [u, v * .6], s < 0), B.chest, '#f7efe2'); }
    for (let i = 0; i < 21; i++) { const a = (i / 20 - .5) * 2.6; K.add('trim', move(ball(.0125, 6, 3), [Math.sin(a) * .13, 1.345 - .075 * Math.cos(a) + .03, .02 + Math.cos(a) * .135]), B.chest, '#f3e7da', false); }
    bareLegs(); SIDES.forEach((s, i) => { sleeve(K, 'cloth', s, i, X, [.08, .062], .9, lil, .007); const y = SHOULDER - UP - FORE * .86, g = loft([[y + .04, .055, .055], [y + .035, .064, .064], [y, .063, .063], [y - .012, .056, .056], [y, .04, .04]], 8, 24, a => .0025 * Math.cos(a * 12)); g.translate(s * X, 0, 0); K.add('cloth', g, B.armF[i], '#846a9b'); shoe(K, s, i, '#77606a', '#4a3a40'); });
  }
  if (n === 4) { // menino: camiseta listrada, bermuda, tênis
    const a1 = col('#dca63f'), a2 = col('#f3e7cc'), R = trunk({ waist: .185, hip: .218, hem: .73, open: .1, neckY: 1.37 }), f = folds(1.2);
    const stripe: Paint = (_x, y, _z, o) => o.copy(a1).lerp(a2, y < 1.22 ? smoothstep(-.12, .12, Math.cos((y - .78) * 2 * PI / .11) - .42) : 0);
    K.add('cloth', loft(R, 90, 38, f), torsoW, stripe);
    K.add('cloth', loft([[1.385, .088, .088, .002], [1.39, .1, .1, .004], [1.368, .112, .108, .004], [1.355, .1, .1, .002]], 8, 28), B.chest, '#c58d2c');
    SIDES.forEach((s, i) => { sleeve(K, 'skin', s, i, X, [.055, .047], 1, undefined, 0); sleeve(K, 'cloth', s, i, X, [.076, .074], .02, '#dca63f', .006); leg(K, 'skin', s, i, [.085, .066, .052], 1, undefined, 0); leg(K, 'cloth', s, i, [.112, .1, .08], KNEE + .015, '#4b8480', .006);
      const g = loft([[.2, .054, .054], [.19, .06, .06], [.12, .058, .058], [.08, .06, .06]], 6, 16); g.translate(s * LEGX, 0, 0); K.add('cloth', g, B.legL[i], '#f1ebdf'); shoe(K, s, i, '#e9e2d6', '#c9584a', true); });
    K.add('cloth', loft([[.93, .14, .12], [.84, .175, .14], [.76, .185, .152], [.7, .12, .11], [.68, .02, .02]], 10, 26), torsoW, '#4b8480');
  }
  if (n === 5) { // menina: vestido verde-água, gola redonda
    const c = '#4f948c', D = dress(trunk({ waist: .165, open: .1, neckY: 1.37 }), .48, .325, 10, .013), S = surface(D.R, D.d);
    K.add('cloth', loft(D.R, 62, 64, D.d), skirtW, (_x, y, _z, o) => o.set(y < .525 && y > .5 ? '#e6dcc8' : c)); bareLegs();
    for (const s of SIDES) K.add('cloth', grid(12, 6, (u, v) => { const a = s * (.05 + u * 2.6), w = .085 * Math.pow(Math.sin(clamp(u * .86 + .1, 0, 1) * PI), .45), y = 1.374 - v * w * .75, p = S(a, Math.min(y, 1.368), v === 1 ? .004 : .014); return p; }, (u, v) => [u, v * .6], s < 0), B.chest, '#f4ecdd');
    for (const y of [1.2, 1.11, 1.02]) button(S, 0, y, .014, '#f0e4cc');
    K.add('cloth', loft([[.955, .15, .135, .006], [.953, .178, .158, .006], [.92, .18, .16, .006], [.918, .15, .135, .006]], 8, 34), torsoW, '#3d7a73');
    SIDES.forEach((s, i) => { sleeve(K, 'skin', s, i, X, [.053, .045], 1, undefined, 0); sleeve(K, 'cloth', s, i, X, [.07, .058], .0, c, .006, .022); const g = loft([[.22, .05, .05], [.21, .057, .057], [.12, .055, .055], [.08, .056, .056]], 6, 16); g.translate(s * LEGX, 0, 0); K.add('cloth', g, B.legL[i], '#f4ecdd'); shoe(K, s, i, '#b9493a', '#7c2f27'); });
  }
}
/** Colo aparecendo no decote. */
const chestSkin = (K: Kit) => K.add('skin', loft([[1.39, .078, .078], [1.36, .1, .092], [1.33, .112, .1], [1.28, .1, .09]], 10, 28), B.chest);
/** Ponta de pano: tira achatada que alarga. */
const lockCloth = (p: V3[], w: number, h: number) => { const g = lock(p, w, h, { tip: .75, root: .45, seg: 10, axis: true, ridges: 4 }); g.deleteAttribute('color'); return g; };

function extras(K: Kit, L: Look, n: number, put: <T extends THREE.BufferGeometry>(g: T) => T) {
  // orelhas
  for (const s of SIDES) {
    const g = ball(1, 11, 8), a = g.attributes.position; for (let k = 0; k < a.count; k++) { const x = a.getX(k) * s, y = a.getY(k), z = a.getZ(k), d = Math.hypot(y + .05, z - .1); a.setXYZ(k, (x > 0 ? x * (1 - 1.1 * gauss(d, .5)) : x) * s, y * (1 + .1 * y), z * (y < 0 ? 1 + .3 * y : 1)); }
    move(g, [s * .283, -.05, -.02], [0, s * -.35, s * -.12], [.03, .066, .046]); weldNormals(g);
    K.add('skin', put(g), B.head, (x, y, z, c) => { const d = Math.hypot((y - headY(L) + .05 * L.head) / .045, (z - .015 + .015 * L.head) / .03), k = .32 * gauss(d, .8) * (Math.abs(x) > .28 * L.head ? 1 : 0); c.setRGB(1, 1 - k, 1 - k); });
  }
  if (n === 1) for (const s of SIDES) K.add('trim', put(move(ball(.024, 10, 7), [s * .298, -.135, -.005])), B.head, '#dba83e');
  if (n === 3) { // óculos redondos
    const z = Math.max(faceAt(L, EYE[0], EYE[1], .05)[2], faceAt(L, 0, -.05, .015)[2]);
    for (const s of SIDES) { const t = new THREE.TorusGeometry(.084, .0075, 5, 22); K.add('trim', put(move(t, [s * .112, EYE[1] - .008, z - .006], [0, s * .16, 0])), B.head, '#8d4f57'); K.add('trim', put(tube([[s * .193, EYE[1] + .012, z - .02], [s * .27, EYE[1] + .014, z - .11], [s * .3, EYE[1], 0]], .0045, 8, 4)), B.head, '#8d4f57'); }
    K.add('trim', put(tube([[-.03, EYE[1] + .003, z], [0, EYE[1] + .015, z + .006], [.03, EYE[1] + .003, z]], .007, 6, 5)), B.head, '#8d4f57');
  }
  if (n === 0) { // chapéu de tecido: faixa e copa franzida, um pouco caída
    const bd: Ring[] = [[.375, .24, .25, -.03], [.38, .292, .3, -.03], [.3, .305, .315, -.025], [.205, .318, .328, -.02], [.195, .312, .322, -.02], [.2, .28, .29, -.02]];
    const tilt = (g: THREE.BufferGeometry) => put(move(g, [0, 0, 0], [-.12, 0, -.03]));
    K.add('cloth', tilt(loft(bd, 14, 58, a => .003 * fbm(a * 3 + 9, 1, 1, 2))), B.head, '#efe7d9');
    const top: Ring[] = [[.7, .002, .002, -.05], [.7, .13, .13, -.045], [.665, .27, .27, -.04], [.585, .355, .355, -.035], [.5, .365, .365, -.03], [.425, .325, .33, -.03], [.375, .287, .295, -.03], [.35, .27, .28, -.03]];
    const g = loft(top, 42, 116, (a, y) => { const k = smoothstep(.69, .4, y), p = Math.cos(a * 15 + 1.4 * Math.sin(a * 2)); return .013 * k * p + .06 * (fbm(Math.sin(a) * 1.7 + 6, y * 3.2, Math.cos(a) * 1.7 + 6, 3) - .5) * smoothstep(.36, .5, y); });
    paint(g, (x, y, z, _n, o) => { const a = Math.atan2(x, z), p = Math.cos(a * 15 + 1.4 * Math.sin(a * 2)); o.set('#f7f1e6').multiplyScalar(1 - .13 * smoothstep(.2, -1, p) * smoothstep(.66, .42, y)); });
    K.add('cloth', tilt(g), B.head);
  }
}
const headY = (L: Look) => NECK + .335 * L.head;

// ---- montagem ----
interface Parts { body: Partial<Record<MatKey, THREE.BufferGeometry>>; shade: THREE.BufferGeometry[]; faces: ReturnType<typeof faces>; tongue: ReturnType<typeof tongueGeo>; eyes: THREE.Matrix4[] }
/** altura da sobrancelha no rosto */
const BROW = .078;
const parts = (n: number) => memo('pessoa' + n, (): Parts => {
  const L = LOOK[n], K = new Kit(), m = new THREE.Matrix4().compose(new THREE.Vector3(0, headY(L), .015), new THREE.Quaternion(), new THREE.Vector3().setScalar(L.head)), put = <T extends THREE.BufferGeometry>(g: T): T => { g.applyMatrix4(m); return g; };
  clothes(K, L, n); hair(K, L, put); extras(K, L, n, put);
  // cabeça: entra na malha da pele, com as deformações na mesma escala
  const h = put(headGeo(L)); for (const a of h.morphAttributes.position!) for (let i = 0; i < a.array.length; i++) a.array[i] *= L.head; K.add('skin', h, B.head);
  // sobrancelhas: na malha do cabelo, cada uma no seu osso
  const hc = col(L.hair), bc = n === 3 ? col('#b9b2b2') : n === 5 ? col('#a87a3c') : hc.clone().multiplyScalar(.8), bk = new THREE.Color(bc.r / hc.r, bc.g / hc.g, bc.b / hc.b);
  SIDES.forEach((s, i) => { const y = BROW, w = L.style === 'short' ? .017 : L.style === 'curly' ? .014 : .0125, g = tube([[-.05, -.006], [-.02, .008], [.015, .01], [.052, -.008]].map(p => faceAt(L, s * EYE[0] + s * p[0], y + p[1], .005)), t => w * mix(1, .45, t) * Math.sqrt(Math.sin(clamp(t, .04, .97) * PI)) + .002, 12, 6); K.add('hair', put(paint(g, (_x, _y, _z, _n, o) => o.copy(bk))), B.brow[i], undefined, false); });
  const eyes = SIDES.map(s => { const p = faceAt(L, s * EYE[0], EYE[1]), h = .01, dx = (faceAt(L, s * EYE[0] + h, EYE[1])[2] - faceAt(L, s * EYE[0] - h, EYE[1])[2]) / (2 * h); return new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2] - .004), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.atan(dx) * .8, 0)), new THREE.Vector3(.063 * L.eyeSize, .074 * L.eyeSize, .029)); });
  return { body: K.merge(), shade: K.shade, faces: faces(L), tongue: tongueGeo(L), eyes };
});
const mats = {
  skin: (c: string) => memo('pm:skin' + c, () => { const m = mat.skin(c).clone(); m.vertexColors = true; return m; }),
  hair: (c: string) => memo('pm:hair' + c, () => { const m = mat.hair(c).clone(); m.vertexColors = true; m.roughness = .62; return m; }),
  cloth: () => memo('pm:cloth', () => { const m = mat.cloth('#ffffff', 1).clone(); m.vertexColors = true; m.sheen = .25; m.normalScale.set(.4, .4); return m; }),
  trim: () => memo('pm:trim', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45, normalMap: bumps.soft(), normalScale: new THREE.Vector2(.1, .1) })),
  face: () => memo('pm:face', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 })),
};
/** Gira o par de olhos ou de pálpebras no shader (antes da escala achatada do olho, por isso a luz continua certa). `a` = ângulos, um uniform por pessoa. */
function spin(m: THREE.MeshPhysicalMaterial, a: THREE.Vector2, lid: boolean) {
  const rot = (v: string) => lid ? `{ float q = mix(uA.x, uA.y, lid), s = sin(q), c = cos(q); ${v}.yz = vec2(c * ${v}.y - s * ${v}.z, s * ${v}.y + c * ${v}.z); }`
    : `{ float s = sin(uA.y), c = cos(uA.y); ${v}.xz = vec2(c * ${v}.x + s * ${v}.z, c * ${v}.z - s * ${v}.x); s = sin(uA.x); c = cos(uA.x); ${v}.yz = vec2(c * ${v}.y - s * ${v}.z, s * ${v}.y + c * ${v}.z); }`;
  m.customProgramCacheKey = () => 'gira' + lid;
  m.onBeforeCompile = s => { s.uniforms.uA = { value: a }; s.vertexShader = (lid ? 'attribute float lid;' : '') + 'uniform vec2 uA;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + rot('objectNormal')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + rot('transformed')); };
  return m;
}
const eyeMat = (c: string, a: THREE.Vector2) => { const t = eyeTex(c); return spin(new THREE.MeshPhysicalMaterial({ map: t, roughness: .28, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .12, clearcoat: .6, clearcoatRoughness: .1 }), a, false); };
const eyeGeo = () => memo('pg:eye', () => { const g = ball(1, 20, 12), p = g.attributes.position, u = g.attributes.uv; tidy(g, (a, b, c) => Math.max(p.getZ(a), p.getZ(b), p.getZ(c)) > -.35); /* a parte de trás fica dentro da cabeça */ for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * .5 + .5, p.getY(i) * .5 + .5); g.userData.shared = true; return g; });
/** pálpebras de cima (lid = 0, com os cílios) e de baixo (lid = 1) numa peça só */
const lidGeo = () => memo('pg:lid', () => { const l = [lids(true), plain(lids(false))].map((g, k) => { g.setAttribute('lid', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1)); return tidy(g); }), g = mergeGeometries(l)!; g.userData.shared = true; return g; });

/** Pose de um braço. x é para fora do corpo; posição do punho relativa ao ombro (ou absoluta em y, se `abs`). */
interface Arm { p: V3; f: V3; n: V3; pole: V3; curl: number; abs?: boolean }
const A = (p: V3, f: V3, n: V3, pole: V3, curl: number, abs = false): Arm => ({ p, f, n, pole, curl, abs });
const IDLE = A([.105, -.445, .05], [.02, -1, .12], [-1, 0, -.25], [.45, 0, -1], .45), REST = A([-.05, TABLE + .042, .42], [-.62, -.06, .78], [0, -1, 0], [.9, -.3, -.3], .2, true), UPA = A([.27, .345, .08], [.26, 1, .02], [-.12, 0, 1], [1, .1, -.25], .02);
/** [mão direita (-x), mão esquerda (+x)] */
const ARMS: Record<Pose, [Arm, Arm]> = {
  idle: [IDLE, IDLE], table: [REST, REST], yay: [UPA, UPA],
  wave: [IDLE, A([.33, .2, .16], [.16, 1, .05], [0, 0, 1], [.8, -.8, -.1], .02)],
  carry: [0, 1].map(() => A([.055, -.235, .32], [-.3, .02, .95], [-.55, .83, 0], [.7, -.5, -.5], .28)) as [Arm, Arm],
  note: [A([-.03, -.035, .33], [-.75, -.4, .4], [-.3, -.5, -.7], [.9, -.5, -.2], .75), A([-.03, -.225, .28], [-.6, .3, .6], [-.3, .75, -.5], [.8, -.6, -.2], .5)],
  proud: [0, 1].map(() => A([.055, -.315, .05], [-.35, -.35, .85], [-.95, -.1, -.35], [1, .1, -.45], .3)) as [Arm, Arm],
  no: [0, 1].map(() => A([.03, -.04, .3], [-.08, 1, .15], [0, -.1, 1], [.8, -.8, -.2], .04)) as [Arm, Arm],
  // beijinho: a mão vai à boca e depois solta o beijo para a frente
  kiss: [A([-.125, .235, .345], [-.32, .95, -.12], [-.1, .1, -1], [.8, -.7, .1], .12), IDLE], blow: [A([-.0, .13, .42], [-.12, .3, 1], [0, 1, -.3], [.8, -.7, 0], .06), IDLE],
  eat: [A([-.1, .2, .33], [-.7, .35, .3], [-.35, -.2, -.9], [.8, -.7, .1], .8), REST],
  // segura a casquinha: a mão passa pela frente, com a palma para o corpo
  lick: [A([0, -.05, .33], [-1, .1, .12], [-.15, 0, -1], [.9, -.75, -.1], .75), REST],
  // segura o copo pelo lado de fora: a mão não tapa o suco
  sip: [A([0, -.05, .33], [-.3, .12, 1], [-1, 0, -.2], [1, -.7, -.1], .5), REST],
};
const LID = { ok: [44, -56], yay: [30, 30], yuck: [0, 0], chew: [38, -42] } as Record<Face, [number, number]>;
const v = () => new THREE.Vector3(), qn = () => new THREE.Quaternion();
const _a = v(), _b = v(), _c = v(), _d = v(), _x = v(), _y = v(), _z = v(), _q = qn(), _q2 = qn(), _m = new THREE.Matrix4();
/** rotação cujos eixos são x e y (z sai do produto) */
const basis = (x: THREE.Vector3, y: THREE.Vector3, o: THREE.Quaternion) => { _x.copy(x).addScaledVector(y, -x.dot(y)).normalize(); _z.crossVectors(_x, y); return o.setFromRotationMatrix(_m.makeBasis(_x, y, _z)); };

/** Malha de sombra da pessoa (a geometria é dividida entre as cópias). */
const memoCaster = (n: number, l: THREE.BufferGeometry[]) => { const g = memo('pg:sombra' + n, () => { const q = mergeGeometries(l)!; q.userData.shared = true; return q; }); return shadowOnly(new THREE.SkinnedMesh(g)); };

/** garfada de macarrão: garfo maior, e a que distância da ponta a mão o segura */
const BIG = 1.9, GRIP = .25;
export function makePerson(i: number): Person {
  const n = ((i % PEOPLE) + PEOPLE) % PEOPLE, L = LOOK[n], P = parts(n), X = shoulderX(L), obj = new THREE.Group(), root = new THREE.Group(); root.scale.setScalar(L.size); obj.add(root);
  // esqueleto: em repouso nenhum osso tem rotação
  const bones = Array.from({ length: 23 }, () => new THREE.Bone()), rest: V3[] = []; const bone = (id: number, parent: number | null, p: V3) => { rest[id] = p; const q = parent === null ? [0, 0, 0] : rest[parent]; bones[id].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); (parent === null ? root : bones[parent]).add(bones[id]); };
  bone(B.hips, null, [0, HIP, 0]); bone(B.chest, B.hips, [0, .98, 0]); bone(B.head, B.chest, [0, NECK, 0]);
  SIDES.forEach((s, k) => {
    bone(B.armU[k], B.chest, [s * X, SHOULDER, 0]); bone(B.armF[k], B.armU[k], [s * X, SHOULDER - UP, 0]); bone(B.hand[k], B.armF[k], [s * X, SHOULDER - UP - FORE, 0]); bone(B.fing[k], B.hand[k], [s * X, SHOULDER - UP - FORE - .088, 0]);
    bone(B.legU[k], B.hips, [s * LEGX, HIP, 0]); bone(B.legL[k], B.legU[k], [s * LEGX, KNEE, 0]); bone(B.foot[k], B.legL[k], [s * LEGX, ANKLE, 0]); bone(B.skirt[k], B.hips, [s * LEGX, HIP, 0]); bone(B.braid[k], B.head, [s * .287, headY(L) - .1, -.03]); bone(B.brow[k], B.head, [s * EYE[0] * L.head, headY(L) + BROW * L.head, .015]);
  });
  root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), sk = new THREE.Skeleton(bones, bones.map(b => _m.clone().multiplyMatrices(inv, b.matrixWorld).invert()));
  const body = (m: THREE.SkinnedMesh) => { m.bind(sk, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.15, 0), 1.65); m.matrixAutoUpdate = false; root.add(m); return m; }; // esfera fixa: fora da tela, ninguém é desenhado
  for (const k in P.body) { const key = k as MatKey, m = body(new THREE.SkinnedMesh(P.body[key]!, key === 'skin' ? mats.skin(L.skin) : key === 'hair' ? mats.hair(L.hair) : mats[key]())); m.receiveShadow = true; }
  body(memoCaster(n, P.shade)); const morph = (root.children.find(o => (o as THREE.Mesh).geometry === P.body.skin) as THREE.Mesh).morphTargetInfluences!;
  // rosto
  const face = new THREE.Group(); face.position.set(0, .335 * L.head, .015); face.scale.setScalar(L.head); bones[B.head].add(face);
  const small = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = face) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.userData.noShadow = true; to.add(o); return o; };
  const gaze = new THREE.Vector2(), lidA = new THREE.Vector2(), pair = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.InstancedMesh(g, m, 2); P.eyes.forEach((e, k) => o.setMatrixAt(k, e)); o.receiveShadow = true; o.userData.noShadow = true; o.matrixAutoUpdate = false; face.add(o); return o; };
  const balls = pair(eyeGeo(), eyeMat(L.eye, gaze)); pair(lidGeo(), spin(mats.skin(L.skin).clone(), lidA, true));
  const ff = {} as Record<Face, { mouth: THREE.Mesh; marks?: THREE.Mesh }>; for (const k in P.faces) { const f = P.faces[k as Face], mo = small(f.mouth, mats.face()); mo.position.y = MOUTH; ff[k as Face] = { mouth: mo, marks: f.marks && small(f.marks, mats.face()) }; }
  const tongue = small(P.tongue.g, mats.face()); tongue.position.set(...P.tongue.p);
  // objetos de mão
  const chest = bones[B.chest], sh = SHOULDER - .98, props = new THREE.Group(), pad = new THREE.Group(), pencil = new THREE.Group(), fork = new THREE.Group(); chest.add(props); props.add(pad, pencil, fork);
  const hold = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, cast = false) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false; to.add(o); };
  if (n === 0) {
    const G = memo('pg:bloco', () => {
      const c = (g: THREE.BufferGeometry, k: string) => plain(paint(g, (_x, _y, _z, _n, o) => { o.set(k); })), join = (l: THREE.BufferGeometry[]) => { const g = mergeGeometries(l.map(q => tidy(plain(q))))!; g.userData.shared = true; return g; };
      return {
        pad: join([c(move(cbox(.2, .27, .014, .006), [0, 0, .008]), '#d9a441'), c(move(cbox(.184, .245, .022, .004), [0, -.004, -.01]), '#fbf5e6')]),
        rings: join(Array.from({ length: 6 }, (_, k) => move(new THREE.TorusGeometry(.013, .003, 4, 9), [(k - 2.5) * .03, .132, -.003], [0, PI / 2, 0]))),
        pencil: join([c(new THREE.CylinderGeometry(.014, .014, .22, 8).translate(0, .11, 0), '#c9513f'), c(move(new THREE.ConeGeometry(.014, .036, 8), [0, -.018, 0], [PI, 0, 0]), '#e8c79a'), c(ball(.0155, 8, 6).translate(0, .222, 0), '#e8a39a')]),
      };
    }), m = memo('pm:bloco', () => { const q = mat.paint('#ffffff').clone(); q.vertexColors = true; return q; });
    pad.position.set(.04, sh - .135, .445); pad.rotation.set(-.62, .12, .06); hold(G.pad, m, pad, true); hold(G.rings, mat.steel(), pad); pencil.rotation.set(-.12, 0, .5); hold(G.pencil, m, pencil);
  }
  const fg = memo('garfo', () => { const l = [new THREE.CapsuleGeometry(.0075, .13, 2, 6), move(cbox(.036, .024, .009, .003), [0, .08, 0]), ...[-.0135, -.0045, .0045, .0135].map(x => move(new THREE.CapsuleGeometry(.003, .034, 2, 5), [x, .11, 0]))].map(plain), g = mergeGeometries(l)!; g.userData.shared = true; return g; });
  const fm = new THREE.Mesh(fg, mat.steel()); fork.add(fm); fm.position.y = .05;
  /** boca, no espaço do peito */
  const mouthAt = new THREE.Vector3(0, NECK - .98 + (.335 + MOUTH) * L.head, .015 + .31 * L.head); let bite = 0;
  const carry = new THREE.Object3D(); carry.position.set(0, sh - .19, .5); chest.add(carry); const cup = new THREE.Object3D(), lick = { near: 0, reach: .5 }, sip = { from: v(), near: 0, tip: new THREE.Vector3(0, .5, 0), r: .12 }; chest.add(cup); let nearK = 0, reachK = .5;

  // ---- animação ----
  const ph = n * 1.71 + Math.random() * 2, st = { walk: 0, sit: 0, step: 0, note: 0, eat: 0, up: 50, low: -58, puff: 0, cheek: 0, jaw: 0, by: 0, br: 0, pop: 1, yaw: 0, pitch: 0, roll: 0, lean: 0, gx: 0, gy: 0, hop: 0, sway: 0, scoot: 0, sip: 0 };
  const arms = SIDES.map(() => ({ p: v(), f: v(), n: v(), pole: v(), curl: .4 })); let shown: Face | '' = '', first = true, big = false, delta = 0;
  const K = (r: number) => first ? 1 : 1 - Math.exp(-delta * r), go = (k: keyof typeof st, to: number, r = 9) => { st[k] += (to - st[k]) * K(r); };
  const p: Person = {
    obj, pose: 'idle', walking: false, sitting: false, face: 'ok', carry, hold: cup, lick, sip,
    update(dt, t) {
      delta = dt; const T = t + ph, pose = p.pose, fc = p.face, D = pose === 'eat' ? p.dine : undefined;
      go('walk', p.walking && !p.sitting ? 1 : 0, 10); go('sit', p.sitting ? 1 : 0, 7); go('note', pose === 'note' ? 1 : 0, 10); go('eat', pose === 'eat' ? 1 : 0, 12); go('hop', pose === 'yay' && !p.sitting ? 1 : 0, 8);
      const w = st.walk, sit = st.sit; if (w > .01) st.step += dt * 10.5; else st.step = 0; const s1 = Math.sin(st.step), c2 = Math.abs(Math.cos(st.step));
      // tronco
      const seat = (SEAT + .085) / L.size - HIP, bounce = pose === 'yay' ? Math.abs(Math.sin(T * 6.5)) : 0;
      const hips = bones[B.hips]; hips.position.y = HIP + sit * seat + w * (c2 * .035 - .02) + st.hop * bounce * .09 + sit * (pose === 'yay' ? bounce * .02 : 0) - (1 - sit) * .004 * (1 + Math.sin(T * 1.9));
      go('sip', pose === 'sip' ? 1 : 0, 6); go('scoot', D || pose === 'sip' ? .13 : 0, 8); hips.position.z = st.scoot; hips.rotation.set(0, w * s1 * -.1, w * s1 * .035 + (1 - w) * (1 - sit) * Math.sin(T * .7) * .012);
      const br = Math.sin(T * 1.9); go('lean', pose === 'proud' ? -.07 : pose === 'note' ? .05 : pose === 'carry' ? -.03 : pose === 'no' ? -.05 : D ? D.lean : pose === 'eat' ? .06 : pose === 'blow' ? .09  : pose === 'lick' ? .07 * nearK : pose === 'sip' ? mix(.34, -.02, sip.near) : 0, D ? 13 : 7);
      chest.rotation.set(st.lean + w * .05 + br * .006, w * s1 * .16, -hips.rotation.z * 1.3); chest.scale.set(1 + br * .006, 1 + br * .004, 1 + br * .014);
      // cabeça
      const drift = Math.sin(T * .53) + .5 * Math.sin(T * 1.13 + 1);
      go('yaw', pose === 'no' ? Math.sin(T * 8) * .34 : fc === 'yuck' ? Math.sin(T * 7) * .12 + .1 : pose === 'wave' ? -.05 : drift * .06 * (1 - w), 16); go('pitch', pose === 'note' ? .2 : fc === 'yuck' ? .08 : pose === 'yay' || fc === 'yay' ? -.1 : pose === 'proud' ? -.08 : fc === 'chew' ? .05 + Math.sin(T * 9) * .018 : Math.sin(T * .8) * .02, 9);
      go('roll', pose === 'wave' ? .09 : fc === 'yuck' ? -.07 : pose === 'yay' ? Math.sin(T * 6.5) * .07 : Math.sin(T * .61) * .03, 9);
      const hb = bones[B.head]; hb.rotation.set(st.pitch - st.lean * .7, st.yaw - w * s1 * .1, st.roll - w * s1 * .02);
      go('sway', (st.yaw + w * s1 * .16 + st.roll) * .8, 6); for (let k = 0; k < 2; k++) bones[B.braid[k]].rotation.set(-hb.rotation.x * .8 - w * .1 + st.hop * bounce * -.15, 0, -st.sway * 1.1 + (k ? 1 : -1) * (st.hop * bounce * .28 + w * c2 * .06) + .012 * Math.sin(T * 1.4 + k));
      // pernas
      for (let k = 0; k < 2; k++) {
        const s = SIDES[k], g = s * s1, air = st.hop * bounce * .5, a = w * -g * .52, kn = w * (.12 + .75 * Math.max(0, Math.cos(st.step) * -s)) + air * .5;
        const th = mix(a - air * .25, -1.45, sit), kk = mix(kn, 1.35 + .08 * Math.sin(T * 1.2 + k * 2) * (L.size < .95 ? 2 : 0), sit); bones[B.legU[k]].rotation.set(th, 0, s * (.02 + .06 * sit)); bones[B.legL[k]].rotation.x = kk; bones[B.foot[k]].rotation.x = -(th + kk) * .75 + air * .5;
        bones[B.skirt[k]].rotation.set(mix(a * .55, -1.4, sit), 0, s * .02); bones[B.skirt[k]].scale.set(1, 1, mix(1, .42, sit));
      }
      // braços: alvo da pose, suavizado, e depois a conta do cotovelo
      chest.updateMatrix(); hips.updateMatrix(); const bodyY = hips.position.y - HIP;
      if (D) { // ponta do garfo: do lugar pedido até a boca
        face.updateWorldMatrix(true, false); face.localToWorld(D.lips.set(0, MOUTH - .012, .3)); _a.set(0, .1, -1).transformDirection(face.matrixWorld); D.tip.copy(D.at).lerp(_b.copy(D.lips).addScaledVector(_a, D.deep), D.mouth); D.lips.addScaledVector(_a, -.012);
      }
      for (let k = 0; k < 2; k++) {
        const s = SIDES[k], g = ARMS[pose][k], q = arms[k], r = K(D && !k ? 30 : pose === 'sip' && !k ? 7 + 25 * st.sip : pose === 'eat' ? 14 : 9), wh = pose === 'wave' && k === 1, tk = Math.sin(T * 7.5);
        _a.set(g.p[0], g.p[1], g.p[2]); let fx = g.f[0], fy = g.f[1], fz = g.f[2], cu = g.curl;
        if (g.abs) _a.y = (TABLE + .042) / L.size - SHOULDER - bodyY; // mão na altura do tampo
        if (wh) { _a.x += tk * .05; fx += tk * .42; }
        if (pose === 'yay') { _a.x += Math.sin(T * 13 + k) * .03; _a.y -= .03 * (1 - bounce); fx += Math.sin(T * 13 + k) * .15; }
        if (pose === 'idle') { const f = -s1 * s * w; _a.z += f * -.2 + w * .05; _a.y += w * (.05 + .06 * Math.max(0, -f)); fz += -f * .5; cu += w * .25; _a.y += .004 * br; }
        if (pose === 'no') { const m = Math.sin(T * 8 + k * PI); _a.x += m * .055; fx += m * .25; }
        if (pose === 'note' && k === 0) { _a.x += Math.sin(T * 13) * .016; _a.y += Math.sin(T * 17) * .009; }
        if (D && k) { _a.x += .17; _a.z = .36; fx = -.3; } // a outra mão segura a mesa, ao lado do prato
        if (D && !k) { bite = D.mouth; fy = mix(-.3, fy, bite); fz = mix(.75, fz, bite); chest.worldToLocal(_a.copy(D.tip)).addScaledVector(D.dir, -GRIP / L.size); _a.x = -_a.x - X; _a.y -= sh; _a.addScaledVector(_c.set(fx, fy, fz).normalize(), -.095); }
        else if (pose === 'eat' && k === 0) { const m = smoothstep(-.35, .35, Math.sin(T * 2.6)); bite += (m - bite) * r; _a.copy(mouthAt).add(_b.set(-.115, -.135, .05)); _a.x = -_a.x - X; _a.y -= sh; _a.addScaledVector(_c.set(g.f[0], g.f[1], g.f[2]).normalize(), -.09); _a.lerp(_b.set(-.06, (TABLE + .13) / L.size - SHOULDER - bodyY, .42), 1 - m); fy = mix(-.35, fy, m); fz = mix(.75, fz, m); }
        if (pose === 'lick' && k === 0) { // a boca encontra o alto do que sobrou: a mão sobe conforme a casquinha diminui
          nearK += (lick.near - nearK) * K(11); reachK += (lick.reach / L.size - reachK) * K(11);
          _d.set(mix(.16, .36, nearK), 1, mix(.1, .06, nearK)).normalize(); cup.quaternion.setFromUnitVectors(_b.set(0, 1, 0), _d);
          _a.copy(mouthAt).add(_b.set(mix(-.25, -.05, nearK), mix(-.09, -.02, nearK), mix(.16, .08, nearK))).addScaledVector(_d, -reachK).addScaledVector(_b.set(-g.f[0], g.f[1], g.f[2]).normalize(), -.085).addScaledVector(_b.set(-g.n[0], g.n[1], g.n[2]).normalize(), -.05); _a.x = -_a.x - X; _a.y -= sh;
        }
        if (pose === 'sip' && k === 0) { // do lugar do copo na mesa até a ponta do canudo encontrar a boca; o copo só inclina um pouquinho
          chest.updateWorldMatrix(true, false); face.updateWorldMatrix(true, false); face.localToWorld(_d.set(0, MOUTH - .01, .31)); _q.setFromUnitVectors(_b.set(0, 1, 0), _c.set(.1 * sip.near, 1, -.14 * sip.near).normalize());
          _d.sub(_b.copy(sip.tip).applyQuaternion(_q)); _a.copy(sip.from).lerp(_d, sip.near); _a.y += Math.sin(sip.near * PI) * .07; chest.worldToLocal(_a); cup.quaternion.copy(chest.getWorldQuaternion(_q2).invert()).multiply(_q);
          _a.addScaledVector(_b.set(-g.f[0], g.f[1], g.f[2]).normalize(), -.085).addScaledVector(_b.set(-g.n[0], g.n[1], g.n[2]).normalize(), -sip.r / L.size); _a.x = -_a.x - X; _a.y -= sh;
        }
        _a.x *= s; q.p.lerp(_a, r); q.f.lerp(_a.set(fx * s, fy, fz).normalize(), r); q.n.lerp(_a.set(g.n[0] * s, g.n[1], g.n[2]).normalize(), r); q.pole.lerp(_a.set(g.pole[0] * s, g.pole[1], g.pole[2]).normalize(), r); q.curl += (cu - q.curl) * r;
        const len = clamp(q.p.length(), .12, UP + FORE - .004); _d.copy(q.p).normalize(); _c.crossVectors(_d, q.pole).normalize(); // eixo da dobra
        const ca = clamp((UP * UP + len * len - FORE * FORE) / (2 * UP * len), -1, 1), al = Math.acos(ca); _b.copy(_d).applyAxisAngle(_c, -al); // direção do braço de cima (para o lado do cotovelo)
        if (_b.dot(q.pole) < _a.copy(_d).applyAxisAngle(_c, al).dot(q.pole)) _b.copy(_a);
        basis(_c, _y.copy(_b).negate(), _q); bones[B.armU[k]].quaternion.copy(_q);
        _a.copy(_d).multiplyScalar(len).addScaledVector(_b, -UP).normalize(); basis(_c, _y.copy(_a).negate(), _q2); bones[B.armF[k]].quaternion.copy(_q.invert()).multiply(_q2);
        _y.copy(q.f).normalize().negate(); _a.copy(q.n).multiplyScalar(-s); basis(_a, _y, _q); bones[B.hand[k]].quaternion.copy(_q2.invert()).multiply(_q); bones[B.fing[k]].rotation.z = -s * q.curl * 1.7;
      }
      if (cup.children.length || pose === 'sip') cup.position.copy(arms[0].p).addScaledVector(arms[0].f, .085).addScaledVector(arms[0].n, pose === 'sip' ? sip.r / L.size : .05).add(_a.set(-X, sh, 0));
      if (st.note > .01) pencil.position.copy(arms[0].p).addScaledVector(arms[0].f, .105).add(_a.set(-X + .012, sh - .045, .035));
      pad.scale.setScalar(Math.max(.001, st.note)); pencil.scale.setScalar(Math.max(.001, st.note)); pad.visible = pencil.visible = st.note > .03 && n === 0; fork.scale.setScalar(Math.max(.001, st.eat)); fork.visible = st.eat > .03;
      if (fork.visible && D) { // da mão até a ponta: os dois sempre se encontram
        const q = arms[0]; _a.copy(q.p).setLength(clamp(q.p.length(), .12, UP + FORE - .004)).addScaledVector(q.f, .095).add(_b.set(-X, sh, 0)); chest.worldToLocal(_b.copy(D.tip)); _c.copy(_b).sub(_a).normalize(); D.aim.copy(_c).transformDirection(chest.matrixWorld);
        fork.scale.multiplyScalar(BIG / L.size); fork.quaternion.setFromUnitVectors(_y.set(0, 1, 0), _c); fork.position.copy(_b).addScaledVector(_c, -.18 * fork.scale.x); fm.rotation.y = D.spin;
      } else if (fork.visible) { fork.position.copy(arms[0].p).addScaledVector(arms[0].f, .095).add(_a.set(-X, sh, .02)); _b.set(.3, -.55, .75).normalize(); fork.quaternion.setFromUnitVectors(_y.set(0, 1, 0), _a.copy(mouthAt).sub(fork.position).normalize().lerp(_b, 1 - bite).normalize()); }
      // expressão
      if (fc !== shown) { for (const k in ff) { const on = k === fc; ff[k as Face].mouth.visible = on; const m = ff[k as Face].marks; if (m) m.visible = on; } tongue.visible = fc === 'yuck'; shown = fc; if (!first) st.pop = .35; }
      if (big !== (!!D && D.gape > .04)) { big = !big; ff[fc].mouth.visible = !big; ff.yay.mouth.visible = big || fc === 'yay'; }
      go('pop', 1, 16); const mo = ff[fc].mouth, ch = Math.sin(T * (D ? 13 : 9)) * (D ? D.chew : 1); if (big) ff.yay.mouth.scale.set(D!.wide, D!.gape, 1); mo.scale.set(mix(.8, 1, st.pop), st.pop, 1); mo.position.x = 0;
      if (fc === 'chew') { mo.scale.set(1 - .12 * ch, 1 + .35 * ch, 1); mo.position.x = Math.sin(T * 4.5) * .008; }
      tongue.scale.set(1, st.pop * (1 + .08 * Math.sin(T * 6)), 1); tongue.rotation.z = .1 * Math.sin(T * 5) - .08;
      go('puff', fc === 'chew' ? (.8 + .3 * ch) * (D ? D.chew : 1) : 0, 14); go('cheek', fc === 'yay' ? 1 : fc === 'yuck' ? .8 : fc === 'chew' ? .3 : 0, 14); go('jaw', D ? D.gape : fc === 'yay' ? 1 : 0, 18); morph[0] = st.puff; morph[1] = st.cheek; morph[2] = st.jaw;
      go('up', LID[fc][0], 22); go('low', LID[fc][1], 22); const bt = (T * .29) % 1, bl = fc === 'ok' || fc === 'chew' ? gauss((bt - .5) * 3.45, .07) + (Math.floor(T * .29) % 3 === 0 ? gauss((bt - .58) * 3.45, .06) : 0) : 0, k = clamp(bl * 1.15, 0, 1);
      const gz = Math.floor(T * .45), look = pose === 'note' || pose === 'proud' || fc !== 'ok' ? 0 : 1; go('gx', look * (((gz * 37) % 5) - 2) * .035, 14); go('gy', pose === 'note' ? .3 : look * (((gz * 23) % 3) - 1) * .03, 14);
      lidA.set(-mix(st.up, -20, k) * PI / 180, -mix(st.low, -20, k) * PI / 180); gaze.set(st.gy, st.gx); balls.visible = st.up - st.low > 4;
      go('by', fc === 'yay' ? .022 : fc === 'yuck' ? -.022 : fc === 'chew' ? .006 : 0, 14); go('br', fc === 'yuck' ? .42 : fc === 'yay' ? -.1 : 0, 14); const yk = fc === 'yuck';
      for (let j = 0; j < 2; j++) { const s = SIDES[j], o = bones[B.brow[j]]; o.position.set(s * (EYE[0] - (yk ? .004 : 0)) * L.head, (.335 + BROW + st.by) * L.head, .015 + (yk ? .006 * L.head : 0)); o.rotation.z = s * st.br; }
      first = false;
    },
  };
  p.update(0, 0); first = true; return p;
}
