import * as THREE from 'three';
import { clamp, fbm, noise3, rng } from './util';

/** Texturas geradas por código. Tudo repete sem emenda quando `tile` está ligado (é o padrão). */
const cache = new Map<string, unknown>();
export function memo<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}

// ---- texturas prontas ----
// Gerar tudo na hora custava segundos no tablet. `npm run assar` salva cada textura em src/assets/prontos
// e aqui elas só são abertas. Sem o arquivo (modelo novo, ainda não assado), a textura é gerada na hora.
const files = import.meta.glob<string>('../assets/prontos/*.webp', { eager: true, query: '?inline', import: 'default' });
const ready = new Map<string, HTMLImageElement>();
export const baking = new URLSearchParams(location.search).has('assar');
/** Tudo que foi gerado nesta sessão, para a ferramenta de assar. */
export const made = new Map<string, HTMLCanvasElement>();
export const fileName = (key: string) => key.replace(/[^\w-]/g, '_');
/** URL da imagem pronta, se existir. */
export const readyURL = (key: string) => baking ? undefined : files[`../assets/prontos/${fileName(key)}.webp`];
/** Sem `room`: tudo que o jogo sempre usa. Com `room`: as texturas daquele restaurante (chave com `r-<restaurante>-`). */
export async function loadTextures(room?: string) {
  if (baking) return; const mine = room ? new RegExp(`r-${room}-`) : /./;
  await Promise.all(Object.entries(files).filter(([f]) => !f.includes('/icone_') && mine.test(f) && (!!room || !/r-(praia|fazenda|neve|arvore|trem|castelo|mar|espaco)-/.test(f)) && !ready.has(f.slice(f.lastIndexOf('/') + 1, -5))).map(async ([f, url]) => { const i = new Image(); i.src = url; await i.decode(); ready.set(f.slice(f.lastIndexOf('/') + 1, -5), i); }));
}
function pre(key: string, srgb: boolean) {
  const i = ready.get(fileName(key)); if (!i) { if (!baking) console.info('textura sem versão pronta:', key); return; }
  const t = new THREE.Texture(i); t.needsUpdate = true; return finish(t, srgb);
}

type RGB = [number, number, number];
export const hex = (c: string): RGB => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const mixRGB = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** Ruído fractal que repete em u,v (0..1). `f` = frequência inteira. */
export function tileNoise(u: number, v: number, f: number, seed = 0, oct = 4) {
  // mistura quatro amostras deslocadas para fechar a emenda
  const g = (x: number, y: number) => fbm(x * f, y * f, seed * 13.7, oct);
  return (g(u, v) * (1 - u) * (1 - v) + g(u - 1, v) * u * (1 - v) + g(u, v - 1) * (1 - u) * v + g(u - 1, v - 1) * u * v);
}

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const wrap = (c: HTMLCanvasElement, srgb: boolean, key: string) => { if (baking) made.set(key, c); return finish(new THREE.CanvasTexture(c), srgb); };
function finish(t: THREE.Texture, srgb: boolean) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Textura de cor a partir de uma função (u,v 0..1) => [r,g,b] 0..255. */
export function colorTex(key: string, w: number, h: number, f: (u: number, v: number, x: number, y: number) => RGB) {
  return memo('c:' + key, () => {
    const p0 = pre('c:' + key, true); if (p0) return p0;
    const c = canvas(w, h), x2 = c.getContext('2d')!, d = x2.createImageData(w, h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const p = f(x / w, y / h, x, y); d.data[i] = p[0]; d.data[i + 1] = p[1]; d.data[i + 2] = p[2]; d.data[i + 3] = 255;
    }
    x2.putImageData(d, 0, 0); return wrap(c, true, 'c:' + key);
  });
}

/** Mapa de normais a partir de uma altura (u,v) => 0..1. `k` = força do relevo. */
export function normalTex(key: string, w: number, h: number, k: number, f: (u: number, v: number) => number) {
  return memo('n:' + key, () => {
    const p0 = pre('n:' + key, false); if (p0) return p0;
    const H = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = f(x / w, y / h);
    const c = canvas(w, h), x2 = c.getContext('2d')!, d = x2.createImageData(w, h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const dx = (H[y * w + (x + 1) % w] - H[y * w + (x + w - 1) % w]) * k, dy = (H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x]) * k;
      const l = 1 / Math.hypot(dx, dy, 1);
      d.data[i] = (-dx * l * .5 + .5) * 255; d.data[i + 1] = (dy * l * .5 + .5) * 255; d.data[i + 2] = (l * .5 + .5) * 255; d.data[i + 3] = 255;
    }
    x2.putImageData(d, 0, 0); return wrap(c, false, 'n:' + key);
  });
}

/** Mapa de rugosidade (canal verde) a partir de (u,v) => 0..1. */
export function roughTex(key: string, w: number, h: number, f: (u: number, v: number) => number) {
  return memo('r:' + key, () => {
    const p0 = pre('r:' + key, false); if (p0) return p0;
    const c = canvas(w, h), x2 = c.getContext('2d')!, d = x2.createImageData(w, h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const v = clamp(f(x / w, y / h), 0, 1) * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
    }
    x2.putImageData(d, 0, 0); return wrap(c, false, 'r:' + key);
  });
}

/** Textura desenhada com a API 2D do canvas (padrões, rótulos, estampas). */
export function drawTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  return memo('d:' + key, () => { const p0 = pre('d:' + key, srgb); if (p0) return p0; const c = canvas(w, h); draw(c.getContext('2d')!, w, h); return wrap(c, srgb, 'd:' + key); });
}

/** Clona a textura com outra repetição (a imagem é compartilhada). */
export function rep(t: THREE.Texture, u: number, v = u, rot = 0) {
  return memo(`rep:${t.uuid}:${u}:${v}:${rot}`, () => { const c = t.clone(); c.repeat.set(u, v); c.rotation = rot; c.needsUpdate = true; return c; });
}

// ---- relevos prontos ----
export const bumps = {
  /** granulado fino: tinta fosca, massinha, plástico fosco */
  fine: () => normalTex('fine', 256, 256, 1.6, (u, v) => tileNoise(u, v, 48, 1, 3)),
  /** ondulação larga e suave: cerâmica feita à mão, pele, reboco */
  soft: () => normalTex('soft', 256, 256, 2.2, (u, v) => tileNoise(u, v, 7, 2, 4)),
  /** trama de tecido */
  weave: () => normalTex('weave', 256, 256, 1.5, (u, v) => {
    const n = 40, a = u * n, b = v * n, o = (Math.floor(a) + Math.floor(b)) % 2;
    const s = o ? Math.sin((a % 1) * Math.PI) : Math.sin((b % 1) * Math.PI);
    return s * .75 + noise3(u * 256, v * 256) * .25;
  }),
  /** riscos circulares ou retos de metal escovado (direção u) */
  brushed: () => normalTex('brushed', 256, 256, .7, (u, v) => noise3(u * 6, v * 256, 4) * .6 + noise3(u * 3, v * 120, 8) * .4),
};

/** Madeira em tábuas: veio ao longo de u. */
export function woodTex(key: string, light: string, dark: string, planks = 1, gap = '#5b3a20', seed = 1) {
  const L = hex(light), D = hex(dark), G = hex(gap), r = rng(seed), sh = Array.from({ length: 64 }, () => r());
  const grain = (u: number, v: number, p: number) => {
    const o = sh[p % 64] * 50, w = fbm(u * 2 + o, v * 5 + o, seed, 3);
    const ring = .5 + .5 * Math.sin((v * 14 + w * 9 + o) * 2.2), fib = noise3(u * 9 + o, v * 320, seed);
    return clamp(ring * .45 + fib * .35 + w * .3 - .1, 0, 1);
  };
  const cell = (u: number, v: number) => {
    const row = Math.floor(v * planks), f = v * planks - row;
    const cols = planks > 1 ? 2 : 1, off = planks > 1 ? sh[row + 9] : 0, uu = (u + off) * cols, col = Math.floor(uu) % cols;
    const edge = planks > 1 ? Math.min(f, 1 - f, Math.min(uu % 1, 1 - uu % 1) * 6) : 1;
    return { id: row * 7 + col * 3, edge, f, gu: planks > 1 ? (uu % cols) / cols : u };
  };
  return {
    map: colorTex('wood' + key, 1024, planks > 1 ? 1024 : 512, (u, v) => {
      const c = cell(u, v), g = grain(c.gu, v / (planks > 1 ? 1 : 2), c.id);
      let p = mixRGB(L, D, g); const t = .88 + sh[(c.id + 20) % 64] * .24;
      p = [p[0] * (planks > 1 ? t : 1), p[1] * (planks > 1 ? t : 1), p[2] * (planks > 1 ? t : 1)];
      return c.edge < .03 ? mixRGB(G, p, c.edge / .03 * .5) : p;
    }),
    normalMap: normalTex('wood' + key, 512, 512, 2, (u, v) => { const c = cell(u, v); return -grain(c.gu, v / (planks > 1 ? 1 : 2), c.id) * .35 + clamp(c.edge / .04, 0, 1) * .8; }),
  };
}
