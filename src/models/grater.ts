import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from '../core/materials';
import { ball, capsule, paint, tube } from '../core/shapes';
import { memo } from '../core/textures';
import { clamp, fbm, group, mesh, mix, noise3, PI, rng, smoothstep } from '../core/util';
import { flake, quiet, share } from './carbonara';
import { cached, tidy, weldNormals } from './leve';

/** Ralar o queijo: ralador de mão, pedaço de queijo e os fiapos caindo. */
type Geo = THREE.BufferGeometry;
/** meia largura da chapa ao longo de x e de z, e quanto ela se inclina para a câmera (rotation.x) */
export const GRATER = { x: 1.05, z: .5, tilt: .32 };
/** Ralador deitado ao longo de x, cabo para +x. Origem no centro da chapa; inclinado para a frente. */
export const makeGrater = (): THREE.Group => cached('ralador', () => {
  const steel = mat.steel('#d6dadb', .3), X = GRATER.x, W = GRATER.z, l: Geo[] = [], dark: Geo[] = [], put = (g: Geo) => l.push(tidy(g));
  const c = .17, rim: number[][] = [], s = new THREE.Shape(); // contorno de cantos redondos, com pontos também nos lados
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) { for (let i = 0; i <= 5; i++) { const a = (a0 + i / 5) * PI / 2; rim.push([sx * (X - c) + Math.cos(a) * c, 0, sz * (W - c) + Math.sin(a) * c]); } const n = a0 % 2 ? 3 : 8, [px, , pz] = rim[rim.length - 1]; for (let i = 1; i < n; i++) rim.push(a0 % 2 ? [px, 0, mix(pz, -pz, i / n)] : [mix(px, -px, i / n), 0, pz]); }
  rim.forEach(([x, , z], i) => i ? s.lineTo(x, z) : s.moveTo(x, z)); put(new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: false }).rotateX(PI / 2).translate(0, .015, 0)); put(tube(rim, .045, 110, 8, true));
  for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) { // dentinhos: um calombo com a boca aberta para a esquerda
    const x = -.88 + i * .16 + (j % 2) * .04 - .02, z = (j - 2) * .175, g = ball(1, 8, 4); g.scale(.05, .05, .052).translate(x + .012, .012, z); put(g); const h = ball(1, 8, 4); h.scale(.03, .036, .042).translate(x - .022, .014, z); dark.push(tidy(h));
  }
  for (const s of [-1, 1]) put(tube([[X - .02, 0, s * .16], [X + .16, 0, s * .1], [X + .3, 0, s * .05]], .035, 6, 8));
  const hand = capsule(.13, .5, 16).rotateZ(PI / 2).translate(X + .6, 0, 0); { const a = hand.attributes.position; for (let i = 0; i < a.count; i++) { const k = 1 + .22 * Math.sin((a.getX(i) - X - .2) * 3.6); a.setY(i, a.getY(i) * k * .9); a.setZ(i, a.getZ(i) * k); } weldNormals(hand); }
  const g = group(mesh(mergeGeometries(l)!, steel), quiet(mesh(mergeGeometries(dark)!, mat.iron('#3a3a3d'))), mesh(hand, mat.wood('escuro'))); g.rotation.x = GRATER.tilt; return group(g);
});

/** tamanho do pedaço de queijo */
const BX = .5, BY = .34, BZ = .36;
const HOLES: [number, number, number, number][] = [[-.26, .36, .1, .13], [.12, .37, -.12, .1], [.27, .36, .17, .085], [-.02, .355, .2, .07], [-.3, .02, .39, .12], [.05, .1, .4, .1], [.3, -.1, .38, .1], [-.08, -.17, .37, .075], [-.53, .05, -.02, .12], [-.34, .345, -.2, .06]];
const blockGeo = () => share('queijoInteiro', () => {
  const g = new THREE.BoxGeometry(BX * 2, BY * 2, BZ * 2, 30, 18, 20), a = g.attributes.position, r = .09, n = new Float32Array(a.count), v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) {
    v.set(a.getX(i), a.getY(i), a.getZ(i)); q.set(clamp(v.x, -BX + r, BX - r), clamp(v.y, -BY + r, BY - r), clamp(v.z, -BZ + r, BZ - r)); v.sub(q).normalize().multiplyScalar(r).add(q);
    v.y -= .1 * smoothstep(0, BZ, v.z) * smoothstep(0, BY, v.y); const w = 1 + (fbm(v.x * 2 + 9, v.y * 2 + 9, v.z * 2 + 9, 2) - .5) * .07; v.multiplyScalar(w);
    for (const [x, y, z, R] of HOLES) { const d = Math.hypot(v.x - x, v.y - y, v.z - z); if (d < R) { const k = R / Math.max(d, 1e-3); q.set(v.x - x, v.y - y, v.z - z); const o = Math.abs(x) > .5 ? 'x' : z > .3 ? 'z' : 'y', s = Math.sqrt(Math.max(0, R * R - (q.lengthSq() - q[o] ** 2))); v[o] = (o === 'x' ? x + s : o === 'z' ? z - s : y - s); n[i] = Math.max(n[i], clamp(s / R, 0, 1) * Math.min(1, k)); } }
    a.setXYZ(i, v.x, v.y, v.z);
  }
  weldNormals(g); g.deleteAttribute('uv'); let i = 0; return paint(g, (x, y, z, _n, o) => { o.set('#ffcf5e').lerp(new THREE.Color('#ffe08a'), noise3(x * 5 + 3, y * 5, z * 5)); o.lerp(new THREE.Color('#d98d2b'), smoothstep(BX - .1, BX - .03, x) * .85); o.lerp(new THREE.Color('#cf8a25'), n[i++] * .75); });
});
/** Gasta por baixo: o que está abaixo de `u.value` (y da peça) não aparece. `glow` = claridade própria; `lean` = corte inclinado, quanto sobe por unidade de z. */
export function worn(m: THREE.MeshStandardMaterial, glow = 0, lean = 0) {
  const u = { value: -9 }; m.customProgramCacheKey = () => 'gasta' + glow + ',' + lean;
  m.onBeforeCompile = s => { s.uniforms.uCut = u; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvH = position.y - position.z * ${lean.toFixed(3)};`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; uniform float uCut;').replace('#include <map_fragment>', 'if (vH < uCut) discard;\n#include <map_fragment>').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`); };
  return { u, m };
}
/** Pedaço de queijo com furinhos e casca, apoiado em y=0. `setLeft(k)`: gasta por baixo, com a parte de cima igual; o pedaço desce junto. */
export function makeCheeseBlock(): { obj: THREE.Group; setLeft(k: number): void } {
  const { u, m } = worn(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58 }), .12);
  const o = mesh(blockGeo(), m); o.position.y = BY; return { obj: group(o), setLeft(k) { const c = (1 - clamp(k, 0, 1)) * BY * 2; u.value = c > 0 ? c - BY : -9; o.position.y = BY - c; } };
}

/** Fiapos no ar: saem do ralador e caem espalhados num círculo. Nada é criado durante o jogo. */
export function makeShreds(): { obj: THREE.InstancedMesh; emit(x: number, y: number, z: number, tx: number, tz: number, floor: number): void; update(dt: number): void } {
  const N = 40, o = quiet(new THREE.InstancedMesh(share('fiapo', () => flake(.12, .024, .035)), memo('ralador:fiapoM', () => new THREE.MeshStandardMaterial({ color: '#ffd978', roughness: .6, side: THREE.DoubleSide, emissive: '#ffd978', emissiveIntensity: .12 })), N)), d = new Float32Array(N * 9), r = rng(3), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Z = new THREE.Vector3(), G = 9; let at = 0, alive = false;
  M.makeScale(0, 0, 0); for (let i = 0; i < N; i++) o.setMatrixAt(i, M); o.visible = false;
  return { obj: o,
    /** d: posição, velocidade, tempo que falta, tamanho, giro */
    emit(x, y, z, tx, tz, floor) { const t = Math.sqrt(2 * Math.max(.1, y - floor) / G), i = at * 9; at = (at + 1) % N; d.set([x, y, z, (tx - x) / t, 0, (tz - z) / t, t, .8 + r() * .5, r() * 6], i); alive = o.visible = true; },
    update(dt) {
      if (!alive) return; alive = false;
      for (let i = 0; i < N; i++) { const j = i * 9; if (d[j + 6] > 0) { alive = true; d[j + 6] -= dt; d[j + 4] -= G * dt; for (let k = 0; k < 3; k++) d[j + k] += d[j + 3 + k] * dt; } M.compose(P.set(d[j], d[j + 1], d[j + 2]), Q.setFromEuler(E.set(d[j + 6] * 7, d[j + 8] + d[j + 6] * 5, d[j + 8])), Z.setScalar(d[j + 6] > 0 ? d[j + 7] : 0)); o.setMatrixAt(i, M); }
      o.instanceMatrix.needsUpdate = true; o.visible = alive;
    },
  };
}
