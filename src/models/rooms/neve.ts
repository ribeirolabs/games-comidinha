import { casa } from './casa';
import { LOOK_CASA, type Room } from './types';

export const neve: Room = { ...casa, id: 'neve', hearts: 18, look: { ...LOOK_CASA, id: 'neve' } };
