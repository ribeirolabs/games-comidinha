import * as THREE from 'three';
import { T } from '../core/engine';
import { contact, mat } from '../core/materials';
import { ball, paint, rbox } from '../core/shapes';
import { colorTex, drawTex, memo, mixRGB, tileNoise } from '../core/textures';
import { clamp, group, mesh, mix, PI, rng, smoothstep } from '../core/util';
import { quiet, share } from './carbonara';
import { cached, cbox, coin, tidy } from './leve';
import { IRON, Kit, STEEL, type Stove } from './props';

/** Chapa do modo lanche, no lugar do fogão: ferro largo à esquerda, com canaleta de gordura na frente, e uma fritadeira embutida à direita. */
export const GRIDDLE = {
  w: 6.1, d: 4.4,
  /** altura do ferro: onde a carne encosta */
  y: .37,
  /** onde vai cada coisa [x, z]: a carne na chapa e a cesta no óleo */
  spots: [[-1.42, -.4], [1.82, -.4]] as readonly (readonly [number, number])[],
  /** altura de onde ficam o óleo e a cesta (as mesmas peças da panela) */
  fry: .24,
};
const plateM = () => memo('chapa:ferro', () => new THREE.MeshStandardMaterial({ roughness: .5, metalness: .3, map: colorTex('chapa:ferro', 512, 512, (u, v) => {
  const n = tileNoise(u, v, 3, 7, 3), f = tileNoise(u, v, 90, 3, 1), l = tileNoise(u, v * .5, 40, 9, 1), e = smoothstep(.32, .5, Math.max(Math.abs(u - .5), Math.abs(v - .5)));
  let c = mixRGB([126, 119, 112], [98, 91, 86], n); c = mixRGB(c, [112, 88, 68], smoothstep(.5, .8, tileNoise(u + .3, v, 2, 5, 2)) * .45); c = mixRGB(c, [74, 68, 64], e * .5); return mixRGB(c, [158, 151, 143], f * l * .35);
}) }));
/** `setFlame(0 | 1)`: o fogo da chapa ou o da fritadeira; o botão gira e a área esquenta. */
export function makeGriddle(): Stove {
  const { w, d, spots } = GRIDDLE, top = .3, steel = mat.steel(...STEEL[2]), iron = mat.iron(IRON), [mx] = spots[0], [fx, fz] = spots[1], PW = 3.36, kz = d / 2 - .36;
  const g = cached('chapa', () => {
    const k = new Kit(); k.add(rbox(w, top, d, .08, 2), steel, [0, top / 2, 0]).small().add(cbox(w + .06, .05, d + .06, .015), mat.steel(...STEEL[1]), [0, .025, 0]).small(false);
    // ferro e abas: atrás e dos lados, para a gordura não espirrar
    k.add(cbox(PW, .08, 3, .03), plateM(), [mx, .33, -.38]);
    k.add(cbox(PW + .2, .46, .08, .03), steel, [mx, .5, -1.95]); for (const s of [-1, 1]) k.add(cbox(.08, .26, 3.3, .03), steel, [mx + s * (PW / 2 + .06), .4, -.32]);
    // canaleta, com o buraquinho por onde a gordura escorre
    k.small().add(cbox(PW, .02, .26, .008), iron, [mx, .305, 1.27]).add(cbox(PW + .1, .07, .06, .02), steel, [mx, .33, 1.43]).add(coin(.09, .012, .004, 20), mat.paint('#15110f'), [mx + PW / 2 - .25, .314, 1.27]);
    // fritadeira: caixa de aço com o poço redondo
    const H = .6, a = 1.18, b = 1.5, r = .22, s = new THREE.Shape(); s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); s.holes.push(new THREE.Path().absarc(0, 0, .95, 0, PI * 2, true));
    k.small(false).add(new THREE.ExtrudeGeometry(s, { depth: H - .08, bevelSize: .04, bevelThickness: .04, bevelSegments: 2, curveSegments: 14 }).rotateX(-PI / 2), steel, [fx, top + .04, fz - .02]);
    k.small().add(new THREE.TorusGeometry(.94, .035, 8, 48).rotateX(PI / 2), mat.steel(...STEEL[0]), [fx, top + H, fz]).add(new THREE.CylinderGeometry(.93, .93, H, 40, 1, true), memo('chapa:poco', () => { const m = mat.steel('#8d8880', .5).clone(); m.side = THREE.BackSide; return m; }), [fx, top + H / 2, fz]).add(new THREE.CircleGeometry(.93, 40).rotateX(-PI / 2), mat.paint('#a86f1c'), [fx, top + .012, fz]);
    for (const x of [mx, fx]) k.add(coin(.25, .035, .012, 26), mat.steel(...STEEL[1]), [x, top, kz + .06]);
    const c = contact(w / 2 + .1, d / 2 + .1, .6); c.position.set(0, .006, 0); return k.build(group(c));
  });
  const heat = spots.map(([x], n) => {
    const kn = cached('botaoChapa', () => {
      const cap = tidy(coin(.2, .15, .035, 24)), mark = cbox(.05, .035, .2, .01).translate(0, .155, -.07), c = new THREE.Color('#e8dcc8').multiplyScalar(1.4), q = new Float32Array(mark.attributes.position.count * 3); for (let i = 0; i < q.length; i += 3) c.toArray(q, i); mark.setAttribute('color', new THREE.BufferAttribute(q, 3));
      const k = new Kit(); paint(cap, (_x, _y, _z, _n, o) => { o.set('#b8432e'); }); const m = memo('chapa:botao', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 })); return k.add(cap, m).add(mark, m).build(new THREE.Group());
    }); kn.position.set(x, top + .035, kz + .06); g.add(kn);
    // brilho morno do ferro quente
    const m = new THREE.MeshBasicMaterial({ map: memo('chapa:luz', () => drawTex('chapa:luz', 64, 64, (c, s) => { const q = c.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2); q.addColorStop(0, '#fff'); q.addColorStop(.45, '#999'); q.addColorStop(1, '#000'); c.fillStyle = q; c.fillRect(0, 0, s, s); })), color: '#ff8a3c', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), f = quiet(mesh(share('chapaLuz', () => new THREE.PlaneGeometry(3, 2.7).rotateX(-PI / 2)), m, [x, .376, spots[n][1]]), 1);
    f.visible = false; f.userData.noShadow = true; if (!n) g.add(f); return { kn, f, m, on: false, t: -9 };
  });
  // roda junto com o desenho do botão, como no fogão
  heat.forEach((h, n) => { h.kn.children[0].onBeforeRender = () => { const u = clamp((T - h.t) * 4, 0, 1), k = h.on ? u : 1 - u; h.kn.rotation.y = -k * 1.3; if (!n) { h.f.visible = k > 0; h.m.opacity = k * (.2 + .025 * Math.sin(T * 9)); } }; });
  return { obj: g, setFlame(i, on) { const h = heat[i]; if (h.on === on) return; h.on = on; h.t = T; } };
}
/** Gordura em volta da carne: a mancha cresce e as gotinhas pulam enquanto frita. `still()` = tirou a carne; a mancha fica. Meias medidas `rx`, `rz`. */
export function makeSizzle(rx: number, rz: number): { obj: THREE.Group; update(dt: number, k: number): void; still(): void } {
  const spot = quiet(mesh(share('chapaMancha', () => new THREE.PlaneGeometry(2.7, 2.7).rotateX(-PI / 2)), memo('chapa:mancha', () => new THREE.MeshPhysicalMaterial({ transparent: true, depthWrite: false, roughness: .16, clearcoat: .7, clearcoatRoughness: .15, map: drawTex('chapa:mancha', 256, 256, (c, w) => {
    const r = rng(8); c.translate(w / 2, w / 2); c.fillStyle = '#5a3a1e'; c.globalAlpha = .62; c.beginPath(); for (let i = 0; i <= 72; i++) { const a = i / 72 * PI * 2, q = w * (.375 + .022 * Math.sin(a * 3 + 1) + .018 * Math.sin(a * 7) + .012 * Math.sin(a * 11 + 2)); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.fill();
    for (let i = 0; i < 26; i++) { const a = r() * PI * 2, q = w * (.4 + r() * .075); c.beginPath(); c.arc(Math.cos(a) * q, Math.sin(a) * q, 1 + r() * 4, 0, 7); c.fill(); }
  }) }))), 1); spot.scale.set(.01, 1, .01); spot.visible = false; spot.receiveShadow = true;
  const N = 26, b = quiet(new THREE.InstancedMesh(share('gotaChapa', () => ball(1, 8, 5)), memo('chapa:gota', () => new THREE.MeshStandardMaterial({ color: '#ffe2a0', roughness: .25, transparent: true, opacity: .85 })), N), 2), r = rng(6), d = new Float32Array(N * 4), M = new THREE.Matrix4(), I = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(); b.frustumCulled = false; b.visible = false;
  const again = (i: number, t: number) => { d[i * 4] = r() * PI * 2; d[i * 4 + 1] = .97 + r() * .16; d[i * 4 + 2] = .018 + r() * .03; d[i * 4 + 3] = t; }; for (let i = 0; i < N; i++) again(i, r());
  return { obj: group(spot, b), still() { b.visible = false; }, update(dt, k) {
    const q = mix(.86, 1.05, clamp(k, 0, 1)); spot.visible = b.visible = true; spot.scale.set(rx * q, 1, rz * q);
    for (let i = 0; i < N; i++) { const j = i * 4; d[j + 3] += dt * (2.2 + (i % 5) * .35); if (d[j + 3] >= 1) again(i, 0); const u = d[j + 3], s = d[j + 2] * Math.sin(Math.min(1, u * 1.15) * PI), hop = i % 4 ? 0 : Math.sin(u * PI) * .16; b.setMatrixAt(i, M.compose(P.set(Math.cos(d[j]) * rx * d[j + 1] * (1 + hop * .5), .012 + hop, Math.sin(d[j]) * rz * d[j + 1] * (1 + hop * .5)), I, S.set(s, s * .8, s))); } b.instanceMatrix.needsUpdate = true;
  } };
}
