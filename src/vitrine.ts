import { texturesReady } from './core/textures';
import { draw, run, setShot, setWorld, step, type Shot, type World } from './core/engine';
/** Vitrine de modelos (só em desenvolvimento): /vitrine.html?v=arquivo/vista. Cada arquivo de src/vitrine exporta `views`. */
export interface View { world: World; shot: Shot; update?(dt: number, t: number): void }
const mods = import.meta.glob<{ views: Record<string, () => View> }>('./vitrine/*.ts');
const q = new URLSearchParams(location.search), [file, view] = (q.get('v') ?? 'base/luz').split('/');
const m = await mods[`./vitrine/${file}.ts`](), v = m.views[view]();
await texturesReady(); setWorld(v.world); setShot(v.shot);
if (q.has('foto')) { // parado no tempo pedido, um quadro só: rápido no navegador sem placa de vídeo
  const t = Number(q.get('foto')) || .5; for (let k = 0; k < t; k += 1 / 30) { step(1 / 30); v.update?.(1 / 30, k); }
  draw(); draw(); (window as any).pronto = true;
} else { let last = 0; run(() => { const n = performance.now() / 1000; v.update?.(Math.min(.05, n - last), n); last = n; }); }
