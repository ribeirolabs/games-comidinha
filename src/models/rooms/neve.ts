import * as THREE from 'three';
import { contact, mat } from '../../core/materials';
import { ball, capsule, lathe, paint, tube, wobble } from '../../core/shapes';
import { colorTex, drawTex, hex, memo, mixRGB, normalTex, tileNoise, woodTex } from '../../core/textures';
import { clamp, fbm, mesh, mix, PI, rng, smoothstep } from '../../core/util';
import { coin, fuse } from '../leve';
import { box, Build, CHAIR_Z, disk, floorSheet, grain, HIGH, KX, lightMat, M as K, quad, SEAT_H, sheet, SPAN, SUN, TABLE_H, TABLE_X, TABLE_Z, WALL, wood, type Geo, type R3 } from './kit';
import { roomKey, type Room } from './types';

/** O chalé da montanha: paredes de tronco, lareira acesa e neve caindo atrás das janelas. */
const key = (n: string) => roomKey('neve', n);
const C = { trim: '#f7efe1', red: '#b93a34', petrol: '#2d6b7c', cream: '#f3e8d2' };

/** Pedras arredondadas que repetem sem emenda: distância até a junta e número da pedra. */
const N = 5, pts = memo('neve:pts', () => { const r = rng(17); return Array.from({ length: N * N }, () => [.2 + r() * .6, .2 + r() * .6, r()]); });
function stoneAt(u: number, v: number) {
  const x = (u + (tileNoise(u, v, 6, 3, 2) - .5) * .05) * N, y = (v + (tileNoise(u, v, 6, 9, 2) - .5) * .05) * N, i0 = Math.floor(x), j0 = Math.floor(y); let a = 9, b = 9, id = 0;
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) { const k = ((j % N + N) % N) * N + (i % N + N) % N, p = pts[k], d = Math.hypot((x - i - p[0]) * .86, y - j - p[1]); if (d < a) { b = a; a = d; id = k; } else if (d < b) b = d; }
  return { e: b - a, s: pts[id][2] };
}
const M = { ...K,
  /** tábua larga e clara: a parede já é escura e quente */
  floor: () => memo('neve:floor', () => new THREE.MeshStandardMaterial({ ...woodTex(key('piso'), '#dcc09a', '#c4a27a', 7, '#94714f', 6), roughness: .7, normalScale: new THREE.Vector2(.5, .5) })),
  /** tronco: a mesma madeira do resto, em quatro tons */
  log: (i: number) => memo('neve:log' + i, () => { const m = wood('mel').clone(); m.color.set(['#f0d3b2', '#e6c5a1', '#f6dcbf', '#dfba94'][i]); return m; }),
  stone: () => memo('neve:stone', () => {
    const tones = ['#b9b3a9', '#cfc6b6', '#a3a5a6', '#c4b19a', '#d9d3c7', '#aeb6ba'].map(hex), G = hex('#8d8277');
    const map = colorTex(key('pedra'), 512, 512, (u, v) => { const { e, s } = stoneAt(u, v), k = .9 + tileNoise(u, v, 14, 5, 3) * .22, p = tones[Math.floor(s * 5.99)]; return mixRGB(G, [p[0] * k, p[1] * k, p[2] * k], smoothstep(.04, .13, e)); });
    const nm = normalTex(key('pedra'), 512, 512, 5, (u, v) => { const { e } = stoneAt(u, v); return Math.sqrt(clamp(e / .5, 0, 1)) * .9 + tileNoise(u, v, 14, 5, 3) * .12; });
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.8, .8), roughness: .92 });
  }),
  rug: () => memo('neve:rug', () => { // xadrez de lã: um quadro inteiro, repetido
    const R = hex('#4c7f90'), W = hex('#f0e4cc'), D = hex('#2f5c6e'), V = hex('#b8453a'), at = (u: number, a: number, b: number) => { const x = Math.abs(u - .5) * 2; return x > a && x < b ? 1 : 0; };
    const map = colorTex(key('xadrez'), 256, 256, (u, v, x, y) => { let p = mixRGB(R, D, (at(u, 0, .42) + at(v, 0, .42)) * .22); const l = at(u, .66, .75) + at(v, .66, .75); if (l) p = mixRGB(p, W, l > 1 ? .95 : .6); else if (at(u, .16, .22) + at(v, .16, .22)) p = mixRGB(p, V, .5); const k = .93 + ((x + y) >> 1) % 2 * .05 + tileNoise(u, v, 8, 4, 3) * .1; return [p[0] * k, p[1] * k, p[2] * k]; });
    const m = mat.cloth('#ffffff', 3).clone(); m.map = map; m.sheen = 0; return m;
  }),
  trim: () => mat.paint(C.trim, .7),
  snow: () => memo('neve:snow', () => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#cfe2f2', emissiveIntensity: .5, roughness: .95 })),
  lamp: () => memo('neve:lamp', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb55c').multiplyScalar(1.75) })),
  fire: () => memo('neve:fire', () => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.userData.t = { value: 0 };
    m.onBeforeCompile = s => { s.uniforms.uT = m.userData.t; s.vertexShader = 'attribute float sway;uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position;float q=position.x*5.+position.z*9.;transformed.y+=sway*(.07*sin(uT*4.1+q)+.05*sin(uT*6.7+q*2.));transformed.x+=sway*.05*sin(uT*3.3+q*1.7+position.y*4.);'); };
    return m;
  }),
};
/** Montanha nevada e pinheiros, em planos lavados. */
const outside = () => memo('neve:out', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.52, 1.56), map: drawTex(key('montanha'), 1024, 512, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of [[0, '#5fb0e6'], [.35, '#9ad0f0'], [.62, '#d6ecf6'], [1, '#e8f3fa']] as const) s.addColorStop(t, c); g.fillStyle = s; g.fillRect(0, 0, w, h);
  const r = rng(12), poly = (p: number[][], c: string | CanvasGradient) => { g.fillStyle = c; g.beginPath(); p.forEach(q => g.lineTo(q[0], q[1])); g.closePath(); g.fill(); };
  // cada pico: lado da luz, lado da sombra e a rocha azulada aparecendo embaixo da neve
  const peak = (x: number, y: number, W: number, far: number) => {
    const b = h * .62, H = b - y, lit = far ? '#e3eff8' : '#fbfdff', dark = far ? '#b7d2e6' : '#a9c8e0', rock = far ? '#9dbdd6' : '#7ea3c2';
    poly([[x - W, b], [x, y], [x + W, b]], lit); poly([[x, y], [x + W, b], [x + W * .1, b], [x - W * .1, y + H * .62], [x + W * .09, y + H * .36], [x - W * .03, y + H * .2]], dark);
    for (let i = 0; i < 7; i++) { const k = .34 + r() * .34, sx = x + (r() - .5) * 1.5 * W * k, sy = y + H * k, q = W * (.05 + r() * .06); if (Math.abs(sx - x) < W * k - q) poly([[sx, sy - q * 1.3], [sx + q * .7, sy + q], [sx + q * .1, sy + q * .5], [sx - q * .6, sy + q * 1.1]], rock); }
  };
  peak(70, 150, 170, 1); peak(420, 140, 180, 1); peak(765, 150, 170, 1); peak(985, 140, 170, 1);
  peak(255, 86, 190, 0); peak(600, 72, 205, 0); peak(890, 105, 160, 0);
  const hill = (y: number, a: number, f: number, o: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / w * f + o) * a); g.lineTo(w, h); g.fill(); };
  // pinheiro branco: camadas com neve em cima e verde-azulado embaixo
  const pine = (x: number, y: number, H: number, c: string, sn: string) => {
    g.fillStyle = '#7d6a5c'; g.fillRect(x - H * .03, y - H * .1, H * .06, H * .12);
    for (let i = 0; i < 4; i++) { const t = y - H * .08 - i * H * .21, q = H * (.29 - i * .055), z = H * .34; for (const [col, k, d] of [[c, 1, 0], [sn, .8, -.05]] as const) { g.fillStyle = col; g.beginPath(); g.moveTo(x, t - z); g.quadraticCurveTo(x + q * .35 * k, t - z * .4, x + q * k, t + d * H - (k < 1 ? H * .03 : 0)); g.quadraticCurveTo(x + q * .5, t - z * .12 + (k < 1 ? -H * .02 : H * .06), x, t + (k < 1 ? -H * .06 : H * .03)); g.quadraticCurveTo(x - q * .5, t - z * .12 + (k < 1 ? -H * .02 : H * .06), x - q * k, t + d * H - (k < 1 ? H * .03 : 0)); g.quadraticCurveTo(x - q * .35 * k, t - z * .4, x, t - z); g.fill(); } }
  };
  hill(212, 9, 11, 0, '#dcebf5'); for (let i = 0; i < 34; i++) pine(i * 31 + r() * 18, 220 + r() * 9, 30 + r() * 20, '#86aeb6', '#e6f1f6');
  hill(246, 9, 9, 2, '#eef6fb'); for (let i = 0; i < 15; i++) pine(i * 71 + r() * 34, 264 + r() * 14, 72 + r() * 34, '#3f8182', '#fafdff');
  hill(300, 8, 7, 1, '#ffffff');
}) }));

// ---- peças ----
const WIN = [-3.275, -.6], WW = 2.06, Y0 = 1.36, Y1 = 3.42, FX = -6.15, FW = 1.72, FD = .5;

/** Tronco deitado, meia-cana virada para a sala. */
function log(x0: number, x1: number, y: number, h: number) {
  const g = new THREE.CylinderGeometry(h / 2, h / 2, x1 - x0, 7, 1, true, 0, PI), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, o = y * 3.7 % 1;
  // meia-cana: eixo em x, barriga em +z
  for (let i = 0; i < p.count; i++) { const a = (1 - uv.getX(i)) * PI, X = mix(x0, x1, uv.getY(i)), c = Math.cos(a), s = Math.sin(a); p.setXYZ(i, X, y - c * h / 2, s * .13); n.setXYZ(i, 0, -c * .8, Math.max(.25, s)); uv.setXY(i, X / 3.4 + o, a / PI * .42 + o * 2.3); }
  return g as Geo;
}
function shell(b: Build, flat: Build) {
  const H = .4, back = mat.paint('#a87a52', .95), cut = WIN.map(x => [x - WW / 2 - .04, x + WW / 2 + .04]);
  for (let i = 0; i * H < HIGH; i++) {
    const y = (i + .5) * H, m = M.log((i * 7 + (i >> 2)) % 4), on = y > Y0 && y < Y1, xs = on ? [-SPAN, cut[0][0], cut[0][1], cut[1][0], cut[1][1], KX] : [-SPAN, KX];
    if (y > 2.7) xs[xs.length - 1] = SPAN;
    for (let k = 0; k < xs.length; k += 2) flat.add(m, log(xs[k], xs[k + 1], y, H), [0, 0, WALL]);
  }
  const s = new THREE.Shape([[-SPAN, 0], [SPAN, 0], [SPAN, HIGH], [-SPAN, HIGH]].map(p => new THREE.Vector2(p[0], p[1])));
  for (const [a, c] of cut) s.holes.push(new THREE.Path([[a, Y0], [a, Y1], [c, Y1], [c, Y0]].map(p => new THREE.Vector2(p[0], p[1]))));
  flat.add(back, new THREE.ShapeGeometry(s), [0, 0, WALL + .02]);
  flat.add(outside(), new THREE.PlaneGeometry(12, 6), [-2.1, 1.2, -4.8]);
  b.add(wood('escuro'), box(KX + SPAN, .2, .1, .02), [(KX - SPAN) / 2, .1, WALL + .15]);
  flat.add(M.floor(), floorSheet(-SPAN, KX, WALL, 34, 4.4));
}
function windowAt(b: Build, soft: Build, x: number) {
  const t = M.trim(), h = Y1 - Y0, cy = (Y0 + Y1) / 2, D = .36, zi = WALL + .12 - D / 2, zf = WALL - .1;
  for (const s of [-1, 1]) { b.add(t, box(.05, h, D, .005), [x + s * (WW / 2 + .02), cy, zi]); b.add(t, box(.15, h + .1, .08, .02), [x + s * (WW / 2 + .06), cy, WALL + .15]); }
  b.add(t, box(WW + .08, .05, D, .005), [x, Y1 + .02, zi]); b.add(t, box(WW + .38, .18, .1, .02), [x, Y1 + .09, WALL + .16]);
  b.add(t, box(WW + .42, .09, D + .16, .02), [x, Y0 - .045, zi + .1]);
  const bar = (w: number, hh: number, px: number, py: number, d = .06) => b.add(t, box(w, hh, d, .012), [x + px, py, zf]);
  for (const s of [-1, 1]) bar(.075, h, s * (WW / 2 - .037), cy);
  bar(WW, .08, 0, Y1 - .04); bar(WW, .1, 0, Y0 + .05); bar(.075, h, 0, cy, .075); bar(WW, .05, 0, Y0 + h * .66, .05);
  soft.add(M.glass(), new THREE.PlaneGeometry(WW, h), [x, cy, zf - .01]);
  // neve acumulada do lado de fora e nos cantinhos das travessas
  b.mini = true;
  for (const s of [-1, 1]) for (const [y, k] of [[Y0 + .1, 1], [Y0 + h * .66 + .025, .55]]) soft.add(M.snow(), wobble(ball(1, 14, 8), .05, 2, x + s + y), [x + s * WW * .25, y - .02, zf - .07], [0, 0, 0], [WW * .235, .13 * k, .09]);
  b.mini = false;
}

/** Lareira de pedra que sobe até o teto, com o trenó pendurado. */
function fireplace(b: Build, flat: Build) {
  const st = M.stone(), z = WALL + .1 + FD, S = 1.75, OW = .98, OH = .62, R = OW / 2, L = -FW / 2, by = .16;
  const uvs = (g: Geo) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / S, p.getY(i) / S); return g; };
  // frente com a boca em arco
  const s = new THREE.Shape([[L, 0], [-L, 0], [-L, 1.72], [L, 1.72]].map(p => new THREE.Vector2(p[0], p[1]))), o = new THREE.Path(); o.moveTo(-R, by); o.lineTo(-R, by + OH); o.absellipse(0, by + OH, R, .36, PI, 0, true, 0); o.lineTo(R, by); s.holes.push(o);
  b.add(st, uvs(new THREE.ShapeGeometry(s, 10)), [FX, 0, z]);
  for (const k of [-1, 1]) b.add(st, sheet(-FD / 2, FD / 2, 0, 1.72, S), [FX + k * FW / 2, 0, z - FD / 2], [0, k * PI / 2, 0]);
  // chaminé mais estreita, até o alto
  const CW = 1.36, cz = z - .14; b.add(st, sheet(-CW / 2, CW / 2, 1.7, HIGH, S), [FX, 0, cz]); for (const k of [-1, 1]) b.add(st, sheet(-.18, .18, 1.7, HIGH, S), [FX + k * CW / 2, 0, cz - .18], [0, k * PI / 2, 0]);
  // pedras do arco e a laje
  const tones = ['#c9c0b2', '#b3b0aa', '#d6cdbd', '#bba993'];
  for (let i = 0; i < 9; i++) { const a = PI * (i + .5) / 9, c = Math.cos(a), q = Math.sin(a); b.add(mat.clay(tones[i % 4]), box(.19, .23, .16, .045), [FX + c * (R + .1), by + OH + q * .46, z + .01], [0, 0, a - PI / 2]); }
  for (const k of [-1, 1]) for (let i = 0; i < 2; i++) b.add(mat.clay(tones[(i + (k > 0 ? 1 : 2)) % 4]), box(.22, .29, .16, .045), [FX + k * (R + .1), by + .16 + i * .31, z + .01]);
  b.add(mat.clay('#bdb5a8'), box(FW + .24, .15, FD + .42, .045), [FX, .075, z - FD / 2 + .2]);
  // consolo de madeira grossa
  b.add(wood('mel'), box(FW + .3, .17, FD + .2, .035), [FX, 1.76, z - FD / 2 + .08]); for (const k of [-1, 1]) b.add(wood('mel'), box(.14, .2, .2, .03), [FX + k * .76, 1.59, z + .08]);
  // fundo: escuro em cima, brasa embaixo
  const inner = memo('neve:inner', () => new THREE.MeshBasicMaterial({ vertexColors: true })), A = new THREE.Color('#2a1712'), B = new THREE.Color('#c2531c'), glow = (g: Geo) => paint(g, (_x, y, _z, _n, c) => { c.copy(B).lerp(A, clamp(y / .85, 0, 1) ** .6); });
  flat.add(inner, glow(new THREE.PlaneGeometry(1.2, 1.05, 1, 5).translate(0, .52, 0)), [FX, by, z - .4]); for (const k of [-1, 1]) flat.add(inner, glow(new THREE.PlaneGeometry(.42, 1.05, 1, 5).translate(0, .52, 0)), [FX + k * (R + .03), by, z - .2], [0, -k * PI / 2, 0]);
  // lenha
  const bark = mat.clay('#7b4f35'), end = mat.paint('#e0b988'), wl = (x: number, y: number, zz: number, L: number, r: number, rot: R3) => { b.add(bark, new THREE.CylinderGeometry(r, r, L, 9, 1, true).rotateZ(PI / 2), [x, y, zz], rot); for (const k of [-1, 1]) b.add(end, new THREE.CircleGeometry(r, 9).rotateY(k * PI / 2).translate(k * L / 2, 0, 0), [x, y, zz], rot); };
  wl(FX, by + .07, z - .12, .78, .07, [0, .08, 0]); wl(FX - .02, by + .07, z - .3, .74, .07, [0, -.06, 0]); wl(FX + .03, by + .19, z - .2, .66, .065, [0, -.25, .06]);
  // cesto de lenha ao lado
  const bx = FX - 1.42, bz = -3.02; b.add(mat.clay('#b98a55'), lathe([[0, 0], [.2, 0], [.235, .05], [.25, .3], [.27, .32], [.25, .34], [.225, .3]], 16), [bx, 0, bz]);
  [[-.09, .3, .05], [.09, .32, .04], [0, .42, -.02], [-.02, .3, -.1]].forEach((p, i) => { const r: R3 = [PI / 2 - .5, 0, (i - 1.5) * .12]; b.add(bark, new THREE.CylinderGeometry(.075, .075, .4, 9, 1, true), [bx + p[0], p[1], bz + p[2]], r); b.add(end, new THREE.CircleGeometry(.075, 9).rotateX(-PI / 2).translate(0, .2, 0), [bx + p[0], p[1], bz + p[2]], r); });
  // em cima do consolo: bule e canecas
  const my = 1.845, mz = z - .08; b.add(mat.enamel(C.petrol), lathe([[0, 0], [.13, 0], [.15, .03], [.14, .14], [.1, .22], [.085, .235], [.05, .26], [0, .265]], 18), [FX + .66, my, mz]); b.add(mat.enamel(C.petrol), tube([[.12, .06, 0], [.2, .12, 0], [.23, .21, 0]], q => mix(.03, .017, q), 6, 6), [FX + .66, my, mz]); b.add(mat.brass(), ball(.024, 7, 5), [FX + .66, my + .28, mz]);
  b.add(mat.enamel(C.petrol), tube([[-.11, .19, 0], [-.21, .19, 0], [-.21, .07, 0], [-.13, .05, 0]], .014, 8, 5), [FX + .66, my, mz]);
  [C.cream, C.red].forEach((c, i) => { const x = FX - .62 - i * .24; b.add(mat.enamel(c), lathe([[0, 0], [.07, 0], [.08, .015], [.08, .15], [.07, .15], [.065, .1], [0, .1]], 14), [x, my, mz]); b.add(mat.enamel(c), new THREE.TorusGeometry(.04, .012, 5, 9, PI), [x + .08, my + .08, mz], [0, 0, -PI / 2]); });
  sled(b, FX, 2.72, cz + .07);
}
/** Trenó de madeira em pé, com patins vermelhos. */
function sled(b: Build, x: number, y: number, z: number) {
  const red = mat.enamel(C.red), w = wood('claro');
  for (const s of [-1, 1]) b.add(red, tube([[0, -.72, 0], [0, .35, 0], [-s * .02, .58, .03], [-s * .08, .72, .11], [-s * .2, .74, .16]], .03, 14, 6), [x + s * .29, y, z]);
  for (let i = 0; i < 3; i++) b.add(w, box(.15, 1.08, .045, .02), [x + (i - 1) * .175, y - .12, z + .1]);
  for (const k of [-.5, .3]) b.add(red, box(.62, .08, .05, .015), [x, y + k, z + .055]);
}
/** Fogo: línguas chatas, uma na frente da outra; a ponta treme. */
function flames() {
  const parts: Geo[] = [], tongue = (x: number, z: number, h: number, w: number, c0: string, c1: string, lean: number) => {
    const g = new THREE.PlaneGeometry(1, 1, 6, 9), p = g.attributes.position, sw = new Float32Array(p.count), a = new THREE.Color(c0), e = new THREE.Color(c1);
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) + .5, q = w * (Math.sin(PI * Math.min(1, .22 + t * .78) ** .8) ** .8) * (1 - t * .25); sw[i] = t * t; p.setXYZ(i, x + p.getX(i) * q + lean * Math.sin(t * 3) * .3, .2 + t * h, z); }
    g.setAttribute('sway', new THREE.BufferAttribute(sw, 1)); let i = 0; parts.push(paint(g, (_x, _y, _z, _n, o) => { o.copy(a).lerp(e, sw[i++]); }));
  };
  tongue(-.24, -.02, .42, .3, '#ff9a2a', '#f2601c', -.12); tongue(.25, -.02, .46, .3, '#ff9a2a', '#f2601c', .12); tongue(0, -.04, .72, .46, '#ffa62e', '#ee561a', .1);
  tongue(-.15, .02, .3, .2, '#ffd257', '#ffab30', -.05); tongue(.17, .02, .3, .2, '#ffd257', '#ffab30', .05); tongue(.01, .03, .46, .29, '#ffe27a', '#ffb235', -.06); tongue(.01, .06, .24, .16, '#fff6cf', '#ffe58a', 0);
  const o = fuse(parts.map(g => mesh(g, M.fire()))); o.position.set(FX, .16, WALL + .1 + FD - .16); o.userData.noShadow = true; o.castShadow = false; o.frustumCulled = false; return o;
}

function tables(b: Build) {
  const top = wood('claro'), dark = wood('mel');
  TABLE_X.forEach((x, i) => {
    b.add(top, disk(i), [x, TABLE_H - .07, TABLE_Z], [0, .12 * (i - 1), 0]); b.add(dark, grain(coin(.76, .06, .015, 30, true), 0), [x, TABLE_H - .13, TABLE_Z]);
    // pé de tronco com quatro escoras
    b.add(M.log(1), grain(lathe([[0, 0], [.17, 0], [.165, .1], [.14, .3], [.15, .55], [.18, .64], [0, .64]], 14), 1), [x, .04, TABLE_Z]);
    for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2; b.add(dark, box(.5, .12, .13, .035), [x + Math.cos(a) * .3, .06, TABLE_Z - Math.sin(a) * .3], [0, a, 0]); }
    // vasinho com um raminho de pinheiro, atrás e à direita
    const v: R3 = [x + .62, TABLE_H, TABLE_Z - .32], g = mat.leaf('#3f7a56'); b.add(mat.ceramic([C.red, C.cream, C.petrol][i], .5), wobble(lathe([[0, 0], [.055, 0], [.075, .03], [.078, .08], [.05, .125], [.052, .145], [.042, .14], [.036, .11]], 14), .003, 9), v); b.mini = true;
    for (const [lx, H, n] of [[.05, .36, 9], [-.08, .27, 6]]) for (let k = 0; k <= n; k++) { // agulhas em volta do galho
      const t = k / n, px = lx * t, py = .13 + (H - .13) * t; if (k === n) { b.add(g, new THREE.ConeGeometry(.012, .1, 4), [v[0] + px, v[1] + py + .03, v[2]]); continue; }
      for (const s of [-1, 1]) b.add(g, new THREE.ConeGeometry(.012, .1 - t * .03, 4).translate(0, .05, 0), [v[0] + px, v[1] + py, v[2]], [k % 2 ? .5 : -.4, 0, s * -.95 - lx * 2]);
    }
    for (const [px, py] of [[.03, .17], [-.025, .185], [.0, .155]]) b.add(mat.paint('#c9352e', .5), ball(.022, 7, 5), [v[0] + px, v[1] + py, v[2] + .045]);
    b.mini = false;
  });
}
/** Cadeira de chalé: encosto de tábua arredondada, assento e encosto estofados de vermelho. */
function chairs(b: Build) {
  const w = wood('mel'), seat = wood('claro'), red = mat.cloth(C.red, 3);
  const shape = new THREE.Shape(); shape.moveTo(-.24, 0); shape.lineTo(-.33, .5); shape.quadraticCurveTo(-.33, .76, 0, .8); shape.quadraticCurveTo(.33, .76, .33, .5); shape.lineTo(.24, 0);
  const heart = new THREE.Path(); heart.moveTo(0, .47); heart.bezierCurveTo(-.16, .57, -.1, .7, 0, .63); heart.bezierCurveTo(.1, .7, .16, .57, 0, .47); shape.holes.push(heart);
  const pad = new THREE.Shape(); pad.moveTo(-.19, .1); pad.lineTo(-.255, .5); pad.quadraticCurveTo(-.25, .69, 0, .72); pad.quadraticCurveTo(.25, .69, .255, .5); pad.lineTo(.19, .1); pad.holes.push(heart);
  for (const x of TABLE_X) {
    const z = CHAIR_Z;
    b.add(seat, box(.78, .06, .74, .025, 0), [x, SEAT_H - .1, z]); b.add(red, wobble(ball(1, 18, 10), .02, 2, x), [x, SEAT_H - .055, z + .02], [0, 0, 0], [.37, .062, .35]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(w, tube([[sx * .28, SEAT_H - .11, sz * .26], [sx * .35, 0, sz * .34]], q => mix(.042, .03, q), 1, 7), [x, 0, z]);
    b.add(seat, grain(new THREE.ExtrudeGeometry(shape, { depth: .05, bevelEnabled: true, bevelSize: .014, bevelThickness: .012, bevelSegments: 1, curveSegments: 7 }), 1), [x, SEAT_H - .08, z - .36], [-.16, 0, 0]);
    // estofado do encosto, com o mesmo coração
    b.add(red, new THREE.ExtrudeGeometry(pad, { depth: .02, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 7 }), [x, SEAT_H - .08, z - .3], [-.16, 0, 0]);
  }
}
/** Dois esquis e os bastões, encostados no canto. */
function skis(b: Build) {
  const prof: R3[] = [[0, .02, .5], [0, .6, .365], [0, 1.2, .23], [0, 1.85, .085], [0, 2.14, .05], [0, 2.3, .13]];
  [[1.62, C.petrol, .05], [1.93, C.petrol, -.03]].forEach(([x, c, r]) => {
    const g = tube(prof, 1, 18, 4), p = g.attributes.position, cv = new THREE.CatmullRomCurve3(prof.map(q => new THREE.Vector3(q[0], q[1], q[2]))), o = new THREE.Vector3(), t = new THREE.Vector3();
    for (let i = 0; i <= 18; i++) { cv.getPointAt(i / 18, o); cv.getTangentAt(i / 18, t); const q = i / 18, w = .1 * Math.min(1, .55 + q * 3, .25 + (1 - q) * 7); for (let j = 0; j <= 4; j++) { const a = [-1, 1, 1, -1, -1][j], d = [1, 1, -1, -1, 1][j] * .022; p.setXYZ(i * 5 + j, a * w, o.y + t.z * -d, o.z + t.y * d); } }
    const q = g.toNonIndexed(); q.computeVertexNormals(); b.add(mat.enamel(c as string), q, [x as number, 0, WALL + .16], [0, 0, r as number]);
    b.add(mat.enamel(C.cream), box(.17, .1, .04, .012), [x as number - .05 * Math.sign(r as number), 1.35, WALL + .345], [-.22, 0, r as number]); b.add(mat.enamel(C.cream), box(.17, .1, .04, .012), [x as number - .055 * Math.sign(r as number), 1.52, WALL + .305], [-.22, 0, r as number]); b.add(mat.paint('#4a4642'), box(.15, .26, .08, .02), [x as number - .03 * Math.sign(r as number), .86, WALL + .46], [-.26, 0, r as number]);
  });
  for (const [x, dx] of [[1.38, .1], [2.22, -.08]]) {
    b.add(mat.paint(C.red, .5), tube([[x, .02, WALL + .5], [x + dx, 1.62, WALL + .17]], .017, 1, 6), [0, 0, 0]); b.add(mat.paint('#4a4642'), capsule(.03, .14, 8), [x + dx, 1.62, WALL + .17], [-.2, 0, 0]);
    b.add(mat.paint('#4a4642'), new THREE.TorusGeometry(.065, .012, 5, 12), [x + dx * .08, .15, WALL + .474], [PI / 2 - .2, 0, 0]);
  }
}
/** Varal de luzinhas em barrigas, de gancho em gancho. */
function lights(b: Build, soft: Build, obj: THREE.Group) {
  const wire = mat.paint('#4c4038'), z = WALL + .34, halo: THREE.Mesh[] = []; b.mini = true;
  const run = (xs: number[], y: number, sag: number, n: number) => xs.slice(1).forEach((x1, k) => {
    const x0 = xs[k], at = (t: number): R3 => [mix(x0, x1, t), y - sag * 4 * t * (1 - t), z]; b.add(wire, tube([0, .2, .4, .6, .8, 1].map(at), .012, 12, 4), [0, 0, 0]);
    b.add(wood('escuro'), capsule(.035, .16, 7), [x1, y, z - .08], [PI / 2, 0, 0]);
    for (let i = 0; i < n; i++) { const p = at((i + .5) / n); b.add(mat.brass(), coin(.026, .06, .01, 7, true), [p[0], p[1] - .075, z]); soft.add(M.lamp(), ball(.068, 9, 7), [p[0], p[1] - .125, z], [0, 0, 0], [1, 1.2, 1]); halo.push(quad([p[0] - .34, p[1] - .46, WALL + .15], [.68, 0, 0], [0, .68, 0], lightMat(.55, true))); }
  });
  run([-5.35, -1.94, 2.5], 4.0, .16, 8); run([-5.35, -1.42, 2.5], 7.1, .45, 8); b.mini = false; obj.add(fuse(halo));
}
/** Tesoura do telhado: só aparece com a tela em pé. */
function truss(b: Build) {
  const w = wood('mel'), z = WALL + .2, L = -5.35, R = KX - .1, m = (L + R) / 2, y = 4.5, H = 4.6, W = (R - L) / 2, a = Math.atan2(H, W), len = Math.hypot(H, W);
  b.add(w, box(R - L, .3, .2, .03), [m, y, z]); b.add(w, box(.26, H, .18, .03), [m, y + H / 2, z]);
  for (const s of [-1, 1]) { b.add(w, box(len + .1, .3, .22, .03), [m + s * W / 2, y + H / 2, z + .01], [0, 0, -s * a]); b.add(w, box(2.67, .2, .16, .03), [m + s * .945, y + 1.45, z - .01], [0, 0, s * PI / 4]); }
}
/** Neve caindo entre a janela e a paisagem: um só desenho, o movimento é na placa de vídeo. */
function snowfall() {
  const n = 150, r = rng(5), p = new Float32Array(n * 3), s = new Float32Array(n), g = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) { p[i * 3] = mix(-5.4, 1.4, r()); p[i * 3 + 1] = r() * 4; p[i * 3 + 2] = mix(-4.7, -3.95, r()); s[i] = r(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('ph', new THREE.BufferAttribute(s, 1));
  const m = memo('neve:flakes', () => new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, h: { value: 700 } }, transparent: true, depthWrite: false,
    vertexShader: 'attribute float ph;uniform float t,h;void main(){vec3 p=position;p.y=.2+mod(p.y-t*(.22+ph*.2),4.);p.x+=sin(t*.5+ph*40.)*.12;vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=max(2.,(.045+ph*.05)*h*.5*projectionMatrix[1][1]/-v.z);}',
    fragmentShader: 'void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.5),.95*(1.-smoothstep(.45,1.,d)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.userData.noShadow = o.userData.moves = true;
  o.onBeforeRender = q => { m.uniforms.h.value = q.getRenderTarget()?.height ?? q.domElement.height; }; return { o, m };
}

export const neve: Room = {
  id: 'neve', hearts: 18,
  sky: { bg: '#ecd9b8', sun: '#ffe6c8', sunPower: 3, ambient: .78, bench: '#ffeedb' },
  look: {
    id: 'neve', cabinet: '#9a3836', trim: C.trim, fridge: '#8fbccb', tile: ['#cfdfe8', '#e6eff4', '#b4cddb', '#f6f3ec'], floor: ['#f1e8d6', '#a9bfcc', '#c6bcab'],
    stone: ['#dfd3c0', '#cdbda6', '#efe6d6', '#8f7d6a'], jars: ['#eee3cf', '#e2ac4c', '#c44a3e', '#4b8b9c'],
  },
  build({ b, soft, flat, obj }) {
    shell(b, flat); WIN.forEach(x => windowAt(b, soft, x)); fireplace(b, flat); tables(b); chairs(b); skis(b); lights(b, soft, obj); truss(b);
    // tapete de lã
    const x0 = -5.75, x1 = 1.95, z0 = -2.62, z1 = .72, S = 1.54; b.mini = true; soft.add(M.rug(), floorSheet(x0, x1, z0, z1, S), [0, .014, 0]);
    for (const x of [x0, x1]) b.add(mat.cloth('#f0e2c8', 3), box(.1, .018, z1 - z0, .006), [x, .012, (z0 + z1) / 2]); b.mini = false;
    // sombras de contato
    const sh = (x: number, z: number, r: number, k: number, y = .02) => { const c = contact(r, r, k); c.position.set(x, y, z); return c; };
    obj.add(fuse([...TABLE_X.flatMap(x => [sh(x, TABLE_Z, .66, .3), sh(x, CHAIR_Z, .52, .3)]), sh(FX - 1.42, -3.02, .36, .3, .006), sh(1.8, -3.1, .6, .3, .006)]));
    // sol no chão, na mesma direção da casinha
    const kx = -SUN[0] / SUN[1], kz = -SUN[2] / SUN[1];
    obj.add(fuse([-6.4, -3.2, 0].map(x => quad([x, .02, .85], [0, 0, 1.5], [kx * 2.7, 0, kz * 2.7], lightMat(.9)))));
    // clarão do fogo na laje e no chão; número só deste material, porque a cor dele muda
    const lm = lightMat(.913, true), base = (lm.userData.c as THREE.Color).setRGB(1.1, .5, .16).clone(); obj.add(quad([FX - 1.5, .022, WALL + .5], [3, 0, 0], [0, 0, 2.6], lm));
    const f = flames(), w = snowfall(), fm = M.fire(); obj.add(f, w.o);
    return t => { fm.userData.t.value = t; w.m.uniforms.t.value = t; lm.userData.c.copy(base).multiplyScalar(.9 + .1 * Math.sin(t * 4.1) + .07 * Math.sin(t * 6.7)); };
  },
};
