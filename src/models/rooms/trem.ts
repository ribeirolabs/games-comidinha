import { casa } from './casa';
import { LOOK_CASA, type Room } from './types';

export const trem: Room = { ...casa, id: 'trem', hearts: 42, look: { ...LOOK_CASA, id: 'trem' } };
