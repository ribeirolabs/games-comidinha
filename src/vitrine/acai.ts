import * as THREE from 'three';
import { makeWorld, photo, type Shot } from '../core/engine';
import { ACAI } from '../game/food';
import { makeAcai, makeAcaiScoop, makeAcaiSource, makeAcaiTub, makeCoconut, makePowderIcon, type AcaiObj } from '../models/acai';
import { makeKitchenRoom, makeKitchenWorld, makePlate } from '../models/props';
import { ACAI_TOPS, type AcaiTopId } from '../models/types';
import type { View } from '../vitrine';

const K: Shot = { t: [0, .3, .1], w: 11.4, h: 6, pitch: .84 }, N = (w: number, t: [number, number, number] = [0, .8, .2], pitch = .84): Shot => ({ t, w, h: w * .66, pitch });
const world = () => { const w = makeKitchenWorld(); w.scene.add(makeKitchenRoom()); return w; };
const put = (w: ReturnType<typeof world>, o: THREE.Object3D, x: number, y: number, z: number, s = 1) => { o.position.set(x, y, z); o.scale.setScalar(s); w.scene.add(o); };
/** tigelas prontas lado a lado: coberturas e quanto já comeu */
const row = (l: [AcaiTopId[], number?][], shot = K, d = 3.8) => (): View => { const w = world(); l.forEach(([t, k], i) => { const a = makeAcai(t, undefined, true), x = (i - (l.length - 1) / 2) * d; if (k) a.setEaten(k); put(w, makePlate(1.8), x, 0, .2); put(w, a.obj, x, .14, .2, ACAI); }); return { world: w, shot }; };
/** o dedo passa em meio segundo (o tempo da foto), pela esquerda; embaixo, a cópia que vai para a mesa. O console diz quanto cobriu */
const finger = (l: AcaiTopId[], shot = K, to = -.1) => (): View => {
  const w = world(), a = l.map(id => makeAcai([id])); let n = 0; const c = l.map(() => 0); a.forEach((q, i) => { const x = (i - (l.length - 1) / 2) * 3.8; put(w, makePlate(1.8), x, 0, .2); put(w, q.obj, x, .14, .2, ACAI); });
  return { world: w, shot, update(dt) { n += dt; const k = Math.min(1, n / .5); a.forEach((q, i) => { c[i] = q.paint(l[i], -.7 + (to + .7) * (.5 - .5 * Math.cos(k * Math.PI)), -.5 + k, dt * 2); q.update(dt); }); if (n > .48) console.warn('cobertura', c.map(v => v.toFixed(2)).join(' ')); } };
};
const icons = (): View => {
  const w = makeWorld(), box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;background:#fdf3e4;display:flex;flex-wrap:wrap;gap:6px;padding:8px;z-index:9;align-content:flex-start';
  for (const [o, s] of [[makeAcai([]).obj, { t: [0, .4, 0], w: 3, h: 3, pitch: .72 }], [makePowderIcon(), { t: [.1, .35, 0], w: 2.2, h: 2.2, pitch: .7 }], [makeAcai(ACAI_TOPS, undefined, true).obj, { t: [0, .4, 0], w: 3, h: 3, pitch: .72 }]] as [THREE.Object3D, Shot][]) for (const q of [80, 240]) { const i = new Image(); i.src = photo(o, s, q); i.style.cssText = `width:${q}px;height:${q}px`; box.append(i); }
  document.body.append(box); return { world: w, shot: K };
};
export const views: Record<string, () => View> = {
  puro: row([[[]]], N(4.4)), coco: () => { const w = world(); put(w, makeCoconut(), 0, 0, .2, ACAI); return { world: w, shot: N(4.4, [0, .5, .2]) }; },
  uma: row([[['milkpowder']], [['syrup']], [['banana']]]), uma2: row([[['berry']], [['candy']], [ACAI_TOPS]]),
  duas: row([[['milkpowder', 'banana']], [['syrup', 'berry']], [['milkpowder', 'syrup']]]), tres: row([[['syrup', 'banana', 'berry']], [['milkpowder', 'berry', 'candy']], [['banana', 'berry', 'candy']]]),
  perto: row([[['milkpowder', 'syrup', 'banana', 'berry']]], N(4.4)), perto2: row([[['milkpowder', 'candy']]], N(4.4)), perto3: row([[['banana', 'berry']]], N(4.4)), raso: row([[['banana', 'berry', 'candy']]], N(4, [0, .8, .2], .35)),
  dedo: finger(['milkpowder', 'syrup', 'berry']), dedo2: finger(['banana', 'candy'], N(8)), passada: finger(['milkpowder', 'syrup', 'candy'], K, .8),
  comida: row([[ACAI_TOPS, .22], [ACAI_TOPS, .6], [ACAI_TOPS, .78]]), comida2: row([[['syrup', 'banana'], .1], [['milkpowder'], .35], [['berry'], .92]]),
  enchendo: () => { const w = world(); [.15, .4, .7].forEach((k, i) => { const a: AcaiObj = makeAcai([]); a.setFill(k); put(w, makePlate(1.8), i * 3.8 - 3.8, 0, .2); put(w, a.obj, i * 3.8 - 3.8, .14, .2, ACAI); }); return { world: w, shot: K }; },
  fontes: () => { const w = world(); ACAI_TOPS.forEach((id, i) => { const s = makeAcaiSource(id), x = (i - 2) * 1.7; if (s.rest) put(w, s.rest, x, 0, 1); put(w, s.o, x, s.rest ? .46 : 0, 1); }); const t = makeAcaiTub(), u = makeAcaiTub(), c = makeAcaiScoop(); u.dig(1); put(w, t.obj, -3, 0, -1.2, 1.12); put(w, u.obj, 0, 0, -1.2, 1.12); put(w, c.obj, 3, .9, -1.2, 1.35); return { world: w, shot: K }; },
  icones: icons,
};
