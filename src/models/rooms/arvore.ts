import * as THREE from 'three';
import { contact, mat } from '../../core/materials';
import { ball, lathe, paint, tube, wobble } from '../../core/shapes';
import { colorTex, drawTex, hex, memo, mixRGB, normalTex, tileNoise, woodTex } from '../../core/textures';
import { fbm, mesh, mix, noise3, PI, rng, smoothstep } from '../../core/util';
import { coin, fuse } from '../leve';
import { box, Build, CHAIR_Z, floorSheet, HIGH, KX, M as K, quad, SEAT_H, sheet, SPAN, TABLE_H, TABLE_X, TABLE_Z, WALL, wood, type Geo, type R3 } from './kit';
import { roomKey, type Room } from './types';

/** A casa na árvore: um terraço no alto da floresta, com o tronco no canto, o galho das lanternas e a ponte de corda. */
const C = { red: '#d4553f', white: '#fbf3e0', rope: '#d9b981', gold: '#eeb744', orange: '#e5874a', bird: '#5aa7cf' };
const GREEN = ['#6fa548', '#88b950', '#a6ca5e', '#558d44', '#79ad4c'];
const key = (n: string) => roomKey('arvore', n);
/** Fundo da floresta, bem atrás, para a ponte ter para onde ir. O painel é quadrado. */
const BACK = -9.2, VX = -14, VY = -5, VS = 20;

const M = { ...K,
  floor: () => memo('arvore:floor', () => new THREE.MeshStandardMaterial({ ...woodTex(key('chao'), '#c2a07c', '#9c7854', 7, '#5f4734', 12), roughness: .78, normalScale: new THREE.Vector2(.6, .6) })),
  /** casca: sulcos ao longo de v; a cor (e o musgo) vem dos vértices */
  bark: () => memo('arvore:bark', () => {
    const f = (u: number, v: number) => { const w = tileNoise(u, v, 4, 5, 2) * .22, r = Math.abs(Math.sin((u + w) * PI * 7)), g = tileNoise(u, v * .5, 12, 2, 2); return smoothstep(.05, .5, r) * .75 + g * .35; };
    const a = hex('#8d684b'), b = hex('#d8b48c');
    const map = colorTex(key('casca'), 512, 512, (u, v) => mixRGB(a, b, smoothstep(.15, .95, f(u, v)) * .85 + noise3(u * 90, v * 30, 3) * .15));
    return new THREE.MeshStandardMaterial({ map, normalMap: normalTex(key('casca'), 512, 512, 3, f), normalScale: new THREE.Vector2(.7, .7), vertexColors: true, roughness: .92 });
  }),
  /** fatia de tronco: anéis claros e a casca na beirada */
  slice: () => memo('arvore:slice', () => {
    const a = hex('#ecd0a0'), b = hex('#d0a670'), k = hex('#c08e5a');
    const map = colorTex(key('fatia'), 512, 512, (u, v) => {
      const x = u * 2 - 1, y = v * 2 - 1, d = Math.hypot(x + .08, y - .05), t = Math.atan2(y, x), n = fbm(x * 2.2 + 9, y * 2.2 + 9, 1, 3), q = d + (n - .5) * .14;
      const ring = .5 + .5 * Math.sin(q * 62 + fbm(q * 9, 1, 1, 2) * 9), crack = smoothstep(.02, 0, Math.abs(Math.sin(t * 1.5 + 1.1 + (n - .5) * .5)) - .006) * smoothstep(.12, .3, d) * smoothstep(.62, .45, d);
      let c = mixRGB(a, b, ring * .55 + noise3(x * 90, y * 90, 2) * .12); c = mixRGB(c, k, smoothstep(.72, .98, Math.hypot(x, y)) * .5 + crack * .4 + smoothstep(.12, .02, d) * .35); return c;
    });
    return new THREE.MeshStandardMaterial({ map, roughness: .7 });
  }),
  /** telhinhas de madeira arredondadas, como escamas, com uma ou outra coberta de musgo */
  shingle: () => memo('arvore:shingle', () => {
    const N = 8, R = 8, r = rng(21), sh = Array.from({ length: 128 }, () => r());
    // de cima para baixo: vale a primeira telha que cobre o ponto
    const at = (u: number, v: number) => {
      const y = v * R; for (let j = Math.floor(y) + 1; ; j--) { const o = j & 1 ? .5 : 0, x = u * N + o, i = Math.floor(x), f = x - i - .5, low = y - j + 1, e = Math.sqrt(Math.max(0, .25 - f * f)) * 1.05; const d = low - (.55 - e) - .02; if (d > 0 || low > 1) return { id: ((i % N + N) % N) + ((j % R + R) % R) * N, d: Math.min(d, (.5 - Math.abs(f)) * (low > .5 ? 1 : 2)), f, low }; if (j < Math.floor(y) - 1) return { id: 0, d: .1, f, low }; }
    };
    const T = ['#d9b98a', '#e4c799', '#cfab79', '#dcc08f', '#b9bd7f', '#e8cfa4'].map(hex), D = hex('#a88460');
    const map = colorTex(key('telhinha'), 768, 768, (u, v) => { const q = at(u, v), s = sh[q.id], g = fbm(q.f * 9 + s * 40, v * 5, 2, 2), k = .93 + s * .1 + (g - .5) * .16; const c = T[Math.floor(sh[(q.id + 40) % 128] * 5.99)]; return mixRGB(D, [c[0] * k, c[1] * k, c[2] * k], smoothstep(-.01, .07, q.d) * (.82 + .18 * smoothstep(1.35, .9, q.low))); });
    const nm = normalTex(key('telhinha'), 512, 512, 2.4, (u, v) => { const q = at(u, v); return smoothstep(0, .09, q.d) * (1.1 - q.low * .35); });
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.7, .7), roughness: .85 });
  }),
  rope: () => mat.paint(C.rope, .95),
};

// ---- paisagem ----
/** Floresta vista de cima: copas em camadas, serra azulada, céu e, lá no alto, a copa da nossa árvore. */
const view = () => memo('arvore:view', () => {
  const map = drawTex(key('floresta'), 1024, 1024, (g, w, h) => {
    const U = w / VS, X = (x: number) => (x - VX) * U, Y = (y: number) => h - (y - VY) * U, r = rng(6), a2 = (k: number) => Math.round(k * 255).toString(16).padStart(2, '0');
    const blob = (x: number, y: number, q: number, c: string, a: number, sy = 1) => { g.save(); g.translate(x, y); g.scale(1, sy); const d = g.createRadialGradient(0, 0, 0, 0, 0, q); d.addColorStop(0, c + a2(a)); d.addColorStop(.6, c + a2(a * .8)); d.addColorStop(1, c + '00'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, q, 0, 7); g.fill(); g.restore(); };
    const s = g.createLinearGradient(0, Y(9), 0, Y(.6)); for (const [t, c] of [[0, '#74c0e6'], [.6, '#9ed8ee'], [.88, '#d3eee6'], [1, '#fdeec4']] as const) s.addColorStop(t, c); g.fillStyle = s; g.fillRect(0, 0, w, h);
    blob(X(-6.4), Y(1.6), 120, '#fff3c4', .85);
    for (const [x, y, q] of [[-8.6, 2.3, 22], [-3.2, 2.05, 20], [1.2, 2.4, 22], [-5.6, 4.6, 34], [.4, 5.4, 38]]) for (let k = 0; k < 7; k++) blob(X(x) + (k - 3) * q * .62, Y(y) - Math.sin(k / 6 * PI) * q * .5, q * (.7 + r() * .4), '#fffaf0', .95, .72);
    // serra em três tons
    const hill = (y: number, amp: number, f: number, o: number, top: string, low: string) => { const q = g.createLinearGradient(0, Y(y + amp), 0, Y(y - 1.2)); q.addColorStop(0, top); q.addColorStop(1, low); g.fillStyle = q; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 90; i++) { const x = VX + i / 90 * VS; g.lineTo(X(x), Y(y + Math.sin(x * f + o) * amp + Math.sin(x * f * 2.7 + o * 2) * amp * .3)); } g.lineTo(w, h); g.fill(); };
    hill(1.15, .5, .62, 1.0, '#8fbfdc', '#c6e2de'); hill(.78, .34, .85, 3.4, '#74b0b8', '#b6dac4'); hill(.42, .2, 1.1, .4, '#74b088', '#aed49c');
    // uma copa: bola de lóbulos, escura embaixo e clara do lado do sol
    const tree = (x: number, y: number, q: number, t: readonly string[]) => {
      const n = 9, p = Array.from({ length: n }, (_, i) => { const a = i / n * PI * 2 + r() * .3; return [x + Math.cos(a) * q * .62, y + Math.sin(a) * q * .46, q * (.4 + r() * .1)]; });
      g.fillStyle = t[0]; for (const [a, b, c] of p) { g.beginPath(); g.arc(a, b + q * .1, c, 0, 7); g.fill(); }
      g.fillStyle = t[1]; g.beginPath(); g.ellipse(x, y, q * .8, q * .62, 0, 0, 7); g.fill(); for (const [a, b, c] of p) if (b < y + q * .25) { g.beginPath(); g.arc(a - q * .02, b - q * .03, c * .9, 0, 7); g.fill(); }
      for (let i = 0; i < 6; i++) blob(x - q * .2 + (r() - .5) * q * .9, y - q * .28 + (r() - .5) * q * .5, q * (.2 + r() * .14), t[2], .75, .8);
    };
    const P = [['#6fa487', '#8fc09a', '#b9dcb4'], ['#569165', '#7ab37a', '#aed796'], ['#427f4e', '#66a65c', '#a0cf78'], ['#357044', '#55974e', '#93c566'], ['#2c623d', '#478745', '#83b85a']];
    const X1 = [['#b98a3a', '#e0b352', '#f6d983'], ['#c27a68', '#e6a08c', '#f8cbb8'], ['#3f8579', '#64a898', '#9ad0be']]; // aqui e ali uma árvore florida
    for (let k = 0; k < 9; k++) {
      const y = .28 - k * .36 - k * k * .045, q = (.3 + k * .11) * U, n = Math.round(w / (q * 1.15)), p = P[Math.min(4, k >> 1)];
      for (let i = 0; i <= n; i++) tree((i + (k % 2) * .5 + (r() - .5) * .4) / n * w, Y(y + (r() - .5) * .16), q * (.85 + r() * .35), r() < .12 ? X1[Math.floor(r() * 3)] : p);
      if (k < 6) for (let i = 0; i < 7; i++) blob(r() * w, Y(y - .12), 90 + r() * 60, '#e4f3d4', .2 - k * .035, .2); // névoa entre as camadas
    }
    // copa por cima: só aparece com a tela em pé
    for (let i = 0; i < 1900; i++) {
      const x = r() * w, k = r(), y = Y(5.4 + k * 9.6), hole = noise3(x / 80, y / 80, 4); if (hole > .22 + k * 1.7) continue;
      const q = 15 + r() * 13, t = Math.floor(r() * 5); g.save(); g.translate(x, y); g.rotate(PI / 2 + (r() - .5) * 2.2); g.fillStyle = ['#4f8a42', '#659f48', '#7cb050', '#457b3e', '#94bd5c'][t];
      g.beginPath(); g.moveTo(-q, 0); g.quadraticCurveTo(-q * .1, -q * .85, q, 0); g.quadraticCurveTo(-q * .1, q * .85, -q, 0); g.fill(); g.strokeStyle = 'rgba(235,245,190,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-q, 0); g.lineTo(q * .7, 0); g.stroke(); g.restore();
    }
  });
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.12, 1.12, 1.06) });
});

// ---- folhas e galhos ----
/** Montador de folhagem: cada folha tem 8 triângulos e um vinco no meio. Tudo sai numa malha só. */
class Leaves {
  private p: number[] = []; private c: number[] = []; private s: number[] = []; private r = rng(17); private m = new THREE.Matrix4(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private k = new THREE.Color();
  /** a = para onde aponta a ponta (0 = para baixo, positivo = para a direita); tilt = quanto levanta para a câmera */
  one(x: number, y: number, z: number, L: number, a: number, tilt: number, color: string, turn = 0, wide = .62) {
    const T = [0, .3, .66, 1], W = [0, .46, .4, 0]; this.m.makeRotationFromEuler(this.e.set(-tilt, turn, a, 'ZYX')).setPosition(x, y, z);
    const at = (i: number, u: number) => { const t = T[i]; this.v.set(u * W[i] * L * wide, -t * L, (Math.abs(u) * .16 - t * t * .22) * L).applyMatrix4(this.m); this.p.push(this.v.x, this.v.y, this.v.z); this.k.set(color).multiplyScalar(.78 + t * .3 + (u ? .06 : 0) + (u > 0 ? .07 : 0)).toArray(this.c, this.c.length); this.s.push(.25 + t * .7); };
    const tri = (...l: number[]) => { for (let i = 0; i < 6; i += 2) at(l[i], l[i + 1]); };
    for (const u of [-1, 1]) { const f = (A: number[], B: number[], D: number[]) => u > 0 ? tri(...A, ...D, ...B) : tri(...A, ...B, ...D); f([0, 0], [1, u], [1, 0]); f([1, 0], [1, u], [2, u]); f([1, 0], [2, u], [2, 0]); f([2, 0], [2, u], [3, 0]); }
  }
  /** Tufo: n folhas em volta de um ponto, abertas em leque. */
  tuft(x: number, y: number, z: number, rx: number, ry: number, n: number, L = .42, tones = GREEN) {
    const r = this.r; for (let i = 0; i < n; i++) { const u = r() * 2 - 1, v = r() * 2 - 1, back = i < n * .35; this.one(x + u * rx, y + v * ry + .1, z + (back ? -.12 : r() * .22), L * (.8 + r() * .5), u * 1.0 + (r() - .5) * .9, .15 + r() * .6, back ? '#4d8340' : tones[Math.floor(r() * tones.length)], (r() - .5) * .7); }
  }
  /** Trepadeira: folhinhas alternadas ao longo do caminho. */
  vine(pts: R3[], n: number, L = .17, tones = GREEN) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))), q = new THREE.Vector3(), r = this.r;
    for (let i = 0; i < n; i++) { c.getPointAt((i + .5) / n, q); this.one(q.x, q.y, q.z + .03, L * (.8 + r() * .5), (i % 2 ? 1 : -1) * (.5 + r() * .7), .3 + r() * .4, tones[Math.floor(r() * tones.length)], 0, .8); }
  }
  done() {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(this.s, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(n * 2).fill(.5), 2));
    g.computeVertexNormals(); return g;
  }
}
/** Galho com casca pelo caminho dado; `moss` = quanto musgo por cima. */
function limb(pts: R3[], R: (t: number) => number, seg: number, rad: number, moss = 0, tone = '#c9a27c', bump = .06): Geo {
  const g = wobble(tube(pts, R, seg, rad), bump, 2.2, pts[0][0]), uv = g.attributes.uv, L = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))).getLength(), around = Math.max(1, Math.round(R(.5) * 2.6));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * around, uv.getX(i) * L / 1.9);
  const a = new THREE.Color(tone), m = new THREE.Color('#8fb04e'); return paint(g, (x, y, z, ny, o) => { o.copy(a).multiplyScalar(.9 + fbm(x * 2, y * 2, z * 2, 2) * .25); if (moss) o.lerp(m, moss * smoothstep(.45, .62, fbm(x * 1.7 + 5, y * 1.7, z * 1.7, 2) + ny * .16)); });
}

// ---- a árvore ----
const TX = -6.62, TZ = -3.35;
function tree(b: Build, lv: Leaves) {
  const bark = M.bark();
  // tronco que atravessa o piso e segue para cima
  b.add(bark, limb([[TX - .05, -.6, TZ], [TX, .5, TZ], [TX + .06, 2, TZ], [TX - .08, 4, TZ - .1], [TX - .5, 7, TZ - .3], [TX - .7, 13, TZ - .4]], t => .74 + .5 * Math.exp(-t * 26) - t * .22, 34, 20, .75, '#cfa680', .16));
  for (const [a, L, k] of [[.15, 1.15, .23], [-.5, 1.3, .26], [-1.15, 1.2, .24], [-2.0, 1.1, .22]]) { const x = Math.cos(a), z = -Math.sin(a); b.add(bark, limb([[TX + x * .58, 1.25, TZ + z * .58], [TX + x * .64, .7, TZ + z * .64], [TX + x * .84, .26, TZ + z * .84], [TX + x * L, .05, TZ + z * L], [TX + x * (L + .35), -.08, TZ + z * (L + .35)]], t => k * (.35 + 1.0 * Math.sin(Math.min(1, t * 1.7) * PI / 2)) * (1 - t * .55), 11, 9, .8)); }
  // galho das lanternas, de ponta a ponta, e outros que só aparecem com a tela em pé
  b.add(bark, limb([[TX + .2, 2.95, TZ], [-5.5, 3.6, -3.12], [-4.2, 3.98, -3.0], [-1.9, 4.05, -3.05], [.4, 3.95, -3.0], [1.6, 4.05, -3.05], [2.5, 4.2, -3.15]], t => .3 * (1 - t) ** .8 + .085, 34, 11, .85));
  b.add(bark, limb([[-2.6, 4.0, -3.02], [-2.1, 4.5, -3.0], [-1.0, 5.2, -3.1], [.6, 5.7, -3.2]], t => .13 - t * .07, 9, 7, .5)); b.add(bark, limb([[TX, 5.2, TZ], [-5.2, 6.4, -3.3], [-3.2, 7.3, -3.3], [-.6, 7.8, -3.4], [1.6, 8.6, -3.4]], t => .32 - t * .24, 16, 9, .7));
  b.add(bark, limb([[-.6, 4.0, -3.03], [-.2, 3.72, -2.95], [.12, 3.62, -2.85]], t => .07 - t * .04, 5, 6));
  // copa: beirada fofa no alto, mais cheia nos cantos
  const r = rng(5); for (let i = 0; i < 17; i++) { const x = -7.4 + i * .62, e = Math.abs(i - 9) / 9; lv.tuft(x, 4.42 - e * .16 + (r() - .5) * .16, -2.95 + (i % 2) * .12, .42, .26, 13, .42); }
  for (const [x, y, n] of [[-5.75, 3.95, 12], [2.35, 4.08, 12], [-7.5, 3.9, 10]]) lv.tuft(x, y, -2.75, .34, .22, n, .38);
  for (const [x, y] of [[-6.2, 5.6], [-4.2, 7.1], [-2.6, 7.6], [-1.0, 7.9], [.6, 8.2], [1.8, 8.7], [-.6, 5.5], [.6, 5.8], [-5.2, 6.4], [1.4, 5.3], [-3.6, 5.2]]) lv.tuft(x, y, -3.1, .75, .42, 20, .52);
}
/** Oco do tronco com a corujinha espiando. */
function owl(b: Build, x: number, y: number, z: number) {
  const e = (m: THREE.Material, px: number, py: number, pz: number, rx: number, ry: number, rz: number, a = 0, n = 14) => b.add(m, ball(1, n, 9), [x + px, y + py, z + pz], [0, .32, a], [rx, ry, rz]);
  b.mini = true; const ring = limb(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * PI * 2; return [Math.cos(a) * .3, Math.sin(a) * .37, 0]; }), () => .075, 22, 7, .3, '#b98f6a', .03); b.add(M.bark(), ring, [x, y, z], [0, .32, 0]);
  e(mat.paint('#4a3326', .95), 0, 0, -.05, .29, .36, .07);
  const br = mat.paint('#a8754c', .85), w = mat.paint('#f6e6c8', .85), q = (k: number, d: number): R3 => [k * Math.cos(.32) + d * Math.sin(.32), 0, d * Math.cos(.32) - k * Math.sin(.32)];
  const at = (m: THREE.Material, k: number, py: number, d: number, rx: number, ry: number, rz: number, a = 0, n = 12) => { const p = q(k, d); e(m, p[0], py, p[2], rx, ry, rz, a, n); };
  at(br, 0, -.08, .06, .2, .24, .13, 0, 16); at(w, 0, -.2, .13, .12, .13, .075); for (const s of [-1, 1]) { at(br, s * .13, .13, .07, .05, .1, .05, -s * .45, 8); at(w, s * .082, .0, .165, .09, .092, .035); at(mat.paint('#33261f', .3), s * .076, .0, .195, .046, .05, .02); at(mat.paint('#ffffff', .4), s * .076 - .016, .02, .212, .014, .014, .008, 0, 6); }
  at(mat.paint(C.gold), 0, -.055, .21, .028, .04, .03, 0, 7); b.mini = false;
}

// ---- terraço ----
/** Vão da ponte na grade. */
const GAP = [1.34, 2.5], L = -13;
function shell(b: Build, flat: Build) {
  const f = floorSheet(L, KX, WALL - .15, 34, 4.2); flat.add(M.floor(), f);
  flat.add(view(), new THREE.PlaneGeometry(VS, VS), [VX + VS / 2, VY + VS / 2, BACK]);
  flat.add(M.shingle(), sheet(KX, SPAN, 0, HIGH, 2.5), [0, 0, WALL]);
  // beirada do piso
  b.add(wood('escuro'), box(KX - L, .2, .1, .02), [(KX + L) / 2, -.1, WALL - .17]);
  // guarda-corpo de galhos: corrimão grosso, travessa e varinhas
  const bark = M.bark(), r = rng(9), z = WALL + .06, x0 = TX + .5; b.add(bark, limb([[x0, .98, z], [-4.6, 1.03, z], [-3, .99, z + .02], [-1.2, 1.04, z], [.2, .98, z], [GAP[0], 1.02, z]], () => .075, 26, 8, .35, '#e0bb92', .02)); b.add(bark, limb([[x0, .17, z], [-3, .2, z], [GAP[0], .17, z]], () => .05, 12, 6, 0, '#d6ae84', .015));
  for (let x = x0 + .25; x < GAP[0] - .15; x += .31) { const d = (r() - .5) * .1; b.add(bark, limb([[x - d, .14, z], [x + d * .6, .55, z + .02], [x + d, 1, z]], () => .03, 3, 5, 0, '#dcb68c', 0)); }
  for (const x of [-3.28, -.62, GAP[0], GAP[1]]) { const h = x > 0 ? 1.34 : 1.2; b.add(bark, limb([[x, -.05, z], [x + .02, .6, z + .01], [x, h, z]], t => .095 - t * .012, 5, 9, .5, '#d6ae84', .015)); b.add(M.slice(), topUV(coin(.088, .02, .006, 12, true), .1), [x, h - .005, z]); }
}
/** uv plano para o tampo de uma fatia de raio R. */
function topUV(g: Geo, R: number) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, .5 + p.getX(i) / R / 2, .5 + p.getZ(i) / R / 2); return g; }
/** Ponte de corda até a casinha da árvore vizinha. */
function bridge(b: Build, lv: Leaves) {
  b.mini = true; const n = 14, X = (t: number) => mix(1.92, 2.2, t), Z = (t: number) => mix(WALL - .28, -7.1, t), Y = (t: number) => -.03 - t * .75 - Math.sin(t * PI) * .28, w = [wood('claro'), wood('mel')];
  for (let i = 0; i < n; i++) { const t = (i + .5) / n; b.add(w[i % 3 ? 0 : 1], box(.98, .05, .2, .015), [X(t), Y(t), Z(t)], [Math.cos(t * PI) * .22, .1 + (i % 3 - 1) * .03, 0]); }
  for (const s of [-1, 1]) {
    const line = (y: number, sag: number) => Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [X(t) + s * .53, y - t * .75 - Math.sin(t * PI) * sag, Z(t) + (i ? 0 : .3)]; });
    b.add(M.rope(), tube(line(1.05, .42), .032, 14, 6)); b.add(M.rope(), tube(line(.0, .3), .028, 12, 5));
    for (let i = 1; i < 6; i++) { const t = i / 6; b.add(M.rope(), new THREE.CylinderGeometry(.018, .018, 1.05 - Math.sin(t * PI) * .12, 5, 1, true), [X(t) + s * .53, .52 - t * .75 - Math.sin(t * PI) * .36, Z(t)]); }
  }
  // árvore vizinha
  const hx = 2.2, hz = -7.95, y = -.78; b.add(M.bark(), limb([[hx + .25, -6, hz - .5], [hx + .25, 0, hz - .5], [hx + .2, 2.4, hz - .5], [hx, 5.2, hz - .6]], t => .46 - t * .14, 10, 10, .6)); b.add(wood('mel'), coin(1.12, .14, .03, 20, true), [hx, y - .14, hz]);
  b.add(mat.paint('#e9cf9c', .85), box(1.2, 1.0, .9, .03), [hx, y + .5, hz]); b.add(mat.paint(C.red, .85), new THREE.ConeGeometry(1.12, .85, 4, 1).rotateY(PI / 4).toNonIndexed(), [hx, y + 1.4, hz], [0, 0, 0], [1, 1, .82]);
  b.add(mat.paint('#7a5237', .8), box(.34, .62, .05, .02), [hx - .22, y + .31, hz + .46]); b.add(M.bulb(), coin(.15, .03, .005, 14, true), [hx + .28, y + .58, hz + .45], [PI / 2, 0, 0]); b.add(wood('mel'), new THREE.TorusGeometry(.16, .028, 5, 14), [hx + .28, y + .58, hz + .48]);
  for (const [x, q] of [[1.2, 1.15], [2.1, 1.75], [3.0, 1.2]]) lv.tuft(x, q, hz - .1, .5, .28, 18, .42); for (const [x, q] of [[1.2, 4.5], [2.4, 5.1], [3.3, 4.5], [2.0, 4.0]]) lv.tuft(x, q, hz - .1, .75, .5, 22, .62); b.mini = false;
}

// ---- móveis ----
/** Mesa em fatia de tronco, com a casca na borda e um toco de raízes. */
function tables(b: Build) {
  const edge = (x: number, z: number, s: number) => 1 + (noise3(x * 2.4 + s * 7 + 20, z * 2.4 + 20, 1) - .5) * .075;
  TABLE_X.forEach((x, i) => {
    const shape = (g: Geo) => { const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const a = p.getX(k), c = p.getZ(k), d = Math.hypot(a, c) || 1, q = edge(a / d, c / d, i); p.setX(k, a * q); p.setZ(k, c * q); } return g; };
    b.add(M.slice(), shape(topUV(coin(.815, .07, .016, 44, true), .84)), [x, TABLE_H - .07, TABLE_Z], [0, i * 1.9, 0]);
    const rim = shape(lathe([[.78, 0], [.835, .015], [.862, .06], [.85, .108], [.822, .118], [.8, .112]], 44)), uv = rim.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 6, uv.getY(k) * .12);
    const t = new THREE.Color('#a87f5c'); b.add(M.bark(), paint(rim, (a, _y, c, _n, o) => o.copy(t).multiplyScalar(.85 + noise3(a * 9, c * 9, 2) * .3)), [x, TABLE_H - .117, TABLE_Z], [0, i * 1.9, 0]);
    b.add(M.bark(), limb([[x, 0, TABLE_Z], [x + .02, .36, TABLE_Z], [x, .72, TABLE_Z]], q => .2 + .16 * Math.abs(q - .5) ** 1.6 * 3, 8, 13, .25, '#c9a07a', .03));
    for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2 + .3 + i, c = Math.cos(a), s = Math.sin(a); b.add(M.bark(), limb([[x + c * .14, .26, TABLE_Z + s * .14], [x + c * .3, .1, TABLE_Z + s * .3], [x + c * .5, .0, TABLE_Z + s * .5]], q => .1 - q * .055, 5, 6, .3, '#c9a07a', 0)); }
    // cogumelinhos num vasinho de casca: atrás e à direita, longe do prato e das mãos
    const v: R3 = [x + .6, TABLE_H, TABLE_Z - .34]; b.mini = true; b.add(M.bark(), limb([[v[0], v[1], v[2]], [v[0], v[1] + .05, v[2]], [v[0], v[1] + .09, v[2]]], () => .085, 2, 10, 0, '#b98d66', 0)); b.add(mat.leaf('#86ad4c'), ball(.082, 9, 5), [v[0], v[1] + .085, v[2]], [0, 0, 0], [1, .4, 1]);
    toadstool(b, [v[0] - .02, v[1] + .09, v[2] + .01], .3, [C.red, C.gold, C.orange][i], 10); toadstool(b, [v[0] + .055, v[1] + .08, v[2] + .035], .19, [C.red, C.gold, C.orange][i], 8); b.mini = false;
  });
}
/** Cogumelo de bolinhas; s = altura aproximada. */
function toadstool(b: Build, p: R3, s: number, color: string, n = 16) {
  b.add(mat.paint(C.white, .85), lathe([[.13, 0], [.15, .04], [.1, .22], [.095, .5], [.12, .62]], n), p, [0, 0, 0], [s, s, s]);
  b.add(mat.paint(color, .7), lathe([[.0, .56], [.36, .54], [.42, .58], [.4, .7], [.3, .86], [.16, .95], [0, .98]], n + 4), p, [0, 0, 0], [s, s, s]);
  for (const [a, h, q] of [[.3, .74, .07], [1.7, .7, .06], [2.6, .84, .055], [-.9, .72, .065], [4.0, .76, .06]]) { const R = .43 * Math.sqrt(Math.max(.05, 1 - ((h - .56) / .43) ** 2)); b.add(mat.paint(C.white, .8), ball(1, 7, 4), [p[0] + Math.sin(a) * R * s, p[1] + h * s, p[2] + Math.cos(a) * R * s], [0, a, 0], [q * s, q * s, q * s * .5]); }
}
/** Cadeira: toquinho com almofada de cogumelo e encosto de folha acolchoada. */
function chairs(b: Build) {
  const bark = M.bark(), tone = ['#8fb84f', '#ecb548', '#e58a4c'], rib = ['#dbe59a', '#fbe0a0', '#fbd0a2'];
  TABLE_X.forEach((x, i) => {
    const z = CHAIR_Z, T = SEAT_H;
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) b.add(bark, limb([[x + sx * .25, T - .1, z + sz * .22], [x + sx * .29, .22, z + sz * .27], [x + sx * .35, 0, z + sz * .32]], q => .05 - q * .012, 4, 7, 0, '#dab48a', 0));
    b.add(M.slice(), topUV(coin(.42, .07, .02, 24, true), .44), [x, T - .13, z]); b.add(mat.cloth(C.red, 4), lathe([[0, 0], [.35, 0], [.39, .03], [.35, .062], [0, .075]], 24), [x, T - .065, z]);
    b.mini = true; for (const [a, d] of [[.2, .2], [1.5, .25], [2.7, .2], [-1.1, .26], [-2.3, .22]]) b.add(mat.paint(C.white, .9), coin(.042, .012, .004, 9, true), [x + Math.sin(a) * d, T - .003, z + Math.cos(a) * d]); b.mini = false;
    // encosto: folha grossa com nervuras, presa em dois galhinhos
    const S = new THREE.Shape(); S.moveTo(0, -.06); S.bezierCurveTo(.42, .02, .5, .5, .3, .72); S.bezierCurveTo(.2, .85, .08, .9, 0, 1.0); S.bezierCurveTo(-.08, .9, -.2, .85, -.3, .72); S.bezierCurveTo(-.5, .5, -.42, .02, 0, -.06);
    const g = new THREE.ExtrudeGeometry(S, { depth: .03, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 2, curveSegments: 7 }), R: R3 = [-.17, 0, 0], p: R3 = [x, T + .02, z - .36];
    b.add(mat.cloth(tone[i], 4), g, p, R); b.mini = true; const m = mat.paint(rib[i], .9), at = (l: R3[]) => l.map(q => [q[0], q[1], .064]);
    b.add(m, tube(at([[0, 0], [0, .45], [0, .9]] as unknown as R3[]), q => .02 - q * .01, 4, 5), p, R); for (const s of [-1, 1]) for (const y of [.2, .42, .62]) b.add(m, tube(at([[0, y], [s * .13, y + .07], [s * (.27 - y * .1), y + .17]] as unknown as R3[]), q => .014 - q * .007, 3, 4), p, R); b.mini = false;
    for (const s of [-1, 1]) b.add(bark, limb([[x + s * .22, T - .12, z - .3], [x + s * .26, T + .3, z - .44], [x + s * .2, T + .62, z - .52]], q => .04 - q * .012, 5, 6, 0, '#dab48a', 0));
  });
}

// ---- o que se mexe ----
/** Junta as peças de um Build numa malha que se mexe. */
function mover(obj: THREE.Group, at: R3, f: (b: Build) => void) { const g = new THREE.Group(), q = new Build(); q.mini = true; f(q); q.done(g, false); g.position.set(at[0], at[1], at[2]); g.traverse(o => { o.userData.noShadow = true; }); g.userData.moves = true; obj.add(g); return g; }
/** Lanterna de bolota: a tampinha de casca e o miolo aceso. */
function acorn(b: Build, len: number) {
  b.add(M.rope(), new THREE.CylinderGeometry(.018, .018, len, 5, 1, true), [0, -len / 2, 0]);
  b.add(memo('arvore:acorn', () => new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.1, 1.02, .9) })), paint(lathe([[0, -.36], [.03, -.33], [.13, -.27], [.21, -.15], [.235, 0], [.22, .06]], 18), (_x, y, _z, _n, o) => { o.set('#f2a63e').lerp(new THREE.Color('#ffd27a'), smoothstep(-.34, -.02, y)); }), [0, -len - .2, 0]);
  b.add(mat.paint('#8a5f3f', .9), lathe([[.23, -.03], [.29, -.01], [.29, .05], [.265, .06], [.262, .1], [.22, .115], [.215, .15], [.14, .17], [.13, .2], [.04, .215], [.035, .3], [0, .3]], 18), [0, -len - .18, 0]);
}
/** Balanço de tábua com um passarinho azul. */
function swing(b: Build, H: number) {
  for (const s of [-1, 1]) b.add(M.rope(), new THREE.CylinderGeometry(.02, .02, H, 5, 1, true), [s * .36, -H / 2, 0]); b.add(mat.paint('#c08d58'), box(.95, .06, .3, .02), [0, -H, 0]);
  const c = mat.paint(C.bird, .85), y = -H + .03, e = (m: THREE.Material, px: number, py: number, pz: number, rx: number, ry: number, rz: number, a = 0) => b.add(m, ball(1, 12, 8), [px, y + py, pz], [0, 0, a], [rx, ry, rz]);
  e(c, 0, .16, 0, .17, .15, .14, .25); e(c, .11, .32, .02, .12, .115, .115); e(mat.paint('#f6d9a8', .85), .05, .13, .07, .12, .11, .09, .2); e(mat.paint('#3f86b3', .85), -.07, .18, .1, .12, .065, .04, .5); e(mat.paint('#3f86b3', .85), -.22, .15, 0, .13, .035, .06, -.35);
  e(mat.paint(C.orange), .225, .31, .03, .05, .024, .026, -.1); e(mat.paint('#33261f', .3), .15, .345, .12, .019, .022, .014); for (const s of [0, .06]) b.add(mat.paint(C.orange), new THREE.CylinderGeometry(.008, .008, .06, 4), [s, y + .02, .05]);
}
/** Casinha de passarinho pendurada no galho. */
function birdhouse(b: Build, x: number, y: number, z: number, wall: string, roof: string, rope = .5, s = 1) {
  const S = new THREE.Shape([[-.2, 0], [.2, 0], [.23, .34], [0, .56], [-.23, .34]].map(p => new THREE.Vector2(p[0] * s, p[1] * s))), g = new THREE.ExtrudeGeometry(S, { depth: .3 * s, bevelEnabled: false }).translate(0, 0, -.15 * s); b.add(mat.paint(wall, .8), g, [x, y, z]);
  for (const q of [-1, 1]) b.add(mat.paint(roof, .8), box(.44 * s, .05 * s, .44 * s, .015), [x + q * .15 * s, y + .47 * s, z], [0, 0, -q * .76]); b.mini = true;
  b.add(mat.paint('#4a3326'), coin(.075 * s, .012, .003, 16, true), [x, y + .3 * s, z + .15 * s], [PI / 2, 0, 0]); b.add(wood('claro'), new THREE.TorusGeometry(.08 * s, .014 * s, 5, 16), [x, y + .3 * s, z + .155 * s]); b.add(wood('mel'), new THREE.CylinderGeometry(.014, .014, .14 * s, 6), [x, y + .15 * s, z + .2 * s], [PI / 2, 0, 0]); b.add(wood('mel'), box(.5 * s, .04, .42 * s, .012), [x, y - .01, z]);
  b.add(M.rope(), new THREE.CylinderGeometry(.014, .014, rope, 5, 1, true), [x, y + .6 * s + rope / 2 - .03, z]); b.mini = false;
}
/** Bandeirolas de pano num barbante, de um ponto a outro. */
function bunting(b: Build, soft: Build, p0: R3, p1: R3, sag: number, n: number) {
  const at = (t: number): R3 => [mix(p0[0], p1[0], t), mix(p0[1], p1[1], t) - Math.sin(t * PI) * sag, mix(p0[2], p1[2], t)]; b.mini = true; b.add(M.rope(), tube(Array.from({ length: 9 }, (_, i) => at(i / 8)), .012, 20, 4)); b.mini = false;
  const tone = [C.red, '#f8e6bd', C.gold, '#5fa9b8', C.orange];
  for (let i = 0; i < n; i++) { const a = at((i + .18) / n), c = at((i + .82) / n), g = new THREE.BufferGeometry(), q = [a, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - .3, a[2] + .03], c]; g.setAttribute('position', new THREE.Float32BufferAttribute(q.flat() as number[], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, .5, 0, 1, 1], 2)); g.setIndex([0, 1, 2]); g.computeVertexNormals(); const k = new THREE.Color(tone[i % 5]); g.setAttribute('sway', new THREE.Float32BufferAttribute([0, .9, 0], 1)); paint(g, (_x, _y, _z, _n, o) => o.copy(k)); soft.add(M.leaf(), g); }
}
/** Sol coado pelas folhas: pingos de luz redondos no chão. */
const dapple = () => memo('arvore:dapple', () => {
  const map = drawTex(key('sol'), 512, 512, (g, w) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'lighter'; const r = rng(31);
    for (let i = 0; i < 95; i++) { const x = r() * w, y = r() * w, e = Math.min(x, w - x, y, w - y); if (e < 30 || noise3(x / 110, y / 110, 6) < .42) continue; const q = Math.min(e, 10 + r() * 24), k = .35 + r() * .5; g.save(); g.translate(x, y); g.rotate(.5); g.scale(1, .72); const d = g.createRadialGradient(0, 0, 0, 0, 0, q); d.addColorStop(0, `rgba(255,255,255,${k})`); d.addColorStop(.62, `rgba(255,255,255,${k * .9})`); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, q, 0, 7); g.fill(); g.restore(); }
  }, false);
  const m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1, .86, .5).multiplyScalar(1.5), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -3 }); m.userData.c = m.color.clone(); return m;
});

export const arvore: Room = {
  id: 'arvore', hearts: 30,
  sky: { bg: '#a9d9ea', sun: '#fff0c8', sunPower: 3.1, ambient: .78, bench: '#fff0dc' },
  look: {
    id: 'arvore', cabinet: '#7f8658', trim: '#f7eed8', fridge: '#e9a25e', tile: ['#dfe1b2', '#ecebca', '#d0d5a0', '#f7f1df'], floor: ['#f1e3c4', '#cdc9a0', '#c4ad86'],
    stone: ['#e6d3b4', '#d3bc98', '#f1e4cc', '#9a7c5c'], jars: ['#efe3cc', '#eeb744', '#d4553f', '#e5874a'],
  },
  build({ b, soft, flat, obj }) {
    const lv = new Leaves(); shell(b, flat); tree(b, lv); owl(b, TX + .3, 2.28, TZ + .74); bridge(b, lv); tables(b); chairs(b);
    toadstool(b, [-5.72, 0, -2.75], .62, C.red); toadstool(b, [-5.98, 0, -2.35], .4, C.red, 12); toadstool(b, [-5.42, 0, -2.98], .36, C.gold, 12);
    birdhouse(b, -.62, 2.95, -3.05, '#f6e3b4', C.red, .5); birdhouse(b, 3.42, 5.3, WALL + .3, '#8cc3cc', C.gold, 1.6, 1.3); bunting(b, soft, [KX + .1, 4.2, WALL + .25], [SPAN * .5, 4.35, WALL + .25], .35, 11);
    // trepadeira no corrimão, na coluna da cozinha e na parede de telhinhas
    lv.vine([[-5.2, 1.05, -3.44], [-4.4, 1.08, -3.42], [-3.6, 1.06, -3.42], [-2.9, 1.02, -3.42]], 15); lv.vine([[-1.2, 1.08, -3.42], [0, 1.02, -3.42], [1.2, 1.06, -3.42]], 13);
    lv.vine([[2.5, 4.3, -3.28], [2.68, 3.6, -3.24], [2.56, 2.9, -3.24], [2.68, 2.3, -3.26]], 17, .2);
    // folhas caídas no chão
    const r = rng(44), fall = [[-5.9, .6], [-3.3, .2], [-.4, 1.5], [1.5, -1.4], [-6.6, 2.4], [-2.4, 3.2], [.9, 3.6], [-4.7, 1.9]]; for (const [x, z] of fall) lv.one(x, .03, z, .2 + r() * .06, r() * 6, 1.45, [C.gold, C.orange, '#a6ca5e'][Math.floor(r() * 3)], 0, .8);
    const g = mesh(lv.done(), M.leaf()); g.castShadow = true; obj.add(g);
    const sh = (x: number, z: number, r: number, k: number) => { const c = contact(r, r, k); c.position.x = x; c.position.z = z; return c; };
    obj.add(fuse(TABLE_X.flatMap(x => [sh(x, TABLE_Z, .62, .3), sh(x, CHAIR_Z, .5, .3)])), fuse([sh(TX, TZ + .1, 1.25, .4), sh(-5.72, -2.75, .2, .4), sh(-5.98, -2.35, .13, .4)]));
    const sun = fuse([[-7.2, .1], [-2.6, .5], [-6, 5.6], [-1.6, 6]].map(([x, z]) => quad([x, .008, z + 4.4], [4.9, 0, 0], [0, 0, -4.9], dapple()))); obj.add(sun);
    sun.onBeforeRender = r => { const m = dapple(); m.color.copy(m.userData.c).multiplyScalar(r.getRenderTarget() ? 1 : .04); }; // na qualidade leve os pingos estourariam
    // o que se mexe: lanternas, balanço e borboleta
    const lamps = TABLE_X.map((x, i) => mover(obj, [x + [.1, 0, .05][i], 3.86, -2.88], q => acorn(q, [.34, .42, .34][i]))), sw = mover(obj, [-3.28, 4.0, -4.15], q => swing(q, 2.55));
    const wing = new THREE.ShapeGeometry(new THREE.Shape().moveTo(0, -.02).bezierCurveTo(.05, .14, .2, .2, .2, .1).bezierCurveTo(.2, .03, .12, .0, .1, 0).bezierCurveTo(.17, -.03, .15, -.15, .08, -.13).bezierCurveTo(.04, -.12, .01, -.06, 0, -.02) as THREE.Shape, 5), wm = memo('arvore:wing', () => new THREE.MeshStandardMaterial({ color: '#f39a4a', emissive: '#f39a4a', emissiveIntensity: .35, roughness: .8, side: THREE.DoubleSide }));
    const fly = new THREE.Group(), wl = new THREE.Mesh(wing, wm), wr = new THREE.Mesh(wing, wm); fly.add(wl, wr); fly.userData.moves = true; fly.traverse(o => { o.userData.noShadow = true; }); obj.add(fly);
    return t => {
      for (let i = 0; i < 3; i++) lamps[i].rotation.z = Math.sin(t * .9 + i * 1.7) * .05; sw.rotation.x = Math.sin(t * 1.1) * .09; sw.rotation.z = Math.sin(t * .55) * .02;
      const a = t * .23; fly.position.set(-.6 + Math.sin(a) * 1.5, 1.62 + Math.sin(t * .9) * .16 + Math.sin(a * 2.3) * .2, -3.25); fly.rotation.z = -.35 * Math.cos(a); const f = .25 + Math.abs(Math.sin(t * 5.5)) * .95; wr.rotation.y = -f; wl.rotation.y = PI + f;
    };
  },
};
