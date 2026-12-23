import * as THREE from 'three';
import type { Shot, Vec3 } from '../core/engine';
import { mat } from '../core/materials';
import { ball, lathe } from '../core/shapes';
import { memo } from '../core/textures';
import { group, mesh, mix, PI } from '../core/util';
import { coin, weldNormals } from './leve';
import { box, Build, wood } from './rooms/kit';

/** Tela inicial: a rua vista de perto, com a chef na frente e o botão de jogar. */

/** Triângulo de "play" fofo, de frente para +z, centrado no olho (não na caixa). */
const playGeo = () => memo('inicio:tri', () => {
  const s = new THREE.Shape(), P = [[-.3, .4], [-.3, -.4], [.44, 0]], q = .13; // cantos arredondados
  P.forEach((p, i) => { const a = P[(i + 2) % 3], b = P[(i + 1) % 3], A = Math.hypot(a[0] - p[0], a[1] - p[1]), B = Math.hypot(b[0] - p[0], b[1] - p[1]), x = p[0] + (a[0] - p[0]) * q / A, y = p[1] + (a[1] - p[1]) * q / A; if (i) s.lineTo(x, y); else s.moveTo(x, y); s.quadraticCurveTo(p[0], p[1], p[0] + (b[0] - p[0]) * q / B, p[1] + (b[1] - p[1]) * q / B); });
  const g = new THREE.ExtrudeGeometry(s, { depth: .05, bevelThickness: .1, bevelSize: .08, bevelSegments: 5, curveSegments: 8 }); weldNormals(g); return g;
});
export interface PlayButton { obj: THREE.Group; /** 0 = solto, 1 = afundado */ press(k: number): void; /** o miolo vermelho: 0 = ainda não apareceu */ show(k: number): void; /** quantas das 12 bolinhas da borda já apareceram (0..1): é o carregamento */ load(k: number): void }
/** Botão de jogar: um prato pendurado numa placa de madeira, com o miolo que afunda. Raio 1, centro na origem, de frente para +z; o poste desce até sair da tela. */
export function makePlay(): PlayButton {
  const fix = new Build(), obj = group(), up: [number, number, number] = [PI / 2, 0, 0];
  fix.add(wood('mel'), box(.3, 4.4, .16, .05), [0, -2.6, -.24]); fix.add(wood('claro'), coin(1, .14, .05, 56), [0, 0, -.2], up);
  fix.add(mat.ceramic('#fff6e6', .4), lathe([[0, 0], [.66, 0], [.72, .05], [.9, .13], [.93, .17], [.9, .19], [.74, .12], [.68, .08], [0, .08]], 56), [0, 0, -.07], up);
  fix.done(obj); const N = 12, dots = new THREE.InstancedMesh(ball(.04, 10, 7), mat.paint('#ffffff', .7), N), m = new THREE.Matrix4();
  for (let i = 0; i < N; i++) { const a = i / N * PI * 2; dots.setMatrixAt(i, m.makeScale(1, 1, .5).setPosition(Math.sin(a) * .825, Math.cos(a) * .825, .075)); dots.setColorAt(i, new THREE.Color(i % 2 ? '#f6c23f' : '#4f9d89')); } dots.count = 0; dots.frustumCulled = false; dots.receiveShadow = true; obj.add(dots);
  const knob = group(mesh(lathe([[0, -.1], [.64, -.1], [.655, .06], [.63, .13], [.56, .17], [.3, .2], [0, .21]], 56).rotateX(PI / 2), mat.enamel('#e5533c')), mesh(playGeo(), mat.ceramic('#fff8ea', .45), [0, 0, .17], [0, 0, 0], .84)); obj.add(knob);
  return { obj, press(k) { knob.position.z = .07 - k * .13; }, show(k) { knob.visible = k > .01; knob.scale.setScalar(Math.max(.01, k)); }, load(k) { dots.count = Math.round(k * N); } };
}

/** Onde fica cada coisa na tela inicial, a partir do chão na frente do prédio (x, z). */
export interface Intro { shot: Shot; chef: Vec3; turn: number; play: Vec3; r: number }
export const newIntro = (): Intro => ({ shot: { t: [0, 0, 0], w: 1, h: 1, pitch: 0, yaw: 0 }, chef: [0, 0, 0], turn: 0, play: [0, 0, 0], r: .5 });
const T = Math.tan(13 * PI / 180), FRONT = 4.4;
/** Calcula o enquadramento para a proporção da tela. Deitado: chef à esquerda e botão à direita. Em pé: chef em cima e botão embaixo. */
export function layIntro(o: Intro, x: number, z: number, asp: number) {
  const tall = asp < 1.05, s = o.shot; s.pitch = .045; s.h = tall ? 3.3 : 2.45; s.w = tall ? 2.3 : 3.6; s.t[0] = x + (tall ? .1 : .15); s.t[1] = tall ? 1.18 : 1.38; s.t[2] = z + FRONT;
  const d = Math.max(s.h / 2 / T, s.w / 2 / T / asp), H = d * T, W = H * asp; // meia altura e meia largura à distância da chef
  o.chef[0] = s.t[0] + (tall ? 0 : -Math.min(W * .48, 1.1)); o.chef[2] = z + FRONT; o.turn = tall ? 0 : .16;
  const n = .66, u = tall ? 0 : Math.min(W * .5, 1.35), v = tall ? -H * .63 : -H * .14; // o botão fica a 66% da distância, na frente das flores
  o.r = (tall ? Math.min(W * .47, H * .29) : Math.min(W * .32, H * .44)) * n; o.play[0] = s.t[0] + u * n; o.play[1] = mix(s.t[1] + d * Math.sin(s.pitch), s.t[1], n) + v * n; o.play[1] = Math.max(o.play[1], o.r * 1.06 + .05); /* nunca entra no chão */ o.play[2] = s.t[2] + d * (1 - n); return o;
}
