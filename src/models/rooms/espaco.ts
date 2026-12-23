import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { contact, mat } from '../../core/materials';
import { ball, lathe, paint, tube, wobble } from '../../core/shapes';
import { colorTex, drawTex, hex, memo, mixRGB, normalTex, tileNoise } from '../../core/textures';
import { clamp, mesh, mix, PI, rng, smoothstep } from '../../core/util';
import { coin, fuse } from '../leve';
import { box, Build, CHAIR_Z, disk, floorSheet, HIGH, KX, lightMat, M as K, plant, quad, SEAT_H, SPAN, SUN, TABLE_H, TABLE_X, TABLE_Z, WALL, wood, type Geo, type R3 } from './kit';
import { roomKey, type Room } from './types';

/** A nave de brinquedo: painéis creme arredondados, escotilhas redondas e planetas girando lá fora. */
const key = (n: string) => roomKey('espaco', n);
const C = { cream: '#f6ecd9', warm: '#efe1c8', orange: '#dd7a3c', petrol: '#3a8592', yellow: '#eab54a', red: '#cf5344', lilac: '#a99bc9', dark: '#33405c' };
const TONE = [C.orange, C.petrol, C.lilac];

const M = { ...K,
  orange: () => mat.paint(C.orange, .62), petrol: () => mat.paint(C.petrol, .62), cream: () => mat.paint(C.cream, .7),
  /** placas claras de canto redondo, com um rebite em cada canto */
  floor: () => memo('espaco:floor', () => {
    const N = 3, A = ['#dfd1b9', '#d6cab6', '#e5d9c3'].map(hex), G = hex('#a99a83');
    const at = (u: number, v: number) => { const a = Math.abs(u * N % 1 - .5), b = Math.abs(v * N % 1 - .5), R = .09, d = Math.hypot(Math.max(0, a - .485 + R), Math.max(0, b - .485 + R)) - R; return { d, k: Math.hypot(a - .39, b - .39) }; };
    const map = colorTex(key('placa'), 1024, 1024, (u, v) => {
      const { d, k } = at(u, v), i = Math.floor(u * N), j = Math.floor(v * N), n = .93 + tileNoise(u, v, 26, 3, 3) * .1 + tileNoise(u, v, 5, 8, 2) * .06; let p = A[(i * 2 + j * 5 + i * j) % 3];
      p = mixRGB(G, p, smoothstep(.004, -.012, d)); if (k < .03) p = mixRGB(hex('#cbb894'), p, smoothstep(.017, .029, k)); return [p[0] * n, p[1] * n, p[2] * n];
    });
    const nm = normalTex(key('placa'), 512, 512, 3, (u, v) => { const { d, k } = at(u, v); return smoothstep(.01, -.02, d) * .8 + smoothstep(.026, .01, k) * .35 + tileNoise(u, v, 26, 3, 3) * .1; });
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.6, .6), roughness: .78 });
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
    const m = lightMat(.6, true).clone(); m.map = map; m.color.setRGB(.8, .64, .42); m.userData = { c: m.color.clone() }; return m;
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
function shell(b: Build, flat: Build) {
  // fundo dos vãos entre os painéis, com as três aberturas
  const s = new THREE.Shape([[-SPAN, 0], [SPAN, 0], [SPAN, HIGH], [-SPAN, HIGH]].map(p => new THREE.Vector2(p[0], p[1])));
  for (const [x, y, r] of WINS) { const p = new THREE.Path(); p.absarc(x, y, r + .06, 0, PI * 2, true); s.holes.push(p); }
  flat.add(mat.paint('#cdb796', .9), new THREE.ShapeGeometry(s, 40), [0, 0, WALL - .01]);
  const tones = [C.cream, C.warm, '#f9f1e2'], put = (x0: number, x1: number, y0: number, y1: number, i: number) => { const w = x1 - x0 - .035, h = y1 - y0 - .035; flat.add(mat.paint(tones[i % 3], .72), slab(w, h, Math.min(.16, h * .3), 0, .045, 0, 3), [(x0 + x1) / 2, (y0 + y1) / 2, WALL]); };
  ROWS.slice(1).forEach((y1, j) => {
    const y0 = ROWS[j], band = y1 - y0 < .3;
    if (band) { // duas faixas que dão a volta na nave
      const x1 = y0 > 3 ? SPAN : KX, w = x1 + SPAN, x = (x1 - SPAN) / 2; b.add(M.petrol(), box(w, .155, .11, .03), [x, y0 + .09, WALL + .04]); b.add(M.orange(), box(w, .085, .09, .025), [x, y0 + .22, WALL + .04]); return;
    }
    for (let c = -5; c < 8; c++) {
      let x0 = X0 + c * COL, x1 = x0 + COL; const i = (c * 2 + j * 5 + 40) % 3, far = c < -2 || c > 5;
      if (y1 > 4 && y0 < 9.5 && (c === 0 || c === 1)) continue; // escotilha grande
      if (j === 2 && (c === 0 || c === 1)) continue;
      if (far && c % 2) continue; if (far) x1 += COL;
      if (x0 < KX && x1 > KX) { put(x0, KX - .09, y0, y1, i); if (y1 > 2.7) put(KX + .1, x1, Math.max(y0, 2.68), y1, i + 1); continue; }
      if (x0 > KX) { if (y1 < 2.7) continue; y0 < 2.7 ? put(x0, x1, 2.68, y1, i) : put(x0, x1, y0, y1, i); } else put(x0, x1, y0, y1, i);
    }
  });
  for (const [x, y, r] of WINS) { const S = r > 1.5 ? 5.6 : COL, W = r > 1.5 ? 5.3 : COL; flat.add(mat.paint(r > 1.5 ? C.warm : '#f9f1e2', .72), slab(W - .035, S - .035, .16, 0, .045, r + .1), [x, y, WALL]); }
  b.add(M.petrol(), box(KX + SPAN, .16, .1, .03), [(KX - SPAN) / 2, .08, WALL + .1]);
  flat.add(M.floor(), floorSheet(-SPAN, KX, WALL, 34, 4.2));
  flat.add(M.sky(), new THREE.PlaneGeometry(12, 12), [-2, 4.4, -4.95]);
}
/** Escotilha: aro grosso laranja, vedação clara e rebites. */
function porthole(b: Build, soft: Build, [x, y, r]: R3) {
  const k = r > 1.5 ? 1.5 : 1, seg = r > 1.5 ? 48 : 36, ring = (p: number[][], m: THREE.Material) => b.add(m, lathe(p, seg).rotateX(PI / 2), [x, y, WALL]);
  ring([[r + .25 * k, .02], [r + .25 * k, .09], [r + .215 * k, .135], [r + .06, .16], [r + .02, .13], [r + .005, .08]], M.orange());
  ring([[r + .03, .11], [r - .02, .09], [r - .045 * k, .03], [r - .045 * k, -.3]], M.cream());
  b.mini = true; const n = r > 1.5 ? 16 : 10; for (let i = 0; i < n; i++) { const a = (i + .5) / n * PI * 2, q = r + .14 * k; b.add(mat.paint('#f3d9a6', .5), ball(.043 * k, 7, 4), [x + Math.cos(a) * q, y + Math.sin(a) * q, WALL + .148], [0, 0, 0], [1, 1, .6]); } b.mini = false;
  soft.add(M.glass(), new THREE.CircleGeometry(r, seg), [x, y, WALL - .06]);
  // reflexo do vidro: dois arcos curtos
  soft.add(M.shine(), new THREE.RingGeometry(r * .82, r * .87, 14, 1, PI * .62, PI * .22), [x, y, WALL - .05]); soft.add(M.shine(), new THREE.RingGeometry(r * .82, r * .87, 5, 1, PI * .88, PI * .05), [x, y, WALL - .05]);
}
/** Planetas do lado de fora, todos numa malha só. Cada um usa a sua faixa da imagem. */
function planets() {
  const l: THREE.Mesh[] = [], add = (row: number, x: number, y: number, r: number, tilt: number, off = 0, z = -4.4) => {
    const g = ball(r, r > .4 ? 26 : 14, r > .4 ? 16 : 9), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + off, 1 - (row + clamp(1 - uv.getY(i), .03, .97)) * .24); l.push(mesh(g, M.planets(), [x, y, z], [.15, 0, tilt], [1, 1, .6]));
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
  const cream = mat.enamel(C.cream);
  TABLE_X.forEach((x, i) => {
    b.add(wood('claro'), disk(i), [x, TABLE_H - .07, TABLE_Z], [0, .12 * (i - 1), 0]); b.add(mat.paint(TONE[i], .6), coin(.8, .075, .03, 30, true), [x, TABLE_H - .14, TABLE_Z]);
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
    const z = CHAIR_Z, pad = mat.cloth(TONE[i], 3), cr = mat.enamel(C.cream);
    b.add(cr, out.g.clone(), [x, 0, z]); b.mini = true; b.add(pad, inn.g.clone(), [x, 0, z]); b.add(cr, tube(mid.rim, .036, 34, 6), [x, 0, z]);
    b.add(cr, lathe([[0, .24], [.2, .26], [.42, .35], [.45, .4], [.42, .43], [0, .43]], 18), [x, 0, z]); b.add(pad, wobble(ball(1, 16, 8), .015, 2, x), [x, SEAT_H - .07, z + .02], [0, 0, 0], [.42, .075, .4]);
    b.add(cr, lathe([[.4, 0], [.4, .025], [.36, .045], [.14, .08], [.075, .15], [.075, .3]], 18), [x, .01, z]);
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
    b.add(M.cream(), tube([[0, y + R + .04, z], [0, y + R + .16, z - .06], [0, y + R + .21, z - .28], [0, y + R + .1, WALL + .1]], .032, 12, 7), [x, 0, 0]); b.add(mat.paint(TONE[(i + 1) % 3], .6), coin(.12, .05, .018, 16, true), [x, y + R + .1, WALL + .05], [PI / 2, 0, 0]); b.mini = false; soft.add(M.bulb(), ball(.125, 12, 6), [x, y - .235, z]);
    halo.push(quad([x - 1, 2.4, WALL + .075], [2, 0, 0], [0, 1.9, 0], lightMat(.13, true)));
  });
  obj.add(fuse(halo));
}

// ---- brinquedos do salão ----
/** Painel de comando: botões grandes, alavanca, luzinhas; em cima, a prateleira do foguete. */
function consoleDesk(b: Build, soft: Build) {
  const x = -6.12, z = WALL + .5, W = 1.75, pet = M.petrol(), cr = mat.enamel(C.cream);
  b.add(pet, slab(W, .86, .16, .62, .035), [x, .5, WALL + .1]); b.add(M.orange(), box(W - .3, .09, .04, .015), [x, .28, WALL + .8]); b.add(mat.paint(C.dark), box(W - .2, .1, .6, .02), [x, .05, z - .06]);
  // tampo inclinado
  const T: R3 = [x, 1.03, z + .02], rx = -PI / 2 + .42, on = (px: number, py: number, d = 0): R3 => { const s = Math.sin(rx), c = Math.cos(rx), D = .1 + d; return [T[0] + px, T[1] + py * c - D * s, T[2] + py * s + D * c]; };
  b.add(cr, slab(W + .1, .78, .16, .08, .03), T, [rx, 0, 0]);
  b.mini = true; const btn = (px: number, py: number, r: number, c: string) => { b.add(mat.paint(C.dark), coin(r + .035, .03, .01, 16, true), on(px, py), [rx + PI / 2, 0, 0]); b.add(mat.enamel(c), lathe([[r, 0], [r, .035], [r * .8, .065], [r * .4, .083], [0, .088]], 16), on(px, py, .02), [rx + PI / 2, 0, 0]); };
  btn(-.62, -.13, .15, C.red); btn(-.22, -.13, .15, C.yellow); btn(.18, -.13, .15, '#4fa39b'); [C.orange, C.lilac, C.yellow, C.red].forEach((c, i) => btn(-.68 + i * .27, .19, .075, c));
  // alavanca de bolinha
  b.add(mat.paint(C.dark), slab(.16, .5, .07, .015, .01), on(.62, 0), [rx, 0, 0]); { const p = on(.62, .02), q: R3 = [p[0], p[1] + .27, p[2] + .06]; b.add(mat.steel('#d8d2c6', .45), tube([p, q], .025, 1, 8), [0, 0, 0]); b.add(mat.enamel(C.red), ball(.085, 12, 8), q); }
  // quadro na parede: radar redondo e luzinhas
  b.add(cr, slab(W + .1, .86, .2, .06, .035), [x, 1.79, WALL + .06]); b.add(pet, slab(W - .1, .7, .15, .015, .012), [x, 1.79, WALL + .15]);
  const rx0 = x - .5, ry = 1.79; b.add(mat.paint(C.dark), coin(.27, .02, .008, 26, true), [rx0, ry, WALL + .18], [PI / 2, 0, 0]); for (const r of [.1, .19]) b.add(mat.paint('#6fc0b4'), new THREE.RingGeometry(r - .008, r + .008, 22), [rx0, ry, WALL + .203]); b.add(M.orange(), new THREE.TorusGeometry(.275, .034, 6, 24), [rx0, ry, WALL + .195]);
  const led = (g: Geo, c: string, ph: number) => { const q = new THREE.Color(c); paint(g, (_x, _y, _z, _n, o) => { o.copy(q); }); g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(ph), 1)); return g; }, L = ['#ffd45e', '#ff8c5a', '#7fe0cf', '#ffa9b8', '#fff0c0'], r = rng(4);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) { const p: R3 = [x + .0 + i * .165, ry + .2 - j * .2, WALL + .19]; b.add(mat.paint(C.dark), coin(.062, .02, .006, 10, true), [p[0], p[1], p[2] - .01], [PI / 2, 0, 0]); soft.add(M.leds(), led(ball(.045, 7, 5), L[(i * 2 + j * 3) % 5], r()), [p[0], p[1], p[2] + .01]); }
  [[.09, .1, 0], [-.12, .13, .3], [.03, -.15, .6]].forEach(([dx, dy, ph]) => soft.add(M.leds(), led(starGeo(.022, .006), '#ffd45e', ph), [rx0 + dx, ry + dy, WALL + .205]));
  // prateleira com o foguetinho
  b.mini = false; const sy = 2.42; b.add(wood('mel'), box(W, .09, .42, .03), [x, sy, WALL + .27]); for (const s of [-1, 1]) b.add(M.orange(), box(.08, .16, .3, .025), [x + s * .6, sy - .1, WALL + .22]);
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
  b.add(M.orange(), lathe([[.36, 0], [.36, .05], [.26, .1], [.2, .24], [.22, .4], [.34, .48], [.42, .5], [.42, .56], [0, .56]], 24), [x, 0, z]); b.add(wood('mel'), coin(.4, .05, .02, 26, true), [x, .55, z]);
  plant(b, soft, x, z, .56, 7, 12, .575, 1, C.cream); b.add(mat.brass(), new THREE.TorusGeometry(.35, .02, 5, 26), [x, .61, z], [PI / 2, 0, 0]);
  soft.add(M.dome(), lathe([[.345, 0], [.345, .34], [.32, .47], [.25, .59], [.14, .66], [0, .685]], 24), [x, .6, z]); b.mini = true; b.add(mat.brass(), ball(.04, 10, 7), [x, 1.31, z]); b.mini = false;
  const g = new THREE.CylinderGeometry(.35, .35, .3, 5, 1, true, -.75, .28); soft.add(M.shine(), g, [x, .84, z]);
}
/** Traje de astronauta pendurado no gancho. */
function suit(b: Build, soft: Build, x: number) {
  const z = WALL + .32, w = mat.cloth('#f7f0e2', 3), o = mat.cloth(C.orange, 3), p = mat.cloth(C.petrol, 3), wh = mat.enamel('#f8f1e3'), y = 1.3;
  b.add(M.petrol(), slab(1.08, 2.62, .5, .03, .03), [x, 1.62, WALL + .055]); b.add(wood('mel'), box(.6, .1, .08, .03), [x, 2.77, WALL + .15]); b.add(mat.brass(), tube([[0, 2.77, WALL + .18], [0, 2.77, WALL + .34], [0, 2.7, WALL + .36]], .024, 6, 7), [x, 0, 0]);
  // corpo gordinho, braços caídos e pernas
  b.add(w, wobble(lathe([[0, -.36], [.2, -.35], [.28, -.24], [.3, 0], [.27, .24], [.18, .36], [0, .4]], 18), .012, 3, 4), [x, y, z], [0, 0, 0], [1, 1, .72]);
  for (const s of [-1, 1]) {
    b.add(w, tube([[s * .2, .26, 0], [s * .34, .1, .02], [s * .385, -.16, .05]], q => mix(.115, .092, q), 6, 8), [x, y, z]); b.mini = true; b.add(o, new THREE.TorusGeometry(.094, .024, 5, 12), [x + s * .37, y - .06, z + .03], [PI / 2, 0, 0]); b.add(o, ball(.105, 11, 7), [x + s * .39, y - .25, z + .055], [0, 0, 0], [.9, 1.15, .9]); b.mini = false;
    b.add(w, tube([[s * .135, -.26, 0], [s * .15, -.55, .01], [s * .15, -.82, .01]], q => mix(.145, .115, q), 4, 10), [x, y, z]); b.mini = true; b.add(p, new THREE.TorusGeometry(.122, .026, 5, 14), [x + s * .15, y - .56, z + .01], [PI / 2, 0, 0]);
    b.add(o, wobble(ball(1, 13, 8), .01, 3), [x + s * .155, y - .93, z + .05], [0, 0, 0], [.14, .12, .2]); b.mini = false;
  }
  b.mini = true; b.add(o, new THREE.TorusGeometry(.205, .04, 6, 20), [x, y - .19, z], [PI / 2, 0, 0], [1.38, 1, 1]);
  // caixa do peito com três botões e a mangueira
  b.add(M.petrol(), box(.3, .22, .1, .03), [x, y + .07, z + .21]); [C.red, C.yellow, '#9ad0c8'].forEach((c, i) => b.add(mat.enamel(c), ball(.034, 8, 5), [x - .085 + i * .085, y + .1, z + .265])); b.add(mat.paint(C.cream), box(.2, .035, .02, .008), [x, y + .02, z + .262]);
  b.add(M.orange(), tube([[.13, .02, .25], [.27, -.06, .27], [.26, .2, .22], [.16, .34, .13]], .024, 12, 6), [x, y, z]);
  // capacete
  const hy = y + .7; b.add(M.orange(), new THREE.TorusGeometry(.21, .045, 6, 20), [x, hy - .3, z], [PI / 2, 0, 0]); b.mini = false; b.add(wh, ball(.36, 24, 16), [x, hy, z + .03], [0, 0, 0], [1, .97, .92]); b.mini = true;
  const vis = ball(1, 20, 12); b.add(mat.ceramic('#4b5590', .3), vis, [x, hy, z + .165], [-.05, 0, 0], [.275, .225, .225]); b.add(M.orange(), new THREE.TorusGeometry(.262, .032, 6, 28), [x, hy + .003, z + .225], [-.05, 0, 0], [1.03, .84, 1]);
  soft.add(M.shine(), new THREE.RingGeometry(.15, .185, 10, 1, PI * .62, PI * .24).scale(1.05, .82, 1), [x, hy + .005, z + .375]);
  for (const s of [-1, 1]) b.add(M.petrol(), coin(.085, .06, .02, 14, true), [x + s * .33, hy, z + .02], [0, 0, -s * PI / 2]); b.mini = false;
}
/** Pista redonda embaixo de cada mesa e as faixas que cruzam o chão. */
function marks(flat: Build) {
  const m = (c: string) => memo('espaco:mark' + c, () => { const q = mat.paint(c, .8).clone(); q.polygonOffset = true; q.polygonOffsetFactor = -2; return q; }), ring = (r0: number, r1: number) => { const g = new THREE.RingGeometry(r0, r1, 48).rotateX(-PI / 2); return g; };
  TABLE_X.forEach((x, i) => { const z = -1.3; flat.add(m(['#f3cfaa', '#b9dbd8', '#dcd2ea'][i]), new THREE.CircleGeometry(1.2, 48).rotateX(-PI / 2), [x, .008, z]); flat.add(m(TONE[i]), ring(1.02, 1.2), [x, .012, z]); });
  const L = KX - .06, w = L + SPAN; [[C.petrol, .42, .2], [C.orange, .68, .11]].forEach(([c, z, h]) => flat.add(m(c as string), new THREE.PlaneGeometry(w, h as number).rotateX(-PI / 2), [(L - SPAN) / 2, .01, z as number]));
}

export const espaco: Room = {
  id: 'espaco', hearts: 90,
  sky: { bg: '#ecdcc2', sun: '#ffead2', sunPower: 2.9, ambient: .8, bench: '#ffeedd', light: .86 },
  look: {
    id: 'espaco', cabinet: '#cf7440', trim: '#f8efde', fridge: '#5fa3a6', tile: ['#cbc6df', '#dedaeb', '#b6b0d0', '#f3eee6'], floor: ['#e6e3e1', '#bdb5d3', '#a9a3b4'],
    stone: ['#e0d5c2', '#cfc2ae', '#efe6d6', '#8d8080'], jars: ['#f0e6d3', '#e5b04c', '#d8694a', '#3f8f94'],
  },
  build({ b, soft, flat, obj }) {
    shell(b, flat); WINS.forEach(w => porthole(b, soft, w)); marks(flat); tables(b); chairs(b); pendants(b, soft, obj); consoleDesk(b, soft); terrarium(b, soft, -3.275, -3.0); suit(b, soft, 1.66);
    // sombras de contato
    const sh = (x: number, z: number, r: number, k: number) => { const c = contact(r, r, k); c.position.set(x, .018, z); return c; };
    obj.add(fuse([...TABLE_X.flatMap(x => [sh(x, TABLE_Z, .6, .3), sh(x, CHAIR_Z, .5, .3)]), sh(-3.275, -3, .46, .35), sh(-6.5, -3, .6, .3), sh(-5.8, -3, .6, .3)]));
    // sol redondo no chão, na direção de sempre
    const kx = -SUN[0] / SUN[1], kz = -SUN[2] / SUN[1]; obj.add(fuse([-6.2, -3.1, 0].map(x => quad([x, .02, 1.1], [0, 0, 1.7], [kx * 2.5, 0, kz * 2.5], M.round()))));
    const pl = planets(), co = comet(), map = M.planets().map!, em = M.leds(); map.wrapS = THREE.RepeatWrapping; obj.add(pl, co);
    return t => { map.offset.x = -t * .012 % 1; em.userData.t.value = t; const k = (t * .06 + .42) % 1; co.position.x = mix(2.2, -7.5, k); co.position.y = 2.12 + k * 1.1; };
  },
};
