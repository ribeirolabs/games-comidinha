import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from '../core/materials';
import { ball, tube } from '../core/shapes';
import { bumps, colorTex, drawTex, hex, memo, mixRGB, normalTex, rep, tileNoise } from '../core/textures';
import { clamp, fbm, group, mesh, mix, noise3, PI, rng, smooth, smoothstep } from '../core/util';
import { makeFood, makeRiceBowlRaw } from './foods';
import { tidy, weldNormals } from './leve';
import type { CutParts, Food, FoodId } from './types';
import { makePotRice } from './water';

/**
 * Bife, feijão e milho. Mesmas medidas do peixe, do arroz e da cenoura.
 * foods.ts importa este arquivo e este importa foods.ts: por isso nada daqui roda na carga, só dentro das funções.
 */
type RGB = [number, number, number];
type V3 = [number, number, number];
type Three<T> = [T, T, T];
type Geo = THREE.BufferGeometry;
const share = (key: string, f: () => Geo): Geo => memo('meals:' + key, () => { const g = tidy(f()); g.userData.shared = true; return g; });
const C = (...c: string[]) => c.map(hex);
const line = (d: number, w: number) => 1 - smoothstep(w * .4, w, Math.abs(d));

// ---- material de três estados: cru, no ponto, queimado (irmão do `tri` de foods.ts) ----
interface Tri { m: THREE.MeshPhysicalMaterial; set(v: number): void }
interface TriOpt {
  c?: Three<string>; maps?: Three<THREE.Texture>; normal?: THREE.Texture; rough: Three<number>; coat: Three<number>; bump: Three<number>; glow?: Three<number>; freq?: number;
  /** fervura da panela: fase e força, no espaço da panela */
  boil?: { uPh: { value: number }; uBoil: { value: number } };
  clear?: boolean;
}
const mix3 = (a: Three<number>, v: number) => v < 1 ? mix(a[0], a[1], v) : mix(a[1], a[2], v - 1);
function tri(o: TriOpt): Tri {
  const uC = { value: (o.c ?? ['#fff', '#fff', '#fff']).map(x => new THREE.Color(x)) }, uDone = { value: 0 }, uG = { value: 0 }, uF = { value: o.freq ?? 5 };
  const m = new THREE.MeshPhysicalMaterial({ map: o.maps?.[0] ?? null, normalMap: o.normal ?? null, clearcoatRoughness: .28, clearcoat: .5, transparent: !!o.clear }), key = `meals${o.maps ? 1 : 0}${o.boil ? 1 : 0}`;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uC, uDone, uG, uF }, o.boil); if (o.maps) Object.assign(s.uniforms, { uM1: { value: o.maps[1] }, uM2: { value: o.maps[2] } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vTp; ${o.boil ? 'uniform float uPh, uBoil;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vTp = transformed;
      #ifdef USE_INSTANCING
        vTp = (instanceMatrix * vec4(transformed, 1.)).xyz;
      #endif`);
    if (o.boil) s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec2 q = vTp.xz;
      #ifdef USE_INSTANCING
        q = instanceMatrix[3].xz;
      #endif
      vec3 d = vec3(.35 * sin(uPh * .9 + q.y * 5.), sin(q.x * 6. + uPh * 2.1) * cos(q.y * 5. - uPh * 1.7), .35 * cos(uPh + q.x * 5.)) * .02 * uBoil;
      mvPosition.xyz += (modelViewMatrix * vec4(d, 0.)).xyz; gl_Position = projectionMatrix * mvPosition; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vTp; uniform float uDone, uF, uG; uniform vec3 uC[3]; uniform sampler2D uM1, uM2;
      float th(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float tn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
        return mix(mix(mix(th(i), th(i + vec3(1,0,0)), f.x), mix(th(i + vec3(0,1,0)), th(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(th(i + vec3(0,0,1)), th(i + vec3(1,0,1)), f.x), mix(th(i + vec3(0,1,1)), th(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `
        float tN = tn((vTp + 7.) * uF) * .65 + tn((vTp + 3.) * uF * 2.7) * .35;
        float tA = smoothstep(0., 1., clamp(uDone * 1.5 - tN * .5, 0., 1.)), tB = smoothstep(0., 1., clamp((uDone - 1.) * 1.5 - tN * .5, 0., 1.));
        vec3 t0 = uC[0], t1 = uC[1], t2 = uC[2];
        ${o.maps ? 't0 *= texture2D(map, vMapUv).rgb; t1 *= texture2D(uM1, vMapUv).rgb; t2 *= texture2D(uM2, vMapUv).rgb;' : ''}
        diffuseColor.rgb *= mix(mix(t0, t1, tA), t2, tB);${o.maps ? '' : ' diffuseColor.rgb *= .88 + tN * .24;'}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uG;');
  };
  return { m, set(v) { uDone.value = v; uG.value = o.glow ? mix3(o.glow, v) : 0; m.roughness = mix3(o.rough, v); m.clearcoat = Math.max(.01, mix3(o.coat, v)); m.normalScale.setScalar(mix3(o.bump, v)); } };
}
function food(id: FoodId, obj: THREE.Group, tris: Tri[], done: number): Food {
  const f: Food = { obj, id, done: -1, setDone(v) { v = clamp(v, 0, 2); if (v === f.done) return; f.done = v; for (const t of tris) t.set(v); } };
  f.setDone(done); return f;
}
/** Malha por linhas e colunas. O lado de fora é o que se afasta de `mid`; `fold` conserta a emenda das normais. */
function sheet(nu: number, nv: number, f: (i: number, j: number) => V3, uv: (i: number, j: number) => [number, number], out: (p: V3) => V3): Geo {
  const p: number[] = [], t: number[] = [], ix: number[] = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { p.push(...f(i, j)); t.push(...uv(i, j)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  g.setIndex(ix); weldNormals(g); let s = 0; const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const o = out([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]); s += n.getX(i) * o[0] + n.getY(i) * o[1] + n.getZ(i) * o[2]; }
  if (s < 0) { for (let k = 0; k < ix.length; k += 3) { const q = ix[k]; ix[k] = ix[k + 1]; ix[k + 1] = q; } g.setIndex(ix); weldNormals(g); } return g;
}

// ---- bife ----
// contorno em gota encurvada, mais largo à esquerda; a gordura corre pelo dorso (-z) e dá a volta na ponta larga
const SA = .97, SB = .6, EGG = .24, bend = (x: number) => .13 * (1 - (x / SA) ** 2) * -1 + .06, TW = 2.5, TD = 1.9;
const edge = (t: number, r: number): [number, number] => { const c = Math.cos(t), x = SA * r * c; return [x, SB * (1 - EGG * c) * (1 + .03 * Math.sin(3 * t + 1)) * r * Math.sin(t) + bend(clamp(x, -SA, SA))]; };
/** volta do ponto do bife para ângulo e distância do meio (1 = beirada) */
function inside(x: number, z: number) {
  const u = x / SA, w = (z - bend(clamp(x, -SA, SA))) / SB; let c = u / (Math.hypot(u, w) || 1), r = 0, t = 0;
  for (let k = 0; k < 4; k++) { t = Math.atan2(w / (1 - EGG * c) / (1 + .03 * Math.sin(3 * t + 1)), u); r = Math.hypot(u, w / (1 - EGG * c) / (1 + .03 * Math.sin(3 * t + 1))); c = r ? u / r : 1; } return { t, r };
}
/** largura da faixa de gordura em cada ângulo (dorso = -PI/2, ponta larga = ±PI) */
const fatW = (t: number) => { const d = Math.abs(((t + PI * .64 + PI * 3) % (2 * PI)) - PI); return .27 * (1 - smoothstep(1.05, 1.75, d)); };
const STEAK_H = .23;
function steakTex() {
  const n = (u: number, v: number) => clamp((tileNoise(u - Math.floor(u), v - Math.floor(v), 8, 3, 4) - .5) * 1.7 + .5, 0, 1);
  const N = memo('meals:ruido', () => { const S = 256, a = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) a[y * S + x] = n(x / S, y / S); return (u: number, v: number) => { u = (u - Math.floor(u)) * S; v = (v - Math.floor(v)) * S; const X = Math.floor(u), Y = Math.floor(v), p = u - X, q = v - Y, A = (X + 1) % S, B = (Y + 1) % S; return mix(mix(a[Y % S * S + X % S], a[Y % S * S + A], p), mix(a[B * S + X % S], a[B * S + A], p), q); }; });
  const at = (u: number, v: number) => {
    const x = (u - .5) * TW, z = (.5 - v) * -TD, i = inside(x, z), f = N(x * 2.2, z * 2.2), g = N(x * .5 + .3, z * .5), w = fatW(i.t), q = 1 - i.r + (g - .5) * .06, fat = w > .02 ? 1 - smoothstep(w - .035, w, q) : 0;
    const k = Math.abs(N(x * .34 + .1, z * .8 + .4 + x * .12) - .5), k2 = Math.abs(N(x * .8 + .6, z * .5 + .2) - .5), fib = N(x * 1.1 + z * .5, z * 5);
    const vein = Math.max(line(k, .026), line(k2, .02) * .8) * (1 - fat) * smoothstep(.3, .65, N(x * .7 + .5, z * .7)) * (1 - smoothstep(.93, 1, i.r) * .7); // veios de gordura
    const skin = w > .02 ? line(q - w - .015, .03) : 0; // pele fina entre a gordura e a carne
    let m = 0; const d = x * .8 - z * .62 + (f - .5) * .02; for (const b of [-.78, -.47, -.16, .15, .46, .77]) m = Math.max(m, 1 - smoothstep(.034, .062, Math.abs(d - b)));
    return { x, z, r: i.r, f, g, fat, vein, skin, fib, mark: m * (1 - smoothstep(.95, 1.02, i.r)) * (.82 + f * .3), wall: smoothstep(.96, 1.04, i.r) };
  };
  type I = ReturnType<typeof at>; const tex = (key: string, f: (i: I) => RGB) => colorTex('meals:bife' + key, 768, 584, (u, v) => f(at(u, v)));
  const [rA, rB, rC, rF, rG] = C('#8c2c2e', '#a94541', '#741c26', '#f7e4d0', '#eec3ac'), [cA, cB, cC, cF, cG, cK, cL] = C('#6a3520', '#8c5033', '#4c2313', '#efc988', '#cd8d42', '#28130b', '#a87350'), [bA, bB, bK, bG] = C('#2a1f1b', '#3d2e27', '#0f0c0c', '#6b5a4d');
  return memo('meals:bifeTex', () => ({
    maps: [
      tex('Cru', i => { let c = mixRGB(rA, rB, clamp(i.g * .7 + i.fib * .4, 0, 1)); c = mixRGB(c, rF, i.vein * .5); c = mixRGB(c, rC, i.skin * .5 + i.wall * .15 * (1 - i.fat)); return mixRGB(c, mixRGB(rF, rG, i.f * .55), i.fat); }),
      tex('Ponto', i => { let c = mixRGB(cA, cB, clamp(i.g * .75 + (i.fib - .5) * .55 + .1, 0, 1)); c = mixRGB(c, cL, i.vein * .32); c = mixRGB(c, cC, smoothstep(.62, .85, i.f) * .5 + i.skin * .7); c = mixRGB(c, mixRGB(cF, cG, smoothstep(.35, .85, i.f) * .75 + i.wall * .15), i.fat); return mixRGB(c, cK, i.mark * mix(.92, .62, i.fat)); }),
      tex('Queimado', i => { let c = mixRGB(bA, bB, i.g); c = mixRGB(c, bG, smoothstep(.7, .95, i.f) * .5 + i.fat * .3); return mixRGB(c, bK, i.mark * .8 + i.skin * .5); }),
    ] as Three<THREE.Texture>,
    normal: normalTex('meals:bife', 768, 584, 3, (u, v) => { const i = at(u, v); return i.f * .2 + i.fib * .16 * (1 - i.fat) - i.mark * .55 - i.skin * .4 + i.fat * .2; }),
  }));
}
function steakGeo(): Geo {
  const top = [0, .12, .26, .4, .52, .62, .7, .76, .82, .88, .93, .97], arc = [.25, .5, .75, 1], H = STEAK_H, nv = 60;
  const rows = [...top.map(r => [r, 0]), ...arc.map(a => [0, a * PI / 2]), [0, 9], [0, 10], [0, 11]];
  const lift = (x: number, z: number, r: number, t: number) => { const w = fatW(t), q = 1 - r; return (fbm(x * 2.4 + 5, z * 2.4 + 5, 0, 2) - .5) * .06 + .02 * (1 - r * r) + (w > .02 ? .028 * smoothstep(w + .05, w - .06, q) - .018 * line(q - w - .01, .07) : 0); };
  return sheet(rows.length - 1, nv, (i, j) => {
    const t = j / nv * 2 * PI, [r, a] = rows[i]; if (i < top.length) { const [x, z] = edge(t, r); return [x, H + lift(x, z, r, t) - .012 * smoothstep(.85, .97, r), z]; }
    // quina redonda, parede e fundo
    const [x, z] = edge(t, .97), c = Math.cos(t), s = Math.sin(t), y0 = H + lift(x, z, .97, t) - .012, R = .075; if (a < 9) return [x + c * R * Math.sin(a), y0 - R * (1 - Math.cos(a)), z + s * R * Math.sin(a)];
    const o = a === 9 ? R * 1.05 : a === 10 ? R * .55 : 0, k = a === 11 ? .5 : 1; return [(x + c * o) * k, a === 9 ? .06 : 0, (z + s * o) * k];
  }, (i, j) => {
    const t = j / nv * 2 * PI, q = i - top.length + 1, r = q <= 0 ? top[i] : q > 6 ? 1 : .97 + q * .035, [x, z] = edge(t, r); return [x / TW + .5, 1 - (z / TD + .5)];
  }, p => [p[0], p[1] - .1, p[2]]);
}
/** Bife deitado, com marcas de grelha e a tira de gordura. */
export function makeSteak(v = 1): Food {
  const s = steakTex(), t = tri({ maps: s.maps, normal: s.normal, rough: [.42, .5, .95], coat: [.45, .3, 0], bump: [.4, .8, 1.1], freq: 4.5, glow: [.08, .06, .02] });
  return food('steak', group(mesh(share('bife', steakGeo), t.m)), [t], v);
}

// ---- feijão ----
const GOLD = PI * (3 - Math.sqrt(5));
/** Grão gordinho, deitado em x, com a curvinha do feijão. Só a parte de cima, que é a que aparece. */
const beanGeo = () => share('grao', () => {
  const g = new THREE.SphereGeometry(1, 11, 4, 0, 2 * PI, 0, 1.95), a = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), dz = .3 * (x * x - .4); a.setXYZ(i, x, y * .66, z * .74 + dz * .6); const nx = x - .3 * x * z, ny = y / .66, nz = z / .74, l = 1 / Math.hypot(nx, ny, nz); n.setXYZ(i, nx * l, ny * l, nz * l); }
  return g;
});
interface Bed { n: number; R: number; size: number; seed: number; y(x: number, z: number): number; tilt: number }
/** Grãos espalhados numa roda; as cópias dividem as matrizes. */
function beans(key: string, m: THREE.Material, b: Bed) {
  const s = memo('meals:inst' + key, () => {
    const o = new THREE.InstancedMesh(beanGeo(), m, b.n), r = rng(b.seed), M = new THREE.Matrix4(), q = new THREE.Quaternion(), u = new THREE.Quaternion(), v = new THREE.Vector3(), c = new THREE.Color(), P: [number, number][] = [], e = .03;
    for (let i = 0; i < b.n; i++) { const k = Math.sqrt((i + .5) / b.n) * b.R, t = i * GOLD; P.push([Math.cos(t) * k + (r() - .5) * b.size, Math.sin(t) * k + (r() - .5) * b.size]); }
    // afasta os que ficaram muito juntos: grão em cima de grão vira borrão
    for (let w = 0; w < 14; w++) for (let i = 0; i < b.n; i++) { for (let j = 0; j < i; j++) { const x = P[i][0] - P[j][0], z = P[i][1] - P[j][1], d = Math.hypot(x, z) || 1, g = b.size * 1.55 - d; if (g > 0) { const k = g / d * .3; P[i][0] += x * k; P[i][1] += z * k; P[j][0] -= x * k; P[j][1] -= z * k; } } const l = Math.hypot(...P[i]); if (l > b.R) { P[i][0] *= b.R / l; P[i][1] *= b.R / l; } }
    P.forEach(([x, z], i) => {
      v.set(-(b.y(x + e, z) - b.y(x - e, z)) / e / 2, 1, -(b.y(x, z + e) - b.y(x, z - e)) / e / 2).normalize(); q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); u.setFromEuler(new THREE.Euler((r() - .5) * b.tilt, r() * PI * 2, (r() - .5) * b.tilt, 'YXZ')); q.multiply(u);
      const k = b.size * (.9 + r() * .2); o.setMatrixAt(i, M.compose(new THREE.Vector3(x, b.y(x, z) + (r() - .5) * b.size * .3, z), q, new THREE.Vector3(k, k, k))); const l = .8 + r() * .3; o.setColorAt(i, c.setRGB(l, l * (.95 + r() * .05), l * (.92 + r() * .08)));
    });
    o.computeBoundingSphere(); return o;
  });
  const o = new THREE.InstancedMesh(s.geometry, m, 0); o.count = s.count; o.instanceMatrix = s.instanceMatrix; o.instanceColor = s.instanceColor; o.boundingSphere = s.boundingSphere; o.castShadow = false; o.receiveShadow = true; o.userData.noShadow = true; return o;
}
const round = (key: string, R: number, rings: number, seg: number, y: (x: number, z: number) => number) => share(key, () => sheet(rings, seg, (i, j) => { const a = j / seg * 2 * PI, x = Math.cos(a) * R * i / rings, z = -Math.sin(a) * R * i / rings; return [x, y(x, z), z]; }, (i, j) => { const a = j / seg * 2 * PI, k = i / rings * R; return [Math.cos(a) * k * 1.5, Math.sin(a) * k * 1.5]; }, () => [0, 1, 0]));
type Boil = TriOpt['boil'];
const beanTri = (boil?: Boil) => tri({ c: ['#b9764a', '#75432d', '#1f1512'], normal: rep(bumps.soft(), 1), rough: [.55, .5, .95], coat: [.15, .22, 0], bump: [.1, .06, .6], freq: 9, glow: [.08, .12, 0], boil });
const brothTri = (boil?: Boil) => tri({ c: ['#a9764c', '#9a6847', '#1a110e'], normal: rep(bumps.soft(), 1), rough: [.5, .56, 1], coat: [.2, .12, 0], bump: [.15, .22, 1], freq: 6, glow: [.1, .1, 0], boil, clear: !!boil });
const POTTERY = '#d6a044';
/** Tigela com feijão cru, seco. */
export function makeBeansRaw(): THREE.Group {
  const g = group(...makeRiceBowlRaw().children.slice(0, 2)), t = beanTri(), R = .5; (g.children[0] as THREE.Mesh).material = mat.ceramic(POTTERY); t.set(0);
  const y = (x: number, z: number) => .37 + .1 * (1 - (x * x + z * z) / R / R), dark = memo('meals:fundo', () => new THREE.MeshStandardMaterial({ color: '#6e4128', roughness: .9 }));
  g.add(mesh(round('cruBase', R, 4, 24, (x, z) => y(x, z) - .035), dark), beans('cru', t.m, { n: 60, R: .45, size: .082, seed: 4, y, tilt: .5 })); return g;
}
/** Feijão pronto na tigelinha: grãos inteiros num caldo cremoso e uma folha de louro. */
export function makeBeans(v = 1): Food {
  const g = group(...makeFood('rice').obj.children.slice(0, 2)), a = beanTri(), b = brothTri(), R = .6, l = tri({ c: ['#5f8a3c', '#5b7d38', '#2a241a'], normal: bumps.soft(), rough: [.6, .55, .9], coat: [.1, .15, 0], bump: [.2, .2, .4] }); (g.children[0] as THREE.Mesh).material = mat.ceramic(POTTERY);
  const y = (x: number, z: number) => .43 + .13 * Math.pow(Math.max(0, 1 - (x * x + z * z) / R / R), .8);
  const broth = mesh(round('caldo', R, 6, 32, y), b.m); g.add(broth, beans('pronto', a.m, { n: 46, R: .5, size: .104, seed: 8, y: (x, z) => y(x, z) - .032, tilt: .4 }));
  const leaf = mesh(share('louro', leafGeo), l.m, [.17, .585, -.12], [.1, .75, -.12]); leaf.userData.noShadow = true; g.add(leaf); return food('beans', g, [a, b, l], v);
}
function leafGeo(): Geo {
  const L = .21, f = (s: number) => sheet(8, 4, (i, j) => { const t = i / 8, k = j / 2 - 1, w = .085 * Math.pow(Math.sin(PI * clamp(t * .93 + .035, 0, 1)), .8); return [mix(-L, L, t), .02 * Math.sin(t * PI) + .022 * Math.abs(k) + (s < 0 ? -.008 : 0), k * w]; }, (i, j) => [i / 8, j / 4], () => [0, s, 0]);
  return mergeGeometries([f(1), f(-1), tube([[-L * 1.35, -.005, 0], [-L, .004, 0], [0, .026, 0], [L * .8, .014, 0]], t => .011 * (1.1 - t * .8), 8, 5)])!;
}
/** Feijão na panela: grão seco no fundo da água, a água escurece, os grãos incham e o caldo engrossa. */
export function makePotBeans(): { obj: THREE.Group; setDone(v: number): void; update(dt: number, t: number): void } {
  const boil = { uPh: { value: 0 }, uBoil: { value: 0 } }, a = beanTri(boil), b = brothTri(boil), pot = makePotRice(), w = (pot.obj.children[1] as THREE.Mesh).material as THREE.MeshStandardMaterial; pot.obj.children[0].visible = false; // só a água, a fervura e as bolhas do arroz
  const flat = () => 0, bed = beans('panela', a.m, { n: 74, R: .76, size: .112, seed: 12, y: flat, tilt: .35 }), broth = mesh(round('caldoPanela', .885, 7, 36, flat), b.m), blue = w.color.clone(), brown = new THREE.Color('#7d4c2e');
  broth.castShadow = false; broth.userData.noShadow = true; broth.renderOrder = 1; bed.frustumCulled = false; const obj = group(bed, broth, pot.obj);
  const setDone = (x: number) => {
    const v = clamp(x, 0, 2), k = smoothstep(.3, .78, v), hot = smoothstep(.03, .32, v) * (1 - smoothstep(1.1, 1.5, v) );
    a.set(v); b.set(v); boil.uBoil.value = hot * mix(1, .7, k); pot.setDone(.3 * hot); // a água do arroz sem ficar leitosa
    w.color.copy(blue).lerp(brown, smoothstep(0, .22, v)); w.opacity *= mix(1, .7, smoothstep(.06, .3, v)) * (1 - k); pot.obj.children[1].visible = k < 1;
    b.m.opacity = k; broth.visible = k > 0; broth.position.y = mix(.44, .49, k) - .05 * smoothstep(1, 2, v);
    bed.position.y = mix(.075, .462, smoothstep(.1, .75, v)) - .03 * smoothstep(1, 2, v); bed.scale.setScalar(mix(.9, 1.06, smoothstep(.1, .8, v)));
  };
  setDone(0); return { obj, setDone, update(dt, t) { pot.update(dt, t); boil.uPh.value += dt * (1.2 + boil.uBoil.value * 2.2); } };
}

// ---- milho ----
// grãos em fileiras: 12 em volta, 15 ao comprido. Os cortes caem entre dois grãos
const ROWS = 12, COLS = 15, CX0 = -.62, CX1 = .47, CY = .232, CUTCOL = [5, 8, 11], colX = (c: number) => mix(CX0, CX1, Math.pow(c / COLS, 1.12));
const cobR = (x: number) => .222 * Math.pow(1 - Math.pow(clamp((.0 - x) / (0 - CX0), 0, 1), 2.7), .52) * (1 - .08 * smoothstep(.1, CX1, x)) * Math.sqrt(1 - .75 * clamp((x - .33) / (CX1 - .33), 0, 1) ** 2.4);
const twist = (x: number) => .09 * Math.sin(x * 3.1 + 1);
const KU = [0, .22, .78], KV = [0, .2, .5, .8];
/** Uma tira da espiga, entre duas colunas de grãos. `raw0/raw1`: ponta cortada, com o grão aberto. */
function cob(c0: number, c1: number, cut0: boolean, cut1: boolean): Geo {
  const NU = KU.length, NV = KV.length, nu = (c1 - c0) * NU, nv = ROWS * NV, at = (i: number, j: number) => {
    const g = c0 + i / NU, c = Math.floor(g + 1e-6), iu = Math.round((g - c) * NU), row = Math.floor(j / NV), jv = j % NV, x = colX(c + KU[iu]), end = (i === 0 && cut0) || (i === nu && cut1);
    const a = (row + KV[jv]) / ROWS * 2 * PI + twist(x), R = cobR(x), hu = end ? .9 : iu ? 1 : .18, hv = jv === 0 ? (end ? .42 : 0) : jv === 2 ? 1 : .86, id = noise3((row % ROWS) * 3.7 + 9, Math.min(c, COLS - 1) * 5.3 + 4, 2), h = Math.min(R * .3, .052) * (.9 + id * .2) * hu * hv;
    return { x, a, r: Math.max(1e-4, R - .046 * Math.min(1, R / .15) + h), h: hu * hv, id };
  };
  const p = (i: number, j: number): V3 => { const k = at(i, j); return [k.x, CY + k.r * Math.sin(k.a), k.r * Math.cos(k.a)]; }, g = sheet(nu, nv, p, (i, j) => [i / NU, j / NV], q => [0, q[1] - CY, q[2]]);
  const col = new Float32Array((nu + 1) * (nv + 1) * 3), o = new THREE.Color(), lo = new THREE.Color('#f0ac1c'), hi = new THREE.Color('#ffd95e'), gap = new THREE.Color('#b56f10'); let n = 0;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const k = at(i, j); o.copy(lo).lerp(hi, clamp(k.id * 1.3 - .15 + smoothstep(-.35, -.62, k.x) * .3, 0, 1)); o.lerp(gap, (1 - k.h) * .85).toArray(col, n); n += 3; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return tidy(g);
}
/** Tampa do corte, com a beirada em gomos dos grãos. */
function cobCap(col: number, s: number): Geo {
  const nv = ROWS * KV.length, x = colX(col), R = cobR(x), tw = twist(x);
  const g = sheet(1, nv, (i, j) => { const jv = j % KV.length, row = Math.floor(j / KV.length), a = (row + KV[jv]) / ROWS * 2 * PI + tw, id = noise3((row % ROWS) * 3.7 + 9, Math.min(s > 0 ? col - 1 : col, COLS - 1) * 5.3 + 4, 2), r = i ? R - .046 + Math.min(R * .3, .052) * (.9 + id * .2) * .9 * (jv === 0 ? .42 : jv === 2 ? 1 : .86) : 0; return [x, CY + r * Math.sin(a), r * Math.cos(a)]; },
    (i, j) => { const jv = j % KV.length, a = (Math.floor(j / KV.length) + KV[jv]) / ROWS * 2 * PI, k = i ? (jv === 0 ? (R - .027) / (R + .004) : jv === 2 ? 1 : .975) : 0; return [.5 + Math.cos(a) * k * .5, .5 + Math.sin(a) * k * .5]; }, () => [s, 0, 0]);
  return tidy(g);
}
/** Corte do milho: sabugo claro no meio e um anel de grãos amarelos em volta. */
const cobTex = () => drawTex('meals:milho', 256, 256, (g, w) => {
  const R = w / 2, r = rng(3); g.fillStyle = '#d3931c'; g.fillRect(0, 0, w, w); g.translate(R, R); g.scale(R, -R);
  for (let i = 0; i < ROWS; i++) {
    const a = (i + .5) / ROWS * 2 * PI; g.save(); g.rotate(a); const f = g.createLinearGradient(.5, 0, 1, 0); f.addColorStop(0, '#ffeaa0'); f.addColorStop(.3, '#fdd049'); f.addColorStop(1, '#f3ae1c'); g.fillStyle = f;
    g.beginPath(); g.moveTo(.5, -.075); g.quadraticCurveTo(.75, -.17, .93, -.2); g.quadraticCurveTo(1.05, 0, .93, .2); g.quadraticCurveTo(.75, .17, .5, .075); g.closePath(); g.fill(); g.restore();
  }
  const disc = (k: number, c: string) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 96; i++) { const a = i / 96 * 2 * PI, q = k * (1 + .035 * Math.cos(a * ROWS + PI)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); };
  disc(.6, '#c99a4e'); disc(.56, '#f0dcae'); disc(.4, '#dcbc82'); disc(.36, '#fbf1d6');
  for (let i = 0; i < 60; i++) { const a = r() * 7, k = r() * .33; g.fillStyle = `rgba(214,184,128,${.2 + r() * .3})`; g.beginPath(); g.arc(Math.cos(a) * k, Math.sin(a) * k, .012 + r() * .012, 0, 7); g.fill(); }
});
/** Talo e palha verde, só do lado direito do último corte. */
function husk(): Geo {
  const l: Geo[] = [], r = rng(7), pale = new THREE.Color('#dfe3a4'), mid = new THREE.Color('#8fb24f'), deep = new THREE.Color('#5c8a34');
  const leaf = (a: number, w: number, P: (t: number) => [number, number]) => { // P: x e distância do eixo
    const nu = 10, nv = 4, g = sheet(nu, nv, (i, j) => { const t = i / nu, k = j / nv * 2 - 1, [x, q] = P(t), W = w * Math.pow(Math.sin(PI * clamp(.2 + t * .79, 0, 1)), .85), b = a + k * W / Math.max(.13, q), R = q + .012 * Math.cos(k * PI * 1.5) - Math.abs(k) * .012; return [x, Math.max(.012, CY + R * Math.sin(b)), R * Math.cos(b)]; }, (i, j) => [i / nu, j / nv], p => [0, p[1] - CY, p[2]]);
    const c = new Float32Array(g.attributes.position.count * 3), o = new THREE.Color(); let n = 0; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { o.copy(pale).lerp(mid, smoothstep(0, .35, i / nu)).lerp(deep, smoothstep(.45, 1, i / nu) * .8 + (j % 2 ? .0 : .22) + (r() - .5) * .08).toArray(c, n); n += 3; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); l.push(g);
  };
  // abraçando a espiga por baixo e pelos lados, e abertas para trás em leque
  for (const a of [-1.55, -.3, .75, 3.45, 2.3]) leaf(a, .17, t => [mix(.5, .16, t), .135 + .108 * smoothstep(0, .35, t)]);
  for (const [a, e, q] of [[.15, .9, .33], [1.15, .82, .26], [2.05, .86, .27], [2.95, .92, .34], [-.9, .8, .2]] as const) leaf(a, .1, t => [mix(.42, e, t), .105 + (q - .03) * Math.pow(t, .75) * (1 - .25 * t)]);
  const st = tube([[.44, CY, 0], [.56, CY, 0], [.66, CY - .01, 0], [.72, CY - .02, 0]], t => .075 - t * .02 + (t > .95 ? -.01 : 0), 5, 10), n = st.attributes.position.count, c = new Float32Array(n * 3), o = new THREE.Color(); for (let i = 0; i < n; i++) o.copy(pale).lerp(mid, .35).toArray(c, i * 3); st.setAttribute('color', new THREE.BufferAttribute(c, 3)); l.push(st);
  const tip = ball(.054, 8, 5).scale(.4, 1, 1).translate(.72, CY - .02, 0), m = tip.attributes.position.count, d = new Float32Array(m * 3); for (let i = 0; i < m; i++) pale.toArray(d, i * 3); tip.setAttribute('color', new THREE.BufferAttribute(d, 3)); l.push(tip);
  return tidy(mergeGeometries(l)!);
}
const cornMat = () => memo('meals:milhoM', () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, clearcoat: .3, clearcoatRoughness: .35, emissive: '#e08a00', emissiveIntensity: .1, normalMap: bumps.soft(), normalScale: new THREE.Vector2(.08, .08) }));
const huskMat = () => memo('meals:palhaM', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, side: THREE.DoubleSide, normalMap: bumps.soft(), normalScale: new THREE.Vector2(.2, .2) }));
/** Espiga inteira, deitada em x, com a palha à direita. */
export const makeCorn = (): Food => food('corn', group(mesh(share('espiga', () => cob(0, COLS, false, false)), cornMat()), mesh(share('palha', husk), huskMat())), [], 1);

interface Unit { g: [Geo, Geo, Geo?]; at: V3; to: V3; q: THREE.Quaternion }
function cornPlan(): { units: Unit[]; size: { top: number; half: number }[] } {
  const e = [0, ...CUTCOL, COLS], v = new THREE.Vector3(), b = new THREE.Box3();
  // três toquinhos de pé na frente, mostrando o sabugo, e a ponta com a palha atrás
  const pose: { x: number; z: number; face: V3; side: number; lift?: number }[] = [
    { x: -.42, z: .2, face: [-.25, .5, .85], side: 1 }, { x: -.02, z: .34, face: [-.1, 1, .34], side: 1 }, { x: .42, z: .22, face: [.16, 1, .34], side: 1 }, { x: .02, z: -.22, face: [-.72, .3, .62], side: -1 },
  ];
  const units = pose.map((o, i) => {
    const caps: Geo[] = []; if (i) caps.push(cobCap(e[i], -1)); if (i < 3) caps.push(cobCap(e[i + 1], 1));
    const g: Unit['g'] = [cob(e[i], e[i + 1], i > 0, i < 3), mergeGeometries(caps)!]; if (i === 3) g.push(husk());
    b.makeEmpty(); for (const k of g) { k!.computeBoundingBox(); b.union(k!.boundingBox!); } b.getCenter(v); const at: V3 = [v.x, v.y, v.z]; for (const k of g) { k!.translate(-v.x, -v.y, -v.z); k!.userData.shared = true; k!.computeBoundingSphere(); }
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(o.side, 0, 0), new THREE.Vector3(...o.face).normalize()); let low = 9; for (const k of g) { const p = k!.attributes.position; for (let j = 0; j < p.count; j++) low = Math.min(low, v.fromBufferAttribute(p, j).applyQuaternion(q).y); }
    return { g, at, to: [o.x, -low, o.z] as V3, q };
  });
  return { units, size: CUTCOL.map(c => { const r = cobR(colX(c)) + .005; return { top: CY + r, half: r }; }) };
}
/** Espiga na tábua: 3 cortes, 4 pedaços. `serve` põe os toquinhos de pé, com o sabugo à mostra. */
export function makeCutCorn(): Food {
  const { units: P, size } = memo('meals:cornPlan', cornPlan), cuts = CUTCOL.map(colX), gaps = [0, 0, 0], offs = [0, 0, 0, 0], one = new THREE.Quaternion(); let sv = 0;
  const inner = memo('meals:sabugoM', () => { const map = cobTex(); return new THREE.MeshPhysicalMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .1, roughness: .5, clearcoat: .15, normalMap: bumps.soft(), normalScale: new THREE.Vector2(.15, .15) }); }), look = [cornMat(), inner, huskMat()];
  const gs = P.map(u => group(...u.g.map((g, i) => mesh(g!, look[i])))), f = food('corn', group(...gs), [], 1);
  const apply = () => {
    let x = -(gaps[0] + gaps[1] + gaps[2]) / 2; for (let i = 0; i < 4; i++) { offs[i] = x; x += gaps[i] ?? 0; }
    for (let i = 0; i < 4; i++) { const u = P[i], k = smooth(clamp(sv * 1.5 - i / 8, 0, 1)); gs[i].position.set(mix(u.at[0] + offs[i], u.to[0], k), mix(u.at[1], u.to[1], k) + Math.sin(k * PI) * .3, mix(u.at[2], u.to[2], k)); gs[i].quaternion.slerpQuaternions(one, u.q, k); }
  };
  apply();
  const cut: CutParts = { cuts, setGaps(g) { for (let i = 0; i < 3; i++) gaps[i] = g[i] ?? 0; apply(); }, cutX: i => cuts[i] + offs[i] + gaps[i] / 2, cutSize: i => ({ ...size[i] }), serve(k) { sv = clamp(k, 0, 1); apply(); } };
  return Object.assign(f, { cut });
}
