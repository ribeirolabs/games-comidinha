import * as THREE from 'three';
import { contact, mat } from '../../core/materials';
import { ball, lathe, tube, wobble } from '../../core/shapes';
import { colorTex, drawTex, hex, memo, mixRGB, normalTex, tileNoise, woodTex } from '../../core/textures';
import { fbm, mix, PI, rng, smoothstep } from '../../core/util';
import { coin, fuse } from '../leve';
import { Build, CHAIR_Z, disk, drape, floorSheet, box, grain, HIGH, KX, lightMat, M as K, plant, quad, SEAT_H, sheet, SPAN, SUN, TABLE_H, TABLE_X, TABLE_Z, WALL, wood, type R3 } from './kit';
import { LOOK_CASA, type Room } from './types';

/** A casinha: o primeiro restaurante. Reboco creme, lambri verde e janelas com cortina. */
const C = { plaster: '#f8e4bd', sage: '#9dba9a', trim: '#f6eee0', terra: '#cb6b4a', linen: '#f1e7d4' };

const M = { ...K,
  floor: () => memo('salon:floor', () => { const t = woodTex('salao', '#c69a68', '#a6774a', 10, '#8f6540', 4); return new THREE.MeshStandardMaterial({ ...t, roughness: .66, normalScale: new THREE.Vector2(.5, .5) }); }),
  plaster: () => memo('salon:plaster', () => {
    const a = hex(C.plaster), b = hex('#f3dbb0'), c = hex('#fbeacb');
    const map = colorTex('reboco', 256, 256, (u, v) => { const n = fbm(u * 5, v * 5, 5, 4); return mixRGB(mixRGB(a, b, smoothstep(.5, .75, n)), c, smoothstep(.5, .25, n) * .7); });
    const nm = normalTex('reboco', 256, 256, 2.6, (u, v) => tileNoise(u, v, 9, 6, 4));
    map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping; // sem emenda à vista
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.36, .36), roughness: .94 });
  }),
  board: () => memo('salon:board', () => {
    const c = hex(C.sage), N = 6, f = (u: number) => { const k = u * N % 1; return Math.min(k, 1 - k); };
    const map = colorTex('lambri', 384, 128, (u, v) => { const e = f(u), k = .95 + .09 * tileNoise(u, v, 5, 3, 3) + ((Math.floor(u * N) * 37) % 5 - 2) * .008; const s = k * mix(.6, 1, smoothstep(.012, .05, e)); return [c[0] * s, c[1] * s, c[2] * s]; });
    const nm = normalTex('lambri', 384, 128, 1.6, u => smoothstep(.01, .07, f(u)));
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.8, .8), roughness: .74 });
  }),
  trim: () => mat.paint(C.trim, .7),
  curtain: () => memo('salon:curtain', () => { const m = mat.cloth(C.linen, 4).clone(); m.side = THREE.DoubleSide; m.emissive.set('#ffdfae'); m.emissiveIntensity = .42; return m; }),
};
/** Quintal desfocado, claro e sem detalhe: não disputa atenção com os clientes. */
const outside = () => memo('salon:out', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.7, 1.55), map: drawTex('quintal', 768, 512, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of [[0, '#8ccdf0'], [.45, '#cfecf4'], [.62, '#f3f0da'], [.63, '#c8d894'], [1, '#abc679']] as const) s.addColorStop(t, c);
  g.fillStyle = s; g.fillRect(0, 0, w, h);
  const r = rng(8), blob = (x: number, y: number, q: number, c: string, a: number) => { const d = g.createRadialGradient(x, y, 0, x, y, q); d.addColorStop(0, c + Math.round(a * 255).toString(16).padStart(2, '0')); d.addColorStop(.55, c + Math.round(a * 190).toString(16).padStart(2, '0')); d.addColorStop(1, c + '00'); g.fillStyle = d; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); };
  for (let i = 0; i < 26; i++) blob(i / 25 * w + r() * 30, h * (.56 + r() * .05), 50 + r() * 34, ['#b1c598', '#c1d6a0', '#a1c596'][i % 3], .75);
  for (let i = 0; i < 9; i++) { const x = (i + .3 + r() * .5) / 9 * w, y = h * (.46 + r() * .08); for (let k = 0; k < 7; k++) blob(x + (r() - .5) * 60, y + (r() - .3) * 60, 26 + r() * 26, ['#82b06e', '#92bd79', '#a5ca86', '#bfd893'][k % 4], .7); }
  for (let i = 0; i < 40; i++) blob(r() * w, h * (.68 + r() * .25), 6 + r() * 9, ['#fbd27c', '#f49a86', '#fff3cf'][i % 3], .7);
}) }));

// ---- peças ----
const WIN = [-3.275, -.625], WW = 1.62, Y0 = 1.62, Y1 = 3.56;
const DOOR = { x: -7.85, w: 1.3, h: 2.95 };

function windowAt(b: Build, soft: Build, x: number) {
  const t = M.trim(), h = Y1 - Y0, cy = (Y0 + Y1) / 2, D = .34, zi = WALL - D / 2;
  // vão com espessura
  for (const s of [-1, 1]) b.add(t, box(.04, h, D, .005), [x + s * (WW / 2 + .02), cy, zi]);
  b.add(t, box(WW + .08, .04, D, .005), [x, Y1 + .02, zi]);
  // guarnição e peitoril
  for (const s of [-1, 1]) b.add(t, box(.13, h + .1, .06, .016), [x + s * (WW / 2 + .055), cy + .03, WALL + .025]);
  b.add(t, box(WW + .32, .15, .075, .018), [x, Y1 + .075, WALL + .032]); b.add(t, box(WW + .4, .04, .12, .012), [x, Y1 + .165, WALL + .05]);
  b.add(t, box(WW + .38, .07, D + .16, .02), [x, Y0 - .035, zi + .08]); b.add(t, box(WW + .22, .09, .045, .012), [x, Y0 - .11, WALL + .02]);
  // folhas da janela
  const zf = WALL - .24, bar = (w: number, hh: number, px: number, py: number, d = .06) => b.add(t, box(w, hh, d, .012), [x + px, py, zf]);
  for (const s of [-1, 1]) { bar(.075, h, s * (WW / 2 - .037), cy); }
  bar(WW, .08, 0, Y1 - .04); bar(WW, .1, 0, Y0 + .05); bar(.085, h, 0, cy, .075); bar(WW, .045, 0, Y0 + h * .64, .05);
  soft.add(M.glass(), new THREE.PlaneGeometry(WW, h), [x, cy, zf - .01]);
  // cortininha de café e bandô
  b.mini = true;
  const zc = WALL - .07, yr = 2.42; b.add(mat.brass(), tube([[-WW / 2, 0, 0], [WW / 2, 0, 0]], .014, 1, 6), [x, yr, zc]);
  for (const s of [-1, 1]) {
    soft.add(M.curtain(), drape(.6, yr - Y0 - .05, 7, 0, s), [x + s * (WW / 2 - .31), yr + .02, zc]);
    for (let i = 0; i < 4; i++) b.add(mat.brass(), new THREE.TorusGeometry(.024, .006, 3, 8), [x + s * (WW / 2 - .08 - i * .15), yr, zc], [0, PI / 2, 0]);
  }
  soft.add(M.curtain(), drape(WW - .02, .27, 14, .05), [x, Y1 - .01, zc]); b.mini = false;
}
function shell(b: Build, soft: Build, flat: Build) {
  // parede com os vãos recortados
  const s = new THREE.Shape([[-SPAN, 1.2], [SPAN, 1.2], [SPAN, HIGH], [-SPAN, HIGH]].map(p => new THREE.Vector2(p[0], p[1])));
  const hole = (x: number, w: number, y0: number, y1: number) => s.holes.push(new THREE.Path([[x - w / 2, y0], [x - w / 2, y1], [x + w / 2, y1], [x + w / 2, y0]].map(p => new THREE.Vector2(p[0], p[1]))));
  WIN.forEach(x => hole(x, WW, Y0, Y1)); hole(DOOR.x, .74, 1.45, 2.62);
  const g = new THREE.ShapeGeometry(s), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 3.4, p.getY(i) / 3.4);
  flat.add(M.plaster(), g, [0, 0, WALL]);
  flat.add(M.board(), sheet(-SPAN, KX, 0, 1.36, 1.5), [0, 0, WALL + .035]);
  flat.add(outside(), new THREE.PlaneGeometry(15, 10), [-3.6, 1.75, -6.6]);
  const t = M.trim(), e = DOOR.w / 2 + .12;
  // roda-meio e rodapé param na porta
  for (const [x0, x1] of [[-SPAN, DOOR.x - e], [DOOR.x + e, KX]]) {
    const w = x1 - x0, m = (x0 + x1) / 2;
    b.add(t, box(w, .075, .1, .025), [m, 1.385, WALL + .05]); b.add(t, box(w, .05, .055, .015), [m, 1.32, WALL + .045]);
    b.add(t, box(w, .2, .07, .02), [m, .1, WALL + .055]); b.add(t, box(w, .035, .1, .015), [m, .02, WALL + .07]);
  }
  // moldura alta: só aparece com a tela em pé
  b.add(t, box(SPAN * 2, .16, .1, .03), [0, 6.1, WALL + .05]); b.add(t, box(SPAN * 2, .06, .16, .02), [0, 6.2, WALL + .08]);
  flat.add(M.floor(), floorSheet(-SPAN, KX, WALL, 34, 3.7));
}
function door(b: Build, soft: Build) {
  const { x, w, h } = DOOR, z = WALL + .06, m = mat.paint('#74a896', .66), t = M.trim();
  for (const s of [-1, 1]) { b.add(t, box(.15, h, .12, .02), [x + s * (w / 2 + .075), h / 2, WALL + .06]); b.add(m, box(.28, h - .03, .08, .015), [x + s * (w / 2 - .14), h / 2, z]); }
  b.add(t, box(w + .4, .17, .14, .02), [x, h + .08, WALL + .07]);
  b.add(m, box(w - .5, .33, .08, .015), [x, h - .18, z]); b.add(m, box(w - .5, .26, .08, .015), [x, 1.32, z]); b.add(m, box(w - .5, .28, .08, .015), [x, .16, z]);
  b.add(m, box(w - .5, .92, .04, .01), [x, .75, z - .01]); b.add(m, box(.5, .62, .05, .03), [x, .75, z + .01]);
  b.add(m, box(w - .5, .04, .05, .01), [x, 2.0, z]); b.add(m, box(.04, 1.2, .05, .01), [x, 2.03, z]);
  soft.add(M.glass(), new THREE.PlaneGeometry(.8, 1.2), [x, 2.03, z - .02]);
  b.add(mat.brass(), ball(.055, 10, 7), [x + w / 2 - .14, 1.22, z + .12]); b.add(mat.brass(), coin(.05, .03, .01, 12), [x + w / 2 - .14, 1.22, z + .035], [PI / 2, 0, 0]);
  b.add(mat.cloth('#d08a52', 6), box(1.5, .035, .75, .015), [x, .018, WALL + .75]);
}
function tables(b: Build) {
  const top = wood('claro'), dark = wood('mel');
  TABLE_X.forEach((x, i) => {
    b.add(top, disk(i), [x, TABLE_H - .07, TABLE_Z], [0, .12 * (i - 1), 0]);
    b.add(dark, grain(coin(.74, .06, .015, 30, true), 0), [x, TABLE_H - .13, TABLE_Z]);
    b.add(dark, lathe([[0, 0], [.13, 0], [.135, .06], [.085, .12], [.075, .2], [.115, .28], [.12, .34], [.08, .43], [.075, .5], [.12, .56], [.2, .6], [0, .6]], 14), [x, .09, TABLE_Z]);
    for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2, c = Math.cos(a), s = Math.sin(a); b.add(dark, tube([[c * .06, .2, s * .06], [c * .24, .15, s * .24], [c * .42, .055, s * .42], [c * .5, .045, s * .5]], q => mix(.062, .042, q), 7, 7), [x, 0, TABLE_Z]); b.add(dark, ball(.043, 7, 5), [x + c * .5, .045, TABLE_Z + s * .5]); }
    // vasinho: atrás e à direita, longe do prato e das mãos
    const v: R3 = [x + .62, TABLE_H, TABLE_Z - .32];
    b.add(mat.ceramic(['#f0e4c8', '#7dc4b2', '#ee9a78'][i], .5), wobble(lathe([[0, 0], [.055, 0], [.078, .04], [.075, .09], [.04, .14], [.045, .165], [.036, .16], [.03, .13]], 14), .003, 9), v); b.mini = true;
    b.add(mat.leaf('#62a24e'), tube([[0, .1, 0], [.01, .24, .01], [.035, .33, .01]], .006, 4, 3), v); b.add(mat.leaf('#62a24e'), tube([[0, .1, 0], [-.02, .2, .01], [-.055, .27, .02]], .006, 4, 3), v);
    for (const [fx, fy, r] of [[.038, .345, .046], [-.058, .28, .036]]) {
      for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2; b.add(mat.paint(['#fff0d4', '#f08a78', '#f8cf62'][i], .8), ball(1, 5, 3), [v[0] + fx + Math.cos(a) * r * .75, v[1] + fy + Math.sin(a) * r * .5, v[2] + .01 + Math.sin(a) * r * .4], [.4, 0, a], [r * .62, r * .4, r * .3]); }
      b.add(mat.paint('#d29a3f'), ball(r * .42, 6, 4), [v[0] + fx, v[1] + fy + .008, v[2] + .025]);
    }
    b.mini = false;
  });
}
/** Cadeira de bistrô em madeira vergada. */
function chairs(b: Build) {
  const w = wood('mel'), seat = wood('claro');
  for (const x of TABLE_X) {
    const z = CHAIR_Z, T = SEAT_H - .02;
    b.add(w, grain(coin(.41, .055, .024, 28, true), 0), [x, T - .055, z]); b.add(seat, grain(coin(.35, .03, .014, 24, true), 0), [x, T - .022, z]);
    for (const s of [-1, 1]) b.add(w, tube([[s * .27, T - .05, .26], [s * .29, .22, .29], [s * .33, 0, .34]], q => mix(.034, .025, q), 4, 6), [x, 0, z]);
    // pés de trás e encosto são uma vara só
    b.add(w, tube([[-.33, 0, -.4], [-.3, .3, -.33], [-.31, .62, -.36], [-.32, .95, -.43], [-.2, 1.24, -.5], [0, 1.32, -.52], [.2, 1.24, -.5], [.32, .95, -.43], [.31, .62, -.36], [.3, .3, -.33], [.33, 0, -.4]], .032, 26, 6), [x, 0, z]);
    b.add(w, tube([[-.17, T, -.34], [-.18, .8, -.41], [-.11, 1.05, -.46], [0, 1.12, -.475], [.11, 1.05, -.46], [.18, .8, -.41], [.17, T, -.34]], .022, 14, 5), [x, 0, z]);
    b.add(w, new THREE.TorusGeometry(.29, .015, 4, 22), [x, .2, z], [PI / 2, 0, 0]);
  }
}
function pendants(b: Build, soft: Build) {
  for (const x of TABLE_X) {
    const p: R3 = [x, 3.72, -2.35];
    b.add(M.trim(), lathe([[.345, 0], [.35, .012], [.06, .285], [.13, .235], [.235, .155], [.315, .045], [.335, .008], [.345, 0]].filter((_, i) => i !== 1), 26), p);
    b.add(mat.enamel(C.terra), lathe([[.356, .004], [.352, .02], [.336, .058], [.256, .178], [.146, .258], [.07, .3], [.055, .37], [.03, .39], [0, .39]], 28), p);
    b.add(mat.brass(), coin(.034, .06, .01, 10, true), [x, p[1] + .385, p[2]]);
    b.add(mat.paint('#4c4038'), new THREE.CylinderGeometry(.019, .019, 22, 6, 1, true), [x, p[1] + 11.4, p[2]]);
    soft.add(M.bulb(), ball(.085, 12, 8), [x, p[1] + .075, p[2]]);
  }
}
/** Quadrinho com aquarela simples. */
function picture(b: Build, flat: Build, x: number, y: number, w: number, h: number, kind: 'pera' | 'limao' | 'cenoura') {
  const z = WALL + .03, f = wood('mel');
  for (const s of [-1, 1]) { b.add(f, box(.06, h, .055, .012), [x + s * (w / 2 - .03), y, z]); b.add(f, box(w, .06, .055, .012), [x, y + s * (h / 2 - .03), z]); }
  const map = drawTex('quadro' + kind, 256, 320, (g, W, H) => {
    g.fillStyle = '#f3ead8'; g.fillRect(0, 0, W, H); g.translate(W / 2, H / 2 + 14);
    const wash = (c: string, d: () => void) => { for (let i = 0; i < 4; i++) { g.save(); g.globalAlpha = .4; g.scale(1 - i * .05, 1 - i * .045); g.translate(-i * 2, i * 2); g.fillStyle = c; g.beginPath(); d(); g.fill(); g.restore(); } };
    const leaf = (px: number, py: number, a: number, L: number) => { g.save(); g.translate(px, py); g.rotate(a); wash('#74ab54', () => { g.moveTo(0, 0); g.quadraticCurveTo(L * .5, -L * .35, L, 0); g.quadraticCurveTo(L * .5, L * .35, 0, 0); }); g.restore(); };
    if (kind === 'pera') { wash('#c8c04a', () => { g.moveTo(0, -78); g.bezierCurveTo(34, -78, 26, -30, 50, 2); g.bezierCurveTo(82, 52, 40, 84, 0, 84); g.bezierCurveTo(-40, 84, -82, 52, -50, 2); g.bezierCurveTo(-26, -30, -34, -78, 0, -78); }); g.strokeStyle = '#7a5b3c'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -76); g.quadraticCurveTo(2, -98, 14, -110); g.stroke(); leaf(6, -92, -.1, 56); }
    if (kind === 'limao') { wash('#f0c033', () => { g.ellipse(0, 10, 78, 56, -.35, 0, 7); }); leaf(26, -44, -.7, 70); leaf(20, -46, .15, 60); }
    if (kind === 'cenoura') { wash('#ec8433', () => { g.moveTo(-28, -40); g.quadraticCurveTo(0, -56, 28, -40); g.quadraticCurveTo(26, 40, 0, 104); g.quadraticCurveTo(-26, 40, -28, -40); }); leaf(0, -46, -1.57, 74); leaf(0, -46, -2.15, 64); leaf(0, -46, -1, 64); }
  });
  flat.add(memo('salon:pic' + kind, () => new THREE.MeshStandardMaterial({ map, roughness: .9 })), new THREE.PlaneGeometry(w - .08, h - .08), [x, y, WALL + .025]);
}

export const casa: Room = {
  id: 'casa', hearts: 0,
  sky: { bg: '#efd8ae', sun: '#ffe3bf', sunPower: 3, ambient: .7, bench: '#ffe8cc' },
  look: LOOK_CASA,
  build({ b, soft, flat, obj }) {
    shell(b, soft, flat); WIN.forEach(x => windowAt(b, soft, x)); door(b, soft); tables(b); chairs(b); pendants(b, soft);
    picture(b, flat, -6.0, 2.85, .62, .78, 'pera'); picture(b, flat, 1.32, 2.72, .56, .7, 'limao'); picture(b, flat, 2.04, 2.72, .56, .7, 'cenoura');
    plant(b, soft, -6.35, -2.95, 1.15, 2); plant(b, soft, 2.06, -3.05, .8, 11, 13);
    // sombras de contato
    const sh = (x: number, z: number, r: number, k: number) => { const c = contact(r, r, k); c.position.x = x; c.position.z = z; return c; };
    obj.add(fuse(TABLE_X.flatMap(x => [sh(x, TABLE_Z, .62, .3), sh(x, CHAIR_Z, .5, .3)])), fuse([sh(-6.35, -2.95, .36, .4), sh(2.06, -3.05, .26, .4)]));
    // manchas de sol: janela imaginária na lateral esquerda, projetada na direção do sol
    const kx = -SUN[0] / SUN[1], kz = -SUN[2] / SUN[1];
    const floorLight = (x: number, z: number, w: number, h: number, k: number) => quad([x, .008, z], [0, 0, w], [kx * h, 0, kz * h], lightMat(k));
    obj.add(fuse([-6.4, -3.2, 0].map(x => floorLight(x, .75, 1.5, 2.7, 1.2))));
    const s = -SUN[1] / SUN[2]; // inclinação na parede
    obj.add(quad([-6.75, 3.3, WALL + .012], [.95, .95 * s, 0], [0, 1.7, 0], lightMat(.32)));
    // brilho das luminárias na parede
    obj.add(fuse(TABLE_X.map(x => quad([x - 1.1, 2.35, WALL + .014], [2.2, 0, 0], [0, 2, 0], lightMat(.16, true)))));
  },
};
