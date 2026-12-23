import { casa } from './casa';
import { LOOK_CASA, type Room } from './types';

export const espaco: Room = { ...casa, id: 'espaco', hearts: 90, look: { ...LOOK_CASA, id: 'espaco' } };
