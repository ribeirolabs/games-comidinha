import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from '../core/materials';
import { ball, lathe, paint, tube, wobble } from '../core/shapes';
import { bumps, colorTex, hex, memo, mixRGB, normalTex, rep, tileNoise } from '../core/textures';
import { clamp, fbm, group, mesh, mix, noise3, PI, rng, smoothstep } from '../core/util';
import { tidy } from './leve';
import { makeBeans, makeCorn, makeSteak } from './meals';
import type { CutParts, Food, FoodId, MealId } from './types';

/**
 * Comidas. Cru, no ponto e queimado saem de um material só, com três cores (ou três texturas)
 * misturadas no shader por `uDone`. O dourado e o queimado entram em manchas, como na frigideira.
 */
type RGB = [number, number, number];
type V3 = [number, number, number];
type Three<T> = [T, T, T];
type Geo = THREE.BufferGeometry;

// ---- material de três estados ----
interface Tri { m: THREE.MeshPhysicalMaterial; set(v: number): void }
interface TriOpt {
  c?: Three<string>; maps?: Three<THREE.Texture>; normal?: THREE.Texture;
  rough: Three<number>; coat: Three<number>; bump?: Three<number>;
  /** frequência das manchas ao assar */
  freq?: number;
  /** opacidade cru (centro, borda): some conforme cozinha */
  alpha?: [number, number];
  /** luz que atravessa a comida (carne, arroz): clareia a sombra */
  glow?: Three<number>;
  /** acima deste v da textura fica fosco (nadadeiras) */
  dull?: number;
  color?: string; vertexColors?: boolean; side?: THREE.Side;
  /** deslocamento em x de cada pedaço (atributo `pc`): o peixe cortado é uma malha só */
  slide?: { value: number[] };
}
/** Anda cada pedaço em x, na imagem e na sombra. */
function slideIn(s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string }, u: { value: number[] }) {
  s.uniforms.uO = u; s.vertexShader = 'attribute float pc; uniform float uO[5];\n' + s.vertexShader.replace('#include <project_vertex>', 'transformed.x += uO[int(pc + .5)];\n#include <project_vertex>');
}
const mix3 = (a: Three<number>, v: number) => v < 1 ? mix(a[0], a[1], v) : mix(a[1], a[2], v - 1);
function tri(o: TriOpt): Tri {
  const c = (o.c ?? ['#fff', '#fff', '#fff']).map(x => new THREE.Color(x)), uDone = { value: 0 }, uG = { value: 0 };
  const m = new THREE.MeshPhysicalMaterial({
    map: o.maps?.[0] ?? null, normalMap: o.normal ?? null, roughness: .5, clearcoat: .5, clearcoatRoughness: .22,
    vertexColors: !!o.vertexColors, side: o.side ?? THREE.FrontSide, transparent: !!o.alpha,
  });
  if (o.color) m.color.set(o.color);
  const key = `tri${o.maps ? 1 : 0}${o.alpha ? 1 : 0}${o.dull ?? 0}${o.slide ? 's' : ''}`;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uDone, uG, uC: { value: c }, uF: { value: o.freq ?? 5 } });
    if (o.maps) Object.assign(s.uniforms, { uM1: { value: o.maps[1] }, uM2: { value: o.maps[2] } });
    if (o.alpha) s.uniforms.uA = { value: new THREE.Vector2(...o.alpha) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTp = transformed;
        #ifdef USE_INSTANCING
          vTp = (instanceMatrix * vec4(transformed, 1.)).xyz;
        #endif`);
    if (o.slide) slideIn(s, o.slide);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vTp; uniform float uDone, uF, uG; uniform vec3 uC[3]; uniform vec2 uA; uniform sampler2D uM1, uM2;
        float th(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float tn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(th(i), th(i + vec3(1,0,0)), f.x), mix(th(i + vec3(0,1,0)), th(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(th(i + vec3(0,0,1)), th(i + vec3(1,0,1)), f.x), mix(th(i + vec3(0,1,1)), th(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `
        float tN = tn((vTp + 7.) * uF) * .65 + tn((vTp + 3.) * uF * 2.7) * .35;
        float tA = smoothstep(0., 1., clamp(uDone * 1.5 - tN * .5, 0., 1.)), tB = smoothstep(0., 1., clamp((uDone - 1.) * 1.5 - tN * .5, 0., 1.));
        vec3 t0 = uC[0], t1 = uC[1], t2 = uC[2];
        ${o.maps ? 't0 *= texture2D(map, vMapUv).rgb; t1 *= texture2D(uM1, vMapUv).rgb; t2 *= texture2D(uM2, vMapUv).rgb;' : ''}
        diffuseColor.rgb *= mix(mix(t0, t1, tA), t2, tB);
        ${o.alpha ? 'diffuseColor.a = mix(mix(uA.x, uA.y, smoothstep(.55, 1., vMapUv.y)), 1., tA);' : ''}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uG;');
    if (o.dull) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        if (vMapUv.y > ${o.dull}) {
#ifdef USE_CLEARCOAT
          material.clearcoat *= .12;
#endif
          material.roughness = max(material.roughness, .8); }`);
  };
  const b = o.bump ?? [.5, .5, .5];
  const set = (v: number) => {
    uDone.value = v; uG.value = o.glow ? mix3(o.glow, v) : 0; m.roughness = mix3(o.rough, v); m.clearcoat = Math.max(.01, mix3(o.coat, v)); m.normalScale.setScalar(mix3(b, v));
  };
  set(1); return { m, set };
}
/** Junta as peças num Food: setDone só mexe em uniforms, e só quando o valor muda. */
function food(id: FoodId, obj: THREE.Group, tris: Tri[], done: number, extra?: (v: number) => void): Food {
  const f: Food = { obj, id, done: -1, setDone(v) { v = clamp(v, 0, 2); if (v === f.done) return; f.done = v; for (const t of tris) t.set(v); extra?.(v); } };
  f.setDone(done); return f;
}

// ---- geometria ----
/** Superfície paramétrica com normal contínua, mesmo quando é feita em pedaços. s=-1 vira o lado de fora. */
function grid(us: number[], nv: number, f: (u: number, v: number) => V3, uv: (u: number, v: number) => [number, number], s = 1): Geo {
  const p: number[] = [], n: number[] = [], t: number[] = [], ix: number[] = [], e = 1e-3, W = nv + 1;
  for (const u of us) for (let j = 0; j <= nv; j++) {
    const v = j / nv; p.push(...f(u, v)); t.push(...uv(u, v));
    const a = f(u + e, v), b = f(u - e, v), c = f(u, v + e), d = f(u, v - e), x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2], X = c[0] - d[0], Y = c[1] - d[1], Z = c[2] - d[2];
    const q = [y * Z - z * Y, z * X - x * Z, x * Y - y * X], l = s / (Math.hypot(q[0], q[1], q[2]) || 1); n.push(q[0] * l, q[1] * l, q[2] * l);
  }
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < nv; j++) { const a = i * W + j, b = a + W; if (s > 0) ix.push(a, b, a + 1, b, b + 1, a + 1); else ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix); return g;
}
const steps = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));
const share = <T extends Geo>(key: string, f: () => T): T => memo('foods:' + key, () => { const g = tidy(f()); g.userData.shared = true; return g; });
const merge = (l: Geo[]) => mergeGeometries(l.map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; }))!;
/** Curva suave por pontos [x, y], passando por todos. */
function curve(pts: [number, number][]) {
  const m = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); });
  return (x: number) => {
    x = clamp(x, pts[0][0], pts[pts.length - 1][0]); let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = x1 - x0, t = (x - x0) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * m[i + 1];
  };
}
/** Ruído em tabela, que repete: textura grande sem travar o tablet. */
function N(u: number, v: number) {
  const S = 256, t = memo('foods:noise', () => { const a = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) a[y * S + x] = tileNoise(x / S, y / S, 8, 5, 4); return a; });
  u = (u - Math.floor(u)) * S; v = (v - Math.floor(v)) * S; const x = Math.floor(u), y = Math.floor(v), a = u - x, b = v - y, X = (x + 1) % S, Y = (y + 1) % S;
  return clamp((mix(mix(t[(y % S) * S + x % S], t[(y % S) * S + X], a), mix(t[Y * S + x % S], t[Y * S + X], a), b) - .5) * 1.7 + .5, 0, 1);
}
const line = (d: number, w: number) => 1 - smoothstep(w * .4, w, Math.abs(d));

// ---- peixe ----
const CUTS = [-.42, -.12, .18, .48], END = .88, LEN = 2.34;
// guardo o quadrado da medida: assim o focinho sai redondo
const HZ2 = curve([[-1, 0], [-.9, .058], [-.72, .128], [-.45, .2], [-.18, .222], [.1, .19], [.4, .098], [.65, .032], [.76, .0125], [.83, .0045], [END, .0001]]);
const TH2 = curve([[-1, 0], [-.9, .075], [-.72, .17], [-.45, .28], [-.2, .32], [.1, .27], [.4, .15], [.65, .058], [.76, .025], [.83, .01], [END, .0001]]);
const hz = (x: number) => Math.sqrt(Math.max(1e-7, HZ2(x))), th = (x: number) => Math.sqrt(Math.max(1e-7, TH2(x)));
const LOW = .36; // parte da espessura abaixo da linha do meio
/** a: 0 = barriga apoiada, .25 = dorso (-z), .5 = lado de cima, .75 = barriga (+z) */
function skin(x: number, a: number): V3 {
  const f = (a - .25) * 2 * PI, s = Math.sin(f), T = th(x);
  return [x, T * LOW + (s < 0 ? T * LOW : T * (1 - LOW)) * s, -hz(x) * Math.cos(f)];
}
const topY = (x: number, z: number) => { const q = clamp(z / hz(x), -1, 1), T = th(x); return T * LOW + T * (1 - LOW) * Math.sqrt(1 - q * q); };
const BODY_V = .78, U = (x: number) => (x + 1) / LEN;
/** x da borda da guelra em cada altura do corpo */
const gill = (z: number) => -.5 - .55 * (z - .02) ** 2;
/** Escamas: devolve [0..1 dentro da escama, sorteio da escama, borda 0..1]. */
function scale(x: number, a: number): [number, number, number] {
  const px = x / .068, py = a * 30, c0 = Math.round(px);
  for (let k = -1; k <= 1; k++) {
    const cx = c0 + k, o = (cx & 1) * .5, cy = Math.round(py - o) + o, d = Math.hypot(px - cx, (py - cy) * 1.45);
    if (px > cx - .7 && d < 1.02) return [d / 1.02, noise3(cx * 3.1 + .5, cy * 5.3 + .5, 2), smoothstep(.72, 1, d / 1.02)];
  }
  return [1, .5, 1];
}
const C = (...c: string[]) => c.map(hex);
function fishTex() {
  const fin = (u: number, v: number) => { const w = (v - .8) / .2; return { w, ray: .5 + .5 * Math.cos(u * 2 * PI * 44), n: N(u * 3, v * 3) }; };
  const info = (u: number, v: number) => {
    const x = u * LEN - 1, a = v / BODY_V, z = -hz(x) * Math.cos((a - .25) * 2 * PI), rel = z / hz(x); // -1 dorso, 1 barriga
    const up = Math.sin((a - .25) * 2 * PI), g = x - gill(z), body = smoothstep(0, .05, g);
    return { x, a, z, rel, up, g, body, n: N(u * 2, v * 1.5), f: N(u * 7, v * 5) };
  };
  const [rB, rM, rW, rP, rL] = C('#bf4a38', '#e67f66', '#f6d6c8', '#e9705f', '#fff1ea');
  const [cB, cM, cW, cD, cX] = C('#a85716', '#d4852a', '#eebb66', '#7a3c10', '#4a200a');
  const [bB, bM, bG, bK] = C('#241d1b', '#3b2e29', '#75655a', '#0c0a0a');
  const tex = (key: string, body: (i: ReturnType<typeof info>) => RGB, finC: (i: ReturnType<typeof fin>) => RGB) =>
    colorTex('foods:' + key, 1024, 512, (u, v) => { v = 1 - v; return v > BODY_V + .01 ? finC(fin(u, v)) : body(info(u, v)); });
  return memo('foods:fishTex', () => ({
    maps: [
      tex('peixeCru', i => {
        const k = i.rel + (i.n - .5) * .35; let c = mixRGB(rB, rM, smoothstep(-.95, -.15, k)); c = mixRGB(c, rW, smoothstep(.05, .9, k));
        const [d, id, e] = scale(i.x, i.a), s = i.body * smoothstep(.95, .7, i.x);
        c = mixRGB(c, mixRGB(rB, c, .45), e * s * .6); c = mixRGB(c, rL, (1 - d) * s * (.1 + id * .3));
        c = mixRGB(c, rB, line(i.g, .03) * .75 * smoothstep(.95, .6, Math.abs(i.rel)));
        return mixRGB(c, rP, (1 - smoothstep(.02, .11, Math.hypot(i.x + .63, i.z - .255))) * .8); // bochecha
      }, i => mixRGB(mixRGB(rM, rB, i.ray * .75), mixRGB(rW, rP, i.ray), smoothstep(.55, 1, i.w) * .7)),
      tex('peixePonto', i => {
        const k = i.rel + (i.n - .5) * .7; let c = mixRGB(cB, cM, smoothstep(-1, -.25, k)); c = mixRGB(c, cW, smoothstep(-.05, .85, k) * .85);
        const [, id, e] = scale(i.x, i.a), s = i.body * smoothstep(.95, .7, i.x);
        c = mixRGB(c, cB, e * s * .5); c = mixRGB(c, cW, (id - .5) * s * .4);
        c = mixRGB(c, cD, smoothstep(.6, .95, i.f) * .5);
        c = mixRGB(c, cD, line(i.g, .032) * .75 * smoothstep(.95, .6, Math.abs(i.rel)));
        // marcas de grelha, só no lado de cima
        const q = i.x - i.z * .42 + (i.f - .5) * .025; let m = 0; for (const b of [-.27, .03, .33, .6]) m = Math.max(m, line(q - b, .052));
        c = mixRGB(c, cX, m * smoothstep(.12, .5, i.up) * smoothstep(-.02, .06, i.g) * (.7 + i.n * .3));
        return mixRGB(c, hex('#d8692c'), (1 - smoothstep(.02, .11, Math.hypot(i.x + .63, i.z - .255))) * .55);
      }, i => mixRGB(mixRGB(cM, cB, i.ray * .8), cX, smoothstep(.45, 1, i.w + (i.n - .5) * .5) * .75)),
      tex('peixeQueimado', i => {
        let c = mixRGB(bB, bM, smoothstep(.25, .8, i.n)); const [, id, e] = scale(i.x, i.a), s = i.body;
        c = mixRGB(c, bK, e * s * .7); c = mixRGB(c, bG, smoothstep(.62, .95, i.f) * .55 + (id > .8 ? .2 * s : 0));
        return mixRGB(c, bK, line(i.g, .035) * .9);
      }, i => mixRGB(mixRGB(bM, bB, i.ray), bK, i.w * .6)),
    ] as Three<THREE.Texture>,
    normal: normalTex('foods:peixe', 1024, 512, 3.2, (u, v) => {
      v = 1 - v; if (v > BODY_V + .01) return fin(u, v).ray * .5 + .3;
      const i = info(u, v), [d] = scale(i.x, i.a), s = i.body * smoothstep(.95, .7, i.x);
      return .4 + (d * .62 + 0) * s * .55 + i.f * .16 - line(i.g - .012, .03) * .5 + smoothstep(.02, -.06, i.g) * .3;
    }),
  }));
}
/** Carne do corte: salmão cru com listras, branca em lascas no ponto, tostada por fora. */
function meatTex() {
  const P = C('#e5694a', '#f59a7c', '#ffe3d3', '#fff6ea', '#c9583f'), K = C('#f6dcae', '#ffefcf', '#e2b472', '#c07a2c', '#8a4a16'), Q = C('#3a2a22', '#5a4132', '#1c1614', '#0e0b0b', '#120e0d');
  const at = (u: number, v: number) => {
    const x = u * 2 - 1, y = v * 2 - 1, r = Math.hypot(x, y), n = N(u * .9, v * .9), sp = Math.hypot(x * 1.2, (y + .02) * .75);
    const q = r * 2.9 - Math.abs(Math.sin(Math.atan2(y, x) * 2)) * .7 + n * .45, w = Math.abs(q - Math.round(q));
    return { r, n, sp, w: 1 - smoothstep(.02, .24, w), mid: line(y, .06) * smoothstep(1, .7, r) };
  };
  const make = (key: string, c: RGB[], spine: RGB, edge: number) => colorTex('foods:carne' + key, 256, 256, (u, v) => {
    const i = at(u, v); let k = mixRGB(c[0], c[1], i.n); k = mixRGB(k, c[2], Math.max(i.w * .8, i.mid * .6) * smoothstep(.12, .3, i.sp));
    k = mixRGB(k, c[3], 0); k = mixRGB(k, c[4], smoothstep(edge, edge + .07, i.r));
    k = mixRGB(k, spine, 1 - smoothstep(.15, .18, i.sp)); return mixRGB(k, c[4], (1 - smoothstep(.05, .08, i.sp)) * .7);
  });
  return memo('foods:meatTex', () => ({
    maps: [make('Crua', P, hex('#fff4e6'), .93), make('Ponto', K, hex('#fff8ea'), .87), make('Queimada', Q, hex('#6b5a4c'), .78)] as Three<THREE.Texture>,
    normal: normalTex('foods:carne', 256, 256, 2, (u, v) => { const i = at(u, v); return i.n * .4 - i.w * .5; }),
  }));
}
/** Nadadeira: folha fina de dois lados. f(a: raiz→ponta, b: 0..1 ao longo) */
function finGeo(us: number[], na: number, f: (b: number, a: number) => V3, thick: number, u0: number, u1: number, close = true): Geo {
  const uv = (b: number, a: number): [number, number] => [mix(u0, u1, b), .82 + clamp(a, 0, 1) * .17];
  const side = (k: number) => (b: number, a: number): V3 => { const p = f(b, a); return [p[0], p[1] + k * thick * (1 - a * .75) * (close ? Math.sqrt(Math.max(0, 1 - (b * 2 - 1) ** 6)) : 1), p[2]]; };
  const g = [grid(us, na, side(1), uv, 1), grid(us, na, side(-1), uv, -1)];
  // acerta o lado de fora: a folha de cima precisa olhar para +y
  const up = (h: Geo) => { let s = 0; const n = h.attributes.normal; for (let i = 0; i < n.count; i++) s += n.getY(i); return s; };
  if (up(g[0]) < 0) return merge([grid(us, na, side(1), uv, -1), grid(us, na, side(-1), uv, 1)]);
  return merge(g);
}
const DORSAL = curve([[-.44, 0], [-.36, .075], [-.2, .125], [.05, .1], [.28, .085], [.4, .06], [.47, 0]]);
const RING = 34; // voltas do corpo: pele e carne usam a mesma, para encaixar
function fishSkin(i: number): Geo {
  const e = [-1, ...CUTS, END], [a, b] = [e[i], e[i + 1]], X = (u: number) => u * u - 1, n = [14, 5, 5, 5, 8][i], l: Geo[] = [];
  l.push(grid(steps(Math.sqrt(a + 1), Math.sqrt(b + 1), n), RING, (u, v) => skin(X(u), v), (u, v) => [U(X(u)), v * BODY_V], -1));
  // dorsal, repartida pelos mesmos cortes
  if (i > 0 && i < 4) l.push(finGeo(steps(a, Math.min(b, .47), 11), 3, (x, k) => {
    const h = DORSAL(x) * (.86 + .14 * Math.abs(Math.cos((x + .44) * 26))); return [x + k * k * h * .5, th(x) * LOW + .02 + (.04 + h * .62) * k + .03 * k * k, -hz(x) * .97 + .03 - k * (h + .03)];
  }, .014, U(0), U(LEN), false));
  const small = (x0: number, x1: number, len: number) => finGeo(steps(0, 1, 8), 3, (t, k) => {
    const w = Math.pow(Math.sin(PI * clamp(t * .86 + .1, 0, 1)), .7), x = mix(x0, x1, t); return [x + k * .1 * (1 - t * .6), th(x) * LOW - .03 * k, hz(x) - .05 + k * (.05 + len * w)];
  }, .017, .1, .24);
  if (i === 2) l.push(small(-.1, .06, .12));
  if (i === 3) l.push(small(.22, .36, .1));
  if (i === 1) l.push(finGeo(steps(0, 1, 11), 5, (t, k0) => { // peitoral, deitada sobre o corpo
    const k = .1 + k0 * .9;
    const s = t * 2 - 1, r = (.255 - .07 * Math.abs(s) ** 2.5), q = s * .62 + .22, x = -.395 + Math.cos(q) * r * k, z = .15 + Math.sin(q) * r * k * 1.15;
    return [x, topY(x, z) - .012 + .07 * Math.sin(k * PI * .55), z];
  }, .014, .3, .47));
  if (i === 4) l.push(finGeo(steps(0, 1, 22), 5, (t, k) => { // cauda em leque, com um recorte no meio
    const s = t * 2 - 1, L = .39 + .17 * Math.abs(s) ** 1.6 - .05 * Math.abs(s) ** 8, z = s * (.03 + .355 * Math.pow(k, .72));
    return [.72 + k * (L + .04) * (1 - .1 * Math.abs(s)), th(.76) * LOW + .04 * (1 - k) + .05 * k * k + .018 * Math.sin(s * 7) * k, z];
  }, .04, .5, .84));
  if (i === 0) { // pálpebra: um anel de pele em volta do olho
    const t = new THREE.TorusGeometry(.128, .02, 7, 26).applyMatrix4(eyeM()), q = t.attributes.uv; for (let k = 0; k < q.count; k++) q.setXY(k, U(-.85), .56 * BODY_V); l.push(t);
  }
  return merge(l);
}
const EYE: [number, number] = [-.7, .05];
function eyeM() {
  const [x, z] = EYE, e = .02, y = topY(x, z), n = new THREE.Vector3(-(topY(x + e, z) - y) / e * .8, 1, -(topY(x, z + e) - y) / e * .7 + .32).normalize();
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y - .03, z), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n), new THREE.Vector3(1, 1, 1));
}
const solid = (g: Geo, c: string) => paint(g, (_x, _y, _z, _n, o) => { o.set(c); });
function fishEye(): Geo {
  const m = eyeM(), dir = new THREE.Vector3(.0, .82, .57).normalize(), c = new THREE.Vector3().setFromMatrixPosition(m);
  const on = (g: Geo, d: THREE.Vector3, k: number) => g.translate(c.x + d.x * k, c.y + d.y * k, c.z + d.z * k), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  return merge([
    on(solid(ball(.128, 24, 12), '#fffaf0'), dir, 0),
    on(solid(ball(.09, 20, 8).scale(1, .5, 1).applyQuaternion(q), '#241a1c'), dir, .092),
    on(solid(ball(.03, 10, 6), '#ffffff'), new THREE.Vector3(-.27, .86, .4), .134),
    on(solid(ball(.014, 6, 4), '#ffffff'), new THREE.Vector3(.27, .72, .66), .138),
  ]);
}
/** Sorriso acompanhando a curva do focinho. */
const fishMouth = () => tube([[-.955, .1], [-.925, .16], [-.87, .215], [-.8, .24], [-.735, .215]].map(([x, z]) => [x, topY(x, z) + .001, z]), t => .0125 * (.55 + .45 * Math.sin(PI * clamp(t, .05, .95))), 14, 6);
function fishMeat(i: number): Geo {
  const l: Geo[] = [];
  for (const [x, s] of [[i > 0 ? CUTS[i - 1] : NaN, 1], [i < 4 ? CUTS[i] : NaN, -1]]) if (!isNaN(x)) {
    const T = th(x), mid = T * LOW;
    const g = grid([0, 1], RING, (r, a) => { const p = skin(x, a); return [x + s * .002, mid + (p[1] - mid) * r * .998, p[2] * r * .998]; }, (r, a) => { const f = (a - .25) * 2 * PI; return [.5 - Math.cos(f) * r * .5, .5 + Math.sin(f) * r * .5]; }, s);
    const n = g.attributes.normal; let sum = 0; for (let k = 0; k < n.count; k++) sum += n.getX(k);
    if (sum * s > 0) { const ix = g.index!; for (let k = 0; k < ix.count; k += 3) { const t = ix.getX(k); ix.setX(k, ix.getX(k + 1)); ix.setX(k + 1, t); } }
    for (let k = 0; k < n.count; k++) n.setXYZ(k, -s, 0, 0);
    l.push(g);
  }
  return merge(l);
}
function makeFish(done: number): Food {
  const s = fishTex(), m = meatTex(), obj = new THREE.Group(), slide = { value: [0, 0, 0, 0, 0] };
  const pele = tri({ maps: s.maps, normal: s.normal, rough: [.4, .52, .95], coat: [.8, .3, 0], bump: [.5, .75, 1.1], freq: 4.5, dull: .8, slide });
  const carne = tri({ maps: m.maps, normal: m.normal, rough: [.42, .68, .95], coat: [.45, .06, 0], bump: [.35, .8, .8], freq: 6, glow: [.42, .6, .04], slide });
  const olho = tri({ c: ['#ffffff', '#fff3dc', '#cdbfb2'], rough: [.25, .3, .5], coat: [1, .9, .3], vertexColors: true });
  const boca = tri({ c: ['#7a2c22', '#4a200e', '#8a7468'], rough: [.6, .6, .8], coat: [.1, .1, 0] });
  // cinco pedaços numa malha só; cada vértice sabe de qual pedaço é
  const all = (key: string, f: (i: number) => Geo) => share(key, () => { const g = mergeGeometries([0, 1, 2, 3, 4].map(i => { const q = f(i); q.setAttribute('pc', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(i), 1)); return q; }))!; g.computeBoundingSphere(); g.boundingSphere!.radius += .5; return g; });
  const body = mesh(all('pele', fishSkin), pele.m), eye = mesh(share('olho', fishEye), olho.m), mouth = mesh(share('boca', fishMouth), boca.m), flesh = mesh(all('carne', fishMeat), carne.m); obj.add(body, flesh, eye, mouth);
  for (const o of [eye, mouth]) { o.castShadow = false; o.userData.noShadow = true; }
  body.customDepthMaterial = new THREE.MeshDepthMaterial(); body.customDepthMaterial.customProgramCacheKey = () => 'peixe'; body.customDepthMaterial.onBeforeCompile = s => slideIn(s, slide); flesh.customDepthMaterial = body.customDepthMaterial;
  const gaps = [0, 0, 0, 0];
  const fish: CutParts = {
    cuts: [...CUTS],
    setGaps(g) { let x = 0; for (let i = 0; i < 4; i++) { gaps[i] = g[i] ?? 0; x -= gaps[i] / 2; } for (let i = 0; i < 5; i++) { slide.value[i] = x; x += gaps[i] ?? 0; } eye.position.x = mouth.position.x = slide.value[0]; },
    cutX: i => CUTS[i] + slide.value[i] + gaps[i] / 2,
    cutSize: i => ({ top: th(CUTS[i]), half: hz(CUTS[i]) }),
  };
  return Object.assign(food('fish', obj, [pele, carne, olho, boca], done), { cut: fish });
}

// ---- grãos de arroz ----
/** Grão deitado em x: só a parte de cima (oito triângulos), que é a que aparece. As normais da borda olham um pouco para cima, senão ela escurece. */
const grainGeo = () => share('grao', () => {
  const p = [.5, .84, 0, -.5, .84, 0]; for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI; p.push(Math.cos(a) * 1.04, -.3, Math.sin(a) * 1.12); }
  const g = new THREE.BufferGeometry(), n = new THREE.Float32BufferAttribute(p.map((v, i) => i % 3 === 1 && v < 0 ? .05 : v), 3); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', n); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.flatMap((v, i) => i % 3 === 0 ? [v * .5 + .5] : i % 3 === 2 ? [v * .5 + .5] : []), 2)); g.normalizeNormals();
  g.setIndex([0, 3, 2, 0, 2, 7, 0, 1, 4, 0, 4, 3, 1, 5, 4, 1, 6, 5, 1, 0, 7, 1, 7, 6]); return g;
});
/** Malha instanciada pronta: as cópias dividem as matrizes e as cores, só o material é de cada uma. */
function scatter(key: string, m: THREE.Material, make: () => THREE.InstancedMesh) {
  const s = memo('foods:inst' + key, make), o = new THREE.InstancedMesh(s.geometry, m, 0); o.count = s.count; o.instanceMatrix = s.instanceMatrix; o.instanceColor = s.instanceColor; o.boundingSphere = s.boundingSphere;
  o.castShadow = false; o.receiveShadow = true; o.userData.noShadow = true; return o;
}
/** Espalha grãos: at(i) dá o ponto e a normal; o grão deita sobre a superfície. */
const grains = (n: number, size: number, m: THREE.Material, seed: number, at: (i: number, r: () => number) => { p: V3; n: V3 }) => scatter('grao' + seed, m, () => {
  const o = new THREE.InstancedMesh(grainGeo(), m, n), r = rng(seed), M = new THREE.Matrix4(), q = new THREE.Quaternion(), t = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = at(i, r); v.set(...a.n).normalize(); q.setFromUnitVectors(up, v);
    t.setFromEuler(new THREE.Euler((r() - .5) * .6, r() * PI * 2, (r() - .5) * 1.1)); q.multiply(t); const k = size * (.85 + r() * .3);
    M.compose(new THREE.Vector3(...a.p), q, new THREE.Vector3(k, k * .42, k * .42)); o.setMatrixAt(i, M);
    const b = .86 + r() * .14; o.setColorAt(i, c.setRGB(b, b * (.985 + r() * .015), b * (.95 + r() * .05)));
  }
  o.computeBoundingSphere(); return o;
});
const GOLD = PI * (3 - Math.sqrt(5));
const riceTri = (): Tri => tri({ c: ['#e6dcc3', '#fffcf5', '#3a271d'], normal: rep(bumps.fine(), 2), rough: [.4, .55, .95], coat: [.3, .12, 0], bump: [.1, .15, .5], freq: 5, glow: [.03, .2, 0] });
const riceBase = (): Tri => tri({ c: ['#d8cdb2', '#f6ecd9', '#1f1612'], normal: rep(bumps.fine(), 2), rough: [.7, .8, 1], coat: [0, 0, 0], freq: 5, glow: [.03, .24, 0] });
/** Tigela de cerâmica com pé, parede com espessura e beiço claro sem esmalte. */
function bowl(r: number, h: number, color: string, rim: string) {
  const g = group();
  const p = [[0, .03], [r * .46, .03], [r * .47, 0], [r * .54, 0], [r * .55, .05], [r * .74, h * .22], [r * .91, h * .5], [r * .98, h * .8], [r, h - .035]];
  const q = [[r, h - .036], [r * 1.006, h - .014], [r * .985, h], [r * .95, h - .006], [r * .925, h - .04], [r * .89, h * .75], [r * .8, h * .42], [r * .5, h * .16], [0, h * .13]];
  const bump = (k: Geo) => wobble(k, .008, 2.4, 3);
  const inner = mesh(share(`tigB${r}`, () => bump(lathe(q, 44))), mat.ceramic(rim)); inner.castShadow = false; inner.userData.noShadow = true;
  g.add(mesh(share(`tigA${r}`, () => bump(lathe(p, 44))), mat.ceramic(color)), inner); return g;
}
function makeRice(done: number): Food {
  const a = riceTri(), b = riceBase(), g = bowl(.66, .5, '#4f8f86', '#efe4d2'), R = .585, H = .42, Y = .42;
  const lump = (x: number, z: number) => (fbm(x * 3.2 + 9, z * 3.2 + 4, 1, 2) - .5) * .12;
  const y = (x: number, z: number) => { const k = Math.min(1, Math.hypot(x, z) / R); return Y + H * Math.pow(1 - k ** 2.3, .62) + lump(x, z) * (1 - k ** 4); };
  g.add(mesh(share('monte', () => grid(steps(0, 1, 9), 26, (r, v) => { const q = Math.min(r, .9999), x = R * q * Math.cos(v * 2 * PI), z = -R * q * Math.sin(v * 2 * PI); return [x, y(x, z) - .012, z]; }, (r, v) => [v * 4, r * 2], 1)), b.m));
  const n = 1120;
  g.add(grains(n, .04, a.m, 7, i => {
    const k = Math.pow((i + .5) / n, .58) * .985 * R, t = i * GOLD, x = Math.cos(t) * k, z = Math.sin(t) * k, e = .02;
    return { p: [x, y(x, z), z], n: [clamp(-(y(x + e, z) - y(x - e, z)) / e / 2, -3, 3), 1, clamp(-(y(x, z + e) - y(x, z - e)) / e / 2, -3, 3)] };
  }));
  return food('rice', g, [a, b], done);
}
/** Tigela com arroz cru, antes de ir para a panela. */
export function makeRiceBowlRaw(): THREE.Group {
  const a = riceTri(), b = riceBase(), g = bowl(.55, .46, '#c98a5a', '#f0e4cf'), R = .5; a.set(0); b.set(0);
  const y = (x: number, z: number) => .36 + .1 * (1 - (x * x + z * z) / R / R) + (fbm(x * 4 + 3, z * 4, 2, 2) - .5) * .06;
  g.add(mesh(share('cruBase', () => grid(steps(0, 1, 5), 22, (r, v) => { const x = R * r * Math.cos(v * 2 * PI), z = -R * r * Math.sin(v * 2 * PI); return [x, y(x, z) - .01, z]; }, (r, v) => [v * 3, r], 1)), b.m));
  const n = 760; g.add(grains(n, .036, a.m, 21, i => { const k = Math.sqrt((i + .5) / n) * R * .97, t = i * GOLD, x = Math.cos(t) * k, z = Math.sin(t) * k; return { p: [x, y(x, z), z], n: [0, 1, 0] }; }));
  return g;
}
/** Arroz dentro da panela: a água some, os grãos incham e sobem, e depois queimam. */
export function makePotRice(): { obj: THREE.Group; setDone(v: number): void } {
  const a = riceTri(), b = riceBase(), obj = new THREE.Group(), rice = new THREE.Group(), R = .84;
  const y = (x: number, z: number) => .57 + .035 * (1 - (x * x + z * z) / R / R) + (fbm(x * 3 + 7, z * 3 + 2, 3, 2) - .5) * .11;
  rice.add(mesh(share('panBase', () => grid(steps(0, 1, 6), 28, (r, v) => { const x = R * r * Math.cos(v * 2 * PI), z = -R * r * Math.sin(v * 2 * PI); return [x, y(x, z) - .014, z]; }, (r, v) => [v * 5, r * 2], 1)), b.m));
  const n = 680; rice.add(grains(n, .06, a.m, 33, i => { const k = Math.sqrt((i + .5) / n) * R * .965, t = i * GOLD, x = Math.cos(t) * k, z = Math.sin(t) * k; return { p: [x, y(x, z), z], n: [0, 1, 0] }; }));
  const agua = new THREE.MeshPhysicalMaterial({ color: '#b9d3cd', roughness: .06, transparent: true, opacity: .5, normalMap: rep(bumps.soft(), 1), normalScale: new THREE.Vector2(.25, .25), depthWrite: false });
  const w = mesh(share('agua', () => new THREE.CircleGeometry(R, 40).rotateX(-PI / 2)), agua, [0, .6, 0]); w.castShadow = false; w.renderOrder = 2; w.userData.noShadow = true;
  // bolhas de fervura na beirada
  const bol = new THREE.InstancedMesh(share('bolha', () => new THREE.SphereGeometry(1, 8, 3, 0, PI * 2, 0, PI / 2)), new THREE.MeshPhysicalMaterial({ color: '#f4faf6', roughness: .1, transparent: true, opacity: .5, depthWrite: false }), 34), r = rng(5), M = new THREE.Matrix4();
  for (let i = 0; i < 34; i++) { const t = r() * PI * 2, k = R * (i < 22 ? .9 + r() * .06 : r() * .85), s = .02 + r() * .035; bol.setMatrixAt(i, M.makeScale(s, s * .8, s).setPosition(Math.cos(t) * k, .6, Math.sin(t) * k)); }
  bol.renderOrder = 3; bol.userData.noShadow = true; obj.add(rice, w, bol);
  let last = -1;
  const setDone = (v: number) => {
    v = clamp(v, 0, 2); if (v === last) return; last = v; a.set(v); b.set(v); const k = smoothstep(.35, .95, v);
    rice.position.y = mix(-.05, .015, k); agua.opacity = .5 * (1 - k); w.visible = bol.visible = k < .99; (bol.material as THREE.MeshPhysicalMaterial).opacity = .55 * smoothstep(0, .25, v) * (1 - k);
  };
  setDone(0); return { obj, setDone };
}

// ---- ovo ----
const eggR = (t: number) => .665 * (1 + .1 * Math.sin(2 * t + 1) + .075 * Math.sin(3 * t + .4) + .04 * Math.sin(5 * t + 2) + .018 * Math.sin(11 * t));
function makeEgg(done: number): Food {
  const [wC, wS, wG, wB] = C('#fffaf0', '#efe4d0', '#c98634', '#7a4214'), [k0, k1, k2] = C('#4a3226', '#2a1c17', '#110d0c');
  // u = ângulo, v = raio
  const maps = memo('foods:ovoTex', () => [
    colorTex('foods:ovoCru', 256, 128, (u, v) => { const k = N(u, v * .5); return mixRGB(hex('#e9e6c8'), hex('#f7f6e6'), k); }),
    colorTex('foods:ovoPonto', 1024, 256, (u, v) => {
      v = 1 - v; const n = N(u * 3, v * .9), f = N(u * 9, v * 2), e = v + (n - .5) * .16;
      let c = mixRGB(wC, wS, smoothstep(.45, .85, n) * .7); c = mixRGB(c, wG, smoothstep(.84, .94, e) * .95); c = mixRGB(c, wB, smoothstep(.93, 1.02, e + (f - .5) * .1) * .85);
      return mixRGB(c, wG, smoothstep(.74, .9, f) * smoothstep(.5, .8, v) * .5);
    }),
    colorTex('foods:ovoQueimado', 512, 256, (u, v) => { v = 1 - v; const n = N(u * 3, v), e = v + (n - .5) * .5; return mixRGB(mixRGB(k0, k1, smoothstep(.3, .7, e)), k2, smoothstep(.7, .95, e)); }),
  ] as Three<THREE.Texture>);
  const normal = normalTex('foods:ovo', 512, 256, 2.4, (u, v) => { const n = N(u * 5, v * 1.5); return n * .5 + smoothstep(.7, .78, N(u * 8, v * 2.4)) * .3; });
  const clara = tri({ maps, normal, rough: [.16, .42, .95], coat: [1, .4, 0], bump: [.12, .4, 1], freq: 4, alpha: [.62, .4] });
  const gema = tri({ c: ['#f08c08', '#f7a410', '#3a1f10'], normal: rep(bumps.soft(), 1), rough: [.2, .3, .9], coat: [1, .85, 0], bump: [.04, .08, 1], freq: 7 });
  const g = group();
  const top = (r: number, t: number) => {
    const x = r * Math.cos(t), z = r * Math.sin(t), h = Math.pow(Math.max(0, 1 - r ** 7), .5);
    return .012 + h * (.06 + .035 * (fbm(x * 3 + 5, z * 3 + 5, 0, 2) - .3) * 2 + .05 * (1 - smoothstep(.38, .7, r))) + .035 * smoothstep(.78, 1, r) * Math.max(0, Math.sin(t * 9 + Math.sin(t * 4))) * (1 - smoothstep(.95, 1, r) * .4);
  };
  g.add(mesh(share('clara', () => grid([.001, .25, .42, .55, .68, .79, .87, .93, .975, 1], 68, (r, v) => { const t = v * 2 * PI, R = eggR(t) * r; return [R * Math.cos(t), top(r, t), -R * Math.sin(t)]; }, (r, v) => [v, r], 1)), clara.m));
  g.add(mesh(share('gema', () => { const k = wobble(ball(.255, 28, 13).scale(1, .7, 1), .012, 3), q = k.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, Math.max(-.095, q.getY(i))); return k; }), gema.m, [-.03, .105, .02]));
  g.children[1].renderOrder = 1;
  return food('egg', g, [clara, gema], done);
}
/** Ovo com casca, em pé, levemente inclinado. */
export function makeRawEgg(): THREE.Group {
  const m = memo('foods:cascaM', () => new THREE.MeshPhysicalMaterial({
    map: colorTex('foods:casca', 512, 256, (u, v) => { const n = N(u, v * .5), f = N(u * 6, v * 3); return mixRGB(mixRGB(hex('#d9a47c'), hex('#e8c09c'), n), hex('#a86a44'), smoothstep(.76, .9, f) * .55); }),
    roughness: .62, normalMap: rep(bumps.fine(), 2), normalScale: new THREE.Vector2(.22, .22), clearcoat: .12, clearcoatRoughness: .5,
  }));
  const o = mesh(share('casca', () => {
    const g = lathe(Array.from({ length: 19 }, (_, i) => { const a = i / 18 * PI, c = -Math.cos(a); return [Math.sin(a) * .268 * (1 - .13 * c), .35 + c * .35]; }), 30).rotateZ(-.16).rotateX(.08);
    g.computeBoundingBox(); return g.translate(0, -g.boundingBox!.min.y, 0);
  }), m); return group(o);
}

// ---- legumes ----
function makeBroccoli(): Food {
  const D = [[0, .725, -.01, .2], [.265, .62, .07, .165], [-.27, .635, .06, .17], [-.02, .575, .25, .175], [.15, .65, -.22, .155], [-.16, .63, -.22, .155]] as const;
  const base = share('brocBase', () => {
    const l: Geo[] = [], st = (g: Geo) => paint(g, (x, y, z, _n, o) => { o.set('#b9cc86').lerp(new THREE.Color('#7fa353'), smoothstep(.15, .5, y) * .8 + (noise3(x * 40, y * 5, z * 40) - .5) * .35); if (y < .012) o.set('#dfe6b8'); });
    l.push(st(wobble(lathe([[0, 0], [.13, 0], [.148, .02], [.138, .14], [.145, .28], [.17, .42], [.1, .5], [0, .52]], 15), .014, 5)));
    for (const [x, y, z, r] of D) {
      if (x || z) l.push(st(tube([[x * .15, .16, z * .15], [x * .62, .32, z * .62], [x, y, z]], t => .06 + t * .035, 5, 7)));
      l.push(paint(wobble(ball(r * .93, 12, 8).scale(1, .86, 1).translate(x, y, z), .03, 6), (_x, Y, _z, _n, o) => { o.set('#2f5a2a').lerp(new THREE.Color('#9ab86a'), 1 - smoothstep(y - r * .75, y - r * .25, Y)); }));
    }
    return merge(l);
  });
  const m = memo('foods:brocM', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, normalMap: bumps.fine(), normalScale: new THREE.Vector2(.3, .3) }));
  const bm = memo('foods:botaoM', () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .72 }));
  const o = scatter('botao', bm, () => {
  const pts: { p: THREE.Vector3; n: THREE.Vector3; s: number; h: number }[] = [], r = rng(12);
  for (const [x, y, z, R] of D) { const n = Math.round(2500 * R * R); for (let i = 0; i < n; i++) {
    const c = 1 - (i + .5) / n * 1.28, q = Math.sqrt(1 - c * c), t = i * GOLD, v = new THREE.Vector3(q * Math.cos(t), c, q * Math.sin(t)), p = new THREE.Vector3(x + v.x * R, y + v.y * R * .88, z + v.z * R);
    if (D.some(d => (d[0] !== x || d[2] !== z) && ((p.x - d[0]) ** 2 + ((p.y - d[1]) / .88) ** 2 + (p.z - d[2]) ** 2) < (d[3] * .95) ** 2)) continue;
    pts.push({ p, n: v, s: .0215 + r() * .009, h: v.y });
  } }
  const o = new THREE.InstancedMesh(share('botao', () => new THREE.SphereGeometry(1.06, 6, 2, 0, 2 * PI, 0, 1.75))/* só a meia bolinha de fora */, bm, pts.length), M = new THREE.Matrix4(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  pts.forEach((k, i) => {
    M.compose(k.p, new THREE.Quaternion().setFromUnitVectors(up, k.n), new THREE.Vector3(k.s, k.s * 1.1, k.s)); o.setMatrixAt(i, M);
    o.setColorAt(i, c.set('#3f7a33').lerp(new THREE.Color('#6fa548'), clamp(.25 + k.h * .4 + (r() - .5) * .7, 0, 1)));
  });
  o.computeBoundingSphere(); return o;
  });
  return food('broccoli', group(mesh(base, m), o), [], 1);
}
function makeTomato(): Food {
  const g = share('tomate', () => {
    const f = (a: number, v: number): V3 => {
      const t = v * 2 * PI, s = Math.sin(a), c = Math.cos(a), lob = 1 - .045 * (.5 + .5 * Math.cos(t * 5 + .6)) * (.35 + .65 * Math.abs(c)) + .015 * Math.sin(2 * t), r = .418 * Math.pow(s, .86) * lob;
      return [r * Math.cos(t), .315 - (a < PI / 2 ? -1 : 1) * .345 * Math.pow(Math.abs(c), 1.05) - .1 * Math.exp(-((s / .3) ** 2)) * (c > 0 ? 1 : -.35), -r * Math.sin(t)];
    };
    return paint(grid(steps(.004, PI - .004, 18), 40, f, (a, v) => [v * 2, a / PI], 1), (x, y, z, _n, o) => {
      const d = Math.hypot(x, z); o.set('#c22c18').lerp(new THREE.Color('#dd4a22'), fbm(x * 3 + 5, y * 3, z * 3 + 5, 2) * .8);
      o.lerp(new THREE.Color('#d98a34'), y > .4 ? (1 - smoothstep(.06, .24, d)) * .75 : 0);
    });
  });
  const m = memo('foods:tomateM', () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .36, clearcoat: .55, clearcoatRoughness: .2, normalMap: bumps.soft(), normalScale: new THREE.Vector2(.1, .1) }));
  const cal = share('calice', () => {
    const l: Geo[] = [];
    for (let i = 0; i < 6; i++) { // sépalas finas, com a ponta virada
      const L = .24 + (i % 3) * .035, q = finGeo(steps(0, 1, 7), 2, (b, a) => { const x = b * L, w = .043 * Math.sin(PI * Math.min(1, b * .86 + .12)) ** .8; return [x, .572 + .05 * Math.sin(b * PI * .75) + (i % 2 ? .05 : .015) * b ** 3 - .02 * Math.abs(a * 2 - 1), (a * 2 - 1) * w]; }, .006, 0, 1);
      l.push(q.rotateY(i * PI / 3 + (i % 2) * .16));
    }
    l.push(tube([[0, .56, 0], [.005, .64, 0], [.035, .73, .01]], t => .026 + .012 * Math.abs(t - .3), 5, 6));
    return merge(l);
  });
  return food('tomato', group(mesh(g, m), mesh(cal, mat.leaf('#5b8a3c'))), [], 1);
}
function makeCarrot(): Food {
  // deitada ao longo de x: ponta em -x, folhas em +x
  const g = share('cenoura', () => {
    const r2 = curve([[0, .0002], [.06, .0022], [.25, .0085], [.55, .0225], [.8, .0345], [.92, .033], [.98, .012], [1, .0001]]);
    const f = (u: number, v: number): V3 => {
      const t = v * 2 * PI, x = u * .86, k = 22, ring = Math.pow(.5 + .5 * Math.cos((u + .012 * Math.sin(t * 2 + u * 40)) * k * PI), 14) * .008 * smoothstep(.25, .6, noise3(u * 19, Math.cos(t) * 1.3 + 4, Math.sin(t) * 1.3));
      const r = Math.sqrt(Math.max(1e-6, r2(u))) - ring * smoothstep(0, .2, u); return [x - .65, .185 + r * Math.sin(t) - (1 - u) ** 2 * .1, r * Math.cos(t) + .035 * Math.sin(u * 3.4)];
    };
    return paint(grid(steps(0, 1, 56), 18, f, (u, v) => [u * 2, v], 1), (x, y, z, _n, o) => {
      const u = (x + .65) / .86; o.set('#dd6f1c').lerp(new THREE.Color('#ee9440'), fbm(x * 9 + 9, y * 5, z * 5 + 9, 2)); o.lerp(new THREE.Color('#8a7a34'), smoothstep(.945, .99, u) * .8); o.lerp(new THREE.Color('#c25a14'), 1 - smoothstep(0, .14, u));
    });
  });
  const m = memo('foods:cenouraM', () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .58, clearcoat: .12, clearcoatRoughness: .4, normalMap: bumps.fine(), normalScale: new THREE.Vector2(.25, .25) }));
  const fol = share('folhas', () => {
    const l: Geo[] = [], r = rng(4), leaf = ball(1, 7, 2), ln = leaf.attributes.normal; for (let i = 0; i < ln.count; i++) if (Math.abs(ln.getY(i)) < .5) ln.setY(i, .5); // borda clara, como na folha arredondada
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - .5) * 1.7, L = .47 + r() * .06 - Math.abs(a) * .09, up = .05 + (i % 2) * .12, P = (t: number): V3 => [.18 + Math.cos(a) * L * t, .19 + up * Math.sin(t * PI * .7), -.01 + Math.sin(a) * L * t * 1.05];
      l.push(tube([P(0), P(.35), P(.7), P(1)], t => .017 - t * .009, 5, 4));
      for (let k = 2; k < 9; k++) for (const s of [-1, 1]) { // folhinhas dos dois lados
        const t = k / 8.6, p = P(t), w = .074 * Math.sin(PI * clamp(t * .75 + .16, 0, 1)); l.push(leaf.clone().scale(w, .012, w * .4).rotateX(s * .3).translate(w * .75, 0, 0).rotateY(-a - s * .95).translate(...p));
      }
    }
    return merge(l);
  });
  return food('carrot', group(mesh(g, m), mesh(fol, mat.leaf('#568c3c'))), [], 1);
}

/** Comida pronta para a cena. `done`: 0 cru, 1 no ponto, 2 queimado (só peixe, ovo e arroz mudam). */
export function makeFood(id: MealId, done = 1): Food {
  switch (id) {
    case 'fish': return makeFish(done);
    case 'egg': return makeEgg(done);
    case 'rice': return makeRice(done);
    case 'broccoli': return makeBroccoli();
    case 'tomato': return makeTomato();
    case 'carrot': return makeCarrot();
    case 'steak': return makeSteak(done);
    case 'beans': return makeBeans(done);
    case 'corn': return makeCorn();
  }
}
