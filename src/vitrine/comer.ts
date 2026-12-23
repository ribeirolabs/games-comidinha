import { plated } from '../game/food';
import type { FoodId } from '../models/types';
import type { View } from '../vitrine';
import { grid } from './carbonara';

/** Pratos sendo comidos: em cada fila, 3 momentos. */
const row = (l: FoodId[][]): View => grid(l.length * 3, (g, i) => { const p = plated(l[Math.floor(i / 3)].map(id => ({ id, v: 1 }))); g.add(p.obj); return () => p.bites.forEach(b => b.bite([1 / 6, .5, 5 / 6][i % 3])); }, 4, 3.8, 3, { t: [0, .3, 0], w: 12.5, h: 8, pitch: .6 });
export const views: Record<string, () => View> = {
  lanche: () => row([['burger', 'cheese', 'lettuce', 'tomato'], ['hotdog', 'ketchup', 'mustard']]),
  pizza: () => row([['pizza', 'pepperoni', 'tomato'], ['fish', 'rice', 'tomato']]),
};
