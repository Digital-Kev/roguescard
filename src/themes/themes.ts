// 21 themes as data. Each sets CSS variables, a hologram style and a music preset.
// All designs are original; "classic" ones are inspired by general card-making traditions.
// The first theme is the default: Watercolor Spade, built from the game's logo.
import logoUrl from '../assets/logo.svg';

export type HoloStyle =
  | 'scan' | 'rays' | 'ghost' | 'ink' | 'vector' | 'steam' | 'paint' | 'pixel' | 'stars' | 'smoke'
  | 'hud' | 'glitch' | 'jelly' | 'divine' | 'sigil' | 'speed' | 'pow' | 'atomic' | 'flame' | 'scribble';

export type Drums = 'none' | 'soft' | 'four' | 'chip' | 'swing' | 'bossa' | 'waltz' | 'rock' | 'funk';
export type Osc = 'sine' | 'triangle' | 'square' | 'sawtooth' | 'fmsine' | 'amsine' | 'fatsawtooth' | 'fmsquare' | 'pulse';

export interface MusicPreset {
  bpm: number;
  root: string; // e.g. 'C3'
  scale: number[]; // semitone offsets
  progression: number[]; // scale degrees (0-based) per bar
  lead: Osc;
  pad: Osc;
  bass: Osc;
  drums: Drums;
  swing: number; // 0..0.5
  arp: 'up' | 'down' | 'updown' | 'random' | 'sparse';
  meter: 3 | 4;
  reverb: number; // 0..1 wet
  bright: number; // filter cutoff Hz for pad
}

export interface ThemeSpec {
  id: string;
  name: string;
  group: 'house' | 'classic' | 'style';
  blurb: string;
  vars: Record<string, string>;
  holo: { style: HoloStyle; a: string; b: string };
  music: MusicPreset;
  /** Glyph set for face cards. */
  glyphs?: Partial<Record<'K' | 'Q' | 'J' | 'JESTER' | 'A' | '00' | '0', string>>;
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const MIXO = [0, 2, 4, 5, 7, 9, 10];
const HARM = [0, 2, 3, 5, 7, 8, 11];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const PHRYG = [0, 1, 3, 5, 7, 8, 10];
const PENTA = [0, 2, 4, 7, 9, 12, 14];
const BLUES = [0, 3, 5, 6, 7, 10, 12];

const serif = "'Georgia', 'Times New Roman', serif";
const sans = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const mono = "'Consolas', 'Courier New', monospace";
const display = "'Trebuchet MS', 'Segoe UI', sans-serif";
const kid = "'Comic Sans MS', 'Chalkboard SE', 'Segoe Print', cursive";
const fancy = "'Palatino Linotype', 'Book Antiqua', Palatino, serif";

export const DEFAULT_THEME = 'spade';

export const THEMES: ThemeSpec[] = [
  // ---------------- house style (default) ----------------
  {
    id: 'spade', name: 'Watercolor Spade', group: 'house',
    blurb: 'The house look, from the game logo: blue and violet paint washes on warm paper.',
    vars: {
      '--bg': '#f7f1e6',
      '--table': 'radial-gradient(circle at 22% 28%, rgba(143,193,232,.45) 0 16%, transparent 38%), radial-gradient(circle at 78% 68%, rgba(199,166,232,.42) 0 18%, transparent 42%), radial-gradient(circle at 60% 18%, rgba(63,111,181,.12) 0 10%, transparent 30%), radial-gradient(circle at 30% 85%, rgba(106,63,181,.1) 0 12%, transparent 34%), #f7f1e6',
      '--card-bg': '#fffdf8', '--card-ink': '#2b3550', '--card-border': '#d9d2e6', '--suit-red': '#b8406a', '--suit-black': '#2b3a6b',
      '--special-ink': '#6a3fb5', '--accent-ink': '#2f5a9e', '--title-ink': '#3f6fb5', '--on-accent': '#ffffff',
      '--accent': '#3f6fb5', '--accent2': '#8a5cd6', '--ui-bg': 'rgba(255,253,248,.92)', '--ui-ink': '#2b3550',
      '--font-card': fancy, '--font-ui': sans, '--radius': '14px',
      '--back': `url("${logoUrl}") center/62% no-repeat, radial-gradient(circle at 30% 30%, rgba(143,193,232,.55), transparent 60%), radial-gradient(circle at 70% 72%, rgba(199,166,232,.55), transparent 60%), #f7f1e6`,
      '--back-border': '#b9c8e6',
    },
    holo: { style: 'paint', a: '#6a3fb5', b: '#3f6fb5' },
    music: { bpm: 80, root: 'D3', scale: LYDIAN, progression: [0, 4, 5, 3], lead: 'triangle', pad: 'sine', bass: 'sine', drums: 'soft', swing: 0.1, arp: 'updown', meter: 4, reverb: 0.5, bright: 1700 },
  },
  // ---------------- classic-inspired ----------------
  {
    id: 'classic', name: 'Classic Casino (Original)', group: 'classic',
    blurb: 'The original default look. Green felt, ivory stock, crisp red and black — the table everyone knows.',
    vars: {
      '--bg': '#0b2a1c', '--table': 'radial-gradient(ellipse at center, #1f6b45 0%, #134a2f 60%, #0b2a1c 100%)',
      '--card-bg': '#fbf8ef', '--card-ink': '#1b1b1b', '--card-border': '#d8d0bd', '--suit-red': '#c8102e', '--suit-black': '#161616',
      '--special-ink': '#b8860b', '--accent': '#f2c14e', '--accent2': '#4ee1f2', '--ui-bg': 'rgba(6,30,18,.85)', '--ui-ink': '#f4efe0',
      '--font-card': serif, '--font-ui': sans, '--radius': '10px',
      '--back': 'repeating-linear-gradient(45deg,#9b1c1c 0 6px,#7a1010 6px 12px)', '--back-border': '#fbf8ef',
    },
    holo: { style: 'scan', a: '#4ee1f2', b: '#f2c14e' },
    music: { bpm: 96, root: 'D3', scale: DORIAN, progression: [0, 3, 4, 0], lead: 'fmsine', pad: 'amsine', bass: 'triangle', drums: 'swing', swing: 0.3, arp: 'sparse', meter: 4, reverb: 0.3, bright: 1800 },
  },
  {
    id: 'deco', name: 'Art Deco Gold', group: 'classic',
    blurb: 'Black lacquer, gilded fans and stepped geometry from a 1920s ballroom.',
    vars: {
      '--bg': '#0c0c0c', '--table': 'repeating-conic-gradient(from 0deg at 50% 110%, #141414 0deg 6deg, #1b1a16 6deg 12deg)',
      '--card-bg': '#141414', '--card-ink': '#e6c770', '--card-border': '#c9a54a', '--suit-red': '#e6a15a', '--suit-black': '#e6c770',
      '--accent': '#e6c770', '--accent2': '#fff1c1', '--ui-bg': 'rgba(10,10,10,.9)', '--ui-ink': '#f1dfa6',
      '--font-card': "'Didot', 'Bodoni MT', " + serif, '--font-ui': "'Century Gothic', " + sans, '--radius': '4px',
      '--back': 'repeating-radial-gradient(circle at 50% 100%, #1a1a1a 0 8px, #c9a54a 8px 9px)', '--back-border': '#c9a54a',
    },
    holo: { style: 'rays', a: '#ffd86b', b: '#fff6d6' },
    music: { bpm: 110, root: 'F3', scale: MIXO, progression: [0, 5, 1, 4], lead: 'square', pad: 'triangle', bass: 'triangle', drums: 'swing', swing: 0.4, arp: 'updown', meter: 4, reverb: 0.25, bright: 2400 },
  },
  {
    id: 'victorian', name: 'Victorian Ornate', group: 'classic',
    blurb: 'Burgundy velvet and filigree borders, like a parlour deck under gaslight.',
    vars: {
      '--bg': '#2a0b12', '--table': 'radial-gradient(ellipse at center, #6b1a2b 0%, #3d0d18 70%, #22060c 100%)',
      '--card-bg': '#f3e9d2', '--card-ink': '#3b1d12', '--card-border': '#8a6a3a', '--suit-red': '#8b0f1f', '--suit-black': '#2b1a10',
      '--special-ink': '#8a6420', '--accent': '#d8b26a', '--accent2': '#f0d9a8', '--ui-bg': 'rgba(40,8,16,.88)', '--ui-ink': '#f3e2c0',
      '--font-card': fancy, '--font-ui': fancy, '--radius': '12px',
      '--back': 'radial-gradient(circle at 50% 50%, #8b0f1f 0 20%, transparent 21%), repeating-linear-gradient(0deg,#5a0c18 0 4px,#6e1220 4px 8px)', '--back-border': '#d8b26a',
    },
    holo: { style: 'ghost', a: '#f0d9a8', b: '#c08a5a' },
    music: { bpm: 84, root: 'A2', scale: HARM, progression: [0, 3, 4, 4], lead: 'triangle', pad: 'sine', bass: 'sine', drums: 'waltz', swing: 0, arp: 'up', meter: 3, reverb: 0.45, bright: 1400 },
  },
  {
    id: 'woodblock', name: 'Ukiyo Woodblock', group: 'classic',
    blurb: 'Indigo waves and washi paper, printed in flat layered blocks.',
    vars: {
      '--bg': '#13233f', '--table': 'radial-gradient(circle at 20% 120%, #2f5d8a 0 20%, transparent 21%), radial-gradient(circle at 80% 120%, #2f5d8a 0 25%, transparent 26%), #1b3358',
      '--card-bg': '#f2e6cf', '--card-ink': '#1d2a44', '--card-border': '#1d2a44', '--suit-red': '#c2412d', '--suit-black': '#1d2a44',
      '--special-ink': '#c4841c', '--accent': '#e0a33a', '--accent2': '#f2e6cf', '--ui-bg': 'rgba(18,30,55,.9)', '--ui-ink': '#f2e6cf',
      '--font-card': fancy, '--font-ui': sans, '--radius': '3px',
      '--back': 'repeating-radial-gradient(circle at 0 100%, #2f5d8a 0 6px, #f2e6cf 6px 8px, #1d2a44 8px 12px)', '--back-border': '#c2412d',
    },
    holo: { style: 'ink', a: '#e8e0cc', b: '#c2412d' },
    music: { bpm: 80, root: 'D3', scale: PENTA, progression: [0, 2, 3, 0], lead: 'triangle', pad: 'sine', bass: 'sine', drums: 'soft', swing: 0, arp: 'sparse', meter: 4, reverb: 0.5, bright: 1600 },
  },
  {
    id: 'flat', name: 'Flat Modern', group: 'classic',
    blurb: 'Clean shapes, bold flat color and rounded geometry. Pure clarity.',
    vars: {
      '--bg': '#eef1f6', '--table': 'linear-gradient(160deg, #dfe6f1, #c9d4e6)',
      '--card-bg': '#ffffff', '--card-ink': '#22303f', '--card-border': '#ffffff', '--suit-red': '#ef476f', '--suit-black': '#26547c',
      '--accent-ink': '#04805f', '--title-ink': '#04805f', '--on-accent': '#0d2b22', '--accent': '#06d6a0', '--accent2': '#ffd166', '--ui-bg': 'rgba(255,255,255,.92)', '--ui-ink': '#22303f',
      '--font-card': sans, '--font-ui': sans, '--radius': '14px',
      '--back': 'linear-gradient(135deg, #26547c 0 50%, #ef476f 50% 100%)', '--back-border': '#ffffff',
    },
    holo: { style: 'vector', a: '#06d6a0', b: '#118ab2' },
    music: { bpm: 118, root: 'C3', scale: MAJOR, progression: [0, 4, 5, 3], lead: 'sine', pad: 'triangle', bass: 'triangle', drums: 'four', swing: 0, arp: 'up', meter: 4, reverb: 0.2, bright: 3000 },
  },
  {
    id: 'steampunk', name: 'Steampunk Brass', group: 'classic',
    blurb: 'Riveted copper, ticking gears and pressure gauges.',
    vars: {
      '--bg': '#1e140c', '--table': 'radial-gradient(circle at center, #4a3222 0%, #2a1b10 70%), #2a1b10',
      '--card-bg': '#e9d8b4', '--card-ink': '#3a2414', '--card-border': '#a8692e', '--suit-red': '#a3341e', '--suit-black': '#3a2414',
      '--special-ink': '#a8641c', '--accent': '#d08a3c', '--accent2': '#7fd1c4', '--ui-bg': 'rgba(35,22,12,.9)', '--ui-ink': '#f0dcb4',
      '--font-card': "'Rockwell', " + serif, '--font-ui': "'Rockwell', " + serif, '--radius': '6px',
      '--back': 'repeating-conic-gradient(#a8692e 0 15deg, #6e4019 15deg 30deg)', '--back-border': '#d08a3c',
    },
    holo: { style: 'steam', a: '#7fd1c4', b: '#d08a3c' },
    music: { bpm: 100, root: 'E2', scale: MINOR, progression: [0, 5, 6, 4], lead: 'square', pad: 'fmsquare', bass: 'sawtooth', drums: 'rock', swing: 0.1, arp: 'down', meter: 4, reverb: 0.25, bright: 1200 },
  },
  {
    id: 'watercolor', name: 'Watercolor Wash', group: 'classic',
    blurb: 'Soft pastel blooms bleeding into textured paper.',
    vars: {
      '--bg': '#f4efe7', '--table': 'radial-gradient(circle at 25% 30%, #f9d5e5 0 18%, transparent 40%), radial-gradient(circle at 75% 60%, #c9e4de 0 20%, transparent 45%), radial-gradient(circle at 50% 90%, #d6e4f0 0 20%, transparent 50%), #f7f2ea',
      '--card-bg': '#fffdf8', '--card-ink': '#4a4a5a', '--card-border': '#e9e1d4', '--suit-red': '#d97a8a', '--suit-black': '#5a6c8a',
      '--accent-ink': '#40705f', '--title-ink': '#40705f', '--on-accent': '#1d332b', '--accent': '#8bb8a8', '--accent2': '#e8a0b4', '--ui-bg': 'rgba(255,253,248,.9)', '--ui-ink': '#4a4a5a',
      '--font-card': "'Segoe Script', 'Brush Script MT', " + serif, '--font-ui': serif, '--radius': '16px',
      '--back': 'radial-gradient(circle at 30% 30%, #f9d5e5, transparent 60%), radial-gradient(circle at 70% 70%, #c9e4de, transparent 60%), #fffdf8', '--back-border': '#e9e1d4',
    },
    holo: { style: 'paint', a: '#e8a0b4', b: '#8bb8a8' },
    music: { bpm: 72, root: 'F3', scale: LYDIAN, progression: [0, 1, 4, 0], lead: 'sine', pad: 'sine', bass: 'sine', drums: 'none', swing: 0, arp: 'updown', meter: 4, reverb: 0.6, bright: 1500 },
  },
  {
    id: 'pixel', name: '16‑Bit Pixel', group: 'classic',
    blurb: 'Chunky pixels, hard shadows and a cartridge soundtrack.',
    vars: {
      '--bg': '#1a1c2c', '--table': 'linear-gradient(#29366f 50%, #333c57 50%) 0 0/8px 8px, #29366f',
      '--card-bg': '#f4f4f4', '--card-ink': '#1a1c2c', '--card-border': '#1a1c2c', '--suit-red': '#b13e53', '--suit-black': '#1a1c2c',
      '--special-ink': '#c9781f', '--accent': '#ffcd75', '--accent2': '#73eff7', '--ui-bg': 'rgba(26,28,44,.95)', '--ui-ink': '#f4f4f4',
      '--font-card': mono, '--font-ui': mono, '--radius': '0px',
      '--back': 'conic-gradient(#3b5dc9 25%, #41a6f6 0 50%, #3b5dc9 0 75%, #41a6f6 0) 0 0/12px 12px', '--back-border': '#1a1c2c',
    },
    holo: { style: 'pixel', a: '#73eff7', b: '#ffcd75' },
    music: { bpm: 140, root: 'A2', scale: MINOR, progression: [0, 5, 2, 6], lead: 'square', pad: 'pulse', bass: 'triangle', drums: 'chip', swing: 0, arp: 'up', meter: 4, reverb: 0.05, bright: 4000 },
  },
  {
    id: 'cosmic', name: 'Cosmic Nebula', group: 'classic',
    blurb: 'Deep space gradients, scattered stars and slow orbital drift.',
    vars: {
      '--bg': '#05040f', '--table': 'radial-gradient(1px 1px at 20% 30%, #fff, transparent), radial-gradient(1px 1px at 70% 80%, #fff, transparent), radial-gradient(2px 2px at 40% 70%, #bcd, transparent), radial-gradient(ellipse at 30% 40%, #3a1c71 0%, transparent 50%), radial-gradient(ellipse at 70% 60%, #0f4c75 0%, transparent 55%), #05040f',
      '--card-bg': '#0e0b24', '--card-ink': '#e8e6ff', '--card-border': '#6c5ce7', '--suit-red': '#ff6b9d', '--suit-black': '#8be9fd',
      '--accent': '#a29bfe', '--accent2': '#8be9fd', '--ui-bg': 'rgba(10,8,30,.88)', '--ui-ink': '#e8e6ff',
      '--font-card': display, '--font-ui': display, '--radius': '12px',
      '--back': 'radial-gradient(circle at 30% 30%, #6c5ce7, transparent 50%), radial-gradient(circle at 70% 70%, #ff6b9d, transparent 50%), #0e0b24', '--back-border': '#a29bfe',
    },
    holo: { style: 'stars', a: '#a29bfe', b: '#8be9fd' },
    music: { bpm: 64, root: 'C3', scale: LYDIAN, progression: [0, 4, 1, 5], lead: 'sine', pad: 'fatsawtooth', bass: 'sine', drums: 'none', swing: 0, arp: 'sparse', meter: 4, reverb: 0.7, bright: 900 },
  },
  {
    id: 'noir', name: 'Noir Ink', group: 'classic',
    blurb: 'Black, white and one shot of red. Rain on the window.',
    vars: {
      '--bg': '#0a0a0a', '--table': 'repeating-linear-gradient(100deg, #111 0 40px, #161616 40px 80px)',
      '--card-bg': '#f5f5f5', '--card-ink': '#0a0a0a', '--card-border': '#0a0a0a', '--suit-red': '#d0021b', '--suit-black': '#0a0a0a',
      '--accent': '#d0021b', '--accent2': '#f5f5f5', '--ui-bg': 'rgba(10,10,10,.92)', '--ui-ink': '#f5f5f5',
      '--font-card': "'Courier New', " + mono, '--font-ui': "'Courier New', " + mono, '--radius': '2px',
      '--back': 'linear-gradient(45deg, #0a0a0a 45%, #d0021b 45% 55%, #0a0a0a 55%)', '--back-border': '#f5f5f5',
    },
    holo: { style: 'smoke', a: '#f5f5f5', b: '#d0021b' },
    music: { bpm: 88, root: 'E2', scale: BLUES, progression: [0, 2, 0, 4], lead: 'triangle', pad: 'sine', bass: 'triangle', drums: 'swing', swing: 0.45, arp: 'sparse', meter: 4, reverb: 0.4, bright: 1100 },
  },
  // ---------------- requested styles ----------------
  {
    id: 'cyberanime', name: 'Retro Anime Cyberpunk', group: 'style',
    blurb: '90s cel anime meets neon megacity: magenta, cyan and HUD brackets.',
    vars: {
      '--bg': '#0d0221', '--table': 'linear-gradient(transparent 95%, rgba(0,255,255,.15) 95%) 0 0/100% 24px, radial-gradient(ellipse at 50% 120%, #ff2a6d 0%, #261447 50%, #0d0221 100%)',
      '--card-bg': '#170a32', '--card-ink': '#f5f5ff', '--card-border': '#05d9e8', '--suit-red': '#ff2a6d', '--suit-black': '#05d9e8',
      '--accent': '#ff2a6d', '--accent2': '#05d9e8', '--ui-bg': 'rgba(13,2,33,.9)', '--ui-ink': '#d1f7ff',
      '--font-card': display, '--font-ui': display, '--radius': '2px',
      '--back': 'linear-gradient(135deg, transparent 40%, #ff2a6d 40% 45%, transparent 45%), linear-gradient(transparent 50%, rgba(5,217,232,.25) 50%) 0 0/100% 4px, #170a32', '--back-border': '#05d9e8',
    },
    holo: { style: 'hud', a: '#05d9e8', b: '#ff2a6d' },
    music: { bpm: 108, root: 'F2', scale: DORIAN, progression: [0, 3, 6, 4], lead: 'fmsquare', pad: 'fatsawtooth', bass: 'square', drums: 'funk', swing: 0.15, arp: 'updown', meter: 4, reverb: 0.3, bright: 2200 },
  },
  {
    id: 'synthwave', name: 'Neon Synthwave Glitch', group: 'style',
    blurb: 'Sunset grid, chrome type and chromatic glitches.',
    vars: {
      '--bg': '#120024', '--table': 'linear-gradient(transparent 0 70%, #ff00a0 70% 70.5%, transparent 70.5%), repeating-linear-gradient(90deg, rgba(255,0,160,.35) 0 1px, transparent 1px 40px), linear-gradient(#1a0033, #3d0066 60%, #ff6a00 100%)',
      '--card-bg': '#1a0033', '--card-ink': '#ffffff', '--card-border': '#ff00a0', '--suit-red': '#ff3cac', '--suit-black': '#2bd2ff',
      '--accent': '#ff00a0', '--accent2': '#2bd2ff', '--ui-bg': 'rgba(18,0,36,.88)', '--ui-ink': '#ffe6ff',
      '--font-card': "'Impact', " + display, '--font-ui': display, '--radius': '6px',
      '--back': 'linear-gradient(#ff6a00 0 30%, transparent 30%), repeating-linear-gradient(0deg, #ff00a0 0 2px, #1a0033 2px 10px)', '--back-border': '#2bd2ff',
    },
    holo: { style: 'glitch', a: '#ff00a0', b: '#2bd2ff' },
    music: { bpm: 100, root: 'A2', scale: MINOR, progression: [0, 5, 2, 6], lead: 'sawtooth', pad: 'fatsawtooth', bass: 'sawtooth', drums: 'four', swing: 0, arp: 'up', meter: 4, reverb: 0.45, bright: 1700 },
  },
  {
    id: 'gummy', name: 'Glass / Gummy', group: 'style',
    blurb: 'Translucent candy cards with glossy bevels and wobbly jelly.',
    vars: {
      '--bg': '#ffe3f1', '--table': 'radial-gradient(circle at 30% 20%, #ffd1ec, transparent 50%), radial-gradient(circle at 80% 80%, #c6f1ff, transparent 50%), #fff0f8',
      '--card-bg': 'linear-gradient(160deg, rgba(255,255,255,.75), rgba(255,200,235,.45))', '--card-ink': '#6a2d5b', '--card-border': 'rgba(255,255,255,.9)', '--suit-red': '#ff3d7f', '--suit-black': '#3d7fff',
      '--accent-ink': '#b8287a', '--title-ink': '#b8287a', '--on-accent': '#4a1238', '--accent': '#ff7ac6', '--accent2': '#7ad8ff', '--ui-bg': 'rgba(255,255,255,.7)', '--ui-ink': '#6a2d5b',
      '--font-card': "'Arial Rounded MT Bold', " + sans, '--font-ui': "'Arial Rounded MT Bold', " + sans, '--radius': '18px',
      '--back': 'radial-gradient(circle at 30% 25%, rgba(255,255,255,.9) 0 10%, transparent 30%), linear-gradient(160deg, #ff7ac6, #7ad8ff)', '--back-border': 'rgba(255,255,255,.9)',
    },
    holo: { style: 'jelly', a: '#ff7ac6', b: '#7ad8ff' },
    music: { bpm: 124, root: 'G3', scale: MAJOR, progression: [0, 5, 3, 4], lead: 'fmsine', pad: 'sine', bass: 'sine', drums: 'soft', swing: 0.1, arp: 'random', meter: 4, reverb: 0.3, bright: 3500 },
  },
  {
    id: 'renaissance', name: 'Renaissance Painting', group: 'style',
    blurb: 'Umber oil, gold leaf and chiaroscuro light from a chapel ceiling.',
    vars: {
      '--bg': '#1c120a', '--table': 'radial-gradient(ellipse at 50% 30%, #6b4a2a 0%, #3a2614 55%, #1c120a 100%)',
      '--card-bg': 'radial-gradient(ellipse at 50% 35%, #f1dfb6 0%, #d6b98a 70%, #b8935e 100%)', '--card-ink': '#3a2210', '--card-border': '#b8862b', '--suit-red': '#8e1b1b', '--suit-black': '#2a1d12',
      '--special-ink': '#8f6516', '--accent': '#d4a73a', '--accent2': '#fff0c2', '--ui-bg': 'rgba(28,18,10,.9)', '--ui-ink': '#f1dfb6',
      '--font-card': "'Trajan Pro', " + fancy, '--font-ui': fancy, '--radius': '6px',
      '--back': 'radial-gradient(circle at 50% 40%, #fff0c2 0 6%, #d4a73a 7% 14%, transparent 15%), radial-gradient(ellipse at 50% 50%, #6b2a1a, #2a1208)', '--back-border': '#d4a73a',
    },
    holo: { style: 'divine', a: '#fff0c2', b: '#d4a73a' },
    music: { bpm: 76, root: 'D3', scale: MINOR, progression: [0, 6, 5, 4], lead: 'triangle', pad: 'amsine', bass: 'sine', drums: 'none', swing: 0, arp: 'up', meter: 3, reverb: 0.55, bright: 1400 },
  },
  {
    id: 'tarot', name: '1800s Tarot', group: 'style',
    blurb: 'Aged paper, woodcut linework and Roman numerals under candlelight.',
    vars: {
      '--bg': '#1a1410', '--table': 'radial-gradient(circle at 50% 50%, #3b2e22 0%, #1a1410 80%)',
      '--card-bg': '#e8d9b5', '--card-ink': '#2b2118', '--card-border': '#2b2118', '--suit-red': '#9a2a1a', '--suit-black': '#2b2118',
      '--special-ink': '#8c6a1c', '--accent': '#c9a44c', '--accent2': '#6a8f8a', '--ui-bg': 'rgba(26,20,16,.92)', '--ui-ink': '#e8d9b5',
      '--font-card': fancy, '--font-ui': fancy, '--radius': '8px',
      '--back': 'radial-gradient(circle at 50% 50%, transparent 30%, #2b2118 31% 33%, transparent 34%), repeating-conic-gradient(#e8d9b5 0 10deg, #c9b48a 10deg 20deg)', '--back-border': '#2b2118',
    },
    holo: { style: 'sigil', a: '#c9a44c', b: '#6a8f8a' },
    music: { bpm: 70, root: 'E2', scale: PHRYG, progression: [0, 1, 0, 6], lead: 'triangle', pad: 'amsine', bass: 'sine', drums: 'soft', swing: 0, arp: 'sparse', meter: 4, reverb: 0.6, bright: 1000 },
  },
  {
    id: 'cel', name: 'Cel‑Shaded', group: 'style',
    blurb: 'Thick ink outlines, two-tone shading and speed lines.',
    vars: {
      '--bg': '#1e88e5', '--table': 'repeating-conic-gradient(from 0deg at 50% 50%, #1e88e5 0 10deg, #2196f3 10deg 20deg)',
      '--card-bg': 'linear-gradient(160deg, #ffffff 0 60%, #e3eefc 60%)', '--card-ink': '#111111', '--card-border': '#111111', '--suit-red': '#e53935', '--suit-black': '#111111',
      '--special-ink': '#f2b600', '--accent-ink': '#8a6100', '--on-accent': '#111111', '--accent': '#ffeb3b', '--accent2': '#ff5722', '--ui-bg': 'rgba(255,255,255,.95)', '--ui-ink': '#111111',
      '--font-card': "'Arial Black', " + sans, '--font-ui': "'Arial Black', " + sans, '--radius': '12px',
      '--back': 'linear-gradient(160deg, #ff5722 0 55%, #e64a19 55%)', '--back-border': '#111111',
    },
    holo: { style: 'speed', a: '#ffeb3b', b: '#ff5722' },
    music: { bpm: 132, root: 'D3', scale: MAJOR, progression: [0, 4, 5, 3], lead: 'square', pad: 'triangle', bass: 'square', drums: 'rock', swing: 0, arp: 'up', meter: 4, reverb: 0.15, bright: 3200 },
  },
  {
    id: 'popart', name: 'Pop Art', group: 'style',
    blurb: 'Halftone dots, primary colors and comic-book sound effects.',
    vars: {
      '--bg': '#ffe600', '--table': 'radial-gradient(circle, #ff2e63 25%, transparent 26%) 0 0/18px 18px, #ffe600',
      '--card-bg': 'radial-gradient(circle, #ffd6e0 20%, transparent 21%) 0 0/8px 8px, #ffffff', '--card-ink': '#111111', '--card-border': '#111111', '--suit-red': '#ff2e63', '--suit-black': '#0a3cff',
      '--accent': '#0a3cff', '--accent2': '#ff2e63', '--ui-bg': 'rgba(255,255,255,.95)', '--ui-ink': '#111111',
      '--font-card': "'Impact', 'Arial Black', " + sans, '--font-ui': "'Arial Black', " + sans, '--radius': '4px',
      '--back': 'radial-gradient(circle, #0a3cff 30%, transparent 31%) 0 0/10px 10px, #ff2e63', '--back-border': '#111111',
    },
    holo: { style: 'pow', a: '#ff2e63', b: '#0a3cff' },
    music: { bpm: 128, root: 'E3', scale: MIXO, progression: [0, 3, 4, 3], lead: 'sawtooth', pad: 'square', bass: 'triangle', drums: 'rock', swing: 0, arp: 'updown', meter: 4, reverb: 0.25, bright: 2600 },
  },
  {
    id: 'midcentury', name: 'Mid‑Century Minimal', group: 'style',
    blurb: 'Mustard, teal and burnt orange with atomic starbursts.',
    vars: {
      '--bg': '#f3e9d2', '--table': 'radial-gradient(circle at 15% 20%, #e8a33d 0 6%, transparent 6.5%), radial-gradient(circle at 85% 75%, #2a9d8f 0 8%, transparent 8.5%), #efe3c8',
      '--card-bg': '#fbf5e6', '--card-ink': '#264653', '--card-border': '#264653', '--suit-red': '#e76f51', '--suit-black': '#264653',
      '--special-ink': '#c4911f', '--accent-ink': '#95620f', '--title-ink': '#95620f', '--on-accent': '#264653', '--accent': '#e9c46a', '--accent2': '#2a9d8f', '--ui-bg': 'rgba(251,245,230,.95)', '--ui-ink': '#264653',
      '--font-card': "'Futura', 'Century Gothic', " + sans, '--font-ui': "'Futura', 'Century Gothic', " + sans, '--radius': '20px',
      '--back': 'radial-gradient(circle at 50% 50%, #e9c46a 0 18%, transparent 19%), conic-gradient(#2a9d8f 0 25%, #e76f51 0 50%, #2a9d8f 0 75%, #e76f51 0)', '--back-border': '#264653',
    },
    holo: { style: 'atomic', a: '#e9c46a', b: '#2a9d8f' },
    music: { bpm: 92, root: 'G2', scale: DORIAN, progression: [0, 3, 1, 4], lead: 'fmsine', pad: 'sine', bass: 'triangle', drums: 'bossa', swing: 0.1, arp: 'sparse', meter: 4, reverb: 0.3, bright: 2000 },
  },
  {
    id: 'darkfantasy', name: 'Luxury Dark Fantasy', group: 'style',
    blurb: 'Black velvet, crimson silk and gilded thorns.',
    vars: {
      '--bg': '#07040a', '--table': 'radial-gradient(ellipse at 50% 40%, #2a0a14 0%, #0d0610 60%, #07040a 100%)',
      '--card-bg': 'linear-gradient(160deg, #1a0d14, #0b0509)', '--card-ink': '#e9d7a8', '--card-border': '#b08d3c', '--suit-red': '#d4143a', '--suit-black': '#c9b27a',
      '--accent': '#d4143a', '--accent2': '#e9d7a8', '--ui-bg': 'rgba(10,4,8,.92)', '--ui-ink': '#e9d7a8',
      '--font-card': "'Cinzel', 'Trajan Pro', " + fancy, '--font-ui': fancy, '--radius': '8px',
      '--back': 'radial-gradient(circle at 50% 50%, #d4143a 0 8%, transparent 9%), repeating-conic-gradient(from 45deg, #1a0d14 0 45deg, #2a0a14 45deg 90deg)', '--back-border': '#b08d3c',
    },
    holo: { style: 'flame', a: '#d4143a', b: '#e9d7a8' },
    music: { bpm: 70, root: 'C2', scale: HARM, progression: [0, 5, 3, 4], lead: 'amsine', pad: 'fatsawtooth', bass: 'sawtooth', drums: 'soft', swing: 0, arp: 'down', meter: 4, reverb: 0.6, bright: 900 },
  },
  {
    id: 'doodle', name: "Child's Doodle", group: 'style',
    blurb: 'Crayon on lined notebook paper — wobbly, proud and colorful.',
    vars: {
      '--bg': '#fdfdf6', '--table': 'linear-gradient(90deg, transparent 60px, #f4a3a3 60px 62px, transparent 62px), repeating-linear-gradient(#fdfdf6 0 26px, #a8c8ee 26px 27px)',
      '--card-bg': '#ffffff', '--card-ink': '#2b2b2b', '--card-border': '#2b2b2b', '--suit-red': '#ff4d4d', '--suit-black': '#3a6df0',
      '--special-ink': '#e89400', '--accent-ink': '#9a5a00', '--title-ink': '#9a5a00', '--on-accent': '#2b2b2b', '--accent': '#ffb000', '--accent2': '#3ac569', '--ui-bg': 'rgba(255,255,255,.95)', '--ui-ink': '#2b2b2b',
      '--font-card': kid, '--font-ui': kid, '--radius': '14px',
      '--back': 'repeating-linear-gradient(30deg, #ffb000 0 6px, transparent 6px 14px), repeating-linear-gradient(-30deg, #3ac569 0 6px, transparent 6px 14px), #fff',
      '--back-border': '#2b2b2b',
    },
    holo: { style: 'scribble', a: '#ff4d4d', b: '#3a6df0' },
    music: { bpm: 110, root: 'C4', scale: MAJOR, progression: [0, 3, 4, 0], lead: 'triangle', pad: 'sine', bass: 'triangle', drums: 'soft', swing: 0.2, arp: 'random', meter: 4, reverb: 0.2, bright: 3000 },
  },
];

export const THEME_BY_ID: Record<string, ThemeSpec> = Object.fromEntries(THEMES.map((t) => [t.id, t]));

export function themeStyle(t: ThemeSpec): Record<string, string> {
  // always emit --special-ink so switching themes never leaves a stale value on <html>
  const a = t.vars['--accent'];
  // defaults so switching themes never leaves a stale value on <html>
  return { '--special-ink': a, '--accent-ink': a, '--title-ink': a, '--on-accent': t.vars['--bg'], ...t.vars, '--holo-a': t.holo.a, '--holo-b': t.holo.b };
}
