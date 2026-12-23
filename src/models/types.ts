import type * as THREE from 'three';

/** Contratos entre os modelos (visual) e o jogo (regras). Mudou aqui, avise os dois lados. */

/** comidas do modo refeição, feitas por foods.ts */
export type MealId = 'fish' | 'egg' | 'rice' | 'broccoli' | 'tomato' | 'carrot' | 'steak' | 'beans' | 'corn';
/** recheios da pizza, todos passam pela tábua (tomate é o mesmo da refeição) */
export type ToppingId = 'pepperoni' | 'mushroom' | 'tomato' | 'ham' | 'olive' | 'onion';
/** pizza doce: creme de chocolate no lugar do molho e do queijo, com fruta fatiada na tábua */
export type FruitId = 'berry' | 'banana';
/** pizza doce: confeitos coloridos de chocolate, prontos num potinho, sem corte */
export type CandyId = 'candy';
export type SnackId = 'burger' | 'hotdog';
/** acompanhamento do lanche */
export type SideId = 'fries';
/** o que vai no lanche além da carne e do pão */
export type ExtraId = 'cheese' | 'lettuce' | 'tomato' | 'onion' | 'ketchup' | 'mustard' | 'mayo';
/** receita longa do modo refeição, e o que vai para as panelas nela */
export type PastaId = 'carbonara' | NoodleId | 'pasta' | 'bacon' | 'mince';
/** macarrão com molho por cima: vermelho, vermelho com carne moída, branco, branco com brócolis */
export type NoodleId = 'redpasta' | 'meatpasta' | 'whitepasta' | 'brocpasta';
export const NOODLES: NoodleId[] = ['redpasta', 'meatpasta', 'whitepasta', 'brocpasta'];
/** sobremesa: a taça, os sabores e as coberturas */
export type FlavorId = 'strawberry' | 'chocolate' | 'vanilla';
export type SweetId = 'sprinkles' | 'syrup' | 'cherry';
/** milk-shake: só quando o cliente pede. O enfeite cai nele, ou direto na bebida */
export type CreamId = 'whipped';
/** bolo: a cobertura que ela espalha. O enfeite é um SweetId */
export type FrostId = 'pinkfrost' | 'chocofrost' | 'whitefrost';
/** açaí na tigela: o que vai por cima, na ordem em que ela põe (o que se espalha no creme primeiro) */
export type AcaiTopId = 'milkpowder' | 'syrup' | FruitId | CandyId;
export const ACAI_TOPS: AcaiTopId[] = ['milkpowder', 'syrup', 'banana', 'berry', 'candy'];
export type DessertId = 'icecream' | 'cone' | 'cake' | 'shake' | 'acai' | 'milkpowder' | FrostId | FlavorId | SweetId | CreamId;
/** suco que vem junto com o prato, espremido na hora (juice.ts) */
export type JuiceId = 'orangejuice' | 'limejuice' | 'melonjuice';
export type FoodId = JuiceId | DessertId | MealId | PastaId | 'pizza' | 'sweetpizza' | ToppingId | FruitId | CandyId | SnackId | SideId | ExtraId;
export const JUICES: JuiceId[] = ['orangejuice', 'limejuice', 'melonjuice'];
export const isJuice = (i: FoodId): i is JuiceId => (JUICES as FoodId[]).includes(i);
export const VEG: MealId[] = ['broccoli', 'tomato', 'carrot', 'corn'];
export const COOK: MealId[] = ['fish', 'egg', 'steak', 'rice', 'beans'];
export const TOPPINGS: ToppingId[] = ['pepperoni', 'mushroom', 'tomato', 'ham', 'olive', 'onion'];
export const FRUITS: FruitId[] = ['berry', 'banana'];
/** tudo que pode ir na pizza doce, na ordem do pedido */
export const FILLS: (FruitId | CandyId)[] = [...FRUITS, 'candy'];
export const FROSTS: FrostId[] = ['pinkfrost', 'chocofrost', 'whitefrost'];
export const FLAVORS: FlavorId[] = ['strawberry', 'chocolate', 'vanilla'];
export const SWEETS: SweetId[] = ['sprinkles', 'syrup', 'cherry'];
export const EXTRAS: Record<SnackId, ExtraId[]> = { burger: ['cheese', 'lettuce', 'tomato', 'onion', 'mayo'], hotdog: ['ketchup', 'mustard', 'mayo', 'onion'] };
/** nome com artigo */
export const NAME: Record<FoodId, string> = { fish: 'o peixe', rice: 'o arroz', egg: 'o ovo', broccoli: 'o brócolis', tomato: 'o tomate', carrot: 'a cenoura', pizza: 'a pizza', pepperoni: 'a calabresa', mushroom: 'o cogumelo', burger: 'o hambúrguer', hotdog: 'o cachorro-quente', fries: 'a batata frita', cheese: 'o queijo', lettuce: 'a alface', ketchup: 'o ketchup', mustard: 'a mostarda', mayo: 'a maionese', carbonara: 'o macarrão', pasta: 'o macarrão', bacon: 'o bacon', redpasta: 'o macarrão com molho de tomate', meatpasta: 'o macarrão com carne moída', whitepasta: 'o macarrão com molho branco', brocpasta: 'o macarrão com molho branco e brócolis', mince: 'a carne moída', icecream: 'o sorvete', cone: 'a casquinha', strawberry: 'o de morango', chocolate: 'o de chocolate', vanilla: 'o de creme', sprinkles: 'o granulado', syrup: 'a calda', cherry: 'a cereja', whipped: 'o chantilly', steak: 'o bife', beans: 'o feijão', corn: 'o milho', ham: 'o presunto', olive: 'a azeitona', onion: 'a cebola', sweetpizza: 'a pizza doce', berry: 'o morango', banana: 'a banana', candy: 'o confeito', cake: 'o bolo', shake: 'o milk-shake', pinkfrost: 'a cobertura de morango', chocofrost: 'a cobertura de chocolate', whitefrost: 'a cobertura branca', orangejuice: 'o suco de laranja', limejuice: 'o suco de limão', melonjuice: 'o suco de melancia', acai: 'o açaí', milkpowder: 'o leite em pó' };

export interface Food {
  obj: THREE.Group;
  id: FoodId;
  /** 0 = cru, 1 = no ponto, 2 = queimado; valores no meio misturam */
  done: number;
  setDone(v: number): void;
  /** comidas que passam pela tábua: peixe e legumes */
  cut?: CutParts;
}
export interface CutParts {
  /** x de cada corte, da esquerda para a direita, no espaço da comida inteira */
  cuts: number[];
  /** abre os cortes: gaps[i] = espaço no corte i */
  setGaps(gaps: number[]): void;
  /** x do corte i agora, com os espaços já abertos */
  cutX(i: number): number;
  /** altura do topo (y) e meia largura (z) no corte i, para a faca e o pontilhado */
  cutSize(i: number): { top: number; half: number };
  /** 0 = pedaços em pé, encostados; 1 = servido, com os pedaços deitados mostrando o miolo (só legumes) */
  serve?(k: number): void;
}

export type Pose = 'idle' | 'table' | 'wave' | 'yay' | 'carry' | 'note' | 'proud' | 'no' | 'eat' | 'kiss' | 'blow' | 'lick' | 'sip';
export type Face = 'ok' | 'yay' | 'yuck' | 'chew';
/** Garfo guiado, no espaço do mundo. A mão, o braço e o tronco acompanham a ponta. */
export interface Dine {
  /** ponta do garfo longe da boca, e para onde ele aponta */
  at: THREE.Vector3; dir: THREE.Vector3;
  /** 0 = em `at`, 1 = na boca; quanto a ponta entra na boca; giro do garfo */
  mouth: number; deep: number; spin: number;
  /** boca aberta (altura e largura), mastigada e tronco para a frente */
  gape: number; wide: number; chew: number; lean: number;
  /** respostas de Person.update: ponta e direção de verdade, e a boca */
  tip: THREE.Vector3; aim: THREE.Vector3; lips: THREE.Vector3;
}
export interface Person {
  obj: THREE.Group;
  pose: Pose;
  walking: boolean;
  sitting: boolean;
  face: Face;
  /** ponto entre as mãos na pose 'carry', onde o prato é pendurado */
  carry: THREE.Object3D;
  /** pose 'eat' guiada de fora, para o garfo ir ao ninho de macarrão e à boca (src/game/garfada.ts) */
  dine?: Dine;
  /** ponto na mão direita, na pose 'lick', onde a casquinha fica pendurada (y para cima, ao longo dela) */
  hold: THREE.Object3D;
  /** near: 0 = longe da boca, 1 = na boca. reach: da mão até o alto do que sobrou, em unidades do salão */
  lick: { near: number; reach: number };
  /** pose 'sip': a mão direita segura o copo pendurado em `hold` (origem = centro do copo na altura da mão). from: onde ela o pega na mesa, no mundo; near: 0 = ali, 1 = canudo na boca; tip: da origem até a ponta do canudo, no mundo; r: raio do copo ali */
  sip: { from: THREE.Vector3; near: number; tip: THREE.Vector3; r: number };
  update(dt: number, t: number): void;
}

export interface Salon {
  obj: THREE.Group;
  /** x de cada mesa; todas em z = TABLE_Z */
  update(dt: number, t: number): void;
  /** o que fica aceso na bancada: fogão ou forno de pizza */
  setKitchen(k: 'stove' | 'oven' | 'griddle'): void;
}

/** Fumaça ou vapor: chame update todo quadro. */
export interface Puff { obj: THREE.Group; update(dt: number, t: number): void; setColor(c: string): void }
