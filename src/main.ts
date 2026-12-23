import './style.css';
import { canvas, chooseLevel, draw, onTick, prewarm, project, quality, run } from './core/engine';
import { loadTextures, made } from './core/textures';
import { startAudio, toggleMute } from './game/audio';
import { CFG } from './game/config';
import { outOf } from './game/stove';
import { at, initKitchen, KITCHEN_SHOT, kitchenExtras } from './game/kitchen';
import { P } from './game/progress';
import { arrive, begin, debug, initSalon, leave, progress, restore, salonExtras, SHOT } from './game/salon';
import { makeKitchenRoom } from './models/props';
import { makeSalon } from './models/salon';
import { ROOM_IDS, ROOMS } from './models/rooms';
import { S, type Menu } from './game/state';
import { initStreet, placeAt, playStreet, showStreet, streetExtras, streetShot } from './game/street';
import { $, cover, ICONS, MENUS, thumb, updateUI } from './game/ui';

// ---- entrada: um dedo por vez ----
let pid: number | null = null;
const h = () => S.handlers[S.mode];
canvas.addEventListener('pointerdown', e => { if (pid != null) return; pid = e.pointerId; S.down = true; S.idle = 0; S.downAt = [e.clientX, e.clientY]; try { canvas.setPointerCapture(pid); } catch { /* ok */ } h()?.down?.(e.clientX, e.clientY); });
canvas.addEventListener('pointermove', e => { if (e.pointerId === pid) h()?.move?.(e.clientX, e.clientY); });
for (const t of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(t, e => { if (e.pointerId !== pid) return; pid = null; S.down = false; S.idle = 0; h()?.up?.(e.clientX, e.clientY); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
$('snd').onclick = () => $('snd').classList.toggle('mudo', toggleMute());

// ---- início ----
onTick(dt => { S.idle += dt; S.still = S.down ? 0 : S.still + dt; });
const paint = () => new Promise<void>(r => requestAnimationFrame(() => setTimeout(r, 0)));
async function boot() { // em pedaços, para a panelinha do carregamento continuar mexendo
  await Promise.all([loadTextures(), loadTextures(P.room), document.fonts.load('800 20px "Baloo 2"')]); await paint(); const sw = initSalon(); await paint(); const kw = initKitchen(P.room); await paint();
  const ex = salonExtras(); await prewarm(sw, SHOT.salon, ex); await paint(); const post = quality > 0; chooseLevel(); await paint(); // mede a velocidade com tudo já compilado
  if (post !== quality > 0) await prewarm(sw, SHOT.salon, ex); await prewarm(kw, KITCHEN_SHOT, kitchenExtras()); await paint();
  const tw = initStreet(arrive); await paint(); await prewarm(tw, streetShot(), streetExtras()); await paint();
  showStreet(false); draw(); run(updateUI); for (const b of cards) { b.querySelector('img')!.src = cover(b.dataset.menu as Menu); b.disabled = false; } $('load').classList.add('fim'); setTimeout(() => $('load').remove(), 600); void playStreet();
}
const cards = [...document.querySelectorAll<HTMLButtonElement>('#cards button')];
for (const b of cards) b.onclick = () => { if (S.mode !== 'title') return; startAudio(); S.mode = 'busy'; $('start').hidden = true; void begin(b.dataset.menu as Menu); };
$('casa').onclick = () => { if ((S.mode === 'salon' || S.mode === 'title') && !S.down) void leave(); };
const hot = (window as any).claude?.hot; // só existe quando o jogo roda como artifact
hot?.snapshot?.(progress); if (hot?.ready) hot.ready(restore); else restore(hot?.data);
void boot();

/** Ganchos para os testes automáticos (ferramentas/jogar.mjs). */
/** Texturas e ícones gerados, para ferramentas/assar.mjs. */
(window as any).assar = () => { const icons = [...ICONS.map(([id, v]) => [`icone:${id}:${v}`, thumb(id, v)]), ...MENUS.map(m => ['icone:menu:' + m, cover(m)])]; for (const i of ROOM_IDS) { makeKitchenRoom(ROOMS[i].look); makeSalon(i); } // passa por todos os restaurantes
  return [...[...made].map(([k, c]) => [k, c.toDataURL('image/webp', k[0] === 'n' ? .95 : .9)]), ...icons]; };
(window as any).game = { CFG, S, P, debug, place: placeAt, out: (id: string) => outOf[id]().map(p => project(p)), bowl: (i: number) => project(at(-4.1, .4, [-1.1, .45, 2][i])), bell: () => project(at(3.35, .3, 1.55)), get hint() { return S.hint?.(); }, get its() { return S.its.map(i => ({ id: i.id, st: i.st, t: i.t, raw: i.raw, ok: i.ok })); } };

// Instalado no tablet (endereço próprio): guarda o jogo para abrir na hora e sem internet.
if (import.meta.env.PROD && location.protocol === 'https:' && document.querySelector('link[rel=manifest]') && !/claude/.test(location.hostname)) navigator.serviceWorker?.register('./sw.js').catch(() => { /* sem espaço ou bloqueado: joga igual */ });
