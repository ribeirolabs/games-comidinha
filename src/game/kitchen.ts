import * as THREE from 'three';
import { moveShot, pick, setShot, setWorld, tween, type Shot, type Vec3, type World } from '../core/engine';
import { dispose, mix } from '../core/util';
import { COOK, type FoodId } from '../models/types';
import { makeKitchenRoom, makeKitchenWorld } from '../models/props';
import { sfx } from './audio';
import { cutStage } from './cut';
import { plateStage } from './plate';
import type { Cooked } from './state';
import { stoveStage } from './stove';
import { iris } from './ui';

/** Cozinha em primeira pessoa: cada etapa fica 15 unidades à direita da anterior e a câmera desliza. */
let world: World, stage: THREE.Group | null = null, SX = 0;
export function initKitchen() { world = makeKitchenWorld(); world.scene.add(makeKitchenRoom()); return world; }
export const at = (x: number, y: number, z: number): Vec3 => [SX + x, y, z];
/** Dedo -> ponto da etapa atual, na altura h. */
export function local(x: number, y: number, h: number): Vec3 { const q = pick(x, y, h); return [q[0] - SX, q[1], q[2]]; }
/** Enquadramento de cada etapa: o mais perto que mostra tudo. */
export interface Frame { w: number; h: number; x?: number; z?: number }
const view = (x: number, f: Frame): Shot => ({ t: [x + (f.x ?? 0), .3, f.z ?? .1], w: f.w, h: f.h, pitch: .84 });

export async function nextStage(frame: Frame, build: (g: THREE.Group) => void) {
  const old = stage; if (old) SX += 15;
  stage = new THREE.Group(); stage.position.x = SX; build(stage); world.scene.add(stage);
  if (!old) { world.setShadow([SX, 0, 0], 7.5); setShot(view(SX, frame)); setWorld(world); await iris(false); }
  else { world.setShadow([SX - 7, 0, 0], 14); sfx.whoosh(); await moveShot(view(SX, frame), .8); world.setShadow([SX, 0, 0], 7.5); dispose(old); }
  return stage;
}
/** Leva um objeto em arco até `to`. */
export function fly(o: THREE.Object3D, to: Vec3, s?: number, d = .45, h = 1.2) {
  const a = o.position.clone(), z = o.scale.x;
  return tween(d, k => { o.position.set(mix(a.x, to[0], k), mix(a.y, to[1], k) + Math.sin(k * Math.PI) * h, mix(a.z, to[2], k)); if (s != null) o.scale.setScalar(mix(z, s, k)); });
}
export async function kitchen(items: FoodId[]): Promise<Cooked[]> {
  SX = 0; stage = null; let done: Cooked[] = []; const cook = items.filter(i => COOK.includes(i));
  if (items.includes('fish')) await cutStage();
  if (cook.length) done = await stoveStage(cook);
  const out = await plateStage(done, items); await iris(true);
  if (stage) dispose(stage); stage = null; return out;
}
