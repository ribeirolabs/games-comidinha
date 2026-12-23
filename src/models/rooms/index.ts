import { arvore } from './arvore';
import { casa } from './casa';
import { castelo } from './castelo';
import { espaco } from './espaco';
import { fazenda } from './fazenda';
import { mar } from './mar';
import { neve } from './neve';
import { praia } from './praia';
import { trem } from './trem';
import type { Room, RoomId } from './types';

/** Na ordem em que abrem. */
export const ROOMS: Record<RoomId, Room> = { casa, praia, fazenda, neve, arvore, trem, castelo, mar, espaco };
export const ROOM_IDS = Object.keys(ROOMS) as RoomId[];
