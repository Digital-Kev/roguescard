// Persistent preferences, stats and saved game (localStorage).
import type { GameState, Settings } from '../engine/types';
import { DEFAULT_SETTINGS } from '../engine/game';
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

export function loadSave(): GameState | null {
  try {
    const raw = localStorage.getItem(K_SAVE);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    return s.phase === 'over' ? null : s;
  } catch {
    return null;
  }
}
export const saveGame = (s: GameState) => write(K_SAVE, s);
export function clearSave() {
  try {
    localStorage.removeItem(K_SAVE);
  } catch {
    /* nothing was saved */
  }
}

export function speedFactor(s: Speed): number {
  return { slow: 1.5, normal: 1, fast: 0.45, instant: 0 }[s];
}
