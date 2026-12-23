import { ROOM_IDS } from '../models/rooms';
import type { RoomId } from '../models/rooms/types';
import { clamp } from '../core/util';
import { CFG } from './config';
import type { Menu } from './state';
import { $ } from './ui';

/** Corações, restaurantes e expediente. Cada prato certo dá um coração, que nunca se perde. Fica guardado no aparelho. */
const KEY = 'comidinha-progresso', q = new URLSearchParams(location.search), admin = ['coracoes', 'restaurante', 'expediente', 'nivel', 'xp'].some(k => q.has('admin-' + k)); // nos testes, nada é gravado
export const P = {
  hearts: 0, room: 'casa' as RoomId,
  /** restaurantes que ela já abriu */
  seen: ['casa'] as RoomId[],
  /** corações que já voaram até um prédio da rua */
  shown: 0,
  /** o expediente de hoje: um número por cliente atendido, com os corações que ele deu */
  day: [] as number[],
  /** experiência: pratos certos em cada modo, sem contar sobremesa. Vale em qualquer restaurante e nunca diminui */
  xp: { meal: 0, pizza: 0, snack: 0 } as Record<Menu, number>,
};
const MODES: Menu[] = ['meal', 'pizza', 'snack'];
const goal = (id: RoomId) => CFG.metas[id];
const num = (v: unknown) => typeof v === 'number' && v > 0 ? Math.floor(v) : 0;
try {
  const d = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; P.hearts = num(d.hearts); P.shown = Math.min(P.hearts, 'shown' in d ? num(d.shown) : P.hearts); if (Array.isArray(d.day)) P.day = d.day.map(num);
  for (const m of MODES) P.xp[m] = num(d.xp?.[m]);
  if (Array.isArray(d.seen)) P.seen = ROOM_IDS.filter(i => i === 'casa' || d.seen.includes(i)); if (ROOM_IDS.includes(d.room)) P.room = d.room;
} catch { /* sem memória: começa do zero */ }
if (q.has('admin-coracoes')) { // ?admin-coracoes=14: começa com 14; o último restaurante alcançado espera ela abrir
  P.hearts = P.shown = num(Number(q.get('admin-coracoes'))); P.day = []; P.room = 'casa'; const got = ROOM_IDS.filter(i => P.hearts >= goal(i)); P.seen = got.length > 1 ? got.slice(0, -1) : got;
}
if (q.has('admin-restaurante')) { P.hearts = P.shown = Math.max(P.hearts, goal(ROOM_IDS[ROOM_IDS.length - 1])); P.seen = [...ROOM_IDS]; const r = q.get('admin-restaurante') as RoomId; P.room = ROOM_IDS.includes(r) ? r : 'casa'; } // ?admin-restaurante=praia: tudo aberto, começando nele
if (q.has('admin-expediente')) CFG.expediente = Math.max(1, num(Number(q.get('admin-expediente')))); // ?admin-expediente=1: o dia acaba depois de um cliente
if (q.has('admin-nivel')) for (const m of MODES) P.xp[m] = [0, ...CFG.niveis][Math.min(CFG.niveis.length, num(Number(q.get('admin-nivel'))))]; // ?admin-nivel=3: os três modos já com três estrelas
if (q.has('admin-xp')) for (const m of MODES) P.xp[m] = num(Number(q.get('admin-xp'))); // ?admin-xp=2: dois pratos certos em cada modo; o próximo já dá a primeira estrela
if (!P.seen.includes(P.room)) P.room = 'casa';
if (P.day.length >= CFG.expediente) P.day = [];
const save = () => { if (!admin) try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { /* sem memória: vale até fechar */ } };

export const isOpen = (id: RoomId) => P.seen.includes(id);
/** Já tem corações para abrir e espera o toque dela. */
export const ready = (id: RoomId) => !isOpen(id) && P.shown >= goal(id);
/** Quanto do prédio está pintado com `n` corações: conta a partir do restaurante anterior. */
export function filled(id: RoomId, n: number) { const i = ROOM_IDS.indexOf(id), a = i ? goal(ROOM_IDS[i - 1]) : 0, b = goal(id); return b > a ? clamp((n - a) / (b - a), 0, 1) : 1; }
/** Para qual prédio vai o coração número `n`. */
export const target = (n: number) => ROOM_IDS.find(i => goal(i) >= n);
/** `first` = primeiro prato certo deste cliente; a sobremesa conta para o mesmo. */
export function addHeart(first: boolean) { P.hearts++; if (first || !P.day.length) P.day.push(1); else P.day[P.day.length - 1]++; save(); }
/** Os corações que ainda não voaram; a partir daqui contam como entregues. Devolve quantos já tinham voado. */
export function deliverHearts() { const from = P.shown; P.shown = P.hearts; save(); return from; }
export function openRoom(id: RoomId) { if (!isOpen(id)) P.seen.push(id); save(); }
export function enterRoom(id: RoomId) { P.room = id; save(); }
/** Estrelas ganhas num modo: quanto mais, mais completos os pedidos. */
export const level = (m: Menu) => CFG.niveis.filter(n => P.xp[m] >= n).length;
/** Mais um prato certo neste modo. Devolve `true` se ela ganhou uma estrela. */
export function learnDish(m: Menu) { const a = level(m); P.xp[m]++; save(); return level(m) > a; }
/** Estrelas embaixo de cada comida, na hora de escolher: cheias as que ela já ganhou, e a próxima enchendo de baixo para cima. */
export function paintStars() {
  for (const b of document.querySelectorAll<HTMLElement>('#cards button')) {
    const m = b.dataset.menu as Menu, l = level(m), e = b.querySelector('.estrelas') ?? b.appendChild(Object.assign(document.createElement('span'), { className: 'estrelas' })), from = [0, ...CFG.niveis];
    e.innerHTML = CFG.niveis.map((n, i) => STAR(i < l ? 1 : i > l ? 0 : (P.xp[m] - from[i]) / (n - from[i]), m + i)).join('');
  }
}
export const dayOver = () => P.day.length >= CFG.expediente;
export function newDay() { P.day = []; save(); }

const SHAPE = 'M20 3.500c1.300 0 2.300.800 2.900 2l3.300 6.900 7.500 1.100c2.700.400 3.700 3.600 1.800 5.500l-5.400 5.300 1.300 7.500c.500 2.700-2.300 4.700-4.700 3.400L20 31.700l-6.700 3.500c-2.400 1.300-5.200-.700-4.700-3.400l1.300-7.500L4.500 19c-1.900-1.900-.900-5.100 1.800-5.500l7.500-1.100L17.100 5.500c.600-1.200 1.600-2 2.900-2z';
const STAR = (k: number, id: string) => `<svg viewBox="0 0 40 39"><clipPath id="e${id}"><rect x="0" y="${(37 - 33.5 * k).toFixed(1)}" width="40" height="40"/></clipPath><path d="${SHAPE}" fill="#ead9bd"/><path d="${SHAPE}" fill="#ffc22e" clip-path="url(#e${id})"/><path d="${SHAPE}" fill="none" stroke="${k >= 1 ? '#e8961c' : '#d3bb93'}" stroke-width="2.200"/></svg>`;

// ---- marcador do dia: o sol anda um passo por cliente e vira lua; atrás dele ficam os corações ----
const HEART = '<svg viewBox="0 0 30 28"><path d="M15 27C5 19 1 14 1 8.500 1 4 4.500 1 8.300 1 11 1 13.600 2.500 15 5c1.400-2.500 4-4 6.700-4C25.500 1 29 4 29 8.500 29 14 25 19 15 27z" fill="#e8472f"/></svg>';
const SUN = `<svg viewBox="0 0 44 44"><g stroke="#f5a524" stroke-width="4" stroke-linecap="round">${Array.from({ length: 8 }, (_, i) => `<path d="M22 6V3" transform="rotate(${i * 45} 22 22)"/>`).join('')}</g><circle cx="22" cy="22" r="12" fill="#ffc93c" stroke="#f5a524" stroke-width="2.500"/></svg>`;
const MOON = '<svg viewBox="0 0 44 44"><path d="M28 5a17.500 17.500 0 1 0 11 24A14.500 14.500 0 0 1 28 5z" stroke-width="2.500" stroke-linejoin="round"/></svg>';
/** Desenha o dia até agora: um coração por cliente que já foi embora, e o sol no próximo. */
export function paintDay() {
  const e = $('day'), n = CFG.expediente, gone = P.day.length; if (e.childElementCount !== n + 2) e.innerHTML = '<span class="passo"></span>'.repeat(n) + `<span class="lua">${MOON}</span><span class="sol">${SUN}</span>`;
  for (let i = 0; i < n; i++) { const c = e.children[i], h = Math.min(2, P.day[i] ?? 0); if (c.childElementCount !== h) c.innerHTML = HEART.repeat(h); }
  e.style.setProperty('--g', String(gone)); e.classList.toggle('noite', gone >= n); e.hidden = false;
}
/** O coração acabou de ser ganho: o sol pula. */
export function cheerDay() { const s = $('day').querySelector<HTMLElement>('.sol'); if (!s) return; s.classList.remove('pula'); void s.offsetWidth; s.classList.add('pula'); }
