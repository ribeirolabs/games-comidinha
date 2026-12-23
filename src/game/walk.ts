import { T, tween } from '../core/engine';
import { mix } from '../core/util';
import type { Person } from '../models/types';
import { sfx } from './audio';

const turn = (p: Person, to: number) => { const e = to - p.obj.rotation.y; return Math.atan2(Math.sin(e), Math.cos(e)); };
/** Anda pelos pontos [x, z], com som de passo, e no fim vira para `face`. */
export async function stroll(p: Person, pts: readonly (readonly number[])[], face?: number, speed = 4) {
  p.walking = true; const o = p.obj; let stepT = 0;
  for (const q of pts) { const ax = o.position.x, az = o.position.z, d = Math.hypot(q[0] - ax, q[1] - az); if (d < .05) continue; const an = Math.atan2(q[0] - ax, q[1] - az);
    await tween(d / speed, k => { o.position.x = mix(ax, q[0], k); o.position.z = mix(az, q[1], k); o.rotation.y += turn(p, an) * .2; if (T - stepT > .28) { stepT = T; sfx.step(); } }, k => k); }
  p.walking = false; if (face != null) { const a = o.rotation.y, e = turn(p, face); await tween(.2, k => { o.rotation.y = a + e * k; }); }
}
