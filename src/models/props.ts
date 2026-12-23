import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { environment, makeWorld, T, type World } from '../core/engine';
import { contact, mat } from '../core/materials';
import { ball, lathe, paint, rbox, tube as rawTube, wobble } from '../core/shapes';
import { bumps, colorTex, drawTex, hex, memo, mixRGB, normalTex, rep, roughTex, tileNoise, woodTex } from '../core/textures';
import { clamp, fbm, group, mesh, mix, noise3, PI, rng, smoothstep } from '../core/util';
import { cached, casterOf, cbox, coin, fuse, shadowGeo, tidy, weldNormals } from './leve';
import { LOOK_CASA, roomKey, type Look, type RoomId } from './rooms/types';
import type { Puff } from './types';

/** Cozinha em primeira pessoa: cenário, utensílios, mão com faca e efeitos. */
type V3 = readonly number[];
const N = (k: number) => new THREE.Vector2(k, k);

/** tubo sem a emenda aparecendo */
const tube: typeof rawTube = (...a) => { const g = rawTube(...a); weldNormals(g); return g; };

/** Junta peças paradas em uma malha por material, e a sombra de todas numa malha só. */
export class Kit {
  private m = new Map<THREE.Material, THREE.BufferGeometry[]>(); private shade: THREE.BufferGeometry[] = []; private from = new Set<THREE.Material>(); private quiet = new Set<THREE.Material>();
  /** ligado: as próximas peças são miúdas ou encostadas e não projetam sombra */
  private mini = false;
  small(on = true) { this.mini = on; return this; }
  add(g: THREE.BufferGeometry, k: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: number | V3 = 1) {
    g = tidy(g.clone()); const e = typeof s === 'number' ? [s, s, s] : s;
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])), new THREE.Vector3(e[0], e[1], e[2])));
    const f = flatOf(k); if (f) { paint(g, (_x, _y, _z, _n, c) => { c.copy((k as THREE.MeshStandardMaterial).color); }); k = f; }
    const vc = (k as THREE.MeshStandardMaterial).vertexColors;
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(vc ? ['color'] : [])].includes(a)) g.deleteAttribute(a);
    if (this.mini) this.quiet.add(k); else if (k.side !== THREE.DoubleSide) { this.shade.push(shadowGeo(g)); this.from.add(k); }
    const l = this.m.get(k); if (l) l.push(g); else this.m.set(k, [g]); return this;
  }
  build(into = new THREE.Group()) {
    const own = this.from.size === 1 && ![...this.from].some(k => this.quiet.has(k)); // um material só: a própria malha projeta
    for (const [k, l] of this.m) { const o = mesh(l.length > 1 ? mergeGeometries(l)! : l[0], k); o.castShadow = own ? this.from.has(k) : k.side === THREE.DoubleSide && !this.quiet.has(k); into.add(o); }
    if (!own && this.shade.length) into.add(casterOf(this.shade)); return into;
  }
}
/** Metais e barros lisos do mesmo tipo viram um material só, com a cor nos vértices. */
const flatOf = (k: THREE.Material) => {
  const s = k as THREE.MeshStandardMaterial, kind = s === mat.iron(IRON) ? 'ferro' : STEEL.some(q => s === mat.steel(...q)) ? 'aco' : CLAY.some(c => s === mat.clay(c)) ? 'barro' : ''; if (!kind) return null;
  return memo('p:liso' + kind, () => { const q = s.clone(); q.color.set('#fff'); q.vertexColors = true; if (kind === 'aco') q.roughness = .42; return q; });
};
export const IRON = '#2c2a2b', STEEL = [['#b9bcbc', .4], ['#9a9a98', .5], ['#c4c6c6', .35]] as [string, number][], CLAY = ['#c66d48', '#4d3626'];
const shadowAt = (x: number, z: number, rx: number, rz = rx, k = .5, y = .006) => { const c = contact(rx, rz, k); c.position.set(x, y, z); return c; };

// ---- materiais próprios ----
/** manchas largas: ruído calculado numa grade pequena e interpolado (bem mais rápido que por pixel) */
const blot = (f: number) => {
  const n = 80, make = () => Float32Array.from({ length: n * n }, (_, i) => tileNoise((i % n) / n, Math.floor(i / n) / n, f, 5, 3)); let d!: Float32Array; // só calcula se a textura for mesmo gerada
  return (u: number, v: number) => { d ??= memo('p:blot' + f, make); const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, q = (p: number, r: number) => d[(r % n) * n + p % n]; return mix(mix(q(i, j), q(i + 1, j), a), mix(q(i, j + 1), q(i + 1, j + 1), a), b); };
};
/** pedra clara e quente da bancada, 6 x 6 unidades */
const stone = (look: Look) => memo('p:stone' + look.id, () => {
  const [A, B, C, D] = look.stone.map(hex);
  const bl = blot(4), map = colorTex(roomKey(look.id, 'bancada'), 1024, 1024, (u, v, x, y) => {
    const w = bl(u, v); let p = mixRGB(A, w > .5 ? B : C, Math.min(1, Math.abs(w - .5) * 3.2));
    const s = noise3((x % 1024) * .19, y * .19, 9), f = noise3(x * .5, y * .5, 3);
    p = mixRGB(p, D, smoothstep(.8, .92, s) * .3); p = mixRGB(p, C, smoothstep(.82, .95, noise3(x * .12, y * .12, 40)) * .55);
    return [p[0] + (f - .5) * 9, p[1] + (f - .5) * 9, p[2] + (f - .5) * 9];
  });
  return new THREE.MeshStandardMaterial({ map: rep(map, 200 / 6, 3), normalMap: rep(bumps.soft(), 100, 9), normalScale: N(.07), roughness: .56 });
});
/** azulejo artesanal: cada peça tem cor, inclinação e borda próprias; cobre 4.8 x 3.2 unidades */
const TW = 6, TH = 5;
const tileCell = (u: number, v: number) => {
  const r = Math.floor(v * TH), a = u * TW + (r % 2 ? .5 : 0), c = Math.floor(a), f = a - c, g = v * TH - r, id = r * 17 + (c % TW) * 5;
  const e = (noise3(u * 60, v * 60, 3) - .5) * .012, ex = Math.min(f, 1 - f) * .8 + e, ey = Math.min(g, 1 - g) * .64 + e;
  const k = .055, qx = Math.max(k - ex, 0), qy = Math.max(k - ey, 0); // canto arredondado
  return { d: qx > 0 && qy > 0 ? k - Math.hypot(qx, qy) : Math.min(ex, ey), f, g, id };
};
const tiles = (look: Look) => memo('p:tiles' + look.id, () => {
  const r = rng(12), sh = Array.from({ length: 256 }, () => r()), [A, B, C, G] = look.tile.map(hex);
  const s = (id: number, k: number) => sh[(id * 3 + k * 37) % 256];
  const map = colorTex(roomKey(look.id, 'azulejo'), 1024, 768, (u, v) => {
    const c = tileCell(u, v), q = s(c.id, 0), w = noise3(c.f * 3 + c.id, c.g * 3, 2) * .6 + noise3(c.f * 9 + c.id, c.g * 9, 7) * .4;
    let p = mixRGB(A, q > .5 ? B : C, Math.abs(q - .5) * 1.25); p = mixRGB(p, w > .5 ? B : C, Math.abs(w - .5) * .7);
    p = mixRGB(hex('#c9c3ae'), p, smoothstep(.02, .05, c.d) * .45 + .55); // esmalte mais fino na beirada
    const n = (noise3(u * 400, v * 300, 5) - .5) * 14;
    return mixRGB([G[0] + n, G[1] + n, G[2] + n], p, smoothstep(.013, .021, c.d));
  });
  const normal = normalTex('azulejo', 768, 512, 5, (u, v) => {
    const c = tileCell(u, v);
    return smoothstep(.008, .055, c.d) * .5 + smoothstep(.01, .03, c.d) * ((c.f - .5) * (s(c.id, 1) - .5) * .5 + (c.g - .5) * (s(c.id, 2) - .5) * .5 + noise3(c.f * 3 + c.id, c.g * 3, 11) * .3);
  });
  const rough = roughTex('azulejo', 512, 384, (u, v) => tileCell(u, v).d > .016 ? .3 : .95);
  const k = [200 / 4.8, 9 / 3.2] as const;
  return new THREE.MeshStandardMaterial({ map: rep(map, ...k), normalMap: rep(normal, ...k), normalScale: N(.7), roughnessMap: rep(rough, ...k), roughness: 1 });
});
/** Parede com o azulejo do preparo, de frente para +z, em uma cena onde a cozinha está na escala k. */
export function tileWall(x0: number, x1: number, y0: number, y1: number, k: number, look: Look = LOOK_CASA) {
  const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / k / 200, p.getY(i) / k / 9); return { g, m: tiles(look) };
}
/** esmalte com pintinhas, para pratos e tigelas */
const speckled = (color: string, room: RoomId = 'casa') => memo('p:speck' + room + color, () => {
  const A = hex(color), D = mixRGB(A, hex('#6b4a30'), .62), L = mixRGB(A, [255, 250, 240], .35), Q = mixRGB(A, hex('#8a6a4a'), .16);
  const bl = blot(5), map = colorTex(roomKey(room, 'speck' + color), 512, 512, (u, v, x, y) => {
    const w = bl(u, v), a = noise3(x * .28, y * .28, 21), p = mixRGB(A, w > .5 ? L : Q, Math.min(1, Math.abs(w - .5) * 3));
    return mixRGB(p, D, smoothstep(.84, .92, a) * .5);
  });
  return new THREE.MeshPhysicalMaterial({ map, roughness: .4, normalMap: bumps.soft(), normalScale: N(.14), clearcoat: .35, clearcoatRoughness: .3 });
});
const RAW = '#b98a63'; // barro sem esmalte, no pé e na borda da cerâmica
const boardWood = () => memo('p:board', () => {
  const w = woodTex('tabua', '#d3a877', '#a5764a', 1, '#8a5a34', 7), r = rng(5);
  const map = drawTex('tabuaMarcas', 1024, 1024, (g, W, H) => {
    // cinco ripas inteiras coladas, cada uma com seu tom
    const im = w.map.image as HTMLCanvasElement, n = 5;
    for (let i = 0; i < n; i++) {
      const y = H * i / n, h = H / n, o = Math.floor(r() * 200), sy = [0, 180, 320, 90, 250][i];
      g.save(); g.beginPath(); g.rect(0, y, W, h); g.clip(); g.translate(-o * 2, y); if (i % 2) { g.translate(W + o * 4, 0); g.scale(-1, 1); }
      g.drawImage(im, 0, sy, 1024, 190, 0, 0, W, h); g.drawImage(im, 0, sy, 1024, 190, W - 1, 0, W, h); g.restore();
      g.fillStyle = ['rgba(120,72,36,.12)', 'rgba(255,232,196,.12)', 'rgba(150,90,44,.05)', 'rgba(110,66,34,.16)', 'rgba(255,226,186,.08)'][i]; g.fillRect(0, y, W, h);
      if (i) { g.fillStyle = 'rgba(86,50,24,.38)'; g.fillRect(0, y - 1, W, 2); }
    }
    // marcas de faca: riscos finos, claros e escuros, mais no meio
    for (let i = 0; i < 60; i++) {
      const x = W * (.52 + (r() + r() - 1) * .36), y = H * (.5 + (r() + r() - 1) * .34), a = PI / 2 + (r() - .5) * .5, l = 40 + r() * 130;
      for (const [o, c] of [[0, `rgba(84,48,22,${.16 + r() * .22})`], [2, 'rgba(255,236,205,.22)']] as const) {
        g.strokeStyle = c; g.lineWidth = .8 + r(); g.beginPath(); g.moveTo(x + o - Math.cos(a) * l, y - Math.sin(a) * l); g.quadraticCurveTo(x + o + (r() - .5) * 8, y, x + o + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
    }
  });
  const fit = (t: THREE.Texture) => { const c = t.clone(); c.repeat.set(1 / 5.6, 1 / 3.2); c.offset.set(.5, .5); c.needsUpdate = true; return c; };
  return new THREE.MeshStandardMaterial({ map: fit(map), normalMap: fit(w.normalMap), normalScale: N(.4), roughness: .68 });
});

/** metais claros: reflexo reforçado e um pouco de cor própria, para não escurecerem vistos de cima */
const metal = (key: string, color: string, rough: number, k: number, metalness: number) => memo('p:' + key, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness, envMap: environment(), envMapIntensity: k, normalMap: key === 'blade' ? bumps.brushed() : bumps.soft(), normalScale: N(key === 'blade' ? .1 : .05) }));
const blade = () => metal('blade', '#c3cace', .27, 1.0, .82), brass = () => metal('brass', '#e2b25a', .3, 1.05, .85);

// ---- cenário ----
/** Vaso, potes e colheres encostados na parede. Só enfeite: cor calma e fora da área de jogo. */
function herb(k: Kit, x: number, z: number, s: number, seed: number) {
  const r = rng(seed), leaf = memo('p:folha', () => { const m = mat.leaf('#ffffff').clone(); m.vertexColors = true; return m; });
  k.add(wobble(lathe([[0, 0], [.3, 0], [.33, .03], [.4, .5], [.45, .51], [.46, .62], [.43, .64], [.38, .62], [.36, .54], [0, .54]], 24), .008, 3), mat.clay('#c66d48'), [x, 0, z], [0, 0, 0], s);
  k.small().add(ball(.36, 12, 6), mat.clay('#4d3626'), [x, .53 * s, z], [0, 0, 0], [s, .2 * s, s]).small(false);
  const g = memo('p:folhaG', () => { const q = new THREE.SphereGeometry(1, 6, 5); const a = q.attributes.position; for (let i = 0; i < a.count; i++) { const u = a.getY(i), w = Math.sqrt(1 - u * u); a.setXYZ(i, a.getX(i) * (.62 + .1 * u), u, a.getZ(i) * .12 + Math.abs(a.getX(i)) * .3 - (u + 1) ** 2 * .1 * w); } q.computeVertexNormals(); return q; });
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4, h = (i + .5) / 46, R = Math.sin(Math.acos(1 - h * 1.25)) * .42, y = .72 + (1 - h) * .5 + r() * .06, l = .15 + r() * .06, sh = .55 + (1 - h) * .5 + r() * .15;
    const lf = paint(g.clone(), (_x, yy, _z, _n, c) => c.set('#5aa046').multiplyScalar(sh * (.92 + yy * .1)));
    k.add(lf, leaf, [x + Math.cos(a) * R * s, y * s, z + Math.sin(a) * R * s], [.5 + h * .9, PI / 2 - a, 0], l * s);
  }
}
const rod = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 2, 7);
function crock(k: Kit, x: number, z: number) {
  k.add(wobble(lathe([[0, 0], [.33, 0], [.38, .04], [.41, .4], [.38, .8], [.4, .86], [.37, .88], [.34, .84], [.35, .4], [.3, .08], [0, .08]], 26), .01, 2, 3), speckled('#e0d5c2'), [x, 0, z]);
  const w = mat.wood('mel'), d = mat.wood('escuro');
  k.add(rod(.035, 1.1), w, [x - .12, .95, z], [.05, 0, .2]).add(ball(.15, 12, 8), w, [x - .25, 1.62, z + .03], [.05, 0, .2], [1, 1.35, .3]);
  k.add(rod(.035, 1.0), d, [x + .1, .9, z + .06], [.1, 0, -.22]).add(cbox(.24, .42, .05, .02), d, [x + .24, 1.52, z + .13], [.1, .3, -.22]);
  k.add(rod(.03, 1.0), mat.steel(), [x + .02, .9, z - .1], [-.08, 0, -.03]).add(ball(.15, 12, 8), mat.steel(), [x + .04, 1.5, z - .15], [-.08, 0, 0], [1, 1.2, .35]);
}
function jar(k: Kit, look: Look, x: number, z: number, h: number, R: number, color: number, y = 0) {
  k.add(wobble(lathe([[0, 0], [R * .88, 0], [R, .04], [R * 1.02, h * .5], [R * .96, h * .9], [R * .8, h], [0, h]], 24), .008, 2, x), speckled(look.jars[color], look.id), [x, y, z]);
  k.add(coin(R * .86, .1, .03, 22), mat.wood('claro'), [x, y + h - .01, z]).add(ball(.07, 10, 7), mat.wood('claro'), [x, y + h + .14, z]);
}
/** Prateleira de 7.5 encostada na parede; uma ao lado da outra formam uma só. Igual no preparo e no salão. */
function shelf(k: Kit, look: Look, x: number, n: number, bowls = true) {
  k.add(cbox(7.56, .13, .62, .03), mat.wood('mel'), [x, 2.35, -2.98]);
  for (const s of [-1, 1]) k.add(cbox(.08, .36, .46, .022), mat.wood('escuro'), [x + s * 2.9, 2.13, -3.05]);
  if (bowls) for (let i = 0; i < 3; i++) k.add(bowlG(.38 - i * .012, .22, 28), speckled(look.jars[[2, 0, 3][(i + n) % 3]], look.id), [x - 1.2, 2.415 + i * .12, -2.87]);
  else [[.8, .34], [.62, .3], [.74, .32], [.58, .28]].forEach(([h, r], i) => jar(k, look, x - 1.9 + i * .95, -2.9, h, r, i, 2.415));
}
/**
 * A mesma cozinha do preparo, inteira e em miniatura, para o salão: tábua à esquerda, fogão no meio, prato e sino à direita, na ordem em que a câmera passa.
 * Nas medidas do preparo (tampo em y=0, parede em z=-3.3); quem usa aplica a escala. Mexeu em um lado, o outro acompanha.
 */
export function makeKitchenMini(w: number, front: number, look: Look = LOOK_CASA): THREE.Group {
  const g = new THREE.Group(), d = front + 3.3;
  const flatUV = (q: THREE.BufferGeometry) => { const p = q.attributes.position, n = q.attributes.normal; for (let i = 0; i < p.count; i++) q.attributes.uv.setXY(i, p.getX(i) / 200 + .5, (Math.abs(n.getY(i)) > .5 ? -p.getZ(i) : p.getY(i)) / 18 + .5); return q; };
  g.add(mesh(flatUV(cbox(w, .34, d, .09).translate(0, -.17, front - d / 2)), stone(look)));
  const k = new Kit(), e = w / 2; k.add(cbox(w, .16, .12, .03), mat.paint('#e0d0ba', .6), [0, .06, -3.26]);
  shelf(k, look, -3.75, 0); shelf(k, look, 3.75, 1, false); crock(k, -e + .8, -2.6); jar(k, look, -e + 1.75, -2.75, .62, .3, 1); herb(k, e - .75, -2.4, 1.05, 3); jar(k, look, e - 2.3, -2.7, .8, .36, 3); jar(k, look, e - 3.1, -2.8, .55, .28, 0); k.build(g);
  const put = (o: THREE.Object3D, x: number, y: number, z: number, s = 1) => { o.position.set(x, y, z); o.scale.setScalar(s); g.add(o); };
  put(makeBoard(), -e + 2.35, 0, .2, .8); put(makePlate(1.45), 4.75, 0, .15); put(makeBell().obj, e - .85, 0, 1);
  return g;
}
export function makeKitchenRoom(look: Look = LOOK_CASA): THREE.Group {
  const g = new THREE.Group(), top = new THREE.PlaneGeometry(200, 18).rotateX(-PI / 2), wall = new THREE.PlaneGeometry(200, 9);
  const a = mesh(top, stone(look), [0, 0, 5.7]), b = mesh(wall, tiles(look), [0, 4.44, -3.3]); a.castShadow = b.castShadow = false; g.add(a, b);
  let k = new Kit();
  // rodapé de pedra encostado na parede: dá espessura ao encontro
  k.add(cbox(60, .16, .12, .03), mat.paint('#e0d0ba', .6), [15, .06, -3.26]).build(g);
  for (const X of [0, 15, 30]) {
    const n = X / 15; k = new Kit(); // um conjunto por etapa: o que está fora da tela não é desenhado
    // prateleira (aparece em telas mais altas, como a do tablet)
    shelf(k, look, X - 3.75, n); shelf(k, look, X + 3.75, n, false);
    // bancada: uma composição por etapa, sempre nos cantos do fundo
    const L = X - 4.95, R = X + 4.75;
    if (n === 0) { crock(k, L, -2.6); jar(k, look, L + .85, -2.8, .62, .3, 1); herb(k, R, -2.45, 1.05, 3); }
    else if (n === 1) { jar(k, look, L + .1, -2.65, .8, .36, 3); jar(k, look, L + .9, -2.8, .55, .28, 0); crock(k, R + .1, -2.6); }
    else { herb(k, L, -2.45, 1, 9); jar(k, look, R - .3, -2.75, .62, .3, 2); jar(k, look, R + .5, -2.65, .84, .36, 0); }
    k.build(g);
    g.add(fuse([L, L + .9, R, n === 2 ? R + .5 : R].map(x => shadowAt(x, -2.6, .5, .45, .3))));
  }
  g.children.forEach(o => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  return g;
}
/** Cozinha com sol de janela vindo da esquerda, um pouco de frente. Chame setShadow([x, 0, 0], 7.5) em cada etapa. */
export function makeKitchenWorld(): World {
  const w = makeWorld({ bg: '#9accba', sun: '#ffe8cc', sunPower: 3.3, ambient: .62, dir: [-.78, 1, .3] });
  w.sun.shadow.radius = 6; w.setShadow([0, 0, 0], 7.5); return w;
}

// ---- tábua ----
export function makeBoard(): THREE.Group {
  const g = memo('p:boardG', () => {
    const w = 2.64, h = 1.49, r = .26, s = new THREE.Shape(), b = .06;
    s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
    s.holes.push(new THREE.Path().absarc(-2.28, 0, .15, 0, PI * 2, true));
    const q = new THREE.ExtrudeGeometry(s, { depth: .26 - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 9 }).rotateX(-PI / 2); q.translate(0, b, 0); q.userData.shared = true; return q;
  });
  return group(mesh(g, boardWood()), shadowAt(0, .03, 2.75, 1.62, .6));
}

// ---- mão com a faca ----
type Sdf = (x: number, y: number, z: number) => number;
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
/** distância a um bastão que engorda de ra a rb */
const stick = (a: V3, b: V3, ra: number, rb: number): Sdf => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => { const h = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l, 0, 1); return Math.hypot(x - a[0] - dx * h, y - a[1] - dy * h, z - a[2] - dz * h) - mix(ra, rb, h); };
};
/** Superfície macia a partir de uma função de distância (surface nets). */
function skinOf(f: Sdf, lo: V3, hi: V3, c: number) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / c) + 1), id = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const V = new Float32Array(n[0] * n[1] * n[2]), at = new Int32Array(V.length).fill(-1), P: number[] = [], I: number[] = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) V[id(i, j, k)] = f(lo[0] + i * c, lo[1] + j * c, lo[2] + k * c);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let m = 0, x = 0, y = 0, z = 0; const v = (a: number) => V[id(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2))];
    for (let a = 0; a < 8; a++) for (const e of [1, 2, 4]) if (!(a & e)) { const p = v(a), q = v(a | e); if (p < 0 !== q < 0) { const t = p / (p - q); m++; x += (a & 1) + (e === 1 ? t : 0); y += (a >> 1 & 1) + (e === 2 ? t : 0); z += (a >> 2) + (e === 4 ? t : 0); } }
    if (m) { at[id(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / m) * c, lo[1] + (j + y / m) * c, lo[2] + (k + z / m) * c); }
  }
  const st = [1, n[0], n[0] * n[1]];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (let d = 0; d < 3; d++) {
    const o = id(i, j, k), a = V[o] < 0; if (a === V[o + st[d]] < 0) continue; const u = st[(d + 1) % 3], w = st[(d + 2) % 3], q = [at[o - u - w], at[o - w], at[o], at[o - u]];
    if (q.some(t => t < 0)) continue; if (a) I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else I.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  const Nn = new Float32Array(P.length), U = new Float32Array(P.length / 3 * 2), e = c * .5;
  for (let i = 0; i < P.length; i += 3) {
    const [x, y, z] = [P[i], P[i + 1], P[i + 2]], a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), d = f(x, y, z + e) - f(x, y, z - e), l = 1 / (Math.hypot(a, b, d) || 1);
    Nn.set([a * l, b * l, d * l], i); U.set([x + y * .5, z + y * .5], i / 3 * 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(I); return g;
}
const HY = .34; // altura do cabo sobre o fio
function handGeo() {
  // mão direita: dorso para cima, dedos descendo pela direita do cabo e fechando por baixo, polegar à esquerda
  const zs = [1.0, 1.165, 1.33, 1.48], rf = [.098, .104, .1, .088], F: Sdf[] = [], M: Sdf[] = [], tips: V3[] = [], wrist = [.17, .6, 1.95];
  const on = (a: number, R: number, z: number) => [Math.cos(a) * R, HY + Math.sin(a) * R, z];
  zs.forEach((z, i) => {
    const r = rf[i], a = on(1.5, .27, z + .04), b = on(.5, .3, z - .015), c = on(-.75, .215, z), d = on(-2.0, .2, z + .01);
    const f1 = stick(a, b, r * 1.08, r), f2 = stick(b, c, r, r * .95), f3 = stick(c, d, r * .95, r * .85);
    F.push((x, y, q) => smin(smin(f1(x, y, q), f2(x, y, q), .035), f3(x, y, q), .02)); tips.push(b);
    M.push(stick([wrist[0] - .06 + i * .045, wrist[1] - .03 - i * .02, wrist[2] - .1], a, .165, r * .9));
  });
  const arm = stick(wrist, [.42, .72, 2.7], .2, .22), t0 = [-.02, .53, 1.74], t1 = [-.225, .5, 1.36], t2 = [-.2, .5, 1.04];
  const th1 = stick(t0, t1, .16, .115), th2 = stick(t1, t2, .112, .1), heel = stick([.12, .5, 1.7], [.16, .5, 1.45], .17, .15), web = stick([-.09, .49, 1.2], [-.05, .5, 1.5], .06, .1);
  const f: Sdf = (x, y, z) => {
    let p = arm(x, y, z); for (const m of M) p = smin(p, m(x, y, z), .1); p = smin(smin(p, heel(x, y, z), .1), web(x, y, z), .06);
    let q = 9; for (const m of F) q = smin(q, m(x, y, z), .014);
    return smin(smin(p, q, .045), smin(th1(x, y, z), th2(x, y, z), .05), .05);
  };
  const g = skinOf(f, [-.36, -.02, .82], [.62, .98, 2.35], .042), base = new THREE.Color('#f0bf9c'), warm = new THREE.Color('#e58f74');
  // calor nas juntas e nas pontas; dobra entre os dedos um pouco mais escura
  paint(g, (x, y, z, _n, c) => {
    let k = 0; for (const t of tips) k = Math.max(k, 1 - Math.hypot(x - t[0], y - t[1] , z - t[2]) / .2);
    k = Math.max(k, .9 - Math.hypot(x - t2[0], y - t2[1], z - t2[2] + .06) / .2);
    c.copy(base).lerp(warm, clamp(k, 0, 1) * .4 + (noise3(x * 7, y * 7, z * 7) - .5) * .08);
  });
  g.userData.shared = true; return g;
}
/** lâmina de chef: ponta em z=-.65, calcanhar em z=.65, fio em y=0 */
function bladeGeo() {
  const nz = 22, prof = [0, .2, .24, .7, .97, 1], half = [.0006, .012, .0165, .021, .023, .012], P: number[] = [], U: number[] = [], I: number[] = [], R = prof.length;
  for (const s of [-1, 1]) for (let i = 0; i <= nz; i++) {
    const t = i / nz, z = -.65 + t * 1.3, edge = .12 * Math.max(0, 1 - t / .42) ** 2, spine = mix(.13, .47, Math.sin(Math.min(1, t / .8) * PI / 2) ** .75);
    prof.forEach((p, j) => { const w = half[j] * (.35 + .65 * Math.min(1, t * 4)); P.push(s * w, mix(edge, spine, p), z); U.push(p * .5, t); });
  }
  const m = (nz + 1) * R;
  for (let s = 0; s < 2; s++) for (let i = 0; i < nz; i++) for (let j = 0; j < R - 1; j++) { const a = s * m + i * R + j, b = a + R; if (s) I.push(a, a + 1, b, b, a + 1, b + 1); else I.push(a, b, a + 1, b, b + 1, a + 1); }
  for (let i = 0; i < nz; i++) { const a = i * R + R - 1, b = a + R; I.push(a, b, a + m, b, b + m, a + m); }
  for (const i of [0, nz]) for (let j = 0; j < R - 1; j++) { const a = i * R + j, b = a + m; if (i) I.push(a, b, a + 1, a + 1, b, b + 1); else I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const q = g.toNonIndexed(); q.computeVertexNormals(); return q; // facetas nítidas: é isso que dá cara de aço afiado
}
export function makeKnifeHand(): THREE.Group {
  const lean = cached('faca', () => {
    const k = new Kit(), steel = blade(), skin = mat.skin('#ffffff').clone(); skin.vertexColors = true;
    k.add(bladeGeo(), steel);
    k.add(rbox(.1, .27, .13, .035, 1), steel, [0, HY - .015, .7]);
    // cabo: duas talas de madeira, levemente barrigudas, com rebites de latão
    const h = new THREE.CapsuleGeometry(.105, .86, 4, 14).rotateX(PI / 2); const a = h.attributes.position;
    for (let i = 0; i < a.count; i++) { const z = a.getZ(i), q = .92 + .1 * Math.cos(z * 7) ; a.setXY(i, a.getX(i) * .82 * q, a.getY(i) * 1.12 * q); } h.computeVertexNormals();
    { const u = h.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, a.getZ(i) * .7, u.getX(i) * .5); }
    k.add(h, mat.wood('escuro'), [0, HY, 1.24]);
    for (const s of [-1, 1]) k.add(new THREE.CylinderGeometry(.022, .022, .02, 8).rotateZ(PI / 2), brass(), [s * .078, HY + .02, .84]);
    k.add(handGeo(), skin);
    // unha do polegar
    k.add(ball(1, 12, 8), mat.skin('#f5c6ad'), [-.215, .588, 1.0], [.22, 0, .14], [.056, .016, .07]);
    // manga do dólmã: tubo com dobras de tecido e punho virado
    const cloth = mat.cloth('#eee7da', 6), d = new THREE.Vector3(.43, .2, 1).normalize(), W = new THREE.Vector3(.24, .62, 2.02), at = (l: number) => W.clone().addScaledVector(d, l).toArray();
    const sleeve = tube([at(.2), at(1), at(2.5), at(4.5), at(7)], t => .29 + t * .28, 44, 18), sa = sleeve.attributes.position, sn = sleeve.attributes.normal;
    for (let i = 0; i < sa.count; i++) {
      const p = [sa.getX(i), sa.getY(i), sa.getZ(i)], l = (p[2] - W.z) / d.z, an = Math.atan2(sn.getY(i), sn.getX(i));
      const w = (Math.sin(l * 7 + Math.sin(an * 2 + l) * 1.6) * .5 + fbm(l * 2.4, Math.cos(an) * 1.4 + 9, Math.sin(an) * 1.4, 2) - .5) * .075 * smoothstep(.2, .7, l) * (1 - .75 * smoothstep(1, 3.5, l));
      sa.setXYZ(i, p[0] + sn.getX(i) * w, p[1] + sn.getY(i) * w, p[2] + sn.getZ(i) * w);
    }
    weldNormals(sleeve); k.add(sleeve, cloth);
    const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)), r3 = [q.x, q.y, q.z];
    const cuff = wobble(lathe([[.235, .1], [.24, .02], [.27, -.01], [.305, .0], [.325, .03], [.335, .2], [.345, .38], [.335, .42], [.3, .43], [.28, .4]], 30), .012, 3.5, 2);
    k.add(cuff, cloth, W.toArray(), r3);
    k.add(wobble(lathe([[.337, .3], [.352, .305], [.354, .335], [.34, .34]], 30), .012, 3.5, 2), mat.cloth('#3f7f78', 4), W.toArray(), r3);
    return k.build();
  });
  // deitada um pouco para a esquerda: mostra a face da lâmina para a câmera de cima
  lean.rotation.z = -.3; return group(lean);
}

// ---- louça ----
/** uv polar pelo comprimento do perfil, para as pintinhas não esticarem no torneado */
const flat = (g: THREE.LatheGeometry) => {
  const rows = g.parameters.points.length, a = g.attributes.position, u = g.attributes.uv, d = [0]; for (let j = 1; j < rows; j++) d.push(d[j - 1] + Math.hypot(Math.hypot(a.getX(j), a.getZ(j)) - Math.hypot(a.getX(j - 1), a.getZ(j - 1)), a.getY(j) - a.getY(j - 1)));
  for (let i = 0; i < a.count; i++) { const j = i % rows, n = Math.floor(i / rows) / (a.count / rows - 1) * PI * 2, q = Math.min(d[j], d[rows - 1] - d[j]) * .42; u.setXY(i, .5 + Math.sin(n) * q, .5 + Math.cos(n) * q); } return g;
};
/** Louça azul do molho branco: branco sobre branco não se vê. */
export const BLUE = '#4f86a0';
export const makePlate = (r: number, color = '#fbf4e8'): THREE.Group => cached(`prato${r},${color}`, () => plateOf(r, color));
function plateOf(r: number, color: string) {
  const e = .035, h = .08 * r, k = new Kit(), seg = r > 1.3 ? 60 : 48;
  const w = (g: THREE.LatheGeometry) => wobble(g, .007 * Math.sqrt(r), 1.6 / r, r), E = h + .085 * r;
  k.add(flat(w(lathe([[0, h - .05], [r * .5, h - .05], [r * .56, 0], [r * .62, 0], [r * .64, .05], [r * .9, h * .95], [r, E], [r * 1.004, E + e * .5], [r * .99, E + e], [r * .965, E + e * .8], [r * .84, h + .055 * r], [r * .79, h + .034 * r], [r * .755, h + .008 * r], [r * .72, h], [r * .4, h], [0, h]], seg))), speckled(color));
  // filete de barro na borda e um traço pintado à mão na aba
  k.small();
  k.add(w(lathe([[r * .996, E - .012], [r * 1.012, E + e * .5], [r * .994, E + e * 1.12], [r * .972, E + e * .98]], seg)), mat.clay(RAW));
  k.add(w(lathe([[r * .925, h + .0754 * r + e * .544 + .007], [r * .9, h + .0694 * r + e * .384 + .007]], seg)), mat.ceramic(color === BLUE ? '#f3ead9' : '#70a99d', .4));
  return k.build(group(shadowAt(0, 0, r * .86, r * .86, .6)));
}
const bowlG = (r: number, h: number, seg = 44) => {
  const t = Math.min(.06, r * .09);
  return flat(wobble(lathe([[0, .03], [r * .5, .03], [r * .52, 0], [r * .6, 0], [r * .62, .05], [r * .84, h * .32], [r * .97, h * .72], [r, h - t * .4], [r - t * .3, h], [r - t * .8, h - t * .1], [r * .97 - t, h * .7], [r * .8 - t, h * .33], [r * .5, .09], [0, .075]], seg), .008, 2, r * 7));
};
export const makeBowl = (r: number, h: number, color: string): THREE.Group => cached(`tigela${r},${h},${color}`, () => bowlOf(r, h, color));
function bowlOf(r: number, h: number, color: string) {
  const t = Math.min(.06, r * .09), k = new Kit().add(bowlG(r, h), speckled(color));
  k.small().add(new THREE.TorusGeometry(r - t * .45, t * .5, 6, 44).rotateX(PI / 2), mat.clay(RAW), [0, h - t * .3, 0]);
  return k.build(group(shadowAt(0, 0, r * .9, r * .9, .6)));
}

// ---- fogão ----
export interface Stove { obj: THREE.Group; setFlame(spot: number, on: boolean): void }
/** Centro de cada boca [x, z], no espaço do fogão: frente esquerda, frente direita, fundo direita, fundo esquerda. */
export const BURNER: readonly (readonly [number, number])[] = [[-1.6, 1.275], [1.6, 1.275], [1.6, -1.275], [-1.6, -1.275]];
export const STOVE_W = 6.1, /** onde ele fica na bancada (cabe também no balcão do salão) */ STOVE_Z = -.5;
/** Fogão de quatro bocas, duas em cada linha. Botões no meio, um por boca. */
export function makeStove(): Stove {
  const w = STOVE_W, D = 5.15, R = .91, knob = (i: number) => [0, [1.05, .35, -1.05, -.35][i]] as const;
  const top = .09, iron = mat.iron(IRON), g = cached('fogao', () => {
    const k = new Kit(), drip = memo('p:drip', () => new THREE.MeshPhysicalMaterial({ color: '#35322f', roughness: .45, clearcoat: .3, clearcoatRoughness: .4, normalMap: bumps.soft(), normalScale: N(.12) }));
    k.add(rbox(w, .16, D, .06, 2), mat.enamel('#e9dfce'), [0, top - .08, 0]).small().add(cbox(w + .05, .05, D + .05, .015), mat.steel(...STEEL[0]), [0, .02, 0]);
    BURNER.forEach(([x, bz], n) => {
      k.small().add(lathe([[1.4 * R, 0], [1.39 * R, .02], [1.35 * R, .026], [1.3 * R, .008], [0, .008]], 56), drip, [x, top, bz]);
      k.add(coin(.52, .06, .02, 32, true), mat.steel(...STEEL[1]), [x, top, bz]).add(coin(.4, .035, .012, 26, true), iron, [x, top + .055, bz]);
      k.add(coin(.21, .05, .015, 24), mat.steel(...STEEL[2]), [knob(n)[0], top, knob(n)[1]]); // base do botão
      // grelha redonda com quatro travessas e pezinhos; topo em .2
      const y = .172; k.small(false).add(lathe([[1.2, .145], [1.27, .145], [1.28, .155], [1.28, .19], [1.27, .2], [1.2, .2], [1.19, .19], [1.19, .155], [1.2, .145]].map(([r, y]) => [r * R, y]), 52), iron, [x, 0, bz]);
      for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, c = Math.cos(a), q = Math.sin(a); k.add(cbox(.86 * R, .055, .08, .015), iron, [x + c * .82 * R, y, bz + q * .82 * R], [0, -a, 0]).add(cbox(.1, .1, .11, .017), iron, [x + c * 1.235 * R, .13, bz + q * 1.235 * R], [0, -a, 0]); }
    });
    return k.build(group(shadowAt(0, 0, w / 2 + .1, D / 2 + .1, .6)));
  });
  const flames: { k: number; on: boolean; t: number; f: THREE.Mesh }[] = [];
  BURNER.forEach(([x, bz], n) => {
    // chama: línguas que saem por baixo da panela
    const q = memo('p:flameG', () => {
      const l: THREE.BufferGeometry[] = [], r = rng(4), c0 = new THREE.Color('#2f6fe0'), c1 = new THREE.Color('#a9dcff');
      for (let i = 0; i < 30; i++) { const a = (i + r() * .35) / 30 * PI * 2, h = .27 + r() * .13, t = lathe([[.001, 0], [.036, .05], [.043, .11], [.03, .2], [.001, h]], 6); t.rotateZ(-.7 - r() * .3); t.translate(.86 + r() * .02, .04, 0); t.rotateY(a); l.push(tidy(t)); }
      const m = mergeGeometries(l)!; paint(m, (X, _y, Z, _n, c) => { c.copy(c0).lerp(c1, smoothstep(.88, 1.2, Math.hypot(X, Z))); }); m.userData.shared = true; return m;
    });
    const fm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const f = new THREE.Mesh(q, fm); f.position.set(x, top, bz); f.visible = false; f.renderOrder = 3; f.userData.noShadow = true;
    const glow = mesh(memo('p:blueG', () => { const p = new THREE.PlaneGeometry(3, 3).rotateX(-PI / 2); p.userData.shared = true; return p; }), memo('p:blue', () => new THREE.MeshBasicMaterial({ map: softDot(), color: '#3f86ff', transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false })), [0, .04, 0]);
    glow.castShadow = glow.receiveShadow = false; glow.userData.noShadow = true; f.add(glow);
    // botão: só a tampa gira; o risquinho claro é da mesma malha
    const kn = cached('botao', () => {
      const cap = tidy(coin(.165, .13, .03, 22)), mark = cbox(.045, .03, .16, .008).translate(0, .135, -.06), c = new THREE.Color('#e8dcc8').multiplyScalar(1.5), col = new Float32Array(mark.attributes.position.count * 3); for (let i = 0; i < col.length; i += 3) c.toArray(col, i);
      paint(cap, (_x, _y, _z, _n, o) => { o.set(IRON); }); mark.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return group(mesh(mergeGeometries([cap, mark])!, flatOf(iron)!));
    });
    kn.position.set(knob(n)[0], top + .03, knob(n)[1]); g.add(kn, f);
    const o = { k: 0, on: false, t: 0, f }; flames.push(o);
    f.onBeforeRender = () => {
      const u = clamp((T - o.t) * 5, 0, 1); o.k = o.on ? u : 1 - u; if (!o.on && !o.k) f.visible = false;
      const n = Math.sin(T * 23 + x) * .03 + Math.sin(T * 37) * .02; fm.opacity = .68 * o.k; f.scale.set((.75 + .25 * o.k) * (1 + n * .5), (.4 + .6 * o.k) * (1 + n * 2), (.75 + .25 * o.k) * (1 + n * .5)); f.rotation.y = n * .4; kn.rotation.y = -o.k * 1.3;
    };
  });
  return { obj: g, setFlame(i, on) { const f = flames[i]; if (f.on === on) return; f.on = on; f.t = T; if (on) f.f.visible = true; } };
}
/** Frigideira: esmalte terracota por fora, ferro por dentro. Cabo para trás à direita. */
export const makePan = (): THREE.Group => cached('frigideira', panOf);
function panOf() {
  const k = new Kit(), out = mat.enamel('#b94c38'), iron = memo('p:panIn', () => new THREE.MeshPhysicalMaterial({ color: '#b9aa98', roughness: .5, metalness: .05, normalMap: rep(bumps.fine(), 2), normalScale: N(.35), clearcoat: .35, clearcoatRoughness: .35 }));
  k.add(wobble(lathe([[0, 0], [.86, 0], [.92, .02], [.98, .09], [1.08, .33], [1.12, .39], [1.12, .42], [1.095, .435]], 56), .006, 1.5), out);
  k.add(wobble(lathe([[1.1, .432], [1.075, .43], [1.05, .39], [.97, .17], [.93, .13], [.86, .12], [0, .12]], 56), .005, 1.5), iron);
  const a = -.98, c = Math.cos(a), s = Math.sin(a), at = (r: number, y: number) => [c * r, y, s * r];
  k.add(tube([at(1.1, .34), at(1.25, .4), at(1.5, .47)], t => mix(.12, .075, t), 8, 10), out);
  k.add(tube([at(1.4, .45), at(1.55, .48), at(2.0, .55), at(2.5, .6), at(2.62, .61)], t => .1 * (.86 + .2 * Math.sin(t * PI * .9 + .3)) * Math.min(1, Math.sqrt(Math.max(.0001, (1 - t) * 9))), 20, 10), mat.wood('mel'));
  k.small().add(new THREE.TorusGeometry(.098, .018, 6, 16).rotateY(PI / 2 - a), mat.steel(), at(1.42, .453));
  return k.build();
}
/** Panela esmaltada: verde por fora, creme por dentro. */
export const makePot = (): THREE.Group => cached('panela', potOf);
function potOf() {
  const k = new Kit(), out = mat.enamel('#4a9184'), cream = mat.enamel('#efe6d6'), rim = mat.steel('#a9aaa8', .4);
  k.add(wobble(lathe([[0, 0], [.8, 0], [.87, .03], [.905, .11], [.93, .5], [.935, .82], [.95, .85]], 52), .006, 1.4), out);
  k.add(wobble(lathe([[.93, .85], [.9, .82], [.89, .5], [.87, .14], [.8, .06], [0, .05]], 52), .004, 1.4), cream);
  k.small().add(new THREE.TorusGeometry(.94, .026, 6, 52).rotateX(PI / 2), rim, [0, .85, 0]).small(false);
  for (const s of [-1, 1]) {
    k.add(tube([[s * .9, .66, -.24], [s * 1.1, .69, -.2], [s * 1.18, .7, 0], [s * 1.1, .69, .2], [s * .9, .66, .24]], .055, 16, 8), out);
    for (const z of [-.235, .235]) k.add(ball(.085, 10, 7), out, [s * .925, .665, z], [0, 0, 0], [.5, 1, 1]);
  }
  return k.build();
}

// ---- sino ----
export function makeBell(): { obj: THREE.Group; press(k: number): void } {
  const g = cached('sino', () => {
    const base = new Kit().add(lathe([[0, 0], [.57, 0], [.61, .02], [.62, .06], [.6, .1], [.54, .13], [0, .13]], 46), mat.wood('escuro')).build(group(shadowAt(0, 0, .6, .6, .6)));
    const dome = mesh(tidy(lathe([[.44, .0], [.5, -.01], [.515, .015], [.5, .04], [.475, .1], [.43, .22], [.34, .335], [.2, .41], [.09, .435], [0, .44]], 48)), brass(), [0, .19, 0]);
    const btn = new Kit().small().add(new THREE.CylinderGeometry(.03, .03, .12, 9, 1, true), brass(), [0, .0, 0]).add(ball(.1, 16, 10), mat.enamel('#d9472f'), [0, .07, 0], [0, 0, 0], [1, .62, 1]).build();
    btn.position.y = .66; return group(base, dome, btn);
  }), dome = g.children[1], btn = g.children[2]; dome.matrixAutoUpdate = btn.matrixAutoUpdate = true;
  return { obj: g, press(k) { btn.position.y = .66 - k * .07; dome.rotation.z = Math.sin(k * PI) * .05; dome.position.y = .19 - Math.sin(k * PI) * .012; } };
}

// ---- efeitos ----
function softDot() {
  return drawTex('bolaMacia', 128, 128, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, '#fff'); r.addColorStop(.5, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
}
/** tufo de vapor: borda esgarçada por ruído */
const wisp = (seed: number) => drawTex('vapor' + seed, 128, 128, (g, w) => {
  const d = g.createImageData(w, w);
  for (let y = 0, i = 0; y < w; y++) for (let x = 0; x < w; x++, i += 4) {
    const u = x / w * 2 - 1, v = y / w * 2 - 1, wx = fbm(u * 1.6 + 9, v * 1.6 + 9, seed, 3) - .5, wy = fbm(u * 1.6 + 30, v * 1.6 + 9, seed, 3) - .5;
    const r = Math.hypot(u + wx * .9, v + wy * .9), n = fbm(u * 2.4 + wx * 3 + 5, v * 2.4 + wy * 3 + 5, seed + 4, 4);
    const a = smoothstep(.85, .05, r) * smoothstep(1, .75, Math.hypot(u, v)) * clamp(n * 2.1 - .45, 0, 1);
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = a * 255;
  }
  g.putImageData(d, 0, 0);
});
/** Todos os tufos numa chamada só; o movimento é feito no shader. */
function puff(color: string, o: { n: number; size: number; rise: number; alpha: number; spread: number; speed: number }): Puff {
  const geo = memo('p:tufos' + o.n, () => {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), r = rng(o.n * 7 + 1), A = new Float32Array(o.n * 4), B = new Float32Array(o.n * 2);
    for (let i = 0; i < o.n; i++) { A.set([i / o.n, r() * 6.28, .4 + r() * .6, r() * 6.28], i * 4); B.set([r() > .5 ? 1 : -1, i % 3], i * 2); }
    g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 2)); g.instanceCount = o.n; g.userData.shared = true; return g;
  });
  const U = { t: { value: 0 }, cor: { value: new THREE.Color(color) }, forca: { value: 0 }, m0: { value: wisp(0) }, m1: { value: wisp(1) }, m2: { value: wisp(2) }, p: { value: new THREE.Vector4(o.size, o.rise, o.spread, o.speed) } };
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 iA; attribute vec2 iB; uniform float t, forca; uniform vec4 p; varying vec2 vU; varying float vK, vT;
      void main() {
        float u = fract(t * p.w + iA.x), f = p.z * iA.z * (1. - u * .4), r = iA.w + iB.x * u * 1.1, s = p.x * (.45 + u * .9);
        vK = forca * smoothstep(0., .22, u) * (1. - smoothstep(.4, 1., u)); vT = iB.y; vU = uv;
        vec4 q = modelViewMatrix * vec4(cos(iA.y) * f + sin(t * .9 + iA.w + u * 4.) * .13 * u, u * p.y + .1, sin(iA.y) * f, 1.);
        vec2 a = position.xy * s * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); q.xy += vec2(cos(r) * a.x - sin(r) * a.y, sin(r) * a.x + cos(r) * a.y);
        gl_Position = projectionMatrix * q;
      }`,
    fragmentShader: `uniform vec3 cor; uniform sampler2D m0, m1, m2; varying vec2 vU; varying float vK, vT;
      void main() {
        float a = vT < .5 ? texture2D(m0, vU).a : vT < 1.5 ? texture2D(m1, vU).a : texture2D(m2, vU).a; gl_FragColor = vec4(cor, a * vK);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const s = new THREE.Mesh(geo, m); s.renderOrder = 10; s.frustumCulled = false; s.userData.noShadow = true;
  return { obj: group(s), setColor(c) { U.cor.value.set(c); }, update(_dt, t) { U.t.value = t; U.forca.value = o.alpha; } };
}
export const makeSteam = (): Puff => puff('#fffdf8', { n: 7, size: 1.05, rise: 1.8, alpha: .8, spread: .42, speed: .27 });
export const makeSmoke = (): Puff => puff('#7d736e', { n: 8, size: 1.15, rise: 1.9, alpha: .8, spread: .28, speed: .32 });

// ---- marcações ----
/** Selo de cerâmica com certinho ou X em relevo. */
export const makeBadge = (ok: boolean): THREE.Group => cached('selo' + ok, () => badgeOf(ok));
function badgeOf(ok: boolean) {
  const k = new Kit(), c = mat.ceramic(ok ? '#5a9c57' : '#c84a3a', .38), w = mat.ceramic('#fbf5ea', .45);
  k.add(wobble(lathe([[0, -.07], [.5, -.07], [.6, -.03], [.62, .02], [.6, .06], [.56, .075], [.52, .055], [.48, .045], [0, .06]], 54).rotateX(PI / 2), .006, 3), c);
  k.add(new THREE.TorusGeometry(.565, .034, 7, 54), w, [0, 0, .062]);
  const s = (pts: V3[]) => k.add(tube(pts, .078, 12, 10), w).add(ball(.078, 10, 8), w, pts[0]).add(ball(.078, 10, 8), w, pts[pts.length - 1]), z = .09;
  if (ok) { s([[-.27, -.01, z], [-.17, -.11, z], [-.075, -.205, z]]); s([[-.075, -.205, z], [.1, .03, z], [.29, .225, z]]); }
  else { s([[-.2, -.2, z], [0, 0, z], [.2, .2, z]]); s([[-.2, .2, z], [0, 0, z], [.2, -.2, z]]); }
  return k.build();
}
/** Estrela de experiência, de frente, com 1,3 de largura: massinha dourada, cantos bem redondos. */
export const makeStar = (): THREE.Group => cached('estrela', () => {
  const s = new THREE.Shape(), P = Array.from({ length: 10 }, (_, i) => { const a = i * PI / 5 + PI / 2, r = i % 2 ? .33 : .6; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r); }), on = (i: number, k: number) => P[i].clone().lerp(P[(i + 1) % 10], k);
  P.forEach((p, i) => { const c = i % 2 ? .25 : .3, a = P[(i + 9) % 10].clone().lerp(p, 1 - c), b = on(i, c); if (i) s.lineTo(a.x, a.y); else s.moveTo(a.x, a.y); s.quadraticCurveTo(p.x, p.y, b.x, b.y); }); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelThickness: .09, bevelSize: .09, bevelSegments: 8, curveSegments: 8 }); g.translate(0, 0, -.035);
  const q = new Kit(); q.add(g, mat.ceramic('#eeb02c', .36)); return q.build();
});
/** Anel de destino no chão: faixa macia, clara e quente. O jogo pulsa a escala. */
export function makeRing(r: number): THREE.Group {
  const t = drawTex('anel', 256, 256, (g, w) => {
    const c = w / 2; g.lineCap = 'round';
    for (const [b, a] of [[26, .1], [19, .16], [13, .3]] as const) { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = b; g.beginPath(); g.arc(c, c, c * .84, 0, 7); g.stroke(); }
    g.strokeStyle = '#fff'; g.lineWidth = 8.5; g.beginPath(); g.arc(c, c, c * .84, 0, 7); g.stroke();
  });
  const m = memo('p:ring', () => new THREE.MeshBasicMaterial({ map: t, color: '#ffb733', transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  const o = new THREE.Mesh(memo('p:anelG', () => { const q = new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2); q.userData.shared = true; return q; }), m); o.scale.setScalar(r / .84); o.position.y = .012; o.renderOrder = 2; o.userData.noShadow = true; return group(o);
}
