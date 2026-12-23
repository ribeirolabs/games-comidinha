import { casa } from './casa';
import { fazenda } from './fazenda';
import { neve } from './neve';
import { praia } from './praia';
import type { Room, RoomId } from './types';

export const ROOMS: Record<RoomId, Room> = { casa, praia, fazenda, neve };
export const ROOM_IDS = Object.keys(ROOMS) as RoomId[];
