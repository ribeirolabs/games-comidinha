import { casa } from './casa';
import { LOOK_CASA, type Room } from './types';

export const fazenda: Room = { ...casa, id: 'fazenda', hearts: 10, look: { ...LOOK_CASA, id: 'fazenda' } };
