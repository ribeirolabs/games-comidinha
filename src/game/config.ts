import type { FoodId } from '../models/types';

/** Ajustes de jogabilidade: mexa aqui. Tempos em segundos. */
export const CFG = {
  /** raw = até ficar no ponto; ok = quanto dura o ponto */
  ponto: { fish: { raw: 4.5, ok: 5.5 }, egg: { raw: 3.5, ok: 5.5 }, rice: { raw: 7, ok: 8 } } as Record<string, { raw: number; ok: number }>,
  /** depois do ponto, até queimar de vez */
  queima: 3.5,
  /** quanto o ponto encolhe por prato certo, e o mínimo */
  aperto: .35, okMin: 2.5,
  /** quanto arrastar para completar um corte (fração da altura da tela) */
  arrasteCorte: .2,
  /** primeiros pedidos, na ordem; depois são sorteados */
  pedidos: [['fish', 'broccoli'], ['fish', 'rice'], ['egg', 'rice', 'tomato'], ['fish', 'rice', 'carrot']] as FoodId[][],
};
