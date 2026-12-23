import { casa } from './casa';
import { LOOK_CASA, type Room } from './types';

export const mar: Room = { ...casa, id: 'mar', hearts: 72, look: { ...LOOK_CASA, id: 'mar' } };
