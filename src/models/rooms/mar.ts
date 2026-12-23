import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { contact, mat } from '../../core/materials';
import { ball, lathe, paint, tube, wobble } from '../../core/shapes';
import { colorTex, drawTex, hex, memo, mixRGB, normalTex, tileNoise } from '../../core/textures';
import { fbm, mesh, mix, PI, rng, smoothstep } from '../../core/util';
import { coin, fuse } from '../leve';
import { blade, box, Build, CHAIR_Z, disk, floorSheet, HIGH, KX, M as K, SEAT_H, sheet, SPAN, TABLE_H, TABLE_X, TABLE_Z, WALL, wood, type Geo, type R3 } from './kit';
import { roomKey, type Room } from './types';

/** O restaurante do fundo do mar: parede de vidro em círculos, colunas de coral, cadeiras de concha e águas-vivas de luz. */
const C = { pearl: '#fbf1e6', coral: '#f0897b', pink: '#f5aca4', lilac: '#a994d6', sun: '#f6c667', deep: '#2f8ea3', sand: '#f3e0c0' };
const ACC = [C.pink, C.lilac, C.sun];
const key = (n: string) => roomKey('mar', n);
/** Painel do oceano: x a partir de VX, y a partir de VY, VW x VH. */
const BACK = WALL - 1.7, VX = -15, VY = -1.5, VW = 21, VH = 15.75;
/** Janelas redondas, uma atrás de cada mesa; entre elas, as colunas. */
const L = -13.5, RY = 2.06, RR = 1.24, STEP = 2.65, BEAM = 3.72, SILL = .56;
const uT = { value: 0 };

/** Escamas: a mais alta cobre a de baixo. Devolve a distância até a borda e o número da escama. */
function scale(u: number, v: number, N: number) {
  const w = 1 / N, h = w / 2, j = Math.ceil(v / h), x = u / w - (j % 2) * .5, k = Math.floor(x) + .5, d = Math.hypot((x - k) * w, v - j * h) / h, i = d < 1;
  const c = i ? Math.floor(x) : Math.floor(u / w - ((j + 1) % 2) * .5);
  return { e: Math.abs(d - 1), id: ((c + N) % N) * 7 + ((i ? j : j - 1) + 2 * N) % (2 * N) * 3, d: i ? d : 0 };
}
const M = { ...K,
  /** ladrilho em escama, cor de areia e madrepérola; a cor do material tinge */
  tile: (color: string, k = .5) => memo('mar:tile' + color, () => {
    const a = hex('#fff3df'), b = hex('#fbd9c8'), c = hex('#d9ebe4'), g = hex('#c9ab88');
    const map = colorTex(key('escama'), 1024, 1024, (u, v) => { const s = scale(u, v, 4), r = (s.id * 37 % 11) / 10, n = fbm(u * 18 + s.id, v * 18, 3, 3), q = .95 + (s.id * 13 % 7) * .008 + (n - .5) * .09; const p = mixRGB(mixRGB(a, b, smoothstep(.55, .9, r) * .8), c, smoothstep(.3, 0, r) * .75); return mixRGB(g, [p[0] * q, p[1] * q, p[2] * q], smoothstep(.02, .055, s.e)); });
    const nm = normalTex(key('escama'), 512, 512, 2.4, (u, v) => { const s = scale(u, v, 4); return smoothstep(.01, .12, s.e) + tileNoise(u, v, 9, 5, 2) * .12; });
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, color, roughness: .6, normalScale: new THREE.Vector2(k, k) });
  }),
  trim: () => mat.paint(C.pearl, .55),
  /** peças com a cor nos vértices: conchas, corais, água-viva */
  tint: () => memo('mar:tint', () => { const m = mat.paint('#fff', .72).clone(); m.vertexColors = true; m.side = THREE.DoubleSide; return m; }),
  jelly: () => memo('mar:jelly', () => { const m = mat.paint('#fff', .6).clone(); m.vertexColors = true; m.side = THREE.DoubleSide; m.emissive.set('#ff9a6a'); m.emissiveIntensity = .16; return m; }),
  top: () => memo('mar:top', () => new THREE.MeshStandardMaterial({ roughness: .55, map: drawTex(key('tampo'), 512, 512, (g, w) => {
    const r = rng(4), c = w / 2; g.fillStyle = '#efbf98'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * w, q = 30 + r() * 60, d = g.createRadialGradient(x, y, 0, x, y, q), k = ['246,208,170', '232,170,140', '240,204,184'][i % 3]; d.addColorStop(0, `rgba(${k},.35)`); d.addColorStop(1, `rgba(${k},0)`); g.fillStyle = d; g.fillRect(x - q, y - q, q * 2, q * 2); }
    // frisos de concha, em leque, só na beirada
    g.strokeStyle = 'rgba(196,122,92,.55)'; g.lineWidth = 3; for (let i = 0; i < 36; i++) { const a = i / 36 * PI * 2; g.beginPath(); g.moveTo(c + Math.cos(a) * c * .8, c + Math.sin(a) * c * .8); g.lineTo(c + Math.cos(a) * c * .97, c + Math.sin(a) * c * .97); g.stroke(); }
    g.strokeStyle = 'rgba(196,122,92,.6)'; g.lineWidth = 4; g.beginPath(); g.arc(c, c, c * .79, 0, 7); g.stroke();
  }) })),
};

// ---- oceano ----
const view = () => memo('mar:view', () => {
  const map = drawTex(key('oceano'), 1024, 768, (g, w, h) => {
    const U = w / VW, X = (x: number) => (x - VX) * U, Y = (y: number) => h - (y - VY) * U, r = rng(7);
    const s = g.createLinearGradient(0, 0, 0, h); for (const [y, c] of [[14.2, '#dcfaf0'], [11, '#a5ecea'], [7.5, '#62d2de'], [4.2, '#35b3d0'], [2.4, '#2a9fc6'], [1, '#48b2c8'], [.2, '#8fd0cc']] as const) s.addColorStop(Math.min(1, Math.max(0, Y(y) / h)), c);
    g.fillStyle = s; g.fillRect(0, 0, w, h);
    const blob = (x: number, y: number, q: number, c: string, a: number, sy = 1) => { const n = (k: number) => c + Math.round(k * 255).toString(16).padStart(2, '0'); g.save(); g.translate(X(x), Y(y)); g.scale(1, sy); const d = g.createRadialGradient(0, 0, 0, 0, 0, q * U); d.addColorStop(0, n(a)); d.addColorStop(.6, n(a * .8)); d.addColorStop(1, n(0)); g.fillStyle = d; g.fillRect(-q * U, -q * U, q * U * 2, q * U * 2); g.restore(); };
    // morros e corais distantes, cada vez mais claros
    const hill = (y: number, a: number, f: number, o: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 6) { const u = x / w * PI * 2; g.lineTo(x, Y(y + a * Math.sin(u * f + o) + a * .5 * Math.sin(u * f * 2.3 + o * 2) + a * .16 * Math.sin(u * 31 + o))); } g.lineTo(w, h); g.fill(); };
    g.filter = 'blur(3px)'; hill(1.75, .42, 3, .6, '#3ba9c9'); hill(1.25, .32, 4, 2.4, '#51b5c9'); g.filter = 'blur(1.6px)';
    g.lineCap = 'round';
    const twig = (x: number, y: number, a: number, l: number, t: number, n: number) => { const x1 = x + Math.sin(a) * l, y1 = y + Math.cos(a) * l; g.lineWidth = t * U; g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x1), Y(y1)); g.stroke(); if (n) for (const k of [-1, 1]) twig(x1, y1, a + k * (.35 + r() * .25), l * .74, t * .8, n - 1); };
    for (let i = 0; i < 17; i++) { const x = VX + (i + .2 + r() * .6) / 17 * VW, y = .75, c = ['#8fa4d6', '#d9a2bd', '#7fc3bd', '#e9b79c'][i % 4]; g.strokeStyle = c; if (i % 3 === 1) { for (let k = 0; k < 3; k++) blob(x + k * .28, y + .1 + (k % 2) * .1, .36, c, .9); } else twig(x, y - .1, (r() - .5) * .2, .34 + r() * .14, .11, 3); }
    // areia clara, com ondinhas
    g.filter = 'blur(1px)'; hill(.62, .07, 5, 1, '#b9dccb'); hill(.4, .07, 4, 3, '#e2e2c2'); g.filter = 'none';
    for (let i = 0; i < 60; i++) blob(VX + r() * VW, mix(VY, .3, r()), .3 + r() * .6, i % 2 ? '#fff4d4' : '#c9d9bd', .35, .16);
  });
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.5, 1.5, 1.5) });
  // raios de luz em leque, descendo da superfície
  m.onBeforeCompile = s => { s.uniforms.uT = uT; s.fragmentShader = 'uniform float uT;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    vec2 q=vMapUv*vec2(${VW.toFixed(1)},${VH.toFixed(2)});float a=(q.x-7.)/(25.-min(q.y,18.)),y=smoothstep(1.6,10.,q.y);
    float r=smoothstep(.15,1.,sin(a*31.+uT*.16)*.6+sin(a*53.-uT*.11+1.)*.4)+.5*smoothstep(.3,1.,sin(a*77.+uT*.2+2.));
    diffuseColor.rgb+=vec3(.36,.5,.44)*r*(.16+.5*y)*smoothstep(1.2,3.,q.y);`); };
  return m;
});
/** Coral de galhos: cada galho se abre em dois, com a ponta redonda. */
function branch(b: Build, m: THREE.Material, o: R3, a: number, l: number, t: number, n: number, r: () => number, flat = .5) {
  const e: R3 = [o[0] + Math.sin(a) * l, o[1] + Math.cos(a) * l, o[2] + (r() - .5) * l * flat], k = (r() - .5) * l * .25;
  b.add(m, tube([o, [(o[0] + e[0]) / 2 + k, (o[1] + e[1]) / 2, (o[2] + e[2]) / 2], e], q => t * (1 - .22 * q), 3, 6)); b.add(m, ball(t * (n ? .8 : .96), 6, n ? 3 : 5), e);
  if (n) for (const s of [-1, 1]) branch(b, m, e, a + s * (.34 + r() * .3), l * (.68 + r() * .16), t * .8, n - 1, r, flat);
}
/** Concha em leque: dobradiça na origem, abre para +y, frisada. Curva para a frente na borda. */
function scallop(R: number, tone: string, o: { ribs?: number; open?: number; cup?: number; seg?: number } = {}) {
  const { ribs = 9, open = 1.28, cup = .16, seg = 4 } = o, N = ribs * seg, J = R < .3 ? 4 : 7, p: number[] = [], c: number[] = [], uv: number[] = [], ix: number[] = [], A = new THREE.Color(tone), W = new THREE.Color('#fff6ea'), k = new THREE.Color();
  for (let i = 0; i <= N; i++) for (let j = 0; j <= J; j++) {
    const s = i / N * 2 - 1, f = Math.abs(Math.sin(i / seg * PI)), a = s * open, q = j / J, r = R * (.05 + .95 * q) * (1 - .1 * s * s) * (1 + .05 * f * q * q), z = R * (cup * q * q - .07 + .05 * f * Math.min(1, q * 2)) + R * .1 * s * s * q;
    p.push(Math.sin(a) * r * .94, Math.cos(a) * r + R * .05, z); uv.push(i / N * 3, q);
    k.copy(A).lerp(W, .62 * smoothstep(.55, 0, q) + (Math.abs(q - .75) < .1 ? .3 : 0) + (j === J ? .35 : 0)).multiplyScalar(mix(.74, 1.04, f)).toArray(c, c.length);
    if (i < N && j < J) { const v = i * (J + 1) + j; ix.push(v, v + J + 1, v + 1, v + 1, v + J + 1, v + J + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** Estrela-do-mar gordinha, de frente para +z. */
function star(R: number, tone: string) {
  const A = new THREE.Color(tone), g = ball(1, 25, 6).rotateX(PI / 2), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), h = Math.atan2(x, y), d = Math.min(1, Math.hypot(x, y)), e = .5 + .5 * Math.cos(h * 5), k = mix(1, .4 + .6 * e ** 1.5, d); a.setXYZ(i, x * R * k, y * R * k, a.getZ(i) * R * .24); }
  g.computeVertexNormals(); return paint(g, (x, y, z, _n, o) => o.copy(A).multiplyScalar(.82 + 1.1 * z / R).lerp(new THREE.Color('#fff0d8'), Math.hypot(x, y) < R * .14 ? .35 : 0));
}
/** Recife do lado de fora do vidro: areia, corais e algas, de verdade, para dar profundidade. */
function reef(b: Build, flat: Build, obj: THREE.Group) {
  const g = new THREE.PlaneGeometry(VW, 30).translate(VX + VW / 2, VY + 15, BACK), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, uv.getY(i) * 30 / VH); flat.add(view(), g);
  const s = new THREE.PlaneGeometry(KX - L, 1.7, 48, 4).rotateX(-PI / 2).translate((KX + L) / 2, 0, WALL - .85), p = s.attributes.position; const ground = (x: number, z: number) => .16 + (WALL - z) * .22 + .1 * Math.sin(x * 1.7) + .05 * Math.sin(x * 3.9 + z);
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i))); s.computeVertexNormals(); flat.add(mat.paint('#e3ddb8', .95), s);
  b.mini = true; const at = (x: number, d: number): R3 => [x, ground(x, WALL - d) - .06, WALL - d];
  const twig = (x: number, d: number, k: number, c: string, seed: number, n = 3) => { const r = rng(seed); for (const a of [-.45, .05, .5]) branch(b, mat.paint(c, .85), at(x + a * .2 * k, d), a, .36 * k, .075 * k, n - 1, r); };
  const lump = (x: number, d: number, k: number, c: string, seed: number) => { const q = at(x, d); b.add(mat.paint(c, .9), wobble(ball(.34 * k, 12, 8), .03 * k, 9, seed), q, [0, 0, 0], [1.1, .95, .8]); b.add(mat.paint(c, .9), wobble(ball(.22 * k, 10, 6), .025 * k, 10, seed + 3), [q[0] + .38 * k, q[1] - .02, q[2] + .08]); };
  const pipes = (x: number, d: number, k: number, c: string) => { const q = at(x, d); [[0, .85, .1], [-.2, .6, .09], [.2, .52, .085], [.06, .36, .075]].forEach(([o, h, t], i) => b.add(mat.paint(c, .85), lathe([[t * .8, 0], [t, h * .5], [t * 1.15, h - .03], [t * 1.05, h], [t * .75, h - .03], [t * .6, h - .14], [0, h - .15]], 10), [q[0] + o * k, q[1], q[2] + (i === 3 ? .14 : 0)], [0, 0, -o * .5], [k, k, k])); };
  const fan = (x: number, d: number, k: number, c: string) => { const q = at(x, d); b.add(M.tint(), scallop(.62 * k, c, { ribs: 7, cup: .06, open: 1.1, seg: 3 }), q); };
  // os maiores ficam nas beiradas das janelas, para não encostar na cabeça de ninguém
  twig(-5.42, .75, 1.35, '#ee7f8e', 3); lump(-5.05, .4, .8, '#f0c065', 5); fan(-3.86, .8, 1.35, '#9a86d8'); pipes(-3.7, .42, .8, '#f3a262');
  twig(-2.78, .7, 1.2, '#f2a05c', 8); lump(-1.2, .5, 1.05, '#e58fb4', 2); pipes(-1.12, .95, 1.35, '#8f7fd2');
  fan(-.12, .8, 1.2, '#ee7f78'); lump(.12, .42, .75, '#7fc9a4', 7); twig(1.5, .7, 1.45, '#e983a6', 12); pipes(1.18, .42, .75, '#f3c25e');
  twig(-6.6, .8, 1.3, '#f2a05c', 6, 2); lump(-7.5, .6, 1.3, '#b59be0', 4); fan(-8.4, .8, 1.3, '#ee7f8e'); lump(2.2, .5, .9, '#f0a96a', 9); b.mini = false;
  // algas compridas que balançam devagar
  const r = rng(9), kelp: Geo[] = []; for (const [x, d, h, n] of [[-6.05, 1.1, 2.9, 4], [-3.35, 1.15, 2.5, 4], [-.72, 1.2, 2.7, 4], [2.1, 1.1, 3.6, 5], [-8, 1.1, 3.8, 5]]) for (let i = 0; i < n; i++) { const q = at(x + (i - n / 2 + .5) * .17, d + (i % 2) * .14); kelp.push(blade(h * (.6 + r() * .4), .2, .1, ['#58ae78', '#3f9c80', '#83c06c'][i % 3], 9).rotateY((r() - .5) * .8).rotateZ((r() - .5) * .16).translate(q[0], q[1], q[2])); }
  const kg = mergeGeometries(kelp), sw = kg.attributes.sway; for (let i = 0; i < sw.count; i++) sw.setX(i, sw.getX(i) ** 1.5 * 3); const k = mesh(kg, M.leaf()); k.castShadow = false; obj.add(k);
}
/** Empresta a um material o passeio dos bichos: `go` = começo, velocidade e balanço; tudo na placa de vídeo. */
function drift<T extends THREE.Material>(m: T, body: string): T { m.onBeforeCompile = s => { s.uniforms.uT = uT; s.vertexShader = 'attribute vec4 go;attribute float sway;uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', body); }; return m; }
const tag = (g: Geo, go: number[], sway?: (x: number, y: number, z: number) => number) => { const p = g.attributes.position, a: number[] = [], w: number[] = []; for (let i = 0; i < p.count; i++) { a.push(...go); w.push(sway ? sway(p.getX(i), p.getY(i), p.getZ(i)) : 0); } g.setAttribute('go', new THREE.Float32BufferAttribute(a, 4)); g.setAttribute('sway', new THREE.Float32BufferAttribute(w, 1)); return g; };
/** Cardumes pequenos e uma tartaruga, longe do vidro, numa malha só. */
function swimmers(obj: THREE.Group) {
  const l: Geo[] = [], r = rng(21), col = (g: Geo, c: string, c2 = c) => { const A = new THREE.Color(c), B = new THREE.Color(c2); return paint(g, (_x, y, _z, _n, o) => o.copy(y < 0 ? B : A)); };
  // peixinhos sem rosto: corpo, faixa clara e rabo
  const school = (x: number, y: number, v: number, n: number, c: string, c2: string, s: number, w: number) => { for (let i = 0; i < n; i++) {
    const d = Math.sign(v), ox = (r() - .5) * w, oy = (r() - .5) * w * .42, k = s * (.85 + r() * .3), go = [x + ox, v, r() * 6, .05];
    const put = (g: Geo) => l.push(tag(g.scale(k * d, k, k).translate(0, 0, r() * .2), go, x => Math.max(0, -x * d) * .5).translate(0, y + oy, BACK + .28));
    put(col(ball(1, 7, 4).scale(.17, .088, .05), c, c2)); put(col(new THREE.ConeGeometry(.085, .12, 4).rotateZ(-PI / 2).scale(1, 1, .3).translate(-.2, 0, 0), c)); put(col(new THREE.ConeGeometry(.05, .11, 3).scale(1, 1, .3).rotateZ(.7).translate(-.02, .085, 0), c));
  } };
  school(-4.2, 2.2, .2, 7, '#ff9a3d', '#ffd08a', 1, 1.5); school(.9, 1.95, .2, 6, '#ff7f78', '#ffd2c4', .95, 1.3); school(-11.6, 3, .2, 8, '#ffdf7c', '#fff4cc', .9, 1.6);
  school(-2, 6.4, -.16, 9, '#ff9a3d', '#ffd08a', 1.25, 2.4); school(-10, 5.3, -.16, 7, '#e6a5dc', '#fbe2f4', 1.2, 2);
  // tartaruga: casco em gomos, nadadeiras que batem devagar
  const turtle = (x: number, y: number, v: number, s: number) => {
    const go = [x, v, 1, .12], put = (g: Geo, f?: (x: number, y: number, z: number) => number) => l.push(tag(g.rotateX(.62).rotateZ(.14).scale(s, s, s), go, f).translate(0, y, BACK + .5));
    const A = new THREE.Color('#5d9a5c'), B = new THREE.Color('#8cc078'), D = new THREE.Color('#e9e2b0'), sk = '#9ccf8e', sh = ball(1, 24, 12), q = sh.attributes.position;
    for (let i = 0; i < q.count; i++) { const h = q.getY(i); q.setXYZ(i, q.getX(i) * .46, h > 0 ? h * .22 : h * .08, q.getZ(i) * .36); } sh.computeVertexNormals();
    put(paint(sh, (px, py, pz, _n, o) => { const u = px / .46, w = pz / .36, d = Math.hypot(u, w), a = Math.atan2(w, u), e = d < .42 ? Math.abs(d - .42) * 3 : Math.min(Math.abs(d - .42) * 3, Math.abs(Math.sin(a * 3)) * d); if (py < .004) o.copy(D); else o.copy(B).lerp(A, smoothstep(.1, .34, e)); }));
    put(col(ball(1, 12, 8).scale(.14, .1, .105).translate(.58, .04, 0), sk)); put(col(ball(1, 8, 5).scale(.12, .06, .07).translate(.46, .01, 0), sk)); put(col(ball(1, 6, 4).scale(.09, .03, .04).translate(-.5, 0, 0), sk));
    for (const z of [-1, 1]) { put(col(ball(1, 12, 6).scale(.1, .025, .3).rotateY(z * -.5).translate(.2, -.02, z * .48), sk), (_x, _y, pz) => Math.abs(pz) * .5); put(col(ball(1, 8, 5).scale(.13, .022, .08).rotateY(z * .7).translate(-.4, -.02, z * .27), sk), (_x, _y, pz) => Math.abs(pz) * .2); }
  };
  turtle(-6, 2.75, .14, .9); turtle(2.5, 7.6, .12, 1.35);
  const m = memo('mar:swim', () => drift(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, emissive: '#2a9fb8', emissiveIntensity: .1 }), `vec3 transformed=position;
    transformed.x=position.x+mod(go.x+go.y*uT+15.,21.)-15.;transformed.y+=sin(uT*.5+go.z)*go.w+step(.1,go.w)*sin(uT*1.3)*sway*.7;transformed.z+=(1.-step(.1,go.w))*sin(uT*5.+go.z)*sway;`));
  const o = new THREE.Mesh(mergeGeometries(l.map(g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; })), m); o.frustumCulled = false; o.userData.noShadow = true; obj.add(o);
}
/** Fios de bolhas subindo do recife. */
function bubbles(obj: THREE.Group) {
  const r = rng(5), l: Geo[] = []; for (const [x, z] of [[-5.35, -.5], [-1.35, -.45], [1.62, -.5], [-7.9, -.5]]) for (let i = 0; i < 9; i++) { const s = .07 + r() * .11; l.push(tag(new THREE.PlaneGeometry(s, s), [i / 9 * 11 + r() * .9, .34 + r() * .05, r() * 6, .06]).translate(x + (r() - .5) * .3, 0, WALL + z)); }
  const m = memo('mar:bubble', () => drift(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: new THREE.Color(1.7, 1.8, 1.8), map: drawTex(key('bolha'), 64, 64, g => { const d = g.createRadialGradient(32, 32, 8, 32, 32, 30); d.addColorStop(0, 'rgba(255,255,255,.12)'); d.addColorStop(.7, 'rgba(255,255,255,.28)'); d.addColorStop(.9, 'rgba(255,255,255,.95)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(22, 21, 7, 5, -.7, 0, 7); g.fill(); }) }), 'vec3 transformed=position;transformed.y+=.5+mod(go.x+go.y*uT,11.);transformed.x+=sin(uT*1.1+go.z)*go.w;'));
  const o = new THREE.Mesh(mergeGeometries(l), m); o.frustumCulled = false; o.renderOrder = 1; o.userData.noShadow = true; obj.add(o);
}

// ---- salão ----
function shell(b: Build, soft: Build, flat: Build) {
  flat.add(M.tile('#f6e2c8', .6), floorSheet(L, KX, WALL - .05, 34, 2.9));
  // cozinha e mureta: escamas em relevo, da mesma família do piso
  flat.add(M.tile('#ddd0ee', .7), sheet(KX, SPAN, 0, HIGH, 2.4), [0, 0, WALL]); flat.add(M.tile('#f7bdb0', .7), sheet(L, KX, 0, SILL, 1.5), [0, 0, WALL + .05]);
  const t = M.trim(), n = KX - L, m = (KX + L) / 2; b.add(t, box(n, .09, .24, .035), [m, SILL, WALL + .06]); b.add(t, box(n, .12, .07, .02), [m, .06, WALL + .08]);
  // janelas redondas, com rebites dourados e um risco de brilho no vidro
  const shine = memo('mar:shine', () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .34, depthWrite: false }));
  for (let i = -1; i < 3; i++) {
    const x = TABLE_X[0] + i * STEP; b.add(t, new THREE.TorusGeometry(RR, .085, 7, 42), [x, RY, WALL + .06]); b.mini = true;
    for (let k = 0; k < 8; k++) { const a = (k + .5) / 8 * PI * 2; b.add(mat.brass(), ball(.028, 5, 3), [x + Math.cos(a) * RR, RY + Math.sin(a) * RR, WALL + .142]); } b.mini = false;
    for (const [a, l, r] of [[1.85, .62, 1.02], [2.6, .16, 1.02], [2, .3, .9]]) soft.add(shine, new THREE.RingGeometry(r, r + .055, 14, 1, a, l), [x, RY, WALL + .02]);
  }
  // colunas de coral: tronco entre as janelas e galhos que se abrem em cima
  const coral = mat.paint(C.coral, .85);
  for (let i = -1; i < 3; i++) {
    const x = TABLE_X[0] + (i + .5) * STEP, z = WALL + .17, r = rng(i + 30); if (x > KX - .3) continue;
    b.add(coral, wobble(lathe([[.3, 0], [.27, .1], [.17, .32], [.125, .8], [.105, 1.5], [.1, 2.1], [.115, 2.5], [.09, 2.62], [0, 2.66]], 12), .022, 6, i), [x, 0, z]);
    for (const s of [-1, 1]) { branch(b, coral, [x + s * .03, 2.45, z], s * .42, .52, .088, 1, r, .12); b.add(coral, tube([[x + s * .1, .3, z], [x + s * .25, .52, z + .04], [x + s * .33, .84, z]], q => .075 * (1 - .2 * q), 5, 7)); b.add(coral, ball(.064, 7, 5), [x + s * .33, .84, z]); }
    branch(b, coral, [x, 2.55, z], .02, .5, .085, 0, r, .1);
  }
  // viga e, em cima, um leque de concha todo de vidro: aparece inteiro com a tela em pé
  b.add(t, box(n, .17, .2, .05), [m, BEAM, WALL + .07]); b.add(mat.brass(), box(n, .03, .03, .01), [m, BEAM - .03, WALL + .175]);
  b.mini = true; const cx = TABLE_X[1], R = 4.15, y0 = BEAM + .08, N = 8, at = (a: number, q: number): R3 => [cx + Math.cos(a) * q, y0 + Math.sin(a) * q, WALL + .07];
  for (let i = 0; i < N; i++) {
    const a = i / N * PI, d = PI / N, e = a + d; if (i) b.add(t, tube([at(a, .7), at(a, R)], .06, 1, 8));
    b.add(t, tube([at(a, R), at(a + d * .2, R + .3), at(a + d * .5, R + .46), at(e - d * .2, R + .3), at(e, R)], .085, 10, 8)); b.add(t, ball(.13, 10, 8), at(e, R));
  }
  b.add(t, ball(.13, 10, 8), at(0, R)); b.add(M.tint(), scallop(.95, C.pink, { ribs: 11, seg: 3, open: 1.45 }), [cx, y0 - .02, WALL + .12]); b.mini = false;
}
function tables(b: Build) {
  TABLE_X.forEach((x, i) => {
    const g = disk(i), p = g.attributes.position; for (let k = 0; k < p.count; k++) g.attributes.uv.setXY(k, p.getX(k) / 1.72 + .5, p.getZ(k) / 1.72 + .5);
    b.add(M.top(), g, [x, TABLE_H - .07, TABLE_Z]); b.add(M.trim(), new THREE.TorusGeometry(.835, .045, 6, 32), [x, TABLE_H - .062, TABLE_Z], [PI / 2, 0, 0]);
    // pé de coral: um tronco baixo que se abre para segurar o tampo
    const c = mat.paint([C.coral, '#9c86cf', '#f2b050'][i], .85), z = TABLE_Z;
    b.add(c, wobble(lathe([[0, 0], [.36, 0], [.38, .04], [.3, .09], [.16, .16], [.12, .28], [.13, .36], [0, .42]], 16), .016, 7, i), [x, 0, z]);
    for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2 + .3, s = Math.sin(a), q = Math.cos(a), o = k % 2 ? .46 : .56; b.add(c, tube([[s * .05, .2, q * .05], [s * .2, .38, q * .2], [s * o * .8, .52, q * o * .8], [s * o, .73, q * o]], t => .07 - .02 * t, 5, 6), [x, 0, z]); if (k % 2) { b.add(c, tube([[s * .24, .42, q * .24], [s * .44, .4, q * .44], [s * .54, .5, q * .54]], .038, 4, 6), [x, 0, z]); b.add(c, ball(.043, 6, 5), [x + s * .54, .5, z + q * .54]); } }
    // conchinha aberta com uma pérola: atrás e à direita, longe do prato e das mãos
    const v: R3 = [x + .6, TABLE_H, z - .3], t = [C.lilac, C.sun, C.coral][i]; b.add(M.tint(), scallop(.17, t, { ribs: 7, seg: 2 }), [v[0], v[1] + .02, v[2] - .05], [-.35, -.1, 0]); b.mini = true;
    b.add(M.tint(), scallop(.16, t, { ribs: 7, seg: 2 }), [v[0], v[1] + .025, v[2] - .06], [1.62, 0, 0]); b.add(mat.ceramic('#fff7ef', .3), ball(.046, 12, 9), [v[0] + .005, v[1] + .07, v[2] + .035]); b.mini = false;
  });
}
/** Cadeira: encosto de concha, almofada redonda e pé de pérola. */
function chairs(b: Build) {
  TABLE_X.forEach((x, i) => {
    const z = CHAIR_Z, T = SEAT_H, w = M.trim();
    b.add(M.tint(), scallop(.98, ACC[i], { ribs: 9, seg: 4, open: 1.12 }), [x, T - .16, z - .3], [-.14, 0, 0]);
    b.add(mat.cloth(['#fbdcd2', '#e2d8f3', '#fdebc4'][i], 4), coin(.39, .1, .045, 28, true), [x, T - .1, z]);
    b.add(w, lathe([[0, 0], [.29, 0], [.3, .03], [.2, .07], [.075, .13], [.065, .22], [.12, .29], [.3, .35], [.41, .4], [.4, .425], [0, .425]], 17), [x, 0, z]);
  });
}
/** Luminária de água-viva: cúpula acesa e fitinhas. */
function lamps(b: Build, soft: Build) {
  TABLE_X.forEach((x, i) => {
    const p: R3 = [x, 3.42, -2.6], A = new THREE.Color(['#ff8f80', '#a98ae6', '#ffb93f'][i]), W = new THREE.Color('#fff4e2');
    const g = lathe([[.3, .03], [.37, 0], [.385, .04], [.37, .13], [.315, .23], [.225, .305], [.11, .345], [0, .355]], 30), a = g.attributes.position; for (let k = 0; k < a.count; k++) { const h = Math.atan2(a.getX(k), a.getZ(k)), f = smoothstep(.2, 0, a.getY(k)); a.setY(k, a.getY(k) - f * .045 * Math.abs(Math.sin(h * 5))); } g.computeVertexNormals();
    b.add(M.jelly(), paint(g, (_x, y, _z, _n, o) => o.copy(A).lerp(W, y < .03 ? .5 : .35 * smoothstep(.2, .36, y))), p); b.mini = true;
    const r = rng(i + 3); for (let k = 0; k < 7; k++) { const h = k / 7 * PI * 2 + .2, q = k % 2 ? .24 : .15, len = (k % 2 ? .34 : .46) + r() * .08, o = r() * 6, t = tube(Array.from({ length: 5 }, (_, j) => [Math.sin(h) * q + Math.sin(j * 1.7 + o) * .03, .06 - j / 4 * len, Math.cos(h) * q]), u => .021 * (1 - .55 * u), 8, 5); b.add(M.jelly(), paint(t, (_x, y, _z, _n, c) => c.copy(A).lerp(W, .1 - y * .5)), p); }
    b.mini = false; soft.add(M.bulb(), ball(.1, 12, 8), [x, p[1] + .1, p[2]]); b.add(mat.brass(), ball(.04, 8, 6), [x, p[1] + .37, p[2]]); b.add(mat.paint(C.pearl), new THREE.CylinderGeometry(.014, .014, 22, 6, 1, true), [x, p[1] + 11.38, p[2]]);
  });
}
/** Baú do tesouro aberto, com moedas e pérolas. */
function chest(b: Build, x: number, z: number, ry: number) {
  const w = wood('escuro'), m = wood('mel'), g = mat.brass(), W = 1.02, D = .62, H = .46, add = (k: THREE.Material, o: Geo, p: R3, r: R3 = [0, 0, 0], s: R3 = [1, 1, 1]) => { const e = o.clone().scale(s[0], s[1], s[2]).rotateX(r[0]).rotateY(r[1]).rotateZ(r[2]).translate(p[0], p[1], p[2]).rotateY(ry); b.add(k, e, [x, 0, z]); };
  for (let i = 0; i < 3; i++) add(i % 2 ? w : m, box(W - .02, H / 3 - .008, D, .02), [0, H / 6 + i * H / 3 + .02, 0]);
  // tampa abaulada, em pé atrás: o lado de dentro olha para a menina
  const lid = (r: number, r1: number, w: number) => { const q = new THREE.Shape(); q.absarc(0, 0, r, 0, PI, false); if (r1) q.absarc(0, 0, r1, PI, 0, true); return new THREE.ExtrudeGeometry(q, { depth: w, bevelEnabled: false, curveSegments: 9 }).translate(0, 0, -w / 2).rotateY(PI / 2).rotateX(-1.32).translate(0, H + .3, -D / 2 + .02); };
  for (const s of [-1, 0, 1]) { add(g, box(.09, H + .02, D + .03, .012), [s * (W / 2 - .05), H / 2 + .02, 0]); add(g, lid(.345, .25, .09), [s * (W / 2 - .05), 0, 0]); }
  add(m, lid(.325, .27, W - .02), [0, 0, 0]); for (const s of [-1, 1]) add(w, lid(.3, 0, .03), [s * (W / 2 - .03), 0, 0]); add(g, box(W + .02, .05, D + .04, .015), [0, H + .01, 0]);
  add(g, box(.17, .19, .05, .02), [0, H - .06, D / 2 + .015]); b.mini = true; add(mat.paint('#4a3227'), ball(.026, 7, 5), [0, H - .05, D / 2 + .04]);
  add(mat.paint('#e6ab3f', .45), wobble(ball(1, 18, 10), .06, 5, 3), [0, H - .02, .02], [0, 0, 0], [W / 2 - .06, .17, D / 2 - .03]);
  const r = rng(6); for (let i = 0; i < 15; i++) { const px = (r() - .5) * (W - .24), pz = (r() - .4) * (D - .2), h = H + .15 * Math.sqrt(Math.max(0, 1 - (px / .46) ** 2 - (pz / .3) ** 2)); add(i % 4 ? mat.paint('#f7c855', .4) : mat.ceramic('#fff4ea', .3), i % 4 ? coin(.062, .018, .005, 12, true) : ball(.055, 9, 7), [px, h, pz], i % 4 ? [r() * .9, 0, r() * .8 - .4] : [0, 0, 0]); } b.mini = false;
}
/** Âncora encostada na mureta. */
function anchor(b: Build, x: number, z: number, s: number) {
  const m = mat.paint(C.deep, .6), R: R3 = [-.16, -.12, .12], add = (k: THREE.Material, g: Geo) => b.add(k, g, [x, 0, z], R, [s, s, s]);
  add(m, tube([[0, .1, 0], [0, 1.28, 0]], .058, 1, 9)); add(m, new THREE.TorusGeometry(.12, .035, 7, 18).translate(0, 1.42, 0)); add(m, tube([[-.3, 1.12, 0], [.3, 1.12, 0]], .042, 1, 8)); for (const e of [-1, 1]) add(m, ball(.062, 8, 6).translate(e * .3, 1.12, 0));
  add(m, tube([[-.5, .46, 0], [-.42, .24, 0], [-.2, .09, 0], [0, .05, 0], [.2, .09, 0], [.42, .24, 0], [.5, .46, 0]], t => .062 + .02 * Math.sin(t * PI), 16, 8)); for (const e of [-1, 1]) add(m, new THREE.ConeGeometry(.13, .24, 4).scale(1, 1, .5).rotateZ(e * -.3).translate(e * .51, .5, 0));
  b.mini = true; add(mat.paint('#efd6a4', .9), tube([[.02, 1.36, .07], [.17, 1.22, .06], [.02, .98, .09], [-.13, .82, .02], [0, .66, .085], [.13, .52, .03], [.04, .34, .09], [.12, .12, .13], [.3, .03, .2]], .026, 26, 6)); b.mini = false;
}
/** Luz da água no chão: duas redes de luz que deslizam uma sobre a outra. */
function ripples(obj: THREE.Group) {
  const m = memo('mar:ripple', () => {
    const N = 5, r = rng(14), pt = Array.from({ length: N * N }, () => [r(), r()]);
    const map = colorTex(key('ondas'), 256, 256, (u, v) => { let a = 9, b = 9; const X = Math.floor(u * N), Y = Math.floor(v * N); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const q = pt[(X + i + N) % N + (Y + j + N) % N * N], d = Math.hypot(X + i + q[0] - u * N, Y + j + q[1] - v * N); if (d < a) { b = a; a = d; } else if (d < b) b = d; } const c = 255 * smoothstep(.3, 0, b - a); return [c, c, c]; }).clone(); map.colorSpace = THREE.NoColorSpace; map.needsUpdate = true;
    const k = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(.8, .88, .72), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -3 }); k.userData.c = k.color.clone();
    k.onBeforeCompile = s => { s.uniforms.uT = uT; s.fragmentShader = 'uniform float uT;\n' + s.fragmentShader.replace('#include <map_fragment>', `vec2 q=vMapUv,w=vec2(sin(q.y*5.+uT*.4),cos(q.x*5.+uT*.33))*.035;
      float a=texture2D(map,q+w+uT*vec2(.011,.006)).r,b=texture2D(map,q*.6-w+vec2(.37,.11)-uT*vec2(.007,.01)).r;diffuseColor.rgb*=a*a*(.32+.68*b);`); };
    return k;
  });
  const o = new THREE.Mesh(floorSheet(L, KX - .06, WALL + .1, 12, 3.3).translate(0, .008, 0), m); o.renderOrder = 2; o.userData.noShadow = true;
  o.onBeforeRender = r => { m.color.copy(m.userData.c).multiplyScalar(r.getRenderTarget() ? 1 : .16); }; obj.add(o); // na qualidade leve a mistura já é na cor da tela
}

export const mar: Room = {
  id: 'mar', hearts: 72,
  sky: { bg: '#f3e4d6', sun: '#ffeeda', sunPower: 3.05, ambient: .42, bench: '#fff1e0', light: .88, ao: 1.7 },
  look: {
    id: 'mar', cabinet: '#b3a3d3', trim: '#fbf3ea', fridge: '#f6b7ab', tile: ['#a9c0e6', '#c6d6f1', '#90aadb', '#f5eff0'], floor: ['#fbf1e8', '#b3dedd', '#d5c8c4'],
    stone: ['#ecd9c6', '#dcc3b1', '#f7e8d8', '#a78a80'], jars: ['#f6ebdf', '#f3bd5c', '#ee8779', '#7cc3c6'],
  },
  build({ b, soft, flat, obj }) {
    reef(b, flat, obj); swimmers(obj); bubbles(obj); shell(b, soft, flat); tables(b); chairs(b); lamps(b, soft); ripples(obj);
    chest(b, -6.5, -2.82, .32); anchor(b, 2.02, -3.12, .95);
    // cozinha: escotilha redonda e estrelas-do-mar na parede
    const pw = new THREE.CircleGeometry(.44, 28).translate(3.3, 3.5, WALL + .015), p = pw.attributes.position; for (let i = 0; i < p.count; i++) pw.attributes.uv.setXY(i, (p.getX(i) - VX) / VW, (p.getY(i) - 1.9 - VY) / VH); flat.add(view(), pw);
    b.add(M.trim(), new THREE.TorusGeometry(.45, .065, 8, 32), [3.3, 3.5, WALL + .05]);
    const st = (x: number, y: number, z: number, s: number, c: string, a: number) => b.add(M.tint(), star(s, c), [x, y, z], [0, 0, a]);
    st(6.35, 3.5, WALL + .06, .36, C.coral, .2); st(7.05, 3.95, WALL + .06, .22, C.sun, -.3); st(6.9, 6.2, WALL + .06, .5, C.sun, .3); st(3.4, 6.5, WALL + .06, .42, C.coral, -.2);
    st(-7.3, .3, WALL + .12, .17, C.sun, .3); st(1.38, .3, WALL + .12, .15, C.sun, -.2);
    const sh = (x: number, z: number, r: number, k: number) => { const c = contact(r, r, k); c.position.x = x; c.position.z = z; return c; };
    obj.add(fuse(TABLE_X.flatMap(x => [sh(x, TABLE_Z, .62, .3), sh(x, CHAIR_Z, .5, .3)])), fuse([sh(-6.5, -2.8, .62, .4), sh(2.02, -3.05, .36, .4), ...[-8.575, -5.925, -3.275, -.625].map(x => sh(x, WALL + .2, .34, .4))]));
    return t => { uT.value = t; };
  },
};
