import type { RoomId } from '../models/rooms/types';
import type { Menu } from './state';
import { ACAI_TOPS, type AcaiTopId } from '../models/types';
import { EXTRAS, FLAVORS, FROSTS, FILLS, FRUITS, NOODLES, SWEETS, TOPPINGS, VEG, type ExtraId, type FlavorId, type FrostId, type CandyId, type FruitId, type SweetId, type FoodId, type SnackId, type ToppingId } from '../models/types';

/** Ajustes de jogabilidade: mexa aqui. Tempos em segundos. */
export const CFG = {
  /** clientes por expediente: depois deles o dia acaba e ela volta para a rua */
  expediente: 4,
  /** corações somados para abrir cada restaurante. Um expediente dá 4, mais um por sobremesa: uns 5 */
  metas: { casa: 0, praia: 4, fazenda: 14, neve: 24, arvore: 35, trem: 47, castelo: 59, mar: 72, espaco: 85 } as Record<RoomId, number>,
  /** raw = até ficar no ponto; ok = quanto dura o ponto */
  ponto: { fish: { raw: 4.5, ok: 5.5 }, egg: { raw: 3.5, ok: 5.5 }, rice: { raw: 7, ok: 8 }, burger: { raw: 5, ok: 5.5 }, hotdog: { raw: 4, ok: 5.5 }, pizza: { raw: 6, ok: 6 }, pasta: { raw: 7, ok: 8 }, bacon: { raw: 5, ok: 6 }, mince: { raw: 5, ok: 6 }, steak: { raw: 5, ok: 5.5 }, beans: { raw: 7, ok: 8 }, cake: { raw: 6, ok: 6.5 }, fries: { raw: 6.5, ok: 8.5 } } as Record<string, { raw: number; ok: number }>,
  /** depois do ponto, até queimar de vez */
  queima: 3.5,
  /** quanto o ponto encolhe por prato certo, e o mínimo */
  aperto: .35, okMin: 2.5,
  /** com três coisas no fogo ao mesmo tempo, o ponto nunca dura menos que isto */
  okMinTres: 10,
  /** com a batata no óleo, o ponto dela e o da carne nunca duram menos que isto: são duas coisas para olhar */
  okMinBatata: 6.5,
  /** quanto da linha a faca precisa percorrer para o corte acontecer; soltando antes, vale a partir de corteMeio */
  corte: .7, corteMeio: .35,
  /** massa da pizza: quantas idas e voltas do rolo até abrir, e o mínimo de segundos se mexendo, para um rabisco rápido não abrir tudo */
  massa: { voltas: 3, min: 2.8 },
  /** molho e creme da pizza ficam só onde ela passou. Acaba com `cheia` coberta, ou com `basta` e `espera` segundos sem o dedo */
  molho: { cheia: .88, basta: .7, espera: 1 },
  /** ketchup, mostarda e maionese: segundos que o risco inteiro leva, no mínimo, por mais rápido que ela passe, e quanto dele já vale como pronto. O que falta não se completa */
  bisnaga: { min: 1.5, basta: .85 },
  /** calda, granulado, cobertura do bolo e molho do macarrão ficam só onde ela passou. Com `basta` está pronto, ao soltar ou depois de `espera` segundos sem cair nada novo */
  calda: { basta: .7, espera: .8 },
  /** quanto o dedo passeia para misturar (unidades do jogo; uma volta tem uns 4) */
  mexer: 7,
  /** ralar o queijo: segundos com o dedo se mexendo */
  ralar: 1.3,
  /** calabresa no fatiador: segundos com o dedo se mexendo até a meia calabresa acabar */
  fatiar: 1.6,
  /** cortador de batata: quanto do caminho ela precisa empurrar; o resto desce sozinho */
  empurrar: .8,
  /** chance de vir um macarrão, sempre sozinho, depois dos fáceis; o primeiro (molho vermelho, o mais simples) vem assim que eles acabam */
  chanceMacarrao: .4,
  /** pizza doce: se ainda não veio, vem no pedido `doceAte` do modo pizza; antes e depois, do segundo em diante, com esta chance, nunca duas seguidas (dá umas 4 em cada 10) */
  chanceDoce: .65, doceAte: 3,
  /** pizza doce de um recheio só depois dos fáceis: senão são dois */
  doceUm: .4,
  /** batata frita com o lanche: a primeira vem no quarto pedido do modo lanche; depois, com esta chance, nunca duas seguidas */
  chanceBatata: .5,
  /** sobremesa do mesmo cliente: a primeira vem no segundo prato certo; depois, com esta chance */
  sobremesaDepois: 2, chanceSobremesa: .4,
  /** casquinha: chance de já ser a segunda sobremesa (senão, é a terceira); depois ela e a taça se revezam. `bolas` = chance de 1, 2 e 3 bolas; a primeira tem sempre 2 */
  casquinhaLogo: .7, bolas: [.15, .45, .4],
  /** açaí: chance de 1, 2 e 3 coberturas. O primeiro tem sempre 1, e o segundo, 2 */
  acai: [.25, .5, .25],
  /** nos primeiros pedidos são só 2 comidas; depois podem vir 3 */
  faceis: 3,
  /** quando já tem arroz ou feijão, chance de a terceira ser o par (senão, um legume) */
  arrozFeijao: .6,
  /** chance de vir a terceira comida depois dos fáceis */
  chanceTres: .6,
};

const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
/** Sorteio que não repete até passar por todos, nem repete o último ao recomeçar. */
export function bag<T>(all: readonly T[], first?: T) { // `first` = o primeiro de todos
  let left: T[] = first === undefined ? [] : [first], last: T | undefined, start = first !== undefined;
  return () => { if (!left.length) { left = [...all]; if (start) { left = left.filter(x => x !== first); start = false; } } const c = left.length > 1 ? left.filter(x => x !== last) : left; last = pick(c); left.splice(left.indexOf(last), 1); return last; };
}
const protein = bag<FoodId>(['fish', 'egg', 'steak']), sideDish = bag<FoodId>(['rice', 'beans', ...VEG]), pot = bag<FoodId>(['rice', 'beans']), veg = bag<FoodId>(VEG);
const snack = bag<SnackId>(['burger', 'hotdog']), top = bag<ToppingId>(TOPPINGS), extra = { burger: bag<ExtraId>(EXTRAS.burger), hotdog: bag<ExtraId>(EXTRAS.hotdog) }, fill = bag<FruitId | CandyId>(FILLS, 'candy'), pair = bag<(FruitId | CandyId)[]>([['berry', 'candy'], ['banana', 'candy'], ['berry', 'banana']]);
const ORDER: FoodId[] = ['pizza', 'burger', 'hotdog', 'fish', 'egg', 'steak', 'rice', 'beans', ...VEG, 'cheese', 'mayo', 'lettuce', 'pepperoni', 'mushroom', 'ham', 'olive', 'ketchup', 'mustard', 'fries'];
const flavor = bag<FlavorId>(FLAVORS), sweet = bag<SweetId>(SWEETS), frost = bag<FrostId>(FROSTS); type Kind = 'icecream' | 'cake' | 'shake' | 'acai'; let nSweet = 0, cones = 0, wasCone = false, line: Kind[] = [], lastKind: Kind = 'icecream';
const shuffle = <T>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Sorvete, bolo, milk-shake e açaí, sem repetir até passar pelos quatro. Na primeira volta o sorvete (que será a casquinha) vem em primeiro ou em segundo. */
function kind(): Kind {
  if (!line.length) { line = shuffle<Kind>(['icecream', 'cake', 'shake', 'acai']); if (!cones) { line = line.filter(k => k !== 'icecream'); line.splice(Math.random() < CFG.casquinhaLogo ? 0 : 1, 0, 'icecream'); } else if (line[0] === lastKind) line.push(line.shift()!); }
  return lastKind = line.shift()!;
}
const over = bag<AcaiTopId>(ACAI_TOPS); let bowls = 0, lastBowl = '';
/** Açaí: a tigela e de 1 a 3 coberturas, na ordem em que ela põe, nunca o mesmo pedido duas vezes seguidas. */
function acai(): FoodId[] {
  const r = Math.random(), n = bowls < 2 ? bowls + 1 : r < CFG.acai[0] ? 1 : r < CFG.acai[0] + CFG.acai[1] ? 2 : 3; bowls++;
  for (;;) { const s = new Set<AcaiTopId>(); while (s.size < n) s.add(over()); const o = ACAI_TOPS.filter(i => s.has(i)), k = o.join(); if (k !== lastBowl) { lastBowl = k; return ['acai', ...o]; } }
}
/** Pedido de sobremesa. A primeira é sempre sorvete, a mais curta. Sorvete: na taça, uma bola (duas depois dos fáceis) e uma cobertura; na casquinha, bolas empilhadas, sem repetir sabor, na ordem do pedido (de baixo para cima). Bolo: cobertura e enfeite. Milk-shake: sabor e enfeite. */
export function randomDessert(): FoodId[] {
  const k = nSweet ? kind() : 'icecream'; if (k === 'acai') { nSweet++; return acai(); } if (k !== 'icecream') { nSweet++; return [k, k === 'cake' ? frost() : flavor(), sweet()]; }
  if (nSweet && !wasCone) { nSweet++; wasCone = true; const r = Math.random(), n = !cones++ ? 2 : r < CFG.bolas[0] ? 1 : r < CFG.bolas[0] + CFG.bolas[1] ? 2 : 3; return ['cone', ...shuffle([...FLAVORS]).slice(0, n), sweet()]; }
  wasCone = false; const o: FoodId[] = ['icecream', flavor()]; if (nSweet++ >= CFG.faceis - 1 && Math.random() < CFG.chanceTres) o.push(flavor()); return [...o, sweet()];
}
/** Depois do prato certo número `n`, o cliente fica para a sobremesa? */
export const wantsDessert = (n: number) => n >= CFG.sobremesaDepois && (!nSweet || Math.random() < CFG.chanceSobremesa);
const PASTAS: FoodId[] = [...NOODLES, 'carbonara'], noodle = bag<FoodId>(PASTAS, 'redpasta'); let before = '', sweets = 0;
/** Pedido aleatório do modo escolhido: sempre um prato principal e alguma coisa. `n` = quantos pedidos já houve. */
export function randomOrder(menu: Menu, n: number): FoodId[] {
  const more = n >= CFG.faceis && Math.random() < CFG.chanceTres;
  if (menu === 'meal' && !PASTAS.includes(before as FoodId) && (n === CFG.faceis || (n > CFG.faceis && Math.random() < CFG.chanceMacarrao))) { const p = noodle(); before = p; return [p]; }
  if (menu === 'pizza' && before.slice(0, 5) !== 'sweet' && n > 0 && (!sweets && n >= CFG.doceAte - 1 || Math.random() < CFG.chanceDoce)) { before = 'sweet'; return ['sweetpizza', ...(!sweets++ || n < CFG.faceis || Math.random() < CFG.doceUm ? [fill()] : pair())]; }
  // a batata entra no lugar de um dos complementos: lanche, batata e, quando são três coisas, mais um
  const side = menu === 'snack' && !before.includes('fries') && (n === CFG.faceis || (n > CFG.faceis && Math.random() < CFG.chanceBatata));
  for (;;) {
    const o: FoodId[] = menu === 'pizza' ? ['pizza', top()] : menu === 'snack' ? [snack()] : [protein(), sideDish()];
    if (menu === 'snack' && (!side || more)) o.push(extra[o[0] as SnackId]());
    if (side) o.push('fries'); else if (more) o.push(menu === 'pizza' ? top() : menu === 'snack' ? extra[o[0] as SnackId]() : o[1] === 'rice' || o[1] === 'beans' ? Math.random() < CFG.arrozFeijao ? o[1] === 'rice' ? 'beans' : 'rice' : veg() : pot());
    if (new Set(o).size < o.length) continue;
    o.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)); const k = o.join(); if (k !== before) { before = k; return o; }
  }
}
