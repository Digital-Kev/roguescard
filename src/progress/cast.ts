// The computer players: who they are, how they play and what they say.
import type { BotSpec, BotStyle, Difficulty } from '../engine/types';

export interface CastMember {
  name: string;
  style: BotStyle;
  blurb: string;
}

export const CAST: CastMember[] = [
  { name: 'Rook', style: 'bold', blurb: 'Loud, fearless and always after the leader.' },
  { name: 'Vex', style: 'sneaky', blurb: 'Loves a trick card and a quiet smile.' },
  { name: 'Mira', style: 'careful', blurb: 'Keeps the best cards safe at home.' },
  { name: 'Juno', style: 'wild', blurb: 'Would roll dice for breakfast.' },
  { name: 'Kestrel', style: 'grudge', blurb: 'Remembers exactly who attacked last.' },
  { name: 'Bram', style: 'bold', blurb: 'Big cards, bigger voice.' },
  { name: 'Sable', style: 'sneaky', blurb: 'You never see the 6 coming.' },
  { name: 'Pip', style: 'wild', blurb: 'New to cards, great at luck.' },
  { name: 'Onyx', style: 'careful', blurb: 'Patient as a stone.' },
  { name: 'Lark', style: 'wild', blurb: 'Plays whatever sounds fun.' },
  { name: 'Thorne', style: 'grudge', blurb: 'Poke once, regret it twice.' },
  { name: 'Wren', style: 'careful', blurb: 'Polite, tidy and hard to beat.' },
];

export const STYLE_NAME: Record<BotStyle, string> = { bold: 'Bold', sneaky: 'Sneaky', careful: 'Careful', wild: 'Wild', grudge: 'Holds grudges' };

export const castMember = (name: string) => CAST.find((c) => c.name === name);

/** The first `n` players of the cast, as opponents for a normal game. */
export function botsFor(n: number, difficulty?: Difficulty): BotSpec[] {
  return CAST.slice(0, n).map(({ name, style }) => ({ name, style, ...(difficulty ? { difficulty } : {}) }));
}

export type Mood = 'win' | 'lose' | 'war' | 'hit' | 'defend' | 'over';

/** win/lose: this player's own attack. hit: was beaten by someone. defend: held off an attack. over: won the game. */
export const LINES: Record<BotStyle, Record<Mood, string[]>> = {
  bold: {
    win: ['Too easy!', 'Who is next?', 'That is how it is done!'],
    lose: ['I meant to do that.', 'Best of three?', 'Ouch. Still winning in my heart.'],
    war: ['War! Finally!', 'Now we are talking!', 'Bring everything!'],
    hit: ['Hey! I was using that!', 'Lucky shot.', 'You will need more than that!'],
    defend: ['Not today!', 'Solid as a wall!', 'Nice try!'],
    over: ['Told you so!', 'Champion! Again!'],
  },
  sneaky: {
    win: ['Did not see that, did you?', 'Oops. Was that yours?', 'All part of the plan.'],
    lose: ['Hmm. Plan B, then.', 'You peeked.', 'Interesting...'],
    war: ['Ooh, this could get messy.', 'Let us see your secrets.', 'Now it gets fun.'],
    hit: ['You may keep that one.', 'I wanted you to take it.', 'How rude.'],
    defend: ['Wrong card, friend.', 'I left that one just for you.', 'Surprise!'],
    over: ['Shh. Just a little trick.', 'And nobody noticed until now.'],
  },
  careful: {
    win: ['Right on schedule.', 'Slow and steady.', 'I did check first.'],
    lose: ['I should have waited.', 'Noted for next time.', 'Oh dear.'],
    war: ['I do not like this at all.', 'Deep breath...', 'Oh no, not a war.'],
    hit: ['I was saving that!', 'My good card!', 'Fair enough.'],
    defend: ['I prepared for that.', 'Safe and sound.', 'Double-locked.'],
    over: ['Patience pays.', 'Thank you, that was lovely.'],
  },
  wild: {
    win: ['Wheee!', 'Did that work? It worked!', 'Again, again!'],
    lose: ['Worth it!', 'Splat.', 'The dice are being shy.'],
    war: ['Chaos! Yay!', 'Shake the table!', 'Everything at once!'],
    hit: ['Boing!', 'Take it, I found it anyway.', 'Hee hee, ow.'],
    defend: ['Ha! Bounced off!', 'I forgot that was there!', 'Boop!'],
    over: ['I won? I won!', 'Dance party!'],
  },
  grudge: {
    win: ['That was for earlier.', 'We are even. Almost.', 'I never forget.'],
    lose: ['I will remember this.', 'This is not over.', 'Adding you to the list.'],
    war: ['Good. Let us settle this.', 'I have waited for this.', 'No more talking.'],
    hit: ['You just made the list.', 'I saw that.', 'Big mistake.'],
    defend: ['Expected that from you.', 'Now it is my turn.', 'Did you think I forgot?'],
    over: ['All debts paid.', 'List complete.'],
  },
};
