import { casa } from './casa';
import { LOOK_CASA, type Room } from './types';

export const praia: Room = { ...casa, id: 'praia', hearts: 4, look: { ...LOOK_CASA, id: 'praia' } };
