import type { FoodId } from '../models/types';

export type Mode = 'title' | 'busy' | 'salon' | 'cut' | 'pick' | 'stove' | 'plate';
/** Dica da mãozinha: toque em `a`, ou arraste de `a` até `b`. `rot` gira a mão (graus) para não cobrir nada. */
export type Hint = { a: [number, number]; b?: [number, number]; rot?: number } | null;
export interface Cooked { id: FoodId; v: number }
export interface Handler { down?(x: number, y: number): void; move?(x: number, y: number): void; up?(x: number, y: number): void }

/** Estado que o jogo todo enxerga. */
export const S = {
  mode: 'title' as Mode, hint: null as (() => Hint) | null, idle: 0, down: false, served: 0,
  /** última fala; muda por enquanto. Os diálogos gravados entram em say(). */
  /** panelas da etapa do fogão (para os testes) */
  its: [] as { id: FoodId | 'water'; st: string; t: number; raw: number; ok: number }[],
  said: '', handlers: {} as Partial<Record<Mode, Handler>>, downAt: [0, 0] as [number, number],
};
/** Fala de um personagem: guarda o texto no momento certo; a voz será gerada depois. */
export const say = (s: string) => { S.said = s; };
/** Faz a mãozinha aparecer já. */
export const hintNow = () => { S.idle = 1e3; };
