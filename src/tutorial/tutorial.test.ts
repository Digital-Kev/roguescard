import { describe, expect, it } from 'vitest';
import { apply, countCards, createGame, pending } from '../engine/game';
import type { GameEvent, GameState } from '../engine/types';
import { JACK, JESTER, lessonIndex, lessonsDone, ROOK, tutorialMove, tutorialSettings, YOU, YOU_HAND, YOU_ROW } from './script';

/** Plays the scripted tutorial to the end. The person wins the slap. */
export function playTutorial(seed?: number) {
  const settings = { ...tutorialSettings(), ...(seed === undefined ? {} : { seed }) };
  let { state } = createGame(settings);
  const total = countCards(state);
  const log: { lesson: number; events: GameEvent[]; before: GameState }[] = [];
  for (let step = 0; step < 200 && !lessonsDone(state); step++) {
    const p = pending(state);
    if (p.kind === 'over') break;
    const a = p.kind === 'slap' ? { type: 'slapResult' as const, winnerId: YOU } : tutorialMove(state, p);
    if (!a) throw new Error(`No scripted move for ${p.kind} (player ${'playerId' in p ? p.playerId : '-'})`);
    const before = state;
    const r = apply(state, a);
    expect(countCards(r.state)).toBe(total);
    log.push({ lesson: lessonIndex(before), events: r.events, before });
    state = r.state;
  }
  return { state, log };
}

const outcomes = (events: GameEvent[]) => events.filter((e) => e.type === 'outcome').map((e) => (e as { outcome: string }).outcome);

describe('tutorial script', () => {
  it('deals the planned cards and respects the preset order', () => {
    const { state } = createGame(tutorialSettings());
    const ids = (pid: number) => state.players[pid].hand.map((c) => c.id).sort();
    expect(ids(YOU)).toEqual([...YOU_HAND, ...YOU_ROW].sort());
    expect(state.draw[state.draw.length - 1].id).toBe(JACK);
  });

  it('plays every lesson as the coach describes it', () => {
    const { state, log } = playTutorial();
    expect(lessonsDone(state)).toBe(true);
    expect(state.phase).not.toBe('over');

    // lesson 1: Ace beats Queen, +12
    const first = log.find((l) => l.events.some((e) => e.type === 'clash'))!;
    expect(outcomes(first.events)).toEqual(['win']);
    expect(first.events).toContainEqual(expect.objectContaining({ type: 'score', playerId: YOU, points: 12 }));
    // the Jack is drawn into your hand on the first refill
    const jackDraw = log.find((l) => l.events.some((e) => e.type === 'draw' && e.cardIds.includes(JACK)))!;
    expect(jackDraw.events).toContainEqual(expect.objectContaining({ type: 'draw', playerId: YOU, cardIds: [JACK] }));

    const rookAttacks = log.filter((l) => l.events.some((e) => e.type === 'attack' && e.attackerId === ROOK));
    expect(rookAttacks.map((l) => outcomes(l.events))).toEqual([['lose'], ['win'], ['lose'], ['lose']]);
    // Rook's win on your 0 scores nothing
    expect(rookAttacks[1].events).toContainEqual(expect.objectContaining({ type: 'score', playerId: ROOK, points: 0 }));

    // war: tie, then a 40-point win
    const war = log.filter((l) => l.lesson === 1 && l.events.some((e) => e.type === 'clash' && e.attackerId === YOU));
    expect(outcomes(war[0].events)).toEqual(['tie']);
    const warPlay = log.find((l) => l.before.phase === 'war')!;
    expect(outcomes(warPlay.events)).toEqual(['win']);
    expect(warPlay.events).toContainEqual(expect.objectContaining({ type: 'score', playerId: YOU, points: 40 }));

    // Jester beats the King
    const jester = log.find((l) => l.events.some((e) => e.type === 'attack' && e.card.id === JESTER))!;
    expect(outcomes(jester.events)).toEqual(['win']);
    // 10 vs 0 scores 10
    const ten = log.find((l) => l.events.some((e) => e.type === 'attack' && e.card.id === '0-10H'))!;
    expect(ten.events).toContainEqual(expect.objectContaining({ type: 'score', playerId: YOU, points: 10 }));
    // the Jack starts a slap
    expect(log.some((l) => l.events.some((e) => e.type === 'slapStart'))).toBe(true);
    // nobody reaches the target during the lessons
    expect(Math.max(...state.players.map((p) => p.score))).toBeLessThan(100);
  });
});
