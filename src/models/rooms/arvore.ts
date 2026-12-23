import { casa } from './casa';
import { LOOK_CASA, type Room } from './types';

export const arvore: Room = { ...casa, id: 'arvore', hearts: 30, look: { ...LOOK_CASA, id: 'arvore' } };
