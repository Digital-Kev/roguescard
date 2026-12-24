// Core engine types. Pure data — everything here must be JSON-serializable.

export type Suit = 'H' | 'S' | 'D' | 'C';
export type Rank =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10'
  | 'J' | 'Q' | 'K' | 'A' | 'JESTER' | '00';

export interface Card {
  id: string;
  rank: Rank;
  suit: Suit | null;
}

export type Difficulty = 'easy' | 'normal' | 'hard';
export type WinTarget = 50 | 75 | 100 | 200 | 300 | 'deck';
export type ValueMode = 'true' | 'fives';
export type CountMode = 'opponent' | 'all';
export type LossRule = 'keep' | 'discard';
/** How a computer player likes to play (weights in styles.ts). */
export type BotStyle = 'bold' | 'sneaky' | 'careful' | 'wild' | 'grudge';

/** One computer opponent. Without it, opponents get a stock name and no personality. */
export interface BotSpec {
  name: string;
  style: BotStyle;
  difficulty?: Difficulty;
  /** Points this opponent starts with. */
  headStart?: number;
}

export interface Settings {
  playerCount: number; // 2..12
  humanCount: number; // 1..playerCount (0 allowed for simulations)
  humanNames?: string[];
  difficulty: Difficulty;
  target: WinTarget;
  valueMode: ValueMode;
  countMode: CountMode;
  lossRule: LossRule;
  defenderScores: boolean;
  seed: number;
  /** Tutorial only: card ids to put on top of the shuffled pile, in dealing order (first id is dealt first). */
  preset?: string[];
  /** House rules: cards whose special power is off, so they fight as plain numbers. */
  off?: Rank[];
  /** The computer players, in seat order after the humans. */
  bots?: BotSpec[];
}

export interface Player {
  id: number;
  name: string;
  isHuman: boolean;
  difficulty: Difficulty;
  hand: Card[];
  row: (Card | null)[]; // 5 face-down slots
  score: number;
  style?: BotStyle;
  /** The last player to attack this one (only tracked for players with a style). */
  grudge?: number;
  /** Setup done (placed face-down cards). */
  ready: boolean;
}

export type Die = 'd6' | 'd20' | 'high' | 'low';

/** One die roll, for animation. */
export interface Roll {
  die: Die;
  value: number;
}

export type Side = 'attacker' | 'defender';

export interface BattleContext {
  attackerId: number;
  defenderId: number;
  /** Defender slot currently being fought. */
  slot: number;
  attackCard: Card;
  zeroCard: Card | null;
  /** Cards in this battle/war chain (attacker + defender cards). */
  pot: PotEntry[];
  /** Original defender who redirected with a 6 (may swap their 6). */
  redirectFrom: { playerId: number; slot: number } | null;
  /** Extra cards the attacker draws at refill (Zero to Hero). */
  extraDraw: number;
  /** Defender slots revealed in this war chain (cannot be targeted again). */
  revealed: number[];
  isWar: boolean;
  /** King swing: 'pending' after a first win, 'done' once used. */
  king: 'none' | 'available' | 'done';
  /** Slot index of the original King target (for neighbors). */
  kingOrigin: number;
  redirectUsed: boolean;
  /** Queen switch to perform at end of turn on this defender. */
  queenSwitch: number | null;
  /** Jack slap sequence awaiting a winner. */
  slap: SlapSetup | null;
}

export interface PotEntry {
  card: Card;
  owner: number;
  /** 'hand' cards are physically removed (in flight); 'row' cards still sit in the defender's slot. */
  from: 'hand' | 'row';
  slot?: number;
  /** The attacker already scored this card (a King's first win in "all cards" mode), so it doesn't pay them again. */
  scored?: boolean;
}

export interface SlapSetup {
  attackerId: number;
  defenderId: number;
  /** Flipped pairs, attacker half then defender half per step. */
  pairs: { a: Card; d: Card }[];
  /** Index of the first pair containing a trigger card (or last pair). */
  triggerIndex: number;
  hasTrigger: boolean;
}

export type Phase =
  | 'setup' // players choose face-down cards
  | 'attack' // current player picks card + target
  | 'redirect' // defender with a 6 chooses new target
  | 'redirectReplace' // defender may swap their 6 for a hand card
  | 'slap' // jack slap minigame awaiting result
  | 'kingSwing' // attacker picks left/right
  | 'war' // attacker picks a hand card + unrevealed slot
  | 'place' // a player places cards into empty slots
  | 'discardDown' // a player discards down to 5
  | 'over';

export interface GameState {
  settings: Settings;
  rng: number;
  players: Player[];
  draw: Card[];
  discard: Card[];
  current: number;
  phase: Phase;
  battle: BattleContext | null;
  /** Queue of players who must place face-down cards (refill). */
  placeQueue: { playerId: number; slots: number[] }[];
  /** Queue of players who must discard down. */
  discardQueue: number[];
  turn: number;
  winners: number[];
  /** Pile ran dry in 'deck' mode: end at end of turn. */
  endAfterTurn: boolean;
  totalCards: number;
  log: string[];
}

// ---- Actions (inputs) ----
export type Action =
  | { type: 'setupPlace'; playerId: number; cardIds: string[] }
  | { type: 'attack'; playerId: number; cardId: string; zeroId?: string; targetId: number; slot: number }
  | { type: 'redirect'; playerId: number; targetId: number; slot: number }
  | { type: 'redirectReplace'; playerId: number; cardId: string | null }
  | { type: 'slapResult'; winnerId: number; falseSlap?: boolean }
  | { type: 'kingSwing'; playerId: number; slot: number }
  | { type: 'warPlay'; playerId: number; cardId: string; zeroId?: string; slot: number }
  | { type: 'place'; playerId: number; cardIds: string[] }
  | { type: 'discardDown'; playerId: number; cardIds: string[] };

// ---- Pending decisions ----
export type Pending =
  | { kind: 'setupPlace'; playerId: number; count: 5 }
  | { kind: 'attack'; playerId: number }
  | { kind: 'redirect'; playerId: number; options: { targetId: number; slot: number }[] }
  | { kind: 'redirectReplace'; playerId: number }
  | { kind: 'slap'; playerId: number; setup: SlapSetup }
  | { kind: 'kingSwing'; playerId: number; slots: number[] }
  | { kind: 'war'; playerId: number; defenderId: number; slots: number[] }
  | { kind: 'place'; playerId: number; slots: number[]; count: number }
  | { kind: 'discardDown'; playerId: number; count: number }
  | { kind: 'over' };

// ---- Events (outputs for animation/audio) ----
export type Outcome = 'win' | 'lose' | 'tie' | 'void';

export interface ClashSide {
  card: Card;
  base: number;
  value: number;
  rolls: Roll[];
  ability: boolean; // ability active after stripping
  stripped: boolean;
  suitBonus: number;
}

export interface ClashResult {
  attacker: ClashSide;
  defender: ClashSide;
  reverse: boolean;
  outcome: Outcome; // from attacker's view
  /** Which rule decided it, for UI text. */
  reason: string;
  autoWin: 'zero' | 'ten-attacker' | 'ten-defender' | null;
  zeroCard: Card | null;
}

export type GameEvent =
  | { type: 'shuffle'; count: number }
  | { type: 'deal'; playerId: number; cardIds: string[] }
  | { type: 'placeFaceDown'; playerId: number; cardIds: string[]; slots: number[] }
  | { type: 'turnStart'; playerId: number }
  | { type: 'attack'; attackerId: number; defenderId: number; slot: number; card: Card; zeroCard: Card | null; isWar: boolean }
  | { type: 'reveal'; playerId: number; slot: number; card: Card }
  | { type: 'redirect'; fromId: number; toId: number; slot: number }
  | { type: 'clash'; attackerId: number; defenderId: number; result: ClashResult }
  | { type: 'slapStart'; setup: SlapSetup }
  | { type: 'slap'; winnerId: number; falseSlap: boolean }
  | { type: 'outcome'; outcome: Outcome; attackerId: number; defenderId: number; war: boolean; fullDefense?: boolean }
  | { type: 'war'; attackerId: number; defenderId: number; depth: number }
  | { type: 'score'; playerId: number; points: number; total: number; reason: string }
  | { type: 'kingSwing'; attackerId: number; defenderId: number }
  | { type: 'queenSwitch'; playerId: number }
  | { type: 'rowShuffle'; playerId: number }
  | { type: 'discard'; cardIds: string[] }
  | { type: 'draw'; playerId: number; cardIds: string[] }
  | { type: 'reshuffleDiscard'; count: number }
  | { type: 'returnToRow'; playerId: number; slot: number; cardId: string }
  | { type: 'gameOver'; winners: number[] }
  | { type: 'log'; text: string };
