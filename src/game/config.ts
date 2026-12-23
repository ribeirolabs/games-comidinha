import { VEG, type FoodId } from '../models/types';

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
  /** nos primeiros pedidos são só 2 comidas; depois podem vir 3 */
  faceis: 3,
  /** chance de vir a terceira comida depois dos fáceis */
  chanceTres: .6,
};

const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
/** Sorteio que não repete até passar por todos, nem repete o último ao recomeçar. */
export function bag<T>(all: readonly T[]) {
  let left: T[] = [], last: T | undefined;
  return () => { if (!left.length) left = [...all]; const c = left.length > 1 ? left.filter(x => x !== last) : left; last = pick(c); left.splice(left.indexOf(last), 1); return last; };
}
const protein = bag<FoodId>(['fish', 'egg']), side = bag<FoodId>(['rice', ...VEG]), veg = bag<FoodId>(VEG);
let before = '';
/** Pedido aleatório: sempre uma proteína e alguma coisa. `n` = quantos pedidos já houve. */
export function randomOrder(n: number): FoodId[] {
  for (;;) {
    const o = [protein(), side()];
    if (n >= CFG.faceis && Math.random() < CFG.chanceTres) o.push(o[1] === 'rice' ? veg() : 'rice');
    o.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)); const k = o.join(); if (k !== before) { before = k; return o; }
  }
}
const ORDER: FoodId[] = ['fish', 'egg', 'rice', ...VEG];
