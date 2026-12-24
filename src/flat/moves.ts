// Flat battles: how each card attacks and guards when 3D is switched off. Data only.
import type { Rank } from '../engine/types';
import type { ArtName } from './art';

export interface FlatMove {
  /** throw = something flies over; swing = a weapon turns from the card; roll = along the table;
   *  drop = falls on the target; claw / slap = the card steps in; wave = rings run across; leap = the card itself jumps. */
  how: 'throw' | 'swing' | 'roll' | 'drop' | 'claw' | 'slap' | 'wave' | 'leap';
  art: ArtName;
  /** Pieces used (three orbs, five cards, two swords…). */
  n?: number;
  /** Full turns a thrown piece makes on its way. */
  spin?: number;
  /** Size as a share of the card width. */
  size?: number;
}

export const FLAT_MOVES: Record<Rank, FlatMove> = {
  JESTER: { how: 'throw', art: 'die', spin: 2, size: 0.62 },
  A: { how: 'throw', art: 'lance', size: 1.25 },
  K: { how: 'swing', art: 'sword', size: 1.7 },
  Q: { how: 'throw', art: 'magic', spin: 1, size: 0.75 },
  J: { how: 'slap', art: 'hand', size: 1.05 },
  '10': { how: 'drop', art: 'crown', size: 1.05 },
  '9': { how: 'claw', art: 'claws', size: 1.25 },
  '8': { how: 'throw', art: 'cards', n: 4, spin: 2, size: 0.42 },
  '7': { how: 'wave', art: 'staff', size: 1.3 },
  '6': { how: 'throw', art: 'shield', spin: 3, size: 0.7 },
  '5': { how: 'swing', art: 'sabre', size: 1.5 },
  '4': { how: 'roll', art: 'ball', spin: 2, size: 0.6 },
  '3': { how: 'throw', art: 'orb', n: 3, size: 0.38 },
  '2': { how: 'swing', art: 'sword', n: 2, size: 1.35 },
  '1': { how: 'throw', art: 'd20', spin: 2, size: 0.6 },
  '0': { how: 'leap', art: 'star', size: 1.2 },
  '00': { how: 'drop', art: 'halo', n: 2, size: 1.35 },
};

/** What a winning blow does to the whole screen, on top of the shared light, shockwave and shake (screen.ts). */
export type Blast =
  | 'shards' | 'confetti' | 'sparks' | 'crack' | 'rays' | 'lance' | 'cut' | 'backcut' | 'cross' | 'claws' | 'bolts' | 'pillar' | 'heaven'
  | 'waves' | 'nova' | 'hand' | 'd20' | 'dome' | 'cards' | 'dice' | 'crowns' | 'stars' | 'halos' | 'quake';
export const FLAT_BLAST: Record<Rank, Blast[]> = {
  JESTER: ['confetti', 'dice'],
  A: ['lance', 'sparks', 'rays'],
  K: ['cut', 'crack', 'shards'],
  Q: ['stars', 'rays', 'sparks'],
  J: ['hand', 'crack'],
  '10': ['pillar', 'crowns'],
  '9': ['claws', 'shards'],
  '8': ['cards', 'sparks'],
  '7': ['waves', 'sparks'],
  '6': ['dome', 'rays', 'shards'],
  '5': ['backcut', 'waves', 'shards'],
  '4': ['quake', 'crack', 'shards'],
  '3': ['bolts', 'sparks'],
  '2': ['cross', 'shards'],
  '1': ['d20', 'confetti'],
  '0': ['nova', 'shards'],
  '00': ['heaven', 'halos'],
};

/** What a card holds up when it is attacked. */
export const FLAT_GUARD: Record<Rank, ArtName> = {
  JESTER: 'star', A: 'shield', K: 'sword', Q: 'magic', J: 'hand', '10': 'shield', '9': 'shield', '8': 'cards', '7': 'staff',
  '6': 'shield', '5': 'sabre', '4': 'ball', '3': 'orb', '2': 'sword', '1': 'shield', '0': 'star', '00': 'halo',
};
