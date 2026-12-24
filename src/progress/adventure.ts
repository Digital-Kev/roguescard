// Adventure: a road of opponents, each with a table (theme) and a special rule, ending in a boss.
import { DEFAULT_SETTINGS } from '../engine/game';
import type { BotSpec, Settings } from '../engine/types';

export interface Stage {
  name: string;
  theme: string;
  /** What the opponent says before the game. */
  hello: string;
  rule: string;
  bots: BotSpec[];
  options: Partial<Settings>;
  boss?: boolean;
}

export const STAGES: Stage[] = [
  { name: "Pip's Doodle Den", theme: 'doodle', hello: 'Hi! I drew the cards myself! Do you want to play?', rule: 'A friendly start: first to 50 points.',
    bots: [{ name: 'Pip', style: 'wild', difficulty: 'easy' }], options: { target: 50 } },
  { name: "Wren's Tea Table", theme: 'watercolor', hello: 'Do sit down. The tea is hot and the cards are polite.', rule: 'No slapping at the table: Jacks fight as plain 11s.',
    bots: [{ name: 'Wren', style: 'careful', difficulty: 'easy' }], options: { target: 75, off: ['J'] } },
  { name: "Rook's Boxing Ring", theme: 'popart', hello: 'POW! Step into my ring, if you dare!', rule: 'Every hit counts: the winner scores both cards.',
    bots: [{ name: 'Rook', style: 'bold', difficulty: 'normal' }], options: { target: 100, countMode: 'all' } },
  { name: "Juno's Dice Arcade", theme: 'pixel', hello: 'Insert coin! Roll everything! Think later!', rule: 'Two opponents, and no sure things: 9s and 10s lose their powers.',
    bots: [{ name: 'Juno', style: 'wild', difficulty: 'normal' }, { name: 'Lark', style: 'wild', difficulty: 'normal' }], options: { target: 75, countMode: 'all', off: ['9', '10'] } },
  { name: "Vex's Back Alley", theme: 'noir', hello: 'Nobody finds this table by accident. Cut the deck.', rule: 'Hidden cards bite: defenders score when they win.',
    bots: [{ name: 'Vex', style: 'sneaky', difficulty: 'normal' }], options: { target: 100, defenderScores: true } },
  { name: "Thorne's Long Memory", theme: 'victorian', hello: 'I remember everyone who ever sat in that chair.', rule: 'Thorne starts with 15 points and holds a grudge.',
    bots: [{ name: 'Thorne', style: 'grudge', difficulty: 'hard', headStart: 15 }], options: { target: 100 } },
  { name: "Bram and Onyx's Brassworks", theme: 'steampunk', hello: 'Bram hits. Onyx waits. Together we never lose.', rule: 'Two strong opponents. Failed attacks cost both cards.',
    bots: [{ name: 'Bram', style: 'bold', difficulty: 'hard' }, { name: 'Onyx', style: 'careful', difficulty: 'hard' }], options: { target: 100, countMode: 'all', lossRule: 'discard' } },
  { name: "The Rogue's Table", theme: 'darkfantasy', hello: 'So you are the one they talk about. I dealt this game before you were born.', rule: 'Boss battle: the Rogue starts with 25 points, and defenders score when they win.', boss: true,
    bots: [{ name: 'The Rogue', style: 'sneaky', difficulty: 'hard', headStart: 25 }], options: { target: 200, defenderScores: true } },
];

const EASIER = { hard: 'normal', normal: 'easy', easy: 'easy' } as const;

/** `help`: after a few losses the player may ask for opponents one step easier and without a head start. */
export function stageSettings(i: number, seed: number, help = false): Settings {
  const st = STAGES[i];
  const bots = help ? st.bots.map((b) => ({ ...b, difficulty: EASIER[b.difficulty ?? 'normal'], headStart: 0 })) : st.bots;
  return { ...DEFAULT_SETTINGS, playerCount: bots.length + 1, humanCount: 1, bots, ...st.options, seed };
}
