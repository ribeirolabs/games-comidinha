import { STREET_SHOT, makeStreet, LOTS, DUSK } from '../models/street';
import { tintWorld, type Shot } from '../core/engine';
import { makePerson } from '../models/people';
import type { View } from '../vitrine';

/** A ruazinha: `open` = quantos abertos, `k` = quanto o próximo já está pintado. */
function rua(o: { tall?: boolean; open?: number; k?: number; dusk?: boolean; shot?: Shot; at?: number } = {}): View {
  const t0 = performance.now(), s = makeStreet(), ms = Math.round(performance.now() - t0), chef = makePerson(0), open = o.open ?? 1; s.setTall(!!o.tall);
  LOTS.forEach((id, i) => { s.setPaint(id, i < open ? 2 : i === open ? o.k ?? .45 : 0); s.setOpen(id, i < open); s.locks[id].obj.visible = i >= open; });
  const sh = { ...(o.shot ?? STREET_SHOT[o.tall ? 'tall' : 'wide']) }, half = Math.max(sh.w, sh.h * innerWidth / innerHeight) / 2, x0 = o.shot ? sh.t[0] : s.focus(LOTS[o.at ?? 0], half); sh.t = [x0, sh.t[1], sh.t[2]]; s.look(x0, half);
  if (o.dusk) { s.setDusk(1); tintWorld(s.world, DUSK); } const [x, z] = s.stand('casa'); chef.obj.position.set(x, 0, z); chef.obj.scale.setScalar(.74); chef.pose = 'wave'; s.world.scene.add(chef.obj);
  let n = 0, d = 0; s.obj.traverse(q => { const g = (q as any).isMesh && (q as any).geometry; if (g) d++, n += (g.index?.count ?? g.attributes.position.count) / 3; }); console.warn(`rua: ${Math.round(n)} triângulos, ${d} malhas, ${ms} ms`);
  return { world: s.world, shot: sh, update(dt, t) { s.update(dt, t); chef.update(dt, t); } };
}
const near = (i: number): Shot => ({ t: [i * 3.75, 1.75, .3], w: 5, h: 4.4, pitch: .2 });
export const views: Record<string, () => View> = {
  dia: () => rua(), tarde: () => rua({ dusk: true, open: 2, k: .4 }), aberta: () => rua({ open: 4 }), emPe: () => rua({ tall: true }), emPeTarde: () => rua({ tall: true, dusk: true, open: 2 }),
  casa: () => rua({ open: 4, shot: near(0) }), praia: () => rua({ open: 4, shot: near(1) }), fazenda: () => rua({ open: 4, shot: near(2) }), neve: () => rua({ open: 4, shot: near(3) }), crua: () => rua({ shot: near(1) }),
};
