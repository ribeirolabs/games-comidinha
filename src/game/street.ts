import * as THREE from 'three';
import { back, moveShot, onTick, project, setShot, setWorld, shot, tintWorld, tween, VH, VW, wait, type World } from '../core/engine';
import { clamp, mesh, mix, PI } from '../core/util';
import { makePerson } from '../models/people';
import { makeRing } from '../models/props';
import type { RoomId } from '../models/rooms/types';
import { DAY, DUSK, heartGeo, heartMat, LOTS, makeStreet, STREET_SHOT, type Street } from '../models/street';
import type { Person } from '../models/types';
import { sfx, startAudio } from './audio';
import { confetti } from './confetti';
import { deliverHearts, filled, isOpen, openRoom, P, paintStars, ready, target } from './progress';
import { did, S, say } from './state';
import { $, iris } from './ui';
import { stroll } from './walk';
import { initIntro, tickIntro } from './inicio';

/** A rua: ela escolhe o restaurante, os corações do dia chegam aos prédios e ela abre os novos. Desliza para o lado com o dedo. */
const MAX = 12, SIZE = .74, FULL = .94; // FULL: com todos os corações, só a pontinha fica sem tinta até ela abrir
let st: Street, chef: Person, ring: THREE.Object3D, on = false, tall = false, fresh: RoomId | null = null, opening: RoomId | null = null, swing: { id: RoomId; t: number } | null = null, enter: (id: RoomId) => Promise<void>;
const hearts: THREE.Mesh[] = [];

export function initStreet(go: (id: RoomId) => Promise<void>): World {
  enter = go; st = makeStreet(); chef = makePerson(0); chef.obj.scale.setScalar(SIZE); ring = makeRing(.95); ring.visible = false; st.world.scene.add(chef.obj, ring);
  for (let i = 0; i < MAX; i++) { const h = mesh(heartGeo(), heartMat()); h.visible = false; st.world.scene.add(h); hearts.push(h); }
  S.handlers.street = { down, move, up }; onTick(tick); layout(); introOn = true; showStreet(false);
  initIntro({ st, chef, heart: hearts[0], room: P.room, half, end: () => { pan = st.focus(P.room, half()); return streetShot(); }, turned: () => { if (wantTall() === tall) return false; layout(); return true; }, done() { introOn = false; st.look(pan, half()); setShot(streetShot()); home(); void playStreet(); } });
  return st.world;
}
export const streetExtras = () => [confetti([0, 0, 0]).obj];
export const streetShot = () => { const s = STREET_SHOT[tall ? 'tall' : 'wide']; return { ...s, t: [pan, s.t[1], s.t[2]] as [number, number, number] }; };

function tick(dt: number, t: number) {
  if (!on) return; if (introOn) { tickIntro(dt, t); st.update(dt, t); chef.update(dt, t); lockTick(dt, t); return; } if (S.mode === 'street') { if (wantTall() !== tall) layout(); slide(dt); } st.look(pan, half()); st.update(dt, t); chef.update(dt, t); lockTick(dt, t);
  ring.visible = !!fresh && S.mode === 'street'; if (ring.visible) ring.scale.setScalar(1 + Math.sin(t * 5) * .06);
}
function lockTick(dt: number, t: number) {
  for (const id of LOTS) { const l = st.locks[id]; if (!l.obj.visible || opening === id) continue; const call = S.mode === 'street' && ready(id), no = swing?.id === id ? swing : null; // cheio: o cadeado balança chamando
    l.pad.rotation.z = no ? Math.sin(no.t * 26) * .3 * (1 - no.t / .6) : call ? Math.sin(t * 9) * .2 * Math.max(0, Math.sin(t * 2.2)) : 0; const k = call ? 1 + .16 * Math.abs(Math.sin(t * 4.4)) : 1; l.heart.scale.set(.42 * k, .42 * k, .34); if (S.mode === 'street') l.pad.scale.setScalar(call ? 1.3 : 1.12); }
  if (swing && (swing.t += dt) > .6) swing = null;
}

// ---- câmera: desliza ao longo da rua ----
/** a tela inicial está no ar, com a câmera perto da chef */
let introOn = false;
let pan = 0, vel = 0, drag = false, lastX = 0, moved = 0;
/** Em pé, duas fileiras; deitado, uma. */
const wantTall = () => VW / VH < 1.05;
/** Metade da largura que aparece, em unidades da rua. */
const half = () => { const s = STREET_SHOT[tall ? 'tall' : 'wide']; return Math.max(s.w, s.h * VW / VH) / 2; };
function layout() { tall = wantTall(); st.setTall(tall); home(); if (on) { pan = st.focus(fresh ?? P.room, half()); setShot(streetShot()); } }
const setPan = (x: number) => { pan = x; shot.t[0] = x; };
function slide(dt: number) {
  const [a, b] = st.range(half()); if (S.down && drag) { vel = mix(vel, moved / Math.max(dt, .001), .4); moved = 0; return; }
  if (pan < a || pan > b) { vel = 0; setPan(mix(pan, clamp(pan, a, b), 1 - Math.exp(-dt * 11))); } else if (Math.abs(vel) > .02) { setPan(clamp(pan + vel * dt, a - .6, b + .6)); vel *= Math.exp(-dt * 3.6); }
}
/** Leva a câmera até mostrar o prédio. */
async function panTo(id: RoomId, d = .9, f?: (dx: number) => void) { const a = pan, b = st.focus(id, half()); vel = 0; if (Math.abs(b - a) < .05) return; await tween(clamp(Math.abs(b - a) / 9, .5, d), k => { const x = mix(a, b, k); f?.(x - pan); setPan(x); }); }
function down(x: number) { startAudio(); drag = false; vel = 0; lastX = x; moved = 0; }
function move(x: number) {
  const px = VW / (half() * 2); if (!drag && Math.abs(x - S.downAt[0]) > 14) { drag = true; lastX = x; did('slide'); } if (!drag) return;
  const [a, b] = st.range(half()), d = (lastX - x) / px; lastX = x; const stiff = pan + d < a || pan + d > b ? .35 : 1; setPan(clamp(pan + d * stiff, a - 1.4, b + 1.4)); moved += d * stiff;
}
function up(x: number, y: number) { startAudio(); /* o iPad só libera o som quando o dedo sai */ if (!drag && Math.hypot(x - S.downAt[0], y - S.downAt[1]) < 40) tap(x, y); }

function home() { const [x, z] = st.stand(fresh ?? P.room); chef.obj.position.set(x, 0, z); chef.obj.rotation.y = 0; if (fresh) mark(fresh); }
function mark(id: RoomId) { const [x, z] = st.stand(id); ring.position.set(x, .03, z); }
/** Ponto do prédio na tela, para a mãozinha e os testes. */
export const placeAt = (id: RoomId) => project(st.at(id, 0, ready(id) ? .95 : 2, .9));

/** Mostra a rua, com a tela coberta. `night` = fim do expediente. */
export function showStreet(night: boolean) {
  on = true; fresh = null; S.mode = 'busy'; S.hint = null; tall = wantTall(); st.setTall(tall); st.setDusk(night ? 1 : 0); tintWorld(st.world, night ? DUSK : DAY);
  for (const id of LOTS) { const o = isOpen(id); paint(id, P.shown); st.setOpen(id, o); st.locks[id].obj.visible = !o; }
  home(); chef.face = night ? 'yay' : 'ok'; chef.pose = night ? 'yay' : 'wave'; vel = 0; pan = st.focus((introOn || P.hearts > P.shown ? null : LOTS.find(ready)) ?? P.room, half()); st.look(pan, half()); setWorld(st.world); setShot(streetShot());
}
const paint = (id: RoomId, n: number) => st.setPaint(id, isOpen(id) ? 2 : filled(id, n) * FULL);
/** Depois que a tela abre: os corações voam, e a escolha é dela. */
export async function playStreet() {
  if (P.hearts > P.shown) await fly(deliverHearts()); chef.pose = 'wave'; chef.face = 'ok'; const id = LOTS.find(ready); await panTo(id ?? P.room); choose();
}
function choose() {
  S.mode = 'street'; S.idle = 0; const id = LOTS.find(ready), to = id ?? fresh ?? P.room; say(id ? 'Olha! Dá para abrir!' : 'Onde vamos cozinhar?');
  S.hint = () => { if (!id && (S.learn.place ?? 0) > 1) { const y = VH * .86; return { k: 'slide', a: [VW * .7, y], b: [VW * .3, y] }; } return { k: id ? 'unlock' : 'place', a: placeAt(to) }; };
}

/** Os corações do dia aparecem em volta da chef e vão, um a um, pintar o próximo prédio. */
async function fly(from: number) {
  const n = Math.min(MAX, P.shown - from), c = chef.obj.position, skip = P.shown - n, w = Math.min(.62, 3.2 / n), run: Promise<void>[] = []; if (skip > from) LOTS.forEach(i => paint(i, skip));
  const x0 = Math.max(pan - half() + .5 + w * (n - 1) / 2, c.x);
  for (let i = 0; i < n; i++) { const h = hearts[i], a = i - (n - 1) / 2; h.position.set(x0 + a * w, 2.45 - Math.abs(a) * .05, c.z + .1); h.rotation.set(0, 0, -a * .06); h.visible = true; sfx.pop(); void tween(.32, k => h.scale.setScalar(Math.max(.01, k * .56)), back); await wait(.1); }
  await wait(.45); await panTo(lotOf(skip + 1), 1.4, dx => { for (let i = 0; i < n; i++) hearts[i].position.x += dx; }); // vão junto com a câmera, se o prédio está longe
  for (let i = 0; i < n; i++) { run.push(send(hearts[i], skip + i + 1)); await wait(.3); }
  await Promise.all(run); await wait(.25);
}
const lotOf = (n: number) => { const id = target(n); return id && LOTS.includes(id) ? id : P.room; };
async function send(h: THREE.Mesh, n: number) {
  const id = lotOf(n), lock = !isOpen(id), a = h.position.clone(), b = st.at(id, 0, lock ? .95 : 2.2, lock ? 1.9 : 1.2);
  await tween(.62, k => { h.position.set(mix(a.x, b[0], k), mix(a.y, b[1], k) + Math.sin(k * PI) * 1.5, mix(a.z, b[2], k)); h.rotation.y = k * PI * 2; h.scale.setScalar(.56 - .2 * k); });
  h.visible = false; sfx.coin(); if (!lock) return; const l = st.locks[id], f = filled(id, n - 1), g = filled(id, n); await tween(.4, k => { st.setPaint(id, mix(f, g, k) * FULL); l.pad.scale.setScalar(1.12 + Math.sin(k * PI) * .22); });
}

/** A chef chega perto: se estava longe, aparece logo fora da tela e vem andando. */
function near(id: RoomId) { const c = chef.obj.position, x = st.stand(id)[0], far = half() * 1.1; if (Math.abs(c.x - x) > far) c.x = x + Math.sign(c.x - x) * far; const r = st.route([c.x, c.z], id); let d = 0, px = c.x, pz = c.z; for (const q of r) { d += Math.hypot(q[0] - px, q[1] - pz); [px, pz] = q; } return { r, d }; }

/** Ela tocou no cadeado: ele solta, a corrente cai e o prédio fica todo colorido. */
async function unlock(id: RoomId) {
  S.mode = 'busy'; S.hint = null; did('unlock'); opening = id; const l = st.locks[id], y = l.pad.position.y, z = l.pad.position.z; sfx.unlock(); say('Abriu!');
  const { r, d } = near(id), go = stroll(chef, r, 0, Math.max(5, d / 1.3)); chef.pose = 'idle'; void panTo(id);
  await tween(.3, k => { l.bow.position.y = .24 + k * .16; l.bow.rotation.y = k * .7; l.pad.rotation.z = Math.sin(k * PI * 3) * .1; }, back);
  sfx.chain(); await tween(.5, k => { l.pad.position.set(0, mix(y, .36, k * k), z + k * .35); l.pad.rotation.z = k * .5; l.chain.position.y = -k * k * 1.3; l.chain.scale.y = 1 - k * .6; });
  sfx.dish(); openRoom(id); void tween(.25, k => { l.pad.scale.setScalar(Math.max(.01, 1.3 * (1 - k))); l.chain.scale.setScalar(Math.max(.01, 1 - k)); }).then(() => { l.obj.visible = false; l.bow.position.y = .24; l.bow.rotation.y = 0; l.pad.position.set(0, y, z); l.pad.rotation.z = 0; l.chain.position.y = 0; l.chain.scale.setScalar(1); });
  st.setOpen(id, true); sfx.yay(); const c = confetti(st.at(id, 0, 2.6, 1.3), st.world.scene); void tween(.9, k => st.setPaint(id, mix(FULL, 2, k)));
  await go; chef.pose = 'yay'; chef.face = 'yay'; await wait(1.9); c.stop(); opening = null; fresh = id; mark(id); choose();
}

function tap(x: number, y: number) {
  let id: RoomId | null = null, m = 1e9; for (const i of LOTS) { const p = project(st.at(i, 0, 1.5, .5)), d = Math.hypot(p[0] - x, (p[1] - y) * .8); if (d < m) { m = d; id = i; } }
  if (!id || m > VW / (half() * 2) * 2.4) return; // tocou longe de todos
  if (ready(id)) return void unlock(id);
  if (!isOpen(id)) { swing = { id, t: 0 }; sfx.nope(); return; }
  void visit(id);
}
async function visit(id: RoomId) {
  S.mode = 'busy'; S.hint = null; fresh = null; did('place'); sfx.tap(); chef.pose = 'idle'; const { r, d } = near(id);
  await stroll(chef, r, PI, Math.max(4.5, d / 1.5)); sfx.door(); const [x, , z] = st.at(id, 0, 0, 0); // a câmera chega perto da porta
  void moveShot({ t: [x, 1.4, z + .6], w: 4.6, h: 4.2, pitch: .2 }, .6); await wait(.12); await iris(true);
  await enter(id); on = false; paintStars(); $('start').hidden = false; $('casa').hidden = false; S.mode = 'title'; await iris(false);
}
