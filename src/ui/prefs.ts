// Persistent preferences, stats and saved game (localStorage).
import type { GameState, Settings } from '../engine/types';
import { DEFAULT_SETTINGS } from '../engine/game';
import { newMeta, NEW_PROGRESS, type GameMeta, type Mode, type Progress } from '../progress/store';
import { DEFAULT_THEME } from '../themes/themes';

export type Speed = 'slow' | 'normal' | 'fast' | 'instant';

export interface Prefs {
  theme: string;
  music: number;
  sfx: number;
  muted: boolean;
  speed: Speed;
  /** 3D hologram battles; off = flat card battles, for older devices. */
  battles3d: boolean;
  lastSettings: Settings;
  /** Tutorial coach reads its tips aloud. */
  coachVoice: boolean;
  /** One-time Jester tips for special cards in real games. */
  jesterTips: boolean;
  /** Card ranks that already had a Jester tip. */
  seenTips: string[];
  /** The first-launch tutorial offer was answered. */
  tutorialOffered: boolean;
  /** Name shown to friends at an online table. */
  playerName: string;
  /** Larger text and card numbers. */
  bigText: boolean;
  /** A different colour for each suit. */
  fourColours: boolean;
  /** Computer players comment on the battles. */
  chatter: boolean;
  /** Which set of defaults these prefs were saved under (2 = Watercolor Spade default). */
  defaultsV?: number;
}

export interface Stats {
  played: number;
  won: number;
  bestScore: number;
  wars: number;
  slaps: number;
}

/** Set for a test build (VITE_TEST_LABEL): names it on the menu and keeps its saves apart from the live game's. */
export const TEST_LABEL: string = import.meta.env.VITE_TEST_LABEL ?? '';
// Both sites share one web address, so without its own prefix a test build would overwrite the real saves.
const ROOT = TEST_LABEL ? 'roguescard-test' : 'roguescard';
const K_PREFS = `${ROOT}.prefs.v1`;
const K_STATS = `${ROOT}.stats.v1`;
const K_SAVE = `${ROOT}.save.v1`;
const K_PROGRESS = `${ROOT}.progress.v1`;
/** Each mode keeps its own unfinished game. The normal one stays where older versions saved it. */
const saveKey = (m: Mode) => (m === 'normal' ? K_SAVE : `${K_SAVE}.${m}`);

export const DEFAULT_PREFS: Prefs = {
  theme: DEFAULT_THEME,
  defaultsV: 2,
  coachVoice: true,
  jesterTips: true,
  seenTips: [],
  tutorialOffered: false,
  music: 0.6,
  sfx: 0.8,
  muted: false,
  // Reduced-motion users start on Instant; the Settings choice wins after that.
  speed: typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'normal',
  battles3d: true,
  playerName: '',
  bigText: false,
  fourColours: false,
  chatter: true,
  lastSettings: DEFAULT_SETTINGS,
};

function read<T>(k: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(k);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

/** Saving is best effort: a browser with blocked or full storage must not break the game. */
function write(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* the game goes on, it just isn't remembered */
  }
}

export function loadPrefs(): Prefs {
  // Check the stored version, not the merged one (the merge fills defaultsV from DEFAULT_PREFS).
  const stored = read<Partial<Prefs>>(K_PREFS, {});
  const p = read<Prefs>(K_PREFS, DEFAULT_PREFS);
  // One-time move to the new default: prefs saved before it existed still say 'classic'
  // (the old default), so switch them once. Picking Classic again afterwards sticks.
  if (stored.theme !== undefined && (stored.defaultsV ?? 1) < 2) return { ...p, theme: p.theme === 'classic' ? DEFAULT_THEME : p.theme, defaultsV: 2 };
  return p;
}
export const savePrefs = (p: Prefs) => write(K_PREFS, p);
export const loadStats = () => read<Stats>(K_STATS, { played: 0, won: 0, bestScore: 0, wars: 0, slaps: 0 });
export const saveStats = (s: Stats) => write(K_STATS, s);

export interface SavedGame {
  state: GameState;
  meta: GameMeta;
}

/** Progress; the first time, wins and slaps carry over from the old statistics. */
export function loadProgress(): Progress {
  const old = loadStats();
  return read<Progress>(K_PROGRESS, { ...NEW_PROGRESS, wins: old.won, slaps: old.slaps });
}
export const saveProgress = (p: Progress) => write(K_PROGRESS, p);

export function loadSave(mode: Mode = 'normal'): SavedGame | null {
  try {
    const raw = localStorage.getItem(saveKey(mode));
    if (!raw) return null;
    const state = JSON.parse(raw) as GameState;
    if (state.phase === 'over') return null;
    // games saved by older versions have no record beside them
    return { state, meta: { ...read(`${saveKey(mode)}.meta`, newMeta()), mode } };
  } catch {
    return null;
  }
}
export function saveGame(s: GameState, meta: GameMeta) {
  write(saveKey(meta.mode), s);
  write(`${saveKey(meta.mode)}.meta`, meta);
}
export function clearSave(mode: Mode = 'normal') {
  try {
    localStorage.removeItem(saveKey(mode));
    localStorage.removeItem(`${saveKey(mode)}.meta`);
  } catch {
    /* nothing was saved */
  }
}

/** A random secret that lets this device return to its seat at an online table. It says nothing about the player. */
export function deviceToken(): string {
  const key = `${ROOT}.device.v1`;
  const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    const t = localStorage.getItem(key) ?? fresh();
    localStorage.setItem(key, t);
    return t;
  } catch {
    return fresh();
  }
}

export function speedFactor(s: Speed): number {
  return { slow: 1.5, normal: 1, fast: 0.45, instant: 0 }[s];
}
