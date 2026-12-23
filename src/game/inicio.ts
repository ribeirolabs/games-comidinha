import type * as THREE from 'three';
import { back, project, shot, VH, VW, type Shot } from '../core/engine';
import { clamp, mix, PI, smooth, smoothstep } from '../core/util';
import { layIntro, makePlay, newIntro, type PlayButton } from '../models/inicio';
import type { RoomId } from '../models/rooms/types';
import type { Street } from '../models/street';
import type { Person, Pose } from '../models/types';
import { sfx, startAudio } from './audio';
import { did, S, say } from './state';

/**
 * Tela inicial: a rua de sempre, com a câmera perto da chef e um botão de jogar. Aparece uma vez, ao abrir o jogo, enquanto o resto termina de carregar:
 * o prato já está lá, as bolinhas da borda vão aparecendo e, quando tudo está pronto, o botão pula para dentro dele.
 * Ao tocar, a câmera recua até a rua. Tudo é calculado a partir do tempo, então girar o tablet no meio não atrapalha.
 */
interface Place { st: Street; chef: Person; heart: THREE.Object3D; room: RoomId; half(): number; end(): Shot; /** o tablet girou: arruma a rua e avisa */ turned(): boolean; done(): void }
type Act = 'hop' | 'spin' | 'kiss' | 'tray';
const LAST: Record<Act, number> = { hop: .75, spin: 1, kiss: 1.9, tray: 3.2 }, SHOW: Act[] = ['kiss', 'tray', 'spin'], REACT: Act[] = ['hop', 'spin', 'hop', 'kiss'];
const PRESS = .16, PULL = .3, MOVE = 1.9, WALK = [.62, 2.15], END = 2.3; // segundos depois do toque
let p: Place, play: PlayButton, tray: THREE.Object3D | undefined, on = false, end: Shot, home: [number, number] = [0, 0], size = 1; const o = newIntro();
let vw = 0, vh = 0, loaded = 0, shownK = 0, down = false, sink = 0, go = -1, act: Act | null = null, actT = 0, rest = 0, turn = 0, react = 0, stepT = 0, wob = 0;

export function initIntro(at: Place) {
  p = at; on = true; size = p.chef.obj.scale.x; play = makePlay(); play.show(0); p.st.world.scene.add(play.obj); S.mode = 'intro'; S.handlers.intro = { down: press, up: release }; say('Oi! Vamos jogar?'); place(); tickIntro(0, 0);
}
/** Uma comidinha para ela mostrar na bandeja. */
export function giveTray(food: THREE.Object3D) { if (!on) return; tray = food; tray.scale.setScalar(.001); p.chef.carry.add(tray); }
/** Quanto já carregou, 0..1. */
export function introLoad(k: number) { loaded = k; if (on) play.load(k); }
/** Tudo pronto: o botão aparece e já vale. */
export function introReady() { introLoad(1); S.idle = 0; sfx.pop(); S.hint = () => ({ k: 'play', a: project([o.play[0] + o.r * .32, o.play[1] - o.r * .4, o.play[2]]) }); } // na beirada do botão, sem tapar o triângulo

function place() { // onde fica cada coisa, para o tamanho atual da tela
  vw = VW; vh = VH; const [x, , z] = p.st.at(p.room, 0, 0, 0); layIntro(o, x, z, VW / VH); end = p.end(); home = p.st.stand(p.room);
}
export function tickIntro(dt: number, t: number) {
  if (p.turned() || VW !== vw || VH !== vh) place(); const c = p.chef, q = c.obj;
  if (go >= 0) go += dt; const k = smooth(clamp((go - PULL) / MOVE, 0, 1));
  // câmera
  const a = o.shot, L = (u: number, v: number) => mix(u, v, k); shot.w = L(a.w, end.w); shot.h = L(a.h, end.h); shot.pitch = L(a.pitch, end.pitch); shot.yaw = 0; for (let i = 0; i < 3; i++) shot.t[i] = L(a.t[i], end.t[i]);
  p.st.look(shot.t[0], p.half() + 1.5 * (1 - k)); p.st.air(true, p.room, k);
  // botão: surge, pulsa, afunda; depois a placa desce para o chão
  if (loaded >= 1) shownK = Math.min(1, shownK + dt / .45); sink += ((down || go >= 0 && go < PRESS ? 1 : 0) - sink) * (1 - Math.exp(-dt * 30)); wob = Math.max(0, wob - dt);
  const gone = smoothstep(PULL, PULL + .55, go), idle = go < 0 && !down ? .025 * Math.sin(t * 3.2) * shownK : 0, b = play.obj; b.position.set(o.play[0], o.play[1] - gone * 2.4, o.play[2]); b.scale.setScalar(o.r * (1 + idle)); b.rotation.z = Math.sin(wob * 30) * wob * .12; b.visible = gone < 1;
  play.show(shownK >= 1 ? 1 : back(shownK)); play.press(sink);
  // a chef
  const w = clamp((go - WALK[0]) / (WALK[1] - WALK[0]), 0, 1), dx = home[0] - o.chef[0], dz = home[1] - o.chef[2]; let y = 0, spin = 0; q.position.x = mix(o.chef[0], home[0], w); q.position.z = mix(o.chef[2], home[1], w);
  if (go >= 0) {
    if (act) stop(); const hop = clamp((go - PRESS) / .42, 0, 1); y = Math.sin(hop * PI) * .2; c.walking = w > 0 && w < 1; c.pose = w > 0 && w < 1 ? 'idle' : w >= 1 ? 'wave' : 'yay'; c.face = w > 0 ? 'ok' : 'yay';
    const back = Math.atan2(dx, dz), to = w > 0 && w < .97 ? back : w > 0 ? 0 : o.turn; turn += Math.atan2(Math.sin(to - turn), Math.cos(to - turn)) * (1 - Math.exp(-dt * 13)); if (c.walking && t - stepT > .28) { stepT = t; sfx.step(); }
  } else {
    turn += (o.turn - turn) * (1 - Math.exp(-dt * 10)); if (act) { actT += dt; y = perform(act, actT); if (act === 'spin') spin = smooth(clamp(actT / .8, 0, 1)) * PI * 2; if (actT > LAST[act]) stop(); }
    else { rest += dt; c.pose = rest < 2.6 ? 'wave' : 'idle'; c.face = 'ok'; if (rest > 4.2) start(next()); }
  }
  q.position.y = y; q.rotation.y = turn + spin;
  if (go > END) finish();
}
let turnOf = 0; const next = (): Act => { const n = SHOW[turnOf++ % SHOW.length]; return n === 'tray' && !tray ? 'spin' : n; };
function start(a: Act) { stop(); act = a; actT = 0; }
function stop() { act = null; actT = rest = 0; p.heart.visible = false; tray?.scale.setScalar(.001); }
/** Uma gracinha no instante `s`; devolve a altura do pulo. */
function perform(a: Act, s: number) {
  const c = p.chef; let pose: Pose = 'yay', face: Person['face'] = 'yay', y = 0;
  if (a === 'hop' || a === 'spin') y = Math.sin(clamp(s / .5, 0, 1) * PI) * (a === 'hop' ? .3 : .16);
  else if (a === 'kiss') {
    pose = s < .6 ? 'kiss' : s < 1.6 ? 'blow' : 'idle'; face = s < .6 ? 'ok' : 'yay'; const u = clamp((s - .62) / 1.15, 0, 1), h = p.heart; h.visible = u > 0 && u < 1; // o coração sai da mão e sobe
    if (h.visible) { h.position.set(o.chef[0] + (-.14 + Math.sin(u * 7) * .07) * size, (1.42 + u * 1.25) * size, o.chef[2] + (.62 + u * .7) * size); h.rotation.set(0, Math.sin(u * 5) * .5, 0); h.scale.setScalar(Math.max(.01, .3 * back(clamp(u / .25, 0, 1)) * (1 - smoothstep(.75, 1, u)))); }
  } else { pose = 'carry'; face = s > .5 ? 'yay' : 'ok'; tray?.scale.setScalar(Math.max(.001, .23 * back(clamp((s - .15) / .35, 0, 1)) * (1 - smoothstep(LAST.tray - .3, LAST.tray - .05, s)))); }
  c.pose = pose; c.face = face; return y;
}

const chefAt = () => project([p.chef.obj.position.x, 1.05 * size, p.chef.obj.position.z]);
/** Tocou na chef? O botão, que fica na frente dela, ganha. */
function onChef(x: number, y: number) {
  const b = project(o.play), r = Math.abs(project([o.play[0] + o.r, o.play[1], o.play[2]])[0] - b[0]); if (Math.hypot(x - b[0], y - b[1]) < r * 1.12) return false;
  const m = chefAt(), h = Math.abs(project([o.chef[0], 2.45 * size, o.chef[2]])[1] - m[1]); return Math.abs(x - m[0]) < h * .62 && Math.abs(y - m[1]) < h * 1.08;
}
function press(x: number, y: number) {
  startAudio(); if (go >= 0) return; if (onChef(x, y)) { start(REACT[react++ % REACT.length]); sfx.plim(); return; }
  if (loaded < 1) { wob = .5; sfx.tap(); return; } // ainda carregando: a placa só balança
  down = true; sfx.tap();
}
function release() {
  startAudio(); /* no iPad e no Android, o som só é liberado quando o dedo sai */ if (!down || go >= 0) return; down = false; go = 0; S.mode = 'busy'; S.hint = null; did('play'); sfx.plop(); sfx.whoosh(); say('Eba! Vamos lá!');
}
function finish() {
  on = false; stop(); p.st.air(false, p.room, 1); const s = p.st.world.scene; s.remove(play.obj); play.obj.traverse(m => { const g = (m as THREE.Mesh).geometry; if (g && !g.userData.shared) g.dispose(); }); tray?.removeFromParent(); tray = undefined; p.chef.obj.position.y = 0; p.chef.walking = false; p.done();
}
/** Para os testes: centro do botão (só quando já vale) e da chef, na tela. */
export const introAt = () => on ? { play: loaded >= 1 && go < 0 ? project(o.play) : null, chef: chefAt() } : null;
