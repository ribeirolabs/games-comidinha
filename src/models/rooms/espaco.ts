import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { contact, mat } from '../../core/materials';
import { ball, lathe, paint, tube, wobble } from '../../core/shapes';
import { bumps, colorTex, drawTex, hex, memo, mixRGB, normalTex, tileNoise } from '../../core/textures';
import { clamp, mesh, mix, noise3, PI, rng, smoothstep } from '../../core/util';
import { coin, fuse } from '../leve';
import { box, Build, CHAIR_Z, disk, floorSheet, HIGH, KX, lightMat, M as K, plant, quad, SEAT_H, SPAN, SUN, TABLE_H, TABLE_X, TABLE_Z, WALL, wood, type Geo, type R3 } from './kit';
import { roomKey, type Room } from './types';

/** A nave de brinquedo: chapas de aço rebitadas, canos, escotilhas redondas e planetas girando lá fora. */
const key = (n: string) => roomKey('espaco', n);
const C = { cream: '#f6ecd9', warm: '#efe1c8', orange: '#dd7a3c', petrol: '#3a8592', yellow: '#eab54a', red: '#cf5344', lilac: '#a99bc9', dark: '#33405c' };
/** cinzas do casco, do mais claro ao mais escuro */
const G = ['#d3d9df', '#c0c9d2', '#a9b4c0', '#8896a5', '#5a6775'];
const TONE = [C.orange, C.petrol, C.lilac];

const M = { ...K,
  orange: () => mat.paint(C.orange, .62), petrol: () => mat.paint(C.petrol, .62), cream: () => mat.paint(C.cream, .7),
  /** aço escovado e fosco, tingido: riscos finos, manchas leves, nenhum espelho. Uma textura para tudo */
  metal: (color: string) => memo('espaco:metal' + color, () => {
    const map = colorTex(key('aco'), 512, 512, (u, v) => { const k = 232 + (tileNoise(u, v, 3, 6, 2) - .5) * 20 + (noise3(u * 5, v * 230, 3) - .5) * 13 * Math.sin(PI * u) + (noise3(((u + .5) % 1) * 5, v * 230, 9) - .5) * 13 * Math.abs(Math.cos(PI * u)); return [k - 2, k, k + 3]; });
    const m = new THREE.MeshStandardMaterial({ map, color, roughness: .5, metalness: .22, normalMap: bumps.brushed(), normalScale: new THREE.Vector2(.1, .1) }); m.userData.tint = true; return m;
  }),
  /** placas de aço: lisas, com relevo antiderrapante ou em grelha, todas aparafusadas */
  floor: () => memo('espaco:floor', () => {
    const N = 3, A = ['#a3a9b0', '#b0b6bc', '#989fa8'].map(hex), D = hex('#66707b'), kind = [0, 1, 0, 2, 0, 1, 1, 0, 0]; // 0 lisa, 1 antiderrapante, 2 grelha
    const at = (u: number, v: number) => {
      const i = Math.floor(u * N), j = Math.floor(v * N), x = u * N % 1 - .5, y = v * N % 1 - .5, a = Math.abs(x), b = Math.abs(y), R = .04, d = Math.hypot(Math.max(0, a - .49 + R), Math.max(0, b - .49 + R)) - R, k = Math.hypot(a - .43, b - .43), t = kind[i + j * N]; let e = 0;
      if (t === 1 && a < .39 && b < .39) { const X = (x + .5) * 9, Y = (y + .5) * 9, o = (Math.floor(X) + Math.floor(Y)) % 2 ? 1 : -1, p = X % 1 - .5, q = Y % 1 - .5; e = smoothstep(1.1, .7, Math.hypot((p + o * q) / .8, (p - o * q) / .24)); }
      if (t === 2 && a < .37 && b < .37) { const X = (x + .37) / .74 * 2 % 1 - .5, Y = (y + .37) / .74 * 8 % 1 - .5; e = -smoothstep(.02, -.03, Math.hypot(Math.max(0, Math.abs(X) - .32), Y * .25) - .055); }
      return { d, k, e, i, j };
    };
    const map = colorTex(key('piso'), 1024, 1024, (u, v) => {
      const { d, k, e, i, j } = at(u, v), n = .95 + (tileNoise(u, v, 5, 8, 3) - .5) * .2 + (tileNoise(u, v, 40, 3, 2) - .5) * .07; let p = A[(i * 2 + j * 5 + i * j) % 3];
      p = mixRGB(D, p, smoothstep(.002, -.01, d)); if (e > 0) p = mixRGB(p, hex('#cdd2d6'), e * .6); if (e < 0) p = mixRGB(p, hex('#4b5562'), -e); if (k < .026) p = mixRGB(hex('#d3d7da'), D, smoothstep(.013, .024, k)); return [p[0] * n, p[1] * n, p[2] * n];
    });
    const nm = normalTex(key('piso'), 1024, 1024, 3, (u, v) => { const { d, k, e } = at(u, v); return smoothstep(.006, -.012, d) * .7 + e * .5 + smoothstep(.02, .01, k) * .4; });
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.7, .7), roughness: .55, metalness: .3 });
  }),
  /** vidro da cúpula e das escotilhas: um pouco mais visível que o de janela */
  dome: () => memo('espaco:dome', () => new THREE.MeshStandardMaterial({ color: '#e6f3f4', transparent: true, opacity: .16, roughness: .15, depthWrite: false })),
  shine: () => memo('espaco:shine', () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .4, depthWrite: false })),
  /** quatro planetas e um anel numa imagem só; girar é só correr a imagem de lado */
  planets: () => memo('espaco:planets', () => {
    const cr = (() => { const r = rng(8); return Array.from({ length: 26 }, () => [r(), .14 + r() * .72, .02 + r() * r() * .075]); })();
    const map = colorTex(key('planetas'), 1024, 512, (u, v) => {
      const row = Math.min(4, Math.floor(v / .24)), t = (v - row * .24) / .24, n = tileNoise(u, t, 5, row + 2, 4);
      if (row === 4) { const q = (v - .96) / .04; return q < .42 ? hex('#f4d9a4') : q < .56 ? hex('#c98a5c') : hex('#eabf83'); }
      if (row === 0) { const q = t * 7 + (n - .5) * 1.1 + Math.sin(u * PI * 4) * .12, s = ((q % 2) + 2) % 2, k = smoothstep(0, .16, s) * smoothstep(1, .84, s); return mixRGB(hex('#f0a254'), hex('#fbdfae'), k * .9); }
      if (row === 1) { const l = smoothstep(.475, .5, n), sn = smoothstep(.12, .09, t + (n - .5) * .1) + smoothstep(.88, .91, t + (n - .5) * .1); return mixRGB(mixRGB(mixRGB(hex('#4fb3bd'), hex('#79cdd0'), smoothstep(.42, .475, n)), hex('#8fc46c'), l), hex('#fbf6ea'), clamp(sn, 0, 1)); }
      if (row === 2) { let p = mixRGB(hex('#f1e7d2'), hex('#e0d2ba'), n); for (const [x, y, r] of cr) { let dx = Math.abs(u - x); dx = Math.min(dx, 1 - dx) * 2; const d = Math.hypot(dx * Math.sin(PI * y), t - y) / r; if (d < 1.15) p = d < 1 ? mixRGB(hex('#c2b296'), hex('#d3c4a9'), d) : hex('#f8f0de'); } return p; }
      const q = t * 5 + (n - .5) * 2.2, s = .5 + .5 * Math.sin(q * 2.2), e = Math.hypot((u - .3) * 3.2, (t - .6) * 1.6), p = mixRGB(hex('#d9708c'), hex('#f3a9a0'), s); return e < .2 ? mixRGB(hex('#f8d3bd'), hex('#e98d8f'), smoothstep(.1, .2, e)) : p;
    });
    return new THREE.MeshStandardMaterial({ map, roughness: .85, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .3, side: THREE.DoubleSide });
  }),
  sky: () => memo('espaco:sky', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.25, 1.3), map: drawTex(key('ceu'), 1024, 1024, (g, w, h) => {
    const r = rng(21), s = g.createLinearGradient(0, 0, w * .3, h); for (const [t, c] of [[0, '#3f3f8c'], [.45, '#5a4fa6'], [.75, '#7560b8'], [1, '#4d57ab']] as const) s.addColorStop(t, c); g.fillStyle = s; g.fillRect(0, 0, w, h);
    // nuvens de cor, bem lavadas
    for (const [x, y, R, c] of [[.2, .82, .3, '222,130,190'], [.72, .74, .3, '96,150,225'], [.5, .3, .34, '205,120,190'], [.12, .3, .28, '90,150,220'], [.9, .2, .25, '150,110,210'], [.45, .93, .2, '120,190,230']] as const) for (let i = 0; i < 7; i++) {
      const X = (x + (r() - .5) * .3) * w, Y = (y + (r() - .5) * .14) * h, q = R * w * (.35 + r() * .5), o = g.createRadialGradient(X, Y, 0, X, Y, q); o.addColorStop(0, `rgba(${c},.2)`); o.addColorStop(1, `rgba(${c},0)`); g.fillStyle = o; g.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(255,248,232,${.35 + r() * .6})`; g.beginPath(); g.arc(r() * w, r() * h, .7 + r() * 1.5, 0, 7); g.fill(); }
    // estrelas de quatro pontas, grandes e poucas
    for (let i = 0; i < 46; i++) { const x = r() * w, y = r() * h, q = 6 + r() * 9; g.fillStyle = ['#fff6dc', '#ffe39a', '#ffffff'][i % 3]; g.beginPath(); for (let k = 0; k < 4; k++) { const a = k * PI / 2; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); g.quadraticCurveTo(x, y, x + Math.cos(a + PI / 2) * q, y + Math.sin(a + PI / 2) * q); } g.fill(); }
  }) })),
  /** luzinhas do painel: cada uma acende e apaga no seu tempo, sem objeto novo */
  leds: () => memo('espaco:leds', () => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true }); m.userData.t = { value: 0 };
    m.onBeforeCompile = s => { s.uniforms.uT = m.userData.t; s.vertexShader = 'attribute float sway;uniform float uT;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb*=.5+.75*smoothstep(-.3,.6,sin(uT*1.1+sway*6.283));'); };
    return m;
  }),
  comet: () => memo('espaco:comet', () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })),
  /** sol que entra pela escotilha: um círculo de luz */
  round: () => memo('espaco:round', () => {
    const map = drawTex(key('luz'), 128, 128, (g, w) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, w); const q = g.createRadialGradient(64, 64, 0, 64, 64, 62); q.addColorStop(0, '#e8e8e8'); q.addColorStop(.82, '#d0d0d0'); q.addColorStop(1, '#000'); g.fillStyle = q; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); }, false);
    const m = lightMat(.6, true).clone(); m.map = map; m.color.setRGB(.36, .3, .21); m.userData = { c: m.color.clone() }; return m;
  }),
};

// ---- casco ----
const WINS: R3[] = [[-3.275, 2.62, 1.02], [-.62, 2.62, 1.02], [-1.945, 6.75, 2.02]]; // x, y e raio do vidro
const COL = 2.65, X0 = -4.6, ROWS = [0, 1.02, 1.3, 3.95, 6.75, 9.55, 9.83, 12.5, 16.5, 21, HIGH];

/** Retângulo de cantos redondos, centrado. */
function rr(w: number, h: number, r: number, s: THREE.Shape | THREE.Path = new THREE.Shape()) {
  const x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -PI / 2, 0, false); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, PI / 2, false); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, PI / 2, PI, false); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, PI, PI * 1.5, false); return s;
}
/** Chapa estofada, leve: frente, chanfro e lado (d=0: sem lado, para o que encosta na parede). A normal do chanfro vira aos poucos, então parece macia. */
function slab(w: number, h: number, r: number, d = 0, bev = .035, hole = 0, seg = 4): Geo {
  const inn = rr(w - bev * 2, h - bev * 2, Math.max(.01, r - bev)) as THREE.Shape, out = (rr(w, h, r) as THREE.Shape).getPoints(seg), ip = inn.getPoints(seg), n = ip.length; if (hole) { const p = new THREE.Path(); p.absarc(0, 0, hole, 0, PI * 2, true); inn.holes.push(p); }
  const f = new THREE.ShapeGeometry(inn, hole ? 40 : seg).translate(0, 0, d + bev), P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [], rings = d ? 3 : 2;
  for (let i = 0; i < n; i++) { // direção para fora a partir dos vizinhos
    const a = out[(i + n - 1) % n], c = out[(i + 1) % n], l = Math.hypot(c.x - a.x, c.y - a.y) || 1, nx = (c.y - a.y) / l, ny = -(c.x - a.x) / l;
    for (let k = 0; k < rings; k++) { const q = k ? out[i] : ip[i], z = [d + bev, d, 0][k], t = [.25, .9, 1][k]; P.push(q.x, q.y, z); N.push(nx * t, ny * t, Math.sqrt(1 - t * t)); U.push(q.x, q.y + z); }
    for (let k = 0; k < rings - 1; k++) { const A = i * rings + k, B = (i + 1) % n * rings + k; I.push(A, A + 1, B, A + 1, B + 1, B); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return mergeGeometries([f, g]);
}
/** Cabeça de rebite: meia bolinha de poucos lados, virada para a sala. */
const rivet = (r: number) => new THREE.SphereGeometry(r, 5, 2, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, .7);
function shell(b: Build, flat: Build) {
  // fundo escuro das emendas, com as três aberturas
  const s = new THREE.Shape([[-SPAN, 0], [SPAN, 0], [SPAN, HIGH], [-SPAN, HIGH]].map(p => new THREE.Vector2(p[0], p[1])));
  for (const [x, y, r] of WINS) { const p = new THREE.Path(); p.absarc(x, y, r + .06, 0, PI * 2, true); s.holes.push(p); }
  flat.add(M.metal(G[4]), new THREE.ShapeGeometry(s, 40), [0, 0, WALL - .01]);
  const nail = M.metal('#e3e6e8'), rv = rivet(.03), tones = [G[1], G[0], G[2], G[1], G[3]];
  const put = (x0: number, x1: number, y0: number, y1: number, i: number) => {
    const w = x1 - x0 - .03, h = y1 - y0 - .03, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; flat.add(M.metal(tones[i % 5]), slab(w, h, .06, 0, .028, 0, 2), [cx, cy, WALL]);
    if (x0 > -7.5 && x1 < 9 && y1 < 9.6) for (const sx of [-1, 1]) for (let k = 0, n = h > 1.9 ? 3 : 2; k < n; k++) flat.add(nail, rv.clone(), [cx + sx * (w / 2 - .1), cy + (k / (n - 1) * 2 - 1) * (h / 2 - .1), WALL + .028]);
  };
  ROWS.slice(1).forEach((y1, j) => {
    const y0 = ROWS[j], band = y1 - y0 < .3;
    if (band) { // duas faixas pintadas que dão a volta na nave
      const x1 = y0 > 3 ? SPAN : KX, w = x1 + SPAN, x = (x1 - SPAN) / 2; b.add(M.petrol(), box(w, .155, .11, .03), [x, y0 + .09, WALL + .04]); b.add(M.orange(), box(w, .085, .09, .025), [x, y0 + .22, WALL + .04]); return;
    }
    for (let c = -5; c < 8; c++) {
      let x0 = X0 + c * COL, x1 = x0 + COL; const i = c * 2 + j * 3 + 40, far = c < -2 || c > 5;
      if ((y1 > 4 && y0 < 9.5 || j === 2) && (c === 0 || c === 1)) continue; // escotilhas
      if (far && c % 2) continue; if (far) x1 += COL;
      if (x0 < KX && x1 > KX) { put(x0, KX - .09, y0, y1, i); if (y1 > 2.7) put(KX + .1, x1, Math.max(y0, 2.68), y1, i + 1); continue; }
      if (x0 > KX) { if (y1 > 2.7) put(x0, x1, Math.max(y0, 2.68), y1, i); }
      else if (h2(i) && y1 - y0 > 2 && !far) { const m = mix(y0, y1, .38); put(x0, x1, y0, m, i + 2); put(x0, x1, m, y1, i); } // chapa emendada
      else put(x0, x1, y0, y1, i);
    }
  });
  for (const [x, y, r] of WINS) { const S = r > 1.5 ? 5.6 : COL, W = r > 1.5 ? 5.3 : COL; flat.add(M.metal(r > 1.5 ? G[1] : G[0]), slab(W - .03, S - .03, .06, 0, .028, r + .1, 2), [x, y, WALL]); for (const sx of [-1, 1]) for (const sy of [-1, 1]) flat.add(nail, rivet(.04), [x + sx * (W / 2 - .14), y + sy * (S / 2 - .14), WALL + .028]); }
  // nervuras do casco, com parafusos: seguram as luminárias das pontas
  for (const x of [X0, X0 + 2 * COL]) { b.add(M.metal(G[2]), box(.2, HIGH, .1, .03), [x, HIGH / 2, WALL + .05]); for (let i = 0; i < 9; i++) flat.add(nail, rivet(.038), [x, .55 + i * 1.12, WALL + .1]); }
  b.add(M.metal(G[4]), box(KX + SPAN, .16, .1, .03), [(KX - SPAN) / 2, .08, WALL + .1]);
  flat.add(M.floor(), floorSheet(-SPAN, KX, WALL, 34, 4.2));
  flat.add(M.sky(), new THREE.PlaneGeometry(12, 12), [-2, 4.4, -4.95]);
}
const h2 = (i: number) => i % 4 < 2;
/** Volante de abrir e fechar, de frente para a sala. */
function wheel(b: Build, x: number, y: number, z: number, r: number, m: THREE.Material) {
  b.add(m, new THREE.TorusGeometry(r, r * .15, 6, 20), [x, y, z]); b.mini = true; for (let k = 0; k < 3; k++) b.add(m, new THREE.CylinderGeometry(r * .1, r * .1, r * 2, 6, 1, true), [x, y, z - .005], [0, 0, k * PI / 3]); b.add(M.metal(G[0]), coin(r * .26, .06, .02, 12, true), [x, y, z - .02], [PI / 2, 0, 0]); b.mini = false;
}
/** Grade de ventilação: moldura e lâminas inclinadas. */
function vent(b: Build, x: number, y: number, w: number, h: number, n: number) {
  b.add(M.metal(G[2]), slab(w, h, .08, .03, .03, 0, 3), [x, y, WALL + .03]); b.mini = true; b.add(M.metal('#3d4754'), new THREE.PlaneGeometry(w - .2, h - .2), [x, y, WALL + .092]);
  for (let i = 0; i < n; i++) b.add(M.metal(G[0]), box(w - .2, (h - .2) / n * .62, .02, .006), [x, y + ((i + .5) / n - .5) * (h - .2), WALL + .105], [.5, 0, 0]);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.add(M.metal('#e3e6e8'), rivet(.026), [x + sx * (w / 2 - .06), y + sy * (h / 2 - .06), WALL + .09]); b.mini = false;
}
/** Canos, registro, duto da cozinha, grades e a porta-escotilha: poucos e grandes. */
function pipes(b: Build) {
  const st = M.metal('#c3c9ce'), dk = M.metal(G[3]), z = WALL + .24, run = (y: number, r: number, m: THREE.Material, x0: number, x1: number) => b.add(m, new THREE.CylinderGeometry(r, r, x1 - x0, 12, 1, true).rotateZ(PI / 2), [(x0 + x1) / 2, y, z]);
  const joint = (x: number, y: number, r: number) => b.add(dk, coin(r * 1.42, .11, .025, 14, true), [x + .055, y, z], [0, 0, PI / 2]);
  run(.72, .1, st, -5.1, .98); run(.44, .065, M.metal('#c9a27c'), -5.1, .98); // o de baixo é cobre fosco
  b.mini = true; for (const [y, r] of [[.72, .1], [.44, .065]]) { for (const x of [-4.75, -2.7, -1.25, .05]) joint(x, y, r); b.add(y > .5 ? st : M.metal('#c9a27c'), tube([[.96, y, z], [1.08, y, z], [1.13, y, z - .05], [1.13, y, z - .24]], r, 8, 12), [0, 0, 0]); b.add(dk, coin(r * 1.7, .05, .015, 14, true), [1.13, y, WALL + .03], [PI / 2, 0, 0]); } b.mini = false;
  b.add(dk, new THREE.CylinderGeometry(.05, .05, .2, 8, 1, true), [-.62, .72, z + .14], [PI / 2, 0, 0]); b.add(dk, ball(.15, 10, 7), [-.62, .72, z]); wheel(b, -.62, .72, z + .26, .23, M.orange());
  // duto grosso por cima da cozinha
  const dy = 3.42, dz = WALL + .34, R = .25; b.add(M.metal(G[0]), new THREE.CylinderGeometry(R, R, SPAN - KX - .1, 16, 1, true).rotateZ(PI / 2), [(SPAN + KX + .1) / 2, dy, dz]); b.mini = true; for (let i = 0; i < 5; i++) { const x = KX + .3 + i * 1.12; b.add(i % 3 ? M.metal(G[2]) : M.orange(), coin(R + .035, .1, .025, 16, true), [x + .05, dy, dz], [0, 0, PI / 2]); } b.mini = false;
  vent(b, 1.63, .58, .84, .62, 5); vent(b, 3.5, 5.3, 1.25, 1.1, 5);
  // porta-escotilha no alto: aparece com a tela em pé
  const hx = 1.63, hy = 6.6; b.add(M.metal(G[3]), slab(1.5, 2.3, .5, .05, .04), [hx, hy, WALL + .03]); b.mini = true; b.add(M.metal(G[0]), slab(1.22, 2.02, .4, .1, .05), [hx, hy, WALL + .08]); b.add(M.orange(), slab(.9, .1, .04, .02, .015), [hx, hy + .62, WALL + .22]); b.mini = false; wheel(b, hx, hy - .1, WALL + .36, .33, M.orange()); b.add(dk, coin(.09, .16, .02, 12, true), [hx, hy - .1, WALL + .2], [PI / 2, 0, 0]);
  for (const sy of [-1, 1]) b.add(dk, box(.2, .34, .14, .03), [hx - .66, hy + sy * .6, WALL + .16]);
}
/** Escotilha: aro grosso de aço com parafusos e um filete laranja junto do vidro. */
function porthole(b: Build, soft: Build, [x, y, r]: R3) {
  const k = r > 1.5 ? 1.5 : 1, seg = r > 1.5 ? 48 : 36, ring = (p: number[][], m: THREE.Material) => b.add(m, lathe(p, seg).rotateX(PI / 2), [x, y, WALL]);
  ring([[r + .26 * k, .02], [r + .26 * k, .1], [r + .225 * k, .145], [r + .1, .17], [r + .07, .15]], M.metal(G[2]));
  ring([[r + .09, .13], [r + .075, .165], [r + .045, .175], [r + .015, .16], [r + .005, .12]], M.orange());
  ring([[r + .02, .13], [r - .02, .09], [r - .045 * k, .03], [r - .045 * k, -.3]], M.metal(G[0]));
  b.mini = true; const n = r > 1.5 ? 16 : 10; for (let i = 0; i < n; i++) { const a = (i + .5) / n * PI * 2, q = r + .175 * k; b.add(M.metal('#e6e9eb'), rivet(.045 * k), [x + Math.cos(a) * q, y + Math.sin(a) * q, WALL + .15]); } b.mini = false;
  soft.add(M.glass(), new THREE.CircleGeometry(r, seg), [x, y, WALL - .06]);
  // reflexo do vidro: dois arcos curtos
  soft.add(M.shine(), new THREE.RingGeometry(r * .82, r * .87, 14, 1, PI * .62, PI * .22), [x, y, WALL - .05]); soft.add(M.shine(), new THREE.RingGeometry(r * .82, r * .87, 5, 1, PI * .88, PI * .05), [x, y, WALL - .05]);
}
/** Planetas do lado de fora, todos numa malha só. Cada um usa a sua faixa da imagem. */
function planets() {
  const l: THREE.Mesh[] = [], add = (row: number, x: number, y: number, r: number, tilt: number, off = 0, z = -4.4) => {
    const g = ball(r, r > .4 ? 24 : 12, r > .4 ? 14 : 8), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + off, 1 - (row + clamp(1 - uv.getY(i), .03, .97)) * .24); l.push(mesh(g, M.planets(), [x, y, z], [.15, 0, tilt], [1, 1, .6]));
  };
  const ring = (x: number, y: number, r0: number, r1: number, tilt: number, z = -4.4) => { const g = new THREE.RingGeometry(r0, r1, 40, 2), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0, .04 * (1 - clamp((Math.hypot(p.getX(i), p.getY(i)) - r0) / (r1 - r0), .08, .92))); l.push(mesh(g, M.planets(), [x, y, z], [-PI / 2 + .42, tilt, 0])); };
  add(0, -3.35, 2.22, .47, -.3); ring(-3.35, 2.22, .6, .86, -.3); add(3, -2.62, 2.86, .15, .2, .2); 
  add(1, -.86, 2.08, .5, .3); add(2, -.1, 2.72, .2, 0);
  add(3, -2.55, 6.25, .98, .35, .1); add(2, -.95, 7.7, .36, 0, .4); add(0, -.75, 5.75, .3, .35, .3); ring(-.75, 5.75, .39, .55, .35); add(1, -1.85, 8.1, .2, 0, .5);
  const o = fuse(l); o.userData.noShadow = true; o.castShadow = o.receiveShadow = false; return o;
}
/** Cometa: cabeça clara e cauda que some; a ponta aponta para a esquerda. */
function comet() {
  const g = new THREE.PlaneGeometry(1, 1, 22, 6), p = g.attributes.position, c = new Float32Array(p.count * 4), A = new THREE.Color('#ffe9a0'), B = new THREE.Color('#ffab7a'), q = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const t = (p.getX(i) + .5) ** 2, v = p.getY(i) * 2, w = .09 * (t < .09 ? Math.sqrt(1 - (1 - t / .09) ** 2) : 1 - (t - .09) * .75); p.setXYZ(i, t * 1.25, v * w, 0); q.copy(A).lerp(B, clamp(t * 1.6, 0, 1)); q.toArray(c, i * 4); c[i * 4 + 3] = (t < .1 ? 1 : (1 - (t - .1) / .9) ** 1.7 * .85) * (1 - Math.abs(v) ** 3 * (t < .1 ? 0 : .9)); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4)); const o = new THREE.Mesh(g, M.comet()); o.rotation.z = -.113; o.userData.noShadow = o.userData.moves = true; o.position.set(-3, 2, -4.75); return o;
}

// ---- móveis ----
const star = (R: number, k = .5, s = new THREE.Shape()) => { for (let i = 0; i < 10; i++) { const a = PI / 2 + i * PI / 5, q = i % 2 ? R * k : R, x = Math.cos(a) * q, y = Math.sin(a) * q; i ? s.lineTo(x, y) : s.moveTo(x, y); } s.closePath(); return s; };
const starGeo = (R: number, d = .03) => new THREE.ExtrudeGeometry(star(R), { depth: d, bevelEnabled: true, bevelSize: R * .16, bevelThickness: d * .7, bevelSegments: 1 });
/** Anel achatado em volta de um planetinha. */
const hoop = (r: number, w: number, h = .02, seg = 22) => lathe([[r, -h], [r + w, 0], [r, h], [r - .004, 0], [r, -h]], seg);

function tables(b: Build) {
  const cream = M.metal(G[0]);
  TABLE_X.forEach((x, i) => {
    b.add(wood('claro'), disk(i), [x, TABLE_H - .07, TABLE_Z], [0, .12 * (i - 1), 0]); b.mini = true; b.add(mat.paint(TONE[i], .6), coin(.8, .075, .03, 30, true), [x, TABLE_H - .14, TABLE_Z]); b.mini = false;
    // pé de taça: um só, de base redonda
    b.add(cream, lathe([[0, .64], [.36, .64], [.2, .58], [.105, .46], [.08, .32], [.095, .2], [.17, .11], [.34, .065], [.46, .05], [.485, .03], [.485, 0]].reverse(), 22), [x, .03, TABLE_Z]); b.add(mat.paint(TONE[i], .6), coin(.53, .035, .012, 26, true), [x, .012, TABLE_Z]); b.mini = true; b.add(mat.paint(TONE[i], .6), new THREE.TorusGeometry(.1, .026, 5, 14), [x, .34, TABLE_Z], [PI / 2, 0, 0]);
    // planetinha de anel num potinho, atrás e à direita
    const v: R3 = [x + .62, TABLE_H, TABLE_Z - .32], [c, d] = [[C.petrol, C.yellow], [C.orange, C.cream], [C.yellow, C.lilac]][i];
    b.add(mat.ceramic(C.cream, .5), wobble(lathe([[0, 0], [.07, 0], [.08, .02], [.066, .075], [.03, .1], [0, .104]], 12), .002, 9), v); b.add(mat.brass(), new THREE.CylinderGeometry(.011, .011, .14, 6, 1, true), [v[0], v[1] + .15, v[2]]);
    b.mini = false; b.add(mat.paint(c, .6), ball(.095, 13, 8), [v[0], v[1] + .285, v[2]]); b.add(mat.paint(d, .6), hoop(.122, .05, .012, 18), [v[0], v[1] + .285, v[2]], [.3, 0, -.32]);
  });
}
/** Casca de ovo aberta na frente: ang em volta das costas, h de baixo para cima. off = para dentro. */
function egg(off: number, back: boolean) {
  const nu = 16, nv = 6, P: number[] = [], U: number[] = [], I: number[] = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const a = mix(-1.5, 1.5, i / nu), top = mix(1.4, .7, smoothstep(.35, 1.4, Math.abs(a))), y0 = .3, y = mix(y0 + off, top - off * .6, j / nv), t = (y - y0) / 1.2, R = (.2 + .31 * Math.sin(Math.min(1, t * 2.6) * PI / 2) - .2 * Math.max(0, t - .4) ** 1.7) - off;
    P.push(Math.sin(a) * R * 1.04, y, -Math.cos(a) * R - .04 - Math.max(0, t - .3) * .16); U.push(i / nu * 2, y);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, d = a + nv + 1; back ? I.push(a, a + 1, d, d, a + 1, d + 1) : I.push(a, d, a + 1, d, d + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const rim: R3[] = []; for (let j = 0; j <= nv; j += 3) rim.push(P.slice(j * 3, j * 3 + 3)); for (let i = 2; i < nu; i += 2) rim.push(P.slice((i * (nv + 1) + nv) * 3, (i * (nv + 1) + nv) * 3 + 3)); for (let j = nv; j >= 0; j -= 3) rim.push(P.slice((nu * (nv + 1) + j) * 3, (nu * (nv + 1) + j) * 3 + 3));
  return { g: g as Geo, rim };
}
/** Cadeira-ovo de pé redondo, com uma estrela no encosto. */
function chairs(b: Build) {
  const out = egg(0, true), inn = egg(.05, false), mid = egg(.025, false);
  TABLE_X.forEach((x, i) => {
    const z = CHAIR_Z, pad = mat.cloth(TONE[i], 3), cr = mat.enamel('#e4e5e3');
    b.add(cr, out.g.clone(), [x, 0, z]); b.mini = true; b.add(pad, inn.g.clone(), [x, 0, z]); b.add(cr, tube(mid.rim, .036, 34, 6), [x, 0, z]);
    b.add(cr, lathe([[0, .24], [.2, .26], [.42, .35], [.45, .4], [.42, .43], [0, .43]], 18), [x, 0, z]); b.add(pad, wobble(ball(1, 16, 8), .015, 2, x), [x, SEAT_H - .07, z + .02], [0, 0, 0], [.42, .075, .4]);
    b.add(M.metal(G[0]), lathe([[.4, 0], [.4, .025], [.36, .045], [.14, .08], [.075, .15], [.075, .3]], 18), [x, .01, z]);
    b.add(mat.paint(C.yellow, .6), starGeo(.125), [x, 1.06, z - .535], [-.2, 0, 0]); b.mini = false;
  });
}
/** Luminárias: três planetas de brinquedo, com a luz saindo por baixo. */
function pendants(b: Build, soft: Build, obj: THREE.Group) {
  const halo: THREE.Mesh[] = [];
  TABLE_X.forEach((x, i) => {
    const y = 3.72, z = -2.98, R = .29, c = [[C.orange, '#f0b46a'], [C.petrol, '#6fb3b0'], [C.lilac, '#cdbfe0']][i], pts = Array.from({ length: 12 }, (_, k) => { const a = mix(-1.05, PI / 2, k / 11); return [Math.cos(a) * R, Math.sin(a) * R]; }), A = new THREE.Color(c[0]), B = new THREE.Color(c[1]);
    // faixas do planeta pintadas nos vértices
    const g = lathe([[R * .4, -R * .84], ...pts], 22); b.add(memo('espaco:lampPaint', () => { const m = mat.paint('#ffffff', .65).clone(); m.vertexColors = true; return m; }), paint(g, (_x, py, _z, _n, o) => { const k = py / R; o.copy(k > .3 && k < .62 || k < -.2 && k > -.5 ? B : A); }), [x, y, z], [0, 0, 0]);
    b.add(mat.paint(i === 1 ? C.orange : C.yellow, .6), hoop(.4, .15, .022, 28), [x, y - .01, z], [.16, 0, [-.2, .2, -.2][i]]);
    b.mini = true; b.add(mat.brass(), coin(.05, .07, .012, 9, true), [x, y + R - .01, z]); 
    // braço curvo preso na parede: fio comprido cruzaria a escotilha grande
    b.add(M.metal(G[1]), tube([[0, y + R + .04, z], [0, y + R + .16, z - .06], [0, y + R + .21, z - .28], [0, y + R + .1, WALL + .1]], .032, 12, 7), [x, 0, 0]); b.add(mat.paint(TONE[(i + 1) % 3], .6), coin(.12, .05, .018, 16, true), [x, y + R + .1, WALL + .05], [PI / 2, 0, 0]); b.mini = false; soft.add(M.bulb(), ball(.125, 12, 6), [x, y - .235, z]);
    halo.push(quad([x - 1, 2.4, WALL + .075], [2, 0, 0], [0, 1.9, 0], lightMat(.13, true)));
  });
  obj.add(fuse(halo));
}

// ---- brinquedos do salão ----
/** Painel de comando: botões grandes, alavanca, luzinhas; em cima, a prateleira do foguete. */
function consoleDesk(b: Build, soft: Build) {
  const x = -6.12, z = WALL + .5, W = 1.75, pet = M.petrol(), cr = M.metal('#d9dcde');
  b.add(M.metal(G[2]), slab(W, .86, .1, .62, .035), [x, .5, WALL + .1]); b.add(M.orange(), box(W - .3, .09, .04, .015), [x, .28, WALL + .8]); b.add(mat.paint(C.dark), box(W - .2, .1, .6, .02), [x, .05, z - .06]);
  // tampo inclinado
  const T: R3 = [x, 1.03, z + .02], rx = -PI / 2 + .42, on = (px: number, py: number, d = 0): R3 => { const s = Math.sin(rx), c = Math.cos(rx), D = .1 + d; return [T[0] + px, T[1] + py * c - D * s, T[2] + py * s + D * c]; };
  b.add(cr, slab(W + .1, .78, .16, .08, .03), T, [rx, 0, 0]);
  b.mini = true; const btn = (px: number, py: number, r: number, c: string) => { b.add(mat.paint(C.dark), coin(r + .035, .03, .01, 16, true), on(px, py), [rx + PI / 2, 0, 0]); b.add(mat.enamel(c), lathe([[r, 0], [r, .035], [r * .8, .065], [r * .4, .083], [0, .088]], 16), on(px, py, .02), [rx + PI / 2, 0, 0]); };
  btn(-.62, -.13, .15, C.red); btn(-.22, -.13, .15, C.yellow); btn(.18, -.13, .15, '#4fa39b'); [C.orange, C.lilac, C.yellow, C.red].forEach((c, i) => btn(-.68 + i * .27, .19, .075, c));
  // alavanca de bolinha
  b.add(mat.paint(C.dark), slab(.16, .5, .07, .015, .01), on(.62, 0), [rx, 0, 0]); { const p = on(.62, .02), q: R3 = [p[0], p[1] + .27, p[2] + .06]; b.add(M.metal(G[0]), tube([p, q], .025, 1, 8), [0, 0, 0]); b.add(mat.enamel(C.red), ball(.085, 12, 8), q); }
  // quadro na parede: radar redondo e luzinhas
  b.add(cr, slab(W + .1, .86, .2, .06, .035), [x, 1.79, WALL + .06]); b.add(pet, slab(W - .1, .7, .15, .015, .012), [x, 1.79, WALL + .15]);
  const rx0 = x - .5, ry = 1.79; b.add(mat.paint(C.dark), coin(.27, .02, .008, 26, true), [rx0, ry, WALL + .18], [PI / 2, 0, 0]); for (const r of [.1, .19]) b.add(mat.paint('#6fc0b4'), new THREE.RingGeometry(r - .008, r + .008, 22), [rx0, ry, WALL + .203]); b.add(M.orange(), new THREE.TorusGeometry(.275, .034, 6, 24), [rx0, ry, WALL + .195]);
  const led = (g: Geo, c: string, ph: number) => { const q = new THREE.Color(c); paint(g, (_x, _y, _z, _n, o) => { o.copy(q); }); g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(ph), 1)); return g; }, L = ['#ffd45e', '#ff8c5a', '#7fe0cf', '#ffa9b8', '#fff0c0'], r = rng(4);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) { const p: R3 = [x + .0 + i * .165, ry + .2 - j * .2, WALL + .19]; b.add(mat.paint(C.dark), coin(.062, .02, .006, 10, true), [p[0], p[1], p[2] - .01], [PI / 2, 0, 0]); soft.add(M.leds(), led(ball(.045, 7, 5), L[(i * 2 + j * 3) % 5], r()), [p[0], p[1], p[2] + .01]); }
  [[.09, .1, 0], [-.12, .13, .3], [.03, -.15, .6]].forEach(([dx, dy, ph]) => soft.add(M.leds(), led(starGeo(.022, .006), '#ffd45e', ph), [rx0 + dx, ry + dy, WALL + .205]));
  // prateleira com o foguetinho
  b.mini = false; const sy = 2.42; b.add(M.metal(G[1]), box(W, .09, .42, .03), [x, sy, WALL + .27]); for (const s of [-1, 1]) b.add(M.orange(), box(.08, .16, .3, .025), [x + s * .6, sy - .1, WALL + .22]);
  rocket(b, x - .22, sy + .045, WALL + .3, 1); // e um planetinha de madeira
  b.add(mat.paint(C.dark), coin(.1, .05, .015, 16), [x + .5, sy + .045, WALL + .3]); b.add(mat.brass(), new THREE.CylinderGeometry(.014, .014, .1, 6, 1, true), [x + .5, sy + .14, WALL + .3]); b.add(mat.paint(C.lilac, .6), ball(.17, 16, 10), [x + .5, sy + .33, WALL + .3]); b.add(mat.paint(C.yellow, .6), hoop(.21, .09, .015, 22), [x + .5, sy + .33, WALL + .3], [.32, 0, .3]);
}
function rocket(b: Build, x: number, y: number, z: number, s: number) {
  const S: R3 = [s, s, s], body = [[.13, .2], [.19, .32], [.225, .5], [.22, .68], [.185, .84]], at = (g: Geo, m: THREE.Material, p: R3 = [0, 0, 0], r: R3 = [0, 0, 0]) => b.add(m, g, [x + p[0] * s, y + p[1] * s, z + p[2] * s], r, S);
  at(lathe(body, 20), mat.enamel(C.cream)); at(lathe([[.192, .825], [.192, .85], [.15, .98], [.08, 1.09], [.035, 1.13], [0, 1.14]], 20), M.orange()); at(lathe([[.0, .12], [.1, .12], [.14, .2], [.13, .23]], 14), mat.paint(C.dark)); at(new THREE.TorusGeometry(.212, .018, 5, 20), M.petrol(), [0, .37, 0], [PI / 2, 0, 0]);
  const f = new THREE.Shape(); f.moveTo(.12, .42); f.quadraticCurveTo(.34, .34, .33, 0); f.quadraticCurveTo(.26, .13, .1, .2); f.closePath();
  for (const a of [PI / 2 * 3, PI / 6, PI * 5 / 6]) at(new THREE.ExtrudeGeometry(f, { depth: .035, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 1, curveSegments: 5 }).translate(0, .015, -.017), M.petrol(), [0, 0, 0], [0, a, 0]);
  at(new THREE.TorusGeometry(.085, .024, 6, 16), M.orange(), [0, .63, .215]); at(new THREE.CircleGeometry(.085, 20), mat.paint('#7cc3cb', .4), [0, .63, .22]);
}
/** Plantinha protegida numa cúpula de vidro. */
function terrarium(b: Build, soft: Build, x: number, z: number) {
  b.add(M.orange(), lathe([[.36, 0], [.36, .05], [.26, .1], [.2, .24], [.22, .4], [.34, .48], [.42, .5], [.42, .56], [0, .56]], 24), [x, 0, z]); b.add(M.metal(G[0]), coin(.4, .05, .02, 26, true), [x, .55, z]);
  plant(b, soft, x, z, .56, 7, 12, .575, 1, C.cream); b.add(mat.brass(), new THREE.TorusGeometry(.35, .02, 5, 26), [x, .61, z], [PI / 2, 0, 0]);
  soft.add(M.dome(), lathe([[.345, 0], [.345, .34], [.32, .47], [.25, .59], [.14, .66], [0, .685]], 24), [x, .6, z]); b.mini = true; b.add(mat.brass(), ball(.04, 10, 7), [x, 1.31, z]); b.mini = false;
  const g = new THREE.CylinderGeometry(.35, .35, .3, 5, 1, true, -.75, .28); soft.add(M.shine(), g, [x, .84, z]);
}
/** Traje vazio no cabide, murcho e longe do chão; o capacete fica ao lado, no seu gancho. */
function suit(b: Build, x: number, hx: number) {
  const z = WALL + .24, w = mat.cloth('#f3eee2', 3), o = mat.cloth(C.orange, 3), p = mat.cloth(C.petrol, 3), st = M.metal(G[0]), y = 1.86, hole = mat.paint('#39424f', .9);
  // barra na parede, gancho e cabide
  b.add(M.metal(G[3]), slab(1.42, .16, .06, .03, .02), [(x + hx) / 2, 2.72, WALL + .03]); b.mini = true; b.add(st, tube([[0, 2.72, WALL + .06], [0, 2.72, z + .02], [0, 2.8, z + .06]], .026, 6, 7), [x, 0, 0]);
  b.add(st, tube([[-.04, 2.7, z], [.0, 2.76, z], [.05, 2.72, z], [.02, 2.64, z], [0, 2.56, z], [0, 2.44, z]], .016, 12, 6), [x, 0, 0]); b.mini = false; b.add(wood('mel'), tube([[-.34, 2.29, z], [-.2, 2.38, z], [0, 2.44, z], [.2, 2.38, z], [.34, 2.29, z]], .032, 12, 7), [x, 0, 0]);
  // tronco achatado: ombros caídos, gola aberta
  const body = lathe([[.2, -.42], [.255, -.36], [.27, -.1], [.3, .14], [.32, .32], [.26, .42], [.14, .49]], 20); b.add(w, wobble(body, .03, 4, 4), [x, y, z], [0, 0, 0], [1, 1, .5]); b.add(o, new THREE.TorusGeometry(.14, .034, 6, 18), [x, y + .49, z + .01], [PI / 2 - .35, 0, 0], [1, .62, 1]); b.mini = true; b.add(hole, new THREE.CircleGeometry(.13, 14).rotateX(-PI / 2 + .35), [x, y + .495, z + .015], [0, 0, 0], [1, 1, .62]);
  b.add(o, new THREE.TorusGeometry(.262, .03, 6, 20), [x, y - .2, z], [PI / 2, 0, 0], [1, .54, 1]); b.mini = false;
  for (const s of [-1, 1]) {
    // manga vazia, pendendo reta, e perna curta de barra aberta
    b.add(w, wobble(tube([[s * .27, .32, 0], [s * .37, .1, .01], [s * .39, -.2, .02], [s * .37, -.4, .03]], q => mix(.095, .085, q), 6, 7), .018, 5, s), [x, y, z], [0, 0, 0], [1, 1, .8]); b.add(w, wobble(tube([[s * .12, -.36, 0], [s * .135, -.6, .01], [s * .12, -.86, .02]], q => mix(.125, .1, q), 5, 8), .022, 5, s + 3), [x, y, z], [0, 0, 0], [1, 1, .7]);
    b.mini = true; b.add(o, new THREE.TorusGeometry(.082, .022, 5, 12), [x + s * .37, y - .4, z + .025], [PI / 2, 0, 0], [1, .8, 1]); b.add(p, new THREE.TorusGeometry(.1, .026, 5, 14), [x + s * .12, y - .86, z + .015], [PI / 2, 0, 0], [1, .7, 1]); b.mini = false;
  }
  // caixa do peito com três botões e a mangueira solta
  b.mini = true; b.add(M.petrol(), box(.27, .19, .08, .025), [x, y + .1, z + .165]); [C.red, C.yellow, '#9ad0c8'].forEach((c, i) => b.add(mat.enamel(c), ball(.03, 8, 5), [x - .075 + i * .075, y + .12, z + .21]));
  b.add(M.orange(), tube([[.12, .06, .17], [.25, -.04, .19], [.24, -.3, .17], [.17, -.5, .15]], .022, 10, 6), [x, y, z]); b.mini = false;
  // capacete no gancho, meio de lado
  const hy = 2.28, r = .27, zz = WALL + .34; b.mini = true; b.add(st, tube([[0, 2.72, WALL + .06], [0, 2.72, zz], [0, 2.6, zz + .02], [0, 2.53, zz]], .022, 8, 6), [hx, 0, 0]); b.mini = false; b.add(mat.enamel('#efece4'), ball(r, 22, 14), [hx, hy, zz], [0, 0, 0], [1, .97, .95]); b.mini = true; b.add(M.orange(), new THREE.TorusGeometry(r * .62, .035, 6, 18), [hx, hy - .235, zz], [PI / 2, 0, 0]);
  const Y = -.35, f = (dx: number, dy: number, d: number): R3 => [hx + dx * Math.cos(Y) + d * Math.sin(Y), hy + dy, zz - dx * Math.sin(Y) + d * Math.cos(Y)]; b.add(mat.ceramic('#4b5590', .35), ball(1, 18, 11), f(0, 0, .1), [0, Y, 0], [.205, .165, .175]); b.add(M.orange(), new THREE.TorusGeometry(.195, .025, 6, 24), f(0, 0, .155), [0, Y, 0], [1.03, .84, 1]); b.add(M.petrol(), coin(.065, .05, .015, 12, true), f(.245, 0, 0), [0, Y, -PI / 2]); b.mini = false;
}
/** Pista redonda embaixo de cada mesa e as faixas que cruzam o chão. */
function marks(flat: Build) {
  const m = (c: string) => memo('espaco:mark' + c, () => { const q = mat.paint(c, .8).clone(); q.polygonOffset = true; q.polygonOffsetFactor = -2; return q; }), ring = (r0: number, r1: number) => { const g = new THREE.RingGeometry(r0, r1, 48).rotateX(-PI / 2); return g; };
  TABLE_X.forEach((x, i) => { const z = -1.3; flat.add(m('#c6cacd'), new THREE.CircleGeometry(1.2, 48).rotateX(-PI / 2), [x, .008, z]); flat.add(m(TONE[i]), ring(1.02, 1.2), [x, .012, z]); });
  const L = KX - .06, w = L + SPAN; [[C.petrol, .42, .2], [C.orange, .68, .11]].forEach(([c, z, h]) => flat.add(m(c as string), new THREE.PlaneGeometry(w, h as number).rotateX(-PI / 2), [(L - SPAN) / 2, .01, z as number]));
}

export const espaco: Room = {
  id: 'espaco', hearts: 90,
  sky: { bg: '#c3c8cd', sun: '#ffe8d0', sunPower: 2.9, ambient: .85, bench: '#fff0e2', light: .92 },
  look: {
    id: 'espaco', cabinet: '#cf7440', trim: '#c9ced2', fridge: '#a7b2ba', beam: '#aab2ba', tile: ['#bcc4cc', '#cfd6db', '#a5afb9', '#e6e9eb'], floor: ['#cdd1d4', '#a9b1b9', '#868e97'],
    stone: ['#bcc0c2', '#aab0b4', '#d0d3d3', '#7b8188'], jars: ['#e6e4dc', '#e5b04c', '#d8694a', '#3f8f94'],
  },
  build({ b, soft, flat, obj }) {
    shell(b, flat); WINS.forEach(w => porthole(b, soft, w)); marks(flat); tables(b); chairs(b); pendants(b, soft, obj); consoleDesk(b, soft); terrarium(b, soft, -3.275, -3.0); suit(b, 1.42, 2.12); pipes(b);
    // sombras de contato
    const sh = (x: number, z: number, r: number, k: number) => { const c = contact(r, r, k); c.position.set(x, .018, z); return c; };
    obj.add(fuse([...TABLE_X.flatMap(x => [sh(x, TABLE_Z, .6, .3), sh(x, CHAIR_Z, .5, .3)]), sh(-3.275, -3, .46, .35), sh(-6.5, -3, .6, .3), sh(-5.8, -3, .6, .3)]));
    // sol redondo no chão, na direção de sempre
    const kx = -SUN[0] / SUN[1], kz = -SUN[2] / SUN[1]; obj.add(fuse([-6.2, -3.1, 0].map(x => quad([x, .02, 1.1], [0, 0, 1.7], [kx * 2.5, 0, kz * 2.5], M.round()))));
    const pl = planets(), co = comet(), map = M.planets().map!, em = M.leds(); map.wrapS = THREE.RepeatWrapping; obj.add(pl, co);
    return t => { map.offset.x = -t * .012 % 1; em.userData.t.value = t; const k = (t * .06 + .42) % 1; co.position.x = mix(2.2, -7.5, k); co.position.y = 2.12 + k * 1.1; };
  },
};
