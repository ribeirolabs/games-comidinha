import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T } from '../core/engine';
import { bumps, memo } from '../core/textures';
import { ball, paint, tube } from '../core/shapes';
import { clamp, fbm, group, mesh, mix, noise3, PI, rng, smooth, smoothstep } from '../core/util';
import { domeY, few, flake, garnish, grease, lin, NOISE, pasta, POSE, quiet, round, SAUCE, SC, share } from './carbonara';
import { EAT, FORKS, goTo, pullOf, type EatU } from './comido';
import { makeForkful, type Forkful } from './garfada';
import { weldNormals } from './leve';
import type { NoodleId } from './types';

/**
 * Macarrões com molho por cima: vermelho, vermelho com carne moída, branco, branco com brócolis.
 * O ninho de fios é o mesmo da carbonara. O molho é uma manta que só sobe acima dos fios onde ela já passou a colher.
 */
type Geo = THREE.BufferGeometry;
const TAU = PI * 2, GOLD = 2.39996, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Z = new THREE.Vector3(), E = new THREE.Euler();
export const isWhite = (id: NoodleId) => id === 'whitepasta' || id === 'brocpasta';

// ---- molho ----
const R = 1.16, MN = 64, SIDE = 2.4, BRUSH = .46, GOAL = .82;
/** Altura do molho: acompanha o ninho, com gominhos; onde não há molho, fica escondida embaixo dos fios. */
const HEIGHT = `float dome(float r) { return .56 * (1. - pow(min(1., r / 1.15), 2.5)) + .46 * exp(-(r / .44) * (r / .44)); }
  float high(vec2 p) { float s = smoothstep(.15, .85, sauce(p)); return dome(length(p)) - .3 + s * (.42 + uLump * (tn(vec3(p * 5.2 + 9., 2.)) + .5 * tn(vec3(p * 11. + 4., 6.)) - .6)); }`;
function sauceMat(white: boolean, u: Record<string, { value: unknown }>) {
  const m = new THREE.MeshStandardMaterial({ roughness: white ? .34 : .3 }); m.customProgramCacheKey = () => 'macarrao:molho'; const c = white ? [lin('#ffeecd'), lin('#fbdfae'), lin('#8d7a4c')] : [lin('#b3240f'), lin('#dd4d24'), lin('#5c170a')];
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uC: { value: c }, uLump: { value: white ? .06 : .11 } }); const head = `varying vec3 vP; uniform float uLump; ${SAUCE} ${NOISE} ${EAT}`;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${head} ${HEIGHT}`)
      .replace('#include <beginnormal_vertex>', 'vec2 p0 = position.xz; float h0 = high(p0); vec3 objectNormal = normalize(vec3(h0 - high(p0 + vec2(.03, 0.)), .03, h0 - high(p0 + vec2(0., .03))));')
      .replace('#include <begin_vertex>', 'float eb = eHole(p0); vec3 transformed = vec3(p0.x, mix(h0, -.05, eb), p0.y); vP = vec3(p0.x, eb, p0.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${head} uniform vec3 uC[3]; uniform float uD;`)
      .replace('#include <map_fragment>', `if (vP.y > .4 || sauce(vP.xz) < .12) discard; float n = tn(vec3(vP.xz * 4. + 3., 1.)) * .6 + tn(vec3(vP.xz * 12., 4.)) * .4, f = tn(vec3(vP.xz * 34. + 7., 8.));
        vec3 c = mix(uC[0], uC[1], smoothstep(.45, .85, n) * .75); c = mix(c, uC[2], smoothstep(.8, .9, f) * .55); c *= mix(1., .3, smoothstep(1.1, 2., uD) * smoothstep(.2, .7, n + .15)); diffuseColor.rgb = c;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .14;');
  };
  return m;
}
const inside = () => memo('macarrao:dentro', () => { let n = 0; for (let j = 0; j < MN; j++) for (let i = 0; i < MN; i++) if (Math.hypot((i + .5) / MN - .5, (j + .5) / MN - .5) * SIDE < GOAL) n++; return n; });

// ---- pedaços que caem por cima ----
/** Peças espalhadas: caem (k) nos seus lugares e vão para o garfo com os fios dali. Lugar: [x, y, z, giro x, giro y, giro z, tamanho]. */
function bits(geo: Geo, m: THREE.Material, spots: Float32Array, shrink = 0) {
  const n = spots.length / 7, o = new THREE.InstancedMesh(geo, m, n); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.userData.noShadow = o.castShadow = o.receiveShadow = true; // noShadow: a caixa da foto do ícone não conta estas peças
  return { o, place(k: number, eu?: EatU) {
    o.visible = k > 0 && !(eu && eu.uEa.value.x >= FORKS.length); if (!o.visible) return;
    for (let i = 0; i < n; i++) { const j = i * 7, e = (i * .618034) % 1, t = clamp((k - e * .55) / .45, 0, 1), f = 1 - t * t, g = eu ? pullOf(eu, spots[j], spots[j + 2]) : 0, gone = t <= 0 || g < 0 || g > .97; P.set(spots[j] * (1 - .4 * f), spots[j + 1] + 1.1 * f, spots[j + 2] * (1 - .4 * f)); if (g > 0) goTo(eu!, P, g); M4.compose(P, Q.setFromEuler(E.set(spots[j + 3] + f * 3, spots[j + 4] + f * 2, spots[j + 5])), Z.setScalar(gone ? 0 : spots[j + 6] * (1 - shrink * Math.max(0, g)))); o.setMatrixAt(i, M4); }
    o.instanceMatrix.needsUpdate = true;
  } };
}

// ---- carne moída ----
const CRUMBS = 92;
const crumbGeo = () => share('carneMoida', () => {
  const g = ball(1, 11, 8), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 1 + (fbm(x * 2.1 + 9, y * 2.1 + 9, z * 2.1 + 9, 2) - .5) * 1.7; a.setXYZ(i, x * k * 1.15, y * k * .8, z * k * .95); }
  weldNormals(g); const s = new Float32Array(CRUMBS), r = rng(15); for (let i = 0; i < CRUMBS; i++) s[i] = r(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 1)); return g;
});
function crumbMat(uD: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ roughness: .62, normalMap: bumps.fine(), normalScale: new THREE.Vector2(.9, .9) }), c = [lin('#cf5f58'), lin('#f0b3a4'), lin('#6e3318'), lin('#a85a2c'), lin('#1d120d'), lin('#3c281c')]; m.customProgramCacheKey = () => 'macarrao:carne';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uD, uB: { value: c } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; varying float vS; varying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS; vL = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uD; uniform vec3 uB[6]; varying float vS; varying vec3 vL; ${NOISE}`)
      .replace('#include <map_fragment>', `float n = tn(vL * 2.6 + vS * 40.), f = tn(vL * 6. + vS * 17.), a = smoothstep(.15, .85, uD + (n - .5) * .35 + (vS - .5) * .2), b = smoothstep(1.05, 1.75, uD + (n - .5) * .4);
        vec3 raw = mix(uB[0], uB[1], smoothstep(.6, .75, f) * .8), ok = mix(uB[2], uB[3], n * .7 + vS * .4); diffuseColor.rgb = mix(mix(raw, ok, a), mix(uB[4], uB[5], n), b) * (.82 + .18 * smoothstep(-.6, .5, vL.y));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .1;');
  };
  return m;
}
/** crua: um montinho; na frigideira ela se solta e se espalha */
const crumbSpots = () => memo('macarrao:carneLugares', () => {
  const r = rng(23), heap: number[] = [], pan: number[] = [], rows: [number, number, number][] = [[44, .54, .08], [27, .42, .2], [15, .27, .31], [6, .12, .4]]; let k = 0;
  for (const [n, w, y] of rows) for (let i = 0; i < n; i++, k++) { const a = i * GOLD + y * 7, d = Math.sqrt((i + .5) / n) * w; heap.push(Math.cos(a) * d, y, Math.sin(a) * d, r() * 6, r() * 6, r() * 6, .098 + r() * .028); const b = k * GOLD, e = Math.sqrt((k + .6) / CRUMBS) * .8 + (r() - .5) * .07; pan.push(Math.cos(b) * e, .075 + (k % 5 ? 0 : .05), Math.sin(b) * e, r() * 6, r() * 6, r() * 6, .066 + r() * .046); }
  return { heap, pan };
});
/** Carne moída na frigideira (raio ≈.8): montinho cru, solta e dourada, queimada. */
export function makeMince(v: number): { obj: THREE.Group; setDone(v: number): void } {
  const uD = { value: 0 }, o = new THREE.InstancedMesh(crumbGeo(), crumbMat(uD), CRUMBS), g = grease(), { heap, pan } = crumbSpots(); let was = -1; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = o.receiveShadow = true;
  const setDone = (x: number) => {
    uD.value = clamp(x, 0, 2); g.set(uD.value); const k = smoothstep(.02, .32, uD.value); if (k === was) return; was = k;
    for (let i = 0; i < CRUMBS; i++) { const j = i * 7; M4.compose(P.set(mix(heap[j], pan[j], k), mix(heap[j + 1], pan[j + 1], k), mix(heap[j + 2], pan[j + 2], k)), Q.setFromEuler(E.set(heap[j + 3], heap[j + 4], heap[j + 5])), Z.setScalar(mix(heap[j + 6], pan[j + 6], k))); o.setMatrixAt(i, M4); } o.instanceMatrix.needsUpdate = true;
  };
  setDone(v); return { obj: group(g.o, o), setDone };
}
const meatSpots = () => memo('macarrao:carneNinho', () => { const r = rng(5), l: number[] = []; for (let i = 0; i < CRUMBS - 10; i++) { const a = i * GOLD, d = Math.sqrt((i + .5) / (CRUMBS - 10)) * .86 + (r() - .5) * .06; l.push(Math.cos(a) * d, domeY(d) + .11, Math.sin(a) * d, r() * 6, r() * 6, r() * 6, .064 + r() * .048); } return new Float32Array(l); });

// ---- brócolis ----
/** Um buquezinho, em pé: copa crespa e talo. */
const floretGeo = () => share('buque', () => {
  const l: Geo[] = [], r = rng(31), lite = new THREE.Color('#649a43'), dark = new THREE.Color('#2f632b'), put = (g: Geo, f: (o: THREE.Color, y: number) => void) => { g.deleteAttribute('uv'); l.push(paint(g, (_x, y, _z, _n, o) => f(o, y))); };
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + .4; put(tube([[0, 0, 0], [Math.cos(a) * .06, .13, Math.sin(a) * .06], [Math.cos(a) * .16, .3, Math.sin(a) * .16]], t => .085 - .02 * t, 4, 8), (o, y) => o.set('#dbe6ac').lerp(lite, smoothstep(.1, .3, y) * .7)); }
  for (const [x, y, z, R] of [[0, .43, 0, .19], [.17, .36, .08, .15], [-.15, .36, .1, .155], [0, .35, -.17, .15]]) {
    put(ball(R * .92, 10, 7).translate(x, y, z), (o, Y) => o.copy(dark).multiplyScalar(.5 + .5 * smoothstep(y - R, y, Y))); const n = Math.round(2300 * R * R);
    for (let i = 0; i < n; i++) { const c = 1 - (i + .5) / n * 1.35, s = Math.sqrt(1 - c * c), a = i * GOLD, k = clamp(.3 + c * .4 + (r() - .5) * .7, 0, 1), g = new THREE.SphereGeometry(.028 + r() * .01, 5, 3); put(g.translate(x + s * Math.cos(a) * R, y + c * R * .9, z + s * Math.sin(a) * R), o => o.copy(dark).lerp(lite, k)); }
  }
  return mergeGeometries(l)!;
});
const brocSpots = () => new Float32Array([[.02, .12, 1.05], [.66, .42, .98], [-.62, .46, 1.02], [.06, .8, .94], [.6, -.38, .95], [-.6, -.36, .98]].flatMap(([x, z, s], i) => { const d = Math.hypot(x, z), a = Math.atan2(z, x), t = d > .2 ? .5 : 0; return [x, domeY(d) - .02, z, Math.sin(a) * t, i * 1.3, -Math.cos(a) * t, s * .84]; }));

// ---- queijo e folhas ----
const label = (g: Geo, x: number, y: number, z: number, e: number) => { const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([x, y, z, e], i * 4); g.setAttribute('aO', new THREE.BufferAttribute(a, 4)); return g; };
/** fiapos caídos do ralador, por cima de tudo; `up` = altura do que há embaixo deles */
const cheeseGeo = (up: number, white: boolean) => share('queijo' + up + white, () => {
  const r = rng(27), l: Geo[] = [], c = new THREE.Color(); for (let i = 0; i < 120; i++) { const a = i * GOLD + r() * .5, d = Math.sqrt((i + .5) / 120) * .84, x = Math.cos(a) * d, z = Math.sin(a) * d, y = domeY(d) + .1 + up + r() * .03, g = flake(.075 + r() * .05, .017 + r() * .009, .02 + r() * .035); g.rotateY(r() * TAU).rotateX((r() - .5) * .8 + z * .5).rotateZ((r() - .5) * .8 - x * .5).translate(x, y, z); c.set(white ? '#ffb938' : '#ffd873').lerp(new THREE.Color(white ? '#ffd873' : '#fff0b8'), r()); paint(g, (_x, _y, _z, _n, o) => o.copy(c)); l.push(label(g, x, y, z, r())); }
  return mergeGeometries(l)!;
});
/** folhinhas de manjericão no topo do vermelho; salsinha picada no branco */
const herbGeo = (white: boolean) => share('folhas' + white, () => {
  const l: Geo[] = [], r = rng(8), c = new THREE.Color();
  if (white) for (let i = 0; i < 46; i++) { const a = i * GOLD + 1, d = Math.sqrt((i + .5) / 46) * .92, x = Math.cos(a) * d, z = Math.sin(a) * d, y = domeY(d) + .12, g = flake(.03 + r() * .022, .02 + r() * .01, .01); g.rotateY(r() * TAU).rotateX((r() - .5)).translate(x, y, z); c.set(r() > .4 ? '#4f8f3a' : '#79ad4c'); paint(g, (_x, _y, _z, _n, o) => o.copy(c)); l.push(label(g, x, y, z, r())); }
  else for (let i = 0; i < 4; i++) { // folha côncava, com nervura clara
    const p: number[] = [], ix: number[] = [], L = .36 - (i > 2 ? .1 : 0), n = 8; for (let u = 0; u <= n; u++) for (let v = -2; v <= 2; v++) { const t = u / n, w = Math.sin(PI * Math.min(1, t * .94 + .06) ** .8) * .15 * (L / .36); p.push(t * L, .1 * Math.sin(t * 2.2) + .035 * Math.abs(v) * Math.sin(t * PI) - (v ? 0 : .012), v / 2 * w); }
    for (let u = 0; u < n; u++) for (let v = 0; v < 4; v++) { const a = u * 5 + v, b = a + 5; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); paint(g, (x, _y, z, _n, o) => o.set('#2c6a2a').lerp(new THREE.Color('#7fb04f'), Math.abs(z) < .008 ? .8 : (noise3(x * 30, z * 60) * .4))); g.rotateZ(.12).rotateY(i * 2.1 + .5).translate(.02, domeY(0) + .13 + i * .012, 0); l.push(label(g, 0, domeY(0) + .13, 0, i * .2));
  }
  return mergeGeometries(l)!;
});

export interface Noodles {
  obj: THREE.Group;
  /** passa o molho (espaço do prato) e devolve quanto já cobriu, 0..1 */
  paint(x: number, z: number, dt: number): number;
  fill(k: number): void;
  setMeat(k: number): void; setBroccoli(k: number): void;
  /** fiapos já pousados, conforme ela rala */
  setCheese(k: number): void; setHerb(k: number): void;
  /** pronto de uma vez; `sauce` = só onde ela passou a concha (`got()`); sem isso, molho em toda parte (ícone, vitrine) */
  complete(sauce?: Uint8Array): void;
  got(): Uint8Array;
  /** comer: garfadas, novelo e fios pendurados (garfada.ts) */
  fork: Forkful;
}
/** de onde cai o fio de molho, no espaço do prato */
export const SAUCE_Y = 1.75;
/** Macarrão no prato (sem o prato), ainda sem molho. `v` = ponto do macarrão, `vMeat` = ponto da carne. */
export function makeNoodles(id: NoodleId, v = 1, vMeat = 1): Noodles {
  v = clamp(v, 0, 2); const white = isWhite(id), meat = id === 'meatpasta', broc = id === 'brocpasta', p = pasta(), mask = new Uint8Array(MN * MN), sum = new Float32Array(MN * MN), tex = new THREE.DataTexture(mask, MN, MN, THREE.RedFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  p.done(v); p.from(POSE.nest); p.to(POSE.nest); p.place(SC.nest); p.u.uMa.value = tex; p.u.uCream.value = lin(white ? '#ffe9c4' : '#bf3015'); p.u.uDp.value.set(...(white ? [.8, .66, .46] : [.6, .24, .12]) as [number, number, number]); p.u.uDe.value.set(...(white ? [.84, .7, .48] : [.62, .26, .14]) as [number, number, number]);
  const m = sauceMat(white, { uMa: p.u.uMa, uFi: p.u.uFi, uEa: p.u.uEa, uTip: p.u.uTip, uD: p.u.uD }), top = quiet(new THREE.Mesh(share('molhoG', () => round(26, 64, R, () => 0)), m)); top.receiveShadow = true;
  const fio = quiet(new THREE.Mesh(share('fioMolho', () => { const g = new THREE.CylinderGeometry(.075, .05, 1, 10, 6, true).translate(0, .5, 0), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const k = 1 + .5 * smoothstep(.8, 1, a.getY(i)) + .12 * Math.sin(a.getY(i) * 13); a.setX(i, a.getX(i) * k); a.setZ(i, a.getZ(i) * k); } weldNormals(g); return g; }), memo('macarrao:fio' + white, () => new THREE.MeshStandardMaterial({ color: white ? '#ffeecd' : '#c02c12', roughness: .3, emissive: white ? '#ffeecd' : '#c02c12', emissiveIntensity: .14 }))));
  const uD = { value: clamp(vMeat, 0, 2) }, crumbs = meat ? bits(crumbGeo(), crumbMat(uD), meatSpots()) : null, trees = broc ? bits(floretGeo(), memo('macarrao:brocM', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, side: THREE.DoubleSide })), memo('macarrao:brocLugares', brocSpots), .5) : null, rest = [crumbs, trees].filter(b => !!b);
  const cheese = garnish(cheeseGeo(meat ? .1 : .03, white), p.u), herb = garnish(herbGeo(white), p.u), load = [...crumbs ? [few(crumbs.o, Array.from({ length: 9 }, (_, i) => { const a = i * GOLD, y = .13 - i * .032; return [Math.cos(a) * .19, y, Math.sin(a) * .19, i, i * 2, 0, .06 + (i % 3) * .012]; }))] : [], ...trees ? [few(trees.o, [[0, -.08, 0, PI - .2, .4, .2, .5]])] : []];
  const fork = makeForkful(white ? 'white' : 'red', v, p.u, load, n => { if (kMeat) crumbs?.place(1, p.u); if (kBroc) trees?.place(1, p.u); p.obj.visible = top.visible = cheese.o.visible = herb.o.visible = n < FORKS.length; p.core.castShadow = n < 1; }), obj = group(p.obj, top, fio, cheese.o, herb.o, ...rest.map(b => b.o), fork.obj); let cov = 0, lx = 9, lz = 9, last = -9, sauced = false, kMeat = 0, kBroc = 0;
  top.visible = fio.visible = cheese.o.visible = herb.o.visible = false; crumbs?.place(0); trees?.place(0);
  // o fio some sozinho logo depois que ela para de passar
  p.fios.onBeforeRender = () => { if (fio.visible && T - last > .12) fio.scale.setScalar(.0001); };
  const show = () => { if (sauced) return; sauced = top.visible = true; };
  const self: Noodles = {
    obj, fork,
    paint(x, z, dt) {
      const r = Math.hypot(x, z), q = r > .98 ? .98 / r : 1; x *= q; z *= q; const px = Math.hypot(x - lx, z - lz) < 1.2 && T - last < .3 ? lx : x, pz = px === x ? z : lz, dx = x - px, dz = z - pz, L = dx * dx + dz * dz || 1, add = Math.min(1, dt * 7); lx = x; lz = z; last = T; show();
      fio.visible = true; const y = domeY(Math.hypot(x, z)) + .02; fio.position.set(x, y, z); fio.scale.set(1, SAUCE_Y - y, 1); fio.rotation.y = T * 5;
      for (let j = 0; j < MN; j++) for (let i = 0; i < MN; i++) {
        const X = ((i + .5) / MN - .5) * SIDE, W = ((j + .5) / MN - .5) * SIDE; if (X < Math.min(x, px) - BRUSH || X > Math.max(x, px) + BRUSH || W < Math.min(z, pz) - BRUSH || W > Math.max(z, pz) + BRUSH) continue;
        const t = clamp(((X - px) * dx + (W - pz) * dz) / L, 0, 1), d = Math.hypot(X - px - dx * t, W - pz - dz * t); if (d > BRUSH) continue; const n = j * MN + i, a = sum[n], b = Math.min(1, a + add * smoothstep(BRUSH, BRUSH * .5, d)); if (b <= a) continue; sum[n] = b; mask[n] = b * 255; if (a < .45 && b >= .45 && Math.hypot(X, W) < GOAL) cov++;
      }
      tex.needsUpdate = true; return Math.min(1, cov / inside());
    },
    fill(k) { show(); fio.visible = false; p.u.uFi.value = clamp(k, 0, 1); },
    setMeat(k) { kMeat = k; crumbs?.place(k); }, setBroccoli(k) { kBroc = k; trees?.place(k); },
    setCheese(k) { cheese.o.visible = k > 0; cheese.u.uShow.value = k; }, setHerb(k) { herb.o.visible = k > 0; herb.u.uShow.value = smooth(clamp(k, 0, 1)); },
    got: () => mask.slice(),
    complete(sauce) { if (sauce) { mask.set(sauce); tex.needsUpdate = true; show(); } else self.fill(1); self.setMeat(1); self.setBroccoli(1); self.setCheese(1); self.setHerb(1); },
  };
  if (v > 1) for (const g of [cheese, herb]) g.m.color.setScalar(1 - .55 * (v - 1));
  obj.userData.free = () => tex.dispose(); return self;
}
