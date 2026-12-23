import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from '../core/materials';
import { ball, paint, wobble } from '../core/shapes';
import { bumps, drawTex, memo } from '../core/textures';
import { clamp, group, mesh, mix, noise3, PI, rng, smooth, smoothstep } from '../core/util';
import { makeFood, makeRawEgg } from './foods';
import type { CutParts, Food } from './types';

/**
 * Preparo: legumes que abrem em pedaços e o ovo que quebra na frigideira.
 * Os legumes são fatiados a partir da própria malha de foods.ts: por fora ficam sempre iguais aos inteiros.
 */
type Geo = THREE.BufferGeometry;
type V3 = [number, number, number];
export type VegId = 'tomato' | 'carrot' | 'broccoli';

// ---- fatiador ----
const ATTR = ['position', 'normal', 'uv', 'color'] as const, SIZE = [3, 3, 2, 3], STEP = 11;
interface Slab { g: Geo | null; lo: V3[]; hi: V3[] }
/** Recorta a malha entre x=a e x=b. Devolve também o contorno que ficou aberto em cada lado. */
function slab(g: Geo, a: number, b: number): Slab {
  const at = ATTR.map(k => g.attributes[k]), n = g.index ? g.index.count : at[0].count, out: number[] = [], lo: V3[] = [], hi: V3[] = [];
  const vert = (i: number) => { const v: number[] = []; at.forEach((t, k) => { for (let c = 0; c < SIZE[k]; c++) v.push(t ? t.getComponent(i, c) : 1); }); return v; };
  const clip = (P: number[][], x: number, s: number, edge: V3[]) => {
    const R: number[][] = [];
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], dp = (p[0] - x) * s, dq = (q[0] - x) * s; if (dp >= 0) R.push(p);
      if (dp >= 0 !== dq >= 0) { const k = dp / (dp - dq), m = p.map((v, j) => mix(v, q[j], k)); m[0] = x; R.push(m); edge.push([m[0], m[1], m[2]]); }
    }); return R;
  };
  for (let t = 0; t < n; t += 3) {
    let P = [0, 1, 2].map(k => vert(g.index ? g.index.getX(t + k) : t + k));
    P = clip(P, a, 1, lo); if (P.length > 2) P = clip(P, b, -1, hi);
    for (let k = 2; k < P.length; k++) out.push(...P[0], ...P[k - 1], ...P[k]);
  }
  if (!out.length) return { g: null, lo, hi };
  const r = new THREE.BufferGeometry(), c = out.length / STEP; let o = 0;
  ATTR.forEach((k, j) => { const d = new Float32Array(c * SIZE[j]); for (let i = 0; i < c; i++) for (let e = 0; e < SIZE[j]; e++) d[i * SIZE[j] + e] = out[i * STEP + o + e]; r.setAttribute(k, new THREE.BufferAttribute(d, SIZE[j])); o += SIZE[j]; });
  return { g: mergeVertices(r, 1e-4), lo, hi };
}
/** Tampa plana do corte. s = lado para onde olha (+1 ou -1 em x). uv: borda = círculo cheio da textura. */
function cap(edge: V3[], s: number, rings = [0, 1], color?: (r: number, y: number, z: number, o: THREE.Color) => void, off = 0): Geo {
  let y0 = 9, y1 = -9, z0 = 9, z1 = -9; for (const [, y, z] of edge) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, x = edge[0][0] + off * s, all = edge.map(p => ({ p, a: Math.atan2(p[1] - cy, p[2] - cz) })).sort((a, b) => a.a - b.a);
  const e = all.filter((q, i) => !i || q.a - all[i - 1].a > 1e-3), n = e.length, p: number[] = [], u: number[] = [], c: number[] = [], ix: number[] = [], k = new THREE.Color('#fff');
  for (const r of rings) for (const q of e) {
    const y = cy + (q.p[1] - cy) * r, z = cz + (q.p[2] - cz) * r; p.push(x, y, z); u.push(.5 + Math.cos(q.a) * r * .5, .5 + Math.sin(q.a) * r * .5); color?.(r, y, z, k); c.push(k.r, k.g, k.b);
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + (i + 1) % n, A = a + n, B = b + n;
    if (rings[j] > 0) { if (s > 0) ix.push(a, b, B); else ix.push(a, B, b); } if (s > 0) ix.push(a, B, A); else ix.push(a, A, B);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 ? 0 : s), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g;
}
const measure = (e: V3[]) => ({ top: Math.max(...e.map(p => p[1])), half: Math.max(...e.map(p => Math.abs(p[2]))) });

// ---- montagem dos pedaços ----
type Look = 'body' | 'extra' | 'cap';
/** Um pedaço que se move junto. `piece` diz atrás de qual corte ele anda. */
interface Unit {
  piece: number; g: Partial<Record<Look, Geo>>; at: V3;
  /** servido: centro no prato (x, z), para onde olha o miolo, giro em volta dele e calço */
  x: number; z: number; face: V3; side: number; spin?: number; lift?: number;
  /** para onde escorrega quando o corte da esquerda ou da direita abre */
  loose?: V3; looseCut?: number;
  to?: V3; q?: THREE.Quaternion;
}
interface Plan { cuts: number[]; size: { top: number; half: number }[]; units: Unit[] }
/** Centraliza cada pedaço no próprio meio e acha a altura em que ele encosta no prato. */
function settle(units: Unit[]) {
  const b = new THREE.Box3(), v = new THREE.Vector3(), a = new THREE.Vector3(), r = new THREE.Quaternion();
  for (const u of units) {
    const gs = Object.values(u.g); b.makeEmpty(); for (const g of gs) { g.computeBoundingBox(); b.union(g.boundingBox!); }
    b.getCenter(v); u.at = [v.x, v.y, v.z]; for (const g of gs) { g.translate(-v.x, -v.y, -v.z); g.userData.shared = true; g.computeBoundingSphere(); }
    u.q = new THREE.Quaternion().setFromUnitVectors(a.set(u.side, 0, 0), new THREE.Vector3(...u.face).normalize()); u.q.multiply(r.setFromAxisAngle(a.set(1, 0, 0), u.spin ?? 0));
    let low = 9; for (const g of gs) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) low = Math.min(low, v.fromBufferAttribute(p, i).applyQuaternion(u.q).y); }
    u.to = [u.x, -low + (u.lift ?? 0), u.z];
  }
}
function assemble(id: VegId, plan: Plan, look: Record<Look, THREE.Material>): Food {
  const obj = new THREE.Group(), P = plan.units, n = P.length, N = plan.cuts.length, gaps = plan.cuts.map(() => 0), offs = [...gaps, 0], one = new THREE.Quaternion(); let sv = 0;
  const gs = P.map(u => { const g = group(...(Object.keys(u.g) as Look[]).map(k => mesh(u.g[k]!, look[k]))); obj.add(g); return g; });
  const apply = () => {
    let x = 0; for (let i = 0; i < N; i++) x -= gaps[i] / 2; for (let i = 0; i <= N; i++) { offs[i] = x; x += gaps[i] ?? 0; }
    for (let i = 0; i < n; i++) {
      const u = P[i], o = gs[i].position, k = smooth(clamp(sv * 1.5 - i / n * .5, 0, 1)), l = u.loose ? smooth(clamp(gaps[u.looseCut ?? 0] / .13, 0, 1)) : 0;
      o.set(u.at[0] + offs[u.piece], u.at[1], u.at[2]); if (u.loose) { o.x += u.loose[0] * l; o.y += u.loose[1] * l; o.z += u.loose[2] * l; }
      o.set(mix(o.x, u.to![0], k), mix(o.y, u.to![1], k) + Math.sin(k * PI) * .3, mix(o.z, u.to![2], k)); gs[i].quaternion.slerpQuaternions(one, u.q!, k);
    }
  };
  apply();
  const cut: CutParts = {
    cuts: [...plan.cuts],
    setGaps(g) { for (let i = 0; i < N; i++) gaps[i] = g[i] ?? 0; apply(); },
    cutX: i => plan.cuts[i] + offs[i] + gaps[i] / 2,
    cutSize: i => ({ ...plan.size[i] }),
    serve(k) { sv = clamp(k, 0, 1); apply(); },
  };
  return { obj, id, done: 1, setDone() { /* legume não muda no fogo */ }, cut };
}
const parts = (id: VegId) => makeFood(id).obj.children as THREE.Mesh[];

// ---- tomate ----
/** Corte do tomate: casca, polpa, gomos com gelatina e sementes. */
const tomatoTex = () => drawTex('prep:tomate', 512, 512, (g, w) => {
  const r = rng(9), R = w / 2; g.fillStyle = '#c12d18'; g.fillRect(0, 0, w, w); g.translate(R, R); g.scale(R, R);
  const f = g.createRadialGradient(0, 0, .1, 0, 0, .96); f.addColorStop(0, '#ef8f6e'); f.addColorStop(.45, '#e86f50'); f.addColorStop(.85, '#dd4b30'); f.addColorStop(1, '#d23a22');
  g.fillStyle = f; g.beginPath(); g.arc(0, 0, .955, 0, 7); g.fill();
  // fibras claras saindo do centro
  for (let i = 0; i < 90; i++) { const a = r() * 7, k = .1 + r() * .5; g.strokeStyle = `rgba(255,214,190,${.1 + r() * .16})`; g.lineWidth = .008 + r() * .012; g.beginPath(); g.moveTo(Math.cos(a) * k, Math.sin(a) * k); g.lineTo(Math.cos(a + .05) * (k + .3), Math.sin(a + .05) * (k + .3)); g.stroke(); }
  const L = 5; let a0 = .35;
  for (let i = 0; i < L; i++) {
    const wd = 2 * PI / L * (.9 + (i % 2) * .22 - (i === 4 ? .1 : 0)), a = a0 + .14, b = a0 + wd - .14; a0 += wd; const I = .3, O = .76, m = (a + b) / 2;
    const path = (k: number) => { const q = k / .5, p = (t: number, d: number) => [Math.cos(t) * d, Math.sin(t) * d] as const; g.beginPath(); g.moveTo(...p(m, I + k)); g.quadraticCurveTo(...p(a + q * .5, I + .02 + k), ...p(a + q, (I + O) / 2 + .05)); g.quadraticCurveTo(...p(a + q * .5, O - k), ...p(m - (b - a) * .22, O - k)); g.quadraticCurveTo(...p(m, O + .025 - k), ...p(m + (b - a) * .22, O - k)); g.quadraticCurveTo(...p(b - q * .5, O - k), ...p(b - q, (I + O) / 2 + .05)); g.quadraticCurveTo(...p(b - q * .5, I + .02 + k), ...p(m, I + k)); };
    path(-.012); g.fillStyle = '#f7b596'; g.fill(); path(.012); const G = g.createRadialGradient(0, 0, I, 0, 0, O); G.addColorStop(0, '#e8803a'); G.addColorStop(.5, '#dc5626'); G.addColorStop(1, '#c93a1c'); g.fillStyle = G; g.fill();
    // sementes em gota, apontando para o centro
    for (const [n, d] of [[3, .47], [4, .63]]) for (let j = 0; j < n; j++) {
      const t = mix(a + .17, b - .17, (j + .5) / n) + (r() - .5) * .05, k = d + (r() - .5) * .05; g.save(); g.translate(Math.cos(t) * k, Math.sin(t) * k); g.rotate(t + (r() - .5) * .7);
      g.fillStyle = 'rgba(240,160,70,.75)'; g.beginPath(); g.ellipse(0, 0, .072, .05, 0, 0, 7); g.fill();
      g.fillStyle = '#f6dc9a'; g.beginPath(); g.ellipse(.004, 0, .046, .028, 0, 0, 7); g.fill(); g.fillStyle = '#fff3cd'; g.beginPath(); g.ellipse(.012, -.006, .022, .011, 0, 0, 7); g.fill(); g.restore();
    }
  }
});
function tomatoPlan(): Plan {
  const [body, cal] = parts('tomato'), cuts = [-.29, -.165, -.04], e = [-9, ...cuts, 9], size: Plan['size'] = [], units: Unit[] = [];
  // três rodelas e uma metade com o cabinho
  const pose = [
    { x: .36, z: .28, face: [.15, 1, .3], side: 1, lift: .0 }, { x: .07, z: .36, face: [-.12, 1, .3], side: 1, lift: .03 }, { x: -.31, z: .22, face: [-.2, 1, .3], side: 1, lift: .06 }, { x: .08, z: -.3, face: [-.1, .62, .8], side: -1, spin: 0 },
  ] as const;
  for (let i = 0; i < 4; i++) {
    const s = slab(body.geometry, e[i], e[i + 1]), c = slab(cal.geometry, e[i], e[i + 1]).g, k: Geo[] = []; if (i) k.push(cap(s.lo, -1)); if (i < 3) { k.push(cap(s.hi, 1)); size.push(measure(s.hi)); }
    units.push({ piece: i, g: { body: s.g!, cap: mergeGeometries(k), ...(c ? { extra: c } : {}) }, at: [0, 0, 0], ...pose[i], face: [...pose[i].face] });
  }
  settle(units); return { cuts, size, units };
}

// ---- cenoura ----
/** Corte da cenoura: casca, polpa, anel claro e miolo em raios. */
const carrotTex = () => drawTex('prep:cenoura', 256, 256, (g, w) => {
  const r = rng(5), R = w / 2; g.fillStyle = '#d96c1b'; g.fillRect(0, 0, w, w); g.translate(R, R); g.scale(R, R);
  const f = g.createRadialGradient(0, 0, .4, 0, 0, .95); f.addColorStop(0, '#f59b3d'); f.addColorStop(.7, '#f08a2c'); f.addColorStop(1, '#e2761d'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, .94, 0, 7); g.fill();
  for (let i = 0; i < 70; i++) { const a = i / 70 * 2 * PI + r() * .05, k = .55 + r() * .12; g.strokeStyle = `rgba(255,206,130,${.18 + r() * .25})`; g.lineWidth = .014; g.beginPath(); g.moveTo(Math.cos(a) * k, Math.sin(a) * k); g.lineTo(Math.cos(a) * .9, Math.sin(a) * .9); g.stroke(); }
  // miolo de borda ondulada
  const star = (k: number, c: string) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 80; i++) { const a = i / 80 * 2 * PI, q = k * (1 + .035 * Math.cos(a * 9) + .03 * Math.sin(a * 4 + 1)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); };
  star(.56, '#ffd083'); star(.49, '#f6a94a'); star(.4, '#f9b95f');
  for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * PI; g.strokeStyle = 'rgba(255,226,160,.7)'; g.lineWidth = .022; g.beginPath(); g.moveTo(Math.cos(a) * .1, Math.sin(a) * .1); g.lineTo(Math.cos(a) * .42, Math.sin(a) * .42); g.stroke(); }
  star(.12, '#ffdd97');
});
function carrotPlan(): Plan {
  const [body, fol] = parts('carrot'), cuts = [-.36, -.15, .06], e = [-9, ...cuts, 9], size: Plan['size'] = [], units: Unit[] = [];
  const pose = [
    { x: -.4, z: .24, face: [.5, .35, .8], side: 1 }, { x: -.08, z: .3, face: [-.1, 1, .35], side: 1 }, { x: .27, z: .27, face: [.12, 1, .35], side: 1 }, { x: .02, z: -.15, face: [-.8, .25, .6], side: -1 },
  ] as const;
  for (let i = 0; i < 4; i++) {
    const s = slab(body.geometry, e[i], e[i + 1]), k: Geo[] = []; if (i) k.push(cap(s.lo, -1)); if (i < 3) { k.push(cap(s.hi, 1)); size.push(measure(s.hi)); }
    units.push({ piece: i, g: { body: s.g!, cap: mergeGeometries(k), ...(i === 3 ? { extra: fol.geometry.clone() } : {}) }, at: [0, 0, 0], ...pose[i], face: [...pose[i].face] });
  }
  settle(units); return { cuts, size, units };
}

// ---- brócolis ----
/** Separa uma malha juntada nas peças soltas que a formam. */
function islands(g: Geo): Geo[] {
  const p = g.attributes.position, up = Array.from({ length: p.count }, (_, i) => i), find = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map<string, number>(), ix = g.index!;
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 1e4)).join(), s = seen.get(k); if (s === undefined) seen.set(k, i); else up[find(i)] = find(s); }
  for (let i = 0; i < ix.count; i += 3) { up[find(ix.getX(i + 1))] = find(ix.getX(i)); up[find(ix.getX(i + 2))] = find(ix.getX(i)); }
  const m = new Map<number, number[]>(); for (let i = 0; i < ix.count; i += 3) { const k = find(ix.getX(i)); if (!m.has(k)) m.set(k, []); m.get(k)!.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); }
  return [...m.values()].map(l => { const h = new THREE.BufferGeometry(); for (const k of ATTR) h.setAttribute(k, g.attributes[k]); h.setIndex(l); const o = h.toNonIndexed(); return mergeVertices(o, 1e-5); });
}
/** Deita o brócolis: cabo em +x, com o talo caindo até encostar na tábua. */
const DROP = .3, X0 = -.3, X1 = .47, LIE = .39;
function lay(g: Geo): Geo {
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = -(p.getY(i) - .47), y = p.getZ(i) + LIE, z = -p.getX(i), k = clamp((x - X0) / (X1 - X0), 0, 1), nx = -n.getY(i), ny = n.getZ(i), nz = -n.getX(i), d = DROP * 6 * k * (1 - k) / (X1 - X0), l = 1 / Math.hypot(nx + d * ny, ny, nz);
    p.setXYZ(i, x, y - DROP * smooth(k), z); n.setXYZ(i, (nx + d * ny) * l, ny * l, nz * l);
  }
  return g;
}
function broccoliPlan(): Plan {
  const kids = parts('broccoli'), base = kids.find(m => !(m as THREE.InstancedMesh).isInstancedMesh)!, buds = kids.find(m => (m as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh;
  // copas são as bolas lá no alto; o resto é talo
  const all = islands(base.geometry).map(g => { g.computeBoundingBox(); const b = g.boundingBox!, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); return { g, c, r: s.x / 2, top: b.min.y > .3, trunk: b.min.y < .05 }; });
  const heads = all.filter(a => a.top), stems = all.filter(a => !a.top), near = (x: number, y: number, z: number) => { let k = 0, d = 9; heads.forEach((h, i) => { const q = ((x - h.c.x) ** 2 + (y - h.c.y) ** 2 + (z - h.c.z) ** 2) / h.r ** 2; if (q < d) { d = q; k = i; } }); return k; };
  const G: Geo[][] = heads.map(h => [lay(h.g.clone())]), cuts = [.09, .22, .345], e = [-9, ...cuts, 9], cutEdge: V3[][] = [[], [], []], body: Geo[][] = [[], [], []], face: Geo[][] = [[], [], []], hf: Geo[][] = heads.map(() => []);
  // botõezinhos: os que já existem, mais alguns onde as copas se escondiam umas atrás das outras
  // (só a meia bolinha de fora: a de dentro nunca aparece)
  const dome = new THREE.SphereGeometry(1.14, 5, 2, 0, 2 * PI, 0, 1.75), M = new THREE.Matrix4(), c = new THREE.Color(), bud = (m: THREE.Matrix4, col: THREE.Color) => { const g = dome.clone(); g.applyMatrix4(m); return paint(g, (_x, _y, _z, _n, o) => { o.copy(col); }); };
  const v = new THREE.Vector3();
  for (let i = 0; i < buds.count; i++) { buds.getMatrixAt(i, M); buds.getColorAt(i, c); v.setFromMatrixPosition(M); G[near(v.x, v.y, v.z)].push(lay(bud(M, c))); }
  const r = rng(3), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), s = new THREE.Vector3(), a1 = new THREE.Color('#3f7a33'), a2 = new THREE.Color('#6fa548');
  heads.forEach((h, k) => {
    const R = h.r / .93, n = Math.round(1500 * R * R); for (let i = 0; i < n; i++) {
      const y = 1 - (i + .5) / n * 1.3, w = Math.sqrt(1 - y * y), t = i * PI * (3 - Math.sqrt(5)); v.set(w * Math.cos(t), y, w * Math.sin(t)); const x = h.c.x + v.x * R, Y = h.c.y + v.y * R * .88, z = h.c.z + v.z * R;
      if (!heads.some((o, j) => j !== k && ((x - o.c.x) ** 2 + ((Y - o.c.y) / .88) ** 2 + (z - o.c.z) ** 2) < (o.r / .93 * .93) ** 2)) continue;
      q.setFromUnitVectors(up, v); const S = .026 + r() * .008; M.compose(v.set(x, Y, z), q, s.set(S, S, S)); G[k].push(lay(bud(M, c.copy(a1).lerp(a2, clamp(.25 + y * .4 + (r() - .5) * .7, 0, 1)))));
    }
  });
  const pale = new THREE.Color('#eef0c4'), mid = new THREE.Color('#d3df9c'), rim = new THREE.Color('#8fb05c'), tone = (k: number, y: number, z: number, o: THREE.Color) => { o.copy(pale).lerp(mid, smoothstep(.2, .72, k) * .8 + (noise3(y * 60, z * 60) - .5) * .25).lerp(rim, smoothstep(.86, .97, k)); };
  stems.forEach((st, j) => {
    const g = lay(st.g.clone()), t = st.g.attributes.position; let hi = -9, own = 0; // cada galho pertence à copa que segura
    if (!st.trunk) { for (let i = 0; i < t.count; i++) if (t.getY(i) > hi) { hi = t.getY(i); v.fromBufferAttribute(t, i); } own = near(v.x, v.y, v.z); } else own = near(0, .7, 0);
    for (let i = 0; i < 4; i++) {
      const k = slab(g, e[i], e[i + 1]); if (!k.g) continue; (i ? body[i - 1] : G[own]).push(k.g); const o = st.trunk ? 0 : -.0015 * j;
      const to = i ? face[i - 1] : hf[own]; if (k.lo.length > 5) to.push(cap(k.lo, -1, [0, .7, .9, 1], tone, o)); if (k.hi.length > 5) { to.push(cap(k.hi, 1, [0, .7, .9, 1], tone, o)); cutEdge[i].push(...k.hi); }
    }
  });
  // servido: buquê de arvorezinhas em pé, rodelas de talo na frente
  const units: Unit[] = heads.map((h, i) => { const a = Math.atan2(h.c.z, h.c.x), mid = Math.hypot(h.c.x, h.c.z) < .1;
    const X = mid ? 0 : Math.cos(a) * .34, Z = (mid ? -.1 : Math.sin(a) * .32 - .12);
    return { piece: 0, g: { body: mergeGeometries([...G[i], ...hf[i]].map(flat)) }, at: [0, 0, 0], x: X, z: Z, side: -1, face: [X * .7, 1, Z * .7 + .1], lift: mid ? .16 : 0, loose: mid ? [-.02, 0, 0] : [0, h.c.z * .1, -h.c.x * .3], looseCut: 0 } as Unit; });
  const coin = [[0, -.1, 0], [-.2, .5, -.15], [.2, .5, .15]]; // a primeira, com os galhos para cima, segura a copa do meio
  for (let i = 0; i < 3; i++) units.push({ piece: i + 1, g: { body: mergeGeometries([...body[i], ...face[i]].map(flat)) }, at: [0, 0, 0], x: coin[i][0], z: coin[i][1], side: i ? 1 : -1, face: [coin[i][2], 1, i ? .45 : .1], looseCut: i });
  for (const u of units.slice(-3)) { u.g.body!.computeBoundingBox(); u.loose = [0, -Math.max(0, u.g.body!.boundingBox!.min.y), 0]; }
  settle(units); const size = cutEdge.map(measure); return { cuts, size, units };
}
/** Mesma cara de atributos em todas, para juntar. */
const flat = (g: Geo) => { for (const k of Object.keys(g.attributes)) if (!(ATTR as readonly string[]).includes(k)) g.deleteAttribute(k); return g; };

/** Legume que se corta: por fora é o de foods.ts, por dentro tem miolo. 3 cortes. */
export function makeCutVeg(id: VegId): Food {
  const plan = memo('prep:' + id, { tomato: tomatoPlan, carrot: carrotPlan, broccoli: broccoliPlan }[id]), src = memo('prep:mat' + id, () => parts(id).map(m => m.material as THREE.Material));
  const inside = memo('prep:miolo' + id, () => {
    if (id === 'broccoli') return src[0]; const map = id === 'tomato' ? tomatoTex() : carrotTex(), wet = id === 'tomato';
    return new THREE.MeshPhysicalMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: wet ? .3 : .28, roughness: wet ? .34 : .55, clearcoat: wet ? .45 : .12, clearcoatRoughness: .3, normalMap: bumps.soft(), normalScale: new THREE.Vector2(.18, .18) });
  });
  return assemble(id, plan, { body: src[0], extra: src[1], cap: inside });
}

// ---- ovo quebrando ----
/** Valores de k (0..1) para os sons: batidinhas na borda, casca abrindo, ovo caindo na frigideira. */
export const EGG_CUES: { knock: number[]; open: number; plop: number } = { knock: [.2, .33], open: .53, plop: .68 };
const ER = .268, EH = .35;
/** Superfície da casca, com o centro do ovo na origem. a: 0 = ponta de baixo, PI = de cima. v: volta (0..1). */
const shell = (a: number, v: number, d = 0): V3 => { const c = -Math.cos(a), r = Math.max(1e-4, Math.sin(a) * ER * (1 - .13 * c) - d * Math.sin(a)), t = v * 2 * PI; return [r * Math.sin(t), c * (EH - d), r * Math.cos(t)]; };
const TEETH = [0, .55, -.35, .7, -.7, .25, -.5, .85, -.15, .4, -.8, .5, -.3];
/** Linha da rachadura: zigue-zague irregular em volta do meio. */
const crackAt = (v: number) => { const n = TEETH.length, x = (v - Math.floor(v)) * n, i = Math.floor(x); return PI / 2 + .02 + mix(TEETH[i], TEETH[(i + 1) % n], x - i) * .19; };
function shellGeo(top: boolean, inner: boolean): Geo {
  const W = TEETH.length * 3, H = inner ? 6 : 9, p: number[] = [], u: number[] = [], ix: number[] = [], pole = top ? PI : 0, th = .016;
  const put = (a: number, v: number, d: number) => { p.push(...shell(a, v, d)); u.push(v, a / PI); };
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) put(mix(pole, crackAt(i / W), Math.sin(j / H * PI / 2) * .35 + j / H * .65), i / W, inner ? th : 0);
  const quad = (a: number, b: number, f: boolean) => { for (let i = 0; i < W; i++) { const q = [a + i, b + i, a + i + 1, b + i + 1]; if (f) ix.push(q[0], q[2], q[1], q[1], q[2], q[3]); else ix.push(q[0], q[1], q[2], q[1], q[3], q[2]); } };
  for (let j = 0; j < H; j++) quad(j * (W + 1), (j + 1) * (W + 1), top === inner);
  if (inner) { const o = p.length / 3; for (const d of [th, 0]) for (let i = 0; i <= W; i++) put(crackAt(i / W), i / W, d); quad(o, o + W + 1, top); } // espessura da casca
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal; if (!inner) for (let i = 0; i < n.count; i++) { const v = i % (W + 1) / W, a = Math.acos(clamp(-p[i * 3 + 1] / EH, -1, 1)), e = .01, A = shell(Math.min(PI, a + e), v), B = shell(Math.max(0, a - e), v), dy = A[1] - B[1], dr = Math.hypot(A[0], A[2]) - Math.hypot(B[0], B[2]), l = Math.hypot(dy, dr) || 1; n.setXYZ(i, Math.sin(v * 2 * PI) * dy / l, -dr / l, Math.cos(v * 2 * PI) * dy / l); }
  g.userData.shared = true; return g;
}
/** Risco escuro sobre a casca, de v0 a v1, com galhinhos. */
function crackGeo(v0: number, v1: number, w: number, twigs: number, seed: number): Geo {
  const p: number[] = [], ix: number[] = [], r = rng(seed), line = (f: (t: number) => [number, number], n: number, w0: number, both: boolean) => {
    const o = p.length / 3; for (let i = 0; i <= n; i++) { const t = i / n, [a, v] = f(t), [a2, v2] = f(t + .01), [a1, v1] = f(t - .01), A = shell(a2, v2, -.0035), B = shell(a1, v1, -.0035), P = shell(a, v, -.0035), N = new THREE.Vector3(...P).normalize(), S = new THREE.Vector3(A[0] - B[0], A[1] - B[1], A[2] - B[2]).cross(N).normalize(), k = w0 * (both ? Math.min(1, Math.min(t, 1 - t) * 7 + .15) : 1 - t * .9); p.push(P[0] + S.x * k, P[1] + S.y * k, P[2] + S.z * k, P[0] - S.x * k, P[1] - S.y * k, P[2] - S.z * k); }
    for (let i = 0; i < n; i++) { const a = o + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  };
  const D = v1 - v0, n = Math.round(D * TEETH.length * 4); line(t => [crackAt(v0 + t * D), v0 + t * D], n, w, D < .99);
  for (let i = 0; i < twigs; i++) { const v = v0 + (i + .3 + r() * .5) / twigs * D, s = i % 2 ? 1 : -1, L = .2 + r() * .22, k = (r() - .5) * .05; line(t => [crackAt(v) + s * L * t, v + k * t + .012 * Math.sin(t * 7)], 5, w * .75, false); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.userData.shared = true; return g;
}
const seg = (k: number, a: number, b: number) => clamp((k - a) / (b - a), 0, 1);

/**
 * Quebra do ovo inteira, k de 0 a 1 (~2,2 s). Origem no centro do fundo interno da frigideira.
 * Começa como makeRawEgg() com a base em (0, 1.4, 0); termina como makeFood('egg', 0).
 */
export function makeEggBreak(): { obj: THREE.Group; setTime(k: number): void } {
  const casca = (makeRawEgg().children[0] as THREE.Mesh).material as THREE.Material, dentro = memo('prep:cascaDentro', () => { const m = mat.paint('#fbf1e2').clone(); m.side = THREE.DoubleSide; return m; }), solta = memo('prep:claraSolta', () => new THREE.MeshPhysicalMaterial({ color: '#f7f5df', roughness: .14, clearcoat: .6, transparent: true, opacity: .26, depthWrite: false })), risco = memo('prep:risco', () => new THREE.MeshStandardMaterial({ color: '#4e2c1c', roughness: .9, side: THREE.DoubleSide }));
  const G = memo('prep:ovo', () => {
    const drop = wobble(ball(.29, 22, 14), .012, 3); drop.userData.shared = true;
    return { h: [false, true].map(t => [shellGeo(t, false), shellGeo(t, true)]), a: crackGeo(-.07, .13, .012, 2, 3), b: crackGeo(0, 1, .019, 9, 8), drop };
  });
  const obj = new THREE.Group(), egg = new THREE.Group(), half = G.h.map(([a, b]) => group(mesh(a, casca), mesh(b, dentro))), c1 = mesh(G.a, risco), c2 = mesh(G.b, risco); c1.castShadow = c2.castShadow = false;
  egg.add(...half, c1, c2); obj.add(egg);
  // altura do centro do ovo apoiado, com a mesma inclinação de makeRawEgg
  egg.rotation.set(.08, 0, -.16); egg.updateMatrix(); let low = 9; const v = new THREE.Vector3(); for (const [g] of G.h) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) low = Math.min(low, v.fromBufferAttribute(p, i).applyMatrix4(egg.matrix).y); }
  const Y0 = 1.4 - low, sx = EH * .16;
  const frito = makeFood('egg', 0), clara = frito.obj.children[0] as THREE.Mesh, gema = frito.obj.children[1] as THREE.Mesh, gx = gema.position.x, gy = gema.position.y, gz = gema.position.z;
  const gota = mesh(G.drop, solta); gota.renderOrder = 2; obj.add(frito.obj, gota);
  const BX = -1.06, BY = .3 + ER + .015, BZ = .18, CY = 1.0, [K1, K2] = EGG_CUES.knock, OP = EGG_CUES.open, PL = EGG_CUES.plop;
  function setTime(k: number) {
    k = clamp(k, 0, 1);
    // caminho: borda, toc, toc, centro
    const go = smooth(seg(k, 0, .15)), back = smooth(seg(k, K2 + .035, OP - .06)), lie = smooth(seg(k, .02, .15));
    let y = mix(Y0, BY + .42, go), x = mix(sx, BX, go), z = BZ * go, rz = mix(-.16, -PI / 2, lie);
    if (k > .15) { const u = seg(k, .15, K1); y = BY + .42 * (1 - u * u); }
    if (k > K1) { const u = seg(k, K1, K2); y = BY + .3 * Math.sin(PI * Math.pow(u, .8)); }
    if (k > K2) { y = mix(BY + .06 * Math.sin(PI * seg(k, K2, K2 + .035)), CY, back) + Math.sin(back * PI) * .16; x = mix(BX, 0, back); z = mix(BZ, 0, back); }
    // tremidinha antes de abrir
    const sh = seg(k, OP - .06, OP), op = seg(k, OP, OP + .1), wob = Math.sin(sh * PI * 6) * .05 * (1 - op) * (sh > 0 ? 1 : 0), hit = Math.max(0, 1 - Math.abs(k - K1) / .02) + Math.max(0, 1 - Math.abs(k - K2) / .02);
    egg.position.set(x, y, z); egg.rotation.set(mix(.08, 0, lie), 0, rz + wob); egg.scale.set(1 - hit * .05, 1 + hit * .03, 1 + hit * .03);
    c1.visible = k >= K1 && k < K2; c2.visible = k >= K2 && k < OP + .012;
    // metades: abrem por baixo, seguram um instante e vão embora girando
    const o = 1 - (1 - op) ** 3, fly = seg(k, OP + .13, .93), f = fly * fly * (3 - 2 * fly), s = 1 - smoothstep(.45, 1, fly);
    egg.visible = s > .08;
    for (let i = 0; i < 2; i++) { const d = i ? 1 : -1, h = half[i], wx = d * (o * .24 + f * 1.15), wy = o * .1 + f * .95; h.position.set(-wy, wx, -f * .15); h.rotation.set(0, d * f * .9, d * (o * .95 - f * 1.9)); h.scale.setScalar(Math.max(.001, s)); }
    // clara e gema caem juntas
    const fall = seg(k, OP + .02, PL), drop = fall * fall, land = seg(k, PL, .97), q = seg(k, PL, PL + .035), out = land >= 1 ? 1 : 1 - Math.exp(-land * 6.5) * Math.cos(land * 10.5) * (1 - land), show = k > OP;
    gota.visible = show && k < PL + .03; gota.position.set(0, mix(CY, .22, drop), -.13); const st = Math.sin(fall * PI) * .55; gota.scale.set((1 - st * .32) * (1 + q * .9), (1 + st) * (1 - q * .75), (1 - st * .32) * (1 + q * .9));
    clara.visible = k >= PL; const r = mix(.3, 1, out), hgt = land >= 1 ? 1 : 1 + (1 - smoothstep(0, .5, land)) * 1.1 - .1 * Math.sin(land * 10) * (1 - land); clara.scale.set(r, hgt, r);
    gema.visible = show; const b = land >= 1 ? 0 : Math.exp(-land * 4.5) * Math.sin(land * 17) * (1 - land), lift = Math.max(0, b) * .12;
    gema.position.set(gx * land, mix(CY - .08, gy, drop) + lift, gz * land); const sq = k < PL ? 1 + st * .3 : 1 - b * .42; gema.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)).multiplyScalar(mix(.88, 1, seg(k, PL - .02, PL + .06)));
  }
  setTime(0); return { obj, setTime };
}
