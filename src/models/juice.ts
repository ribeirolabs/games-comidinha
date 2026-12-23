import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { contact, mat } from '../core/materials';
import { ball, lathe, paint } from '../core/shapes';
import { bumps, drawTex, memo } from '../core/textures';
import { clamp, fbm, group, mesh, mix, PI, rng, smooth, smoothstep } from '../core/util';
import { share } from './carbonara';
import { cached, coin, tidy, weldNormals } from './leve';
import { clear, glassMat, glassRim, liquid, straw, stream, type Inside } from './sweets';
import type { JuiceId } from './types';

/** Suco: meia fruta, espremedor de louça com bico, copo com canudo e a bandeja que a chef usa quando o pedido tem suco. */
type V3 = [number, number, number];
/** cor do suco, da casca (clara, escura), da borda branca, da polpa e das membranas; raio e altura da metade */
const LOOK: Record<JuiceId, { juice: string; peel: [string, string]; pith: string; pulp: [string, string]; r: number; h: number }> = {
  orangejuice: { juice: '#ff9a1c', peel: ['#f08a24', '#dd6f16'], pith: '#fbe6bd', pulp: ['#f59a26', '#fbb950'], r: .61, h: .57 },
  limejuice: { juice: '#c3dc78', peel: ['#6da83c', '#4c8a2e'], pith: '#eef3c9', pulp: ['#a5cf55', '#cbe58a'], r: .53, h: .56 },
  melonjuice: { juice: '#ee5560', peel: ['#7db45a', '#2f6d3a'], pith: '#e6efc4', pulp: ['#e2454e', '#ef6a68'], r: .72, h: .66 },
};
export const JUICE_COLOR = (id: JuiceId) => LOOK[id].juice;

// ---- fruta ----
/** face cortada: gomos, ou a melancia com as sementes */
const faceMap = (id: JuiceId) => drawTex('suco:' + id, 256, 256, (g, w) => {
  const L = LOOK[id], r = rng(5), C = w / 2, disk = (k: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(C, C, C * k, 0, 7); g.fill(); };
  g.fillStyle = L.peel[0]; g.fillRect(0, 0, w, w); disk(id === 'melonjuice' ? .93 : .95, L.pith);
  if (id === 'melonjuice') {
    const q = g.createRadialGradient(C, C, 0, C, C, C * .84); q.addColorStop(0, L.pulp[1]); q.addColorStop(.75, L.pulp[0]); q.addColorStop(.92, '#ec7a74'); q.addColorStop(1, '#f3c9ae'); g.fillStyle = q; g.beginPath(); g.arc(C, C, C * .84, 0, 7); g.fill();
    for (let i = 0; i < 500; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * C * .78; g.fillStyle = r() < .5 ? 'rgba(255,190,180,.16)' : 'rgba(170,20,40,.12)'; g.beginPath(); g.arc(C + Math.cos(a) * d, C + Math.sin(a) * d, 1.5 + r() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 15; i++) { const n = i < 10 ? 10 : 5, a = (i < 10 ? i : i - 10 + .5) / n * 6.283 + (r() - .5) * .25, d = C * (i < 10 ? .6 : .33) * (.94 + r() * .12); g.save(); g.translate(C + Math.cos(a) * d, C + Math.sin(a) * d); g.rotate(a); g.fillStyle = '#3a231c'; g.beginPath(); g.ellipse(0, 0, 8.5, 5, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(-2, -1.6, 3, 1.3, 0, 0, 7); g.fill(); g.restore(); }
    return;
  }
  const N = 9; for (let i = 0; i < N; i++) { // gomos de cantos redondos
    const a = (i + .5) / N * 6.283, h = PI / N; g.save(); g.translate(C, C); g.rotate(a); const R1 = C * .86, R0 = C * .1, hw = (R: number) => R * Math.tan(h) - 3.2;
    g.beginPath(); g.moveTo(R0 + 6, 0); g.quadraticCurveTo(R0 + 10, -hw(R0 + 14), R1 * .8, -hw(R1 * .8)); g.quadraticCurveTo(R1 * .97, -hw(R1 * .92), R1, 0); g.quadraticCurveTo(R1 * .97, hw(R1 * .92), R1 * .8, hw(R1 * .8)); g.quadraticCurveTo(R0 + 10, hw(R0 + 14), R0 + 6, 0); g.closePath();
    const q = g.createRadialGradient(0, 0, R0, 0, 0, R1); q.addColorStop(0, L.pulp[1]); q.addColorStop(.6, L.pulp[0]); q.addColorStop(1, L.pulp[0]); g.fillStyle = q; g.fill(); g.clip();
    for (let k = 0; k < 26; k++) { const b = (r() - .5) * h * 1.7, d = C * (.2 + r() * .55), l = 9 + r() * 15; g.strokeStyle = r() < .6 ? 'rgba(255,248,205,.36)' : 'rgba(190,90,0,.14)'; g.lineWidth = 2 + r() * 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(Math.cos(b) * d, Math.sin(b) * d); g.lineTo(Math.cos(b) * (d + l), Math.sin(b) * (d + l)); g.stroke(); } g.restore();
  }
  disk(.075, L.pith);
});
const faceM = (id: JuiceId) => memo('suco:faceM' + id, () => new THREE.MeshStandardMaterial({ map: faceMap(id), emissiveMap: faceMap(id), emissive: '#ffffff', emissiveIntensity: .3, roughness: .5, normalMap: bumps.fine(), normalScale: new THREE.Vector2(.2, .2) }));
const peelM = () => memo('suco:cascaM', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, normalMap: bumps.fine(), normalScale: new THREE.Vector2(.55, .55) }));
const pithM = () => memo('suco:bagacoM', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, side: THREE.DoubleSide }));
/** casca de fora: cúpula com poros e manchinhas; a melancia com listras tremidas */
const peelG = (id: JuiceId) => share('suco:casca' + id, () => {
  const { r: R, h: H, peel } = LOOK[id], melon = id === 'melonjuice', pts: number[][] = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * PI / 2; pts.push([R * Math.cos(a), H * Math.sin(a) + (id === 'limejuice' ? .07 * smoothstep(.75, 1, i / 14) : 0)]); }
  const g = lathe(pts, melon ? 72 : 40); tidy(g); weldNormals(g); const A = new THREE.Color(peel[0]), B = new THREE.Color(peel[1]), N = new THREE.Color(melon ? '#a8a35c' : '#7d6a2c');
  return paint(g, (x, y, z, _n, o) => {
    const top = Math.hypot(x, z); if (melon) { const a = Math.atan2(z, x), s = Math.cos(a * 8 + (fbm(x * 5 + 9, y * 5, z * 5 + 9, 2) - .5) * 3.4); o.copy(A).lerp(B, smoothstep(-.1, .45, s)); } else o.copy(A).lerp(B, fbm(x * 3 + 5, y * 3 + 2, z * 3 + 5, 3) * .9);
    o.lerp(N, smoothstep(.09, .03, top) * .8);
  });
});
/** por dentro, depois de espremida: só a parte branca, com restinhos de gomo */
const spentG = (id: JuiceId) => share('suco:bagaco' + id, () => {
  const { r: R, h: H, pith, pulp } = LOOK[id], pts: number[][] = [[R, 0]]; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI / 2; pts.push([R * .9 * Math.cos(a), H * .86 * Math.sin(a)]); }
  const g = tidy(lathe(pts, 45)), P = new THREE.Color(pith), U = new THREE.Color(pulp[0]); g.computeVertexNormals(); weldNormals(g);
  return paint(g, (x, y, z, _n, o) => { const a = Math.atan2(z, x), m = id === 'melonjuice' ? .5 : Math.pow(Math.abs(Math.cos(a * 4.5)), 4) * .7; o.copy(P).lerp(U, m * smoothstep(0, .2, y / H) * (.4 + .6 * fbm(x * 9 + 3, y * 9, z * 9 + 3, 2))).multiplyScalar(1 - .16 * y / H); });
});
const faceG = (id: JuiceId) => share('suco:face' + id, () => new THREE.CircleGeometry(LOOK[id].r * .995, 40).rotateX(PI / 2));
export interface HalfObj { obj: THREE.Group; r: number; /** 0 = inteira, 1 = só a casca: achata e desce sobre o miolo do espremedor */ squeeze(k: number): void; /** giro em volta do miolo */ turn(a: number): void }
/** Meia fruta com a face cortada para baixo, origem no centro dela. */
export function makeFruitHalf(id: JuiceId): HalfObj {
  const { r } = LOOK[id], peel = mesh(peelG(id), peelM()), face = mesh(faceG(id), faceM(id), [0, .002, 0]), spent = mesh(spentG(id), pithM()), all = group(peel, face, spent); face.castShadow = false; spent.castShadow = false; spent.visible = false;
  return { obj: group(all), r, squeeze(k) { k = clamp(k, 0, 1); all.scale.set(1 + .04 * k, 1 - .14 * k, 1 + .04 * k); all.position.y = -.07 * k; if (k > .5) { spent.visible = true; face.visible = false; } }, turn(a) { all.rotation.y = a; } };
}
/** Rodelinha para a borda do copo, em pé, de frente para +z. */
const makeRound = (id: JuiceId) => cached('suco:rodela' + id, () => {
  const R = .27, D = .055, g = mergeGeometries([new THREE.CircleGeometry(R, 32).translate(0, 0, D / 2), new THREE.CircleGeometry(R, 32).rotateY(PI).translate(0, 0, -D / 2)])!;
  return group(mesh(g, faceM(id)), mesh(new THREE.CylinderGeometry(R, R, D, 32, 1, true).rotateX(PI / 2), mat.paint(LOOK[id].peel[id === 'melonjuice' ? 1 : 0], .6)));
});

// ---- copo ----
const IN: Inside = { key: 'suco', p: [[.095, .262], [.15, .286], [1.12, .368]] }, FULL = .97, RIM = 1.16;
/** ponta do canudo, no espaço do copo; altura em que se segura e raio ali */
const FOOT: V3 = [-.13, .115, .04], LEAN = new THREE.Vector3(.235, .965, -.1).normalize(), SS = .63, LONG = 2.45 * SS;
export const JUICE_GLASS = { r: .4, h: RIM, tip: [FOOT[0] + LEAN.x * LONG, FOOT[1] + LEAN.y * LONG, FOOT[2] + LEAN.z * LONG] as V3, grip: .5, gripR: .345 };
const cup = () => cached('suco:copo', () => {
  const shell = tidy(lathe([[.3, .03], [.312, .12], [.392, RIM]], 36)), foot = tidy(lathe([[0, 0], [.27, 0], [.297, .02], [.306, .07], [.3, .088], [0, .088]], 32)), rim = tidy(new THREE.TorusGeometry(.388, .018, 8, 40).rotateX(PI / 2).translate(0, RIM, 0)); weldNormals(shell); weldNormals(foot);
  return group(contact(.36, .36, .5), clear(mesh(shell, glassMat())), clear(mesh(mergeGeometries([foot, rim])!, glassRim()), 2));
});
/** Onde o canudo solto começa a descer no copo (o mesmo de `garnish(0)`), a inclinação e o tamanho dele. */
export const JUICE_STRAW = { at: [FOOT[0] + LEAN.x * 1.5, FOOT[1] + LEAN.y * 1.5, FOOT[2] + LEAN.z * 1.5] as V3, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), LEAN), s: SS };
export interface GlassObj { obj: THREE.Group; /** 0 vazio, 1 cheio; a superfície fica na horizontal quando o copo inclina */ setLevel(k: number): void; /** altura da superfície, no espaço do copo */ top(): number; /** canudo e rodelinha entrando: 0 sem, 1 no lugar */ garnish(k: number): void; tail: THREE.Object3D }
export function makeJuiceGlass(id: JuiceId, level = 1, deco = 1): GlassObj {
  const c = cup(), obj = group(c), q = liquid(IN, obj, RIM - .02, .3), s = straw(), r = makeRound(id); s.scale.setScalar(SS); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), LEAN); r.rotation.y = .42; obj.add(q.o, s, r);
  for (const k of ['uA', 'uB', 'uC'] as const) q.u[k].value.set(LOOK[id].juice); q.u.uMix.value = 1; q.u.uVo.value = .02;
  const back = (k: number) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
  const o: GlassObj = { obj, tail: c.children[0], setLevel(k) { k = clamp(k, 0, 1); q.o.visible = k > .004; q.level = mix(IN.p[0][0], FULL, k); }, top: () => q.level,
    garnish(k) { const a = clamp(k / .55, 0, 1), b = clamp((k - .5) / .5, 0, 1); s.visible = a > 0; s.position.set(...FOOT).addScaledVector(LEAN, (1 - a * a) * 1.5); r.visible = b > 0; r.position.set(-.345, RIM + .1 + (1 - back(b)) * .9, .155); r.scale.setScalar(Math.max(.01, Math.min(1, b * 3))); } };
  o.setLevel(level); o.garnish(deco); return o;
}

// ---- espremedor ----
/** altura da borda, da fruta apoiada no miolo e bico (x, y); o copo fica embaixo dele */
export const JUICER = { rim: 1.5, rest: 1.53, spout: [1.6, 1.3] as [number, number], glass: 1.6 };
const beak = (g: THREE.BufferGeometry) => { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), d = Math.hypot(x, z), t = Math.atan2(z, x), k = Math.exp(-((t / .3) ** 2)) * smoothstep(.8, 1.12, d) * smoothstep(1.0, 1.3, y); a.setXYZ(i, x + .46 * k, y - .2 * k * smoothstep(1.2, 1.5, y), z * (1 - .4 * k)); } tidy(g); weldNormals(g); return g; };
const body = () => cached('suco:espremedor', () => {
  const out = beak(lathe([[0, 0], [.7, 0], [.76, .03], [.765, .08], [.7, .14], [.54, .24], [.45, .38], [.43, .52], [.47, .68], [.62, .86], [.86, 1.02], [1.05, 1.2], [1.13, 1.38], [1.155, 1.47]], 60)), inn = beak(lathe([[1.155, 1.47], [1.15, 1.505], [1.12, 1.515], [1.085, 1.49], [1.04, 1.36], [.95, 1.25], [.75, 1.19], [0, 1.175]], 60));
  const cone = lathe([[.56, 1.18], [.53, 1.24], [.5, 1.34], [.42, 1.52], [.31, 1.69], [.19, 1.82], [.08, 1.89], [0, 1.905]], 72), a = cone.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), y = a.getY(i), k = 1 - .17 * Math.pow(.5 + .5 * Math.cos(Math.atan2(z, x) * 9), 1.4) * smoothstep(1.905, 1.76, y); a.setX(i, x * k); a.setZ(i, z * k); } tidy(cone); weldNormals(cone);
  return group(contact(.8, .8, .6), mesh(out, mat.enamel('#6fa59b')), mesh(mergeGeometries([inn, cone])!, mat.enamel('#f5ead6')));
});
const DROPS = 14, M = new THREE.Matrix4();
export interface JuicerObj { obj: THREE.Group; setJuice(id: JuiceId): void; /** suco no pratinho, 0..1 */ setFilm(k: number): void; /** fio do bico até `lo` (altura no copo). a = quanto já desceu, b = quanto já acabou */ setStream(a: number, b: number, lo: number): void; /** gotinhas pulando em volta da fruta de raio r; k = força */ splash(t: number, k: number, r: number): void }
/** Espremedor de louça com pé, miolo de gomos e bico para +x. */
export function makeJuicer(): JuicerObj {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ff9a1c', roughness: .28, emissiveIntensity: .16 }), fm0 = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, normalMap: bumps.soft(), normalScale: new THREE.Vector2(.5, .5), emissiveIntensity: .08 }), film = mesh(share('suco:poca', () => { const g = lathe([[.985, 1.295], [.94, 1.297], [.8, 1.297], [.62, 1.297], [.5, 1.298]], 90), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), d = Math.hypot(x, z), k = Math.exp(-((Math.atan2(z, x) / .24) ** 2)) * smoothstep(.85, .985, d); a.setXYZ(i, x + .62 * k, a.getY(i) + .035 * k, z * (1 - .5 * k)); } g.computeVertexNormals(); return paint(g, (x, _y, z, _n, o) => { const d = Math.hypot(x, z); o.setScalar(1 - .2 * smoothstep(.72, .5, d) - .16 * smoothstep(.9, .99, d) * smoothstep(1.2, 1, x) + (fbm(x * 4 + 3, z * 4 + 3, 1, 2) - .5) * .14); }); }), fm0), fio = stream(m, .062), drops = new THREE.InstancedMesh(share('suco:gota', () => ball(1, 7, 5)), m, DROPS), r = rng(4), G = Array.from({ length: DROPS }, () => [r() * 6.283, r(), r(), r()]), fm = fio.o.material as THREE.MeshPhysicalMaterial;
  m.side = fm0.side = THREE.DoubleSide; film.castShadow = false; drops.castShadow = false; drops.frustumCulled = false; film.visible = drops.visible = fio.o.visible = false;
  return { obj: group(body(), film, fio.o, drops), setJuice(id) { for (const x of [m, fm, fm0]) { x.color.set(LOOK[id].juice); x.emissive.set(LOOK[id].juice); } },
    setFilm(k) { film.visible = k > .01; const s = smooth(clamp(k, 0, 1)); film.position.y = -.075 * (1 - s); film.scale.set(mix(.86, 1, s), 1, mix(.9, 1, s)); },
    setStream(a, b, lo) { const [x, y] = JUICER.spout, hi = y + .03; fio.set(x, 0, mix(hi, lo, a * a), mix(hi, lo, b * b)); if (a <= 0 || b >= 1) fio.o.visible = false; },
    splash(t, k, r) { drops.visible = k > .02; if (!drops.visible) return; for (let i = 0; i < DROPS; i++) { const [a, p, q, z] = G[i], u = (t * (1.5 + q * .7) + p) % 1, d = r * .96 + u * (.12 + .24 * z), s = (.028 + .03 * q) * k * (1 - u * u); M.makeScale(s, s * 1.15, s).setPosition(Math.cos(a) * d, 1.42 + 4 * u * (1 - u) * (.1 + .26 * q), Math.sin(a) * d); drops.setMatrixAt(i, M); } drops.instanceMatrix.needsUpdate = true; } };
}

// ---- bandeja ----
/** Bandeja oval de madeira, para o prato e o copo irem juntos. Tampo em y = TRAY_Y. */
export const TRAY_Y = .1;
export const makeTray = (): THREE.Group => cached('suco:bandeja', () => {
  const X = 2.62, Z = 2.06, top = coin(1, .1, .03, 56).scale(X, 1, Z), rim = tidy(new THREE.TorusGeometry(1, .034, 8, 64).rotateX(PI / 2).scale(X, 2.6, Z).translate(0, .13, 0)); weldNormals(rim);
  const a = top.attributes.position, uv = top.attributes.uv; for (let i = 0; i < a.count; i++) uv.setXY(i, a.getX(i) / 5.4 + .5, a.getZ(i) / 5.4 + .5);
  return group(mesh(top, mat.wood('mel')), mesh(rim, mat.wood('escuro')));
});
