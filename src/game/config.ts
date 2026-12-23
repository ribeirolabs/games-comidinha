import type { Menu } from './state';
import { EXTRAS, FLAVORS, SWEETS, TOPPINGS, VEG, type ExtraId, type FlavorId, type SweetId, type FoodId, type SnackId, type ToppingId } from '../models/types';

/** Ajustes de jogabilidade: mexa aqui. Tempos em segundos. */
export const CFG = {
  /** raw = até ficar no ponto; ok = quanto dura o ponto */
  ponto: { fish: { raw: 4.5, ok: 5.5 }, egg: { raw: 3.5, ok: 5.5 }, rice: { raw: 7, ok: 8 }, burger: { raw: 5, ok: 5.5 }, hotdog: { raw: 4, ok: 5.5 }, pizza: { raw: 6, ok: 6 }, pasta: { raw: 7, ok: 8 }, bacon: { raw: 5, ok: 6 } } as Record<string, { raw: number; ok: number }>,
  /** depois do ponto, até queimar de vez */
  queima: 3.5,
  /** quanto o ponto encolhe por prato certo, e o mínimo */
  aperto: .35, okMin: 2.5,
  /** quanto da linha a faca precisa percorrer para o corte acontecer; soltando antes, vale a partir de corteMeio */
  corte: .7, corteMeio: .35,
  /** quanto da pizza precisa de molho; o resto se completa sozinho */
  molho: .75,
  /** quanto do risco (ketchup, mostarda) ou da cobertura do sorvete ela precisa passar; o resto se completa sozinho */
  risco: .7,
  /** quanto o dedo passeia para misturar (unidades do jogo; uma volta tem uns 4) */
  mexer: 7,
  /** chance do macarrão, a receita longa, depois dos fáceis; o primeiro vem assim que eles acabam */
  chanceMacarrao: .28,
  /** sobremesa do mesmo cliente: a primeira vem no segundo prato certo; depois, com esta chance */
  sobremesaDepois: 2, chanceSobremesa: .4,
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
const snack = bag<SnackId>(['burger', 'hotdog']), top = bag<ToppingId>(TOPPINGS), extra = { burger: bag<ExtraId>(EXTRAS.burger), hotdog: bag<ExtraId>(EXTRAS.hotdog) };
const ORDER: FoodId[] = ['pizza', 'burger', 'hotdog', 'fish', 'egg', 'rice', ...VEG, 'cheese', 'lettuce', 'pepperoni', 'mushroom', 'ketchup', 'mustard'];
const flavor = bag<FlavorId>(FLAVORS), sweet = bag<SweetId>(SWEETS); let nSweet = 0;
/** Pedido de sobremesa: taça, uma bola (duas depois dos fáceis) e uma cobertura. */
export function randomDessert(): FoodId[] {
  const o: FoodId[] = ['icecream', flavor()]; if (nSweet++ >= CFG.faceis - 1 && Math.random() < CFG.chanceTres) o.push(flavor()); return [...o, sweet()];
}
/** Depois do prato certo número `n`, o cliente fica para a sobremesa? */
export const wantsDessert = (n: number) => n >= CFG.sobremesaDepois && (!nSweet || Math.random() < CFG.chanceSobremesa);
let before = '';
/** Pedido aleatório do modo escolhido: sempre um prato principal e alguma coisa. `n` = quantos pedidos já houve. */
export function randomOrder(menu: Menu, n: number): FoodId[] {
  const more = n >= CFG.faceis && Math.random() < CFG.chanceTres;
  if (menu === 'meal' && before !== 'carbonara' && (n === CFG.faceis || (n > CFG.faceis && Math.random() < CFG.chanceMacarrao))) { before = 'carbonara'; return ['carbonara']; }
  for (;;) {
    const o: FoodId[] = menu === 'pizza' ? ['pizza', top()] : menu === 'snack' ? [snack()] : [protein(), side()];
    if (menu === 'snack') o.push(extra[o[0] as SnackId]());
    if (more) o.push(menu === 'pizza' ? top() : menu === 'snack' ? extra[o[0] as SnackId]() : o[1] === 'rice' ? veg() : 'rice');
    if (new Set(o).size < o.length) continue;
    o.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)); const k = o.join(); if (k !== before) { before = k; return o; }
  }
}
