import './style.css';
import { crashed, forget, LITE, opened, opening } from './core/device';
import { breath, canvas, chooseLevel, draw, onTick, prewarm, project, quality, run, setShot, setWorld, warm, type World } from './core/engine';
import { made, textureCount, texturesReady } from './core/textures';
import { dispose } from './core/util';
import { startAudio, toggleMute } from './game/audio';
import { CFG } from './game/config';
import { outOf } from './game/stove';
import { allParts, at, initKitchen } from './game/kitchen';
import { P } from './game/progress';
import { allDishes, arrive, begin, debug, initSalon, leave, progress, restore, salonExtras } from './game/salon';
import { makeKitchenRoom } from './models/props';
import { makeSalon } from './models/salon';
import { ROOM_IDS, ROOMS } from './models/rooms';
import { side, tall } from './game/tall';
import { S, type Menu } from './game/state';
import { initStreet, placeAt, showStreet, streetExtras, streetShot } from './game/street';
import { plated } from './game/food';
import { giveTray, introAt, introReady } from './game/inicio';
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
/** Abre só a rua. Salão, bancada e cada receita são montados quando ela chega neles, com a tela coberta (salon.ts e kitchen.ts). */
async function boot() {
  opening(); const bar = setInterval(() => { const [a, b] = textureCount(); $('load').style.setProperty('--k', String(b ? .15 + .55 * a / b : .1)); }, 120), k = (v: number) => { clearInterval(bar); $('load').style.setProperty('--k', String(v)); };
  await breath(); const tw = initStreet(arrive), ex = streetExtras(); await breath(); await texturesReady(); k(.75); await breath();
  await prewarm(tw, streetShot(), ex); k(.9); await breath(); const post = quality > 0; setWorld(tw); setShot(streetShot()); chooseLevel(); if (post !== quality > 0) await prewarm(tw, streetShot(), ex); ex.forEach(dispose); k(1); await breath();
  showStreet(false); draw(); run(updateUI); $('load').classList.add('fim'); setTimeout(() => $('load').classList.remove('abrindo'), 450); opened(); clearTimeout(late); introReady(); void snack(tw);
  for (const b of cards) { const i = b.querySelector('img')!; i.src = cover(b.dataset.menu as Menu); b.disabled = false; }
  if ('requestIdleCallback' in window) requestIdleCallback(offline, { timeout: 8000 }); else setTimeout(offline, 4000);
}
/** A comidinha que ela mostra na bandeja: montada depois que o jogo já abriu, sem fazer ninguém esperar. */
async function snack(w: World) { const o = plated([{ id: 'burger', v: 1 }, { id: 'cheese', v: 1 }, { id: 'tomato', v: 1 }]).obj; await warm(w, o); if (!giveTray(o)) dispose(o); }
/** Não abriu: mostra um botão de tentar de novo e, para o adulto, o que aconteceu. */
function stuck(why: unknown) { const l = $('load'); if (l.classList.contains('fim') || l.querySelector('button')) return; console.error(why); const b = document.createElement('button'), p = document.createElement('small'); b.id = 'denovo'; b.ariaLabel = 'Tentar de novo'; b.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M31 13a13 13 0 1 0 2 10M32 5v9h-9" fill="none" stroke="#fffaf1" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'; b.onclick = retry; p.textContent = String((why as Error)?.message ?? why).slice(0, 160); l.append(b, p); }
let again = false; const retry = () => { again = true; location.reload(); };
const late = setTimeout(() => stuck('Está demorando mais que o normal. Confira a internet.'), 45000);
// A placa de vídeo do celular desistiu (pouca memória, ou o jogo ficou em segundo plano): abre de novo sozinho, no modo leve se foi abrindo.
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (crashed < 3) retry(); else stuck('A placa de vídeo parou de responder.'); });
const cards = [...document.querySelectorAll<HTMLButtonElement>('#cards button')];
for (const b of cards) b.onclick = () => { if (S.mode !== 'title') return; startAudio(); S.mode = 'busy'; $('start').hidden = true; void begin(b.dataset.menu as Menu); };
$('casa').onclick = () => { if ((S.mode === 'salon' || S.mode === 'title') && !S.down) void leave(); };
const hot = (window as any).claude?.hot; // só existe quando o jogo roda como artifact
hot?.snapshot?.(progress); if (hot?.ready) hot.ready(restore); else restore(hot?.data);
addEventListener('pagehide', () => { if (!again) forget(); }); // ela saiu por conta própria: não conta como queda
boot().catch(stuck);

/** Ganchos para os testes automáticos (ferramentas/jogar.mjs). */
/** Texturas e ícones gerados, para ferramentas/assar.mjs. */
(window as any).assar = () => { initSalon(); salonExtras(); allDishes(); initKitchen('casa'); allParts(); const icons = [...ICONS.map(([id, v]) => [`icone:${id}:${v}`, thumb(id, v)]), ...MENUS.map(m => ['icone:menu:' + m, cover(m)])]; for (const i of ROOM_IDS) { makeKitchenRoom(ROOMS[i].look); makeSalon(i); } // passa por todos os restaurantes
  return [...[...made].map(([k, c]) => [k, c.toDataURL('image/webp', k[0] === 'n' ? .95 : .9)]), ...icons]; };
(window as any).game = { CFG, S, P, debug, LITE, place: placeAt, get intro() { return introAt(); }, out: (id: string) => outOf[id]().map(p => project(p)), bowl: (i: number) => { const z = [-1.1, .45, 2][i]; return project(tall() ? at((z - .45) * 1.42, .4, 3.35) : at(-4.1, .4, z)); }, bell: () => { const p = side(3.35, 1.55); return project(at(p[0], .3, p[1])); }, get hint() { return S.hint?.(); }, get its() { return S.its.map(i => ({ id: i.id, st: i.st, t: i.t, raw: i.raw, ok: i.ok })); } };

// Instalado no aparelho (endereço próprio): depois de abrir, guarda o jogo inteiro para a próxima vez ser na hora e sem internet.
function offline() { if (import.meta.env.PROD && location.protocol === 'https:' && document.querySelector('link[rel=manifest]') && !/claude/.test(location.hostname)) navigator.serviceWorker?.register(LITE ? './sw.js?leve' : './sw.js').catch(() => { /* sem espaço ou bloqueado: joga igual */ }); }
