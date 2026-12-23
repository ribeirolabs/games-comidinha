import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeWorld, type Vec3, type World } from '../core/engine';
import { contact, mat } from '../core/materials';
import { ball, lathe, paint, rbox, tube, wobble } from '../core/shapes';
import { bumps, colorTex, drawTex, hex, memo, mixRGB, normalTex, tileNoise, woodTex } from '../core/textures';
import { fbm, mesh, mix, PI, rng, smoothstep } from '../core/util';
import { casterOf, cbox, coin, fuse, shadowGeo, tidy } from './leve';
import type { Salon } from './types';

export const TABLE_X = [-4.6, -1.95, .7], TABLE_Z = -.9, TABLE_H = .8, SEAT_H = .5, CHAIR_Z = -2.0;
/** Parede do fundo e limite entre o piso de madeira e o ladrilho da cozinha. */
const WALL = -3.6, KX = 2.62, SPAN = 17, HIGH = 26;
/** De onde vem o sol; as manchas de luz seguem a mesma direção. */
const SUN: Vec3 = [-.72, .95, .56];
const C = { plaster: '#efe1cc', sage: '#a3b39b', trim: '#f6eee0', cabinet: '#6a8b7d', terra: '#c0714f', cream: '#eee3cd', linen: '#f1e7d4' };

type Geo = THREE.BufferGeometry;
type R3 = readonly number[];

// ---- montagem: junta tudo que tem o mesmo material numa malha só ----
class Build {
  private parts = new Map<THREE.Material, Geo[]>(); private shade: Geo[] = [];
  /** ligado: as próximas peças são miúdas ou encostadas e não projetam sombra */
  mini = false;
  add(m: THREE.Material, g: Geo, p: R3 = [0, 0, 0], r: R3 = [0, 0, 0], s: R3 = [1, 1, 1]) {
    let q: Geo = tidy(g);
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'color', 'sway'].includes(k)) q.deleteAttribute(k);
    q = q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])), new THREE.Vector3(s[0], s[1], s[2])));
    if (q.attributes.sway) { const a = q.attributes.position, L = WALL + .3; for (let i = 0; i < a.count; i++) { const z = a.getZ(i); if (z < L) a.setZ(i, L - .22 * (1 - Math.exp((z - L) / .22))); } } // folha encosta na parede em vez de atravessar
    if (!this.mini && !m.transparent) this.shade.push(shadowGeo(q)); m = flatten(m, q);
    const l = this.parts.get(m); if (l) l.push(q); else this.parts.set(m, [q]); return this;
  }
  /** Uma malha por material. A sombra sai de uma malha só, com o que projeta. `own` = materiais de dois lados, que projetam por conta própria. */
  done(to: THREE.Object3D, cast = true, own?: THREE.Material) {
    if (cast) to.add(casterOf(this.shade));
    for (const [m, l] of this.parts) { const o = mesh(mergeGeometries(l), m); o.castShadow = m === own; o.receiveShadow = !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial; to.add(o); }
  }
}
/** Cores lisas do mesmo tipo (tinta, cerâmica, esmalte...) viram um material só, com a cor nos vértices: menos chamadas de desenho. */
function flatten(m: THREE.Material, g: Geo) {
  const s = m as THREE.MeshPhysicalMaterial; if (!s.isMeshStandardMaterial || (s.map && !s.userData.tint) || s.vertexColors || s.transparent || s.sheen > 0 || s.emissiveIntensity !== 1) return m;
  const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) s.color.toArray(c, i);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return memo(`salon:flat${s.type}${s.normalMap?.uuid}${s.metalness}${s.side}${s.clearcoat}${s.map?.uuid}`, () => { const q = s.clone(); q.color.set('#fff'); q.vertexColors = true; return q; });
}
let gseed = 0;
/** uv em unidades do mundo, com o veio da madeira ao longo do eixo dado. */
function grain(g: Geo, axis: 0 | 1 | 2 = 0, size = 2.2) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), o = (gseed = (gseed + .37) % 1), v: number[] = [0, 0, 0], k: number[] = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    v[0] = p.getX(i); v[1] = p.getY(i); v[2] = p.getZ(i); k[0] = Math.abs(n.getX(i)); k[1] = Math.abs(n.getY(i)); k[2] = Math.abs(n.getZ(i));
    const a = (axis + 1) % 3, b = (axis + 2) % 3;
    uv[i * 2] = v[axis] / size + o; uv[i * 2 + 1] = (k[a] > k[b] ? v[b] : v[a]) / size * 2 + o * .7;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
const box = (w: number, h: number, d: number, r = .02, axis?: 0 | 1 | 2) => grain(cbox(w, h, d, r), axis ?? (w >= h && w >= d ? 0 : h >= d ? 1 : 2));
/** Plano com uv em unidades do mundo: x0..x1 por y0..y1, de frente para +z. */
function sheet(x0: number, x1: number, y0: number, y1: number, size: number) {
  const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / size, p.getY(i) / size); return g;
}
const floorSheet = (x0: number, x1: number, z0: number, z1: number, size: number) => sheet(x0, x1, -z1, -z0, size).rotateX(-PI / 2);

// ---- materiais próprios ----
/** Madeira menos alaranjada que a dos objetos; espelhada, para não ter emenda. Os três tons usam a mesma textura. */
const wood = (tone: 'claro' | 'mel' | 'escuro') => memo('salon:wood' + tone, () => {
  const m = (x: THREE.Texture) => memo('salon:mir' + x.uuid, () => { const q = x.clone(); q.wrapS = q.wrapT = THREE.MirroredRepeatWrapping; q.needsUpdate = true; return q; });
  const t = memo('salon:woodTex', () => woodTex('salao1', '#d9bd95', '#bb9468', 1, undefined, 3));
  const k = new THREE.MeshStandardMaterial({ map: m(t.map), normalMap: m(t.normalMap), color: { claro: '#ffffff', mel: '#dcc0a4', escuro: '#a07a5e' }[tone], roughness: .62, normalScale: new THREE.Vector2(.4, .4) }); k.userData.tint = true; return k;
});
const M = {
  floor: () => memo('salon:floor', () => { const t = woodTex('salao', '#bb9870', '#9c7853', 10, '#8a6848', 4); return new THREE.MeshStandardMaterial({ ...t, roughness: .66, normalScale: new THREE.Vector2(.5, .5) }); }),
  plaster: () => memo('salon:plaster', () => {
    const a = hex(C.plaster), b = hex('#e9dac3'), c = hex('#f3e7d5');
    const map = colorTex('reboco', 256, 256, (u, v) => { const n = fbm(u * 5, v * 5, 5, 4); return mixRGB(mixRGB(a, b, smoothstep(.5, .75, n)), c, smoothstep(.5, .25, n) * .7); });
    const nm = normalTex('reboco', 256, 256, 2.6, (u, v) => tileNoise(u, v, 9, 6, 4));
    map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping; // sem emenda à vista
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.36, .36), roughness: .94 });
  }),
  /** lambri: tábuas verticais com friso */
  board: () => memo('salon:board', () => {
    const c = hex(C.sage), N = 6, f = (u: number) => { const k = u * N % 1; return Math.min(k, 1 - k); };
    const map = colorTex('lambri', 384, 128, (u, v) => { const e = f(u), k = .95 + .09 * tileNoise(u, v, 5, 3, 3) + ((Math.floor(u * N) * 37) % 5 - 2) * .008; const s = k * mix(.6, 1, smoothstep(.012, .05, e)); return [c[0] * s, c[1] * s, c[2] * s]; });
    const nm = normalTex('lambri', 384, 128, 1.6, u => smoothstep(.01, .07, f(u)));
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.8, .8), roughness: .74 });
  }),
  tile: () => memo('salon:tile', () => {
    const N = 4, A = hex('#e4dac6'), B = hex('#a9b8a2'), G = hex('#b7a993'), edge = (u: number, v: number) => { const a = u * N % 1, b = v * N % 1; return Math.min(a, 1 - a, b, 1 - b); };
    const map = colorTex('ladrilho', 512, 512, (u, v) => { const i = Math.floor(u * N), j = Math.floor(v * N), n = fbm(u * 14 + i * 9, v * 14 + j * 5, 2, 3), k = .96 + ((i * 7 + j * 13) % 5) * .014 + (n - .5) * .12, p = (i + j) % 2 ? A : B; return mixRGB(G, [p[0] * k, p[1] * k, p[2] * k], smoothstep(.016, .035, edge(u, v))); });
    const nm = normalTex('ladrilho', 512, 512, 2, (u, v) => smoothstep(.01, .05, edge(u, v)) + fbm(u * 9, v * 9, 7, 2) * .12);
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.6, .6), roughness: .55 });
  }),
  /** azulejo pequeno feito à mão, atrás do fogão */
  splash: () => memo('salon:splash', () => {
    const NX = 4, NY = 8, A = hex('#ece4d3'), G = hex('#cbbda5');
    const cell = (u: number, v: number) => { const j = Math.floor(v * NY), a = u * NX + (j % 2) * .5, b = v * NY % 1, x = a % 1; return { id: (Math.floor(a) % NX) * 5 + j * 11, e: Math.min(Math.min(x, 1 - x) * 2, b, 1 - b), x, b }; };
    const map = colorTex('azulejoSalao', 512, 512, (u, v) => { const c = cell(u, v), k = .93 + (c.id * 29 % 11) * .011; return mixRGB(G, [A[0] * k, A[1] * k, A[2] * k * (.97 + (c.id % 3) * .015)], smoothstep(.02, .07, c.e)); });
    const nm = normalTex('azulejoSalao', 512, 512, 2.4, (u, v) => { const c = cell(u, v); return smoothstep(.01, .12, c.e) + ((c.id * 7 % 5) - 2) * .06 * c.x + ((c.id * 3 % 5) - 2) * .05 * c.b; });
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.5, .5), roughness: .38 });
  }),
  trim: () => mat.paint(C.trim, .7),
  curtain: () => memo('salon:curtain', () => { const m = mat.cloth(C.linen, 4).clone(); m.side = THREE.DoubleSide; m.emissive.set('#ffdfae'); m.emissiveIntensity = .42; return m; }),
  glass: () => memo('salon:glass', () => new THREE.MeshStandardMaterial({ color: '#dfeef0', transparent: true, opacity: .07, roughness: .06, metalness: .2, depthWrite: false })),
  bulb: () => memo('salon:bulb', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(1.7) })),
  leaf: () => memo('salon:leaf', () => {
    const m = mat.leaf('#ffffff').clone(); m.vertexColors = true; m.emissive.set('#3d5a2c'); m.emissiveIntensity = .22; m.userData.t = { value: 0 };
    m.onBeforeCompile = s => { s.uniforms.uT = m.userData.t; s.vertexShader = 'attribute float sway;uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position;transformed.x+=sin(uT*1.1+position.x*1.7+position.y*2.)*sway*.035;transformed.z+=cos(uT*.8+position.x*2.3)*sway*.025;'); };
    return m;
  }),
};

/** Quintal desfocado, claro e sem detalhe: não disputa atenção com os clientes. */
const outside = () => memo('salon:out', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.7, 1.55), map: drawTex('quintal', 768, 512, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of [[0, '#bcd9e6'], [.45, '#e3eee6'], [.62, '#f6eed8'], [.63, '#cdd5a2'], [1, '#b3c287']] as const) s.addColorStop(t, c);
  g.fillStyle = s; g.fillRect(0, 0, w, h);
  const r = rng(8), blob = (x: number, y: number, q: number, c: string, a: number) => { const d = g.createRadialGradient(x, y, 0, x, y, q); d.addColorStop(0, c + Math.round(a * 255).toString(16).padStart(2, '0')); d.addColorStop(.55, c + Math.round(a * 190).toString(16).padStart(2, '0')); d.addColorStop(1, c + '00'); g.fillStyle = d; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); };
  for (let i = 0; i < 26; i++) blob(i / 25 * w + r() * 30, h * (.56 + r() * .05), 50 + r() * 34, ['#b9cba6', '#c6d3ae', '#abc2a2'][i % 3], .75);
  for (let i = 0; i < 9; i++) { const x = (i + .3 + r() * .5) / 9 * w, y = h * (.46 + r() * .08); for (let k = 0; k < 7; k++) blob(x + (r() - .5) * 60, y + (r() - .3) * 60, 26 + r() * 26, ['#8fae7c', '#9dbb86', '#aec894', '#c4d6a0'][k % 4], .7); }
  for (let i = 0; i < 40; i++) blob(r() * w, h * (.68 + r() * .25), 6 + r() * 9, ['#f3d9b0', '#eab8a4', '#f8f0da'][i % 3], .7);
}) }));

/** Luz de janela: multiplica o que está embaixo, então o veio da madeira e as sombras continuam lá. */
function lightMat(k: number, soft = false) {
  return memo('salon:light' + k + soft, () => {
    const f = (u: number, v: number) => {
      if (soft) return smoothstep(1, 0, Math.hypot(u - .5, v - .5) * 2) ** 1.6;
      const e = (x: number, n: number, b: number) => { const q = (x - .06) / .88 * n, j = q % 1; return q < 0 || q > n ? 0 : smoothstep(.0, b, j) * smoothstep(1, 1 - b, j); };
      return e(u, 2, .16) * e(v, 3, .2) * (.75 + .25 * fbm(u * 3, v * 3, 4, 2));
    };
    const map = colorTex('luz' + soft, 128, 128, (u, v) => { const c = f(u, v) * 255; return [c, c, c]; }).clone(); map.colorSpace = THREE.NoColorSpace; map.needsUpdate = true;
    const m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1, .8, .52).multiplyScalar(k), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -3, side: THREE.DoubleSide }); m.userData.c = m.color.clone(); return m;
  });
}
/** Quadrilátero a partir de um canto e dois lados. */
function quad(o: R3, a: R3, b: R3, m: THREE.Material) {
  const g = new THREE.BufferGeometry(), p = [o, [o[0] + a[0], o[1] + a[1], o[2] + a[2]], [o[0] + a[0] + b[0], o[1] + a[1] + b[1], o[2] + a[2] + b[2]], [o[0] + b[0], o[1] + b[1], o[2] + b[2]]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat() as number[], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
  const q = new THREE.Mesh(g, m); q.renderOrder = 2; q.userData.noShadow = true;
  // na qualidade leve a mistura já é na cor da tela, então a mesma força estouraria
  q.onBeforeRender = r => { (m as THREE.MeshBasicMaterial).color.copy(m.userData.c).multiplyScalar(r.getRenderTarget() ? 1 : .11); }; return q;
}

// ---- peças ----
const WIN = [-3.275, -.625], WW = 1.62, Y0 = 1.62, Y1 = 3.56;
const DOOR = { x: -7.85, w: 1.3, h: 2.95 };

/** Pano franzido, de cima (y=0) para baixo. */
function drape(w: number, h: number, folds: number, scallop = 0, seed = 0) {
  const g = new THREE.PlaneGeometry(w, h, folds * 5, 4).translate(0, -h / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w + .5, k = -p.getY(i) / h, a = x * folds * PI * 2 + Math.sin(k * 2 + x * 5 + seed) * .5; p.setZ(i, Math.sin(a) * (.022 + .016 * k)); p.setX(i, p.getX(i) * (1 - .05 * Math.sin(k * PI))); p.setY(i, p.getY(i) - k * scallop * Math.abs(Math.sin(x * PI * folds / 2)) - k * .01 * Math.sin(a)); }
  g.computeVertexNormals(); return g;
}
function windowAt(b: Build, soft: Build, x: number) {
  const t = M.trim(), h = Y1 - Y0, cy = (Y0 + Y1) / 2, D = .34, zi = WALL - D / 2;
  // vão com espessura
  for (const s of [-1, 1]) b.add(t, box(.04, h, D, .005), [x + s * (WW / 2 + .02), cy, zi]);
  b.add(t, box(WW + .08, .04, D, .005), [x, Y1 + .02, zi]);
  // guarnição e peitoril
  for (const s of [-1, 1]) b.add(t, box(.13, h + .1, .06, .016), [x + s * (WW / 2 + .055), cy + .03, WALL + .025]);
  b.add(t, box(WW + .32, .15, .075, .018), [x, Y1 + .075, WALL + .032]); b.add(t, box(WW + .4, .04, .12, .012), [x, Y1 + .165, WALL + .05]);
  b.add(t, box(WW + .38, .07, D + .16, .02), [x, Y0 - .035, zi + .08]); b.add(t, box(WW + .22, .09, .045, .012), [x, Y0 - .11, WALL + .02]);
  // folhas da janela
  const zf = WALL - .24, bar = (w: number, hh: number, px: number, py: number, d = .06) => b.add(t, box(w, hh, d, .012), [x + px, py, zf]);
  for (const s of [-1, 1]) { bar(.075, h, s * (WW / 2 - .037), cy); }
  bar(WW, .08, 0, Y1 - .04); bar(WW, .1, 0, Y0 + .05); bar(.085, h, 0, cy, .075); bar(WW, .045, 0, Y0 + h * .64, .05);
  soft.add(M.glass(), new THREE.PlaneGeometry(WW, h), [x, cy, zf - .01]);
  // cortininha de café e bandô
  b.mini = true;
  const zc = WALL - .07, yr = 2.42; b.add(mat.brass(), tube([[-WW / 2, 0, 0], [WW / 2, 0, 0]], .014, 1, 6), [x, yr, zc]);
  for (const s of [-1, 1]) {
    soft.add(M.curtain(), drape(.6, yr - Y0 - .05, 7, 0, s), [x + s * (WW / 2 - .31), yr + .02, zc]);
    for (let i = 0; i < 4; i++) b.add(mat.brass(), new THREE.TorusGeometry(.024, .006, 3, 8), [x + s * (WW / 2 - .08 - i * .15), yr, zc], [0, PI / 2, 0]);
  }
  soft.add(M.curtain(), drape(WW - .02, .27, 14, .05), [x, Y1 - .01, zc]); b.mini = false;
}
function shell(b: Build, soft: Build, flat: Build) {
  // parede com os vãos recortados
  const s = new THREE.Shape([[-SPAN, 1.2], [SPAN, 1.2], [SPAN, HIGH], [-SPAN, HIGH]].map(p => new THREE.Vector2(p[0], p[1])));
  const hole = (x: number, w: number, y0: number, y1: number) => s.holes.push(new THREE.Path([[x - w / 2, y0], [x - w / 2, y1], [x + w / 2, y1], [x + w / 2, y0]].map(p => new THREE.Vector2(p[0], p[1]))));
  WIN.forEach(x => hole(x, WW, Y0, Y1)); hole(DOOR.x, .74, 1.45, 2.62);
  const g = new THREE.ShapeGeometry(s), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 3.4, p.getY(i) / 3.4);
  flat.add(M.plaster(), g, [0, 0, WALL]);
  flat.add(M.board(), sheet(-SPAN, KX, 0, 1.36, 1.5), [0, 0, WALL + .035]);
  flat.add(M.splash(), sheet(KX, SPAN, 0, 2.62, 1.24), [0, 0, WALL + .03]);
  flat.add(outside(), new THREE.PlaneGeometry(15, 10), [-3.6, 1.75, -6.6]);
  const t = M.trim(), e = DOOR.w / 2 + .12;
  // roda-meio e rodapé param na porta
  for (const [x0, x1] of [[-SPAN, DOOR.x - e], [DOOR.x + e, KX]]) {
    const w = x1 - x0, m = (x0 + x1) / 2;
    b.add(t, box(w, .075, .1, .025), [m, 1.385, WALL + .05]); b.add(t, box(w, .05, .055, .015), [m, 1.32, WALL + .045]);
    b.add(t, box(w, .2, .07, .02), [m, .1, WALL + .055]); b.add(t, box(w, .035, .1, .015), [m, .02, WALL + .07]);
  }
  b.add(t, box(SPAN - KX, .06, .09, .02), [(SPAN + KX) / 2, 2.64, WALL + .05]);
  // coluna de madeira que separa a cozinha, e a soleira no chão
  b.add(wood('mel'), box(.2, HIGH, .18, .025), [KX, HIGH / 2, WALL + .09]);
  b.add(wood('mel'), box(.12, .03, 34, .012), [KX, .003, 13.4]);
  // moldura alta: só aparece com a tela em pé
  b.add(t, box(SPAN * 2, .16, .1, .03), [0, 6.1, WALL + .05]); b.add(t, box(SPAN * 2, .06, .16, .02), [0, 6.2, WALL + .08]);
  flat.add(M.floor(), floorSheet(-SPAN, KX, WALL, 34, 3.7)); flat.add(M.tile(), floorSheet(KX, SPAN, WALL, 34, 2.5));
}
function door(b: Build, soft: Build) {
  const { x, w, h } = DOOR, z = WALL + .06, m = mat.paint('#86a392', .66), t = M.trim();
  for (const s of [-1, 1]) { b.add(t, box(.15, h, .12, .02), [x + s * (w / 2 + .075), h / 2, WALL + .06]); b.add(m, box(.28, h - .03, .08, .015), [x + s * (w / 2 - .14), h / 2, z]); }
  b.add(t, box(w + .4, .17, .14, .02), [x, h + .08, WALL + .07]);
  b.add(m, box(w - .5, .33, .08, .015), [x, h - .18, z]); b.add(m, box(w - .5, .26, .08, .015), [x, 1.32, z]); b.add(m, box(w - .5, .28, .08, .015), [x, .16, z]);
  b.add(m, box(w - .5, .92, .04, .01), [x, .75, z - .01]); b.add(m, box(.5, .62, .05, .03), [x, .75, z + .01]);
  b.add(m, box(w - .5, .04, .05, .01), [x, 2.0, z]); b.add(m, box(.04, 1.2, .05, .01), [x, 2.03, z]);
  soft.add(M.glass(), new THREE.PlaneGeometry(.8, 1.2), [x, 2.03, z - .02]);
  b.add(mat.brass(), ball(.055, 10, 7), [x + w / 2 - .14, 1.22, z + .12]); b.add(mat.brass(), coin(.05, .03, .01, 12), [x + w / 2 - .14, 1.22, z + .035], [PI / 2, 0, 0]);
  b.add(mat.cloth('#a98561', 6), box(1.5, .035, .75, .015), [x, .018, WALL + .75]);
}

/** Tampo redondo com uv plano, para o veio atravessar a mesa. */
function disk(i: number) {
  const g = coin(.85, .07, .028, 48), p = g.attributes.position; for (let k = 0; k < p.count; k++) g.attributes.uv.setXY(k, i * .3 + p.getX(k) / 3, p.getZ(k) / 1.8 + .5); return g;
}
function tables(b: Build) {
  const top = wood('claro'), dark = wood('mel');
  TABLE_X.forEach((x, i) => {
    b.add(top, disk(i), [x, TABLE_H - .07, TABLE_Z], [0, .12 * (i - 1), 0]);
    b.add(dark, grain(coin(.74, .06, .015, 30, true), 0), [x, TABLE_H - .13, TABLE_Z]);
    b.add(dark, lathe([[0, 0], [.13, 0], [.135, .06], [.085, .12], [.075, .2], [.115, .28], [.12, .34], [.08, .43], [.075, .5], [.12, .56], [.2, .6], [0, .6]], 14), [x, .09, TABLE_Z]);
    for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2, c = Math.cos(a), s = Math.sin(a); b.add(dark, tube([[c * .06, .2, s * .06], [c * .24, .15, s * .24], [c * .42, .055, s * .42], [c * .5, .045, s * .5]], q => mix(.062, .042, q), 7, 7), [x, 0, TABLE_Z]); b.add(dark, ball(.043, 7, 5), [x + c * .5, .045, TABLE_Z + s * .5]); }
    // vasinho: atrás e à direita, longe do prato e das mãos
    const v: R3 = [x + .62, TABLE_H, TABLE_Z - .32];
    b.add(mat.ceramic(['#e9dfca', '#a7b8a4', '#d6a184'][i], .5), wobble(lathe([[0, 0], [.055, 0], [.078, .04], [.075, .09], [.04, .14], [.045, .165], [.036, .16], [.03, .13]], 14), .003, 9), v); b.mini = true;
    b.add(mat.leaf('#6f9560'), tube([[0, .1, 0], [.01, .24, .01], [.035, .33, .01]], .006, 4, 3), v); b.add(mat.leaf('#6f9560'), tube([[0, .1, 0], [-.02, .2, .01], [-.055, .27, .02]], .006, 4, 3), v);
    for (const [fx, fy, r] of [[.038, .345, .046], [-.058, .28, .036]]) {
      for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2; b.add(mat.paint(['#f4e8d2', '#dfa08a', '#f0d08c'][i], .8), ball(1, 5, 3), [v[0] + fx + Math.cos(a) * r * .75, v[1] + fy + Math.sin(a) * r * .5, v[2] + .01 + Math.sin(a) * r * .4], [.4, 0, a], [r * .62, r * .4, r * .3]); }
      b.add(mat.paint('#d29a3f'), ball(r * .42, 6, 4), [v[0] + fx, v[1] + fy + .008, v[2] + .025]);
    }
    b.mini = false;
  });
}
/** Cadeira de bistrô em madeira vergada. */
function chairs(b: Build) {
  const w = wood('mel'), seat = wood('claro');
  for (const x of TABLE_X) {
    const z = CHAIR_Z, T = SEAT_H - .02;
    b.add(w, grain(coin(.41, .055, .024, 28, true), 0), [x, T - .055, z]); b.add(seat, grain(coin(.35, .03, .014, 24, true), 0), [x, T - .022, z]);
    for (const s of [-1, 1]) b.add(w, tube([[s * .27, T - .05, .26], [s * .29, .22, .29], [s * .33, 0, .34]], q => mix(.034, .025, q), 4, 6), [x, 0, z]);
    // pés de trás e encosto são uma vara só
    b.add(w, tube([[-.33, 0, -.4], [-.3, .3, -.33], [-.31, .62, -.36], [-.32, .95, -.43], [-.2, 1.24, -.5], [0, 1.32, -.52], [.2, 1.24, -.5], [.32, .95, -.43], [.31, .62, -.36], [.3, .3, -.33], [.33, 0, -.4]], .032, 26, 6), [x, 0, z]);
    b.add(w, tube([[-.17, T, -.34], [-.18, .8, -.41], [-.11, 1.05, -.46], [0, 1.12, -.475], [.11, 1.05, -.46], [.18, .8, -.41], [.17, T, -.34]], .022, 14, 5), [x, 0, z]);
    b.add(w, new THREE.TorusGeometry(.29, .015, 4, 22), [x, .2, z], [PI / 2, 0, 0]);
  }
}
function pendants(b: Build, soft: Build) {
  for (const x of TABLE_X) {
    const p: R3 = [x, 3.72, -2.35];
    b.add(M.trim(), lathe([[.345, 0], [.35, .012], [.06, .285], [.13, .235], [.235, .155], [.315, .045], [.335, .008], [.345, 0]].filter((_, i) => i !== 1), 26), p);
    b.add(mat.enamel(C.terra), lathe([[.356, .004], [.352, .02], [.336, .058], [.256, .178], [.146, .258], [.07, .3], [.055, .37], [.03, .39], [0, .39]], 28), p);
    b.add(mat.brass(), coin(.034, .06, .01, 10, true), [x, p[1] + .385, p[2]]);
    b.add(mat.paint('#4c4038'), new THREE.CylinderGeometry(.019, .019, 22, 6, 1, true), [x, p[1] + 11.4, p[2]]);
    soft.add(M.bulb(), ball(.085, 12, 8), [x, p[1] + .075, p[2]]);
  }
}

/** Folha larga curvada; nasce na origem e cai para +z. */
function blade(L: number, W: number, bend: number, tone: string, n = 6) {
  const g = new THREE.PlaneGeometry(1, 1, 4, n), p = g.attributes.position, sw = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, t = p.getY(i) + .5, a = bend * t * t * .9 + .12, w = W * Math.sin(PI * Math.min(1, .06 + t ** .8 * .94)) ** .75;
    p.setXYZ(i, u * w / 2, L * t * Math.cos(a), L * t * Math.sin(a) + Math.abs(u) * w * .16); sw[i] = t;
  }
  g.computeVertexNormals(); g.setAttribute('sway', new THREE.BufferAttribute(sw, 1));
  const q = g, c = new THREE.Color(tone), uv = q.attributes.uv;
  let i = 0; paint(q, (_x, _y, _z, _n, o) => { const u = Math.abs(uv.getX(i) - .5) * 2, t = uv.getY(i); i++; o.copy(c).multiplyScalar(.72 + t * .3 + u * .12); if (u < .1) o.lerp(new THREE.Color('#c3cf94'), .3); });
  return q;
}
function plant(b: Build, soft: Build, x: number, z: number, s: number, seed: number, n = 15, y = 0, kind = 0) {
  const r = rng(seed);
  b.add(mat.clay(C.terra), wobble(lathe([[0, 0], [.19, 0], [.2, .015], [.262, .36], [.292, .365], [.3, .38], [.302, .455], [.285, .475], [.258, .46], [.25, .4]], kind ? 16 : 22), .005, 5, seed), [x, y, z], [0, 0, 0], [s, s, s]);
  b.add(mat.paint('#4e3a2b', .95), new THREE.CircleGeometry(.255, 16).rotateX(-PI / 2), [x, y + .428 * s, z], [0, 0, 0], [s, s, s]);
  for (let i = 0; i < n; i++) {
    const k = i / n, a = i * 2.4 + r() * .4, L = (kind ? .5 + r() * .2 : mix(1.15, .62, k) + r() * .18), tone = ['#5b8452', '#6b935b', '#507a4e', '#7da064'][Math.floor(r() * 4)];
    soft.add(M.leaf(), blade(L, L * (kind ? .2 : .36), kind ? 1.3 + r() * .5 : mix(.45, 1.35, k) + r() * .2, tone, kind ? 4 : 6), [x + Math.sin(a) * .07 * s, y + .4 * s, z + Math.cos(a) * .07 * s], [0, a, 0], [s, s, s]);
  }
}
/** Quadrinho com aquarela simples. */
function picture(b: Build, flat: Build, x: number, y: number, w: number, h: number, kind: 'pera' | 'limao' | 'cenoura') {
  const z = WALL + .03, f = wood('mel');
  for (const s of [-1, 1]) { b.add(f, box(.06, h, .055, .012), [x + s * (w / 2 - .03), y, z]); b.add(f, box(w, .06, .055, .012), [x, y + s * (h / 2 - .03), z]); }
  const map = drawTex('quadro' + kind, 256, 320, (g, W, H) => {
    g.fillStyle = '#f3ead8'; g.fillRect(0, 0, W, H); g.translate(W / 2, H / 2 + 14);
    const wash = (c: string, d: () => void) => { for (let i = 0; i < 4; i++) { g.save(); g.globalAlpha = .4; g.scale(1 - i * .05, 1 - i * .045); g.translate(-i * 2, i * 2); g.fillStyle = c; g.beginPath(); d(); g.fill(); g.restore(); } };
    const leaf = (px: number, py: number, a: number, L: number) => { g.save(); g.translate(px, py); g.rotate(a); wash('#7f9a68', () => { g.moveTo(0, 0); g.quadraticCurveTo(L * .5, -L * .35, L, 0); g.quadraticCurveTo(L * .5, L * .35, 0, 0); }); g.restore(); };
    if (kind === 'pera') { wash('#c3b260', () => { g.moveTo(0, -78); g.bezierCurveTo(34, -78, 26, -30, 50, 2); g.bezierCurveTo(82, 52, 40, 84, 0, 84); g.bezierCurveTo(-40, 84, -82, 52, -50, 2); g.bezierCurveTo(-26, -30, -34, -78, 0, -78); }); g.strokeStyle = '#7a5b3c'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -76); g.quadraticCurveTo(2, -98, 14, -110); g.stroke(); leaf(6, -92, -.1, 56); }
    if (kind === 'limao') { wash('#dfb94e', () => { g.ellipse(0, 10, 78, 56, -.35, 0, 7); }); leaf(26, -44, -.7, 70); leaf(20, -46, .15, 60); }
    if (kind === 'cenoura') { wash('#d58648', () => { g.moveTo(-28, -40); g.quadraticCurveTo(0, -56, 28, -40); g.quadraticCurveTo(26, 40, 0, 104); g.quadraticCurveTo(-26, 40, -28, -40); }); leaf(0, -46, -1.57, 74); leaf(0, -46, -2.15, 64); leaf(0, -46, -1, 64); }
  });
  flat.add(memo('salon:pic' + kind, () => new THREE.MeshStandardMaterial({ map, roughness: .9 })), new THREE.PlaneGeometry(w - .08, h - .08), [x, y, WALL + .025]);
}

function kitchen(b: Build, soft: Build, flat: Build) {
  const Z = -2.85, D = 1.24, F = Z + D / 2, cab = mat.paint(C.cabinet, .62), top = wood('mel'), brass = mat.brass(), iron = mat.iron(), cream = mat.enamel(C.cream);
  const RX = 3.98, RW = 1.72;
  // armários dos dois lados do fogão
  const cabinet = (x0: number, x1: number, n: number) => {
    const w = x1 - x0, cx = (x0 + x1) / 2; b.add(cab, box(w, .9, D - .1, .015), [cx, .57, Z - .03]); b.add(mat.paint('#3f4a42'), box(w, .14, D - .22, .01), [cx, .07, Z - .05]);
    b.add(top, box(w + .02, .085, D + .06, .024, 0), [cx, 1.0575, Z + .01]);
    for (let i = 0; i < n; i++) {
      const dw = w / n - .05, dx = x0 + (i + .5) * w / n, z = F - .07;
      b.add(cab, box(dw, .2, .05, .014), [dx, .885, z]); b.add(brass, ball(.032, 9, 6), [dx, .885, z + .055]);
      if (dw < .3) { b.add(cab, box(dw, .6, .05, .014), [dx, .46, z]); continue; }
      for (const s of [-1, 1]) { b.add(cab, box(.09, .6, .05, .012), [dx + s * (dw / 2 - .045), .46, z]); b.add(cab, box(dw, .09, .05, .012), [dx, .46 + s * .255, z]); }
      b.add(cab, box(dw - .1, .5, .02, .004), [dx, .46, z]); b.add(brass, ball(.032, 9, 6), [dx + (i % 2 ? -1 : 1) * (dw / 2 - .05), .62, z + .055]);
    }
  };
  cabinet(2.76, RX - RW / 2 - .01, 1); cabinet(RX + RW / 2 + .01, 6.75, 2);
  // fogão
  const fz = F + .03; b.add(cream, box(RW, .98, D, .045), [RX, .57, Z + .02]); b.add(iron, box(RW + .02, .05, D + .03, .02), [RX, 1.075, Z + .02]);
  b.add(mat.paint('#3f4a42'), box(RW - .08, .1, D - .1, .01), [RX, .05, Z]);
  b.add(cream, box(RW - .1, .19, .05, .024), [RX, .93, fz]);
  for (let i = 0; i < 4; i++) { const kx = RX + (i - 1.5) * .38; b.add(iron, coin(.056, .05, .016, 12, true), [kx, .93, fz + .025], [PI / 2, 0, 0]); b.add(brass, box(.014, .07, .012, .004), [kx, .94, fz + .078]); }
  b.add(cream, box(RW - .14, .6, .06, .03), [RX, .47, fz]); b.add(mat.paint('#4a3227', .3), box(1.0, .3, .02, .008), [RX, .46, fz + .025]);
  b.add(brass, tube([[-.66, 0, 0], [.66, 0, 0]], .022, 1, 8), [RX, .71, fz + .1]); for (const s of [-1, 1]) b.add(brass, box(.035, .035, .1, .01), [RX + s * .6, .71, fz + .05]);
  // luz morna do forno
  flat.add(memo('salon:oven', () => new THREE.MeshBasicMaterial({ map: drawTex('forno', 128, 64, (g, w, h) => { const q = g.createRadialGradient(w / 2, h, 4, w / 2, h * .9, w * .55); q.addColorStop(0, '#e79a4e'); q.addColorStop(.5, '#a65a2c'); q.addColorStop(1, '#4a2a1c'); g.fillStyle = q; g.fillRect(0, 0, w, h); }) })), new THREE.PlaneGeometry(.9, .22), [RX, .46, fz + .0365]);
  // pano de prato pendurado
  soft.add(memo('salon:towel', () => { const m = mat.cloth('#ffffff', 2).clone(); m.side = THREE.DoubleSide; m.map = drawTex('pano', 128, 128, (g, w, h) => { g.fillStyle = '#efe6d5'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(184,98,72,.55)'; for (let i = 0; i < 4; i++) { g.fillRect(i * 32 + 8, 0, 14, h); g.fillRect(0, i * 32 + 8, w, 14); } }); return m; }), drape(.34, .42, 2), [RX + .36, .735, fz + .135]);
  // bocas e grelhas
  for (const [x, z] of [[RX - .42, Z + .04], [RX + .42, Z + .04]]) {
    b.add(iron, coin(.13, .035, .012, 14, true), [x, 1.1, z]);
    for (const s of [-1, 1]) { b.add(iron, box(.74, .035, .035, .012), [x, 1.135, z + s * .3]); b.add(iron, box(.035, .035, .62, .012), [x + s * .355, 1.135, z]); b.add(iron, box(.26, .035, .03, .01), [x + s * .23, 1.14, z]); b.add(iron, box(.03, .035, .22, .01), [x, 1.14, z + s * .2]); }
  }
  // frigideira
  const px = RX - .42, pz = Z + .06, py = 1.158;
  b.add(mat.iron('#3a3634'), lathe([[0, 0], [.29, 0], [.32, .015], [.4, .11], [.415, .115], [.41, .1], [.33, .02], [.3, .016], [0, .016]], 32), [px, py, pz]);
  b.add(wood('escuro'), tube([[0, 0, 0], [.2, .03, 0], [.42, .045, 0]], q => .026 + .012 * Math.sin(q * PI), 6, 7), [px - .36, py + .1, pz + .17], [0, -2.7, 0]);
  // panela de barro esmaltada com tampa
  const qx = RX + .42, qz = Z + .02, pot = mat.enamel('#b8603f');
  b.add(pot, lathe([[0, 0], [.27, 0], [.315, .03], [.335, .12], [.335, .33], [.35, .345], [.345, .365], [.32, .365]], 32), [qx, py, qz]);
  b.add(pot, lathe([[.345, .365], [.34, .385], [.26, .43], [.12, .462], [.04, .47], [0, .47]], 32), [qx, py, qz]); b.add(brass, ball(.045, 10, 7), [qx, py + .51, qz], [0, 0, 0], [1, .8, 1]);
  for (const s of [-1, 1]) b.add(pot, tube([[.3, .25, -.1], [.42, .27, -.075], [.445, .275, 0], [.42, .27, .075], [.3, .25, .1]], .024, 10, 6), [qx, py, qz], [0, s > 0 ? 0 : PI, 0]);
  // coifa rebocada com viga de madeira
  const hood = new THREE.CylinderGeometry(.62, 1.24, 1.0, 4, 1).rotateY(PI / 4).toNonIndexed(); hood.computeVertexNormals();
  b.add(M.trim(), grain(hood, 1, 1), [RX, 3.02, -3.05], [0, 0, 0], [1.02, 1, .66]); b.add(M.trim(), box(.9, HIGH, .58, .02), [RX, 3.4 + HIGH / 2, -3.05]);
  b.add(wood('mel'), box(1.88, .15, 1.24, .025), [RX, 2.49, -2.97]);
  // prateleira com potes
  const sx = 5.98, sy = 2.12, sz = WALL + .27; b.add(top, box(1.75, .06, .44, .018), [sx, sy, sz]);
  for (const s of [-1, 1]) b.add(brass, tube([[0, 0, .3], [0, -.05, .16], [0, -.2, .05]], .014, 5, 5), [sx + s * .7, sy - .03, WALL + .03]);
  const jars: [number, string, number, number][] = [[-.66, '#e8dcc4', .15, .32], [-.3, '#cf9a4c', .135, .26], [.04, '#b8674a', .145, .3], [.38, '#8ea183', .13, .25]];
  for (const [x, c, r, h] of jars) { b.add(mat.ceramic(c, .5), lathe([[0, 0], [r * .88, 0], [r, .025], [r, h - .04], [r * .86, h], [0, h]], 20), [sx + x, sy + .03, sz]); b.add(top, coin(r * .9, .05, .014, 18, true), [sx + x, sy + .03 + h, sz]); b.add(top, ball(.026, 7, 5), [sx + x, sy + .1 + h, sz]); }
  // canecas penduradas ficam sob a prateleira
  for (const [i, c] of ['#d9c39d', '#8ea183', '#c98262'].entries()) { const x = sx - .4 + i * .4; b.add(mat.ceramic(c, .45), lathe([[0, 0], [.07, 0], [.085, .02], [.09, .16], [.08, .16], [.075, .025], [0, .02]], 14), [x, sy - .27, sz], [0, 0, .25]); b.add(mat.ceramic(c, .45), new THREE.TorusGeometry(.05, .014, 5, 10), [x - .09, sy - .16, sz]); }
  plant(b, soft, sx + .7, sz, .42, 21, 13, sy + .03, 1);
  // sobre a bancada: colheres, tábua com pão e tigela de tomates
  b.add(mat.ceramic('#e3d6bd', .5), lathe([[0, 0], [.11, 0], [.13, .03], [.125, .24], [.135, .26], [.115, .26], [.11, .05], [0, .05]], 18), [5.13, 1.1, -3.15]);
  for (const [a, c] of [[-.28, 0], [.05, 1], [.3, 0]]) { b.add(wood(c ? 'escuro' : 'claro'), tube([[0, .06, 0], [a * .5, .5, 0]], .013, 1, 5), [5.13, 1.1, -3.15 + a * .1]); b.add(wood(c ? 'escuro' : 'claro'), ball(1, 9, 6), [5.13 + a * .57, 1.65, -3.15 + a * .1], [0, 0, -a * .5], [.05, .075, .02]); }
  b.add(wood('claro'), box(.85, .05, .5, .02), [5.6, 1.125, -2.62], [0, .06, 0]);
  const loaf = wobble(new THREE.SphereGeometry(1, 20, 13), .05, 2, 3); loaf.scale(.29, .15, .165);
  b.add(memo('salon:bread', () => new THREE.MeshStandardMaterial({ map: colorTex('pao', 128, 128, (u, v) => mixRGB(mixRGB(hex('#b9743a'), hex('#d79a58'), tileNoise(u, v, 6, 9, 3)), hex('#ecd3a4'), smoothstep(.55, .9, tileNoise(u, v, 14, 4, 2)) * .5)), roughness: .85, normalMap: bumps.fine() })), loaf, [5.56, 1.285, -2.62], [0, .2, 0]);
  b.mini = true; for (let i = 0; i < 3; i++) b.add(mat.paint('#ecd2a0', .9), ball(1, 7, 4), [5.43 + i * .125, 1.418 - Math.abs(i - 1) * .018, -2.575 - i * .025], [.1, .75, (1 - i) * .25], [.022, .016, .085]); b.mini = false;
  b.add(mat.ceramic('#8fa796', .42), wobble(lathe([[0, 0], [.15, 0], [.16, .02], [.29, .15], [.32, .21], [.305, .215], [.27, .15], [.14, .04], [0, .035]], 26), .004, 4), [6.32, 1.1, -2.72]);
  const tom = mat.ceramic('#c04a32', .45); for (const [x, y, z, r] of [[-.12, .19, .06, .125], [.12, .2, .07, .12], [.01, .19, -.12, .125], [0, .34, .01, .118]]) { b.add(tom, ball(r, 14, 9), [6.32 + x, 1.1 + y, -2.72 + z], [0, 0, x], [1, .86, 1]); for (let k = 0; k < 5; k++) b.add(mat.leaf('#5b8452'), ball(1, 5, 3), [6.32 + x + Math.cos(k * 1.257) * .03, 1.1 + y + r * .84, -2.72 + z + Math.sin(k * 1.257) * .03], [0, -k * 1.257, 0], [.038, .008, .013]); }
  // geladeira arredondada
  const gx = 7.62, gc = mat.enamel('#c9cfb8'); b.add(gc, rbox(1.3, 1.55, 1.05, .11, 2), [gx, .9, -2.95]); b.add(gc, rbox(1.3, .85, 1.05, .11, 2), [gx, 2.11, -2.95]); b.add(mat.paint('#4c4f48'), cbox(1.18, 2.3, .9, .03), [gx, 1.25, -2.98]);
  for (const [y, h] of [[1.3, .4], [1.95, .28]]) b.add(brass, tube([[0, -h / 2, 0], [0, -h / 2 + .03, .07], [0, h / 2 - .03, .07], [0, h / 2, 0]], .02, 10, 6), [gx - .48, y, -2.43]);
  plant(b, soft, gx + .1, -2.95, .6, 5, 13, 2.53, 1);
}

/** Poeirinha que só aparece na luz. */
function dust() {
  const N = 34, r = rng(3), p = new Float32Array(N * 3), s = new Float32Array(N), g = new THREE.BufferGeometry();
  for (let i = 0; i < N; i++) { p[i * 3] = mix(-6.5, 3, r()); p[i * 3 + 1] = mix(.4, 3.2, r()); p[i * 3 + 2] = mix(-2.6, 2.4, r()); s[i] = r() * 6.28; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('ph', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, h: { value: 700 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float ph;uniform float t,h;varying float a;void main(){vec3 p=position;p.x+=sin(t*.13+ph)*.5;p.y+=sin(t*.17+ph*2.)*.35;p.z+=cos(t*.11+ph*3.)*.4;vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=max(1.5,.022*h*projectionMatrix[1][1]/-v.z);a=.5+.5*sin(t*.6+ph*5.);}',
    fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.88,.66)*.22*a*(1.-smoothstep(0.,1.,d)),1.);}',
  });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 3; o.userData.noShadow = true;
  o.onBeforeRender = rr => { m.uniforms.h.value = rr.getRenderTarget()?.height ?? rr.domElement.height; };
  return { o, m };
}

export function makeSalon(): Salon {
  const obj = new THREE.Group(), b = new Build(), soft = new Build(), flat = new Build(); gseed = 0;
  shell(b, soft, flat); WIN.forEach(x => windowAt(b, soft, x)); door(b, soft); tables(b); chairs(b); pendants(b, soft); kitchen(b, soft, flat);
  picture(b, flat, -6.0, 2.85, .62, .78, 'pera'); picture(b, flat, 1.32, 2.72, .56, .7, 'limao'); picture(b, flat, 2.04, 2.72, .56, .7, 'cenoura');
  plant(b, soft, -6.35, -2.95, 1.15, 2); plant(b, soft, 2.06, -3.05, .8, 11, 13);
  b.done(obj); soft.done(obj, false, M.leaf()); flat.done(obj, false);
  // sombras de contato
  const sh = (x: number, z: number, r: number, k: number) => { const c = contact(r, r, k); c.position.x = x; c.position.z = z; return c; };
  obj.add(fuse(TABLE_X.flatMap(x => [sh(x, TABLE_Z, .62, .3), sh(x, CHAIR_Z, .5, .3)])), fuse([sh(-6.35, -2.95, .36, .4), sh(2.06, -3.05, .26, .4)]));
  // manchas de sol: janela imaginária na lateral esquerda, projetada na direção do sol
  const kx = -SUN[0] / SUN[1], kz = -SUN[2] / SUN[1];
  const floorLight = (x: number, z: number, w: number, h: number, k: number) => quad([x, .008, z], [0, 0, w], [kx * h, 0, kz * h], lightMat(k));
  obj.add(fuse([-6.4, -3.2, 0].map(x => floorLight(x, .75, 1.5, 2.7, 1.2))));
  const s = -SUN[1] / SUN[2]; // inclinação na parede
  obj.add(quad([-6.75, 3.3, WALL + .012], [.95, .95 * s, 0], [0, 1.7, 0], lightMat(.32)));
  // brilho das luminárias na parede
  obj.add(fuse(TABLE_X.map(x => quad([x - 1.1, 2.35, WALL + .014], [2.2, 0, 0], [0, 2, 0], lightMat(.16, true)))));
  const d = dust(); obj.add(d.o); obj.children.forEach(o => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  const leaf = M.leaf();
  return { obj, update(_dt, t) { leaf.userData.t.value = t; d.m.uniforms.t.value = t; } };
}

/** Mundo do salão: sol da manhã em diagonal, vindo da esquerda e da frente. */
export function makeSalonWorld(): World {
  const w = makeWorld({ bg: '#e2cfb4', sun: '#ffe3bf', sunPower: 3, ambient: .7, dir: SUN });
  w.setShadow([.2, 1, -1.2], 9.2); w.sun.shadow.radius = 6; return w;
}
