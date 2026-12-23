import * as THREE from 'three';
import { contact, mat } from '../../core/materials';
import { ball, lathe, tube, wobble } from '../../core/shapes';
import { drawTex, memo, normalTex, woodTex } from '../../core/textures';
import { mesh, mix, PI, rng, smoothstep } from '../../core/util';
import { coin, fuse } from '../leve';
import { box, Build, CHAIR_Z, disk, floorSheet, grain, KX, lightMat, M as K, quad, SEAT_H, sheet, SPAN, SUN, TABLE_H, TABLE_X, TABLE_Z, WALL, wood, type Geo, type R3 } from './kit';
import { roomKey, type Room } from './types';

/** O vagão-restaurante: janelas em fila com a paisagem passando, painéis azul-marinho com friso dourado e malinhas no bagageiro. */
const C = { navy: '#35567f', deep: '#2b4a70', wine: '#963848', gold: '#e6b04a', cream: '#fbf0d9', tan: '#c98d55', teal: '#4f9a9c' };
const key = (n: string) => roomKey('trem', n);
/** Janelas: uma atrás de cada mesa e as outras seguindo a fila. */
const WX = [-7.25, ...TABLE_X], WW = 2.12, Y0 = 1.44, Y1 = 3.12, PIER = [-8.575, -5.925, -3.275, -.625];
const L = -13.5, RACK = 3.46, CORN = 4.5;

const M = { ...K,
  /** o mesmo tabuado da casinha, mais avermelhado e de tábua fina */
  floor: () => memo('trem:floor', () => new THREE.MeshStandardMaterial({ ...woodTex('salao', '#c69a68', '#a6774a', 10, '#8f6540', 4), color: '#e9ccb6', roughness: .66, normalScale: new THREE.Vector2(.5, .5) })),
  carpet: () => memo('trem:carpet', () => {
    const map = drawTex(key('passadeira'), 512, 512, (g, w, h) => {
      const r = rng(3); g.fillStyle = '#84303e'; g.fillRect(0, 0, w, h);
      const line = (y: number, t: number, c: string) => { g.fillStyle = c; g.fillRect(0, y, w, t); g.fillRect(0, h - y - t, w, t); };
      line(0, 46, '#35557c'); line(46, 9, '#e6cf9c'); line(66, 18, '#cf9a48'); line(92, 5, '#e6cf9c');
      const dia = (x: number, y: number, a: number, b: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(x - a, y); g.lineTo(x, y - b); g.lineTo(x + a, y); g.lineTo(x, y + b); g.fill(); };
      for (const x of [0, 256, 512]) { dia(x, 256, 104, 112, '#cf9a48'); dia(x, 256, 95, 102, '#7a2c39'); dia(x, 256, 50, 54, '#e6cf9c'); dia(x, 256, 40, 43, '#35557c'); }
      for (const x of [128, 384]) for (const y of [152, 256, 360]) dia(x, y, y === 256 ? 17 : 12, y === 256 ? 18 : 13, '#cf9a48');
      for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? 'rgba(255,235,210,.07)' : 'rgba(50,10,20,.08)'; g.fillRect(r() * w, r() * h, 2 + r() * 7, 1.5); } // fio de lã
    });
    return new THREE.MeshStandardMaterial({ map, normalMap: mat.cloth('#ffffff', 6).normalMap, normalScale: new THREE.Vector2(.5, .5), roughness: .95 });
  }),
  /** teto creme de ripas; a luz vem do lado de dentro, então ele não fica escuro */
  roof: () => memo('trem:roof', () => new THREE.MeshStandardMaterial({ color: '#fdf0d6', roughness: .85, normalMap: normalTex('lambri', 384, 128, 1.6, u => { const k = u * 6 % 1; return smoothstep(.01, .07, Math.min(k, 1 - k)); }), normalScale: new THREE.Vector2(.7, .7) })),
  curtain: () => memo('trem:curtain', () => { const m = mat.cloth('#9c3a49', 4).clone(); m.side = THREE.DoubleSide; m.emissive.set('#8a3040'); m.emissiveIntensity = .12; return m; }),
  velvet: () => mat.cloth('#e9ad3f', 4),
  navy: () => mat.paint(C.navy, .68),
  gold: () => mat.paint(C.gold, .5),
};

// ---- formas ----
/** Retângulo de cantos redondos, centrado. */
function rrect<T extends THREE.Path>(s: T, w: number, h: number, r: number, x = 0, y = 0): T {
  const a = x - w / 2, b = x + w / 2, c = y - h / 2, d = y + h / 2; s.moveTo(a + r, c); s.lineTo(b - r, c); s.absarc(b - r, c + r, r, -PI / 2, 0, false); s.lineTo(b, d - r); s.absarc(b - r, d - r, r, 0, PI / 2, false); s.lineTo(a + r, d); s.absarc(a + r, d - r, r, PI / 2, PI, false); s.lineTo(a, c + r); s.absarc(a + r, c + r, r, PI, PI * 1.5, false); return s;
}
/** Moldura: aro de cantos redondos, com `t` de largura e `d` de fundura, para a frente. */
function ring(w: number, h: number, r: number, t: number, d: number, seg = 5, bevel = 0): Geo {
  const s = rrect(new THREE.Shape(), w, h, r); s.holes.push(rrect(new THREE.Path(), w - t * 2, h - t * 2, Math.max(.01, r - t)));
  return new THREE.ExtrudeGeometry(s, { depth: d - bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: seg });
}
/** Almofada pintada com friso dourado em volta. */
function panel(b: Build, x: number, y: number, w: number, h: number, z = WALL + .02) { b.add(mat.paint(C.deep, .7), box(w - .1, h - .1, .04, .015), [x, y, z]); b.add(M.gold(), ring(w, h, .09, .035, .035, 3), [x, y, z]); }

// ---- paisagem ----
/** Três faixas que se repetem sem emenda, cada uma mais devagar que a da frente. [largura, altura, base, z, velocidade] */
const LAY = { longe: [16, 4, 1.0, WALL - 1.75, .035], meio: [13, 2.5, .62, WALL - 1.5, .13], perto: [10, 1.875, -.12, WALL - 1.3, .34] } as const;
type Lay = keyof typeof LAY;
/** Quanto cada faixa sobe em relação ao desenho, para o morro aparecer na janela também com a câmera baixa. */
const UP = { longe: .3, meio: .32, perto: .33 };
/** Desenha repetindo dos dois lados, para fechar a volta; medidas em unidades do mundo. */
function strip(k: Lay, H: number, draw: (g: CanvasRenderingContext2D, wave: (c: string, y: number, l: readonly (readonly [number, number, number])[], stroke?: number) => void, blob: (x: number, y: number, r: number, c: string, sy?: number) => void) => void) {
  const [W, h, y0] = LAY[k];
  return memo('trem:' + k, () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: new THREE.Color(1.5, 1.5, 1.46), map: drawTex(key(k), 1024, H, (g, w) => {
    const U = w / W;
    for (const o of [-W, 0, W]) {
      g.save(); g.setTransform(U, 0, 0, -U, o * U, (y0 + h - UP[k]) * U); g.lineCap = g.lineJoin = 'round';
      draw(g, (c, y, l, st) => { g.beginPath(); for (let x = 0; x <= W + .001; x += W / 256) { let q = y; for (const [n, a, f] of l) q += Math.sin(x / W * PI * 2 * n + f) * a; if (x) g.lineTo(x, q); else g.moveTo(x, q); } if (st) { g.strokeStyle = c; g.lineWidth = st; g.stroke(); } else { g.lineTo(W, y0 - 1); g.lineTo(0, y0 - 1); g.fillStyle = c; g.fill(); } },
        (x, y, r, c, sy = 1) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, r * sy, 0, 0, 7); g.fill(); });
      g.restore();
    }
  }) }));
}
const hill = (l: readonly (readonly [number, number, number])[], W: number, y: number, x: number) => l.reduce((q, [n, a, f]) => q + Math.sin(x / W * PI * 2 * n + f) * a, y);
const far = () => strip('longe', 256, (g, wave, blob) => {
  for (const [x, y, s] of [[2.2, 2.72, .55], [6.4, 3.05, .42], [10.1, 2.62, .6], [14.1, 2.95, .45]]) { for (const [dx, dy, r] of [[-1, 0, .42], [-.45, .2, .55], [.2, .28, .62], [.8, .08, .48], [1.25, -.02, .3]]) blob(x + dx * s, y + dy * s, r * s, '#fffaf0'); g.fillStyle = '#fffaf0'; g.fillRect(x - s * 1.2, y - s * .34, s * 2.5, s * .4); }
  // serra azulada, com a neve só na ponta
  const P = [[.6, 2.12, 1.5], [2.7, 2.42, 1.8], [5.1, 2.02, 1.5], [7.4, 2.34, 1.9], [9.9, 2.08, 1.5], [12, 2.46, 1.9], [14.3, 2.1, 1.6]];
  P.forEach(([x, y, w], i) => { g.fillStyle = i % 2 ? '#86b4d6' : '#9ac3df'; g.beginPath(); g.moveTo(x - w, .6); g.quadraticCurveTo(x - w * .3, y - .28, x - .12, y - .03); g.quadraticCurveTo(x, y + .04, x + .12, y - .03); g.quadraticCurveTo(x + w * .3, y - .28, x + w, .6); g.fill(); if (i % 2) { g.fillStyle = '#f3f8f6'; g.beginPath(); g.moveTo(x - .3, y - .22); g.quadraticCurveTo(x - .16, y - .08, x - .12, y - .03); g.quadraticCurveTo(x, y + .04, x + .12, y - .03); g.quadraticCurveTo(x + .16, y - .08, x + .3, y - .22); g.quadraticCurveTo(x + .15, y - .14, x + .06, y - .26); g.quadraticCurveTo(x - .06, y - .12, x - .3, y - .22); g.fill(); } });
  wave('#9fd0ae', 1.55, [[2, .1, 0], [5, .06, 1]]);
});
const HA = [[1, .14, .6], [3, .1, 2]] as const, HB = [[2, .12, 3.4], [5, .03, 1]] as const;
const middle = () => strip('meio', 197, (g, wave, blob) => {
  const W = LAY.meio[0]; wave('#8fc678', 1.5, HA);
  // plantação listrada no morro
  for (let i = 0; i < 5; i++) wave(i % 2 ? '#a8d584' : '#84be6e', 1.42 - i * .07, HA, .03);
  // ponte de arcos no vale
  const px = 8.3, py = 1.8, S = '#cf9c6c'; g.fillStyle = '#dcae80'; g.fillRect(px - 2.05, py - .1, 4.1, .13); g.fillStyle = '#b97f52'; g.fillRect(px - 2.1, py + .02, 4.2, .055); g.strokeStyle = g.fillStyle = S; g.lineWidth = .1;
  for (let i = 0; i < 5; i++) g.fillRect(px - 2.02 + i * .98, py - 1.1, .12, 1.05); for (let i = 0; i < 4; i++) { const x = px - 1.47 + i * .98; g.beginPath(); g.arc(x, py - .52, .42, 0, PI); g.stroke(); for (const k of [-1, 1]) { g.beginPath(); g.moveTo(x + k * .49, py - .08); g.lineTo(x + k * .49, py - .52); g.quadraticCurveTo(x + k * .4, py - .18, x, py - .08); g.fill(); } }
  wave('#6db162', 1.14, HB);
  // vilarejo: casinhas de telhado colorido e a torre da igreja
  const house = (x: number, s: number, wall: string, roof: string) => { const y = hill(HB, W, 1.14, x) - .05; g.fillStyle = wall; g.fillRect(x - .17 * s, y, .34 * s, .27 * s); g.fillStyle = roof; g.beginPath(); g.moveTo(x - .23 * s, y + .26 * s); g.lineTo(x, y + .48 * s); g.lineTo(x + .23 * s, y + .26 * s); g.fill(); g.fillStyle = '#7fa6b8'; g.fillRect(x - .045 * s, y + .1 * s, .09 * s, .1 * s); };
  const ty = hill(HB, W, 1.14, 3.45); g.fillStyle = '#fbeed5'; g.fillRect(3.34, ty - .05, .22, .62); g.fillStyle = '#5f86ad'; g.beginPath(); g.moveTo(3.29, ty + .56); g.lineTo(3.45, ty + .95); g.lineTo(3.61, ty + .56); g.fill();
  house(2.55, 1, '#fff2da', '#dd7a5e'); house(2.98, 1.12, '#f7d9a4', '#c85c55'); house(3.86, 1.1, '#fff2da', '#d98a4e'); house(4.3, .95, '#f4c9b2', '#5f86ad'); house(11.7, 1.15, '#fff2da', '#c85c55');
  const r = rng(6); for (const x of [.4, .75, 1.6, 2.1, 4.75, 5.2, 6.1, 6.4, 7.5, 9.2, 9.5, 10.6, 11.1, 12.2]) { const y = hill(HB, W, 1.14, x), s = .13 + r() * .08; g.fillStyle = '#9a7a58'; g.fillRect(x - .02, y - .05, .04, .14); blob(x, y + .06 + s, s, ['#4c9655', '#5fa656', '#428d58'][Math.floor(r() * 3)], 1.15); blob(x - s * .25, y + .1 + s, s * .55, '#84c26a', 1); }
});
const FA = [[1, .05, 0], [3, .04, 1]] as const, FB = [[2, .05, 2]] as const;
const near = () => strip('perto', 192, (g, wave, blob) => {
  const W = LAY.perto[0], r = rng(9); wave('#85c45b', .74, FA); for (let i = 0; i < 5; i++) wave(i % 2 ? '#9ad069' : '#79ba53', .66 - i * .08, FA, .035);
  // cerquinha branca num pedaço, moitas e flores
  g.strokeStyle = '#fff6e4'; g.lineWidth = .045; for (let i = 0; i <= 8; i++) { const x = 5.6 + i * .3, y = hill(FA, W, .7, x); g.beginPath(); g.moveTo(x, y - .1); g.lineTo(x, y + .22); g.stroke(); } for (const o of [.05, .15]) { g.lineWidth = .035; g.beginPath(); for (let i = 0; i <= 8; i++) { const x = 5.6 + i * .3; g.lineTo(x, hill(FA, W, .7, x) + o); } g.stroke(); }
  for (const [x, s] of [[1.1, .3], [1.5, .22], [3.9, .26], [9.1, .3], [9.45, .2]]) { const y = hill(FA, W, .7, x); blob(x, y + s * .5, s, '#4a9a4c', .8); blob(x + s * .5, y + s * .3, s * .7, '#5aa853', .8); blob(x - s * .2, y + s * .75, s * .5, '#7cbd66', .7); }
  wave('#6bb34e', .34, FB);
  for (let i = 0; i < 60; i++) { const x = r() * W, y = hill(FB, W, .34, x) - r() * .55; blob(x, y, .03 + r() * .018, ['#ffe08a', '#ffffff', '#f39a96'][i % 3]); }
});
function scenery(flat: Build, obj: THREE.Group) {
  const n = -1.5 - L + 4.5, x = (L + 3) / 2;
  const g = new THREE.PlaneGeometry(n, 7, 1, 6).translate(x, 3, WALL - 1.9), c = new Float32Array(g.attributes.position.count * 3), A = new THREE.Color('#5fb4ec'), B = new THREE.Color('#d2ecf2'), k = new THREE.Color();
  for (let i = 0; i < c.length / 3; i++) k.copy(B).lerp(A, smoothstep(1.7, 3.9, g.attributes.position.getY(i))).toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  flat.add(memo('trem:sky', () => new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.5, 1.5) })), g);
  const go = (Object.keys(LAY) as Lay[]).map((id, i) => {
    const [W, h, y, z, v] = LAY[id], m = [far, middle, near][i](), q = new THREE.PlaneGeometry(n, h).translate(x, y + h / 2, z), uv = q.attributes.uv; for (let j = 0; j < 4; j++) uv.setX(j, uv.getX(j) * n / W);
    m.map!.wrapT = THREE.ClampToEdgeWrapping; const o = mesh(q, m); o.castShadow = o.receiveShadow = false; o.userData.noShadow = true; o.renderOrder = -3 + i; obj.add(o); return { o: m.map!.offset, k: v / W };
  });
  return (t: number) => { for (let i = 0; i < 3; i++) go[i].o.x = (t * go[i].k + .13) % 1; };
}

// ---- vagão ----
/** Cortina presa: larga em cima, apertada no laço e aberta embaixo. `s` = lado. */
function tied(w: number, h: number, s: number) {
  const g = new THREE.PlaneGeometry(1, 1, 14, 9), p = g.attributes.position, T = .62;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + .5, k = .5 - p.getY(i), e = k < T ? mix(1, .3, smoothstep(0, T, k)) : mix(.3, .52, smoothstep(T, 1, k)), a = u * PI * 7;
    p.setXYZ(i, s * (w / 2 - w * e * u), -k * h, Math.sin(a) * .03 * (.45 + .55 * e) + .02 * Math.sin(k * PI));
  }
  if (s > 0) { const x = g.index!.array; for (let i = 0; i < x.length; i += 3) { const q = x[i]; x[i] = x[i + 1]; x[i + 1] = q; } }
  g.computeVertexNormals(); return g;
}
function windowAt(b: Build, soft: Build, x: number) {
  const h = Y1 - Y0, y = (Y0 + Y1) / 2, w = wood('mel');
  b.add(w, grain(ring(WW + .16, h + .16, .42, .1, .3, 6, .018), 0), [x, y, WALL - .22]); b.add(M.gold(), ring(WW - .02, h - .02, .33, .035, .05, 6), [x, y, WALL - .06]);
  b.add(w, box(WW - .3, .06, .2, .02), [x, Y0 - .07, WALL + .12]);
  soft.add(M.glass(), new THREE.PlaneGeometry(WW, h), [x, y, WALL - .16]);
  b.mini = true; const z = WALL + .06, top = Y1 - .1; b.add(mat.brass(), tube([[-WW / 2 + .02, 0, 0], [WW / 2 - .02, 0, 0]], .022, 1, 6), [x, top + .02, z + .02]);
  for (const s of [-1, 1]) {
    b.add(mat.brass(), ball(.042, 8, 6), [x + s * (WW / 2 - .01), top + .02, z + .02]);
    soft.add(M.curtain(), tied(.46, h - .16, s), [x + s * (WW / 2 - .25), top, z]);
    b.add(M.gold(), wobble(ball(1, 9, 6), .01, 9), [x + s * (WW / 2 - .09), top - (h - .16) * .62, z + .01], [0, 0, s * .3], [.09, .03, .055]);
  }
  b.mini = false;
}
/** Perfil do teto: sobe curvo, tem uma fileira de janelinhas e torna a curvar. [y, z] */
const COVE = Array.from({ length: 7 }, (_, i): R3 => { const a = i / 6; return [CORN + a * 2.3, WALL + 1.0 * a ** 1.7]; });
const ZC = COVE[6][1], YC = COVE[6][0], TOP = Array.from({ length: 6 }, (_, i): R3 => { const a = i / 5; return [YC + 1.5 + a * 8, ZC + .06 + 2.4 * a ** 1.6]; });
/** Pano do teto seguindo o perfil. A normal fica de frente, para a luz bater igual à da parede. */
function vault(x0: number, x1: number, p: R3[]) {
  const g = new THREE.PlaneGeometry(1, 1, 1, p.length - 1), a = g.attributes.position; let s = 0; const d = p.map((q, i) => i ? s += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0);
  for (let i = 0; i < a.count; i++) { const j = p.length - 1 - (i >> 1), x = i % 2 ? x1 : x0; a.setXYZ(i, x, p[j][0], p[j][1]); g.attributes.normal.setXYZ(i, 0, .12, .99); g.attributes.uv.setXY(i, d[j] / 1.7, x / 2); } return g;
}
/** Costela do teto, em pedaços que acompanham a curva. */
const rib = (b: Build, m: THREE.Material, x: number, w: number, d: number, p: R3[]) => { for (let i = 1; i < p.length; i++) { const [y0, z0] = p[i - 1], [y1, z1] = p[i], n = Math.hypot(y1 - y0, z1 - z0); b.add(m, box(w, n + .03, d, .012, 1), [x, (y0 + y1) / 2, (z0 + z1) / 2 + .02], [Math.atan2(z1 - z0, y1 - y0), 0, 0]); } };
function shell(b: Build, soft: Build, flat: Build) {
  const y = (Y0 + Y1) / 2, s = new THREE.Shape([[L, 0], [SPAN, 0], [SPAN, CORN], [L, CORN]].map(p => new THREE.Vector2(p[0], p[1]))); WX.forEach(x => s.holes.push(rrect(new THREE.Path(), WW, Y1 - Y0, .34, x, y)));
  flat.add(M.navy(), new THREE.ShapeGeometry(s, 6), [0, 0, WALL]); WX.forEach(x => windowAt(b, soft, x));
  flat.add(M.floor(), floorSheet(L, KX, WALL, 34, 3.1));
  // passadeira no corredor
  const f = floorSheet(L, KX - .07, .22, 2.42, 1), uv = f.attributes.uv, p = f.attributes.position; for (let i = 0; i < 4; i++) uv.setXY(i, p.getX(i) / 2.2, (p.getZ(i) - .22) / 2.2); flat.add(M.carpet(), f, [0, .012, 0]);
  // lambri: almofadas embaixo das janelas, frisos e rodapé
  const g = M.gold(), n = KX - L, m = (KX + L) / 2, rail = (y: number, h: number, d: number, mt = g, x0 = L, x1 = KX) => b.add(mt, box(x1 - x0, h, d, .012), [(x0 + x1) / 2, y, WALL + d / 2]);
  b.mini = true; WX.forEach(x => { for (const k of [-1, 1]) panel(b, x + k * .64, .74, 1.16, .84); }); panel(b, 2.12, .74, .56, .84); panel(b, -10.1, .74, 2.6, .84); panel(b, -10.1, 2.3, 2.6, 1.5);
  rail(.09, .18, .07, wood('mel')); rail(.2, .03, .09); rail(1.27, .035, .06);
  // friso alto e cornija, no vagão todo; em cima do bagageiro, almofadas compridas
  rail(3.3, .035, .05); rail(CORN - .1, .1, .09, g, L, SPAN); rail(CORN, .13, .16, wood('mel'), L, SPAN); rail(CORN + .09, .04, .2, g, L, SPAN);
  WX.forEach(x => panel(b, x, 3.86, 2.3, .72)); panel(b, 3.22, 3.52, .84, 1.42); panel(b, 7.0, 3.52, 2.5, 1.42);
  // teto curvo com costelas e a fileira de janelinhas coloridas
  const roof = [L, SPAN] as const; flat.add(M.roof(), vault(...roof, COVE)); flat.add(M.roof(), vault(...roof, TOP)); flat.add(M.navy(), sheet(L, SPAN, 0, 1.5, 1), [0, YC, ZC]);
  const R = [...PIER, KX - .02, 6.6]; R.forEach(x => { rib(b, wood('mel'), x, .2, .1, COVE); rib(b, g, x, .06, .15, COVE); rib(b, wood('mel'), x, .2, .1, TOP); rib(b, g, x, .06, .15, TOP); });
  for (const [y, h, d] of [[YC - .02, .2, .22], [YC + 1.5, .2, .22]]) { b.add(wood('mel'), box(SPAN - L, h, d, .03), [(SPAN + L) / 2, y, ZC + .05]); b.add(g, box(SPAN - L, .04, d + .06, .012), [(SPAN + L) / 2, y - .1, ZC + .05]); b.add(g, box(SPAN - L, .04, d + .06, .012), [(SPAN + L) / 2, y + .1, ZC + .05]); }
  const pane = (c: string) => memo('trem:pane' + c, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.35) }));
  [...WX, 3.3, 5.95, 7.6].forEach((x, i) => { // vidro claro no meio e um vitral colorido de cada lado
    const n = i < 4, W = n ? 2.1 : 1.0, py = YC + .76, H = .86, e = n ? .42 : .24, f = new THREE.ShapeGeometry(rrect(new THREE.Shape(), W - .06, H - .06, .26), 5);
    flat.add(pane('#bfe6f2'), f, [x, py, ZC + .015]); b.add(g, ring(W, H, .3, .06, .07, 5), [x, py, ZC + .01]);
    for (const k of [-1, 1]) { const q = rrect(new THREE.Shape(), e * 2, H - .06, .26, k * (W / 2 - .03 - e)), px = x + k * (W / 2 - .03 - e * 2 + .13); flat.add(pane(['#f4c65c', '#e98f86', '#7cc4b8'][i % 3]), new THREE.ShapeGeometry(q, 5), [x, py, ZC + .02]); flat.add(pane('#bfe6f2'), new THREE.PlaneGeometry(.3, H - .08), [px - k * .15, py, ZC + .025]); b.add(g, box(.045, H - .06, .05, .01), [px, py, ZC + .035]); b.add(g, box(e * 2 - .13, .035, .05, .01), [px + k * (e - .065), py, ZC + .035]); }
  });
  b.mini = false;
}
/** Malinha de couro, deitada de lado: base em y=0, com cintas, alça e fechos. */
function bag(b: Build, p: R3, w: number, h: number, d: number, c: string, strap: string, tilt = 0) {
  const G = (y: number): R3 => [p[0] - Math.sin(tilt) * y, p[1] + Math.cos(tilt) * y, p[2]], at = (x: number, y: number, z: number): R3 => { const o = G(y); return [o[0] + Math.cos(tilt) * x, o[1] + Math.sin(tilt) * x, o[2] + z]; }, r: R3 = [0, 0, tilt], s = mat.paint(strap, .75);
  b.add(mat.paint(c, .8), box(w, h, d, .06), G(h / 2), r); b.mini = true; b.add(s, box(w + .012, .03, d + .012, .01), G(h * .66), r);
  for (const k of [-1, 1]) { b.add(s, box(.07, h + .02, d + .025, .012), at(k * w * .3, h / 2, 0), r); b.add(mat.brass(), box(.09, .06, .03, .01), at(k * w * .3, h * .66, d / 2 + .015), r); }
  b.add(s, tube([[-.1, 0, 0], [-.085, .06, 0], [.085, .06, 0], [.1, 0, 0]], .017, 8, 5), at(0, h, 0), r); b.mini = false;
}
/** Chapeleira redonda com laço de fita. */
function hatbox(b: Build, p: R3, r: number, h: number, c: string, lid: string) {
  b.add(mat.paint(c, .85), coin(r, h, .02, 22, true), p); b.add(mat.paint(lid, .8), coin(r + .02, h * .3, .02, 22, true), [p[0], p[1] + h * .74, p[2]]);
  for (const s of [-1, 1]) b.add(mat.paint(lid, .8), ball(1, 8, 6), [p[0] + s * .075, p[1] + h * 1.08, p[2]], [0, 0, s * .4], [.08, .04, .035]);
}
function rack(b: Build, obj: THREE.Group) {
  const g = mat.brass(), z = WALL + .06, D = .56, n = KX - .1 - L, m = (KX - .1 + L) / 2;
  for (const [dz, dy, r] of [[.08, 0, .018], [.25, 0, .018], [.42, 0, .018], [D, .02, .026], [D + .02, .16, .022]]) b.add(g, tube([[-n / 2, 0, 0], [n / 2, 0, 0]], r, 1, 6), [m, RACK + dy, z + dz]);
  for (const x of [...PIER, 2.35]) { b.add(g, tube([[0, -.3, 0], [0, -.26, .12], [0, -.12, .3], [0, 0, D], [0, .16, D + .02]], .026, 10, 6), [x, RACK, z]); b.add(g, ball(.045, 8, 6), [x, RACK + .19, z + D + .02]); b.add(g, coin(.06, .03, .01, 12, true), [x, RACK - .3, z - .05], [PI / 2, 0, 0]); }
  const Y = RACK + .025, zc = z + .29;
  bag(b, [-7.6, Y, zc], .95, .56, .34, C.teal, C.tan); hatbox(b, [-6.65, Y, zc], .25, .34, C.cream, C.wine);
  bag(b, [-5.25, Y, zc], .92, .55, .34, C.tan, '#7d4a30'); bag(b, [-4.3, Y, zc], .62, .44, .32, C.wine, C.gold);
  hatbox(b, [-2.72, Y, zc], .26, .36, '#f3b9a6', C.cream); bag(b, [-1.95, Y, zc], .8, .5, .34, C.gold, '#8a5232');
  bag(b, [.1, Y, zc], .72, .46, .33, C.teal, C.cream); hatbox(b, [1.95, Y, zc], .25, .34, C.gold, C.navy);
  // a mala que balança com o trem
  const q = new Build(), o = new THREE.Group(); bag(q, [0, 0, 0], .9, .56, .34, C.wine, '#e9c07c'); hatbox(q, [.04, .6, 0], .23, .28, C.cream, C.teal); q.done(o, false); o.position.set(1.05, Y, zc); o.userData.moves = true; obj.add(o); return o;
}
/** Arandela de latão com cúpula de pano, entre as janelas. */
function sconces(b: Build, soft: Build) {
  for (const x of PIER) {
    const y = 2.3, z = WALL; b.add(mat.brass(), ball(1, 12, 8), [x, y - .12, z + .01], [0, 0, 0], [.075, .15, .035]); b.add(mat.brass(), tube([[0, -.16, .02], [0, -.22, .12], [0, -.12, .2], [0, .02, .2]], .02, 10, 6), [x, y, z]);
    b.mini = true; b.add(memo('trem:shade', () => { const m = mat.paint('#fff0cf').clone(); m.side = THREE.DoubleSide; m.emissive.set('#ffcf86'); m.emissiveIntensity = .55; return m; }), lathe([[.17, 0], [.165, .03], [.1, .25]], 16), [x, y + .02, z + .2]); b.add(M.gold(), new THREE.TorusGeometry(.17, .014, 5, 18), [x, y + .025, z + .2], [PI / 2, 0, 0]); b.mini = false;
    soft.add(M.bulb(), ball(.05, 8, 6), [x, y + .06, z + .2]);
  }
}
/** Mesa de tampo claro, aro e pé de latão, com um abajurzinho. */
function tables(b: Build) {
  const g = mat.brass();
  TABLE_X.forEach((x, i) => {
    b.add(wood('claro'), disk(i), [x, TABLE_H - .07, TABLE_Z], [0, .12 * (i - 1), 0]); b.add(g, coin(.835, .075, .02, 36, true), [x, TABLE_H - .135, TABLE_Z]);
    b.add(g, lathe([[0, 0], [.44, 0], [.46, .03], [.43, .06], [.2, .1], [.1, .17], [.07, .26], [.105, .3], [.105, .33], [.065, .38], [.06, .54], [.12, .62], [.3, .67], [0, .67]], 24), [x, 0, TABLE_Z]);
    const v: R3 = [x + .62, TABLE_H, TABLE_Z - .32]; b.add(g, lathe([[0, 0], [.075, 0], [.078, .015], [.03, .035], [.016, .06], [.016, .2], [0, .2]], 14), v); b.mini = true;
    b.add(mat.paint([C.wine, C.teal, C.wine][i], .85), lathe([[.125, 0], [.118, .02], [.062, .15], [0, .155]], 18), [v[0], v[1] + .17, v[2]]); b.add(M.gold(), new THREE.TorusGeometry(.124, .009, 4, 18), [v[0], v[1] + .175, v[2]], [PI / 2, 0, 0]); b.add(g, ball(.018, 7, 5), [v[0], v[1] + .34, v[2]]); b.mini = false;
  });
}
/** Poltrona de trem: encosto alto acolchoado cor de mostarda, com botões. */
function chairs(b: Build) {
  const w = wood('escuro'), v = M.velvet(), back = (W: number, H: number, y: number) => { const s = new THREE.Shape(), r = W / 2; s.moveTo(-r * .9, y); s.lineTo(-r, H - .2); s.quadraticCurveTo(-r, H - .03, -r * .62, H - .03); s.quadraticCurveTo(-r * .4, H + .07, 0, H + .07); s.quadraticCurveTo(r * .4, H + .07, r * .62, H - .03); s.quadraticCurveTo(r, H - .03, r, H - .2); s.lineTo(r * .9, y); return s; };
  for (const x of TABLE_X) {
    const z = CHAIR_Z, T = SEAT_H; b.add(w, box(.84, .1, .74, .03), [x, T - .16, z]); b.add(v, wobble(box(.8, .15, .72, .06), .008, 3), [x, T - .06, z + .02]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.add(w, lathe([[0, 0], [.028, 0], [.045, .06], [.03, .1], [.045, .3], [0, .3]], 8), [x + sx * .34, .02, z + sz * .3]); b.add(mat.brass(), ball(.034, 7, 5), [x + sx * .34, .03, z + sz * .3]); }
    const R: R3 = [-.13, 0, 0], O: R3 = [x, T - .12, z - .38]; b.add(w, grain(new THREE.ExtrudeGeometry(back(.86, 1.12, 0), { depth: .06, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 1, curveSegments: 6 }), 1), O, R);
    b.add(v, new THREE.ExtrudeGeometry(back(.7, 1.05, .1), { depth: .05, bevelEnabled: true, bevelSize: .035, bevelThickness: .045, bevelSegments: 3, curveSegments: 6 }), [x, O[1], O[2] + .05], R);
    b.mini = true; for (const [px, py] of [[-.2, .88], [0, .88], [.2, .88], [-.1, .7], [.1, .7], [-.2, .52], [0, .52], [.2, .52]]) b.add(mat.paint('#b57a24', .8), ball(.024, 7, 5), [x + px, O[1] + py * .99, O[2] + .155 - py * .13], R, [1, 1, .6]); b.mini = false;
  }
}
/** Relógio redondo sem números: só pontinhos dourados. */
function clock(b: Build, x: number, y: number, r: number) {
  const z = WALL + .05; b.add(wood('mel'), coin(r + .09, .09, .03, 32), [x, y, z], [PI / 2, 0, 0]); b.add(mat.brass(), new THREE.TorusGeometry(r, .035, 8, 32), [x, y, z + .09]); b.add(mat.paint('#fff6e2'), coin(r, .03, .01, 32, true), [x, y, z + .075], [PI / 2, 0, 0]); b.mini = true;
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, q = i % 3 ? .017 : .034; b.add(i % 3 ? M.gold() : mat.paint(C.wine), ball(1, 7, 4), [x + Math.sin(a) * r * .8, y + Math.cos(a) * r * .8, z + .107], [0, 0, 0], [q, q, .01]); }
  for (const [a, l, w] of [[-1.05, .52, .045], [.55, .72, .032]]) b.add(mat.paint('#2b3d5c'), box(w, l * r, .015, .006), [x + Math.sin(a) * l * r / 2, y + Math.cos(a) * l * r / 2, z + .118], [0, 0, -a]); b.add(mat.brass(), ball(.04, 8, 6), [x, y, z + .12]); b.mini = false;
}
/** Sininho de latão com cordinha, ao lado da cozinha. O sino balança. */
function bell(b: Build, obj: THREE.Group) {
  const x = 2.17, y = 2.78, z = WALL + .3; b.add(mat.brass(), box(.09, .3, .03, .012), [x, y - .02, WALL + .02]); b.add(mat.brass(), tube([[0, -.1, 0], [0, .04, .1], [0, .08, .22], [0, 0, .3]], .024, 9, 6), [x, y, WALL]);
  const q = new Build(), o = new THREE.Group(); q.add(mat.brass(), lathe([[.2, -.34], [.215, -.33], [.2, -.3], [.145, -.22], [.125, -.1], [.09, -.04], [.03, -.01], [.03, .02], [0, .03]], 22), [0, 0, 0]); q.add(mat.paint('#6d4a2c'), lathe([[0, -.35], [.19, -.335]], 16), [0, 0, 0], [0, 0, 0], [1, 1, 1]); q.add(mat.brass(), ball(.045, 9, 7), [0, -.36, 0]);
  q.add(mat.paint(C.wine), tube([[0, -.38, 0], [.015, -.6, .01], [-.01, -.8, 0], [0, -.95, 0]], .017, 8, 5)); q.add(mat.paint(C.gold), ball(.04, 8, 6), [0, -.97, 0]); q.add(mat.paint(C.gold), new THREE.CylinderGeometry(.03, .055, .13, 9), [0, -1.05, 0]);
  q.done(o, false); o.position.set(x, y, z); o.userData.moves = true; obj.add(o); return o;
}

export const trem: Room = {
  id: 'trem', hearts: 42,
  sky: { bg: '#fbeed3', sun: '#ffeace', sunPower: 3.1, ambient: .82, bench: '#fff1de' },
  look: {
    id: 'trem', cabinet: '#3c5f8a', trim: '#fbf2e0', fridge: '#9a3f4e', tile: ['#f3e3c0', '#fbf1d8', '#e6d1a6', '#cdb994'], floor: ['#f7ecd6', '#7187a6', '#c9bb9f'],
    stone: ['#e6d8c2', '#d5c3a6', '#f1e7d6', '#a08a68'], jars: ['#f0e4cc', '#e6b04a', '#a84553', '#4a75a4'],
  },
  build({ b, soft, flat, obj }) {
    const land = scenery(flat, obj); shell(b, soft, flat); tables(b); chairs(b); sconces(b, soft); clock(b, 6.32, 3.52, .4);
    const bags = rack(b, obj), sino = bell(b, obj);
    // malas esperando no canto
    bag(b, [2.0, 0, -3.18], .84, .56, .42, C.tan, '#7d4a30'); bag(b, [1.96, .57, -3.2], .64, .42, .36, C.gold, '#8a5232');
    const sh = (x: number, z: number, r: number, k: number, rz = r) => { const c = contact(r, rz, k); c.position.x = x; c.position.z = z; return c; };
    obj.add(fuse(TABLE_X.flatMap(x => [sh(x, TABLE_Z, .62, .3), sh(x, CHAIR_Z, .55, .3)])), fuse([sh(2.0, -3.15, .5, .4, .3)]));
    // sol das janelas do outro lado do vagão, no chão; brilho das arandelas na parede
    const kx = -SUN[0] / SUN[1], kz = -SUN[2] / SUN[1]; obj.add(fuse([-6.9, -4.25, -1.6].map(x => quad([x, .02, .95], [0, 0, 1.35], [kx * 2.2, 0, kz * 2.2], lightMat(.55)))));
    obj.add(fuse(PIER.map(x => quad([x - .8, 1.5, WALL + .07], [1.6, 0, 0], [0, 1.7, 0], lightMat(.3, true)))));
    return t => { land(t); bags.rotation.z = Math.sin(t * 1.3) * .022; bags.rotation.x = Math.sin(t * .9 + 1) * .012; sino.rotation.z = Math.sin(t * 1.7) * .09; };
  },
};
