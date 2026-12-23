import * as THREE from 'three';
import { photo, project, T, VH, VW, wait, type Shot } from '../core/engine';
import { readyURL } from '../core/textures';
import { clamp, smooth } from '../core/util';
import { makeFood } from '../models/foods';
import { COOK, NAME, VEG, type FoodId } from '../models/types';
import { sfx } from './audio';
import { S } from './state';

export const $ = (id: string) => document.getElementById(id)!;

// ---- miniaturas das comidas ----
const thumbs: Record<string, string> = {};
const FRAME: Record<FoodId, Shot & { r?: [number, number, number] }> = {
  fish: { t: [.14, .22, 0], w: 2.7, h: 2.7, pitch: .5, r: [.55, 0, 0] }, egg: { t: [0, .05, 0], w: 2, h: 2, pitch: .5, r: [.5, 0, 0] },
  rice: { t: [0, .42, 0], w: 1.75, h: 1.75, pitch: .5 }, broccoli: { t: [0, .46, 0], w: 1.35, h: 1.35, pitch: .35 },
  tomato: { t: [0, .4, 0], w: 1.25, h: 1.25, pitch: .5 }, carrot: { t: [0, .15, 0], w: 1.7, h: 1.7, pitch: .7, r: [0, .6, 0] },
};
export function thumb(id: FoodId, v = 1) {
  return thumbs[id + v] ??= readyURL(`icone:${id}:${v}`) ?? (() => { const f = makeFood(id, v), g = new THREE.Group(), { r, ...s } = FRAME[id]; g.add(f.obj); if (r) g.rotation.set(...r); return photo(g, s, 224); })();
}
/** Todos os ícones do jogo: [comida, estado]. */
export const ICONS: [FoodId, number][] = [...[...COOK, ...VEG].map(i => [i, 1] as [FoodId, number]), ...COOK.flatMap(i => [[i, 0], [i, 2]] as [FoodId, number][])];
export function img(id: FoodId, v = 1) { const i = new Image(); i.src = thumb(id, v); i.alt = NAME[id]; return i; }
export const mark = (s: string) => { const i = document.createElement('i'); i.textContent = s; return i; };
export function ticket(items: FoodId[] | null) { $('tk').replaceChildren(...(items ?? []).map(i => img(i))); $('tk').hidden = !items; }

// ---- balões ----
export interface Bubble { inn: HTMLElement; rm(): void }
type B = Bubble & { el: HTMLElement; at: () => readonly number[]; left: boolean }; const bubs = new Set<B>();
/** Balão preso a um ponto do mundo. `left` = cresce para a esquerda. */
export function bubble(at: () => readonly number[], items: Node[], big = false, left = false): Bubble {
  const el = document.createElement('div'), inn = document.createElement('div'); el.style.cssText = 'position:absolute;left:0;top:0';
  inn.className = 'bub card pop' + (big ? ' big' : '') + (left ? ' l' : ''); inn.append(...items); el.append(inn); $('bubs').append(el);
  const b: B = { el, inn, at, left, rm() { el.remove(); bubs.delete(b); } }; bubs.add(b); return b;
}

// ---- barra do ponto ----
export interface Gauge { set(t: number): void; hit(x: number, y: number): boolean; rm(): void }
type Ga = Gauge & { el: HTMLElement; at: readonly number[] }; const gauges = new Set<Ga>();
/** Barra na frente da panela: rosa = cru, verde = tira agora, escuro = queimou. */
export function gauge(raw: number, ok: number, burn: number, at: readonly number[], vw = 24): Gauge {
  const el = document.createElement('div'); el.className = 'gauge pop'; el.style.width = `clamp(150px,${vw}vw,${vw * 14}px)`; const tot = raw + ok + burn;
  el.innerHTML = `<div><span class="raw" style="flex:${raw}"></span><span class="ok" style="flex:${ok}"><svg viewBox="0 0 40 40"><path d="M8 21l8 9L32 11" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="burn" style="flex:${burn}"></span><b></b></div>`;
  $('gauges').append(el); const m = el.querySelector('b')!;
  const g: Ga = { el, at, set(t) { const k = clamp(t / tot, 0, 1); m.style.left = `${5 + k * 90}%`; el.classList.toggle('now', t >= raw && t < raw + ok); el.classList.toggle('late', t >= raw + ok); },
    hit(x, y) { const r = el.getBoundingClientRect(); return x > r.left - 10 && x < r.right + 10 && y > r.top - 14 && y < r.bottom + 14; }, rm() { el.remove(); gauges.delete(g); } };
  g.set(0); gauges.add(g); return g;
}

// ---- transição ----
export const iris = (on: boolean) => { $('iris').classList.toggle('on', on); if (on) sfx.whoosh(); return wait(.5); };

/** Reposiciona tudo o que segue o mundo. Roda depois de desenhar cada quadro. */
export function updateUI() {
  for (const b of bubs) { const p = project(b.at()), w = b.inn.offsetWidth; b.el.style.transform = `translate(${clamp(p[0] - (b.left ? w : 0), 8, Math.max(8, VW - w - 8))}px,${Math.max(p[1], b.inn.offsetHeight + 8)}px)`; }
  for (const g of gauges) { const p = project(g.at), w = g.el.offsetWidth; g.el.style.translate = `${clamp(p[0] - w / 2, 8, VW - w - 8)}px ${Math.min(p[1], VH - g.el.offsetHeight - 12)}px`; }
  const el = $('hand'), h = S.hint && !S.down && S.idle > (S.served < 1 ? 2 : 5) && S.mode !== 'busy' ? S.hint() : null;
  el.style.display = h ? 'block' : 'none'; if (!h) return;
  const u = (T % 1.9) / 1.9; let p = h.a, s = 1, o = 1;
  if (h.b) { const k = smooth(clamp((u - .2) / .55, 0, 1)); p = [h.a[0] + (h.b[0] - h.a[0]) * k, h.a[1] + (h.b[1] - h.a[1]) * k]; s = u < .12 ? 1.2 : 1; if (u > .88) o = (1 - u) / .12; } else s = 1 + .16 * Math.abs(Math.sin(T * 3.3));
  const w = el.clientWidth || 80; el.style.opacity = String(o); el.style.transform = `translate(${p[0] - w * .31}px,${p[1] - w * .19}px) rotate(${h.rot ?? 0}deg) scale(${s})`;
}
