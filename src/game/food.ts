import { makeFood } from '../models/foods';
import { makeCutVeg } from '../models/prep';
import { VEG, type Food, type FoodId } from '../models/types';

export type Veg = 'tomato' | 'carrot' | 'broccoli';
export const isVeg = (id: FoodId): id is Veg => VEG.includes(id);
/** A comida como ela vai no prato: peixe em postas, legume cortado. */
export function served(id: FoodId, v = 1): Food {
  if (isVeg(id)) { const f = makeCutVeg(id); f.cut!.serve?.(1); return f; }
  const f = makeFood(id, v); f.cut?.setGaps([.05, .05, .05, .05]); return f;
}
