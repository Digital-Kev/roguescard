// Press-and-hold card info for touch screens (desktop gets the same text as a hover tooltip).
// A card held still for HOLD_MS opens a panel with its stats; the next tap anywhere closes it.
import { useContext, useEffect, useState, type PointerEvent as RPointerEvent } from 'react';
import { CARD_INFO, cardName, printedValue } from '../engine/cards';
import type { Card } from '../engine/types';
import { PowersOffCtx } from './themeCtx';

const HOLD_MS = 450;
const MOVE_PX = 10;

type Listener = (c: Card | null) => void;
let listener: Listener | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let start: { x: number; y: number } | null = null;
/** Set when a hold opened the panel, so the click that follows the release is swallowed. */
let swallowClick = false;
/** Set by a new press on the panel; the release of the opening hold never sets it. */
let armed = false;

function cancel() {
  clearTimeout(timer);
  timer = undefined;
  start = null;
}

/** Pointer handlers for a card. Only touch and pen start a hold; the mouse keeps its hover tooltip. */
export function holdHandlers(card: Card) {
  return {
    onPointerDown: (e: RPointerEvent) => {
      if (e.pointerType === 'mouse') return;
      cancel();
      start = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => {
        timer = undefined;
        swallowClick = true;
        armed = false;
        listener?.(card);
        navigator.vibrate?.(15);
      }, HOLD_MS);
    },
    onPointerMove: (e: RPointerEvent) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    // Android and some browsers raise a context menu on long press.
    onContextMenu: (e: React.MouseEvent) => {
      if (swallowClick || timer) e.preventDefault();
    },
  };
}

/** True once if a hold just opened the panel: the card's click should do nothing. */
export function consumeHoldClick(): boolean {
  if (!swallowClick) return false;
  swallowClick = false;
  return true;
}

const ROLE: Record<string, string> = { attack: 'Attack', defense: 'Defense', both: 'Attack & defense', combo: 'Combo' };

/** Mount once near the app root. */
export function CardHoldInfo() {
  const [card, setCard] = useState<Card | null>(null);
  const powersOff = useContext(PowersOffCtx);
  useEffect(() => {
    listener = setCard;
    return () => {
      listener = null;
    };
  }, []);
  if (!card) return null;
  const info = CARD_INFO[card.rank];
  // Only a fresh tap closes it: the finger lifting from the hold must not.
  const close = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!armed) return;
    swallowClick = false;
    armed = false;
    setCard(null);
  };
  return (
    <div className="hold-info-backdrop" onPointerDown={() => (armed = true)} onClick={close} onContextMenu={(e) => e.preventDefault()}>
      <div className="hold-info panel" role="dialog" aria-label={`${cardName(card)} info`}>
        <div className="hold-info-head">
          <h3>{cardName(card)}</h3>
          <span className="hold-info-value">Value {info.value}</span>
        </div>
        <p className="hold-info-move">
          <b>{info.move}</b> · {ROLE[info.role] ?? info.role}
        </p>
        {powersOff.includes(card.rank) ? (
          <p>House rule: this power is off in this game. The card fights as a plain {printedValue(card.rank)}.</p>
        ) : (
          <>
            <p>{info.long}</p>
            <p className="hold-info-tip">💡 {info.tip}</p>
          </>
        )}
        <p className="hold-info-close">Tap anywhere to close</p>
      </div>
    </div>
  );
}
