import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { N8AOPass } from 'n8ao';
import { crashed, LITE } from './device';
import { texturesReady } from './textures';
import { clamp, mix, smooth } from './util';

const params = new URLSearchParams(location.search);
export type Vec3 = [number, number, number];
/** Câmera por enquadramento: o retângulo w x h em volta de t sempre cabe na tela. pitch e yaw em radianos. */
export interface Shot { t: Vec3; w: number; h: number; pitch: number; yaw?: number }
/** Uma cena com sua luz. `sunShadow` = [centro x, y, z, raio] da área com sombra. */
export interface World { scene: THREE.Scene; sun: THREE.DirectionalLight; /** claridade geral da cena; 1 = normal */ light?: number; /** força da sombra de contato nos cantos; 1 = normal */ ao?: number; setShadow(c: Vec3, radius: number): void }

export const canvas = document.getElementById('c') as HTMLCanvasElement;
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
// Cor do jogo inteiro, num lugar só: vale para o salão, a cozinha e a foto dos ícones, com ou sem pós, sem passe a mais.
// Depois do ACES: tira o amarelado dos brancos, clareia de leve e aviva as cores. O laranja suave (pele, madeira, pão) sobe menos, e o que já é vivo também.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  vec3 c = ACESFilmicToneMapping( color ) * vec3( 1.1, 1.13, 1.21 );
  float hi = max( c.r, max( c.g, c.b ) ), lo = min( c.r, min( c.g, c.b ) ), d = hi - lo;
  c /= 1. + max( hi - .8, 0. ) * .6;
  float orange = c.r >= c.g && c.g >= c.b ? clamp( 1.6 - 3.8 * abs( ( c.g - c.b ) / ( c.r - c.b + 1e-4 ) - .42 ), 0., 1. ) : 0.;
  float l = dot( c, vec3( .2126, .7152, .0722 ) );
  return saturate( mix( vec3( l ), c, 1. + .6 * ( 1. - .6 * orange ) * ( 1. - .8 * d / ( hi + 1e-4 ) ) ) );
}`);
if (LITE) for (const k of ['clearcoat', 'sheen']) Object.defineProperty(THREE.MeshPhysicalMaterial.prototype, k, { get: () => 0, set() { /* no celular, sem a camada de verniz e de tecido: bem menos conta por ponto e menos programas para preparar */ } });
renderer.toneMapping = THREE.CustomToneMapping;
renderer.toneMappingExposure = 1;

export const FOV = 26;
export const camera = new THREE.PerspectiveCamera(FOV, 1, .5, 90);
export const shot: Shot = { t: [0, 1, 0], w: 10, h: 6, pitch: .4, yaw: 0 };
export let VW = 1, VH = 1;
/** Aparelho em pé. */
export const upright = () => VW / VH < .95;
/** Chamadas quando ela vira o aparelho: cada lugar refaz o enquadramento. */
export const onTurn = new Set<() => void>(); let wasUp: boolean | undefined;

// ---- luz ----
/** Ambiente de um cômodo claro com janela à esquerda: dá reflexo e luz de preenchimento coerentes. */
function roomEnv() {
  const s = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
  const add = (color: string, k: number, p: Vec3, z: Vec3) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.scale.set(...z); s.add(m); };
  add('#e8d3bd', .62, [0, 0, 0], [20, 12, 20]);           // paredes
  add('#b79a7c', .4, [0, -5.9, 0], [19.5, .1, 19.5]);    // chão devolve cor quente
  add('#fff6ea', 1.0, [0, 5.9, 0], [19.5, .1, 19.5]);     // teto
  add('#eaf4ff', 7, [-9.8, 2, 3], [.1, 5, 4]);            // janelas
  add('#eaf4ff', 7, [-9.8, 2, -3], [.1, 5, 4]);
  add('#fff0da', 3, [2, 3, 9.8], [6, 3, .1]);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, .03).texture; pm.dispose(); return t;
}
let env: THREE.Texture | undefined;
export const environment = () => env ??= roomEnv();

/** Cena nova com sol de janela, ambiente e sombra suave. */
export function makeWorld(o: { bg?: string; sun?: string; sunPower?: number; ambient?: number; dir?: Vec3 } = {}): World {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(o.bg ?? '#e9d6c4');
  scene.environment = environment(); scene.environmentIntensity = o.ambient ?? .5;
  const sun = new THREE.DirectionalLight(o.sun ?? '#ffe2b8', o.sunPower ?? 3.4), d = new THREE.Vector3(...(o.dir ?? [-.62, .95, .62])).normalize();
  sun.castShadow = true; sun.shadow.mapSize.setScalar(LITE ? 1024 : 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = LITE ? .05 : .025; sun.shadow.radius = LITE ? 3 : 5;
  scene.add(sun, sun.target);
  const setShadow = (c: Vec3, r: number) => {
    sun.target.position.set(...c); sun.position.copy(sun.target.position).addScaledVector(d, 30);
    const k = sun.shadow.camera; k.left = k.bottom = -r; k.right = k.top = r; k.near = 5; k.far = 60; k.updateProjectionMatrix();
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  };
  setShadow([0, 0, 0], 9);
  return { scene, sun, setShadow };
}

/** Muda o clima de uma cena pronta. `bench` = bancada de preparo: só a cor do sol, porque ali a luz é ajustada para a comida ficar sempre igual de clara. */
export function tintWorld(w: World, s: { bg: string; sun: string; sunPower: number; ambient: number; bench: string; light?: number; ao?: number }, bench = false) {
  w.sun.color.set(bench ? s.bench : s.sun); if (bench) return; (w.scene.background as THREE.Color).set(s.bg); w.sun.intensity = s.sunPower; w.scene.environmentIntensity = s.ambient; w.light = s.light; w.ao = s.ao; if (w === world) mood();
}

// ---- pós: oclusão de ambiente, saída e acabamento ----
let composer: EffectComposer | null = null, ao: any, rp: RenderPass, world: World;
/**
 * Níveis de qualidade, do mais bonito ao mais leve. q: 2 = tudo; 1 = sem oclusão de ambiente; 0 = sem pós.
 * O nível é medido durante o carregamento. Depois só muda com a tela coberta (safePoint), porque trocar no meio do jogo dá travadinha.
 */
const LEVELS = LITE ? [{ q: 0, dpr: 2 }, { q: 0, dpr: 1.6 }, { q: 0, dpr: 1.25 }, { q: 0, dpr: 1 }] : [{ q: 2, dpr: 2 }, { q: 2, dpr: 1.5 }, { q: 1, dpr: 1.5 }, { q: 1, dpr: 1.2 }, { q: 0, dpr: 1.2 }, { q: 0, dpr: .9 }];
const SAVED = LITE ? 'comidinha-nivel-celular' : 'comidinha-nivel';
const fixed = params.has('q'); let level = 0;
export let quality = Number(params.get('q') ?? (LITE ? 0 : 2));
let dpr = Math.min(params.has('dpr') ? Number(params.get('dpr')) : 2, window.devicePixelRatio || 1);
function setLevel(n: number) { level = clamp(n, 0, LEVELS.length - 1); const l = LEVELS[level]; dpr = Math.min(l.dpr, window.devicePixelRatio || 1); if (l.q !== quality || !composer) setQuality(l.q); else size(true); }
/** Desenha a cena atual em cada nível e fica no primeiro que sobra tempo. */
export function chooseLevel() {
  if (fixed) return; if (crashed) { setLevel(LEVELS.length - 1); return; } let n = 0; try { n = Math.max(0, Number(localStorage.getItem(SAVED) ?? (matchMedia('(pointer: coarse)').matches ? 1 : 0)) - 1); } catch { /* sem memória */ }
  const gl = renderer.getContext(), px = new Uint8Array(4), once = () => { renderer.shadowMap.needsUpdate = true; draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  for (; n < LEVELS.length; n++) {
    setLevel(n); once(); once(); const t = [0, 0, 0].map(() => { const a = performance.now(); once(); return performance.now() - a; }).sort((a, b) => a - b); if (t[1] < 12) break;
  }
  keep();
}
const keep = () => { try { localStorage.setItem(SAVED, String(level)); } catch { /* sem memória */ } };
let avg = 1 / 60;
/** Chame com a tela coberta: se o jogo estava lento, desce um nível agora. */
export function safePoint() { if (!fixed && avg > .021 && level < LEVELS.length - 1) { setLevel(level + 1); keep(); avg = 1 / 60; } }
const Finish = {
  uniforms: { tDiffuse: { value: null }, asp: { value: 1 } },
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  // vinheta leve e um pouquinho de contraste e calor
  fragmentShader: `uniform sampler2D tDiffuse;varying vec2 v;void main(){vec4 c=texture2D(tDiffuse,v);vec2 q=v-.5;
    float g=1.-dot(q,q)*.32;vec3 r=c.rgb*g;float l=dot(r,vec3(.3,.59,.11));r=mix(vec3(l),r,1.08);r*=vec3(1.012,1.,.985);
    r+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5)-.5)/255.;gl_FragColor=vec4(r,1.);}`,
};
function setup() {
  composer?.dispose(); composer = null;
  if (quality < 1) return;
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality > 1 ? 0 : 4 });
  composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1);
  if (quality > 1) {
    ao = new N8AOPass(world.scene, camera, VW, VH);
    Object.assign(ao.configuration, { aoRadius: .55, distanceFalloff: .6, intensity: 2.6, color: new THREE.Color('#2a1208'), halfRes: true, gammaCorrection: false, aoSamples: 12, denoiseSamples: 4, denoiseRadius: 8 });
    composer.addPass(ao); mood();
  } else { rp = new RenderPass(world.scene, camera); composer.addPass(rp); }
  composer.addPass(new OutputPass()); if (quality > 1) composer.addPass(new FXAAPass()); composer.addPass(new ShaderPass(Finish));
  size(true);
}
export function setWorld(w: World) { world = w; renderer.shadowMap.needsUpdate = true; if (!composer && quality > 0) setup(); if (ao) ao.scene = w.scene; if (rp) rp.scene = w.scene; mood(); }
/** Claridade e sombra de contato da cena que está na tela. */
function mood() { renderer.toneMappingExposure = world?.light ?? 1; if (ao) { ao.configuration.intensity = 2.6 * (world.ao ?? 1); ao.configuration.aoRadius = world.ao ? .8 : .55; } }
export function setQuality(q: number) { quality = q; ao = undefined; setup(); }

let sw = 0, sh = 0;
function size(force = false) {
  VW = innerWidth || 1; VH = innerHeight || 1; if (upright() !== wasUp) { const first = wasUp === undefined; wasUp = upright(); if (!first) onTurn.forEach(f => f()); }
  const w = Math.max(2, Math.round(VW * dpr)), h = Math.max(2, Math.round(VH * dpr));
  if (!force && w === sw && h === sh) return; sw = w; sh = h;
  renderer.setPixelRatio(1); renderer.setSize(w, h, false); composer?.setSize(w, h);
}

// ---- câmera ----
export function placeCamera(s: Shot = shot, cam = camera, asp = VW / VH) {
  const t = Math.tan(FOV / 2 * Math.PI / 180), d = Math.max(s.h / 2 / t, s.w / 2 / t / asp), y = s.yaw ?? 0;
  cam.aspect = asp; cam.fov = FOV;
  cam.position.set(s.t[0] + d * Math.cos(s.pitch) * Math.sin(y), s.t[1] + d * Math.sin(s.pitch), s.t[2] + d * Math.cos(s.pitch) * Math.cos(y));
  cam.lookAt(...s.t); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}
export const setShot = (s: Shot) => { Object.assign(shot, { yaw: 0 }, s, { t: [...s.t] }); };
export function moveShot(aim: Shot | (() => Shot), d = .7) {
  const a: Shot = { ...shot, t: [...shot.t] };
  return tween(d, k => { const to = typeof aim === 'function' ? aim() : aim; for (const p of ['w', 'h', 'pitch'] as const) shot[p] = mix(a[p], to[p], k); shot.yaw = mix(a.yaw ?? 0, to.yaw ?? 0, k); for (let i = 0; i < 3; i++) shot.t[i] = mix(a.t[i], to.t[i], k); });
}
const v3 = new THREE.Vector3(), rc = new THREE.Raycaster(), nd = new THREE.Vector2();
/** Mundo -> tela (px). */
export function project(p: readonly number[]): [number, number] { v3.set(p[0], p[1], p[2]).project(camera); return [(v3.x * .5 + .5) * VW, (.5 - v3.y * .5) * VH]; }
/** Tela (px) -> ponto no plano horizontal de altura y. */
export function pick(px: number, py: number, y: number): Vec3 {
  nd.set(px / VW * 2 - 1, 1 - py / VH * 2); rc.setFromCamera(nd, camera); const o = rc.ray.origin, d = rc.ray.direction, k = (y - o.y) / d.y; return [o.x + d.x * k, y, o.z + d.z * k];
}

// ---- tempo ----
export let T = 0;
type Tw = { t: number; d: number; f: (k: number) => void; r: () => void };
const tws: Tw[] = [], ticks = new Set<(dt: number, t: number) => void>();
export const tween = (d: number, f: (k: number) => void, ease: (k: number) => number = smooth) => new Promise<void>(r => { tws.push({ t: 0, d: Math.max(d, 1e-3), f: k => f(ease(k)), r }); });
export const wait = (s: number) => tween(s, () => {});
export const back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
/** Roda f todo quadro; devolve a função que para. */
export function onTick(f: (dt: number, t: number) => void) { ticks.add(f); return () => { ticks.delete(f); }; }
export function step(dt: number) {
  T += dt;
  for (const a of [...tws]) { a.t += dt; const k = Math.min(1, a.t / a.d); a.f(k); if (k >= 1) { tws.splice(tws.indexOf(a), 1); a.r(); } }
  for (const f of [...ticks]) f(dt, T);
}
export function draw() {
  size(); if (!world) return; placeCamera();
  if (composer) composer.render(); else renderer.render(world.scene, camera);
}
let hold = 0; // preparando uma cena com a tela coberta: o tempo anda, mas nada é desenhado
/** Laço principal. */
export function run(after: () => void) {
  let last = performance.now(), odd = false; const speed = Number(params.get('vel') ?? 1);
  const frame = (t: number) => {
    requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (document.hidden) return;
    if (raw < .2) avg += (raw - avg) * .02;
    const dt = Math.min(raw, .06) * speed; for (let left = dt; left > 0; left -= .06) step(Math.min(left, .06));
    if (hold) return; odd = !odd; if (odd) renderer.shadowMap.needsUpdate = true; // sombra a cada dois quadros: metade do custo, ninguém nota
    draw(); after();
  };
  requestAnimationFrame(frame);
}

/** Deixa o navegador desenhar um quadro, para a panelinha do carregamento continuar mexendo. */
export const breath = () => new Promise<void>(r => { const t = setTimeout(r, 100); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });

/**
 * Compila os materiais e envia texturas e geometrias para a placa de vídeo antes de o jogo começar,
 * para nada travar na primeira vez que aparece. `extra` = objetos que só entram em cena depois.
 */
export async function prewarm(w: World, s: Shot, extra: THREE.Object3D[] = []) {
  await texturesReady(); hold++; try {
  const old = world, os: Shot = { ...shot, t: [...shot.t] }, g = new THREE.Group(); if (extra.length) g.add(...extra); g.position.set(...s.t); w.scene.add(g); setWorld(w); setShot(s); placeCamera();
  const hid: THREE.Object3D[] = [], cull: THREE.Object3D[] = []; w.scene.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } if (o.frustumCulled) { cull.push(o); o.frustumCulled = false; } });
  const rt = quality > 0 ? new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }) : null; // o mesmo tipo de alvo do jogo: outro alvo geraria outros programas
  renderer.setRenderTarget(rt); await Promise.race([renderer.compileAsync(w.scene, camera), new Promise(r => setTimeout(r, 20000))]); /* se algum aparelho nunca avisar que terminou, segue mesmo assim */ renderer.setRenderTarget(null); rt?.dispose();
  renderer.shadowMap.needsUpdate = true; draw();
  hid.forEach(o => { o.visible = false; }); cull.forEach(o => { o.frustumCulled = true; }); w.scene.remove(g); if (old) setWorld(old); setShot(os);
  } finally { hold--; }
}

// ---- miniaturas ----
/** Foto de um objeto com fundo transparente, como data URL. */
export function photo(o: THREE.Object3D, s: Shot, px = 256, sky?: { sun: string; sunPower: number; ambient: number }): string {
  const w = makeWorld(sky ?? { ambient: .95, sunPower: 2.4 }); w.scene.background = null; w.scene.add(o); w.setShadow(s.t, Math.max(s.w, s.h));
  const cam = new THREE.PerspectiveCamera(); placeCamera(s, cam, 1);
  renderer.setPixelRatio(1); renderer.setSize(px, px, false); renderer.setClearColor(0, 0); renderer.setRenderTarget(null); renderer.clear(); renderer.shadowMap.needsUpdate = true; renderer.toneMappingExposure = 1; renderer.render(w.scene, cam); renderer.toneMappingExposure = world?.light ?? 1;
  const url = canvas.toDataURL('image/png'); w.scene.remove(o); w.sun.shadow.map?.dispose(); w.sun.dispose(); sw = 0; size(true); return url;
}
/** Prepara um modelo que ainda não está na cena, com o jogo na tela e sem travar: espera as imagens, compila os programas à parte e manda as texturas para a placa. */
export async function warm(w: World, o: THREE.Object3D) {
  await texturesReady(); const rt = quality > 0 ? new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }) : null;
  renderer.setRenderTarget(rt); const c = renderer.compileAsync(o, camera, w.scene); renderer.setRenderTarget(null); await Promise.race([c, new Promise(r => setTimeout(r, 20000))]); rt?.dispose();
  const t = new Set<THREE.Texture>(); o.traverse(x => { const m = (x as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; for (const k of [m?.map, m?.normalMap]) if (k) t.add(k); }); for (const x of t) { await breath(); renderer.initTexture(x); }
}
