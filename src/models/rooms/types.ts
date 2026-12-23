import type * as THREE from 'three';
import type { Build } from './kit';

/** Restaurantes do jogo, na ordem em que abrem. */
export type RoomId = 'casa' | 'praia' | 'fazenda' | 'neve' | 'arvore' | 'trem' | 'castelo' | 'mar' | 'espaco';

/** Céu e sol, valem para o salão e para a bancada de preparo. `ambient` = força da luz de preenchimento. */
export interface Sky { bg: string; sun: string; sunPower: number; ambient: number; /** cor do sol na bancada: quase branca, para a comida não mudar de cor */ bench: string; /** claridade geral do salão, de paisagem e tudo; sem nada = 1. Baixe nos salões muito claros */ light?: number; /** sombra de contato (cantos, embaixo das mesas); sem nada = 1. Só na qualidade mais alta; `ambient` baixo dá contraste em todas */ ao?: number }

/** Cores da cozinha. A miniatura do salão e a bancada de preparo usam as mesmas. */
export interface Look {
  id: RoomId;
  /** armários, coifa e moldura, geladeira */
  cabinet: string; trim: string; fridge: string;
  /** coluna que separa a cozinha, soleira e viga da coifa em metal desta cor; sem nada = madeira */
  beam?: string;
  /** azulejo da parede: cor do meio, a clara, a escura e o rejunte */
  tile: [string, string, string, string];
  /** ladrilho do chão: as duas cores e o rejunte */
  floor: [string, string, string];
  /** tampo da bancada: base, mancha escura, mancha clara, pontinho */
  stone: [string, string, string, string];
  /** potes e tigelas da prateleira: neutro e três cores */
  jars: [string, string, string, string];
}

/** Onde cada peça entra. b = projeta sombra; soft = não projeta (vidro, folha, pano); flat = paredes e chão; obj = objetos soltos (manchas de luz, o que se mexe). */
export interface Parts { b: Build; soft: Build; flat: Build; obj: THREE.Group }

export interface Room {
  id: RoomId;
  /** corações que ela precisa juntar para abrir */
  hearts: number;
  sky: Sky; look: Look;
  /** Monta tudo que não é cozinha: parede, chão até KX, mesas, cadeiras, enfeites. Pode devolver o que se mexe a cada quadro (t em segundos), sem criar nada nele. */
  build(p: Parts): void | ((t: number) => void);
}

export const LOOK_CASA: Look = {
  id: 'casa', cabinet: '#5a9282', trim: '#f6eee0', fridge: '#b7d3c3', tile: ['#8bb8a9', '#afd1c2', '#74a799', '#e6dac6'], floor: ['#eee4d0', '#a0c0a9', '#bfb199'],
  stone: ['#dccab2', '#ceb99f', '#eaddc9', '#94785c'], jars: ['#d9cdb8', '#e6b04c', '#e58560', '#70a99d'],
};
/** Nome de textura de um restaurante: as da casinha não têm prefixo; as dos outros, sim. Todas só são baixadas quando ela entra lá. */
export const roomKey = (id: RoomId, name: string) => id === 'casa' ? name : `r-${id}-${name}`;
