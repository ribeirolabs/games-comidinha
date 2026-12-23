import type { Vec3 } from '../core/engine';

/**
 * Bancada com o aparelho em pé. Deitado, o prato fica no meio e as coisas dos dois lados; em pé, elas descem para duas fileiras embaixo dele,
 * e tudo aparece bem maior. Vale do começo ao fim do pedido: se ela virar o aparelho no meio, só a câmera se ajusta.
 */
let on = false;
export const setTall = (v: boolean) => { on = v; };
export const tall = () => on;
/** Um valor deitado e outro em pé. */
export const either = <T>(wide: T, up: T) => on ? up : wide;
const ROW = [3.2, 5.15];
/** Lugar de uma coisa na bancada, pelo lugar dela deitado: a coluna da esquerda vira a fileira de cima; a da direita, a de baixo. */
export const side = (x: number, z: number): [number, number] => on ? [(z - .12) * 1.05 + (x > 0 ? (x - 3.35) * .95 : 0), ROW[x < 0 ? 0 : 1]] : [x, z];
export const side3 = (x: number, y: number, z: number): Vec3 => { const p = side(x, z); return [p[0], y, p[1]]; };
