import * as THREE from 'three';
import { contact } from '../core/materials';
import { colorTex, hex, memo, mixRGB, normalTex } from '../core/textures';
import { clamp, group, mesh, mix, noise3, PI, smoothstep } from '../core/util';
import { ballGeo, china, creamMap, creamMat, creamN, glazed, topping, v2, type Got, type Top, type ToppingObj, type Vec } from './icecream';
import { cached, tidy, weldNormals } from './leve';
import type { FlavorId, SweetId } from './types';

/**
 * Sorvete de casquinha: um cone de waffle enrolado, em pé num suporte de louça, com as bolas empilhadas.
 * A bola e as coberturas são as da taça (icecream.ts). Comer é número no shader, de cima para baixo: colheradas na bola, mordidas na casquinha.
 */
const TAU = PI * 2;
/** altura do cone e raio da boca; a ponta entra `TIP` no suporte */
const H = 1.45, MR = .43, TIP = .05;
/** do apoio da bola ao centro dela, e de uma bola à outra */
const SIT = .3, STEP = .62, BASE = H - .05, LEAN = [0, .035, -.03];
/** onde a mão segura, no espaço da casquinha */
export const GRIP = .7;
/** altura do ponto mais alto da pilha de n bolas, no espaço do suporte */
export const coneTop = (n: number) => TIP + BASE + SIT + (n - 1) * STEP + .47;
/** centro da bola i, no espaço do suporte */
export const coneBall = (i: number): Vec => [LEAN.slice(0, i + 1).reduce((a, b) => a + b, 0), TIP + BASE + SIT + i * STEP, 0];
/** a cobertura foi moldada na bola sozinha da taça, que tem o centro nesta altura */
const CUP_Y = .87;

// ---- waffle ----
/** quadradinhos: 0 = fundo da covinha, 1 = alto da grade. O desenho se repete a cada 4. */
const waffle = (u: number, v: number) => { const f = (t: number) => { const q = Math.abs((t * 4 % 1) - .5) * 2; return smoothstep(.5, .86, q); }; return Math.max(f(u), f(v)); };
const tile = (u: number, v: number, f: number, s: number) => { const n = (a: number, b: number) => noise3(a * f + 9, b * f + 9, s); return n(u, v) * (1 - u) * (1 - v) + n(u - 1, v) * u * (1 - v) + n(u, v - 1) * (1 - u) * v + n(u - 1, v - 1) * u * v; };
const waffleMap = () => colorTex('sorv:waffle', 256, 256, (u, v) => {
  const h = waffle(u, v), t = tile(u, v, 5, 3), g = tile(u, v, 26, 5); let p = mixRGB(hex('#b06a2a'), hex('#e6ac5e'), clamp(h * .85 + (g - .5) * .3, 0, 1));
  p = mixRGB(p, hex('#8e4c1c'), smoothstep(.55, .78, t) * .45); return mixRGB(p, hex('#f6cd8a'), smoothstep(.62, .3, t) * h * .35);
});
const waffleN = () => normalTex('sorv:waffle', 256, 256, 5, (u, v) => waffle(u, v) * .8 + tile(u, v, 30, 7) * .12);
/** Folha de waffle enrolada: o raio cresce a cada volta e a ponta de fora fica por cima. O desenho é o da folha aberta, como numa casquinha de verdade. */
const rollGeo = () => memo('sorv:g:casquinha', () => {
  const N = 48, sin = MR / Math.hypot(MR, H), len = Math.hypot(MR, H), T = .034, P: number[] = [], X: number[] = [], I: number[] = [];
  // linhas: ponta, parede de fora, borda arredondada, parede de dentro [distância da ponta (0..1), para dentro (0..1)]
  const R: [number, number][] = [[0, 0], [.035, 0], [.12, 0], [.3, 0], [.5, 0], [.7, 0], [.88, 0], [.975, 0], [1, .25], [1.004, .5], [1, .78], [.97, 1], [.8, 1], [.5, 1]];
  R.forEach(([s, w]) => { for (let j = 0; j <= N; j++) {
    const u = j / N, a = u * TAU + 1.0, wob = 1 + (noise3(Math.cos(a) * 1.4 + 9, Math.sin(a) * 1.4 + 9, s * 3) - .5) * .05, r = (s * MR + .012 * smoothstep(0, .03, s)) * wob * (1 + .06 * u) - w * T, y = s * H + (s > .9 ? (noise3(u * 9 + 3, 2, 5) - .5) * .03 + u * .02 : 0);
    P.push(Math.cos(a) * r, y, Math.sin(a) * r); const f = (u - .32) * TAU * sin + PI / 4, L = s * len / .62; X.push(L * Math.cos(f), L * Math.sin(f));
  } });
  const W = N + 1; for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * W + j, b = a + W; I.push(a, b, a + 1, a + 1, b, b + 1); }
  for (let i = 0; i < R.length - 1; i++) { const a = i * W + N, b = a + W, c = i * W, d = c + W; I.push(a, b, c, c, b, d); } // emenda
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(X, 2)); g.setIndex(I); tidy(g); weldNormals(g); g.userData.shared = true; return g;
});
/** sorvete dentro do cone: um disco que o shader deita na altura da mordida, encostado na parede. x, z = direção e quanto do raio */
const plugGeo = () => memo('sorv:g:recheio', () => {
  const P: number[] = [], I: number[] = [], M = 14, N = 40; for (let i = 0; i <= M; i++) for (let j = 0; j < N; j++) { const a = j / N * TAU, r = i / M; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const a = i * N + j, b = i * N + (j + 1) % N; I.push(a, b, a + N, b, b + N, a + N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.filter((_, i) => i % 3 !== 1).map((v, i) => .5 + v * (i % 2 ? -.27 : .27)), 2)); g.setIndex(I); tidy(g); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, H * .6, 0), H * .7); g.userData.shared = true; return g;
});

/** Três mordidas, cada uma um poço redondo: o que está acima some. */
const BITE = `uniform float uB; varying vec3 vC;
  float bitten(vec2 p) { float m = 9.; for (int i = 0; i < 3; i++) { float t = clamp(uB * 3. - float(i), 0., 1.); if (t <= 0.) break; vec4 q = i == 0 ? vec4(.24, .2, .98, 1.) : i == 1 ? vec4(-.2, .2, .56, .95) : vec4(.02, .1, -.35, 1.2); vec2 d = p - q.xy; m = min(m, mix(1.7, q.z, t * (2. - t)) + q.w * dot(d, d)); }
    return m + .022 * sin(p.x * 15. + 1.) * sin(p.y * 13. + p.x * 6.); }`;
/** O sorvete de dentro, com o creme da bola de baixo: assenta na mordida, com luz e textura. */
function plugMat(id: FlavorId, uB: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ map: creamMap(id), normalMap: creamN(), normalScale: v2(.8), roughness: .62 }); m.customProgramCacheKey = () => 'sorv:recheio';
  m.onBeforeCompile = s => {
    s.uniforms.uB = uB; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BITE}
      float lie(vec2 p) { return min(${(H - .09).toFixed(3)} + sqrt(max(.0016, .2116 - dot(p, p))) * .4, bitten(p) - .012); }`)
      .replace('#include <beginnormal_vertex>', `vec2 pq = vec2(0.); float py = ${H}; for (int i = 0; i < 5; i++) { pq = position.xz * max(.02, py * ${(MR / H).toFixed(4)} - .02); py = mix(py, max(.12, lie(pq)), .8); }
        vec3 objectNormal = normalize(vec3(lie(pq - vec2(.02, 0.)) - lie(pq + vec2(.02, 0.)), .04, lie(pq - vec2(0., .02)) - lie(pq + vec2(0., .02))));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(pq.x, py, pq.y); vC = transformed;');
  };
  return m;
}
function bite(m: THREE.MeshStandardMaterial, uB: { value: number }, inside: THREE.Color, key: string) {
  m.side = THREE.DoubleSide; m.customProgramCacheKey = () => 'sorv:mordida' + key;
  m.onBeforeCompile = s => {
    s.uniforms.uB = uB; s.uniforms.uI = { value: inside };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uI; ${BITE}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uB > 0. && vC.y > bitten(vC.xz)) discard;')
      .replace('#include <opaque_fragment>', 'if (uB > 0. && !gl_FrontFacing) outgoingLight = uI; // sem luz: parece cheio, não oco\n#include <opaque_fragment>');
  };
  return m;
}
const RAW = '#b98a63', TEAL = '#70a99d', WHITE = '#fbf4e8';
/** Suporte de louça, com o furo onde a casquinha fica em pé. */
export const makeConeStand = (): THREE.Group => cached('suporteCasquinha', () => group(contact(.54, .54, .6), mesh(glazed([[0, .03], [.4, .02, RAW], [.43, 0], [.49, 0], [.515, .025, TEAL], [.505, .065], [.46, .09, WHITE], [.36, .13], [.27, .19], [.235, .26], [.245, .32], [.275, .365, TEAL], [.292, .4, WHITE], [.288, .43], [.262, .445], [.21, .435], [.17, .39], [.08, .15], [0, .12]], 36, 5), china())));

export interface ConeObj {
  /** quantas bolas */
  count: number;
  /** suporte + casquinha */
  obj: THREE.Group;
  /** só a casquinha, com a origem na ponta: é o que o cliente segura */
  cone: THREE.Group;
  /** mostra a bola i (0 = a de baixo) */
  show(i: number, on: boolean): void;
  /** amassa a bola i contra a de baixo: 0 = normal */
  squash(i: number, q: number): void;
  /** inclina a pilha, cada bola um pouco mais que a de baixo (radianos) */
  sway(x: number, z: number): void;
  /** põe a cobertura na bola de cima; ela acompanha o balanço */
  top(t: ToppingObj): void;
  setEaten(k: number): void;
  /** altura do que sobrou, no espaço da casquinha */
  tall(k: number): number;
}
/** Casquinha com as bolas `flavors`, de baixo para cima, todas à mostra. */
export function makeCone(flavors: FlavorId[], sweets: SweetId[] = [], got?: Got): ConeObj {
  const n = flavors.length, uB = { value: 0 };
  const roll = mesh(rollGeo(), bite(new THREE.MeshStandardMaterial({ map: waffleMap(), normalMap: waffleN(), normalScale: v2(.9), roughness: .72 }), uB, new THREE.Color('#d9a05a'), 'W')), plug = mesh(plugGeo(), plugMat(flavors[0] ?? 'vanilla', uB)); plug.castShadow = false;
  const cone = group(roll, plug), eat = flavors.map(() => ({ value: 0 })), seats: THREE.Group[] = [], balls: THREE.Mesh[] = [], tops: Top[] = [], uE = { value: new THREE.Vector2() }; cone.position.y = TIP; plug.visible = n > 0;
  flavors.forEach((f, i) => { const s = group(), b = mesh(ballGeo(), creamMat(f, eat[i], [0, 9, 0])); s.position.set(LEAN[i] ?? 0, i ? STEP : BASE, 0); b.position.y = SIT; s.add(b); (seats[i - 1] ?? cone).add(s); seats.push(s); balls.push(b); });
  const last = seats[n - 1], put = (t: ToppingObj) => { t.obj.position.y = SIT - CUP_Y; last?.add(t.obj); };
  for (const s of sweets) { const t = topping(s, 1, uE, false, got?.(s)); put(t); tops.push(t); }
  /** cada bola e a casquinha levam a mesma parte do tempo: a de cima primeiro */
  const part = (k: number, i: number) => clamp(clamp(k, 0, 1) * (n + 1) - (n - 1 - i), 0, 1);
  return {
    obj: group(makeConeStand(), cone), cone, count: n, top: put,
    show(i, on) { balls[i].visible = on; if (!i) plug.visible = on; },
    squash(i, q) { seats[i].scale.set(1 + q * .55, 1 - q, 1 + q * .55); },
    sway(x, z) { seats.forEach((s, i) => { const w = i ? .8 : .45; s.rotation.set(x * w, 0, z * w); }); },
    setEaten(k) {
      for (let i = 0; i < n; i++) { const e = part(k, i); eat[i].value = e > 0 ? 2 + e : 0; balls[i].visible = e < 1; balls[i].castShadow = e < .3; }
      const e = part(k, n - 1); uE.value.x = e > 0 ? 2 + e : 0; for (const t of tops) { t.setEaten(e); t.obj.visible = e < 1; }
      const b = uB.value = clamp(k * (n + 1) - n, 0, 1); cone.visible = b < 1; roll.castShadow = b < .3;
    },
    tall(k) { let y = H * (1 - .75 * clamp(k * (n + 1) - n, 0, 1)); for (let i = 0; i < n; i++) { const e = part(k, i); if (e < 1) y = Math.max(y, BASE + SIT + i * STEP + .45 - e * .62); } return y; },
  };
}
