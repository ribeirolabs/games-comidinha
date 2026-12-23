import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { contact, mat } from '../../core/materials';
import { ball, lathe, paint, rbox, tube, wobble } from '../../core/shapes';
import { colorTex, drawTex, hex, memo, mixRGB, normalTex, tileNoise } from '../../core/textures';
import { clamp, mix, noise3, PI, rng, smoothstep } from '../../core/util';
import { cbox, coin, fuse } from '../leve';
import { blade, box, Build, CHAIR_Z, disk, floorSheet, grain, HIGH, KX, lightMat, M as K, quad, SEAT_H, SPAN, SUN, TABLE_H, TABLE_X, TABLE_Z, WALL, wood, type Geo, type R3 } from './kit';
import { roomKey, type Room } from './types';

/** A fazenda: celeiro vermelho de travessas brancas, com o portão aberto para o campo de girassóis. */
const C = { barn: '#a05a4e', white: '#f5ecdc', iron: '#4a4340', sun: '#f2b632' };
const key = (n: string) => roomKey('fazenda', n);
/** Largura de uma repetição da parede, em metros: seis tábuas. */
const WALL_U = 2.5, WALL_V = 5;

/** Tábuas ao longo de v (u atravessa), cada uma com seu tom, veio e alguns nós. */
function boards(name: string, n: number, base: string, dark: string, gap: string, joints: boolean, size: number) {
  const A = hex(base), D = hex(dark), G = hex(gap), r = rng(n * 7 + 1), sh = Array.from({ length: 32 }, () => r());
  const cell = (u: number, v: number) => {
    const i = Math.floor(u * n) % n, f = u * n % 1, w = joints ? (v + sh[i]) * 2 % 2 : 0, j = Math.floor(w);
    return { id: i + j * 11, f, e: Math.min(f, 1 - f, joints ? Math.min(w % 1, 1 - w % 1) * n * .5 : 1) };
  };
  const veio = (u: number, v: number, id: number) => {
    const o = sh[id % 32] * 40, bend = tileNoise(u, v, 4, id, 2), ring = .5 + .5 * Math.sin((u * n * 15 + bend * 12 + o) * 1.6);
    return clamp(ring * .26 + noise3(u * 300, v * 9 + Math.sin(v * PI * 2), id) * .55 + bend * .35 - .1, 0, 1);
  };
  return {
    map: colorTex(key(name), size, size, (u, v) => {
      const c = cell(u, v), k = .9 + sh[(c.id + 5) % 32] * .2, p = mixRGB(A, D, veio(u, v, c.id));
      return mixRGB(G, [p[0] * k, p[1] * k, p[2] * k], smoothstep(.003, .026, c.e));
    }),
    normalMap: normalTex(key(name), 512, 512, 1.8, (u, v) => { const c = cell(u, v); return smoothstep(.005, .06, c.e) * .9 - veio(u, v, c.id) * .3; }),
  };
}
const M = { ...K,
  /** parede e portões: tinta velha de celeiro, fosca */
  barn: (tint = '#ffffff') => memo('fazenda:barn' + tint, () => { const m = new THREE.MeshStandardMaterial({ ...boards('tabua', 6, C.barn, '#8a4a40', '#5c322c', false, 1024), color: tint, roughness: .9, normalScale: new THREE.Vector2(.6, .6) }); m.userData.tint = true; return m; }),
  floor: () => memo('fazenda:floor', () => new THREE.MeshStandardMaterial({ ...boards('chao', 6, '#bf9873', '#94694a', '#654630', true, 1024), roughness: .82, normalScale: new THREE.Vector2(.7, .7) })),
  white: () => mat.paint(C.white, .8),
  iron: () => mat.paint(C.iron, .55),
  hay: () => memo('fazenda:hay', () => new THREE.MeshStandardMaterial({ roughness: .95, map: drawTex(key('feno'), 512, 512, (g, w, h) => {
    g.fillStyle = '#d3a546'; g.fillRect(0, 0, w, h); const r = rng(4); g.lineCap = 'round';
    for (let i = 0; i < 2600; i++) {
      const x = r() * w, y = r() * h, a = (r() - .5) * .9, L = 18 + r() * 46; g.strokeStyle = ['#e9c66c', '#c08e38', '#f3da8e', '#b07f33', '#dcb357'][i % 5]; g.lineWidth = 1.4 + r() * 2.2; g.globalAlpha = .75;
      for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * L, y + oy + Math.sin(a) * L); g.stroke(); }
    }
  }) })),
  /** girassóis: cor nos vértices; só os de fora (atrás da parede) balançam, mais no alto */
  flower: () => memo('fazenda:flower', () => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8 }); m.userData.t = { value: 0 };
    m.onBeforeCompile = s => { s.uniforms.uT = m.userData.t; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position;float fazK=step(position.z,-3.75)*max(position.y,0.);transformed.x+=sin(uT*.9+position.x*1.3)*fazK*.045;transformed.y-=cos(uT*1.1+position.x*1.7)*fazK*.008;'); };
    return m;
  }),
};
/** Campo do fim de tarde: morrinhos, lavoura de girassol ao longe e a estradinha que sai do portão. `s` em metros, do portão até o céu. */
const FX = [-7, 4], FS = 10;
const field = () => memo('fazenda:field', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.32, 1.28, 1.2), map: drawTex(key('campo'), 1024, 1024, (g, W, H) => {
  const X = (x: number) => (x - FX[0]) / (FX[1] - FX[0]) * W, Y = (s: number) => H * (1 - s / FS), r = rng(12), a2 = (a: number) => Math.round(a * 255).toString(16).padStart(2, '0');
  const blob = (x: number, y: number, q: number, c: string, a: number, sy = 1) => { g.save(); g.translate(x, y); g.scale(1, sy); const d = g.createRadialGradient(0, 0, 0, 0, 0, q); d.addColorStop(0, c + a2(a)); d.addColorStop(.6, c + a2(a * .8)); d.addColorStop(1, c + '00'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, q, 0, 7); g.fill(); g.restore(); };
  const sky = g.createLinearGradient(0, 0, 0, Y(3.5)); for (const [t, c] of [[0, '#6fb8e4'], [.62, '#9dd3ec'], [.86, '#dfe9d6'], [1, '#ffdf9e']] as const) sky.addColorStop(t, c);
  g.fillStyle = sky; g.fillRect(0, 0, W, H); blob(X(-3.7), Y(3.8), 210, '#ffe9a6', .7);
  for (const [x, s, q] of [[-4.3, 4.75, 38], [-1.0, 4.55, 34], [1.6, 5.3, 46], [-2.7, 6.4, 54]]) for (let k = 0; k < 6; k++) blob(X(x) + (k - 2.5) * q * .7, Y(s) - Math.sin(k / 5 * PI) * q * .45, q * (.7 + r() * .4), '#fffaf0', .95, .7);
  // morros: de trás para a frente, cada um mais verde
  const hill = (s: number, amp: number, f: number, o: number, top: string, low: string) => { const h = (x: number) => s + Math.sin(x * f + o) * amp + Math.sin(x * f * 2.3 + o * 2) * amp * .25, q = g.createLinearGradient(0, Y(s + amp), 0, Y(s - 1)); q.addColorStop(0, top); q.addColorStop(1, low); g.fillStyle = q; g.beginPath(); g.moveTo(0, H); for (let i = 0; i <= 60; i++) { const x = mix(FX[0], FX[1], i / 60); g.lineTo(X(x), Y(h(x))); } g.lineTo(W, H); g.fill(); return h; };
  hill(3.62, .16, .9, .5, '#b9cfae', '#a9c595');
  const far = hill(3.4, .17, .75, 2.6, '#a3c587', '#8db271');
  // copas redondas em grupinhos na crista do morro
  for (const x0 of [-6.2, -4.1, -3.5, -1.5, -.2, .4, 2.3, 3.1]) for (let k = 0; k < 5; k++) { const x = x0 + (k - 2) * .1 + r() * .05, q = 13 + r() * 7 + (k === 2 ? 6 : 0); g.fillStyle = ['#7fa862', '#8ab46b', '#74a05c'][k % 3]; g.beginPath(); g.ellipse(X(x), Y(far(x)) - q * .45, q, q * .95, 0, 0, 7); g.fill(); blob(X(x) - q * .3, Y(far(x)) - q * .8, q * .6, '#b5d084', .6); }
  // lavoura de girassol: fileiras amarelas que afinam ao longe
  const crop = hill(3.0, .12, .8, 5.2, '#aebf68', '#94b264');
  for (let k = 0; k < 7; k++) for (let i = 0; i < 90; i++) { const x = mix(FX[0], FX[1], (i + r() * .7) / 90), s = crop(x) - .03 - k * .055 - k * k * .006; blob(X(x), Y(s), 5.5 + k * .8, i % 4 ? '#eec052' : '#d9a344', .95, .62); }
  hill(2.52, .07, .7, 1.2, '#9cc074', '#8fb56c');
  for (let i = 0; i < 520; i++) { const s = r() ** 1.3 * 2.6; blob(r() * W, Y(s), 14 + r() * 26, ['#a6c97e', '#84ac62', '#b2cf8a'][i % 3], .35, .4); }
  // estradinha de terra
  g.fillStyle = '#e3c48c'; g.filter = 'blur(3px)'; g.beginPath(); const L: [number, number][] = [], R: [number, number][] = [];
  for (let i = 0; i <= 30; i++) { const k = i / 30, s = k * 2.55, w = mix(.72, .1, k ** .8), x = -2.05 - Math.sin(k * 2.6) * .42 + k * k * 1.0; L.push([X(x - w), Y(s)]); R.unshift([X(x + w), Y(s)]); }
  [...L, ...R].forEach(p => g.lineTo(p[0], p[1])); g.fill(); g.filter = 'none';
  for (let i = 0; i < 70; i++) { const p = L[i % 14], q = R[30 - i % 14]; blob(mix(p[0], q[0], r()), p[1] - r() * 14, 7 + r() * 12, i % 2 ? '#efd7a6' : '#d2ae74', .5, .5); }
  for (let i = 0; i < 60; i++) blob(r() * W, Y(.2 + r() * 2.2), 3.5 + r() * 2.5, ['#fff6de', '#f7cf55', '#f2a27c'][i % 3], .9);
}) }));

// ---- peças ----
const GATE = { x: -1.95, w: 4.6, h: 3.02 };
/** Tábua ou painel com o desenho da parede, em medidas do mundo. */
function panel(w: number, h: number, d: number, o = 0) { const g = cbox(w, h, d, .01), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, (p.getX(i) + o) / WALL_U, p.getY(i) / WALL_V + o); return g; }
/** Travessas em X dentro de um retângulo. */
function cross(b: Build, x: number, y: number, w: number, h: number, z: number, t = .13) {
  const a = Math.atan2(h, w), L = Math.hypot(w, h) + t * .4; for (const s of [-1, 1]) b.add(M.white(), box(L, t, .035, .01, 0), [x, y, z + s * .003], [0, 0, a * s]);
}
/** Moldura branca com X: portão de correr (`mid` = altura da travessa do meio) e portinha do paiol. */
function gate(b: Build, x: number, y: number, w: number, h: number, z: number, mid = 0) {
  const t = M.white(), f = .15; b.add(M.barn('#fff0ea'), panel(w - .02, h - .02, .06, x), [x, y + h / 2, z]);
  for (const s of [-1, 1]) b.add(t, box(f, h, .06, .014), [x + s * (w / 2 - f / 2), y + h / 2, z + .035]);
  for (const q of mid ? [f / 2, mid, h - f / 2] : [f / 2, h - f / 2]) b.add(t, box(w - f * 2 + .02, f, .055, .014), [x, y + q, z + .035]);
  const y0 = mid ? mid + f / 2 : f; cross(b, x, y + (y0 + h - f) / 2, w - f * 2, h - f - y0, z + .036);
}
const WIN = [-5.55, 1.65], WY = 4.75, WS = 1.05;
function shell(b: Build, flat: Build) {
  const { x, w, h } = GATE, t = M.white(), beam = wood('mel');
  const x0 = x - w / 2, x1 = x + w / 2, s = new THREE.Shape([[-SPAN, 0], [x0, 0], [x0, h], [x1, h], [x1, 0], [KX, 0], [SPAN, 0], [SPAN, HIGH], [-SPAN, HIGH]].map(p => new THREE.Vector2(p[0], p[1])));
  for (const q of WIN) s.holes.push(new THREE.Path([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(p => new THREE.Vector2(q + p[0] * WS / 2, WY + .53 + p[1] * WS / 2))));
  const g = new THREE.ShapeGeometry(s), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / WALL_U, p.getY(i) / WALL_V);
  flat.add(M.barn(), g, [0, 0, WALL]); flat.add(M.floor(), floorSheet(-SPAN, KX, WALL - .3, 34, 4.4));
  // campo: uma folha só, que sai do portão deitada e sobe até o céu, sem emenda
  const c = new THREE.PlaneGeometry(FX[1] - FX[0], FS, 1, 16), a = c.attributes.position;
  for (let i = 0; i < a.count; i++) { const q = (a.getY(i) / FS + .5) * FS, k = clamp((q - 2) / 1.57, 0, 1) * PI / 2; a.setXYZ(i, a.getX(i) + (FX[0] + FX[1]) / 2, q < 2 ? 0 : 1 - Math.cos(k) + Math.max(0, q - 3.57), -Math.min(q, 2) - Math.sin(k)); }
  flat.add(field(), c, [0, -.03, WALL - .2]);
  // batente branco e soleira
  for (const q of [-1, 1]) b.add(t, box(.1, h, .36, .012), [x + q * (w / 2 + .03), h / 2, WALL - .14]);
  b.add(t, box(w + .16, .1, .36, .012), [x, h + .03, WALL - .14]); b.add(beam, box(w, .05, .4, .012), [x, .004, WALL - .16]);
  for (const [l, r] of [[-SPAN, x0 - .02], [x1 + .02, KX]]) b.add(t, box(r - l, .2, .05, .014), [(l + r) / 2, .1, WALL + .025]);
  // portões de correr abertos, trilho e roldanas
  const doors = [[-5.42, 2.24], [1.45, 2.06]];
  for (const [q, dw] of doors) { gate(b, q, .05, dw, h + .02, WALL + .1, 1.28); for (const k of [-1, 1]) { b.add(M.iron(), box(.07, .34, .02, .006), [q + k * dw * .32, h + .06, WALL + .175]); b.add(M.iron(), coin(.085, .04, .01, 16, true), [q + k * dw * .32, h + .25, WALL + .14], [PI / 2, 0, 0]); } }
  b.add(M.iron(), box(9.05, .07, .05, .01), [-2.02, h + .165, WALL + .12]);
  // vigas: a de cima do portão, as mãos-francesas e as que só aparecem com a tela em pé
  b.add(beam, box(SPAN + KX, .24, .2, .03), [(KX - SPAN) / 2, 3.78, WALL + .1]); b.add(beam, box(SPAN * 2, .26, .22, .03), [0, 7.3, WALL + .11]);
  b.add(beam, box(.2, HIGH, .18, .025), [-6.85, HIGH / 2, WALL + .09]); b.add(beam, box(.2, HIGH, .18, .025), [KX + 5.6, HIGH / 2, WALL + .09]);
  const brace = (px: number, py: number, d: number, L: number) => b.add(beam, box(L, .15, .13, .02, 0), [px + d * L * .354, py + L * .354, WALL + .09], [0, 0, d * PI / 4]);
  brace(-6.85, 5.9, 1, 1.9); brace(KX, 5.9, -1, 1.9); brace(KX, 5.9, 1, 1.9);
  for (const d of [-1, 1]) b.add(beam, box(7.4, .22, .16, .03, 0), [x + d * 2.55, 9.4, WALL + .1], [0, 0, -d * .96]);
  b.add(beam, box(.2, 5, .15, .025), [x, 9.8, WALL + .08]);
  // portinha do paiol, lá no alto, entre duas janelinhas
  gate(b, x - .77, 4.35, 1.5, 2.1, WALL + .05); gate(b, x + .77, 4.35, 1.5, 2.1, WALL + .05); b.add(t, box(3.5, .16, .12, .02), [x, 6.53, WALL + .07]); b.add(t, box(3.4, .12, .16, .02), [x, 4.29, WALL + .08]);
  for (const q of WIN) {
    const y = WY + .53, e = WS / 2 + .05; for (const k of [-1, 1]) { b.add(t, box(.13, WS + .22, .1, .014), [q + k * e, y, WALL + .03]); b.add(t, box(WS + .24, .13, .11, .014), [q, y + k * e, WALL + .03]); }
    b.add(t, box(.06, WS, .05, .01), [q, y, WALL - .03]); b.add(t, box(WS, .06, .05, .01), [q, y, WALL - .03]);
  }
}
/** Girassol de frente para +z, centro na origem. */
function bloom(R: number, seed: number): Geo {
  return memo(`fazenda:bloom${R}${seed}`, () => {
    const l: Geo[] = [], r = rng(seed), y = new THREE.Color(C.sun), o = new THREE.Color('#d9861f'), hi = new THREE.Color('#f9d055');
    for (const [n, len, z, off] of [[12, 1, -.03, .5], [11, .84, .05, 0]]) for (let i = 0; i < n; i++) {
      const g = new THREE.PlaneGeometry(1, 1, 2, 3), p = g.attributes.position, L = R * len * (.92 + r() * .16), a = (i + off + (r() - .5) * .3) / n * PI * 2, up = (r() - .3) * .1;
      for (let k = 0; k < p.count; k++) { const u = p.getX(k) * 2, t = p.getY(k) + .5; p.setXYZ(k, u * R * .19 * Math.sin(PI * (.2 + t * .79)), R * .3 + (L - R * .3) * t, R * (z + Math.abs(u) * .05 + .1 * Math.sin(t * PI) + up * t)); }
      g.computeVertexNormals(); paint(g, (_x, yy, _z, _n, c) => { const t = (yy - R * .3) / (R * .7); c.copy(o).lerp(z > 0 ? hi : y, smoothstep(-.1, .55, t)); }); l.push(g.rotateZ(a));
    }
    const d = ball(R * .43, 14, 6).scale(1, 1, .42).translate(0, 0, R * .04), k0 = new THREE.Color('#5a3219'), k1 = new THREE.Color('#8a5526'), k2 = new THREE.Color('#6f9a3c');
    l.push(paint(d, (x, yy, _z, _n, c) => { const q = Math.hypot(x, yy) / R / .43; c.copy(q < .5 ? k2 : k0).lerp(k1, q < .5 ? smoothstep(0, .5, q) : smoothstep(1, .5, q) * .9); }));
    return mergeGeometries(l)!;
  }).clone();
}
const green = (g: Geo, c: string) => { const k = new THREE.Color(c); return paint(g, (_x, _y, _z, _n, o) => { o.copy(k); }); };
/** Pé de girassol: haste curva, folhas e a flor olhando para a câmera. */
function sunflower(b: Build, x: number, y: number, z: number, h: number, R: number, seed: number, yaw = 0, leaves = 3) {
  const m = M.flower(), lean = Math.sin(seed * 5) * .08 * h, s = R / .3, q = R > .2 ? 1 : 2;
  b.add(m, green(tube([[0, 0, 0], [lean * .3, h * .5, 0], [lean, h * .97, -.08 * s], [lean, h, -.02 * s]], .028 * s, 6, 5), '#6b9a42'), [x, y, z]);
  for (let i = 0; i < leaves; i++) { const a = i * 2.5 + seed, L = (.34 + (i % 2) * .07) * s, g = blade(L, L * .62, 1.0, ['#6fa548', '#5f9640'][i % 2], 3); g.deleteAttribute('sway'); b.add(m, g, [x + lean * .4, y + h * (.3 + i * .17), z], [0, a, 0]); }
  b.add(m, bloom(.3, 3 + seed % q), [x + lean, y + h, z], [-.3, yaw, 0], [s, s, s]);
}
function outdoors(b: Build, soft: Build) {
  const t = M.white(), z = -5.35;
  for (const [x0, n] of [[-6.4, 4], [-1.25, 4]]) { const w = (n - 1) * 1.12; for (let i = 0; i < n; i++) { b.add(t, box(.12, .92, .1, .02), [x0 + i * 1.12, .43, z]); } for (const y of [.36, .7]) b.add(t, box(w + .3, .11, .045, .014), [x0 + w / 2, y, z + .06]); }
  // dois canteiros, com um vão atrás do cliente do meio
  for (const [x, zz, h, R, s, y] of [[-4.35, -4.5, 1.72, .33, 1, .25], [-3.78, -4.35, 1.36, .3, 2, .1], [-3.2, -4.55, 1.62, .32, 3, -.1], [-4.1, -4.1, .86, .25, 4, .2], [-.98, -4.55, 1.5, .31, 5, .1], [-.42, -4.35, 1.74, .33, 6, -.1], [.18, -4.5, 1.42, .32, 7, -.25], [-.02, -4.1, .84, .25, 8, -.2]]) sunflower(soft, x, -.03, zz, h, R, s, y);
}
/** Tampo de madeira sobre um barril. */
function tables(b: Build, soft: Build) {
  TABLE_X.forEach((x, i) => {
    b.add(wood('claro'), disk(i), [x, TABLE_H - .07, TABLE_Z], [0, .12 * (i - 1), 0]); b.add(wood('mel'), grain(coin(.72, .06, .015, 30, true), 0), [x, TABLE_H - .13, TABLE_Z]);
    const R = (k: number) => .31 + .07 * Math.sin(k * PI), H = TABLE_H - .12; // aduelas: o veio sobe pelo barril
    b.add(wood('escuro'), grain(lathe(Array.from({ length: 9 }, (_, k) => [R(k / 8), H * k / 8]), 22), 1), [x, 0, TABLE_Z]);
    for (const k of [.12, .33, .7, .9]) b.add(M.iron(), lathe([[R(k) + .003, H * k - .024], [R(k) + .014, H * k - .02], [R(k) + .014, H * k + .02], [R(k) + .003, H * k + .024]], 22), [x, 0, TABLE_Z]);
    // girassol num vasinho: atrás e à direita, longe do prato e das mãos
    const v: R3 = [x + .62, TABLE_H, TABLE_Z - .32]; b.mini = true;
    b.add(mat.ceramic(['#f3e8cf', '#7fb0b8', '#f3e8cf'][i], .55), lathe([[0, 0], [.06, 0], [.066, .01], [.066, .1], [.045, .125], [.045, .145], [.056, .152], [.05, .156], [.036, .14]], 14), v);
    sunflower(soft, v[0], v[1] + .1, v[2], .21, .105, 1 + i, -.15, 2); b.mini = false;
  });
}
/** Cadeira de fazenda, amarela, de encosto com ripas. */
function chairs(b: Build) {
  const w = mat.paint('#e6b548', .8), T = SEAT_H - .02, z = CHAIR_Z;
  for (const x of TABLE_X) {
    b.add(wood('claro'), box(.76, .06, .7, .028), [x, T - .02, z]);
    for (const s of [-1, 1]) {
      b.add(w, tube([[s * .32, 0, .29], [s * .31, T - .04, .27]], .032, 1, 7), [x, 0, z]);
      b.add(w, tube([[s * .34, 0, -.36], [s * .33, .5, -.32], [s * .34, .95, -.38], [s * .35, 1.3, -.46]], .034, 8, 7), [x, 0, z]); b.add(w, ball(.048, 9, 6), [x + s * .35, 1.33, z - .47]);
      b.add(w, box(.03, .035, .6, .01), [x + s * .32, .22, z - .03]);
    }
    for (const [y, h, d] of [[.72, .1, -.355], [.94, .11, -.385], [1.17, .15, -.43]]) b.add(w, box(.66, h, .035, .015), [x, y, z + d], [-.15, 0, 0]);
    b.add(w, box(.62, .035, .03, .01), [x, .26, z + .28]);
  }
}
/** Lampiões pendurados em corda. */
function lanterns(b: Build, soft: Build) {
  const m = mat.paint(C.iron, .5);
  for (const x of TABLE_X) {
    const y = 3.4, z = -2.35;
    b.add(m, lathe([[0, 0], [.17, 0], [.18, .02], [.17, .07], [.13, .09], [0, .09]], 18), [x, y, z]); b.add(m, lathe([[.2, .42], [.205, .435], [.12, .52], [.075, .54], [.07, .6], [.03, .62], [0, .62]], 18), [x, y, z]); b.add(m, lathe([[0, .4], [.17, .4], [.2, .42]], 18), [x, y, z]);
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, c = Math.cos(a), s = Math.sin(a); b.add(m, tube([[c * .15, .08, s * .15], [c * .185, .24, s * .185], [c * .16, .42, s * .16]], .011, 5, 4), [x, y, z]); }
    b.add(m, new THREE.TorusGeometry(.184, .01, 4, 20), [x, y + .24, z], [PI / 2, 0, 0]); b.add(m, new THREE.TorusGeometry(.07, .013, 5, 14), [x, y + .68, z]);
    b.add(mat.paint('#b08a58', .95), new THREE.CylinderGeometry(.02, .02, 22, 6, 1, true), [x, y + 11.74, z]);
    soft.add(M.bulb(), ball(.115, 12, 8).scale(1, 1.35, 1), [x, y + .23, z]);
  }
}
/** Fardo amarrado, com palhas soltas. */
function bale(b: Build, soft: Build, x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, seed: number) {
  const r = rng(seed), g = grain(wobble(rbox(w, h, d, .07, 3), .02, 6, seed), 0, 1); b.add(M.hay(), g, [x, y + h / 2, z], [0, yaw, 0]);
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (px: number, py: number, pz: number): R3 => [x + px * c + pz * s, y + py, z - px * s + pz * c];
  b.mini = true; for (const k of [-.24, .24]) b.add(mat.paint('#a8573c', .95), box(.028, h + .035, d + .035, .012), at(k * w, h / 2, 0), [0, yaw, 0]); b.mini = false;
  for (let i = 0; i < 26; i++) { const top = r() > .5, p = at((r() - .5) * w * .96, top ? h : r() * h, top ? (r() - .5) * d : d / 2); soft.add(M.hay(), new THREE.PlaneGeometry(.016, .13 + r() * .1).translate(0, .04, 0), p, [(top ? 0 : .9) + (r() - .5) * 1.3, yaw + (r() - .5), (r() - .5) * 2.4]); }
}
function milkCan(b: Build, soft: Build, x: number, z: number, s: number) {
  const m = mat.enamel('#cdd9d6');
  b.add(m, lathe([[0, 0], [.235, 0], [.25, .02], [.25, .52], [.225, .6], [.15, .69], [.145, .8], [.19, .84], [.2, .86], [.185, .87], [.13, .8], [0, .74]], 24), [x, 0, z], [0, 0, 0], [s, s, s]);
  for (const y of [.05, .5]) b.add(m, new THREE.TorusGeometry(.252, .014, 5, 24), [x, y * s, z], [PI / 2, 0, 0], [s, s, s]);
  for (const k of [-1, 1]) b.add(m, tube([[k * .15, .78, 0], [k * .27, .78, 0], [k * .29, .68, 0], [k * .225, .58, 0]], .018, 8, 5), [x, 0, z], [0, -.35, 0], [s, s, s]);
  [[-.1, 0, .55, .2, 2, .15], [.12, .02, .42, .19, 3, -.2], [.02, .09, .26, .17, 4, 0]].forEach(([dx, dz, h, R, sd, yaw]) => sunflower(soft, x + dx, .74 * s, z + dz, h, R, sd, yaw, 2));
}
/** Caixote de ripas; `y` = altura do fundo. */
function crate(b: Build, x: number, y: number, z: number, w: number, h: number, d: number) {
  const m = wood('claro'); b.add(m, box(w - .03, .03, d - .03, .008), [x, y + .02, z]);
  for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) { const q = y + h * (.27 + i * .48); b.add(m, box(w, h * .4, .03, .008), [x, q, z + s * (d / 2 - .015)]); b.add(m, box(.03, h * .4, d - .06, .008), [x + s * (w / 2 - .015), q, z]); } for (const k of [-1, 1]) b.add(wood('mel'), box(.06, h, .06, .01), [x + s * (w / 2 - .06), y + h / 2, z + k * (d / 2 - .06)]); }
}
function harvest(b: Build, soft: Build, x: number, z: number) {
  crate(b, x, 0, z, .86, .42, .62); b.add(wood('mel'), box(.84, .03, .6, .01), [x, .42, z]); crate(b, x, .44, z, .82, .34, .58);
  const r = rng(6), red = '#c8412f', y = .72; b.mini = true;
  [[-.3, .16, red], [-.12, .18, '#a9bd4d'], [-.31, -.04, '#a9bd4d'], [-.11, -.02, red], [-.29, -.2, red], [-.1, -.2, red], [-.2, .07, red, .1]].forEach(([dx, dz, c, up = 0]: any) => {
    b.add(mat.ceramic(c, .5), lathe([[0, .02], [.045, 0], [.09, .04], [.108, .1], [.09, .16], [.04, .178], [0, .155]], 14), [x + dx, y - .06 + up, z + dz], [(r() - .5) * .4, 0, (r() - .5) * .5]); b.add(mat.paint('#6d4a2c'), new THREE.CylinderGeometry(.007, .009, .07, 4), [x + dx, y + .13 + up, z + dz]);
  });
  // cenouras em pé, com a rama para cima
  [[.1, .13], [.25, .15], [.17, 0], [.31, -.03], [.09, -.15], [.25, -.17]].forEach(([dx, dz], i) => {
    b.add(mat.paint('#e8823a', .75), lathe([[0, 0], [.03, .04], [.056, .2], [.05, .235], [0, .245]], 10), [x + dx, y - .1, z + dz], [0, 0, (i % 3 - 1) * .1]);
    for (let k = 0; k < 4; k++) soft.add(M.leaf(), blade(.2 + r() * .08, .07, .8, ['#6fa54a', '#83b657'][k % 2], 3), [x + dx, y + .13, z + dz], [0, k * 1.6 + i, 0]);
  }); b.mini = false;
}
/** Galinha: as pernas ficam paradas e o corpo, um grupo à parte, inclina para ciscar. */
function hen(b: Build, x: number, z: number, yaw: number) {
  const g = new THREE.Group(), q = new Build(), leg = mat.paint('#e0a03c', .7), w = mat.paint('#fbf3e3', .9), red = mat.paint('#cf4636', .8), H = .2, c = Math.cos(yaw), s = Math.sin(yaw);
  for (const k of [-1, 1]) { const px = x + k * .055 * s, pz = z + k * .055 * c; b.add(leg, new THREE.CylinderGeometry(.012, .012, H, 5), [px, H / 2, pz]); for (const a of [-.6, 0, .6]) b.add(leg, box(.09, .014, .016, .005), [px + Math.cos(yaw + a) * .04, .009, pz - Math.sin(yaw + a) * .04], [0, yaw + a, 0]); }
  // bico para +x; origem no quadril
  q.add(w, wobble(ball(.19, 16, 11).scale(1.15, .92, .86), .008, 6), [0, .09, 0], [0, 0, .12]); q.add(w, lathe([[.12, 0], [.105, .08], [.082, .16], [.08, .22], [.055, .28], [0, .3]], 12), [.13, .13, 0], [0, 0, -.22]);
  for (let i = 0; i < 5; i++) q.add(w, ball(1, 7, 5), [-.2 - i % 2 * .015, .17 + i * .035, (i - 2) * .025], [0, 0, .75 - i * .1], [.12, .05, .035]);
  for (const k of [-1, 1]) { q.add(mat.paint('#eedcbc', .9), ball(1, 10, 6), [-.03, .1, k * .15], [0, 0, .25], [.13, .09, .04]); q.add(mat.paint('#33261f', .4), ball(.013, 7, 5), [.238, .355, k * .062]); }
  [[.215, .43, .03], [.18, .445, .034], [.145, .425, .028]].forEach(([px, py, r]) => q.add(red, ball(r, 7, 5), [px, py, 0], [0, 0, 0], [1, 1.2, .5]));
  q.add(red, ball(.026, 7, 5), [.265, .28, 0], [0, 0, 0], [.8, 1.4, .8]); q.add(leg, new THREE.ConeGeometry(.026, .075, 7), [.3, .335, 0], [0, 0, -PI / 2 - .1]);
  q.done(g); g.position.set(x, H, z); g.rotation.set(0, yaw, 0); g.userData.moves = true; return g;
}
/** 0 parada, 1 com o bico no chão: três bicadas, depois ela descansa e olha em volta. */
const peck = (t: number) => { const k = t % 6; if (k > 2.7) return 0; const e = smoothstep(0, .5, k) * smoothstep(2.7, 2.2, k); return e * (.86 + .14 * Math.cos(k * 9)); };

export const fazenda: Room = {
  id: 'fazenda', hearts: 10,
  sky: { bg: '#efcf98', sun: '#ffdcae', sunPower: 3, ambient: .74, bench: '#ffe9cf' },
  look: {
    id: 'fazenda', cabinet: '#e8c68a', trim: '#f7eedd', fridge: '#f3e3bd', tile: ['#f4e6c4', '#faf1da', '#efd594', '#dccbab'], floor: ['#f1e5cf', '#cf8d74', '#c0a88e'],
    stone: ['#e0d0ba', '#d1bda3', '#eee0cc', '#96795c'], jars: ['#e4d8c2', '#e3ab3f', '#c65f49', '#83a868'],
  },
  build({ b, soft, flat, obj }) {
    shell(b, flat); outdoors(b, soft); tables(b, soft); chairs(b); lanterns(b, soft);
    bale(b, soft, -6.68, 0, -2.95, 1.25, .58, .74, .06, 3); bale(b, soft, -6.86, .57, -3.0, 1.0, .5, .64, -.1, 5); milkCan(b, soft, -5.72, -3.0, .92); harvest(b, soft, 2.02, -3.05);
    const h = hen(b, -3.42, -2.95, -.5); obj.add(h);
    // palhinhas caídas perto dos fardos
    const r = rng(9); for (let i = 0; i < 40; i++) soft.add(M.hay(), new THREE.PlaneGeometry(.018, .14 + r() * .12).rotateX(-PI / 2), [-6.4 + (r() - .3) * 1.9, .007 + i * .0001, -2.5 + r() ** 2 * 1.3], [0, r() * PI, 0]);
    const sh = (x: number, z: number, q: number, k: number, y = 0) => { const c = contact(q, q, k); c.position.x = x; c.position.z = z; c.position.y += y; return c; };
    obj.add(fuse([...TABLE_X.flatMap(x => [sh(x, TABLE_Z, .56, .3), sh(x, CHAIR_Z, .52, .3)]), sh(-3.42, -2.95, .2, .3), ...[-4.35, -3.78, -3.2, -.98, -.42, .18].map(x => sh(x, -4.4, .3, .3, -.025))]), fuse([sh(-6.68, -2.9, .8, .4), sh(-5.72, -3.0, .32, .4), sh(2.02, -3.0, .6, .4)]));
    // sol baixo entrando pela lateral
    const kx = -SUN[0] / SUN[1], kz = -SUN[2] / SUN[1], light = (x: number) => quad([x, .008, .75], [0, 0, 1.7], [kx * 2.9, 0, kz * 2.9], lightMat(1.1));
    obj.add(fuse([-6.4, -3.2, 0].map(light)));
    obj.add(fuse(TABLE_X.map(x => quad([x - 1.1, 2.6, WALL + .21], [2.2, 0, 0], [0, 2, 0], lightMat(.14, true)))));
    const f = M.flower();
    return t => { f.userData.t.value = t; const k = peck(t); h.rotation.z = -k * 1.02; h.rotation.y = -.5 + (1 - k) * Math.sin(t * .9) * .12; };
  },
};
