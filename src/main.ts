import './style.css';
import { camera, canvas, draw, onTick, placeCamera, project, renderer, run } from './core/engine';
import { startAudio, toggleMute } from './game/audio';
import { CFG } from './game/config';
import { at, initKitchen } from './game/kitchen';
import { begin, debug, initSalon, progress, restore, warmPeople } from './game/salon';
import { S } from './game/state';
import { $, updateUI, warmThumbs } from './game/ui';

// ---- entrada: um dedo por vez ----
let pid: number | null = null;
const h = () => S.handlers[S.mode];
canvas.addEventListener('pointerdown', e => { if (pid != null) return; pid = e.pointerId; S.down = true; S.idle = 0; S.downAt = [e.clientX, e.clientY]; try { canvas.setPointerCapture(pid); } catch { /* ok */ } h()?.down?.(e.clientX, e.clientY); });
canvas.addEventListener('pointermove', e => { if (e.pointerId === pid) h()?.move?.(e.clientX, e.clientY); });
for (const t of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(t, e => { if (e.pointerId !== pid) return; pid = null; S.down = false; S.idle = 0; h()?.up?.(e.clientX, e.clientY); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
$('snd').onclick = () => $('snd').classList.toggle('mudo', toggleMute());

// ---- início ----
onTick(dt => { S.idle += dt; });
const paint = () => new Promise<void>(r => requestAnimationFrame(() => setTimeout(r, 0)));
async function boot() { // em pedaços, para a panelinha do carregamento aparecer e continuar mexendo
  await paint(); await paint(); initSalon(); await paint(); const kw = initKitchen(); await paint(); warmPeople(); await paint(); warmThumbs(); await paint();
  placeCamera(); renderer.compile(kw.scene, camera); draw(); run(updateUI); $('go').removeAttribute('disabled'); $('load').classList.add('fim'); setTimeout(() => $('load').remove(), 600);
}
$('go').onclick = () => { if (S.mode !== 'title') return; startAudio(); S.mode = 'busy'; $('start').hidden = true; void begin(); };
const hot = (window as any).claude?.hot; // só existe quando o jogo roda como artifact
hot?.snapshot?.(progress); if (hot?.ready) hot.ready(restore); else restore(hot?.data);
void boot();

/** Ganchos para os testes automáticos (ferramentas/jogar.mjs). */
(window as any).game = { CFG, S, debug, bell: () => project(at(3.35, .3, 1.75)), get hint() { return S.hint?.(); }, get its() { return S.its.map(i => ({ id: i.id, st: i.st, t: i.t, raw: i.raw, ok: i.ok })); } };
