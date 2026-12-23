import * as THREE from 'three';
import { clamp, group, mix, noise3, PI, rng, smoothstep } from '../core/util';
import { flake, lin, NOISE, quiet, round, share } from './carbonara';
import { EAT, FORKS, type EatU, type Eater } from './comido';

/** A garfada de macarrão: o novelinho que se enrola no garfo, os fios pendurados e o molho borrado que sobra no prato. Tudo no espaço do ninho. */
export type Sauce = 'cream' | 'red' | 'white';
const TAU = PI * 2, DOUGH = '#efb94c', TONE: Record<Sauce, [string, string, number]> = { cream: ['#ffd97c', '#ffe7a6', .7], red: ['#b92a10', '#d6431d', .86], white: ['#ffe9c4', '#fbdfae', .72] };
/** novelo: meia altura e raio; o garfo entra por cima (+y) e a ponta fica um pouco abaixo do meio */
const H = .205, R = .24, SEG = 230, SIDE = 5, WIRE = .027, HANG = 6, HSEG = 14;

/** Tubo com os triângulos na ordem do caminho: mostrar só o começo do índice é enrolar aos poucos. */
function wire(pts: THREE.Vector3[], r: number, p: number[], c: number[], ix: number[], tint: (i: number, up: number) => THREE.Color) {
  const t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(0, 1, 0), base = p.length / 3;
  pts.forEach((q, i) => {
    t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(); a.crossVectors(t, n).normalize(); b.crossVectors(a, t); const k = r * Math.min(1, .25 + Math.min(i, pts.length - 1 - i) * .4);
    for (let j = 0; j < SIDE; j++) { const f = j / SIDE * TAU, x = Math.cos(f) * k, y = Math.sin(f) * k; p.push(q.x + a.x * x + b.x * y, q.y + a.y * x + b.y * y, q.z + a.z * x + b.z * y); const o = tint(i, Math.sin(f)); c.push(o.r, o.g, o.b); if (i) { const v = base + i * SIDE, j2 = (j + 1) % SIDE; ix.push(v - SIDE + j, v + j, v - SIDE + j2, v - SIDE + j2, v + j, v + j2); } }
  });
}
const build = (p: number[], c: number[], ix: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
/** massa com molho: manchas largas ao longo do fio */
const stain = (s: Sauce) => { const [a, b, k] = TONE[s], d = lin(DOUGH), x = lin(a), y = lin(b), o = new THREE.Color(); return (u: number, up: number, seed = 0) => o.copy(d).lerp(seed % 2 ? y : x, k * smoothstep(.12, .42, noise3(u * .16 + seed * 7, seed * 3.1, 2))).multiplyScalar(.8 + .2 * up); };
const tuftGeo = (s: Sauce, green: boolean) => share('novelo' + s + green, () => {
  const p: number[] = [], c: number[] = [], ix: number[] = [], pts: THREE.Vector3[] = [], st = stain(s), r = rng(4);
  for (let i = 0; i <= SEG; i++) { const u = i / SEG, lay = u * 3, y = Math.cos(lay * PI) * H * .86, q = .55 + .45 * smoothstep(0, 1, lay / 2.2), a = u * TAU * 17; pts.push(new THREE.Vector3(Math.cos(a) * R * q * Math.sqrt(1 - (y / H) ** 2 * .72), y + .02 * Math.sin(a * .5), Math.sin(a) * R * q * Math.sqrt(1 - (y / H) ** 2 * .72)).multiplyScalar(1 + (noise3(i * .21, 3) - .5) * .1)); }
  wire(pts, WIRE, p, c, ix, (i, up) => st(i, .5 + .5 * up));
  // queijo e folhinhas grudados na camada de fora
  for (let i = 0; i < 20; i++) { const a = i * 2.4, y = (r() - .5) * H * 1.5, d = R * Math.sqrt(1 - (y / H) ** 2 * .7) + .03, g = flake(.05 + r() * .02, .015, .02).rotateX(r() * 6).rotateZ(PI / 2 + r()).rotateY(-a), n = g.attributes.position, b = p.length / 3, o = green && i % 3 === 0 ? lin(s === 'cream' ? '#3a2a20' : '#4f8f3a') : lin(i % 2 ? '#ffe39a' : '#fff0b8'); g.translate(Math.cos(a) * d, y, Math.sin(a) * d); for (let k = 0; k < n.count; k++) { p.push(n.getX(k), n.getY(k), n.getZ(k)); c.push(o.r, o.g, o.b); } ix.push(...Array.from(g.index!.array, k => k + b)); }
  return build(p, c, ix);
});
/** fios pendurados: position = [cos, sen, t], cor = tom, aI = número do fio */
const hangGeo = (s: Sauce) => share('pendurados' + s, () => {
  const p: number[] = [], c: number[] = [], ix: number[] = [], id: number[] = [], st = stain(s);
  for (let n = 0; n < HANG; n++) for (let i = 0; i <= HSEG; i++) for (let j = 0; j < SIDE; j++) { const f = j / SIDE * TAU, v = p.length / 3, j2 = (j + 1) % SIDE - j; p.push(Math.cos(f), Math.sin(f), i / HSEG); id.push(n); const o = st(i * 2.5, .8, n + 1); c.push(o.r, o.g, o.b); if (i) ix.push(v - SIDE, v, v - SIDE + j2, v - SIDE + j2, v, v + j2); }
  const g = build(p, c, ix); g.setAttribute('aI', new THREE.Float32BufferAttribute(id, 1)); return g;
});
/** fiozinhos esquecidos no prato */
const scrapGeo = (s: Sauce) => share('sobras' + s, () => {
  const p: number[] = [], c: number[] = [], ix: number[] = [], st = stain(s); [[-.62, .34, 1.5, .17], [.5, .5, 2.6, .14], [.66, -.36, 1.2, .24], [-.15, .72, 1, .2], [-.5, -.5, 2, .15]].forEach(([x, z, arc, R], n) => { const pts = Array.from({ length: 15 }, (_, i) => { const a = n * 2 + i / 14 * arc * PI, k = R * (1 + .5 * Math.sin(i * .35 + n)); return new THREE.Vector3(x + Math.cos(a) * k, .045 + (arc > 1.9 && i > 10 ? .03 : 0), z + Math.sin(a) * k); }); wire(pts, .026, p, c, ix, (i, up) => st(i * 3, .5 + .5 * up, n)); }); return build(p, c, ix);
});
const smearGeo = () => share('borrado', () => round(7, 44, 1.12, (x, z, k) => .02 * Math.sqrt(Math.max(0, 1 - k ** 5)) + .004 * noise3(x * 5 + 9, z * 5 + 9, 2), a => 1 + .06 * Math.sin(a * 3 + 1) + .04 * Math.sin(a * 7 + 2.2)));

const glow = 'totalEmissiveRadiance += diffuseColor.rgb * .2;';
function doughMat(hang?: Record<string, { value: unknown }>) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, side: hang ? THREE.FrontSide : THREE.DoubleSide }); m.customProgramCacheKey = () => 'garfada:massa' + !!hang;
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', glow); if (!hang) return; Object.assign(s.uniforms, hang);
    // cada fio cai do garfo (ou da boca), balança e, no slurp, é puxado para cima; o último demora mais
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aI; uniform vec3 uAt; uniform vec4 uHa; uniform vec2 uDr;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(position.x, 0., position.y);')
      .replace('#include <begin_vertex>', `float h = fract(aI * .618 + .3), late = aI < .5 ? .5 : .28 * h, t = position.z, L = uHa.x * (aI < .5 ? 1. : .45 + .45 * h) * (1. - smoothstep(late, late + .5, uHa.y)), f = aI * 2.4;
        vec2 o = vec2(cos(f), sin(f)) * uHa.z * (1. - .35 * t); float wag = uHa.y > 0. ? .07 * sin(t * 9. - uHa.w * 34.) * t : 0.;
        vec2 q = o + uDr * t * t * L + vec2(sin(t * 5. + f + uHa.w * 5.), cos(t * 4. + f * 2. + uHa.w * 4.)) * .045 * t * min(1., L * 3.); q.x += wag;
        vec3 transformed = uAt + vec3(q.x, -t * L, q.y) + vec3(position.x, 0., position.y) * ${WIRE * 1.2} * step(.02, L) * sqrt(max(0., 1. - pow(t, 10.)));`);
  };
  return m;
}
function smearMat(s: Sauce, u: EatU) {
  const m = new THREE.MeshStandardMaterial({ color: TONE[s][0], roughness: .3, transparent: true, depthWrite: false }); m.customProgramCacheKey = () => 'garfada:borrado';
  m.onBeforeCompile = q => {
    Object.assign(q.uniforms, { uEa: u.uEa, uTip: u.uTip }); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;');
    // por onde o garfo rodou, o molho fica em riscos curvos
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vP; ${NOISE} ${EAT}`).replace('#include <map_fragment>', `float a = atan(vP.y, vP.x), r = length(vP), n = tn(vec3(vP * 2.3 + 5., 3.)) * .5 + tn(vec3(cos(a + r) * 2.2, sin(a + r) * 2.2, r * 13.)) * .5, k = n - .5 * eHole(vP) - .12 * smoothstep(.7, 1.05, r); if (k < 0.) discard; diffuseColor.a = smoothstep(0., .035, k) * mix(.62, 1., smoothstep(.02, .14, k)); diffuseColor.rgb *= .8 + .35 * n;`)
      .replace('#include <emissivemap_fragment>', glow);
  };
  return m;
}

export interface Forkful extends Eater {
  obj: THREE.Group;
  /** para onde os fios do ninho correm: o meio do novelo */
  gather(tip: THREE.Vector3, aim: THREE.Vector3): void;
  /** novelinho: ponta do garfo, direção para onde ela aponta, giro e quanto já enrolou (0 = some) */
  hold(tip: THREE.Vector3, aim: THREE.Vector3, spin: number, wind: number): void;
  /** fios pendurados: de onde caem, comprimento, quanto já foi sugado (0..1), abertura entre eles, tempo e arrasto do movimento */
  hang(at: THREE.Vector3, len: number, slurp: number, spread: number, t: number, dx: number, dz: number): void;
}
/** `u` = o que os fios, o molho e o queijo do ninho leem; `load` = pedaços que sobem na garfada; `apply` acerta as peças soltas e o que aparece. */
export function makeForkful(s: Sauce, v: number, u: EatU, load: THREE.Object3D[], apply: (n: number, w: number) => void, green = true): Forkful {
  const at = new THREE.Vector3(), dr = new THREE.Vector2(), ha = new THREE.Vector4(), tint = new THREE.Color(1, 1, 1).lerp(lin('#3a2416'), smoothstep(1.1, 1.8, v)), own = (m: THREE.MeshStandardMaterial) => { m.color.multiply(tint); return m; };
  const tuft = quiet(new THREE.Mesh(tuftGeo(s, green), own(doughMat()))), fill = quiet(new THREE.Mesh(share('noveloMiolo', () => new THREE.SphereGeometry(1, 12, 8)), new THREE.MeshStandardMaterial({ color: lin(TONE[s][0]).lerp(lin(DOUGH), .35).multiplyScalar(.42).multiply(tint), roughness: .8 })));
  const strands = quiet(new THREE.Mesh(hangGeo(s), own(doughMat({ uAt: { value: at }, uHa: { value: ha }, uDr: { value: dr } })))), smear = quiet(new THREE.Mesh(smearGeo(), own(smearMat(s, u)))), scraps = quiet(new THREE.Mesh(scrapGeo(s), tuft.material)), ball = group(fill, tuft, ...load), up = new THREE.Vector3(0, -1, 0), q = new THREE.Quaternion(), n = tuft.geometry.index!.count;
  smear.receiveShadow = scraps.receiveShadow = true; smear.position.y = .004; ball.visible = strands.visible = smear.visible = scraps.visible = false; tuft.geometry = tuft.geometry.clone(); tuft.geometry.userData = {}; // cada prato enrola o seu, e solta no fim
  load.forEach(o => { o.traverse(m => { m.frustumCulled = false; m.userData.noShadow = true; m.castShadow = false; }); });
  return {
    obj: group(smear, scraps, ball, strands),
    size(k) { u.uEa.value.z = k; },
    eat(i, w, rel = 0) { if (i >= FORKS.length) { i = FORKS.length; w = 0; } u.uEa.value.set(i, w, u.uEa.value.z, rel); smear.visible = scraps.visible = i + w > 0; apply(i, w); },
    gather(tip, aim) { u.uTip.value.copy(tip).addScaledVector(aim, -.09); },
    hold(tip, aim, spin, wind) {
      ball.visible = wind > 0; if (!ball.visible) return; const k = mix(.45, 1, Math.sqrt(wind)); tuft.geometry.setDrawRange(0, Math.floor(n / 3 * clamp(wind, 0, 1)) * 3); fill.scale.set(R * .82 * k, H * .86 * k, R * .82 * k); load.forEach((o, i) => { o.visible = wind > .35 + i * .2; });
      ball.quaternion.setFromUnitVectors(up, aim).multiply(q.setFromAxisAngle(up, spin)); ball.position.copy(tip).addScaledVector(aim, -.09);
    },
    hang(p, len, slurp, spread, t, dx, dz) { strands.visible = len > .02 && slurp < 1; at.copy(p); ha.set(len, slurp, spread, t); dr.set(dx, dz); },
  };
}
