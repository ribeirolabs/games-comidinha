import * as THREE from 'three';
import { photo, project, T, VH, VW, wait } from '../core/engine';
import { openImage, readyURL } from '../core/textures';
import { clamp, smooth } from '../core/util';
import { makeFood } from '../models/foods';
import { makeBacon, makeCarbonara } from '../models/carbonara';
import { isWhite, makeMince, makeNoodles } from '../models/noodles';
import { makeBall, makeCup, makeSweet } from '../models/icecream';
import { makeCone } from '../models/cone';
import { makeJuiceGlass } from '../models/juice';
import { makeCandyPile } from '../models/candy';
import { makeAcai, makePowderIcon } from '../models/acai';
import { makeCakeDone, makeFrostBowl, makeShake, makeWhipIcon } from '../models/sweets';
import { makePizza } from '../models/pizza';
import { makeFryBoxFull } from '../models/fries';
import { BLUE, makeBowl, makePlate } from '../models/props';
import { makeOnionIcon, makePepIcon } from '../models/slicer';
import { makeBottle, makePart, makeSnack } from '../models/snack';
import { isJuice, COOK, FLAVORS, FROSTS, NAME, NOODLES, type FlavorId, type FoodId, type MealId } from '../models/types';
import { sfx } from './audio';
import { coneOf, isNoodle, makeCut, served, SLOT, whole } from './food';
import { helping, S, type Menu } from './state';

export const $ = (id: string) => document.getElementById(id)!;

// ---- miniaturas das comidas ----
const thumbs: Record<string, string> = {};
/** Inclinação de cada uma, para a foto ficar reconhecível: [pitch, giro x, giro y]. */
const POSE: Partial<Record<FoodId, [number, number, number]>> = { fish: [.5, .55, 0], egg: [.5, .5, 0], rice: [.5, 0, 0], broccoli: [.35, 0, 0], tomato: [.5, 0, 0], carrot: [.7, 0, .6], pizza: [.9, .1, .3], carbonara: [.55, 0, 0], redpasta: [.7, 0, 0], meatpasta: [.7, 0, 0], whitepasta: [.7, 0, 0], brocpasta: [.7, 0, 0], mince: [.7, 0, 0], bacon: [.7, 0, 0], icecream: [.4, 0, 0], cone: [.12, 0, 0], candy: [.8, 0, 0], strawberry: [.4, 0, 0], chocolate: [.4, 0, 0], vanilla: [.4, 0, 0], sprinkles: [.35, 0, 0], syrup: [.85, 0, 0], cherry: [.6, 0, 0], steak: [.7, .2, .2], beans: [.6, 0, 0], corn: [.7, 0, .5], ham: [.6, 0, .5], olive: [.6, 0, .5], onion: [.7, 0, 0], sweetpizza: [.9, .1, .3], berry: [.85, 0, .25], banana: [.8, 0, .2], acai: [.72, 0, 0], milkpowder: [.7, 0, 0], cake: [.45, 0, .3], shake: [.25, 0, 0], whipped: [.3, 0, 0], pinkfrost: [.75, 0, 0], chocofrost: [.75, 0, 0], whitefrost: [.75, 0, 0], burger: [.3, 0, .2], hotdog: [.7, 0, .35], fries: [.35, 0, .3], pepperoni: [.75, 0, 0], mushroom: [.8, 0, 0], cheese: [.8, 0, .3], lettuce: [.8, 0, 0], mayo: [.15, 0, 0], ketchup: [.15, 0, 0], mustard: [.15, 0, 0], orangejuice: [.3, 0, 0], limejuice: [.3, 0, 0], melonjuice: [.3, 0, 0] };
/** Foto do objeto inteiro, bem enquadrado. */
function snap(o: THREE.Object3D, pitch: number, px: number) {
  const g = new THREE.Group(); g.add(o); g.updateMatrixWorld(true); const b = new THREE.Box3(); o.traverseVisible(m => { if ((m as THREE.Mesh).isMesh && !m.userData.noShadow) b.expandByObject(m, true); });
  const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), h = s.y * Math.cos(pitch) + s.z * Math.sin(pitch), w = Math.max(s.x, h) * 1.16; return photo(g, { t: [c.x, c.y, c.z], w, h: w, pitch }, px);
}
/** A casquinha do pedido já vem com as bolas na ordem: o estado guarda os sabores, de baixo para cima, um algarismo (1 a 3) em base 4 cada. */
const coneCode = (l: FoodId[]) => l.reduce((a, f) => a * 4 + FLAVORS.indexOf(f as FlavorId) + 1, 0), coneFlavors = (v: number) => { const l: FlavorId[] = []; for (; v > 0; v = v >> 2) l.unshift(FLAVORS[(v & 3) - 1] ?? 'vanilla'); return l; };
const CONES = FLAVORS.flatMap(a => [[a], ...FLAVORS.filter(b => b !== a).flatMap(b => [[a, b], [a, b, FLAVORS.find(c => c !== a && c !== b)!]])]).map(coneCode).filter(v => v > 1);
function portrait(id: FoodId, v: number): THREE.Object3D {
  if (isJuice(id)) return makeJuiceGlass(id).obj;
  if (id === 'acai') return makeAcai([]).obj; if (id === 'milkpowder') return makePowderIcon();
  if (id === 'cone') return makeCone(coneFlavors(v)).cone; if (id === 'candy') { const g = new THREE.Group(); g.add(makeBowl(.74, .4, '#edb947'), makeCandyPile().obj); return g; }
  if (id === 'icecream') return makeCup(); if (id === 'strawberry' || id === 'chocolate' || id === 'vanilla') return makeBall(id); if (id === 'sprinkles' || id === 'syrup' || id === 'cherry') return makeSweet(id);
  if (isNoodle(id)) { const n = makeNoodles(id, v); if (v === 1) n.complete(); /* cru e queimado: sem molho, para o macarrão aparecer */ n.obj.position.y = .11; const g = new THREE.Group(); g.add(makePlate(1.5, isWhite(id) ? BLUE : undefined), n.obj); return g; } if (id === 'mince') return makeMince(v).obj;
  if (id === 'bacon') return makeBacon(v).obj; if (id === 'carbonara') return makeCarbonara(v).obj;
  if (id === 'cake') { const c = makeCakeDone(FROSTS[v - 3] ?? 'whitefrost', [], v < 3 ? v : 1); c.setEaten(.13); return c.obj; } if (id === 'shake') return makeShake(FLAVORS[v - 3] ?? 'vanilla', [], undefined, false).obj; if (id === 'whipped') return makeWhipIcon(); if (id === 'pinkfrost' || id === 'chocofrost' || id === 'whitefrost') return makeFrostBowl(id);
  if (id === 'ham' || id === 'olive' || id === 'berry' || id === 'banana') return whole(id);
  if (id === 'pizza' || id === 'sweetpizza') { const p = makePizza([], id === 'sweetpizza'); p.complete(v); return p.obj; }
  if (id === 'burger') return v === 1 ? makeSnack('burger', []) : makePart('patty', v).obj; if (id === 'hotdog') return v === 1 ? makeSnack('hotdog', []) : makePart('sausage', v).obj;
  if (id === 'fries') return makeFryBoxFull(v).obj; if (id === 'pepperoni') return makePepIcon(); if (id === 'onion') return makeOnionIcon(); if (id === 'mushroom') return makeCut(id).obj; if (id === 'cheese' || id === 'lettuce') return makePart(id).obj; if (id === 'ketchup' || id === 'mustard' || id === 'mayo') return makeBottle(id);
  return makeFood(id as MealId, v).obj;
}
export function thumb(id: FoodId, v = 1) {
  return thumbs[id + v] ??= readyURL(`icone:${id}:${v}`) ?? (() => { const o = portrait(id, v), [p, x, y] = POSE[id]!; o.rotation.set(x, y, 0); return snap(o, p, 224); })();
}
const HOT: FoodId[] = [...COOK, 'carbonara', ...NOODLES, 'bacon', 'mince', 'pizza', 'sweetpizza', 'cake', 'burger', 'hotdog', 'fries'];
/** O bolo e o milk-shake aparecem no pedido já na cor certa: estado 3 em diante = cada cobertura ou sabor. */
const TINT: Partial<Record<FoodId, FoodId[]>> = { cake: FROSTS, shake: FLAVORS };
const look = (id: FoodId, all: FoodId[]) => { if (id === 'cone') return coneCode(coneOf(all)[0]); const i = TINT[id]?.findIndex(t => all.includes(t)) ?? -1; return i < 0 ? 1 : 3 + i; };
/** Os desenhos de um pedido. */
export const imgs = (items: FoodId[]) => items.filter(i => items[0] !== 'cone' || !(FLAVORS as FoodId[]).includes(i)).map( /* na casquinha, a pilha já diz os sabores e a ordem */ i => img(i, look(i, items)));
/** Todos os ícones do jogo: [comida, estado]. */
export const ICONS: [FoodId, number][] = [...(Object.keys(POSE) as FoodId[]).map(i => [i, 1] as [FoodId, number]), ...(Object.keys(TINT) as FoodId[]).flatMap(i => TINT[i]!.map((_, n) => [i, 3 + n] as [FoodId, number])), ...CONES.map(v => ['cone', v] as [FoodId, number]), ...HOT.flatMap(i => [[i, 0], [i, 2]] as [FoodId, number][])];
/** Desenhos grandes da tela inicial. */
export const MENUS: Menu[] = ['meal', 'pizza', 'snack'];
export function cover(m: Menu) {
  return thumbs['menu' + m] ??= readyURL('icone:menu:' + m) ?? (() => {
    const g = new THREE.Group(), put = (o: THREE.Object3D, x: number, y: number, z: number, s = 1, r = 0) => { o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = r; g.add(o); };
    if (m === 'meal') { put(makePlate(1.8), 0, 0, 0); for (const i of ['fish', 'rice', 'broccoli'] as FoodId[]) { const q = SLOT[i]!; put(served(i).obj, q[0], .13, q[1], q[2]); } return snap(g, .8, 480); }
    if (m === 'pizza') { const p = makePizza(['pepperoni', 'mushroom']); p.complete(1); put(p.obj, 0, 0, 0, 1, .2); return snap(g, .8, 480); }
    put(makeSnack('burger', ['cheese', 'lettuce', 'tomato']), -.75, 0, -.5, 1); put(makeSnack('hotdog', ['ketchup', 'mustard']), .55, 0, 1.0, .95, .25); return snap(g, .5, 480);
  })();
}
export function img(id: FoodId, v = 1) { const i = new Image(); i.src = thumb(id, v); i.alt = NAME[id]; if (id === 'cone') i.dataset.alto = ''; return i; }
export const mark = (s: string) => { const i = document.createElement('i'); i.textContent = s; return i; };
export function ticket(items: FoodId[] | null) { $('tk').replaceChildren(...imgs(items ?? [])); $('tk').hidden = !items; }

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
  const el = document.createElement('div'); el.className = 'gauge pop'; el.style.width = `clamp(min(132px,36vw),${vw}vw,${vw * 14}px)`; const tot = raw + ok + burn;
  el.innerHTML = `<div><span class="raw" style="flex:${raw}"></span><span class="ok" style="flex:${ok}"><svg viewBox="0 0 40 40"><path d="M8 21l8 9L32 11" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="burn" style="flex:${burn}"></span><b></b></div>`;
  $('gauges').append(el); const m = el.querySelector('b')!;
  const g: Ga = { el, at, set(t) { const k = clamp(t / tot, 0, 1); m.style.left = `${5 + k * 90}%`; el.classList.toggle('now', t >= raw && t < raw + ok); el.classList.toggle('late', t >= raw + ok); },
    hit(x, y) { const r = el.getBoundingClientRect(); return x > r.left - 10 && x < r.right + 10 && y > r.top - 14 && y < r.bottom + 14; }, rm() { el.remove(); gauges.delete(g); } };
  g.set(0); gauges.add(g); return g;
}

// ---- transição ----
let pots = 0;
/** Espera `f` com a tela coberta. Se demorar um pouquinho, aparece a panelinha mexendo. */
export async function busyWith(f: () => Promise<unknown>) { const t = setTimeout(() => $('load').classList.remove('fim'), 250); pots++; try { await f(); } finally { clearTimeout(t); if (!--pots) $('load').classList.add('fim'); } }
/** Desenhos do pedido já baixados, para nenhum aparecer vazio no balão. Espera no máximo 4 segundos. */
export const iconsReady = (items: FoodId[]) => Promise.race([Promise.all(imgs(items).map(i => openImage(i.src))), wait(4)]);
export const iris = (on: boolean) => { $('iris').classList.toggle('on', on); if (on) sfx.whoosh(); return wait(.5); };

/** Reposiciona tudo o que segue o mundo. Roda depois de desenhar cada quadro. */
export function updateUI() {
  for (const b of bubs) { const p = project(b.at()), w = b.inn.offsetWidth; b.el.style.transform = `translate(${clamp(p[0] - (b.left ? w : 0), 8, Math.max(8, VW - w - 8))}px,${Math.max(p[1], b.inn.offsetHeight + 8)}px)`; }
  for (const g of gauges) { const p = project(g.at), w = g.el.offsetWidth; g.el.style.translate = `${clamp(p[0] - w / 2, 8, VW - w - 8)}px ${Math.min(p[1], VH - g.el.offsetHeight - 12)}px`; }
  const el = $('hand'), h = S.hint && !S.down && S.idle > (S.served < 1 ? 2 : 5) && S.mode !== 'busy' ? S.hint() : null, on = !!h && helping(h.k);
  el.style.display = on ? 'block' : 'none'; if (!h || !on) return;
  const D = h.mais ? 2.9 : 1.9, u = (T % D) / D; let p = h.a, s = 1, o = 1;
  if (h.turn) p = [h.a[0] + Math.cos(T * 3.4) * h.turn, h.a[1] + Math.sin(T * 3.4) * h.turn * .7];
  else if (h.b) { const k = smooth(clamp((u - .2) / .55, 0, 1)); const l = [h.a, ...h.via ? [h.via] : [], ...h.mais ?? [], h.b], n = l.length - 1, i = Math.min(n - 1, Math.floor(k * n)), A = l[i], B = l[i + 1], m = k * n - i; p = [A[0] + (B[0] - A[0]) * m, A[1] + (B[1] - A[1]) * m]; s = u < .12 ? 1.2 : 1; if (u > .88) o = (1 - u) / .12; } else s = 1 + .16 * Math.abs(Math.sin(T * 3.3));
  const w = el.clientWidth || 80; el.style.opacity = String(o); el.style.transform = `translate(${p[0] - w * .31}px,${p[1] - w * .19}px) rotate(${h.rot ?? 0}deg) scale(${s})`;
}
