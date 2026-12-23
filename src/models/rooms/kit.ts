import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../../core/engine';
import { mat } from '../../core/materials';
import { lathe, paint, wobble } from '../../core/shapes';
import { colorTex, memo, woodTex } from '../../core/textures';
import { fbm, mesh, mix, PI, rng, smoothstep } from '../../core/util';
import { casterOf, cbox, coin, shadowGeo, tidy } from '../leve';

/** Ferramentas para montar um restaurante: o mesmo jeito de juntar peças, madeira, luz de janela, plantas e panos. */
export const TABLE_X = [-4.6, -1.95, .7], TABLE_Z = -.9, TABLE_H = .8, SEAT_H = .5, CHAIR_Z = -2.0;
/** Parede do fundo e limite entre o piso de madeira e o ladrilho da cozinha. */
export const WALL = -3.6, KX = 2.62, SPAN = 17, HIGH = 26;
/** De onde vem o sol; as manchas de luz seguem a mesma direção. */
export const SUN: Vec3 = [-.72, .95, .56];

export type Geo = THREE.BufferGeometry;
export type R3 = readonly number[];

// ---- montagem: junta tudo que tem o mesmo material numa malha só ----
export class Build {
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
/** Recomeça a variação do veio: chame antes de montar cada restaurante. */
export const resetGrain = () => { gseed = 0; };
/** uv em unidades do mundo, com o veio da madeira ao longo do eixo dado. */
export function grain(g: Geo, axis: 0 | 1 | 2 = 0, size = 2.2) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), o = (gseed = (gseed + .37) % 1), v: number[] = [0, 0, 0], k: number[] = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    v[0] = p.getX(i); v[1] = p.getY(i); v[2] = p.getZ(i); k[0] = Math.abs(n.getX(i)); k[1] = Math.abs(n.getY(i)); k[2] = Math.abs(n.getZ(i));
    const a = (axis + 1) % 3, b = (axis + 2) % 3;
    uv[i * 2] = v[axis] / size + o; uv[i * 2 + 1] = (k[a] > k[b] ? v[b] : v[a]) / size * 2 + o * .7;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
export const box = (w: number, h: number, d: number, r = .02, axis?: 0 | 1 | 2) => grain(cbox(w, h, d, r), axis ?? (w >= h && w >= d ? 0 : h >= d ? 1 : 2));
/** Plano com uv em unidades do mundo: x0..x1 por y0..y1, de frente para +z. */
export function sheet(x0: number, x1: number, y0: number, y1: number, size: number) {
  const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / size, p.getY(i) / size); return g;
}
export const floorSheet = (x0: number, x1: number, z0: number, z1: number, size: number) => sheet(x0, x1, -z1, -z0, size).rotateX(-PI / 2);

// ---- materiais comuns ----
/** Madeira menos alaranjada que a dos objetos; espelhada, para não ter emenda. Os três tons usam a mesma textura. */
export const wood = (tone: 'claro' | 'mel' | 'escuro') => memo('salon:wood' + tone, () => {
  const m = (x: THREE.Texture) => memo('salon:mir' + x.uuid, () => { const q = x.clone(); q.wrapS = q.wrapT = THREE.MirroredRepeatWrapping; q.needsUpdate = true; return q; });
  const t = memo('salon:woodTex', () => woodTex('salao1', '#d9bd95', '#bb9468', 1, undefined, 3));
  const k = new THREE.MeshStandardMaterial({ map: m(t.map), normalMap: m(t.normalMap), color: { claro: '#ffffff', mel: '#dcc0a4', escuro: '#a07a5e' }[tone], roughness: .62, normalScale: new THREE.Vector2(.4, .4) }); k.userData.tint = true; return k;
});
export const M = {
  glass: () => memo('salon:glass', () => new THREE.MeshStandardMaterial({ color: '#dfeef0', transparent: true, opacity: .07, roughness: .06, metalness: .2, depthWrite: false })),
  bulb: () => memo('salon:bulb', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(1.7) })),
  leaf: () => memo('salon:leaf', () => {
    const m = mat.leaf('#ffffff').clone(); m.vertexColors = true; m.emissive.set('#3d5a2c'); m.emissiveIntensity = .22; m.userData.t = { value: 0 };
    m.onBeforeCompile = s => { s.uniforms.uT = m.userData.t; s.vertexShader = 'attribute float sway;uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position;transformed.x+=sin(uT*1.1+position.x*1.7+position.y*2.)*sway*.035;transformed.z+=cos(uT*.8+position.x*2.3)*sway*.025;'); };
    return m;
  }),
};
/** Luz de janela: multiplica o que está embaixo, então o veio da madeira e as sombras continuam lá. */
export function lightMat(k: number, soft = false) {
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
export function quad(o: R3, a: R3, b: R3, m: THREE.Material) {
  const g = new THREE.BufferGeometry(), p = [o, [o[0] + a[0], o[1] + a[1], o[2] + a[2]], [o[0] + a[0] + b[0], o[1] + a[1] + b[1], o[2] + a[2] + b[2]], [o[0] + b[0], o[1] + b[1], o[2] + b[2]]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat() as number[], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
  const q = new THREE.Mesh(g, m); q.renderOrder = 2; q.userData.noShadow = true;
  // na qualidade leve a mistura já é na cor da tela, então a mesma força estouraria
  q.onBeforeRender = r => { (m as THREE.MeshBasicMaterial).color.copy(m.userData.c).multiplyScalar(r.getRenderTarget() ? 1 : .11); }; return q;
}

// ---- peças comuns ----
/** Pano franzido, de cima (y=0) para baixo. */
export function drape(w: number, h: number, folds: number, scallop = 0, seed = 0) {
  const g = new THREE.PlaneGeometry(w, h, folds * 5, 4).translate(0, -h / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w + .5, k = -p.getY(i) / h, a = x * folds * PI * 2 + Math.sin(k * 2 + x * 5 + seed) * .5; p.setZ(i, Math.sin(a) * (.022 + .016 * k)); p.setX(i, p.getX(i) * (1 - .05 * Math.sin(k * PI))); p.setY(i, p.getY(i) - k * scallop * Math.abs(Math.sin(x * PI * folds / 2)) - k * .01 * Math.sin(a)); }
  g.computeVertexNormals(); return g;
}
/** Tampo redondo com uv plano, para o veio atravessar a mesa. */
export function disk(i: number) {
  const g = coin(.85, .07, .028, 48), p = g.attributes.position; for (let k = 0; k < p.count; k++) g.attributes.uv.setXY(k, i * .3 + p.getX(k) / 3, p.getZ(k) / 1.8 + .5); return g;
}
/** Folha larga curvada; nasce na origem e cai para +z. */
export function blade(L: number, W: number, bend: number, tone: string, n = 6) {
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
export function plant(b: Build, soft: Build, x: number, z: number, s: number, seed: number, n = 15, y = 0, kind = 0, pot = '#cb6b4a') {
  const r = rng(seed);
  b.add(mat.clay(pot), wobble(lathe([[0, 0], [.19, 0], [.2, .015], [.262, .36], [.292, .365], [.3, .38], [.302, .455], [.285, .475], [.258, .46], [.25, .4]], kind ? 16 : 22), .005, 5, seed), [x, y, z], [0, 0, 0], [s, s, s]);
  b.add(mat.paint('#4e3a2b', .95), new THREE.CircleGeometry(.255, 16).rotateX(-PI / 2), [x, y + .428 * s, z], [0, 0, 0], [s, s, s]);
  for (let i = 0; i < n; i++) {
    const k = i / n, a = i * 2.4 + r() * .4, L = (kind ? .5 + r() * .2 : mix(1.15, .62, k) + r() * .18), tone = ['#558b4d', '#679b56', '#4c814a', '#7ca95f'][Math.floor(r() * 4)];
    soft.add(M.leaf(), blade(L, L * (kind ? .2 : .36), kind ? 1.3 + r() * .5 : mix(.45, 1.35, k) + r() * .2, tone, kind ? 4 : 6), [x + Math.sin(a) * .07 * s, y + .4 * s, z + Math.cos(a) * .07 * s], [0, a, 0], [s, s, s]);
  }
}
