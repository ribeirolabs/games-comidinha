import { casa } from './casa';
import { LOOK_CASA, type Room } from './types';

export const castelo: Room = { ...casa, id: 'castelo', hearts: 56, look: { ...LOOK_CASA, id: 'castelo' } };
