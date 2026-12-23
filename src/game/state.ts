import type { FoodId } from '../models/types';

export type Mode = 'intro' | 'street' | 'title' | 'busy' | 'salon' | 'cut' | 'pick' | 'stove' | 'plate' | 'roll' | 'sauce' | 'drop' | 'oven' | 'stir' | 'grate' | 'slice' | 'squeeze' | 'press' | 'bell';
/** O que ela escolhe na tela inicial. */
export type Menu = 'meal' | 'pizza' | 'snack';
/** Dica da mãozinha: toque em `a`, ou arraste de `a` até `b`, passando por `via` e depois por `mais`. `rot` gira a mão (graus); `turn` = raio do círculo em volta de `a` (mexer). `k` = o que está ensinando. */
export type Hint = { a: [number, number]; b?: [number, number]; via?: [number, number]; mais?: [number, number][]; rot?: number; turn?: number; k: string } | null;
/** `sauce` = por onde ela passou o molho na pizza (`PizzaObj.sauce`), o ketchup ou a mostarda (`makeSquirt`), a calda, o granulado, a cobertura do bolo ou o molho do macarrão (`got()`) */
export interface Cooked { id: FoodId; v: number; sauce?: Uint8Array }
export interface Handler { down?(x: number, y: number): void; move?(x: number, y: number): void; up?(x: number, y: number): void }

/** Estado que o jogo todo enxerga. */
export const S = {
  mode: 'busy' as Mode, menu: 'meal' as Menu, hint: null as (() => Hint) | null, idle: 0, down: false, served: 0,
  /** segundos desde o último toque, de verdade (`idle` pode ser adiantado por hintNow) */
  still: 0,
  /** quantas vezes ela já fez cada coisa sozinha */
  learn: {} as Record<string, number>,
  /** panelas da etapa do fogão (para os testes) */
  its: [] as { id: FoodId | 'water'; st: string; t: number; raw: number; ok: number }[],
  /** última fala; muda por enquanto. Os diálogos gravados entram em say(). */
  said: '', handlers: {} as Partial<Record<Mode, Handler>>, downAt: [0, 0] as [number, number],
};
/** Fala de um personagem: guarda o texto no momento certo; a voz será gerada depois. */
export const say = (s: string) => { S.said = s; };
/** Faz a mãozinha aparecer já, se ela ainda está aprendendo. */
export const hintNow = () => { S.idle = 1e3; };
/** Ela fez: conta para parar de mostrar a ajuda. */
export const did = (k: string) => { S.learn[k] = (S.learn[k] ?? 0) + 1; };
const TIMES = 2, STUCK = 15;
/** A ajuda (mãozinha, linha amarela, anel no chão) só aparece nas primeiras vezes de cada coisa, ou se ela ficar parada muito tempo. */
export const helping = (k: string) => (S.learn[k] ?? 0) < TIMES || S.still > STUCK;
/** Ela tentou de outro jeito: ensina de novo, agora. */
export const teach = (k: string) => { S.learn[k] = Math.min(S.learn[k] ?? 0, TIMES - 1); hintNow(); };
