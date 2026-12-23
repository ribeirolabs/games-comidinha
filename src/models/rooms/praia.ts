import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { contact, mat } from '../../core/materials';
import { ball, lathe, paint, tube, wobble } from '../../core/shapes';
import { colorTex, drawTex, hex, memo, mixRGB, normalTex, tileNoise, woodTex } from '../../core/textures';
import { fbm, mesh, mix, PI, rng, smoothstep } from '../../core/util';
import { coin, fuse } from '../leve';
import { box, Build, CHAIR_Z, disk, floorSheet, HIGH, KX, M as K, plant, SEAT_H, sheet, SPAN, TABLE_H, TABLE_X, TABLE_Z, WALL, wood, type Geo, type R3 } from './kit';
import { roomKey, type Room } from './types';

/** O quiosque da praia: aberto para o mar, com mureta de tábuas, telhado de palha e coqueiro. */
const C = { white: '#fbf5e8', blue: '#cdeefc', coral: '#ee7c66', aqua: '#3fb0b8', sun: '#f6c550', cream: '#fff3dc' };
const ACC = [C.coral, C.aqua, C.sun];
const key = (n: string) => roomKey('praia', n);
/** Fundo do mar: um painel logo atrás da mureta. */
const BACK = WALL - 1.6, SHORE = .72, HORIZON = 2.08;

const M = { ...K,
  /** o mesmo tabuado da casinha, desbotado de sol */
  deck: () => memo('praia:deck', () => {
    const t = woodTex('salao', '#c69a68', '#a6774a', 10, '#8f6540', 4);
    const map = drawTex(key('deck'), 1024, 1024, (g, w, h) => { g.drawImage(t.map.image as CanvasImageSource, 0, 0, w, h); g.globalCompositeOperation = 'saturation'; g.fillStyle = 'rgba(128,128,128,.16)'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'screen'; g.fillStyle = '#5a5044'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; });
    return new THREE.MeshStandardMaterial({ map, normalMap: t.normalMap, roughness: .8, normalScale: new THREE.Vector2(.5, .5) });
  }),
  /** tábuas pintadas de branco; a cor do material tinge */
  plank: (color: string) => memo('praia:plank' + color, () => {
    const N = 6, f = (u: number) => { const k = u * N % 1; return Math.min(k, 1 - k); };
    const map = colorTex(key('tabuas'), 384, 384, (u, v) => { const i = Math.floor(u * N), e = f(u), s = (.95 + (i * 37 % 5 - 2) * .012 + .05 * tileNoise(u, v, 4, 3, 3) - .05 * smoothstep(.6, .8, fbm(u * 60 + i * 7, v * 5, 2, 2))) * mix(.62, 1, smoothstep(.012, .05, e)); return mixRGB([255 * s, 252 * s, 246 * s], [226 * s, 214 * s, 196 * s], smoothstep(.62, .8, fbm(u * 40 + i * 5, v * 4, 6, 3)) * .22); });
    const nm = normalTex('lambri', 384, 128, 1.6, u => smoothstep(.01, .07, f(u)));
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, color, normalScale: new THREE.Vector2(.8, .8), roughness: .8 });
  }),
  straw: () => memo('praia:straw', () => {
    const a = hex('#efcf8b'), b = hex('#c2914c'), c = hex('#fbe6b2');
    const map = colorTex(key('palha'), 256, 256, (u, v) => { const n = tileNoise(u, v * .12, 46, 3, 2), q = tileNoise(u, v * .3, 14, 8, 2); return mixRGB(mixRGB(a, b, smoothstep(.5, .3, n) * .8), c, smoothstep(.52, .72, q) * .7); });
    return new THREE.MeshStandardMaterial({ map, color: '#f3dba6', vertexColors: true, roughness: .92, side: THREE.DoubleSide });
  }),
  bamboo: () => mat.paint('#e3bf78', .6),
  trim: () => mat.paint(C.white, .7),
};

// ---- paisagem ----
/** Céu, mar e areia sem detalhe. O painel mede 24 x 12, com a base em y = -1.5. */
const VX = -20, VY = -1.5;
const view = () => memo('praia:view', () => {
  const map = drawTex(key('mar'), 1024, 512, (g, w, h) => {
    const U = w / 24, X = (x: number) => (x - VX) * U, Y = (y: number) => h - (y - VY) * U, r = rng(5);
    const band = (y1: number, y0: number, l: readonly (readonly [number, string])[]) => { const s = g.createLinearGradient(0, Y(y1), 0, Y(y0)); l.forEach(([t, c]) => s.addColorStop(t, c)); g.fillStyle = s; g.fillRect(0, Y(y1), w, Y(y0) - Y(y1) + 1); };
    band(10.5, HORIZON, [[0, '#4fb0ea'], [.55, '#6cc3f0'], [.82, '#8fd5f4'], [.94, '#b4e6f4'], [1, '#d8f3ea']]);
    band(HORIZON, SHORE - .2, [[0, '#2f9fcb'], [.3, '#3db4d2'], [.7, '#62cfd6'], [.92, '#a4e6de'], [1, '#c9f0e2']]);
    const blob = (x: number, y: number, q: number, c: string, a: number, sy = 1) => { const n = (k: number) => c + Math.round(k * 255).toString(16).padStart(2, '0'); g.save(); g.translate(X(x), Y(y)); g.scale(1, sy); const d = g.createRadialGradient(0, 0, 0, 0, 0, q * U); d.addColorStop(0, n(a)); d.addColorStop(.6, n(a * .8)); d.addColorStop(1, n(0)); g.fillStyle = d; g.fillRect(-q * U, -q * U, q * U * 2, q * U * 2); g.restore(); };
    // faixas do mar
    for (let i = 0; i < 46; i++) blob(VX + r() * 24, mix(SHORE + .15, HORIZON - .1, r()), .5 + r() * .9, i % 2 ? '#e2fbf4' : '#2c9ec4', .16, .07);
    // nuvens fofas: uma fileira baixa e outras lá no alto, para o tablet em pé
    for (const [x, y, s] of [[-9.2, 3.1, .8], [-3.4, 2.95, .62], [1.4, 3.15, .7], [-14, 3, .9], [-5.6, 8.9, 1.5], [.4, 7.3, 1.25], [-12, 7.4, 1.4]]) for (let k = 0; k < 9; k++) { const a = k / 8 * 2 - 1; blob(x + a * s * 1.2, y + (1 - a * a) * s * (.1 + .35 * (k % 2)), s * (.24 + .34 * (1 - a * a)), '#fff9e4', .85, .82); }
    // ilhota com coqueiros
    const ix = 1.32; blob(ix, HORIZON - .02, .95, '#f6e2b0', 1, .13); g.fillStyle = '#7dbb7c'; g.beginPath(); g.ellipse(X(ix - .05), Y(HORIZON), .72 * U, .3 * U, 0, PI, 0); g.fill(); g.fillStyle = '#94cc88'; g.beginPath(); g.ellipse(X(ix + .28), Y(HORIZON), .42 * U, .2 * U, 0, PI, 0); g.fill();
    g.lineCap = 'round';
    for (const [x, q, s] of [[-.22, .66, -.12], [.14, .46, .12]]) {
      const tx = ix + x + s, ty = HORIZON + q; g.strokeStyle = '#a98a62'; g.lineWidth = .06 * U; g.beginPath(); g.moveTo(X(ix + x), Y(HORIZON + .2)); g.quadraticCurveTo(X(ix + x), Y(HORIZON + q * .6), X(tx), Y(ty)); g.stroke();
      g.strokeStyle = '#5fa968'; g.lineWidth = .085 * U; for (const a of [-1, -.6, .1, .6, 1]) { g.beginPath(); g.moveTo(X(tx), Y(ty)); g.quadraticCurveTo(X(tx + a * .25), Y(ty + .16), X(tx + a * .42), Y(ty - .12 * Math.abs(a) + .04)); g.stroke(); }
    }
    // areia molhada e seca
    const edge = (o: number) => { g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, Y(SHORE + o + Math.sin(x / w * PI * 2 * 5) * .05 + Math.sin(x / w * PI * 2 * 11 + 1) * .025)); g.lineTo(w, h); g.fill(); };
    g.fillStyle = '#dcc596'; edge(0); g.fillStyle = '#ead5a4'; edge(-.1); g.fillStyle = '#f4e2b6'; edge(-.2);
    for (let i = 0; i < 40; i++) blob(VX + r() * 24, mix(VY, SHORE - .4, r()), .3 + r() * .6, i % 2 ? '#fdf0cc' : '#e6cd98', .4, .2);
  });
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.6, 1.6, 1.55) });
});
/** Pontinhos de luz no mar e a renda de espuma, na mesma imagem (metade de cima e de baixo). */
const shine = () => memo('praia:shine', () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: new THREE.Color(2, 2, 1.95), map: drawTex(key('brilho'), 1024, 256, (g, w, h) => {
  const r = rng(12), H = h / 2; g.fillStyle = '#fff';
  for (let i = 0; i < 115; i++) { const k = r(), y = 6 + k * (H - 14), L = (4 + r() * 16) * (.5 + k); g.globalAlpha = .3 + r() * .55; g.beginPath(); g.ellipse(r() * w, y, L, .9 + k * 1.3, 0, 0, 7); g.fill(); }
  const wave = (o: number, th: number, a: number) => { g.globalAlpha = a; g.beginPath(); for (let s = 0; s < 2; s++) for (let i = 0; i <= w; i += 6) { const x = s ? w - i : i, u = x / w * PI * 2, y = H + H * .5 + o + Math.sin(u * 5 + PI) * 7 + Math.sin(u * 11 + 4) * 4, e = th * (.6 + .4 * Math.sin(u * 17 + o)); if (!s && !i) g.moveTo(x, y); else g.lineTo(x, s ? y + e : y - e); } g.fill(); };
  wave(6, 7, .95); wave(-14, 3, .6); wave(-28, 1.8, .4);
}) }));
/** Triângulos chapados, cada um com sua cor. */
function flatTris(l: readonly (readonly [string, ...number[]])[]) {
  const g = new THREE.BufferGeometry(), p: number[] = [], c: number[] = [], k = new THREE.Color();
  for (const [t, ...q] of l) for (let i = 0; i < 6; i += 2) { p.push(q[i], q[i + 1], 0); k.set(t).toArray(c, c.length); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}
function scenery(flat: Build, obj: THREE.Group) {
  const g = new THREE.PlaneGeometry(24, 30).translate(VX + 12, VY + 15, BACK), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, uv.getY(i) * 30 / 12); flat.add(view(), g);
  const strip = (y0: number, y1: number, v0: number, z: number) => { const q = new THREE.PlaneGeometry(24, y1 - y0).translate(VX + 12, (y0 + y1) / 2, BACK + z); for (let i = 0; i < 4; i++) q.attributes.uv.setY(i, v0 + q.attributes.uv.getY(i) * .5); const o = mesh(q, shine()); o.castShadow = o.receiveShadow = false; o.userData.moves = o.userData.noShadow = true; o.renderOrder = 1; obj.add(o); return o; };
  const sea = strip(SHORE + .22, HORIZON - .04, .5, .03), foam = strip(SHORE - .3, SHORE + .3, 0, .05);
  const boat = mesh(flatTris([['#fffaf0', .03, .2, .03, 1.02, .5, .2], [C.coral, -.03, .24, -.03, .9, -.36, .24], ['#fff1d8', -.42, .15, .52, .15, .34, -.02], ['#fff1d8', -.42, .15, .34, -.02, -.28, -.02]]), memo('praia:boat', () => new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.5, 1.5), side: THREE.DoubleSide })));
  boat.castShadow = boat.receiveShadow = false; boat.userData.moves = boat.userData.noShadow = true; boat.position.set(-3, HORIZON - .16, BACK + .06); boat.scale.setScalar(.72); obj.add(boat);
  return (t: number) => {
    sea.position.x = Math.sin(t * .35) * .22; foam.position.y = Math.sin(t * .7) * .05; foam.position.x = Math.sin(t * .23) * .12;
    boat.position.x = -2.9 + Math.sin(t * .045) * 1.5; boat.position.y = HORIZON - .16 + Math.sin(t * .9) * .018; boat.rotation.z = Math.sin(t * .8) * .035;
  };
}

// ---- coqueiro ----
/** Folha de coqueiro: nasce na origem, sai para +z e cai; cada lado é uma fileira de folíolos. */
function frond(L: number, bend: number, tone: string, n = 11) {
  const p: number[] = [], sw: number[] = [], c: number[] = [], A = new THREE.Color(tone), k = new THREE.Color();
  const at = (t: number): R3 => [0, L * (.42 * t - bend * t * t), L * (t - .22 * t * t)];
  const put = (v: R3, t: number, f: number) => { p.push(v[0], v[1], v[2]); sw.push(t * 2.2); k.copy(A).multiplyScalar(f).toArray(c, c.length); };
  for (let i = 0; i < n; i++) {
    const t = i / n, a = at(t), b = at(t + 1.25 / n), w = L * .36 * Math.sin(PI * (.16 + t * .78)) ** .7, e = at(Math.min(1.12, t + .2));
    for (const s of [-1, 1]) { const tip: R3 = [s * w, e[1] - w * .42, e[2]], v = i % 2 ? .92 : 1.06; if (s > 0) { put(a, t, .78 * v); put(tip, t, 1.08 * v); put(b, t, .86 * v); } else { put(a, t, .78 * v); put(b, t, .86 * v); put(tip, t, 1.08 * v); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(sw, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(p.length / 3 * 2).fill(.5), 2));
  g.computeVertexNormals(); return g;
}
/** Tronco pelo caminho dado, com a copa na ponta. As folhas vão numa malha própria: ficam do lado de fora da mureta. */
function palm(b: Build, path: R3[], s: number, seed: number, n = 11): Geo[] {
  const r = rng(seed), top = path[path.length - 1], N = 11; b.mini = true;
  b.add(mat.clay('#b58a5c'), tube(path, t => .115 * s * (1.25 - .45 * t) * (1 + .16 * (t * N % 1)), N * 2, 8));
  for (let i = 0; i < 3; i++) b.add(mat.clay('#8a5a36'), ball(.12 * s, 9, 7), [top[0] + Math.sin(i * 2.1 - 1) * .15 * s, top[1] - .1 * s, top[2] + .13 * s]);
  b.mini = false;
  return Array.from({ length: n }, (_, i) => frond(s * (1.15 + r() * .3), .62 + (i % 3) * .2 + r() * .1, ['#5fa552', '#79b85c', '#4e9550'][i % 3]).rotateX(i % 3 === 1 ? -.35 : 0).rotateY(i / n * PI * 2 + r() * .3).translate(top[0], top[1], top[2]));
}

// ---- quiosque ----
/** Uma fiada de palha: faixa com pontas desiguais, mais escura em cima, onde a outra cobre. */
function thatch(x0: number, x1: number, h: number, seed: number) {
  const r = rng(seed), p: number[] = [], c: number[] = [], uv: number[] = [];
  const v = (x: number, y: number, z: number, k: number) => { p.push(x, y, z); c.push(k, k * .97, k * .92); uv.push(x / 1.3, y / 1.3 + seed * .3); };
  for (let x = x0, y = r(); x < x1;) {
    const w = Math.min(.11 + r() * .1, x1 - x), e = -h * (.82 + r() * .1), q = -h * (.95 + r() * .16), z = r() * .03, k = .88 + r() * .16, a = x + w, m = x + w * (.3 + r() * .4); y = e;
    v(x, 0, 0, k * .6); v(x, y, z, k); v(a, y, z, k); v(x, 0, 0, k * .6); v(a, y, z, k); v(a, 0, 0, k * .6); v(x, y, z, k); v(m, q, z + .02, k * 1.05); v(a, y, z, k); x = a;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
const L = -13.5, POST = [-8.6, -5.925, -3.275, -.625], RAIL = .98;
/** Vara de bambu em pé, com os nós. */
function bamboo(b: Build, x: number, z: number, y0: number, y1: number, R = .085) {
  const p: [number, number][] = [[R, 0]], h = y1 - y0, n = Math.round(h / .72); for (let i = 1; i < n; i++) { const y = i / n * h; p.push([R * .97, y - .03], [R * 1.2, y], [R, y + .035]); } p.push([R, h]);
  b.add(M.bamboo(), lathe(p, 9), [x, y0, z]);
}
function shell(b: Build, flat: Build) {
  // piso de tábuas compridas, na direção da menina
  const f = floorSheet(L, KX, WALL - .1, 34, 1), uv = f.attributes.uv, p = f.attributes.position; for (let i = 0; i < 4; i++) uv.setXY(i, p.getZ(i) / 4.4, p.getX(i) / 4.4); flat.add(M.deck(), f);
  // parede fechada só na cozinha: tábuas deitadas, azul-claras
  const w = sheet(KX, SPAN, 0, HIGH, 1), q = w.attributes.uv; for (let i = 0; i < 4; i++) { const x = q.getX(i), y = q.getY(i); q.setXY(i, y / 1.9, x / 3); } flat.add(M.plank(C.blue), w, [0, 0, WALL]);
  // mureta: tábuas em pé, brancas, com parapeito largo de madeira
  flat.add(M.plank('#ffffff'), sheet(L, KX, 0, RAIL, 1.35), [0, 0, WALL + .06]);
  const n = KX - L, m = (KX + L) / 2; b.add(wood('mel'), box(n, .075, .34, .025), [m, RAIL, WALL + .06]); b.add(mat.paint(C.aqua, .7), box(n, .1, .05, .015), [m, RAIL - .1, WALL + .1]); b.add(M.trim(), box(n, .15, .06, .015), [m, .08, WALL + .1]);
  POST.forEach(x => bamboo(b, x, WALL + .1, 0, 5));
  // telhado de palha: cai na direção da câmera
  b.mini = true; const R = 6, y0 = 4.46, y1 = 5.85, z0 = -2.42, z1 = WALL - .1, tilt = -Math.atan2(z0 - z1, y1 - y0);
  for (let i = R - 1; i >= 0; i--) { const k = i / (R - 1); b.add(M.straw(), thatch(L, KX, .58, i + 1), [0, mix(y0, y1, k), mix(z0, z1, k) + .02], [tilt, 0, 0]); }
  b.add(M.bamboo(), tube([[L, 0, 0], [KX + .06, 0, 0]], .085, 1, 8), [0, y1 + .03, z1 + .02]); b.mini = false;
}
/** Mesa: tampo claro com aro pintado e três bambus cruzados. */
function tables(b: Build) {
  TABLE_X.forEach((x, i) => {
    b.add(wood('claro'), disk(i), [x, TABLE_H - .07, TABLE_Z], [0, .12 * (i - 1), 0]);
    b.add(mat.paint(ACC[i], .7), coin(.8, .1, .02, 34, true), [x, TABLE_H - .165, TABLE_Z]);
    for (let k = 0; k < 3; k++) { const a = k / 3 * PI * 2 + .52, d = a + PI * .86; b.add(M.bamboo(), tube([[Math.cos(a) * .5, .02, Math.sin(a) * .5], [Math.cos(d) * .4, .66, Math.sin(d) * .4]], .048, 3, 8), [x, 0, TABLE_Z]); }
    b.add(mat.cloth('#f3e2bd', 6), coin(.13, .09, .03, 12, true), [x, .29, TABLE_Z]);
    // hibisco num potinho: atrás e à direita, longe do prato e das mãos
    const v: R3 = [x + .62, TABLE_H, TABLE_Z - .32], f: R3 = [v[0] + .01, v[1] + .21, v[2] + .04];
    b.add(mat.ceramic([C.aqua, C.cream, C.coral][i], .5), wobble(lathe([[0, 0], [.06, 0], [.085, .05], [.08, .1], [.055, .14], [.062, .16], [.05, .155], [.04, .12]], 14), .003, 9), v); b.mini = true;
    for (const s of [-1, 1]) b.add(mat.leaf('#5fa552'), ball(1, 6, 4), [v[0] + s * .075, v[1] + .17, v[2]], [.3, 0, s * -.5], [.075, .012, .04]);
    for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2 + .3; b.add(mat.paint([C.sun, C.coral, '#fff0d8'][i], .8), ball(1, 7, 4), [f[0] + Math.cos(a) * .046, f[1] + Math.sin(a) * .04, f[2] + Math.sin(a) * -.02], [-.5, 0, a], [.052, .038, .013]); }
    b.add(mat.paint(['#e2674f', '#f8d36a', '#ee7c66'][i]), ball(.02, 6, 4), [f[0], f[1] + .008, f[2] + .025]); b.mini = false;
  });
}
/** Cadeira de praia: encosto em leque, de ripas pintadas. */
function chairs(b: Build) {
  const w = M.trim();
  TABLE_X.forEach((x, i) => {
    const z = CHAIR_Z, T = SEAT_H - .02, c = mat.paint(ACC[i], .72);
    b.add(w, box(.74, .06, .72, .025), [x, T - .03, z]);
    for (const s of [-1, 1]) { b.add(w, box(.075, T, .075, .02), [x + s * .31, T / 2, z + .29]); b.add(w, box(.075, T, .075, .02), [x + s * .31, T / 2, z - .3], [.12, 0, 0]); }
    b.add(w, box(.6, .06, .05, .015), [x, .2, z + .29]);
    for (let k = -2; k <= 2; k++) { const h = .94 - Math.abs(k) * .1; b.add(k % 2 ? w : c, box(.15, h, .04, .02, 1).translate(0, h / 2, 0), [x + k * .125, T, z - .35 + Math.abs(k) * .012], [-.17, 0, -k * .085]); }
    for (const y of [.2, .52]) b.add(w, box(.68 + y * .2, .07, .04, .015), [x, T + y, z - .4 - y * .17], [-.17, 0, 0]);
  });
}
/** Luminária de palha trançada. */
function lamps(b: Build, soft: Build) {
  for (const x of TABLE_X) {
    const p: R3 = [x, 3.32, -2.62], g = lathe([[.36, 0], [.375, .03], [.35, .07], [.355, .1], [.31, .15], [.312, .18], [.25, .235], [.245, .26], [.15, .31], [.06, .335], [.04, .37], [0, .37]], 20);
    const uv = g.attributes.uv, k = new THREE.Color('#f2c98c'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * .5, uv.getX(i) * 2); // trança em volta
    paint(g, (_x, y, _z, _n, o) => o.copy(k).multiplyScalar(y < .04 || y > .3 ? .8 : 1)); b.add(M.straw(), g, p, [0, 0, 0], [1.12, 1.12, 1.12]);
    b.add(mat.paint(C.coral), new THREE.TorusGeometry(.41, .03, 5, 24), [x, p[1] + .012, p[2]], [PI / 2, 0, 0]);
    b.add(mat.paint('#8a6a48'), new THREE.CylinderGeometry(.018, .018, 1, 6, 1, true), [x, p[1] + .86, p[2]]); soft.add(M.bulb(), ball(.09, 12, 8), [x, p[1] + .07, p[2]]);
  }
}
/** Boia listrada, com a corda em volta. */
function buoy(b: Build, x: number, y: number, z: number, R: number) {
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + PI / 8 - (i % 2 ? .12 : -.12), l = PI / 4 + (i % 2 ? .24 : -.24); b.add(mat.paint(i % 2 ? C.white : C.coral, .66), new THREE.TorusGeometry(R, R * .3, 9, 5, l).rotateZ(a), [x, y, z]); }
  b.mini = true; for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 8, q = (k: number, o: number) => [x + Math.cos(a + k * PI / 2) * R * o, y + Math.sin(a + k * PI / 2) * R * o, z + .02]; b.add(mat.paint('#e8cf9c'), tube([q(0, 1.32), q(.25, 1.44), q(.5, 1.5), q(.75, 1.44), q(1, 1.32)], .018, 7, 5)); } b.mini = false;
}
/** Prancha em pé, encostada; a listra é outra casca, um pouco mais grossa. */
function surf(b: Build, p: R3, h: number, w: number, lean: number, c: string, line: string) {
  const s = (k: number, d: number, n: number) => { const g = ball(1, n, 14), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i); a.setXYZ(i, a.getX(i) * w / 2 * k * (1 - .22 * Math.max(0, y) ** 3), (y + 1) * h / 2 * (k < 1 ? .97 : 1) + (k < 1 ? h * .015 : 0), a.getZ(i) * d + y * y * .05); } g.computeVertexNormals(); return g; };
  b.add(mat.paint(c, .55), s(1, .045, 18), p, [-.1, 0, lean]); b.mini = true; b.add(mat.paint(line, .55), s(.3, .052, 10), p, [-.1, 0, lean]); b.mini = false;
}
/** Peixe de madeira pintada, na parede da cozinha. */
function fish(b: Build, x: number, y: number, s: number) {
  const z = WALL + .05, c = mat.paint(C.coral, .75), w = M.trim(), e = (m: THREE.Material, px: number, py: number, rx: number, ry: number, d: number, a = 0) => b.add(m, ball(1, 18, 10), [x + px * s, y + py * s, z], [0, 0, a], [rx * s, ry * s, d]);
  e(c, 0, 0, .5, .29, .05); for (const k of [-1, 1]) e(c, .56, k * .13, .2, .1, .035, k * .75);
  e(w, .06, 0, .055, .27, .062); e(w, .25, 0, .045, .21, .06); e(mat.paint(C.sun, .75), 0, .27, .2, .07, .035, .1); e(w, -.29, .06, .06, .06, .07); e(mat.paint('#3b3431'), -.3, .06, .03, .03, .085);
}
/** Sombra de coqueiro no chão, vinda de fora do quadro. */
const shade = () => memo('praia:shade', () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: '#6b4a34', polygonOffset: true, polygonOffsetFactor: -3, map: drawTex(key('sombra'), 512, 512, (g, w) => {
  g.translate(w * .5, w * .5); g.fillStyle = g.strokeStyle = '#fff'; g.filter = 'blur(3px)'; g.lineCap = 'round';
  for (let i = 0; i < 8; i++) { g.save(); g.rotate(i / 8 * PI * 2 + (i % 2) * .16); const l = 205 + (i % 3) * 14; for (let k = 0; k < 15; k++) { const t = (k + 1) / 15, e = 62 * Math.sin(PI * (.12 + t * .8)); for (const s of [-1, 1]) { g.lineWidth = 9; g.beginPath(); g.moveTo(t * l * .9, t * t * 26); g.lineTo(t * l * .9 + 26, t * t * 26 + s * e); g.stroke(); } } g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * .5, 4, l * .92, 26); g.stroke(); g.restore(); }
}) }));

export const praia: Room = {
  id: 'praia', hearts: 4,
  sky: { bg: '#8fd3f2', sun: '#fff0d4', sunPower: 3.15, ambient: .42, bench: '#fff1de', light: .88, ao: 1.7 },
  look: {
    id: 'praia', cabinet: '#e27a66', trim: '#fbf5e8', fridge: '#f5d27a', tile: ['#4bb1bd', '#7ccdd2', '#359aab', '#eef0e2'], floor: ['#f5ecd8', '#9fd6da', '#c8bda4'],
    stone: ['#e0cdb0', '#cfb996', '#ecdfc8', '#94785c'], jars: ['#efe3cc', '#f3bd4e', '#ee7c66', '#3fa9b4'],
  },
  build({ b, soft, flat, obj }) {
    const move = scenery(flat, obj); shell(b, flat); tables(b); chairs(b); lamps(b, soft);
    // coqueiro ao lado e outro mais alto, atrás do telhado, que só aparece com a tela em pé
    const z = WALL - .75, leaves = [...palm(b, [[-7.5, -1, z], [-7.35, .8, z], [-6.95, 2.1, z], [-6.35, 3.05, z]], 1.1, 4), ...palm(b, [[-3.9, 4.8, z], [-3.7, 6, z], [-3.1, 7.1, z], [-2.3, 7.8, z]], 1.5, 9)];
    const lf = mesh(mergeGeometries(leaves), M.leaf()); lf.castShadow = false; obj.add(lf);
    buoy(b, -.625, 1.86, WALL + .3, .3); surf(b, [2.12, 0, -3.0], 2.5, .62, .05, C.sun, C.coral); surf(b, [1.62, 0, -3.12], 2.1, .54, .1, C.aqua, C.white);
    fish(b, 6.2, 3.42, .85); buoy(b, 3.36, 5.6, WALL + .14, .36); // a boia de cima só aparece com a tela em pé
    plant(b, soft, -6.4, -2.85, .95, 2, 12, 0, 0, C.aqua);
    const sh = (x: number, z: number, r: number, k: number) => { const c = contact(r, r, k); c.position.x = x; c.position.z = z; return c; };
    obj.add(fuse(TABLE_X.flatMap(x => [sh(x, TABLE_Z, .62, .3), sh(x, CHAIR_Z, .5, .3)])), fuse([sh(-6.4, -2.85, .32, .4), sh(2.12, -3.0, .26, .4), sh(1.62, -3.12, .22, .4)]));
    const s = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 5.6).rotateX(-PI / 2).rotateY(.35).translate(-4.7, .008, 2.7), shade()); s.renderOrder = 2; s.userData.noShadow = true; obj.add(s);
    s.onBeforeRender = r => { shade().opacity = r.getRenderTarget() ? .52 : .26; }; // na qualidade leve a mistura já é na cor da tela e escurece mais
    return move;
  },
};
