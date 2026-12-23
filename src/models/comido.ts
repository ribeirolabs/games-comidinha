import * as THREE from 'three';
import { smoothstep } from '../core/util';

/**
 * Como o ninho de macarrão é comido: em garfadas. Cada garfada tem um lugar no ninho; os fios dali correm para o garfo,
 * do mais perto para o mais longe, e deixam um buraco. A mesma conta existe no shader (fios, molho, queijo) e aqui (carne, bacon, brócolis).
 */
/** As quatro garfadas, de área parecida: [x, z, alcance] do pedaço e [x, z] onde o garfo entra (perto do cliente, que não alcança a frente). O que sobrar fica para a última. */
export const FORKS = [[0, .04, .61, -.02, 0], [-.7, -.1, .84, -.5, -.08], [.15, .7, .86, .08, .26], [.55, -.4, 1, .36, -.14]] as const;
const LAST = FORKS.length - 1;
/** uEa = [garfadas já comidas, quanto a de agora já enrolou, tamanho do bocado, quanto os últimos fios já soltaram do ninho]; uTip = onde os fios se enrolam */
export const eatU = () => ({ uEa: { value: new THREE.Vector4(0, 0, 1, 0) }, uTip: { value: new THREE.Vector3(0, .5, 0) } });
export type EatU = ReturnType<typeof eatU>;
const at = (f: readonly number[]) => `vec3(${f.slice(0, 3).map(n => n.toFixed(3))})`;
export const EAT = `uniform vec4 uEa; uniform vec3 uTip;
  float eR(vec2 p, int i) { vec3 c = ${FORKS.slice(0, LAST).map((f, i) => `i == ${i} ? ${at(f)} : `).join('')}${at(FORKS[LAST])}; vec2 q = p - c.xy; float a = q.x == 0. && q.y == 0. ? 0. : atan(q.y, q.x); float d = length(q) / (c.z * uEa.z) * (1. + .08 * sin(a * 5. + float(i) * 2.) + .05 * sin(a * 9. + 1.)); return i == ${LAST} ? min(d, .99) : d; }
  bool eGone(vec2 p) { for (int i = 0; i <= ${LAST}; i++) if (float(i) < uEa.x - .5 && eR(p, i) < 1.) return true; return false; }
  // quanto o ponto já correu para o garfo
  float ePull(vec2 p) { if (uEa.x > ${LAST}.5 || uEa.y <= 0.) return 0.; float d = eR(p, int(uEa.x + .5)); return d < 1. ? smoothstep(d * .6, d * .6 + .4, uEa.y) : 0.; }
  vec3 eGo(vec3 p, float g) { vec2 r = (p.xz - uTip.xz) * (1. - g); float a = g * 3., c = cos(a), s = sin(a); r = vec2(r.x * c + r.y * s, r.y * c - r.x * s); return vec3(uTip.x + r.x, mix(p.y, uTip.y, g * g), uTip.z + r.y); }
  // buraco de beirada macia, para o miolo e o molho
  float eHole(vec2 p) { float k = 0.; if (uEa.x + uEa.y <= 0.) return k; for (int i = 0; i <= ${LAST}; i++) { float f = float(i), d = eR(p, i), edge = i == ${LAST} ? 1. : smoothstep(1.1, .9, d); if (f < uEa.x - .5) k = max(k, edge); else if (f < uEa.x + .5) k = max(k, edge * smoothstep(d * .6, d * .6 + .35, uEa.y)); } return k; }`;
const reach = (x: number, z: number, i: number, s: number) => { const [cx, cz, r] = FORKS[i], a = Math.atan2(z - cz, x - cx); const d = Math.hypot(x - cx, z - cz) / (r * s) * (1 + .08 * Math.sin(a * 5 + i * 2) + .05 * Math.sin(a * 9 + 1)); return i === LAST ? Math.min(d, .99) : d; };
/** Peça no ponto (x, z): -1 = já comida; 0 = parada; até 1 = chegando ao garfo. */
export function pullOf(u: EatU, x: number, z: number) {
  const { x: n, y: w, z: s } = u.uEa.value; for (let i = 0; i < n; i++) if (reach(x, z, i, s) < 1) return -1;
  if (n > LAST || w <= 0) return 0; const d = reach(x, z, n, s); return d < 1 ? smoothstep(d * .6, d * .6 + .4, w) : 0;
}
/** Leva o ponto `p` para o garfo, igual ao shader. */
export function goTo(u: EatU, p: THREE.Vector3, g: number) {
  const t = u.uTip.value, x = (p.x - t.x) * (1 - g), z = (p.z - t.z) * (1 - g), c = Math.cos(g * 3), s = Math.sin(g * 3); return p.set(t.x + x * c + z * s, p.y + (t.y - p.y) * g * g, t.z + z * c - x * s);
}
/** O ninho visto de fora: quem come com o garfo mexe nisto. */
export interface Eater {
  /** `n` garfadas comidas, `w` = quanto a de agora enrolou (0..1), `rel` = quanto os últimos fios soltaram do prato (0..1) */
  eat(n: number, w: number, rel?: number): void;
  /** 1 = garfada inteira; menor = só uma provinha */
  size(s: number): void;
}
