// What one player may know about a game. The server keeps the real state; hands, face-down cards, the
// draw pile and the dice seed never leave it. Hidden cards get place-based ids, because a real id names the card.
import type { Card, GameEvent, GameState } from '../engine/types';

const hidden = (id: string): Card => ({ id, rank: '0', suit: null });

/** The defender's cards everyone has seen in the battle that is still going on. */
function seenSlots(s: GameState): Set<string> {
  const b = s.battle;
  const out = new Set<string>();
  if (!b || s.phase === 'place' || s.phase === 'discardDown' || s.phase === 'over') return out;
  for (const i of b.revealed) out.add(`${b.defenderId}:${i}`);
  // these pauses happen right after the card was turned over
  if (s.phase === 'redirect' || s.phase === 'slap') out.add(`${b.defenderId}:${b.slot}`);
  return out;
}

export function viewState(s: GameState, seat: number): GameState {
  const seen = seenSlots(s);
  const { preset: _preset, ...settings } = s.settings;
  return {
    ...s,
    settings: { ...settings, seed: 0 },
    rng: 0,
    draw: s.draw.map((_, i) => hidden(`d${i}`)),
    // only the top of the discard pile lies open
    discard: s.discard.map((c, i) => (i === s.discard.length - 1 ? c : hidden(`x${i}`))),
    players: s.players.map((p) => ({
      ...p,
      // each device sees itself as the human and everyone else as opponents
      isHuman: p.id === seat,
      hand: p.id === seat ? p.hand : p.hand.map((_, i) => hidden(`h${p.id}.${i}`)),
      row: p.row.map((c, i) => (!c || p.id === seat || seen.has(`${p.id}:${i}`) ? c : hidden(`r${p.id}.${i}`))),
    })),
  };
}

export function viewEvents(events: GameEvent[], seat: number): GameEvent[] {
  return events.map((e) => {
    switch (e.type) {
      case 'deal':
      case 'draw':
      case 'placeFaceDown':
        return e.playerId === seat ? e : { ...e, cardIds: e.cardIds.map((_, i) => `?${i}`) };
      case 'returnToRow':
        return e.playerId === seat ? e : { ...e, cardId: '?' };
      case 'discard':
        return { ...e, cardIds: e.cardIds.map((_, i) => `?${i}`) };
      default:
        return e; // attacks, reveals, dice, scores and slaps happen in the open
    }
  });
}
