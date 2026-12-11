// Seeded fuzz harness: thousands of AI-only games across all player counts and options.
import { describe, expect, it } from 'vitest';
import { decide } from './ai';
import { apply, countCards, createGame, HAND_SIZE, pending, ROW_SIZE } from './game';
import type { CountMode, GameState, LossRule, Settings, ValueMode, WinTarget } from './types';

function runGame(settings: Settings, maxSteps = 20000) {
  let { state } = createGame(settings);
  const total = state.totalCards;
  let steps = 0;
  const seenEvents = new Set<string>();
  while (state.phase !== 'over') {
    const p = pending(state);
    const action = decide(state, p);
    if (!action) throw new Error(`No action for pending ${p.kind}`);
    const r = apply(state, action);
    state = r.state;
    r.events.forEach((e) => seenEvents.add(e.type));
    // Invariant: card conservation
    if (countCards(state) !== total) {
      throw new Error(`Card count ${countCards(state)} != ${total} after ${action.type} (seed ${settings.seed})`);
    }
    // Invariant: between turns, everyone holds ≤5 and rows are full when the pile allows
    if (state.phase === 'attack' && !state.battle) checkBetweenTurns(state);
    if (++steps > maxSteps) throw new Error(`Game did not end (seed ${settings.seed}, ${JSON.stringify(settings)})`);
  }
  return { state, steps, seenEvents };
}

function checkBetweenTurns(s: GameState) {
  for (const p of s.players) {
    if (p.hand.length > HAND_SIZE) throw new Error(`${p.name} has ${p.hand.length} cards between turns`);
    if (s.settings.target !== 'deck') {
      if (p.hand.length !== HAND_SIZE) throw new Error(`${p.name} hand ${p.hand.length} != 5 in points mode`);
      if (p.row.filter(Boolean).length !== ROW_SIZE) throw new Error(`${p.name} row not full in points mode`);
    }
  }
}

const targets: WinTarget[] = [100, 200, 300, 'deck'];
const values: ValueMode[] = ['true', 'fives'];
const counts: CountMode[] = ['opponent', 'all'];
const losses: LossRule[] = ['keep', 'discard'];

describe('fuzz', () => {
  it('runs thousands of seeded AI games with invariants holding', () => {
    let games = 0;
    const allEvents = new Set<string>();
    for (let players = 2; players <= 12; players++) {
      for (const target of targets) {
        for (const valueMode of values) {
          for (const countMode of counts) {
            for (const lossRule of losses) {
              for (const defenderScores of [false, true]) {
                const seed = players * 100003 + games * 7919 + 13;
                const settings: Settings = {
                  playerCount: players,
                  humanCount: 0,
                  difficulty: (['easy', 'normal', 'hard'] as const)[games % 3],
                  target,
                  valueMode,
                  countMode,
                  lossRule,
                  defenderScores,
                  seed,
                };
                const { state, seenEvents } = runGame(settings);
                seenEvents.forEach((e) => allEvents.add(e));
                expect(state.winners.length).toBeGreaterThan(0);
                games++;
              }
            }
          }
        }
      }
    }
    // Extra volume on common configurations
    for (let i = 0; i < 1500; i++) {
      const { seenEvents } = runGame({
        playerCount: 2 + (i % 11),
        humanCount: 0,
        difficulty: (['easy', 'normal', 'hard'] as const)[i % 3],
        target: targets[i % 4],
        valueMode: values[i % 2],
        countMode: counts[(i >> 1) % 2],
        lossRule: losses[(i >> 2) % 2],
        defenderScores: i % 5 === 0,
        seed: 900001 + i * 31,
      });
      seenEvents.forEach((e) => allEvents.add(e));
      games++;
    }
    // Every special path got exercised at least once
    for (const t of ['war', 'kingSwing', 'queenSwitch', 'slapStart', 'redirect', 'reshuffleDiscard', 'rowShuffle', 'gameOver']) {
      expect(allEvents, `event ${t} never happened`).toContain(t);
    }
    expect(games).toBeGreaterThan(2000);
  }, 300000);

  it('is deterministic for a seed', () => {
    const settings: Settings = { playerCount: 5, humanCount: 0, difficulty: 'hard', target: 200, valueMode: 'true', countMode: 'opponent', lossRule: 'keep', defenderScores: false, seed: 4242 };
    const a = runGame(settings).state;
    const b = runGame(settings).state;
    expect(a.players.map((p) => p.score)).toEqual(b.players.map((p) => p.score));
    expect(a.turn).toBe(b.turn);
  });
});
