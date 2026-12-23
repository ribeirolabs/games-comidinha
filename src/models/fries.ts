import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from '../core/materials';
import { ball, tube } from '../core/shapes';
import { drawTex, memo } from '../core/textures';
import { clamp, fbm, group, mesh, mix, PI, rng, smooth, smoothstep } from '../core/util';
import { quiet, share } from './carbonara';
import { cached, cbox, coin, weldNormals } from './leve';

/**
 * Batata frita. São sempre os mesmos 49 palitos, do começo ao fim: juntos formam a batata descascada, a grade só os separa,
 * e depois eles vão para o óleo e para a caixinha. Nunca se troca um modelo por outro.
 */
type Geo = THREE.BufferGeometry;
type V3 = [number, number, number];
/** batata em pé: raio, meia altura e largura de um palito (a grade é de 7 por 7) */
const G = 7, HALF = (G - 1) / 2;
export const POTATO = { r: .56, h: .74, c: 1.12 / G };
const { r: R, h: H, c: C } = POTATO;
const CELLS: [number, number][] = []; for (let i = -HALF; i <= HALF; i++) for (let j = -HALF; j <= HALF; j++) CELLS.push([i, j]);
export const STICKS = CELLS.length;
/** Da grade quadrada (u, v de -1 a 1) para o contorno arredondado da batata: encaixa sem buraco, e os palitos continuam quase quadrados. */
const spotAt = (u: number, v: number, o = new THREE.Vector3()) => o.set(mix(u * .9, u * Math.sqrt(1 - v * v / 2), .6) * R, 0, mix(v * .9, v * Math.sqrt(1 - u * u / 2), .6) * R);
/** altura da batata acima do meio */
const top = (u: number, v: number) => H * (.66 + .34 * Math.sqrt(Math.max(0, 1 - (u * u + v * v - u * u * v * v) ** 2.4))) * (1 + (fbm(u * 1.2 + 9, v * 1.2 + 9, 3, 2) - .5) * .14);
/** centro de cada palito, na batata inteira */
const HOME = CELLS.map(([i, j]) => spotAt(i * 2 / G, j * 2 / G));
/** Todos os palitos numa malha só; cada um segue o seu osso, com a origem no meio dele. */
const friesG = () => share('fritas', () => {
  const P: number[] = [], N: number[] = [], A: number[] = [], K: number[] = [], I: number[] = [], S = 3, r = rng(8), p = new THREE.Vector3(), n = new THREE.Vector3(), q1 = new THREE.Vector3(), q2 = new THREE.Vector3(), f = (u: number, v: number, o: THREE.Vector3) => { spotAt(clamp(u, -1, 1), clamp(v, -1, 1), o).y = top(clamp(u, -1, 1), clamp(v, -1, 1)); return o; };
  CELLS.forEach(([ci, cj], s) => {
    const c = HOME[s], tint = .92 + r() * .16, U = (a: number) => (ci + a / S - .5) * 2 / G, W = (b: number) => (cj + b / S - .5) * 2 / G;
    const put = (y: number, edge: number) => { P.push(p.x - c.x, y, p.z - c.z); n.normalize(); N.push(n.x, n.y, n.z); A.push(edge, tint); K.push(s, 0, 0, 0); };
    /** na borda da batata a normal vira para fora, para as pontas e os lados emendarem */
    const outward = (u: number, v: number, up: number) => { q1.set(p.x, 0, p.z).normalize().multiplyScalar(1).setY(up); return smoothstep(.72, 1, Math.max(Math.abs(u), Math.abs(v))); };
    for (const d of [1, -1]) { // pontas: a pele da batata
      const o = P.length / 3; for (let a = 0; a <= S; a++) for (let b = 0; b <= S; b++) { const u = U(a), v = W(b), e = .02; n.crossVectors(f(u, v + e, q1).sub(f(u, v - e, p)), f(u + e, v, q2).sub(f(u - e, v, p))).normalize(); const y = f(u, v, p).y, k = outward(u, v, .7); n.lerp(q1.normalize(), k); n.y *= d; put(y * d, .5); }
      for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) { const m = o + a * (S + 1) + b, q = m + S + 1; if (d > 0) I.push(m, m + 1, q, q, m + 1, q + 1); else I.push(m, q, m + 1, q, q + 1, m + 1); }
    }
    for (const [ax, sg] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { // lados: o corte, com as quinas levemente macias
      const o = P.length / 3, m = 4, skin = (ax ? cj : ci) * sg === HALF;
      for (let i = 0; i <= m; i++) for (let j = 0; j <= S; j++) {
        const g = sg > 0 ? S : 0, u = U(ax ? j : g), v = W(ax ? g : j), h = i / m * 2 - 1, y = f(u, v, p).y * h, t = j / S * 2 - 1;
        if (skin) n.set(p.x, 0, p.z).normalize().setY(h * Math.abs(h) * .7); else { const e = Math.abs(t) ** 3 * t * .5; n.set(ax ? e : sg, 0, ax ? sg : e); } put(y, Math.max(Math.abs(h) ** 6 * .5, Math.abs(t) ** 5 * .35));
      }
      for (let i = 0; i < m; i++) for (let j = 0; j < S; j++) { const q0 = o + i * (S + 1) + j, q = q0 + S + 1; if ((ax ? 1 : -1) * sg > 0) I.push(q0, q0 + 1, q, q, q0 + 1, q + 1); else I.push(q0, q, q0 + 1, q, q + 1, q0 + 1); }
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aFry', new THREE.Float32BufferAttribute(A, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(K, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(K.map((_, i) => i % 4 ? 0 : 1), 4)); g.setIndex(I); return g;
});
/** 0 = crua e pálida, 1 = dourada, 2 = queimada; muda em manchas, primeiro nas quinas e nas pontas. */
function fryMat() {
  const uDone = { value: 0 }, uCut = { value: 0 }, m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .62 }); m.customProgramCacheKey = () => 'fritas';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uDone, uCut, cA: { value: new THREE.Color('#f8e0a6') }, cB: { value: new THREE.Color('#f3b23c') }, cE: { value: new THREE.Color('#c9731c') }, cC: { value: new THREE.Color('#33221a') } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFry; varying vec2 vFry; varying vec3 vFp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFry = aFry; vFp = position + aFry.y * 9.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFry; varying vec3 vFp; uniform float uDone, uCut; uniform vec3 cA, cB, cE, cC;').replace('#include <map_fragment>', `
      float fN = .5 + .25 * sin(vFp.y * 9. + vFp.x * 13.) + .25 * sin(vFp.y * 17. + vFp.z * 21. + 2.);
      float fA = smoothstep(0., 1., clamp(uDone * 1.4 - fN * .4 + vFry.x * .3 * uDone, 0., 1.)), fB = smoothstep(0., 1., clamp((uDone - 1.) * 1.6 - fN * .45 + vFry.x * .4 * step(1., uDone), 0., 1.));
      diffuseColor.rgb = mix(mix(cA, mix(cB, cE, clamp(vFry.x * .9 + (fN - .5) * .25, 0., 1.)), fA), cC, fB) * mix(1., vFry.y, uCut);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .1;');
  };
  return { m, uDone, uCut };
}

/** Lugar de cada palito: 0..2 = posição, 3..6 = giro (quaternion). */
type Poses = Float32Array;
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3();
const poses = (f: (i: number, r: () => number) => [V3, V3]): Poses => { const o = new Float32Array(STICKS * 7), r = rng(21); for (let i = 0; i < STICKS; i++) { const [p, e] = f(i, r); Q.setFromEuler(E.set(e[0], e[1], e[2], 'YXZ')); o.set([...p, Q.x, Q.y, Q.z, Q.w], i * 7); } return o; };
/** ordem do comprimento: os do miolo da batata, mais retos, em cima no monte e na frente na caixinha */
const byLen = () => memo('fritas:ordem', () => CELLS.map(([a, b], i) => [Math.hypot(a, b), i]).sort((a, b) => a[0] - b[0]).map(q => q[1]));
/** monte deitado, raio ≈.8, apoiado em y=0 */
const pile = () => memo('fritas:monte', () => { const o = byLen(), L = [8, 9, 9, 9, 8, 6], at = [0, 8, 17, 26, 35, 43]; return poses((i, r) => { const n = STICKS - 1 - o.indexOf(i), l = at.filter(a => a <= n).length - 1, j = n - at[l], w = (j - (L[l] - 1) / 2) * (l ? .168 : .16); return [[(r() - .5) * .16, .085 + l * .145 + r() * .02, w], [(r() - .5) * .1, (l % 2 ? .55 : -.18) + (r() - .5) * .5 + (l ? 0 : w * .1), PI / 2 + (r() - .5) * .12]]; }); });
/** em pé na caixinha de `makeFryBox`, em leque */
const boxed = () => memo('fritas:caixa', () => { const o = byLen(); return poses((i, r) => { const n = o.indexOf(i), row = Math.floor(n / 10), m = row > 3 ? 9 : 10, u = (n - row * 10 + .5 + (row % 2 ? .2 : -.2)) / m * 2 - 1, w = row / 2 - 1, y = .9 - row * .045 + (r() - .5) * .2 - Math.abs(u) * .07; return [[u * .54, y, w * -.24 - .02], [w * -.13 + (r() - .5) * .06, r() * .3, -u * .32 + (r() - .5) * .08]]; }); });

export interface Fries {
  obj: THREE.Group; setDone(v: number): void;
  /** a batata inteira, em pé, apoiada em y=0 */
  whole(): void;
  /** passando pela grade, que fica em `y`: 0 = apoiada em cima dela, 1 = palitos em pé no y=0 */
  press(k: number, y: number): void;
  /** do jeito em que estão agora até o monte (`pile`) ou a caixinha (`box`) */
  to(where: 'pile' | 'box', k: number): void;
  /** some um palito de cada vez */
  setEaten(k: number): void;
}
export function makeFries(done = 0): Fries {
  const { m, uDone, uCut } = fryMat(), g = friesG(), bones = CELLS.map(() => new THREE.Bone()), sk = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), o = new THREE.SkinnedMesh(g, m), obj = group(o), from = new Float32Array(STICKS * 7); let going = '';
  o.add(...bones); o.bind(sk, new THREE.Matrix4()); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; obj.userData.free = () => sk.dispose();
  const keep = () => bones.forEach((b, i) => { from.set([b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w], i * 7); });
  const self: Fries = {
    obj, setDone(v) { uDone.value = clamp(v, 0, 2); m.roughness = v > 1.3 ? .9 : mix(.68, .5, Math.min(1, v)); },
    whole() { going = ''; uCut.value = 0; bones.forEach((b, i) => { b.position.set(HOME[i].x, H, HOME[i].z); b.quaternion.identity(); }); },
    press(k, y) { // as pontas de cima ficam juntas em cima da grade; as de baixo já saem abertas
      going = ''; uCut.value = smoothstep(.05, .5, k); bones.forEach((b, i) => { const { x, z } = HOME[i], q = Math.hypot(x, z), a = q / R * .2 * smoothstep(.02, .5, k), up = mix(y + H * 2, H * 2, k), s = Math.sin(a) * H / (q || 1); b.position.set(x * (1 + .1 * k) + x * s, up - Math.cos(a) * H, z * (1 + .1 * k) + z * s); if (q) b.quaternion.setFromAxisAngle(V.set(z / q, 0, -x / q), -a); else b.quaternion.identity(); });
    },
    to(where, k) {
      if (going !== where) { going = where; keep(); uCut.value = 1; } const P = where === 'pile' ? pile() : boxed();
      bones.forEach((b, i) => { const j = i * 7, u = smooth(clamp(k * 1.5 - (i * .618 % 1) * .5, 0, 1)); b.position.set(mix(from[j], P[j], u), mix(from[j + 1], P[j + 1], u) + Math.sin(u * PI) * .25, mix(from[j + 2], P[j + 2], u)); b.quaternion.copy(Q.fromArray(from, j + 3)).slerp(Q2.fromArray(P, j + 3), u); });
    },
    setEaten(k) { const n = Math.floor(clamp(k, 0, 1) * STICKS + 1e-4), l = byLen(); l.forEach((i, q) => { bones[i].scale.setScalar(STICKS - 1 - q < n ? 0 : 1); }); },
  };
  self.whole(); self.setDone(done); return self;
}

/** Cortador de grade: a batata fica em cima da grade e o topo desce, empurrando. `GRID_Y` = altura da grade; origem na bancada. */
export const CUTTER = { y: 1.62, rest: .1 };
export function makeFryCutter(): { obj: THREE.Group; setPress(k: number): void; /** ponto de segurar, no espaço do cortador */ handle(k: number, out?: V3): V3 } {
  const Y = CUTTER.y, X = 1.06, TOP = Y + H * 2, still = cached('cortador', () => {
    const wood: Geo[] = [], steel: Geo[] = [], blade: Geo[] = [], box = (l: Geo[], w: number, h: number, d: number, x: number, y: number, z: number, r = .03) => l.push(cbox(w, h, d, r).translate(x, y, z));
    for (const s of [-1, 1]) { box(wood, .26, .16, 1.7, s * X, .08, 0, .05); steel.push(new THREE.CylinderGeometry(.06, .06, TOP + .55, 14).translate(s * X, (TOP + .55) / 2 + .1, 0)); steel.push(coin(.1, .06, .02, 16, true).translate(s * X, TOP + .62, 0)); }
    const F = .69; for (const s of [-1, 1]) { box(wood, X - F, .16, .2, s * (X + F) / 2, Y - .06, 0, .03); box(wood, F * 2 + .06, .2, .16, 0, Y - .06, s * F, .04); box(wood, .16, .2, F * 2 - .08, s * F, Y - .06, 0, .04); } // moldura da grade, presa nas hastes
    for (let d = .5 - HALF; d < HALF; d++) { box(blade, .018, .14, F * 2 - .1, d * C, Y - .06, 0, .008); box(blade, F * 2 - .1, .14, .018, 0, Y - .06, d * C, .008); }
    return group(mesh(mergeGeometries(wood)!, mat.wood('mel')), mesh(mergeGeometries(steel)!, mat.steel()), mesh(mergeGeometries(blade)!, mat.steel('#e2e6e8', .22)));
  });
  const head = cached('empurrador', () => {
    const l: Geo[] = [cbox(1.1, .12, 1.1, .05).translate(0, .06, 0), cbox(X * 2 + .3, .2, .3, .06).translate(0, .2, 0)], w: Geo[] = [];
    for (const s of [-1, 1]) w.push(tube([[s * .42, .26, 0], [s * .42, .5, 0], [s * .36, .6, 0]], .055, 8, 10)); const bar = new THREE.CapsuleGeometry(.12, .74, 6, 16).rotateZ(PI / 2).translate(0, .64, 0);
    return group(mesh(mergeGeometries(l)!, mat.enamel('#5f9c92')), mesh(mergeGeometries(w)!, mat.steel()), mesh(bar, mat.wood('escuro')));
  });
  const y = (k: number) => mix(TOP + CUTTER.rest, Y + .02, k), obj = group(still, head); head.position.y = y(0);
  return { obj, setPress(k) { head.position.y = y(k); }, handle(k, out = [0, 0, 0]) { out[0] = 0; out[1] = y(k) + .66; out[2] = 0; return out; } };
}

/** Óleo na panela: origem no fundo interno, como a água do arroz. `update` só borbulha enquanto frita. */
export const OIL_Y = .5;
export function makeOil(): { obj: THREE.Group; update(dt: number, t: number): void; still(): void } {
  const oil = quiet(mesh(share('oleo', () => new THREE.CircleGeometry(.885, 40).rotateX(-PI / 2)), memo('fritas:oleoM', () => new THREE.MeshPhysicalMaterial({ color: '#e8a32c', roughness: .18, transparent: true, opacity: .72, depthWrite: false, clearcoat: .6, clearcoatRoughness: .15 })), [0, OIL_Y, 0]), 2); oil.receiveShadow = true;
  const N = 34, b = quiet(new THREE.InstancedMesh(share('bolhaOleo', () => ball(1, 10, 6)), memo('fritas:bolhaM', () => new THREE.MeshStandardMaterial({ color: '#ffdf8c', roughness: .25, transparent: true, opacity: .8, emissive: '#e8a32c', emissiveIntensity: .2 })), N), 3), r = rng(5), d = new Float32Array(N * 5), M = new THREE.Matrix4(), S = new THREE.Vector3(), P = new THREE.Vector3(), I = new THREE.Quaternion();
  const again = (i: number, t = 0) => { const a = r() * PI * 2, q = Math.sqrt(r()) * .84; d.set([Math.cos(a) * q, Math.sin(a) * q, .03 + r() * .05, .35 + r() * .4, t], i * 5); }; for (let i = 0; i < N; i++) again(i, r()); b.visible = false;
  return { obj: group(oil, b), still() { b.visible = false; }, update(dt) {
    b.visible = true; for (let i = 0; i < N; i++) { const j = i * 5; d[j + 4] += dt / d[j + 3]; if (d[j + 4] >= 1) again(i); const u = d[j + 4], s = d[j + 2] * Math.min(1, u * 1.6) * (u > .88 ? 1.25 : 1); b.setMatrixAt(i, M.compose(P.set(d[j], OIL_Y, d[j + 1]), I, S.set(s, s * .7, s))); } b.instanceMatrix.needsUpdate = true;
  } };
}
/** Cesta de arame, que mergulha no óleo com os palitos. Raio ≈.8, fundo em y=0, cabo para trás à direita. */
export const makeBasket = (): THREE.Group => cached('cesta', () => {
  const l: Geo[] = [], ring = (r: number, y: number, t = .022) => l.push(new THREE.TorusGeometry(r, t, 6, 44).rotateX(PI / 2).translate(0, y, 0)); ring(.8, .6, .034); ring(.77, .4); ring(.74, .2); ring(.68, .02);
  for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2, c = Math.cos(a), s = Math.sin(a); l.push(tube([[c * .68, .02, s * .68], [c * .74, .2, s * .74], [c * .8, .6, s * .8]], .014, 4, 5)); }
  for (let i = -3; i <= 3; i++) { const p = i * .19, h = Math.sqrt(.68 ** 2 - p * p); l.push(new THREE.CylinderGeometry(.013, .013, h * 2, 5).rotateZ(PI / 2).translate(0, .02, p), new THREE.CylinderGeometry(.013, .013, h * 2, 5).rotateX(PI / 2).translate(p, .02, 0)); }
  const a = -.72, c = Math.cos(a), s = Math.sin(a), at = (r: number, y: number): V3 => [c * r, y, s * r]; for (const d of [-.1, .1]) l.push(tube([[c * .78 - s * d, .6, s * .78 + c * d], [c * 1.05 - s * d * .6, .74, s * 1.05 + c * d * .6], at(1.3, .84)], .026, 8, 6));
  const h = tube([at(1.26, .82), at(1.5, .9), at(1.8, .98), at(1.95, 1.01)], t => .085 * Math.min(1, Math.sqrt((1 - t) * 9 + .02)), 14, 12);
  return group(mesh(mergeGeometries(l.map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }))!, mat.steel('#c9cdd0', .32)), mesh(h, mat.wood('mel')));
});

/** Caixinha de papelão, apoiada em y=0: ≈1.25 de largura em cima, .95 de altura atrás e um decote na frente. */
export const makeFryBox = (): THREE.Group => cached('caixinha', () => {
  const tex = () => drawTex('fritas:caixa', 512, 128, (g, w, h) => {
    g.fillStyle = '#f8ecd6'; g.fillRect(0, 0, w, h); g.fillStyle = '#d2513d'; for (let i = 0; i < 16; i++) g.fillRect((i + .25) * w / 16, 0, w / 32, h);
    g.save(); g.translate(w / 4, h * .66); g.scale(.8, .8); g.fillStyle = '#f8ecd6'; g.beginPath(); g.ellipse(0, 0, 40, 36, 0, 0, 7); g.fill(); g.fillStyle = '#d2513d'; g.beginPath(); g.moveTo(0, 26); g.bezierCurveTo(-48, -4, -22, -36, 0, -14); g.bezierCurveTo(22, -36, 48, -4, 0, 26); g.fill(); g.restore();
  });
  // contorno: retângulo de cantos redondos, em passos iguais, do meio do lado direito para a frente
  const DZ = .64, RC = .22, path: [number, number][] = []; { const c = RC * PI / 2, L = [[DZ - RC, 0], [c, 1], [2 - 2 * RC, 0], [c, 1], [2 * (DZ - RC), 0], [c, 1], [2 - 2 * RC, 0], [c, 1], [DZ - RC, 0]], sum = L.reduce((t, l) => t + l[0], 0), n = 72; for (let i = 0; i <= n; i++) { let s = i / n * sum, k = 0, x = 1, z = 0, a = PI / 2; while (k < 8 && s > L[k][0]) { if (L[k][1]) { x += (Math.cos(a) - Math.sin(a)) * RC; z += (Math.sin(a) + Math.cos(a)) * RC; a += PI / 2; } else { x += Math.cos(a) * L[k][0]; z += Math.sin(a) * L[k][0]; } s -= L[k][0]; k++; } if (L[k][1]) { const b = s / RC, cx = x - Math.sin(a) * RC, cz = z + Math.cos(a) * RC; x = cx + Math.sin(a + b) * RC; z = cz - Math.cos(a + b) * RC; } else { x += Math.cos(a) * s; z += Math.sin(a) * s; } path.push([x, z]); } }
  const wall = (inn: number) => {
    const P: number[] = [], U: number[] = [], I: number[] = [], n = path.length - 1, v = 6;
    path.forEach(([x, zz], i) => { const z = zz / DZ, dip = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(x) / .8) ** 2)), t = .86 + smoothstep(.3, .9, -z) * (.12 + .12 * dip) - smoothstep(.3, .9, z) * .2 * dip; for (let j = 0; j <= v; j++) { const y = j / v * t; P.push(x * (mix(.47, .62, y / .95) - inn), y + (inn ? .012 : 0), z * (mix(.27, .4, y / .95) - inn)); U.push(i / n, y / 1.05); } });
    for (let i = 0; i < n; i++) for (let j = 0; j < v; j++) { const p = i * (v + 1) + j, q = p + v + 1; if (inn) I.push(p, q, p + 1, q, q + 1, p + 1); else I.push(p, p + 1, q, q, p + 1, q + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); weldNormals(g); return g;
  };
  return group(mesh(wall(0), memo('fritas:caixaM', () => new THREE.MeshStandardMaterial({ map: tex(), roughness: .85, side: THREE.DoubleSide }))), mesh(wall(.02), memo('fritas:dentroM', () => new THREE.MeshStandardMaterial({ color: '#e6d3b4', roughness: .9, side: THREE.DoubleSide }))), mesh(share('fundoCaixa', () => cbox(.9, .02, .5, .008).translate(0, .012, 0)), memo('fritas:dentroM', () => new THREE.MeshStandardMaterial())));
});
/** Caixinha cheia, como ela montou. `v` = ponto. */
export function makeFryBoxFull(v = 1): { obj: THREE.Group; fries: Fries } { const f = makeFries(v); f.to('box', 1); return { obj: group(makeFryBox(), f.obj), fries: f }; }
