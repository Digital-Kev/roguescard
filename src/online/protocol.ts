// Messages between a player's device and a game room.
import type { Action, Difficulty, GameEvent, GameState, Rank, WinTarget } from '../engine/types';

export interface RoomOptions {
  /** Computer players added to the people at the table. */
  bots: number;
  difficulty: Difficulty;
  target: WinTarget;
  countMode: 'opponent' | 'all';
  off: Rank[];
}

export interface SeatInfo {
  name: string;
  online: boolean;
  bot: boolean;
}

export interface SlapReport {
  /** Slapped before a trigger card showed, and at which pair. */
  early: boolean;
  at: number;
  /** Reaction time measured on the player's own device, so a slow connection is no handicap. */
  ms: number;
}

export type ToServer =
  | { t: 'join'; name: string; token: string }
  | { t: 'options'; options: RoomOptions }
  | { t: 'start' }
  | { t: 'act'; action: Action }
  | { t: 'slap'; report: SlapReport }
  | { t: 'leave' };

export type ToClient =
  | { t: 'room'; code: string; seats: SeatInfo[]; you: number; host: number; options: RoomOptions; playing: boolean }
  /** `sync`: a fresh picture of the table (joining or coming back), not a new move. */
  | { t: 'game'; game: number; n: number; state: GameState; events: GameEvent[]; sync: boolean }
  | { t: 'error'; text: string };

export const MAX_SEATS = 8;
export const DEFAULT_OPTIONS: RoomOptions = { bots: 0, difficulty: 'normal', target: 100, countMode: 'opponent', off: [] };
/** Letters and digits that can't be mistaken for each other. */
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const cleanCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
