// THE single place that orders special effects (Spec §5.1).
// To retune the game, reorder PRIORITY or edit ROLES / NULLIFIERS below.
import type { Card, Rank } from './types';

export type Stage =
  | 'zeroCombo' // attacker played a 0 combo → auto win
  | 'nineLives' // defender revealed an active 9 → void
  | 'nullify' // 7 / 4 / 00 strip the opponent's ability
  | 'tenWins' // an active 10 auto-wins (10 vs 10 ties)
  | 'redirect' // defender's 6 redirects the attack
  | 'slap' // an active J on either side starts the slap minigame
  | 'values'; // value effects, suit bonus, reverse, compare

export const PRIORITY: Stage[] = ['zeroCombo', 'nineLives', 'nullify', 'tenWins', 'redirect', 'slap', 'values'];

type RoleSet = { attack: boolean; defense: boolean };

/** Which roles each card's ability fires in. */
export const ROLES: Record<Rank, RoleSet> = {
  JESTER: { attack: true, defense: true },
  A: { attack: true, defense: true },
  K: { attack: true, defense: false },
  Q: { attack: true, defense: false },
  J: { attack: true, defense: true }, // slap on attack or defense (user decision, Dec 2026)
  '10': { attack: true, defense: true },
  '9': { attack: false, defense: true },
  '8': { attack: true, defense: true },
  '7': { attack: true, defense: true },
  '6': { attack: false, defense: true },
  '5': { attack: true, defense: true },
  '4': { attack: true, defense: true },
  '3': { attack: true, defense: true },
  '2': { attack: true, defense: true },
  '1': { attack: true, defense: true },
  '0': { attack: false, defense: false }, // only as a combo (handled by zeroCombo)
  '00': { attack: true, defense: false },
};

/** Turn-level abilities that act as plain numbers during a war. */
export const PLAIN_IN_WAR: Rank[] = ['K', 'Q', 'J', '6'];

/** Cards that strip the opponent's ability. */
export const NULLIFIERS: Rank[] = ['7', '4', '00'];

/** House rules: a power that is switched off never fires, in any role. */
export function powerOff(rank: Rank, off?: Rank[]): boolean {
  return !!off?.includes(rank);
}

export function hasRoleAbility(card: Card, role: 'attack' | 'defense', isWar: boolean, off?: Rank[]): boolean {
  if (powerOff(card.rank, off)) return false;
  if (isWar && PLAIN_IN_WAR.includes(card.rank)) return false;
  return ROLES[card.rank][role];
}

export interface AbilityState {
  aActive: boolean;
  dActive: boolean;
  aStripped: boolean;
  dStripped: boolean;
}

/** Applies the nullify stage: both nullifiers → both stripped. */
export function nullify(a: Card, d: Card, isWar: boolean, off?: Rank[]): AbilityState {
  const aRaw = hasRoleAbility(a, 'attack', isWar, off);
  const dRaw = hasRoleAbility(d, 'defense', isWar, off);
  const aNull = aRaw && NULLIFIERS.includes(a.rank);
  const dNull = dRaw && NULLIFIERS.includes(d.rank);
  const aStripped = aRaw && dNull;
  const dStripped = dRaw && aNull;
  return { aActive: aRaw && !aStripped, dActive: dRaw && !dStripped, aStripped, dStripped };
}
