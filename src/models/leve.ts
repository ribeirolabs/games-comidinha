import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { memo } from '../core/textures';

/** Peças econômicas e montagem: poucos triângulos, poucas chamadas de desenho e sombra barata. */
type Geo = THREE.BufferGeometry;

/**
 * Caixa chanfrada: 44 triângulos e 24 vértices (a rbox mais simples tem 108 e 324).
 * No chanfro a normal passa de uma face para a outra, então a quina continua parecendo arredondada.
 */
export function cbox(w: number, h: number, d: number, r = .02): Geo {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const H = [w / 2, h / 2, d / 2], P = new Float32Array(72), N = new Float32Array(72), U = new Float32Array(48), I: number[] = [];
  const id = (a: number, s: number, t: number, u: number) => a * 8 + (s > 0 ? 4 : 0) + (t > 0 ? 1 : 0) + (u > 0 ? 2 : 0); // eixo da face e sinais nos três eixos (a, a+1, a+2)
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const t of [-1, 1]) for (const u of [-1, 1]) {
    const i = id(a, s, t, u), b = (a + 1) % 3, c = (a + 2) % 3; P[i * 3 + a] = s * H[a]; P[i * 3 + b] = t * (H[b] - r); P[i * 3 + c] = u * (H[c] - r); N[i * 3 + a] = s;
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; // uv como na caixa do three
    U[i * 2] = .5 + (a === 0 ? -s * z / d : a === 2 ? s * x / w : x / w); U[i * 2 + 1] = .5 + (a === 1 ? -s * z / d : y / h);
  }
  const tri = (i: number, j: number, k: number) => { // convexa e centrada: o lado de fora é o que se afasta da origem
    const e = [0, 1, 2].map(q => P[j * 3 + q] - P[i * 3 + q]), f = [0, 1, 2].map(q => P[k * 3 + q] - P[i * 3 + q]), m = [0, 1, 2].map(q => P[i * 3 + q] + P[j * 3 + q] + P[k * 3 + q]);
    const v = (e[1] * f[2] - e[2] * f[1]) * m[0] + (e[2] * f[0] - e[0] * f[2]) * m[1] + (e[0] * f[1] - e[1] * f[0]) * m[2]; if (v > 0) I.push(i, j, k); else I.push(i, k, j);
  };
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    tri(id(a, s, -1, -1), id(a, s, 1, -1), id(a, s, 1, 1)); tri(id(a, s, -1, -1), id(a, s, 1, 1), id(a, s, -1, 1));
    for (const t of [-1, 1]) { // quina entre as faces a e a+1, ao longo de a+2
      const b = (a + 1) % 3, p = id(a, s, t, -1), q = id(a, s, t, 1), x = id(b, t, -1, s), y = id(b, t, 1, s); tri(p, q, y); tri(p, y, x);
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(id(0, x, y, z), id(1, y, z, x), id(2, z, x, y));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(I); return g;
}
/** Disco de borda arredondada, base em y=0: o mesmo sombreado de `disc`, com metade dos anéis. `lite` = só um chanfro. */
export function coin(r: number, h: number, bevel = .02, seg = 32, lite = false): Geo {
  const b = Math.min(bevel, h / 2, r), q = b * .293, R = lite ? [[0, 0, 0, -1], [r - b, 0, .098, -.995], [r, b, .995, -.098], [r, h - b, .995, .098], [r - b, h, .098, .995], [0, h, 0, 1]] : [[0, 0, 0, -1], [r - b, 0, .098, -.995], [r - q, q, .707, -.707], [r, b, .995, -.098], [r, h - b, .995, .098], [r - q, h - q, .707, .707], [r - b, h, .098, .995], [0, h, 0, 1]];
  const n = R.length, P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [];
  for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); R.forEach((k, j) => { P.push(k[0] * s, k[1], k[0] * c); N.push(k[2] * s, k[3], k[2] * c); U.push(i / seg, j / (n - 1)); }); }
  for (let i = 0; i < seg; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, d = a + n; if (j < n - 2) I.push(d + 1, a + 1, d); if (j) I.push(a, d, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
/** Garante índice e tira os triângulos sem área (centro dos torneados, polos das esferas). */
export function tidy<T extends Geo>(g: T, keep?: (a: number, b: number, c: number) => boolean): T {
  const p = g.attributes.position.array, x = g.index?.array, n = x ? x.length : g.attributes.position.count, o: number[] = [];
  for (let i = 0; i < n; i += 3) {
    const a = x ? x[i] : i, b = x ? x[i + 1] : i + 1, c = x ? x[i + 2] : i + 2, A = a * 3, B = b * 3, C = c * 3;
    const ex = p[B] - p[A], ey = p[B + 1] - p[A + 1], ez = p[B + 2] - p[A + 2], fx = p[C] - p[A], fy = p[C + 1] - p[A + 1], fz = p[C + 2] - p[A + 2];
    const X = ey * fz - ez * fy, Y = ez * fx - ex * fz, Z = ex * fy - ey * fx, m = Math.max(ex * ex + ey * ey + ez * ez, fx * fx + fy * fy + fz * fz);
    if (X * X + Y * Y + Z * Z > m * m * 2e-8 && (!keep || keep(a, b, c))) o.push(a, b, c);
  }
  g.setIndex(o); return g;
}

// ---- sombra ----
const casterMat = () => memo('leve:sombra', () => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
/**
 * Malha que só existe na sombra: junta numa chamada tudo que projeta, seja qual for o material.
 * Na imagem ela não desenha nada (faixa vazia); a faixa inteira só abre enquanto o mapa de sombra é feito.
 */
export function shadowOnly<T extends THREE.Mesh>(o: T): T {
  const g = o.geometry; o.material = casterMat(); o.castShadow = true; o.receiveShadow = false; o.userData.noShadow = o.userData.sombra = true; g.setDrawRange(0, -1);
  o.onBeforeShadow = () => { g.setDrawRange(0, Infinity); }; o.onAfterShadow = () => { g.setDrawRange(0, -1); }; return o;
}
/** Só o necessário para a sombra: posição (e pesos, se tiver esqueleto). */
export function shadowGeo(g: Geo): Geo { const q = new THREE.BufferGeometry(); for (const k of ['position', 'skinIndex', 'skinWeight']) if (g.attributes[k]) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); return q; }
export const casterOf = (l: Geo[]) => shadowOnly(new THREE.Mesh(mergeGeometries(l)!));

/** Junta malhas paradas de mesmo material (sombras de contato, manchas de luz) numa só, no lugar da primeira. */
export function fuse(l: THREE.Mesh[]): THREE.Mesh {
  const g = mergeGeometries(l.map(o => { o.updateMatrix(); return o.geometry.clone().applyMatrix4(o.matrix); }))!, m = new THREE.Mesh(g, l[0].material);
  m.renderOrder = l[0].renderOrder; m.onBeforeRender = l[0].onBeforeRender; Object.assign(m.userData, l[0].userData, { shared: undefined }); return m;
}
/** Marca como compartilhada (o dispose do jogo não solta) e trava as matrizes que não mudam. */
export function freeze<T extends THREE.Object3D>(o: T, root = true): T {
  o.traverse(n => { const m = n as THREE.Mesh; if (m.isMesh) m.geometry.userData.shared = true; if (!root && n === o) return; if (n !== o) { n.updateMatrix(); n.matrixAutoUpdate = false; } }); return o;
}
/** Guarda o modelo pronto e devolve cópias que dividem geometria e material. */
export function cached(key: string, build: () => THREE.Group): THREE.Group {
  const src = memo('leve:' + key, () => freeze(build())), c = src.clone();
  c.traverse(o => { if (o.userData.sombra) shadowOnly(o as THREE.Mesh); }); return c;
}
/** Normais suaves, sem a emenda de uv aparecendo. Igual à smoothNormals, mas com chave numérica: bem mais rápida (peças de até ±6 unidades). */
export function weldNormals(g: Geo) {
  g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, a = p.array, b = n.array as Float32Array, first = new Map<number, number>(), next = new Int32Array(p.count).fill(-1), q = (v: number) => Math.round(v * 1e4) + 65536;
  for (let i = 0; i < p.count; i++) { const k = (q(a[i * 3]) * 131072 + q(a[i * 3 + 1])) * 131072 + q(a[i * 3 + 2]), f = first.get(k); if (f !== undefined) next[i] = f; first.set(k, i); }
  for (const h of first.values()) if (next[h] >= 0) {
    let x = 0, y = 0, z = 0; for (let i = h; i >= 0; i = next[i]) { x += b[i * 3]; y += b[i * 3 + 1]; z += b[i * 3 + 2]; }
    const l = 1 / (Math.hypot(x, y, z) || 1); for (let i = h; i >= 0; i = next[i]) { b[i * 3] = x * l; b[i * 3 + 1] = y * l; b[i * 3 + 2] = z * l; }
  }
}
