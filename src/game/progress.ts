import { ROOM_IDS, ROOMS } from '../models/rooms';
import type { RoomId } from '../models/rooms/types';
import { clamp } from '../core/util';
import { sfx } from './audio';
import { $, cover } from './ui';

/** Corações e restaurantes: cada cliente feliz dá um coração, que nunca se perde. Fica guardado no aparelho. */
const KEY = 'comidinha-progresso', q = new URLSearchParams(location.search), admin = q.has('admin-coracoes') || q.has('admin-restaurante'); // nos testes, nada é gravado
export const P = { hearts: 0, room: 'casa' as RoomId, /** restaurantes que ela já viu abrir */ seen: ['casa'] as RoomId[] };
try { const d = JSON.parse(localStorage.getItem(KEY) ?? '{}'); if (d.hearts > 0) P.hearts = Math.floor(d.hearts); if (Array.isArray(d.seen)) P.seen = ROOM_IDS.filter(i => i === 'casa' || d.seen.includes(i)); if (ROOM_IDS.includes(d.room)) P.room = d.room; } catch { /* sem memória: começa do zero */ }
if (q.has('admin-coracoes')) { P.hearts = Number(q.get('admin-coracoes')) || 0; P.room = 'casa'; P.seen = ROOM_IDS.filter(isOpen); } // ?admin-coracoes=3: começa com três
if (q.has('admin-restaurante')) { P.hearts = Math.max(P.hearts, 99); P.seen = [...ROOM_IDS]; const r = q.get('admin-restaurante') as RoomId; P.room = ROOM_IDS.includes(r) ? r : 'casa'; } // ?admin-restaurante=praia: tudo aberto, começando nele
if (!isOpen(P.room)) P.room = 'casa';
const save = () => { if (!admin) try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { /* sem memória */ } };

function isOpen(id: RoomId) { return P.hearts >= ROOMS[id].hearts; }
const next = () => ROOM_IDS.find(i => !isOpen(i));
/** Quanto falta para abrir, de 0 a 1: conta a partir do restaurante anterior. */
function filled(id: RoomId) { const i = ROOM_IDS.indexOf(id), a = i ? ROOMS[ROOM_IDS[i - 1]].hearts : 0, b = ROOMS[id].hearts; return b > a ? clamp((P.hearts - a) / (b - a), 0, 1) : 1; }

const LOCK = '<svg class="cadeado" viewBox="0 0 40 46" aria-hidden="true"><path class="arco" d="M11 22v-8a9 9 0 0 1 18 0v8" fill="none" stroke="#4a3328" stroke-width="5" stroke-linecap="round"/><rect x="4" y="20" width="32" height="24" rx="7" fill="#ffc93c" stroke="#4a3328" stroke-width="3.500"/><circle cx="20" cy="30" r="3.500" fill="#4a3328"/><path d="M20 31v6" stroke="#4a3328" stroke-width="3.500" stroke-linecap="round"/></svg>';
/** Casinha com a figura do restaurante; fechado fica cinza e vai se colorindo de baixo para cima. */
function house(id: RoomId, k: number) { const s = cover(`room:${id}`); return `<span class="telhado"></span><span class="sala"><img class="cinza" src="${s}" alt="" draggable="false"><img class="cor" src="${s}" alt="" draggable="false" style="--k:${k}"></span>`; }

/** Fileira de casinhas da tela de início. */
export function paintRooms(go: (id: RoomId) => void) {
  $('rooms').replaceChildren(...ROOM_IDS.map(id => {
    const b = document.createElement('button'), open = isOpen(id); b.dataset.room = id; b.className = `casinha ${open ? 'aberta' : 'fechada'}${id === P.room ? ' aqui' : ''}${open && !P.seen.includes(id) ? ' nova' : ''}`; b.setAttribute('aria-label', NAMES[id]);
    b.innerHTML = house(id, open ? 1 : filled(id)) + (open ? '' : LOCK); b.onclick = () => { if (isOpen(id)) { if (id !== P.room) go(id); else sfx.tap(); return; } sfx.nope(); b.classList.remove('nega'); void b.offsetWidth; b.classList.add('nega'); };
    return b;
  }));
}
const NAMES: Record<RoomId, string> = { casa: 'Casinha', praia: 'Praia', fazenda: 'Fazenda', neve: 'Chalé na neve', arvore: 'Casa na árvore', trem: 'Trem', castelo: 'Castelo', mar: 'Fundo do mar', espaco: 'Nave espacial' };

/** Coração no canto, com a figura do próximo restaurante enchendo ao lado. */
export function paintHearts() {
  $('hearts').hidden = !P.hearts; $('n').textContent = String(P.hearts); const n = next(), e = $('prox'); e.hidden = !n; if (!n) return;
  if (e.dataset.room !== n) { e.dataset.room = n; e.innerHTML = house(n, 0); void e.offsetWidth; } e.querySelector<HTMLElement>('.cor')!.style.setProperty('--k', String(filled(n)));
}
export function addHeart() { P.hearts++; save(); paintHearts(); const e = $('hearts'); e.classList.remove('ganhou'); void e.offsetWidth; e.classList.add('ganhou'); }
export function enterRoom(id: RoomId) { P.room = id; if (!P.seen.includes(id)) P.seen.push(id); save(); }
/** Restaurante que acabou de abrir e ela ainda não viu. */
export const fresh = () => ROOM_IDS.find(i => isOpen(i) && !P.seen.includes(i));

/** A festa de abrir: a casinha aparece fechada, o cadeado solta e ela se colore. Termina quando a menina toca nela. */
export function celebrate(id: RoomId) {
  return new Promise<void>(done => {
    const e = $('abriu'), b = document.createElement('button'); b.className = 'casinha'; b.dataset.room = id; b.setAttribute('aria-label', NAMES[id]); b.innerHTML = '<span class="raios"></span>' + house(id, 0) + LOCK; e.replaceChildren(b); e.hidden = false; sfx.pop();
    let ok = false; setTimeout(() => { b.classList.add('soltou'); b.querySelector<HTMLElement>('.cor')!.style.setProperty('--k', '1'); sfx.yay(); }, 1100); setTimeout(() => { ok = true; b.classList.add('pronta'); }, 2100);
    b.onclick = () => { if (!ok) return; ok = false; sfx.tap(); done(); };
  });
}
