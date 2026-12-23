import type * as THREE from 'three';

/** Contratos entre os modelos (visual) e o jogo (regras). Mudou aqui, avise os dois lados. */

export type FoodId = 'fish' | 'egg' | 'rice' | 'broccoli' | 'tomato' | 'carrot';
export const VEG: FoodId[] = ['broccoli', 'tomato', 'carrot'];
export const COOK: FoodId[] = ['fish', 'egg', 'rice'];
export const NAME: Record<FoodId, string> = { fish: 'peixe', rice: 'arroz', egg: 'ovo', broccoli: 'brócolis', tomato: 'tomate', carrot: 'cenoura' };

export interface Food {
  obj: THREE.Group;
  id: FoodId;
  /** 0 = cru, 1 = no ponto, 2 = queimado; valores no meio misturam */
  done: number;
  setDone(v: number): void;
  /** só no peixe */
  fish?: FishParts;
}
export interface FishParts {
  /** x de cada um dos 4 cortes, no espaço do peixe inteiro (cabeça em -x) */
  cuts: number[];
  /** abre os cortes: gaps[i] = espaço no corte i */
  setGaps(gaps: number[]): void;
  /** x do corte i agora, com os espaços já abertos */
  cutX(i: number): number;
  /** altura do dorso (y) e meia largura (z) no corte i, para a faca e o pontilhado */
  cutSize(i: number): { top: number; half: number };
}

export type Pose = 'idle' | 'table' | 'wave' | 'yay' | 'carry' | 'note' | 'proud' | 'no' | 'eat';
export type Face = 'ok' | 'yay' | 'yuck' | 'chew';
export interface Person {
  obj: THREE.Group;
  pose: Pose;
  walking: boolean;
  sitting: boolean;
  face: Face;
  /** ponto entre as mãos na pose 'carry', onde o prato é pendurado */
  carry: THREE.Object3D;
  update(dt: number, t: number): void;
}

export interface Salon {
  obj: THREE.Group;
  /** x de cada mesa; todas em z = TABLE_Z */
  update(dt: number, t: number): void;
}

/** Fumaça ou vapor: chame update todo quadro. */
export interface Puff { obj: THREE.Group; update(dt: number, t: number): void; setColor(c: string): void }
