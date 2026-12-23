import * as THREE from 'three';

/** Mordidas: em vez de encolher, a comida perde pedaços redondos, de um lado ao outro. Por dentro aparece o miolo, mais claro. */
const MAX = 6;
type U = { uBite: { value: THREE.Vector3[] } };
const NONE = () => Array.from({ length: MAX }, () => new THREE.Vector3(0, 0, -1));

/** Cópia do material que some dentro das mordidas (cada mordida = centro x, z e raio, no mundo). */
function bitten(m: THREE.Material, u: U) {
  const c = m.clone(); c.side = THREE.DoubleSide; c.shadowSide = m.shadowSide; c.customProgramCacheKey = () => m.customProgramCacheKey() + '|mordida';
  c.onBeforeCompile = (s, r) => {
    m.onBeforeCompile(s, r); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBite;').replace('#include <fog_vertex>', `#include <fog_vertex>
      { vec4 wq = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq;
      #endif
      vBite = (modelMatrix * wq).xz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vBite; uniform vec3 uBite[${MAX}];`)
      .replace('#include <clipping_planes_fragment>', `for (int i = 0; i < ${MAX}; i++) if (distance(vBite, uBite[i].xy) < uBite[i].z) discard;\n#include <clipping_planes_fragment>`)
      .replace('#include <opaque_fragment>', 'if (!gl_FrontFacing) outgoingLight = mix(diffuseColor.rgb, vec3(.8, .6, .34), .55) * .92; // sem luz: o fundo da casca parece miolo cheio, não oco\n#include <opaque_fragment>');
  };
  return c;
}
/** Prepara `o` para ser comido em `n` mordidas; devolve bite(k), k de 0 a 1. `dir` = 1 começa pela direita, -1 pela esquerda. `skip` = o que não se come (partes da tigela). */
export function biter(o: THREE.Object3D, n: number, dir = 1, skip: THREE.Object3D[] = []) {
  const u: U = { uBite: { value: NONE() } }, own = new Map<THREE.Material, THREE.Material>(), box = new THREE.Box3(), inv = new THREE.Matrix4(), parts: THREE.Mesh[] = [];
  o.updateMatrixWorld(true); inv.copy(o.matrixWorld).invert();
  const walk = (q: THREE.Object3D) => {
    if (skip.includes(q)) return; const m = q as THREE.Mesh;
    if (m.isMesh && !m.userData.noShadow) { box.union(new THREE.Box3().setFromObject(m).applyMatrix4(inv)); }
    if (m.isMesh) { const a = m.material as THREE.Material; if (!own.has(a)) own.set(a, bitten(a, u)); m.material = own.get(a)!; parts.push(m); } q.children.forEach(walk);
  };
  walk(o);
  box.min.x += (box.max.x - box.min.x) * .06; box.max.x -= (box.max.x - box.min.x) * .06; const w = box.max.x - box.min.x, d = box.max.z - box.min.z, R = d * .7, X = dir > 0 ? box.max.x : box.min.x, Z = (box.max.z + box.min.z) / 2, p = new THREE.Vector3(), s = new THREE.Vector3();
  return (k: number) => {
    const all = k >= 1; for (const m of parts) { m.visible = m.visible && !all; if (k > .3) m.castShadow = false; }
    o.updateWorldMatrix(true, false); const g = s.setFromMatrixScale(o.matrixWorld).x;
    for (let i = 0; i < n; i++) {
      const t = Math.min(1, Math.max(0, k * n - i)); // cada mordida avança um pedaço, uma mais à frente, outra mais atrás
      p.set(X - dir * (w * (i + t) / n - R), 0, Z + (i % 2 ? -.13 : .13) * d).applyMatrix4(o.matrixWorld); u.uBite.value[i].set(p.x, p.z, t > 0 ? R * g : -1);
    }
  };
}
