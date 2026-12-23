import * as THREE from 'three';
import { onionM, onionSliceG } from './onion';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { contact, mat } from '../core/materials';
import { lathe, paint, tube } from '../core/shapes';
import { bumps, colorTex, drawTex, hex, memo, mixRGB, normalTex } from '../core/textures';
import { clamp, fbm, group, mesh, mix, noise3, PI, rng, smooth, smoothstep } from '../core/util';
import { cached, casterOf, cbox, coin, shadowGeo, tidy, weldNormals } from './leve';
import { BLUE, makeBowl } from './props';
import { CANDY_BAKED, CANDY_MAX, candyColors, candyGeo, candyMat, candySpots } from './candy';
import type { CandyId, CutParts, Food, FruitId, ToppingId } from './types';

/** tudo que pode ir em cima de uma pizza, salgada ou doce */
export type TopId = ToppingId | FruitId | CandyId;

/**
 * Modo pizza. A massa, o molho e o queijo derretido são camadas de um material só, misturadas no shader:
 * mexer no molho, no queijo ou no ponto só troca números, nunca a geometria.
 */
type Geo = THREE.BufferGeometry;
type V3 = [number, number, number];
export const PIZZA_R = 1.55;
const SLICES = 6, SEG = 54, TAU = PI * 2, PER = SEG / SLICES;
const share = (key: string, make: () => Geo) => memo('pizza:g:' + key, () => { const g = make(); g.userData.shared = true; return g; });
const col = (c: string) => new THREE.Color(c);

/** Montador de malha com cor por vértice. */
class Buf {
  P: number[] = []; N: number[] = []; U: number[] = []; C: number[] = []; I: number[] = [];
  v(p: readonly number[], n: readonly number[], u: readonly number[], c?: THREE.Color) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.U.push(u[0], u[1]); this.C.push(c?.r ?? 1, c?.g ?? 1, c?.b ?? 1); return this.P.length / 3 - 1; }
  geo() { const g = new THREE.BufferGeometry(), f = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.P, 3); f('normal', this.N, 3); f('uv', this.U, 2); f('color', this.C, 3); g.setIndex(this.I); return g; }
}

// ---- texturas ----
/** altura do queijo derretido: poças largas com alguns furos por onde o molho aparece */
const cheeseH = (u: number, v: number) => clamp((fbm(u * 8 + 3, v * 8 + 3, 5, 3) * .75 + fbm(u * 21, v * 21, 9, 2) * .25 - .26) / .46, 0, 1);
/** R = manchas largas, G = granulado, B = altura do queijo */
const dataTex = () => drawTex('pizza:dados', 512, 512, (g, w, h) => {
  const d = g.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const u = x / w, v = y / h; d.data[i] = clamp((fbm(u * 9, v * 9, 1, 4) - .22) / .56, 0, 1) * 255; d.data[i + 1] = clamp((fbm(u * 46, v * 46, 2, 3) - .2) / .6, 0, 1) * 255; d.data[i + 2] = cheeseH(u, v) * 255; d.data[i + 3] = 255;
  } g.putImageData(d, 0, 0);
}, false);
const sauceTex = () => drawTex('pizza:molho', 512, 512, (g, w, h) => {
  const A = hex('#b02410'), B = hex('#c93a18'), C = hex('#8c180a'), d = g.createImageData(w, h), r = rng(8);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const n = fbm(x * .022, y * .022, 3, 4), p = mixRGB(A, n > .5 ? B : C, clamp(Math.abs(n - .5) * 3.4, 0, 1)); d.data.set([p[0], p[1], p[2], 255], i); }
  g.putImageData(d, 0, 0);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(236,96,44,${.2 + r() * .3})`; g.beginPath(); g.ellipse(r() * w, r() * h, 4 + r() * 9, 3 + r() * 6, r() * 3, 0, 7); g.fill(); } // pedacinhos de tomate
  for (let i = 0; i < 90; i++) { g.save(); g.translate(r() * w, r() * h); g.rotate(r() * 6); g.fillStyle = r() > .4 ? 'rgba(70,92,34,.85)' : 'rgba(96,30,12,.7)'; g.fillRect(-3, -1.3, 4 + r() * 4, 2.6); g.restore(); } // orégano
});
/** creme de chocolate ao leite, com voltas mais claras da colher */
const chocoTex = () => drawTex('pizza:choco', 512, 512, (g, w, h) => {
  const A = hex('#6d3a1e'), B = hex('#8a5230'), C = hex('#532812'), d = g.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const q = fbm(x * .008, y * .008, 3, 3), n = .5 + .5 * Math.sin(q * 26 + Math.hypot(x - w / 2, y - h / 2) * .05), p = mixRGB(mixRGB(C, A, smoothstep(0, .55, n)), B, smoothstep(.6, 1, n) * .8); d.data.set([p[0], p[1], p[2], 255], i); }
  g.putImageData(d, 0, 0);
});
const cheeseTex = () => drawTex('pizza:queijo', 512, 512, (g, w, h) => {
  const A = hex('#f6bb45'), B = hex('#fcdc92'), C = hex('#e2952c'), d = g.createImageData(w, h), r = rng(21);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const q = cheeseH(x / w, y / h), n = fbm(x * .03, y * .03, 7, 3), p = mixRGB(mixRGB(C, A, smoothstep(.2, .5, q)), B, smoothstep(.5, .72, n) * .85); d.data.set([p[0], p[1], p[2], 255], i); }
  g.putImageData(d, 0, 0);
  for (let i = 0; i < 84; i++) { // bolhas douradas
    const x = r() * w, y = r() * h, R = 8 + r() ** 2 * 28; for (let j = 0; j < 4; j++) { const X = x + (r() - .5) * R, Y = y + (r() - .5) * R, q = R * (.5 + r() * .6), f = g.createRadialGradient(X, Y, 0, X, Y, q); f.addColorStop(0, 'rgba(158,66,14,.62)'); f.addColorStop(.55, 'rgba(206,108,26,.42)'); f.addColorStop(1, 'rgba(226,150,54,0)'); g.fillStyle = f; g.fillRect(X - q, Y - q, q * 2, q * 2); }
  }
});
const cheeseN = () => normalTex('pizza:queijo', 512, 512, 9, (u, v) => smoothstep(.12, .42, cheeseH(u, v)) * .55 + cheeseH(u, v) * .3 + fbm(u * 30, v * 30, 4, 2) * .16);
/** queijo ralado: a camada de baixo, pintada; os fios de cima são de verdade */
const gratedTex = () => drawTex('pizza:ralado', 512, 512, (g, w, h) => {
  const r = rng(31); g.lineCap = 'round'; g.clearRect(0, 0, w, h);
  for (let i = 0; i < 620; i++) {
    const x = r() * w, y = r() * h, a = r() * 7, l = 15 + r() * 14, b = (r() - .5) * 14, k = i / 620, c = Math.cos(a), s = Math.sin(a);
    for (const [o, W, q] of [[2.4, 9, `rgba(126,66,22,.45)`], [0, 8, `rgb(${mix(214, 250, k)},${mix(170, 226, k)},${mix(96, 160, k)})`], [-1.4, 2.6, `rgba(255,246,212,${.3 + k * .35})`]] as const) { g.strokeStyle = q; g.lineWidth = W; g.beginPath(); g.moveTo(x - c * l + o, y - s * l + o); g.quadraticCurveTo(x - s * b + o, y + c * b + o, x + c * l + o, y + s * l + o); g.stroke(); }
  }
});
/** rodela de calabresa; o canto guarda a cor da pele */
const SKIN_UV = [.015, .015];
const pepTex = () => drawTex('pizza:calabresa', 256, 256, (g, w) => {
  const r = rng(14), R = w / 2; g.fillStyle = '#8c2a1a'; g.fillRect(0, 0, w, w); g.translate(R, R); g.scale(R, R);
  const f = g.createRadialGradient(0, 0, .1, 0, 0, 1); f.addColorStop(0, '#b53c26'); f.addColorStop(.8, '#a93320'); f.addColorStop(.93, '#8f2416'); f.addColorStop(1, '#741a10'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, .99, 0, 7); g.fill();
  const spot = (n: number, R0: number, dr: number, c: () => string) => { for (let i = 0; i < n; i++) { const a = r() * 7, d = Math.sqrt(r()) * .84, x = Math.cos(a) * d, y = Math.sin(a) * d, k = R0 + r() * dr; g.fillStyle = c(); g.beginPath(); for (let j = 0; j < 7; j++) { const t = j / 7 * TAU, q = k * (.65 + r() * .6); g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } g.fill(); } };
  spot(70, .05, .07, () => `rgba(134,32,18,${.25 + r() * .3})`); spot(44, .035, .055, () => r() > .3 ? '#efb698' : '#e08f6e'); spot(22, .014, .012, () => '#3d1510');
});
/** rodela de tomate de desenho forte: precisa ser lida bem pequena */
const tomTex = () => drawTex('pizza:tomate', 256, 256, (g, w) => {
  const r = rng(4), R = w / 2; g.fillStyle = '#c42a12'; g.fillRect(0, 0, w, w); g.translate(R, R); g.scale(R, R);
  const f = g.createRadialGradient(0, 0, .1, 0, 0, 1); f.addColorStop(0, '#ee7355'); f.addColorStop(.5, '#dc4529'); f.addColorStop(.86, '#d02a12'); f.addColorStop(.93, '#cf2a10'); f.addColorStop(1, '#bb1f0a'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, .99, 0, 7); g.fill();
  const L = 5; for (let i = 0; i < L; i++) {
    g.save(); g.rotate(i / L * TAU + .2 + (r() - .5) * .12); const path = (k: number) => { g.beginPath(); g.moveTo(.24 + k, 0); g.bezierCurveTo(.3 + k, -.2 + k, .5, -.43 + k, .68, -.4 + k); g.bezierCurveTo(.84 - k, -.33, .84 - k, .33, .68, .4 - k); g.bezierCurveTo(.5, .43 - k, .3 + k, .2 - k, .24 + k, 0); };
    path(-.015); g.fillStyle = '#ff9c7a'; g.fill(); path(.035); g.fillStyle = '#b3260b'; g.fill();
    for (const [x, y] of [[.45, 0], [.62, -.2], [.62, .2], [.71, 0], [.5, .14], [.5, -.14]]) { g.fillStyle = '#ffdf8c'; g.beginPath(); g.ellipse(x + (r() - .5) * .04, y + (r() - .5) * .04, .066, .042, Math.atan2(y, x), 0, 7); g.fill(); }
    g.restore();
  }
});
/** miolo do cogumelo: v da imagem = eixo (chapéu em cima, pé embaixo) */
const MU = (y: number, a: number) => [y + .5, .5 - (a - .055)];
const musTex = () => drawTex('pizza:cogumelo', 256, 256, (g, w) => {
  const S = w, X = (y: number) => (y + .5) * S, Y = (a: number) => (a - .055 + .5) * S; g.fillStyle = '#f2e3c8'; g.fillRect(0, 0, w, w);
  const out = section(0).slice(); g.beginPath(); out.forEach(p => g.lineTo(X(p[0]), Y(p[1]))); g.closePath(); g.save(); g.clip(); g.fillStyle = '#f4e2c0'; g.fillRect(0, 0, w, w);
  const q = g.createLinearGradient(0, Y(-.3), 0, Y(.1)); q.addColorStop(0, 'rgba(255,250,235,.9)'); q.addColorStop(1, 'rgba(226,196,150,.7)'); g.fillStyle = q; g.fillRect(0, 0, w, Y(.12));
  // lamelas: a meia-lua marrom embaixo do chapéu, de cada lado do pé
  for (const s of [-1, 1]) { g.fillStyle = '#64391f'; g.beginPath(); g.moveTo(X(s * .15), Y(.03)); g.quadraticCurveTo(X(s * .27), Y(-.05), X(s * .4), Y(.03)); g.lineTo(X(s * .41), Y(.14)); g.lineTo(X(s * .15), Y(.12)); g.fill(); g.strokeStyle = 'rgba(214,170,120,.6)'; g.lineWidth = 1.6; for (let i = 0; i < 7; i++) { const y = s * (.17 + i * .035); g.beginPath(); g.moveTo(X(y), Y(-.03)); g.lineTo(X(y * 1.02), Y(.13)); g.stroke(); } }
  g.strokeStyle = 'rgba(190,150,104,.35)'; g.lineWidth = 2; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(X(i * .04), Y(-.05)); g.lineTo(X(i * .045), Y(.42)); g.stroke(); }
  g.restore(); g.lineJoin = 'round'; // casca do chapéu
  g.strokeStyle = '#7b4927'; g.lineWidth = 21; for (const s of [-1, 1]) { g.beginPath(); for (const p of out.slice(0, 9)) g.lineTo(X(p[0] * s), Y(p[1])); g.stroke(); }
  g.strokeStyle = 'rgba(176,132,88,.8)'; g.lineWidth = 5; g.beginPath(); out.forEach(p => g.lineTo(X(p[0]), Y(p[1]))); g.closePath(); g.stroke();
});
const brickTex = () => colorTex('pizza:tijolo', 512, 512, (u, v) => {
  const n = 6, r = Math.floor(v * n), a = u * 3 + (r % 2) * .5, c = Math.floor(a) % 3, f = a % 1, g = v * n % 1, e = Math.min(Math.min(f, 1 - f) * 2, Math.min(g, 1 - g)) + (noise3(u * 50, v * 50, 2) - .5) * .05;
  const t = noise3(r * 7.3 + c * 3.1, c * 5.7, 4), w = fbm(u * 24, v * 24, 3, 3), p = mixRGB(mixRGB(hex('#b8704c'), hex('#d49a70'), t), hex('#8a4a30'), clamp((w - .4) * 1.6, 0, .7));
  return mixRGB(hex('#8d7762'), p, smoothstep(.035, .085, e));
});
const flourTex = () => drawTex('pizza:farinha', 512, 512, (g, w, h) => {
  const d = g.createImageData(w, h), r = rng(3);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const u = x / w * 2 - 1, v = y / h * 2 - 1, q = Math.hypot(u, v), n = fbm(u * 3 + 9, v * 3 + 9, 1, 4), f = noise3(x * .55, y * .55, 2), a = smoothstep(.95, .45, q + (n - .5) * .9) * (.35 + f * .5) * smoothstep(1, .88, q); d.data.set([255, 250, 238, a * 235], i); }
  g.putImageData(d, 0, 0); for (let i = 0; i < 160; i++) { const a = r() * 7, k = (.55 + r() * .4) * w / 2; g.fillStyle = 'rgba(255,250,238,.9)'; g.beginPath(); g.arc(w / 2 + Math.cos(a) * k, h / 2 + Math.sin(a) * k, .6 + r() * 1.7, 0, 7); g.fill(); }
});

// ---- material em camadas ----
const blank = () => memo('pizza:semMolho', () => { const t = new THREE.DataTexture(new Uint8Array(4), 2, 2, THREE.RedFormat); t.needsUpdate = true; return t; });
interface Layers { uMask: { value: THREE.Texture }; uRaw: { value: number }; uMelt: { value: number }; uDone: { value: number }; uCut: { value: number }; uSweet: { value: number } }
function layered(mask: THREE.Texture, sweet = false): { m: THREE.MeshStandardMaterial; u: Layers } {
  const u: Layers = { uMask: { value: mask }, uRaw: { value: 0 }, uMelt: { value: 0 }, uDone: { value: 0 }, uCut: { value: 0 }, uSweet: { value: sweet ? 1 : 0 } };
  const m = new THREE.MeshStandardMaterial({ roughness: .8 }); m.customProgramCacheKey = () => 'pizza';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { tD: { value: dataTex() }, tS: { value: sweet ? chocoTex() : sauceTex() }, tC: { value: cheeseTex() }, tN: { value: cheeseN() }, tG: { value: gratedTex() }, tB: { value: bumps.soft() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCap; varying float vCap; varying vec3 vP; uniform float uDone, uCut;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vP = position; vCap = aCap; { float r = length(position.xz); transformed.y += min(uDone, 1.) * smoothstep(.02, .2, position.y) * (.012 + .05 * smoothstep(1.2, 1.4, r)); }
        if (aCap > .5 && uCut < .5) transformed = vec3(0., .01, 0.); // lado das fatias: escondido enquanto está inteira`); // a borda cresce no forno
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying float vCap; varying vec3 vP; uniform mat3 normalMatrix; uniform sampler2D uMask, tD, tS, tC, tN, tG, tB; uniform float uRaw, uMelt, uDone, uCut, uSweet;
        const float PX = 1. / 64.; float pzR; vec2 pzT;`)
      .replace('#include <map_fragment>', `
        vec2 q = vP.xz, uvI = vec2(q.x, -q.y) / 3.1 + .5, uvM = q / 3.1 + .5; float r = length(q); vec3 D = texture2D(tD, uvI).rgb;
        float A = smoothstep(0., 1., clamp(uDone * 1.4 - D.r * .4, 0., 1.)), B = smoothstep(0., 1., clamp((uDone - 1.) * 1.55 - D.r * .55, 0., 1.)), rim = smoothstep(1.16, 1.34, r);
        vec2 soft = texture2D(tB, uvI * 2.).rg * 2. - 1.; pzT = vec2(soft.x, -soft.y) * .22;
        // massa: creme e enfarinhada; assada fica dourada com manchas
        vec3 raw = mix(vec3(.80, .62, .39), vec3(.93, .80, .60), D.r * .6 + D.g * .4), gold = mix(vec3(.60, .265, .06), vec3(.38, .12, .022), smoothstep(.35, .8, D.r) * .75 + smoothstep(.2, .02, vP.y) * .5);
        gold = mix(gold, vec3(.26, .085, .025), smoothstep(.68, .84, D.r * .7 + D.g * .4) * .75); gold = mix(vec3(.66, .36, .12), gold, rim);
        raw = mix(raw, vec3(.93, .80, .60), uSweet * .4); gold = mix(gold, mix(vec3(.80, .50, .20), vec3(.62, .30, .085), smoothstep(.4, .85, D.r)), uSweet * .65); // doce: borda clara
        vec3 c = mix(raw, gold, A); pzR = .82;
        // molho
        float m0 = texture2D(uMask, uvM).r, m = m0, lim = r + (D.r - .5) * .13;
        float s = smoothstep(.36, .52, m + (D.g - .5) * .3) * smoothstep(1.27, 1.21, lim), edge = s * (1. - s) * 4.;
        vec2 gm = vec2(texture2D(uMask, uvM + vec2(PX, 0.)).r - texture2D(uMask, uvM - vec2(PX, 0.)).r, texture2D(uMask, uvM + vec2(0., PX)).r - texture2D(uMask, uvM - vec2(0., PX)).r);
        vec3 sc = texture2D(tS, uvI).rgb; sc = mix(sc, sc * mix(vec3(.72, .55, .5), vec3(.78, .68, .62), uSweet), A * .6); c = mix(c * (1. - edge * .25), sc, s); pzR = mix(pzR, mix(.36, mix(.42, .2, A), uSweet), s); pzT = mix(pzT, pzT * 1.9 - gm * 1.6, s);
        { float w = r * 17. - atan(q.y, q.x) + D.r * 4.; pzT += q / max(r, .05) * cos(w) * .22 * s * uSweet; // marca da colher no creme, com um fio de luz que cresce ao assar
          c = mix(c, vec3(.36, .16, .075), smoothstep(.7, 1., sin(w)) * smoothstep(.36, .62, D.r) * (.35 + .4 * A) * s * uSweet); }
        // queijo ralado, ainda cru
        vec4 g = texture2D(tG, uvI); float gk = g.a * smoothstep(0., .25, uRaw * 1.3 - D.g * .5 - .25) * smoothstep(1.25, 1.2, lim); c = mix(c, g.rgb, gk); pzR = mix(pzR, .62, gk);
        // queijo derretido
        float th = mix(1.1, .2 + .2 * (1. - s), uMelt), k = smoothstep(th - .06, th + .07, D.b) * smoothstep(1.265, 1.225, lim + (D.b - .5) * .04);
        vec3 cc = mix(vec3(.95, .78, .42), texture2D(tC, uvI).rgb, A); vec2 cn = texture2D(tN, uvI).rg * 2. - 1.;
        c = mix(c * (1. - k * (1. - k) * 1.2), cc, k); pzR = mix(pzR, .34, k); pzT = mix(pzT, vec2(cn.x, -cn.y) * .8, k);
        // corte lateral da fatia: miolo claro, base dourada
        float y = vP.y; vec3 in_ = mix(vec3(.90, .74, .50), vec3(.62, .33, .12), smoothstep(.035, .01, y)); in_ = mix(in_, sc, smoothstep(.07, .078, y) * step(r, 1.24) * s); in_ = mix(in_, cc, smoothstep(.088, .094, y) * step(r, 1.24) * uMelt);
        c = mix(c, in_, vCap); pzT *= 1. - vCap; pzR = mix(pzR, .8, vCap);
        // riscos do cortador
        float an = atan(q.y, q.x) / 1.0471976, dl = abs(fract(an + .5) - .5) * 1.0471976 * r; c = mix(c, c * vec3(.42, .26, .18), uCut * (1. - vCap) * smoothstep(.022, .008, dl) * step(.02, y));
        c = mix(c, mix(vec3(.05, .028, .018), vec3(.012), D.g), B * (.95 - .13 * D.b * k)); pzR = mix(pzR, .85, B);
        diffuseColor.rgb *= c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pzR;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + normalMatrix * vec3(pzT.x, 0., pzT.y));');
  };
  return { m, u };
}

// ---- massa ----
/** perfil da massa aberta: do centro em cima até o centro embaixo */
const PROF: [number, number][] = [[0, .1], [.3, .1], [.6, .1], [.88, .1], [1.08, .1], [1.2, .108], [1.27, .15], [1.33, .205], [1.4, .235], [1.47, .215], [1.53, .15], [1.545, .085], [1.52, .025], [1.44, 0], [0, 0]];
const RN = PROF.length;
const open_ = (i: number, a: number): V3 => {
  const [r, y] = PROF[i], c = Math.cos(a), s = Math.sin(a), k = smoothstep(1, 1.45, r), n = noise3(c * 1.9 + 9, s * 1.9 + 9, 1), b = noise3(c * 3.6 + 9, s * 3.6 + 9, 6), R = r * (1 + (n - .72) * .07 * k);
  return [c * R, y * (1 + (b - .5) * .5 * smoothstep(1.2, 1.4, r)), s * R];
};
const pow = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;
/** bola: levemente achatada, com o fundo assentado */
const ball_ = (i: number, a: number): V3 => {
  const f = i / (RN - 1) * PI, c = Math.cos(a), s = Math.sin(a), n = noise3(c * Math.sin(f) * 2 + 5, Math.cos(f) * 2 + 5, s * Math.sin(f) * 2 + 5) - .5, R = .7 * pow(Math.sin(f), .92) * (1 + n * .09), y = .5 + .5 * pow(Math.cos(f), .9);
  return [c * R, Math.max(0, y * 1.04 - .04) * (1 + n * .05), s * R];
};
/** meio do caminho: bolacha grossa de contorno torto */
const puck_ = (i: number, a: number): V3 => {
  const f = i / (RN - 1) * PI, c = Math.cos(a), s = Math.sin(a), R = 1.14 * pow(Math.sin(f), .62) * (1 + .05 * Math.cos(a * 2 + .6) + (noise3(c * 2 + 9, s * 2 + 9, 4) - .5) * .1); return [c * R, .17 + .17 * pow(Math.cos(f), .55), s * R];
};
/** Malha polar; as fatias vêm uma depois da outra no índice, cada uma com seus dois lados cortados. */
function polar(f: (i: number, a: number) => V3, sides: boolean) {
  const P: number[] = [], cap: number[] = [], I: number[] = [], at = (i: number, j: number) => (j % SEG) * RN + i;
  for (let j = 0; j < SEG; j++) for (let i = 0; i < RN; i++) { P.push(...f(i, j / SEG * TAU)); cap.push(0); }
  // lado cortado, um fio para dentro (não aparece com a pizza inteira): faixa entre o contorno de cima e o chão (um leque passaria por cima do recheio, porque a borda é mais alta)
  const side = (j: number, w: number) => { const b = P.length / 3; for (let i = 0; i < RN; i++) { const o = at(i, j) * 3, q = Math.min(1, 1.42 / (PROF[i][0] || 1)); P.push(P[o] * .987, P[o + 1] * .95, P[o + 2] * .987, P[o] * q, .002, P[o + 2] * q); cap.push(1, 1); if (i) { const k = b + i * 2; if (w) I.push(k - 2, k - 1, k, k, k - 1, k + 1); else I.push(k - 2, k, k - 1, k, k + 1, k - 1); } } return b; }, ends: [number, number][] = [];
  for (let n = 0; n < SLICES; n++) {
    for (let j = n * PER; j < (n + 1) * PER; j++) for (let i = 0; i < RN - 1; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); if (i) I.push(a, c, b); if (i < RN - 2) I.push(b, c, d); }
if (sides) for (const s of [0, 1]) ends.push([side((n + s) * PER, s), s]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aCap', new THREE.Float32BufferAttribute(cap, 1)); g.setIndex(I);
  // normais só da casca; os lados são planos
  const x = new THREE.BufferGeometry(); x.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); x.setIndex(sides ? shell(I) : I); weldNormals(x); const N = x.attributes.normal as THREE.BufferAttribute;
  ends.forEach(([b, s], e) => { const a = (Math.floor(e / 2) + s) * PER / SEG * TAU, w = s ? 1 : -1; for (let i = 0; i < RN * 2; i++) N.setXYZ(b + i, -Math.sin(a) * w, 0, Math.cos(a) * w); });
  g.setAttribute('normal', N); return g;
}
const shell = (I: number[]) => I.filter((_, k) => { const t = k - k % 3; return I[t] < SEG * RN && I[t + 1] < SEG * RN && I[t + 2] < SEG * RN; });

const flour = () => { const o = new THREE.Mesh(share('farinha', () => new THREE.PlaneGeometry(4.5, 4.5).rotateX(-PI / 2)), memo('pizza:farinhaM', () => new THREE.MeshStandardMaterial({ map: flourTex(), transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }))); o.position.y = .004; o.receiveShadow = true; o.userData.noShadow = true; return o; };
export interface DoughObj { obj: THREE.Group; setOpen(k: number): void }
export function makeDough(): DoughObj {
  const g = share('massa', () => {
    const g = polar(open_, false), b = polar(ball_, false), p = polar(puck_, false); g.morphAttributes.position = [b.attributes.position, p.attributes.position]; g.morphAttributes.normal = [b.attributes.normal, p.attributes.normal];
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .4, 0), 1.75); return g;
  }), { m } = memo('pizza:massaM', () => layered(blank())), o = mesh(g, m), c = contact(1), w = o.morphTargetInfluences!; let last = -1;
  const setOpen = (k: number) => {
    k = clamp(k, 0, 1); if (k === last) return; last = k; const a = clamp(k * 2, 0, 1), b = clamp(k * 2 - 1, 0, 1); w[0] = 1 - a; w[1] = a * (1 - b); const r = (k < .5 ? mix(.66, 1.14, a) : mix(1.14, 1.52, b)) * 1.3; c.scale.set(r, 1, r);
  };
  setOpen(0); return { obj: group(flour(), c, o), setOpen };
}

// ---- fatiar e servir ----
interface Unit { /** casca e folhas: somem quando é servido */ gone?: boolean; piece: number; g: Geo; side: number; x: number; z: number; face: V3; spin: number; at: V3; to: V3; q: THREE.Quaternion }
type Pose = [x: number, z: number, side: number, face: V3, spin: number, lift: number];
const unit = (piece: number, g: Geo, [x, z, side, face, spin, lift]: Pose): Unit => {
  g.computeBoundingBox(); const c = g.boundingBox!.getCenter(new THREE.Vector3()), v = new THREE.Vector3(); g.translate(-c.x, -c.y, -c.z); g.computeBoundingSphere(); g.userData.shared = true;
  const q = new THREE.Quaternion().setFromUnitVectors(v.set(side, 0, 0), new THREE.Vector3(...face).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), spin)), p = g.attributes.position; let low = 9;
  for (let i = 0; i < p.count; i++) low = Math.min(low, v.fromBufferAttribute(p, i).applyQuaternion(q).y); return { piece, g, side, x, z, face, spin, at: c.toArray() as V3, to: [x, lift - low, z], q };
};
interface Plan { cuts: number[]; size: { top: number; half: number }[]; units: Unit[] }
function assemble(id: TopId, plan: Plan, m: THREE.Material): Food {
  const obj = new THREE.Group(), P = plan.units, n = P.length, N = plan.cuts.length, gaps = plan.cuts.map(() => 0), offs = [...gaps, 0], one = new THREE.Quaternion(), ms = P.map(u => { const o = mesh(u.g, m); obj.add(o); return o; }); let sv = 0;
  const apply = () => {
    let x = 0; for (let i = 0; i < N; i++) x -= gaps[i] / 2; for (let i = 0; i <= N; i++) { offs[i] = x; x += gaps[i] ?? 0; }
    for (let i = 0; i < n; i++) { const u = P[i]; if (u.gone) { const s = 1 - smoothstep(0, .35, sv); ms[i].visible = s > .01; ms[i].scale.setScalar(Math.max(.01, s)); ms[i].position.set(u.at[0] + offs[u.piece], u.at[1], u.at[2]); continue; }
      const k = smooth(clamp(sv * 1.5 - i / n * .5, 0, 1)); ms[i].position.set(mix(u.at[0] + offs[u.piece], u.to[0], k), mix(u.at[1], u.to[1], k) + Math.sin(k * PI) * .3, mix(u.at[2], u.to[2], k)); ms[i].quaternion.slerpQuaternions(one, u.q, k); }
  };
  apply();
  const cut: CutParts = {
    cuts: [...plan.cuts], setGaps(g) { for (let i = 0; i < N; i++) gaps[i] = g[i] ?? 0; apply(); },
    cutX: i => plan.cuts[i] + offs[i] + gaps[i] / 2, cutSize: i => ({ ...plan.size[i] }), serve(k) { sv = clamp(k, 0, 1); apply(); },
  };
  return { obj, id, done: 1, setDone() { /* o recheio só assa em cima da pizza */ }, cut };
}

// ---- calabresa ----
/** raio da calabresa (o mesmo da rodela), comprimento da metade e quanto o fatiador gasta dela */
export const PEP = { r: .247, l: .95, cut: .72 };
/** Meia calabresa em pé: a ponta cortada em y=0, a ponta amarrada em cima. Casca sem tampa: a face cortada é `pepFaceG`. */
export const pepHalfG = () => share('pepMeia', () => {
  const { r: R, l: L } = PEP, ys = [...Array.from({ length: 14 }, (_, i) => i * (L - .19) / 13), L - .14, L - .09, L - .05, L - .025, L - .008, L], n = 32, b = new Buf(), c = new THREE.Color(), A = new THREE.Color(1.5, 1.5, 1.5), D = col('#c08a80'), F = new THREE.Color(1.9, 2.6, 2.2); // F = gordurinha aparecendo na pele
  for (const y of ys) for (let j = 0; j <= n; j++) {
    const a = j / n * TAU, e = clamp((L - y) / .17, 0, 1), k = Math.sqrt(1 - (1 - e) ** 2), pinch = (1 - e) ** 2 * .1 * Math.cos(a * 9), q = R * k * (1 + pinch + (noise3(y * 3 + 9, Math.cos(a) * 1.6 + 9, Math.sin(a) * 1.6 + 9) - .5) * .05), x = Math.cos(a) * q, z = Math.sin(a) * q;
    b.v([x, y, z], [0, 0, 0], SKIN_UV, c.copy(A).lerp(D, clamp(noise3(y * 4 + 3, x * 7 + 9, z * 7 + 9) * .7 + (y > L - .04 ? .5 : 0), 0, 1)).lerp(F, smoothstep(.66, .8, noise3(y * 13 + 3, x * 13 + 9, z * 13 + 9)) * .5));
  }
  for (let i = 0; i < ys.length - 1; i++) for (let j = 0; j < n; j++) { const p = i * (n + 1) + j, q = p + n + 1; b.I.push(p, q, p + 1, q, q + 1, p + 1); }
  const g = tidy(b.geo()); weldNormals(g); return g;
});
/** Face cortada, virada para baixo. */
export const pepFaceG = () => share('pepFace', () => { const g = new THREE.CircleGeometry(PEP.r * .99, 28).rotateX(PI / 2); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; });
/** A rodela da pizza e o material da calabresa: os mesmos no fatiador, na tigela e em cima da pizza. */
export const pepSliceG = () => TOPG.pepperoni(), pepM = () => topM('pepperoni'), tomSliceG = () => TOPG.tomato(), tomM = () => topM('tomato');

// ---- cogumelo ----
/** perfil [raio, eixo]: do topo do chapéu ao pé */
const CAPJ = 6, MUSH: [number, number][] = [[0, -.36], [.14, -.35], [.26, -.305], [.36, -.215], [.425, -.1], [.448, -.02], [.45, .03], [.425, .095], [.375, .115], [.29, .085], [.19, .06], [.15, .085], [.135, .2], [.14, .33], [.168, .41], [.15, .455], [0, .47]];
/** contorno [y, eixo] do cogumelo cortado em x: um lado desce, o outro volta */
function section(x: number, prof = MUSH, peak = CAPJ): [number, number][] {
  const X = Math.abs(x), half = prof.map(([r, a], j): [number, number] => {
    if (r > X) return [Math.sqrt(r * r - X * X), a]; const d = j < peak ? -1 : 1; let i = peak; while (prof[i + d] && prof[i + d][0] > X) i += d;
    const p = prof[i], q = prof[i + d] ?? p, k = p[0] === q[0] ? 0 : clamp((p[0] - X) / (p[0] - q[0]), 0, 1); return [0, mix(p[1], q[1], k)];
  });
  return [...half, ...half.slice(1, -1).reverse().map(([y, a]): [number, number] => [-y, a])];
}
interface Shape { prof: [number, number][]; peak: number; /** cor em `c`, devolve a uv da casca */ look(j: number, x: number, y: number, a: number, c: THREE.Color): readonly number[]; face(y: number, a: number): readonly number[] }
const MW_ = col('#fff6e6'), MT = col('#c99a68'), MG = col('#8a5a38');
const MUSHROOM: Shape = { prof: MUSH, peak: CAPJ, face: MU, look(j, x, y, a, c) { c.copy(MW_); if (j <= CAPJ + 1) c.lerp(MT, .35 + .5 * noise3(x * 6 + 9, y * 6 + 9, a * 6 + 9) + (j < 4 ? .12 : 0)); else if (j < 11) c.lerp(MG, .85); return SKIN_UV; } };
const mushSlab = (xs: number[], lo: boolean, hi: boolean) => slab(xs, lo, hi, MUSHROOM);
/** Pedaço de cogumelo ou morango entre as seções dadas, com tampas onde pedir. Eixo em z, corte em x. */
function slab(xs: number[], lo: boolean, hi: boolean, S: Shape) {
  const O = S.prof, b = new Buf(), n = section(0, O, S.peak).length, M = O.length, c = new THREE.Color();
  xs.forEach(x => section(x, O, S.peak).forEach(([y, a], i) => {
    const j = i < M ? i : 2 * M - 2 - i, p = O[Math.max(0, j - 1)], q = O[Math.min(M - 1, j + 1)], nr = q[1] - p[1], na = -(q[0] - p[0]), l = 1 / (Math.hypot(nr, na) || 1), r = Math.hypot(x, y) || 1e-3;
    c.set('#fff'); const uv = S.look(j, x, y, a, c); b.v([x, y, a], [nr * l * x / r, nr * l * y / r, na * l], uv, c);
  }));
  for (let k = 0; k < xs.length - 1; k++) for (let i = 0; i < n; i++) { const p = k * n + i, q = k * n + (i + 1) % n, P = p + n, Q = q + n; b.I.push(p, q, P, P, q, Q); }
  const cap = (x: number, s: number) => { const o = section(x, O, S.peak), k = b.P.length / 3, pts = o.map(([y, a]) => new THREE.Vector2(y, a)); o.forEach(([y, a]) => b.v([x, y, a], [s, 0, 0], S.face(y, a))); for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) { const [e, f, g] = t.map(i => pts[i]), up = (f.x - e.x) * (g.y - e.y) - (f.y - e.y) * (g.x - e.x) > 0; if (up === s > 0) b.I.push(k + t[0], k + t[1], k + t[2]); else b.I.push(k + t[0], k + t[2], k + t[1]); } };
  if (lo) cap(xs[0], -1); if (hi) cap(xs[xs.length - 1], 1); return tidy(b.geo());
}
function mushPlan(): Plan {
  const E = [.22, .3, .37, .42, .445, .4499], tilt = .5, lie = new THREE.Matrix4().makeTranslation(0, .425, -.02).multiply(new THREE.Matrix4().makeRotationX(tilt)), neg = (l: number[]) => l.map(v => -v).reverse();
  const parts: [number, number[], Pose][] = [[0, neg(E), [-.4, -.34, 1, [-.3, 1, .3], .2, 0]], [1, neg([.11, .134, .172, .22]), [-.37, .2, 1, [-.3, 1, .3], PI / 2 - .3, .02]], [1, neg([0, .06, .11]), [.0, .02, 1, [-.05, 1, .3], PI / 2, .1]], [2, [0, .06, .11], [.38, .2, -1, [.3, 1, .3], PI / 2 + .3, .04]], [2, [.11, .134, .172, .22], [.07, -.4, -1, [0, 1, .15], PI / 2 + .5, .0]], [3, E, [.46, -.32, -1, [.3, 1, .3], 0, .02]]];
  const units = parts.map(([p, xs, pose], i) => unit(p, mushSlab(xs, i > 0, i < 5).applyMatrix4(lie), pose)), cuts = [-.22, 0, .22], v = new THREE.Vector3();
  return { cuts, units, size: cuts.map(x => { let top = 0, half = 0; for (const [y, a] of section(x)) { v.set(0, y, a).applyMatrix4(lie); top = Math.max(top, v.y); half = Math.max(half, Math.abs(v.z)); } return { top, half }; }) };
}

// ---- presunto, azeitona, morango e banana ----
// textura: metade esquerda = face cortada, metade direita = casca; o canto é branco, para peças só com cor de vértice
const WHITE = [.006, .006], face = (a: number, b: number) => [.25 + a * .24, .5 + b * .48], skin = (s: number, t: number) => [.51 + s * .48, .01 + t * .98];
const duo = (key: string, cut: (g: CanvasRenderingContext2D, r: () => number) => void, peel: (g: CanvasRenderingContext2D, r: () => number) => void) => drawTex('pizza:' + key, 512, 256, g => {
  const r = rng(17), box = (x: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x, 0, 256, 256); g.clip(); f(); g.restore(); };
  box(0, () => { g.translate(128, 128); g.scale(123, 123); cut(g, r); }); box(256, () => { g.translate(256, 0); peel(g, r); }); g.fillStyle = '#fff'; g.fillRect(0, 246, 10, 10);
});
const blob = (g: CanvasRenderingContext2D, r: () => number, x: number, y: number, k: number, c: string) => { g.fillStyle = c; g.beginPath(); for (let j = 0; j < 8; j++) { const t = j / 8 * TAU, q = k * (.65 + r() * .6); g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } g.fill(); };
/** quadrado de cantos bem redondos, o contorno do presunto */
const sq = (v: number) => pow(v, .5);
const hamTex = () => duo('presunto', (g, r) => {
  const box = (k: number, c: string) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 60; i++) { const a = i / 60 * TAU; g.lineTo(sq(Math.cos(a)) * k, sq(Math.sin(a)) * k); } g.fill(); };
  g.fillStyle = '#c07a52'; g.fillRect(-1.1, -1.1, 2.2, 2.2); box(.93, '#fff0e2'); box(.81, '#f3a7a6'); g.lineCap = 'round';
  for (let i = 0; i < 34; i++) blob(g, r, (r() - .5) * 1.4, (r() - .5) * 1.4, .06 + r() * .12, r() > .5 ? 'rgba(226,122,128,.3)' : 'rgba(252,196,190,.4)');
  for (let i = 0; i < 9; i++) { const x = (r() - .5) * 1.2, y = (r() - .5) * 1.2, a = r() * 7; g.strokeStyle = 'rgba(255,232,222,.75)'; g.lineWidth = .02 + r() * .025; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * .15, y + Math.sin(a) * .15, x + Math.cos(a + .7) * .3, y + Math.sin(a + .7) * .3); g.stroke(); }
}, (g, r) => { // casca dourada riscada em losangos
  g.fillStyle = '#dc8c7e'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 60; i++) blob(g, r, r() * 256, r() * 256, 10 + r() * 20, r() > .5 ? 'rgba(190,96,74,.3)' : 'rgba(244,176,160,.35)');
  for (const [w, c, o] of [[7, 'rgba(250,206,186,.55)', 2.5], [3.4, 'rgba(142,66,44,.8)', 0]] as const) { g.strokeStyle = c; g.lineWidth = w; for (let i = -8; i < 16; i++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(i * 36 + o, s > 0 ? 0 : 256); g.lineTo(i * 36 + 144 + o, s > 0 ? 256 : 0); g.stroke(); } }
});
const BERRY: [number, number][] = [[0, -.33], [.12, -.355], [.24, -.345], [.335, -.285], [.385, -.19], [.392, -.09], [.365, .05], [.305, .19], [.22, .32], [.13, .41], [.055, .45], [0, .46]], BPEAK = 5;
const berryTex = () => duo('morango', (g, r) => {
  const out = section(0, BERRY, BPEAK), heart = (k: number, c: string | CanvasGradient) => { g.fillStyle = c; g.beginPath(); for (const [y, a] of out) g.lineTo(y / .45 * k, (a - .06) / .45 * k - .02 * (1 - k)); g.fill(); };
  g.fillStyle = '#c51c17'; g.fillRect(-1.1, -1.1, 2.2, 2.2); const f = g.createRadialGradient(0, -.1, .08, 0, -.05, .85); f.addColorStop(0, '#ffd9c8'); f.addColorStop(.45, '#fb9f8c'); f.addColorStop(.8, '#ee5b4b'); f.addColorStop(1, '#d92f24'); heart(.83, f);
  g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + r() * .1, q = .5 + r() * .12; g.strokeStyle = 'rgba(255,232,220,.6)'; g.lineWidth = .022; g.beginPath(); g.moveTo(Math.cos(a) * .2, Math.sin(a) * .3 - .08); g.lineTo(Math.cos(a) * q, Math.sin(a) * q - .06); g.stroke(); }
  g.fillStyle = '#fff3e6'; g.beginPath(); g.moveTo(0, .42); g.bezierCurveTo(-.34, .08, -.34, -.5, 0, -.52); g.bezierCurveTo(.34, -.5, .34, .08, 0, .42); g.fill(); g.fillStyle = '#f7b3a0'; g.beginPath(); g.ellipse(0, -.12, .065, .24, 0, 0, 7); g.fill();
}, (g, r) => { // pele com as sementinhas: x = do cabo à ponta, y = em volta
  const f = g.createLinearGradient(0, 0, 256, 0); f.addColorStop(0, '#d8422e'); f.addColorStop(.16, '#cf2219'); f.addColorStop(1, '#bd1613'); g.fillStyle = f; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 10; i++) for (let j = 0; j < 8; j++) { const x = 14 + i * 25 + r() * 4, y = (j + (i % 2 ? .25 : .75)) * 32 + r() * 5; g.fillStyle = 'rgba(120,8,8,.55)'; g.beginPath(); g.ellipse(x, y, 8, 7, 0, 0, 7); g.fill(); g.fillStyle = '#f3c65a'; g.beginPath(); g.ellipse(x + .5, y, 5, 3, 0, 0, 7); g.fill(); }
});
const banTex = () => duo('banana', (g, r) => {
  const f = g.createRadialGradient(0, 0, .1, 0, 0, 1); f.addColorStop(0, '#f3d995'); f.addColorStop(.42, '#f7e4ae'); f.addColorStop(.6, '#fdf2cf'); f.addColorStop(.88, '#fbeec6'); f.addColorStop(1, '#e8c878'); g.fillStyle = f; g.fillRect(-1.1, -1.1, 2.2, 2.2); g.lineCap = 'round';
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; g.strokeStyle = 'rgba(200,146,66,.7)'; g.lineWidth = .05; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * .4, Math.sin(a) * .4); g.stroke(); for (const d of [-.42, 0, .42]) { const q = .27 + (d ? .03 : .1), b = a + PI / 3 + d; g.fillStyle = '#6b4322'; g.beginPath(); g.ellipse(Math.cos(b) * q, Math.sin(b) * q, .06, .034, b, 0, 7); g.fill(); } }
  for (let i = 0; i < 40; i++) { const a = r() * 7; g.strokeStyle = 'rgba(224,190,120,.35)'; g.lineWidth = .02; g.beginPath(); g.moveTo(Math.cos(a) * .58, Math.sin(a) * .58); g.lineTo(Math.cos(a) * .9, Math.sin(a) * .9); g.stroke(); }
}, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); });

type Ring = (i: number, j: number) => V3;
/** Casca de seções fechadas ao longo de x; devolve quem copia só o trecho pedido (as normais vêm da casca inteira, então a emenda não aparece). */
function loft(m: number, n: number, ring: Ring, look: (p: V3, i: number, j: number, c: THREE.Color) => readonly number[], flip = false) {
  const f = new Buf(), c = new THREE.Color(); for (let i = 0; i < m; i++) for (let j = 0; j <= n; j++) { const p = ring(i, j % n); c.set('#fff'); f.v(p, [0, 0, 0], look(p, i, j, c), c); }
  const quad = (o: number[], p: number, q: number) => { if (flip) o.push(p, p + 1, q, q, p + 1, q + 1); else o.push(p, q, p + 1, q, q + 1, p + 1); }; for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) quad(f.I, i * (n + 1) + j, (i + 1) * (n + 1) + j);
  const g = f.geo(); weldNormals(g); const N = g.attributes.normal.array;
  return (b: Buf, a: number, e: number) => {
    const k = b.P.length / 3, v0 = a * (n + 1), v1 = (e + 1) * (n + 1); for (let i = v0 * 3; i < v1 * 3; i++) { b.P.push(f.P[i]); b.N.push(N[i]); b.C.push(f.C[i]); } for (let i = v0 * 2; i < v1 * 2; i++) b.U.push(f.U[i]);
    for (let i = 0; i < e - a; i++) for (let j = 0; j < n; j++) quad(b.I, k + i * (n + 1) + j, k + (i + 1) * (n + 1) + j);
  };
}
/** Face cortada: anéis de fora para dentro (o último pode ser um ponto só). `s` = lado para onde olha. */
function lid(b: Buf, n: number, s: number, rings: ((j: number) => V3)[], look: (p: V3, i: number, c: THREE.Color) => readonly number[], up = 0) {
  const k = b.P.length / 3, c = new THREE.Color(), l = Math.hypot(1, up); rings.forEach((f, i) => { for (let j = 0; j <= n; j++) { const p = f(j % n); c.set('#fff'); b.v(p, [s / l, up / l, 0], look(p, i, c), c); } });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 1; j <= n; j++) { const o = k + i * (n + 1) + j, q = o + n + 1; if (s > 0) b.I.push(q, o, o - 1, q, o - 1, q - 1); else b.I.push(q, o - 1, o, q, q - 1, o - 1); }
}
/** monte de oito fatias */
const HEAP: Pose[] = [[-.02, -.1, 1, [-.35, 1, .5], 0, .1], [-.42, -.2, 1, [-.3, 1, .25], .5, 0], [-.4, .2, 1, [-.35, 1, .3], 2, .05], [-.03, .38, 1, [-.1, 1, .4], 1, .02], [.35, .22, 1, [.25, 1, .35], 4, .06], [.43, -.18, -1, [.3, 1, .2], 3, .02], [.04, -.42, -1, [.05, 1, .3], 2, 0], [.08, .02, -1, [.3, 1, .6], 1, .16]];
const PIECE = [0, 0, 1, 1, 2, 2, 3, 3];
/** Presunto: peça de cantos redondos, com a ponta já cortada mostrando o rosa. */
function hamPlan(): Plan {
  const xs = [-.6, -.59, -.45, -.3, -.15, 0, .15, .3, .46, .57, .62, .645, .65], K = [.985, 1, 1, 1, 1, 1, 1, 1, 1, .975, .88, .6, .001], n = 36, H = .29, cutsAt = [0, 2, 3, 4, 5, 6, 7, 8, 12];
  const ring: Ring = (i, j) => { const a = j / n * TAU, x = xs[i], w = K[i] * (1 + (noise3(x * 3 + 9, Math.cos(a) * 1.5 + 9, Math.sin(a) * 1.5 + 9) - .5) * .06), y = sq(Math.sin(a)) * H * w; return [x + clamp((-.3 - x) / .3, 0, 1) * y * .85, H + y, sq(Math.cos(a)) * H * w]; };
  const rind = loft(xs.length, n, ring, (p, _i, j) => skin(p[0] / 1.3 + .5, (j / n + .25) % 1 === 0 && j ? 1 : Math.abs((j / n + .25) % 1 * 2 - 1))), look = (p: V3) => face(p[2] / H, (p[1] - H) / H);
  const units = HEAP.map((p, u) => {
    const [a, e] = [cutsAt[u], cutsAt[u + 1]], b = new Buf(); rind(b, a, e); const flat = (i: number, s: number, up = 0) => lid(b, n, s, [j => ring(i, j), () => [xs[i], H, 0]], look, up);
    flat(a, -1, a ? 0 : .85); if (u < 7) flat(e, 1); return unit(PIECE[u], tidy(b.geo()), [p[0], p[1], p[2], p[3], [.1, .5, -.3, .2, .7, .3, -.2, .15][u], p[5]]);
  }), cuts = [-.3, 0, .3]; return { cuts, units, size: cuts.map(() => ({ top: H * 2, half: H })) };
}
const OLV = { skin: '#76852a', dark: '#4d5a18', flesh: '#c3c566', hole: '#3c4212' };
/** Azeitona verde sem caroço: o furo atravessa e aparece na ponta, virado para cima. */
function olivePlan(): Plan {
  const A = .45, B = .3, n = 24, q0 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(-.766, .5, .4).normalize()), v = new THREE.Vector3(), rho = .29, U = [-.22, -.16, -.08, 0, .08, .16, .28], cutsAt = [0, 4, 5, 6, 7, 8, 9, 10, 13];
  const ball = (u: number, a: number) => { const k = Math.sqrt(1 - u * u); return v.set(u, k * Math.sin(a), k * Math.cos(a)); }, put = (p: THREE.Vector3): V3 => [p.x * A, B + p.y * B, p.z * B], w = new THREE.Vector3();
  const mouth = (a: number) => ball(-Math.cos(rho), a).applyQuaternion(q0); // boca do furo na ponta esquerda
  const ring: Ring = (i, j) => { const a = j / n * TAU; if (i < 4) { w.copy(ball(U[0] / A, a)); return put(mouth(a).lerp(w, [0, .22, .5, .78][i]).normalize()); } return put(ball(i < 11 ? U[i - 4] / A : [.8, .895, Math.cos(rho)][i - 11], a)); };
  const hole: Ring = (i, j) => { const a = j / n * TAU, h = .098; if (i > 0 && i < 8) return [U[i - 1], B + h * Math.sin(a), h * Math.cos(a)]; return i ? [A * Math.cos(rho), B + h * Math.sin(a), h * Math.cos(a)] : put(mouth(a)); };
  const S = col(OLV.skin), D = col(OLV.dark), F = col(OLV.flesh), O = col(OLV.hole), out = loft(14, n, ring, (p, i, _j, c) => { c.copy(S).lerp(D, clamp(noise3(p[0] * 7 + 5, p[1] * 7 + 5, p[2] * 7 + 5) * 1.1 - .15, 0, 1)); if (i === 0 || i === 13) c.lerp(F, .55); return WHITE; }), tun = loft(9, n, hole, (_p, i, _j, c) => { c.copy(O); if (i === 0 || i === 8) c.lerp(F, .25); return WHITE; }, true);
  const units = HEAP.map((p, u) => {
    const [a, e] = [cutsAt[u], cutsAt[u + 1]], b = new Buf(); out(b, a, e); tun(b, u, u + 1);
    const flat = (i: number, k: number, s: number) => { const at = (t: number) => (j: number): V3 => { const P = ring(i, j), Q = hole(k, j); return [P[0], mix(P[1], Q[1], t), mix(P[2], Q[2], t)]; }; lid(b, n, s, [at(0), at(.13), at(.2), at(.86), at(1)], (_p, t, c) => { c.copy(t < 2 ? S : F); if (t === 4) c.lerp(O, .6); return WHITE; }); };
    if (u) flat(a, u, -1); if (u < 7) flat(e, u + 1, 1); return unit(PIECE[u], tidy(b.geo()), [p[0] * .86, p[1] * .86, p[2], p[3], p[4], p[5]]);
  }), cuts = [-.16, 0, .16]; return { cuts, units, size: cuts.map(x => ({ top: B + B * Math.sqrt(1 - (x / A) ** 2), half: B * Math.sqrt(1 - (x / A) ** 2) })) };
}
/** Morango deitado, folhas para trás; as folhas saem quando é servido. */
const berryLook = (y: number, a: number) => face(y / .45, -(a - .06) / .45);
const berrySlab = (xs: number[], lo: boolean, hi: boolean) => slab(xs, lo, hi, { prof: BERRY, peak: BPEAK, face: berryLook, look: (_j, x, y, a) => skin((a + .33) / .8, Math.atan2(Math.abs(y), x) / PI) });
function leaf(b: Buf, a: number, L: number, w: number) {
  const c = Math.cos(a), s = Math.sin(a), G = col('#86bf56'), D = col('#5b9a40'), at = (r: number, t: number, z: number): V3 => [c * r - s * t, s * r + c * t, z], mid = [[.0, -.4], [.4, -.445], [.75, -.4], [1, -.31]], W = [.35, 1, .7, 0];
  for (const f of [-1, 1]) { const k = b.P.length / 3; mid.forEach(([r, z], i) => { for (const t of [-1, 0, 1]) b.v(at(r * L, t * w * W[i], z + (t ? .025 : 0) + f * .006), [c * .3 * f, s * .3 * f, f], WHITE, t ? G : D); if (i) for (const o of [0, 1]) { const p = k + (i - 1) * 3 + o, q = p + 3; if (f > 0) b.I.push(p, q, p + 1, p + 1, q, q + 1); else b.I.push(p, p + 1, q, p + 1, q + 1, q); } }); }
}
function berryPlan(): Plan {
  const E = [.19, .255, .31, .355, .38, .3919], lie = new THREE.Matrix4().makeTranslation(0, .39, -.04).multiply(new THREE.Matrix4().makeRotationX(.24)), neg = (l: number[]) => l.map(v => -v).reverse();
  const parts: [number, number[], Pose][] = [[0, neg(E), [-.42, -.36, 1, [-.3, 1, .3], -PI / 2 + .3, 0]], [1, neg([.1, .15, .19]), [-.36, .2, 1, [-.3, 1, .3], -PI / 2 + .35, .02]], [1, neg([0, .05, .1]), [.02, -.02, 1, [-.05, 1, .3], -PI / 2, .1]], [2, [0, .05, .1], [.38, .2, -1, [.3, 1, .3], PI / 2 - .35, .04]], [2, [.1, .15, .19], [.06, -.42, -1, [0, 1, .15], PI / 2 - .5, 0]], [3, E, [.46, -.34, -1, [.3, 1, .3], PI / 2, .02]]];
  const units = parts.map(([p, xs, pose], i) => unit(p, berrySlab(xs, i > 0, i < 5).applyMatrix4(lie), pose)), B4 = [0, 1, 2, 3].map(() => new Buf()), r = rng(5);
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .2, L = .36 + r() * .06, x = Math.cos(a) * L * .55; leaf(B4[x < -.19 ? 0 : x < 0 ? 1 : x < .19 ? 2 : 3], a, L, .085); }
  const st = tube([[.03, 0, -.38], [.035, .01, -.47], [.06, .04, -.55]], .032, 4, 7), sb = B4[2], k = sb.P.length / 3, sp = st.attributes.position, sn = st.attributes.normal, sc = col('#7da350'); for (let i = 0; i < sp.count; i++) sb.v([sp.getX(i), sp.getY(i), sp.getZ(i)], [sn.getX(i), sn.getY(i), sn.getZ(i)], WHITE, sc); for (const i of st.index!.array) sb.I.push(i + k);
  B4.forEach((b, p) => { if (b.I.length) units.push({ ...unit(p, tidy(b.geo()).applyMatrix4(lie), [0, 0, 1, [1, 0, 0], 0, 0]), gone: true }); });
  const cuts = [-.19, 0, .19], v = new THREE.Vector3(); return { cuts, units, size: cuts.map(x => { let top = 0, half = 0; for (const [y, a] of section(x, BERRY, BPEAK)) { v.set(0, y, a).applyMatrix4(lie); top = Math.max(top, v.y); half = Math.max(half, Math.abs(v.z)); } return { top, half }; }) };
}
/** Banana com casca; a casca some quando ela é servida, e ficam as rodelas. */
function bananaPlan(): Plan {
  const n = 25, R = .225, T = .028, cz = (x: number) => .1 - .5 * x * x, key = (x: number, l: [number, number][]) => { for (let i = 1; i < l.length; i++) if (x <= l[i][0]) return mix(l[i - 1][1], l[i][1], smooth((x - l[i - 1][0]) / (l[i][0] - l[i - 1][0]))); return l[l.length - 1][1]; };
  const rad = (x: number) => key(x, [[-.72, .001], [-.71, .034], [-.67, .05], [-.42, R * .97], [0, R], [.42, R * .97], [.67, .062], [.8, .05], [.815, .058], [.82, .001]]);
  const px = [-.72, -.71, -.67, -.6, -.52, -.44, -.36, -.18, 0, .18, .36, .44, .52, .6, .67, .74, .8, .815, .82], cutP = [0, 6, 8, 10, 18], fx = [-.6, -.59, -.565, -.53, -.36, -.18, 0, .18, .36, .53, .565, .59, .6], cutF = [0, 3, 4, 5, 6, 7, 8, 9, 12];
  const at = (x: number, a: number, r: number): V3 => [x, R + Math.sin(a) * r, cz(x) + Math.cos(a) * r], ring: Ring = (i, j) => { const a = j / n * TAU, x = px[i]; return at(x, a, rad(x) * (1 + .055 * Math.cos(a * 5 - PI / 2 * 5))); };
  const inner: Ring = (i, j) => { const x = fx[i], e = clamp((Math.abs(x) - .5) / .1, 0, 1); return at(x, j / n * TAU, Math.max(.001, (rad(x) - T) * Math.sqrt(1 - e * e))); };
  const Y = col('#f4c62e'), Y2 = col('#e3a91c'), G = col('#a9b23a'), K = col('#5a3a1e'), W = col('#f6e6b8'), P = col('#fff0bd');
  const peel = loft(px.length, n, ring, (p, i, j, c) => { const x = p[0]; c.copy(Y).lerp(Y2, clamp(noise3(x * 5 + 5, p[1] * 9, p[2] * 9) * .7 + (Math.cos(j / n * TAU * 5 - PI / 2 * 5) > .7 ? .3 : 0), 0, 1)).lerp(G, smoothstep(.52, .7, x) * .6); if (i < 3 || i > 15) c.lerp(K, .85); return WHITE; }), flesh = loft(fx.length, n, inner, (_p, _i, _j, c) => { c.copy(W); return WHITE; });
  const units: Unit[] = HEAP.map((p, u) => {
    const [a, e] = [cutF[u], cutF[u + 1]], b = new Buf(); flesh(b, a, e); const flat = (i: number, s: number) => { const x = fx[i], q = rad(x) - T; lid(b, n, s, [j => inner(i, j), () => at(x, 0, 0)], p => face((p[2] - cz(x)) / q, (p[1] - R) / q)); };
    if (u) flat(a, -1); if (u < 7) flat(e, 1); return unit(PIECE[u], tidy(b.geo()), [p[0] * .88, p[1] * .88, p[2], p[3], p[4], p[5]]);
  });
  for (let p = 0; p < 4; p++) {
    const b = new Buf(), a = cutP[p], e = cutP[p + 1]; peel(b, a, e); const flat = (i: number, s: number) => lid(b, n, s, [j => ring(i, j), j => at(px[i], j / n * TAU, rad(px[i]) - T)], (_p, _i, c) => { c.copy(P); return WHITE; });
    if (p) flat(a, -1); if (p < 3) flat(e, 1); units.push({ ...unit(p, tidy(b.geo()), [0, 0, 1, [1, 0, 0], 0, 0]), gone: true });
  }
  const cuts = [-.36, 0, .36]; return { cuts, units, size: cuts.map(x => ({ top: R + rad(x), half: rad(x) + Math.abs(cz(x)) })) };
}
/** três rodelinhas de azeitona encostadas, furo vazado */
function oliveRings() {
  const l: Geo[] = [], S = col(OLV.skin), D = col(OLV.dark), F = col(OLV.flesh), O = col(OLV.hole);
  [[-.115, -.09, .14, .0, .08], [.13, -.06, .15, .03, -.12], [-.01, .14, .145, .012, .05]].forEach(([x, z, R, y, t], i) => {
    const h = R * .4, p: [number, number][] = [[h, -.02], [R * .93, -.02], [R, 0], [R, .035], [R * .95, .055], [R * .86, .06], [R * .8, .06], [h * 1.12, .058], [h, .045], [h, -.02]], b = new Buf(), n = 18, c = new THREE.Color();
    for (let j = 0; j <= n; j++) p.forEach(([r, q], k) => { const a = j / n * TAU, w = 1 + (noise3(Math.cos(a) + 5, Math.sin(a) + 5, i * 3) - .5) * .08; c.copy(k < 6 ? S : F); if (k < 2) c.copy(D); if (k > 7) c.copy(O); b.v([Math.cos(a) * r * w, q, Math.sin(a) * r], [0, 1, 0], WHITE, c); });
    for (let j = 0; j < n; j++) for (let k = 0; k < p.length - 1; k++) { const o = j * p.length + k, q = o + p.length; b.I.push(o, o + 1, q, o + 1, q + 1, q); } const g = tidy(b.geo()); weldNormals(g); l.push(g.rotateZ(t).translate(x, y, z));
  }); return mergeGeometries(l)!;
}
/** a rodela usa só a metade esquerda da textura */
const leftHalf = (g: Geo) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .01 + u.getX(i) * .48, .01 + u.getY(i) * .98); return g; };

const LOOK: Record<Exclude<TopId, CandyId>, { map?: () => THREE.Texture; rough: number }> = { pepperoni: { map: pepTex, rough: .46 }, mushroom: { map: musTex, rough: .62 }, tomato: { map: tomTex, rough: .34 }, ham: { map: hamTex, rough: .5 }, olive: { rough: .36 }, onion: { rough: .42 }, berry: { map: berryTex, rough: .36 }, banana: { map: banTex, rough: .5 } };
const topM = (id: TopId): THREE.MeshStandardMaterial => id === 'candy' ? candyMat() : id === 'onion' ? onionM() : memo('pizza:rec:' + id, () => new THREE.MeshStandardMaterial({ map: LOOK[id].map?.() ?? null, vertexColors: true, roughness: LOOK[id].rough }));
/** o que passa pela faca: calabresa, tomate e cebola vão no fatiador (slicer.ts) */
export type KnifeTop = Exclude<TopId, 'tomato' | 'pepperoni' | 'onion' | CandyId>;
const PLANS: Record<KnifeTop, () => Plan> = { mushroom: mushPlan, ham: hamPlan, olive: olivePlan, berry: berryPlan, banana: bananaPlan };
export function makeCutTopping(id: KnifeTop): Food {
  return assemble(id, memo('pizza:plano:' + id, PLANS[id]), topM(id));
}

// ---- recheio em cima da pizza ----
/** rodela com uv planar: perfil [raio, altura] do centro de cima até a borda de baixo */
function round(prof: [number, number][], R: number, n: number, dark: string, f = (v: number) => v) {
  const b = new Buf(), D = col(dark), W = col('#fff'), c = new THREE.Color();
  for (let j = 0; j <= n; j++) prof.forEach(([r, y], i) => { const a = j / n * TAU, w = 1 + (noise3(Math.cos(a) + 5, Math.sin(a) + 5, R * 9) - .5) * .1; c.copy(W); if (i > prof.length - 4) c.lerp(D, .8); b.v([f(Math.cos(a)) * r * R * w, y + (r > .7 ? Math.cos(a * 2 + 1) * .012 : 0), f(Math.sin(a)) * r * R * w], [0, 1, 0], [.5 + f(Math.cos(a)) * r * .49, .5 + f(Math.sin(a)) * r * .49], c); });
  const M = prof.length; for (let j = 0; j < n; j++) for (let i = 0; i < M - 1; i++) { const p = j * M + i, q = p + M; if (i) b.I.push(p, q, p + 1); if (i < M - 2) b.I.push(p + 1, q, q + 1); } const g = b.geo(); weldNormals(g); return g;
}
const TOPG: Record<TopId, () => Geo> = {
  pepperoni: () => share('pep', () => round([[0, .045], [.6, .045], [.86, .066], [1, .088], [1.01, .05], [.97, -.02], [0, -.02]], .245, 18, '#9a5a4c')),
  tomato: () => share('tom', () => round([[0, .05], [.7, .055], [.92, .062], [1, .045], [.99, -.02], [0, -.02]], .315, 20, '#e8b0a0')),
  mushroom: () => share('mus', () => mushSlab([-.02, .055], true, true).translate(0, 0, -.055).rotateZ(PI / 2).rotateY(PI / 2).scale(.64, 1, .64)),
  // fatia quadrada de presunto, com duas pontas levantadas
  ham: () => share('pres', () => { const g = leftHalf(round([[0, .05], [.5, .05], [.85, .054], [1, .046], [1, .0], [.98, -.02], [0, -.02]], .245, 28, '#d8b8a8', sq)), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getX(i) + p.getZ(i); p.setY(i, p.getY(i) + k * k * .22); } weldNormals(g); return g; }),
  olive: () => share('azei', oliveRings), onion: onionSliceG, candy: candyGeo,
  berry: () => share('mora', () => berrySlab([-.03, .05], true, true).translate(0, 0, -.05).rotateZ(PI / 2).rotateY(PI / 2).scale(.66, 1, .66)),
  banana: () => share('bana', () => leftHalf(round([[0, .07], [.55, .072], [.9, .068], [1, .045], [1.01, .01], [.97, -.02], [0, -.02]], .255, 20, '#ecd49a'))),
};
/** a mesma rodela de banana ou fatia de morango, solta: o açaí também usa (acai.ts) */
export const fruitSlice = (id: 'banana' | 'berry') => ({ geo: TOPG[id](), mat: topM(id) });
/** onde cai cada pedaço: [fatia, ângulo dentro da fatia, raio] */
const SPOTS: [number, number, number][] = []; for (let s = 0; s < SLICES; s++) { const k = s % 2 ? 1 : -1; SPOTS.push([s, .5 - .235 * k, .985], [s, .5 + .02 * k, .47], [s, .5 + .25 * k, .93]); }
const LONE = new Set([4, 9, 14, 17]); // recheio sozinho: deixa uns vãos para o queijo aparecer
const spotsOf = (tops: TopId[], id: TopId) => { const n = tops.length, i = tops.indexOf(id), l: number[] = []; SPOTS.forEach((_, k) => { if (n === 1 ? !LONE.has(k) : n === 2 ? (k + (k / 6 | 0)) % 2 === i : (k + (k / 3 | 0)) % 3 === i) l.push(k); }); return l; };

/** quantos pedaços deste recheio a pizza leva: a calabresa sai do fatiador já na conta certa */
export const topCount = (tops: TopId[], id: TopId) => spotsOf(tops, id).length;

const NS = 160, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), EU = new THREE.Euler();
/** fio de queijo curvo, 4 lados */
const strandG = () => share('fio', () => { const g = tube([[-.17, 0, -.015], [-.06, .012, .02], [.06, .008, .012], [.17, 0, -.03]], t => t < .02 || t > .98 ? .024 : .033, 3, 4); g.deleteAttribute('uv'); g.scale(1, .8, 1); return g; });
/** posição dos fios, em ordem de fatia: [x, z, giro, inclinação, altura, atraso] */
const strandSeeds = () => memo('pizza:fios', () => {
  const r = rng(77), l = Array.from({ length: NS }, (_, i) => { const a = (i * .618034 % 1) * TAU, d = Math.sqrt((i + .5) / NS) * 1.12 + (r() - .5) * .05; return [Math.cos(a) * d, Math.sin(a) * d, r() * TAU, (r() - .5) * .5, .118 + r() * .05, r()]; });
  const sl = (p: number[]) => Math.floor(((Math.atan2(p[1], p[0]) / TAU) + 1) % 1 * SLICES); l.sort((a, b) => sl(a) - sl(b)); return { d: new Float32Array(l.flat()), upTo: Array.from({ length: SLICES + 1 }, (_, s) => l.filter(p => sl(p) < s).length) };
});
/** queda: 0 = ainda não saiu; devolve a altura acima do pouso */
const fall = (t: number) => t < .8 ? 1.4 * (1 - (t / .8) ** 2) : Math.sin((t - .8) / .2 * PI) * .05;

export interface PizzaObj {
  obj: THREE.Group;
  /** passa molho em volta do ponto e devolve quanto da pizza já cobriu (0..1) */
  paint(x: number, z: number): number;
  /** o dedo saiu: o próximo ponto não se liga a este */
  lift(): void;
  /** molho em toda parte, para ícone e vitrine; no jogo, só onde ela passou */
  fill(): void;
  /** onde tem molho: a mesma pizza no prato do cliente recebe isto em `complete` */
  sauce: Uint8Array;
  /** `fall` = false: os fiapos só aparecem já pousados (quem cai é o que sai do ralador) */
  setCheese(k: number, fall?: boolean): void;
  setTopping(id: TopId, k: number): void;
  setDone(v: number): void;
  setEaten(k: number): void;
  /** pronta de uma vez; sem `sauce`, com molho em toda parte (ícone, vitrine) */
  complete(v: number, sauce?: Uint8Array): void;
}
const MN = 96, CELL = PIZZA_R * 2 / MN, BRUSH = .54, SAUCE_R = 1.2;
const cell = (v: number) => clamp(Math.floor((v + PIZZA_R) / CELL), 0, MN - 1);
const inside = () => memo('pizza:dentro', () => { let n = 0; for (let j = 0; j < MN; j++) for (let i = 0; i < MN; i++) if (Math.hypot((i + .5) * CELL - PIZZA_R, (j + .5) * CELL - PIZZA_R) < SAUCE_R) n++; return n; });
export function makePizza(tops: TopId[], sweet = false): PizzaObj {
  const mask = new Uint8Array(MN * MN), tex = new THREE.DataTexture(mask, MN, MN, THREE.RedFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const { m, u } = layered(tex, sweet), g = share('pizza', () => polar(open_, true)), base = mesh(g, m), all = g.index!.count, obj = group(contact(1.48), base); let left = SLICES;
  // a malha é dividida entre todas as pizzas: cada uma escolhe suas fatias na hora de desenhar
  base.onBeforeRender = base.onBeforeShadow = () => { g.setDrawRange(0, all / SLICES * left); };
  // fios de queijo
  const seeds = strandSeeds(), sm = memo('pizza:fioM', () => new THREE.MeshStandardMaterial({ color: '#ffcb6b', roughness: .58 })), fios = new THREE.InstancedMesh(strandG(), sm, NS); fios.instanceMatrix.setUsage(THREE.DynamicDrawUsage); fios.receiveShadow = true; fios.castShadow = false; fios.userData.noShadow = true; fios.frustumCulled = false; fios.visible = false; obj.add(fios);
  const low = sweet ? .025 : 0; // sem queijo, a fruta assenta no creme
  const rec = tops.map(id => {
    const at = spotsOf(tops, id), cand = id === 'candy' ? candySpots(tops.filter(t => t !== id).flatMap(t => spotsOf(tops, t)).map(k => { const [f, a, d] = SPOTS[k], q = (f + a) / SLICES * TAU; return [Math.cos(q) * d, Math.sin(q) * d]; }), tops.length) : null; if (cand) { // confeitos: soltos por toda a pizza, desviando das frutas
      const n = cand.fat.length, o = new THREE.InstancedMesh(candyGeo(), candyMat().clone(), n); o.instanceColor = candyColors(CANDY_MAX); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.visible = false; o.position.y = -low - .01; obj.add(o); return { id, o, P: cand.P, fat: cand.fat, k: 0 }; }
    const o = new THREE.InstancedMesh(TOPG[id](), topM(id).clone(), at.length); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.visible = false; obj.add(o);
    const s = tops.length > 2 ? .93 : tops.length < 2 && id === 'mushroom' ? 1.16 : 1, r = rng(id.length * 7 + 3), P = new Float32Array(at.flatMap((k, i) => { const [f, a, d] = SPOTS[k], q = (f + a) / SLICES * TAU + (r() - .5) * .06, R = d + (r() - .5) * .05; return [Math.cos(q) * R, Math.sin(q) * R, id === 'mushroom' ? -q - PI / 2 + (r() - .5) * 1.6 : r() * TAU, (r() - .5) * .12, s * (.95 + r() * .12), (i * .618) % 1]; }));
    o.position.y = -low; return { id, o, P, fat: at.map(k => SPOTS[k][0]), k: 0 };
  });
  let cov = 0, lx = 9, lz = 9, cheese = 0, done = 0;
  const show = () => { // o que aparece com as fatias que sobraram
    obj.visible = left > 0; fios.count = seeds.upTo[left]; fios.visible = cheese > 0 && done < 1 && left > 0;
    for (const t of rec) { let n = 0; for (const f of t.fat) if (f < left) n++; t.o.count = n; t.o.visible = t.k > 0 && n > 0; }
  };
  const melt = () => { const k = smoothstep(.15, .95, done); u.uMelt.value = cheese * k; u.uRaw.value = cheese * (1 - smoothstep(.5, 1, done)); fios.position.y = -.1 * k; };
  const self: PizzaObj = {
    obj,
    paint(x, z) {
      // liga com o ponto anterior, para o dedo rápido não deixar buraco
      const px = Math.hypot(x - lx, z - lz) < 1.1 ? lx : x, pz = px === x ? z : lz, dx = x - px, dz = z - pz, L = dx * dx + dz * dz || 1; lx = x; lz = z; let ch = false;
      const i0 = cell(Math.min(x, px) - BRUSH), i1 = cell(Math.max(x, px) + BRUSH), j0 = cell(Math.min(z, pz) - BRUSH), j1 = cell(Math.max(z, pz) + BRUSH);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const X = (i + .5) * CELL - PIZZA_R, Z = (j + .5) * CELL - PIZZA_R, t = clamp(((X - px) * dx + (Z - pz) * dz) / L, 0, 1), d = Math.hypot(X - px - dx * t, Z - pz - dz * t); if (d > BRUSH) continue;
        const v = 255 * smoothstep(BRUSH, BRUSH * .62, d), n = j * MN + i, o = mask[n]; if (v <= o) continue; mask[n] = v; ch = true; if (o < 115 && v >= 115 && X * X + Z * Z < SAUCE_R * SAUCE_R) cov++;
      }
      if (ch) tex.needsUpdate = true; return cov / inside();
    },
    sauce: mask, lift() { lx = lz = 9; }, fill() { mask.fill(255); tex.needsUpdate = true; },
    setCheese(k, fallen = true) {
      if (sweet) return;
      k = clamp(k, 0, 1); if (k === cheese) return; cheese = k; const d = seeds.d;
      for (let i = 0; i < NS; i++) { const o = i * 6, q = fallen ? 1 : smoothstep(d[o + 5] * .85, d[o + 5] * .85 + .15, k), t = fallen ? clamp((k - d[o + 5] * .55) / .45, 0, 1) : q > 0 ? 1 : 0; EU.set((1 - t) * 5 * (d[o + 5] - .5), d[o + 2] + (1 - t) * 3, d[o + 3] * .6); M4.compose(V.set(d[o] * (1 - .25 * (1 - t)), d[o + 4] + fall(t), d[o + 1] * (1 - .25 * (1 - t))), Q.setFromEuler(EU), SC.setScalar(t > 0 ? q : 0)); fios.setMatrixAt(i, M4); }
      fios.instanceMatrix.needsUpdate = true; melt(); show();
    },
    setTopping(id, k) {
      k = clamp(k, 0, 1); for (const t of rec) if (t.id === id && t.k !== k) {
        t.k = k; const P = t.P; for (let i = 0; i < t.fat.length; i++) { const o = i * 6, f = clamp((k - P[o + 5] * .6) / .4, 0, 1); EU.set(P[o + 3] + (1 - f) * 2.2, P[o + 2], P[o + 3] * .8 - (1 - f) * 1.3, 'YXZ'); M4.compose(V.set(P[o], .15 + fall(f), P[o + 1]), Q.setFromEuler(EU), SC.setScalar(f > 0 ? P[o + 4] : 0)); t.o.setMatrixAt(i, M4); }
        t.o.instanceMatrix.needsUpdate = true; show();
      }
    },
    setDone(v) {
      v = clamp(v, 0, 2); if (v === done) return; done = v; u.uDone.value = v; melt(); show(); const a = Math.min(v, 1), b = smooth(clamp(v - 1, 0, 1));
      for (const t of rec) { const c = (t.o.material as THREE.MeshStandardMaterial).color, q = BAKED[t.id]; c.setRGB(mix(mix(1, q[0], a), .06, b), mix(mix(1, q[1], a), .045, b), mix(mix(1, q[2], a), .04, b)); t.o.position.y = -(t.id === 'candy' ? .01 : .03 * a) - low; }
    },
    setEaten(k) { const n = SLICES - Math.floor(clamp(k, 0, 1) * SLICES + 1e-4); u.uCut.value = k > 0 ? 1 : 0; if (n === left) return; left = n; obj.children[0].visible = n > 3; show(); },
    complete(v, sauce) { if (sauce) { mask.set(sauce); tex.needsUpdate = true; } else self.fill(); self.setCheese(1); for (const id of tops) self.setTopping(id, 1); self.setDone(v); },
  };
  obj.userData.free = () => tex.dispose(); // chamado por dispose()
  return self;
}
const BAKED: Record<TopId, V3> = { candy: CANDY_BAKED, ham: [.95, .8, .74], olive: [.8, .74, .55], onion: [.96, .84, .74], berry: [.86, .64, .6], banana: [.95, .74, .42], pepperoni: [.86, .72, .66], mushroom: [.74, .48, .26], tomato: [.95, .82, .7] };

// ---- utensílios ----
export interface PinObj { obj: THREE.Group; roll(d: number): void }
export function makeRollingPin(): PinObj {
  const R = .28, body = cached('pizza:rolo', () => {
    const wood = memo('pizza:roloM', () => { const m = mat.wood('claro').clone(); m.vertexColors = true; return m; }), along = (g: Geo) => { g.rotateZ(PI / 2); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * .3 + .5, u.getX(i)); return tidy(g); };
    const rod = along(lathe([[0, -1.6], [.2, -1.6], [.255, -1.575], [R, -1.52], [R, -.8], [R, 0], [R, .8], [R, 1.52], [.255, 1.575], [.2, 1.6], [0, 1.6]], 32)), A = col('#fff'), F = col('#ffffff').multiplyScalar(1.9);
    paint(rod, (x, y, z, _n, c) => { c.copy(A).lerp(F, smoothstep(.45, .75, noise3(x * 2.6 + 9, y * 5 + 9, z * 5 + 9)) * smoothstep(1.45, .9, Math.abs(x)) * .55); }); // farinha grudada
    const h = [[0, -.36], [.05, -.36], [.1, -.33], [.125, -.24], [.12, -.1], [.085, .05], [.075, .2], [.11, .27], [.115, .32], [0, .32]], hs = [-1, 1].map(s => along(lathe(h.map(p => [p[0], p[1]]), 18)).rotateY(s < 0 ? PI : 0).translate(s * 1.9, 0, 0)); // cabo torneado
    return group(mesh(rod, wood), mesh(mergeGeometries(hs)!, mat.wood('escuro')));
  }), spin = group(body), obj = group(spin); return { obj, roll(d) { spin.rotation.x = d / R; } };
}
const sauceM = () => memo('pizza:molhoM', () => new THREE.MeshStandardMaterial({ map: sauceTex(), roughness: .34, normalMap: bumps.soft(), normalScale: new THREE.Vector2(.5, .5) }));
const chocoM = () => memo('pizza:chocoM', () => new THREE.MeshStandardMaterial({ map: chocoTex(), roughness: .3, normalMap: bumps.soft(), normalScale: new THREE.Vector2(.5, .5) }));
export const whiteM = () => memo('pizza:brancoM', () => new THREE.MeshStandardMaterial({ color: '#fff1d6', roughness: .32, normalMap: bumps.soft(), normalScale: new THREE.Vector2(.4, .4), emissive: '#fff1d6', emissiveIntensity: .08 }));
/** superfície de molho com a marca da colher em espiral */
function pool(R: number, y: number, amp: number) {
  const g = new THREE.CircleGeometry(1, 1), P: number[] = [], U: number[] = [], I: number[] = [], n = 36, m = 12;
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { const a = j / n * TAU, r = i / m, x = Math.cos(a) * r * R, z = Math.sin(a) * r * R; P.push(x, y + amp * (.6 * Math.sin(r * 11 - a) * r * (1 - r) * 2 + (1 - r * r) * .8), z); U.push(x * .45 + .5, z * .45 + .5); if (i && j) { const k = i * (n + 1) + j, q = k - n - 1; I.push(q - 1, q, k - 1, k - 1, q, k); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); tidy(g); weldNormals(g); return g;
}
export const makeSauceBowl = (): THREE.Group => cached('pizza:tigelaMolho', () => group(makeBowl(.7, .42, '#dcd0bc'), mesh(pool(.625, .3, .07), sauceM())));
/** Creme de chocolate da pizza doce. */
export const makeChocoBowl = (): THREE.Group => cached('pizza:tigelaChoco', () => group(makeBowl(.7, .42, '#e0d5c2'), mesh(pool(.625, .3, .07), chocoM())));
export const makeCheeseBowl = (): THREE.Group => cached('pizza:tigelaQueijo', () => {
  const r = rng(6), l: Geo[] = [], dark = col('#eeb04e'), lite = col('#ffdb8c'), c = new THREE.Color(), H = (d: number) => .32 + .24 * (1 - (d / .62) ** 2);
  const mound = lathe([[0, .5], [.2, .48], [.4, .4], [.55, .32], [.62, .27]], 20); paint(mound, (_x, _y, _z, _n, o) => o.set('#c9964a')); mound.deleteAttribute('uv'); const mi = mound.index!; for (let i = 0; i < mi.count; i += 3) { const a = mi.getX(i + 1); mi.setX(i + 1, mi.getX(i + 2)); mi.setX(i + 2, a); } mound.computeVertexNormals(); l.push(tidy(mound));
  for (let i = 0; i < 120; i++) { const a = i * 2.4, d = Math.sqrt((i + .5) / 120) * .58, g = strandG().clone(); g.userData = {}; c.copy(dark).lerp(lite, r()); const k = c.clone(); paint(g, (_x, _y, _z, _n, o) => o.copy(k)); g.rotateZ((r() - .5) * .9).rotateX((r() - .5) * .5).rotateY(r() * TAU).translate(Math.cos(a) * d, H(d) + r() * .05, Math.sin(a) * d); l.push(g); }
  return group(makeBowl(.7, .42, '#70a99d'), mesh(mergeGeometries(l)!, memo('pizza:montinhoM', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }))));
});
/** Molho branco do macarrão, em louça azul para o branco aparecer. */
export const makeWhiteBowl = (): THREE.Group => cached('pizza:tigelaBranca', () => group(makeBowl(.7, .42, BLUE), mesh(pool(.625, .3, .07), whiteM())));
/** Concha cheia de molho (ou de chocolate, com `sweet`; ou de molho branco); o cabo sobe para trás à direita. */
export const makeLadle = (sweet: boolean | 'white' = false): THREE.Group => cached('pizza:concha' + (sweet === 'white' ? 'Branca' : sweet ? 'Doce' : ''), () => {
  const a = -.8, c = Math.cos(a), s = Math.sin(a), at = (r: number, y: number) => [c * r, y, s * r], steel = memo('pizza:conchaM', () => { const m = mat.steel('#c4c6c6', .4).clone(); m.side = THREE.DoubleSide; return m; });
  const cup = tidy(lathe([[0, 0], [.14, .012], [.25, .06], [.32, .15], [.345, .25], [.355, .262], [.335, .262], [.31, .16], [.24, .08], [0, .03]], 30)), arm = tube([at(.33, .24), at(.42, .36), at(.6, .56), at(.95, .86)], t => mix(.045, .034, t), 12, 8), grip = tube([at(.88, .8), at(1.1, .985), at(1.6, 1.4), at(1.72, 1.5)], t => .075 * Math.min(1, Math.sqrt(Math.min(t + .02, 1.001 - t) * 14)), 14, 10); weldNormals(arm); weldNormals(grip);
  return group(mesh(mergeGeometries([cup, arm])!, steel), mesh(grip, mat.wood('mel')), mesh(pool(.31, .215, .05), sweet === 'white' ? whiteM() : sweet ? chocoM() : sauceM()));
});

// ---- forno ----
/** Onde a pizza assa, relativo ao forno (escala .8): metade na boca, metade embaixo do arco. */
export const OVEN_IN: V3 = [.42, .345, .42];
const FY = .34, MZ = -.12, MW = 1.95, MH = 1.42; // piso, plano da boca, meia largura e altura do vão
export interface OvenObj { obj: THREE.Group; setFire(on: boolean): void; update(dt: number, t: number): void }
/** Abóbada: arco (meia largura w, altura h) que vai de z0 a z1 e fecha arredondado atrás. */
function vault(w: number, h: number, z0: number, z1: number, e: number, inside: boolean, n = 28, m = 9) {
  const P: number[] = [], U: number[] = [], I: number[] = []; let d = 0;
  for (let i = 0; i <= m; i++) { const t = i / m, f = clamp((t - .3) / .7, 0, 1), z = mix(z0, z1, t < .3 ? t * 1.35 : .405 + .595 * Math.sin(f * PI / 2)), k = Math.sqrt(Math.max(0, 1 - f ** 2.6)) * .999 + .001; for (let j = 0; j <= n; j++) { const a = j / n * PI, x = -pow(Math.cos(a), e) * w * k, y = Math.sin(a) ** e * h * mix(1, k, .85); P.push(x, y, z); U.push(j / n * 2, d * .5); } d += .28; }
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; if (!inside) I.push(a, a + 1, b, b, a + 1, b + 1); else I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); tidy(g); weldNormals(g); return g;
}
const ovenParts = () => cached('pizza:forno', () => {
  const cream = mat.enamel('#e9dfce'), clay = memo('pizza:tijoloM', () => { const m = mat.clay('#ffffff').clone(); m.vertexColors = true; return m; }), steel = mat.steel('#b9bcbc', .4), by = new Map<THREE.Material, Geo[]>(), shade: Geo[] = [];
  const add = (g: Geo, m: THREE.Material, p: readonly number[] = [0, 0, 0], r: readonly number[] = [0, 0, 0], cast = true) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])), new THREE.Vector3(1, 1, 1))); if (m !== clay) g.deleteAttribute('color'); const l = by.get(m); if (l) l.push(g); else by.set(m, [g]); if (cast) shade.push(shadowGeo(g)); };
  // base de esmalte com o piso de tijolo embutido
  add(cbox(4.8, .3, 4.1, .07), cream, [0, .15, -.05]); add(cbox(4.86, .05, 4.16, .015), steel, [0, .03, -.05], [0, 0, 0], false);
  // casco e testa da boca
  const OW = 2.32, OH = 1.86, E = .82; add(vault(OW, OH, MZ, -2.05, E, false), cream, [0, FY - .05, 0]);
  const face = new THREE.BufferGeometry(), P: number[] = [], U: number[] = [], I: number[] = [], n = 28; for (let j = 0; j <= n; j++) { const a = j / n * PI; P.push(-pow(Math.cos(a), E) * OW, Math.sin(a) ** E * OH + FY - .05, MZ, -Math.cos(a) * MW, Math.sin(a) * MH + FY, MZ); U.push(0, 0, 1, 1); if (j) { const k = j * 2; I.push(k - 2, k - 1, k, k, k - 1, k + 1); } } face.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); face.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); face.setIndex(I); face.computeVertexNormals(); add(face, cream, [0, 0, 0], [0, 0, 0], false);
  // arco de tijolos
  const r = rng(12), N = 17, brick = (c: THREE.Color) => paint(cbox(.31, .39, .36, .035), (_x, _y, _z, _n, o) => o.copy(c)), len = (a: number) => Math.hypot(Math.sin(a) * MW, Math.cos(a) * MH); let tot = 0; for (let i = 0; i < 400; i++) tot += len((i + .5) / 400 * PI) * PI / 400;
  for (let i = 0, a = 0; i < N; i++) { const w = tot / N; let go = w / 2, b = a; while (go > 0) { go -= len(b) * .004; b += .004; } const x = -Math.cos(b) * MW, y = Math.sin(b) * MH, nx = x / MW ** 2, ny = y / MH ** 2, l = 1 / Math.hypot(nx, ny), c = col('#c77a54').lerp(col(r() > .5 ? '#e0a57c' : '#a4573a'), r() * .75), g = brick(c); g.scale((w + .012) / .31, 1, 1); add(g, clay, [x + nx * l * .17, y + ny * l * .17 + FY, MZ + .02], [0, 0, Math.atan2(ny, nx) - PI / 2]); go = w / 2; while (go > 0) { go -= len(b) * .004; b += .004; } a = b; }
  // chaminé
  add(tidy(lathe([[.3, 0], [.3, .1], [.24, .13], [.235, .62], [.25, .64]], 26)), steel, [0, 2.02, -1.0]); add(coin(.36, .07, .03, 28), mat.iron(), [0, 2.76, -1.0]); for (const s of [-1, 1]) add(cbox(.04, .16, .1, .01), mat.iron(), [s * .2, 2.7, -1.0], [0, 0, 0], false);
  // lenha
  const logs = [[[-1.62, .1, -.62], [0, .5, PI / 2]], [[-1.32, .1, -.42], [0, -.35, PI / 2]], [[-1.46, .27, -.5], [0, .12, PI / 2]]]; for (const [p, q] of logs) { const g = tidy(new THREE.CylinderGeometry(.1, .11, .72, 10)); add(g, mat.wood('escuro'), [p[0], p[1] + FY, p[2]], q, false); }
  const out = group(contact(2.5, 2.15, .6)); out.children[0].position.z = -.05; for (const [m, l] of by) { const o = mesh(l.length > 1 ? mergeGeometries(l.map(g => tidy(g)))! : l[0], m); o.castShadow = false; out.add(o); } out.add(casterOf(shade)); return out;
});
const flameG = () => share('fogo', () => {
  const r = rng(9), l: Geo[] = [], O = col('#ff6a14'), Y = col('#ffd24a'), W = col('#fff3b0');
  for (let i = 0; i < 9; i++) { const big = i < 5, h = (big ? .62 : .38) * (.75 + r() * .4), w = big ? .15 : .085, g = tidy(lathe([[.001, 0], [w * .8, h * .1], [w, h * .26], [w * .72, h * .52], [w * .3, h * .8], [.001, h]], 8)), x = -.3 + (big ? i * .15 : (i - 5) * .16 + .06), z = (r() - .5) * .24 + (big ? 0 : .12); paint(g, (_x, y, _z, _n, c) => { const k = y / h; if (big) c.copy(Y).lerp(O, smoothstep(.1, .75, k)); else c.copy(W).lerp(Y, k); }); const p = g.attributes.position, f = new Float32Array(p.count * 2); for (let v = 0; v < p.count; v++) { f[v * 2] = p.getY(v) / h; f[v * 2 + 1] = i * 1.7; } g.setAttribute('aF', new THREE.BufferAttribute(f, 2)); l.push(g.translate(x, 0, z)); }
  return mergeGeometries(l)!;
});
export function makeOven(): OvenObj {
  const obj = ovenParts(), T = { value: 0 }, K = { value: 0 }; let on = false, k = 0, ran = false;
  // interior e piso acendem com o fogo: a luz diminui com a distância da lenha, sem criar luz nova na cena
  const inner = new THREE.MeshStandardMaterial({ map: brickTex(), roughness: .92 }); inner.customProgramCacheKey = () => 'pizza:forno';
  inner.onBeforeCompile = s => { s.uniforms.uK = K; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform float uK;').replace('#include <emissivemap_fragment>', `float dk = smoothstep(.5, -1.1, vO.z), fd = distance(vO, vec3(-1.45, .6, -.55)); diffuseColor.rgb *= 1. - .72 * dk; totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .42, .1) * uK * (3.4 * exp(-fd * 1.1) + 2.6 * dk);`); };
  const g = share('fornoDentro', () => { const v = vault(MW, MH, MZ, -1.85, 1, true).translate(0, FY, 0), a = v.attributes.position, f = new THREE.PlaneGeometry(4.5, 3.8).rotateX(-PI / 2).translate(0, FY, -.05), p = f.attributes.position; for (let i = 0; i < p.count; i++) f.attributes.uv.setXY(i, p.getX(i) * .42, p.getZ(i) * .42); for (let i = 0; i < a.count; i++) v.attributes.uv.setXY(i, a.getX(i) * .42 + a.getZ(i) * .3, a.getY(i) * .42); return mergeGeometries([v, f])!; }), room = mesh(g, inner); room.castShadow = false; room.userData.noShadow = true;
  const fm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, opacity: .92 }); fm.customProgramCacheKey = () => 'pizza:fogo';
  fm.onBeforeCompile = s => { s.uniforms.uT = T; s.uniforms.uK = K; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aF; uniform float uT, uK;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float h = aF.x, w = aF.y; transformed.y *= uK * (.86 + .22 * sin(uT * 9. + w * 3.) + .1 * sin(uT * 17. + w)); transformed.x += h * h * (.09 * sin(uT * 6. + w + h * 3.) + .03 * sin(uT * 15. + w)); transformed.z += h * h * .05 * sin(uT * 7.3 + w * 2.);`); };
  const fire = new THREE.Mesh(flameG(), fm); fire.position.set(-1.46, FY + .16, -.42); fire.scale.setScalar(1.15); fire.visible = false; fire.renderOrder = 3; fire.frustumCulled = false; fire.userData.noShadow = true; obj.add(room, fire);
  const update = (dt: number, t: number) => { ran = true; T.value = t; k = on ? Math.min(1, k + dt * 2.2) : Math.max(0, k - dt * 2.2); K.value = k * (1 + .07 * Math.sin(t * 11) + .05 * Math.sin(t * 23)); fire.visible = k > 0; };
  return { obj, setFire(v) { on = v; if (!ran) { k = K.value = v ? 1 : 0; fire.visible = v; } /* sem update (salão parado) já fica aceso */ }, update };
}
