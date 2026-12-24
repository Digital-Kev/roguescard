import { useContext, type CSSProperties, type MouseEventHandler } from 'react';
import { CARD_INFO, printedValue, SUIT_SYMBOL } from '../engine/cards';
import type { Card } from '../engine/types';
import { PowersOffCtx, ThemeCtx } from './themeCtx';
import { consumeHoldClick, holdHandlers } from './cardHold';

const DEFAULT_GLYPHS = { K: '♚', Q: '♛', J: '♞', JESTER: '★', A: '', '00': '◎◎', '0': '◯' } as const;

export type CardSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface Props {
  card: Card | null;
  faceUp: boolean;
  size?: CardSize;
  selected?: boolean;
  targetable?: boolean;
  dim?: boolean;
  /** Owner can see this face-down card (rendered as a translucent face). */
  peek?: boolean;
  cid?: string;
  onClick?: MouseEventHandler;
  className?: string;
  style?: CSSProperties;
  title?: string;
}

function suitColor(card: Card): string {
  // unsuited specials (Jester, 00): theme accent, or a deeper shade on light card stock
  if (!card.suit) return 'var(--special-ink, var(--accent))';
  // --suit-H and friends are only set with four suit colours on
  return `var(--suit-${card.suit}, var(${card.suit === 'H' || card.suit === 'D' ? '--suit-red' : '--suit-black'}))`;
}

export function CardView({ card, faceUp, size = 'md', selected, targetable, dim, peek, cid, onClick, className = '', style, title }: Props) {
  const theme = useContext(ThemeCtx);
  const powersOff = useContext(PowersOffCtx);
  const cls = ['card', `card-${size}`, faceUp && card ? 'face' : 'back', selected && 'selected', targetable && 'targetable', dim && 'dim', peek && 'peek', onClick && 'clickable', className]
    .filter(Boolean)
    .join(' ');
  if (!card) return <div className={`card card-${size} empty ${className}`} style={style} data-t={theme.id} />;
  const info = CARD_INFO[card.rank];
  const off = powersOff.includes(card.rank);
  const showFace = faceUp || peek;
  return (
    <div
      className={cls}
      data-cid={cid ?? card.id}
      data-t={theme.id}
      {...(showFace ? holdHandlers(card) : {})}
      onClick={(e) => {
        // a press-and-hold that opened the info panel is not also a tap on the card
        if (consumeHoldClick()) return;
        onClick?.(e);
      }}
      style={style}
      title={title ?? (faceUp || peek ? off ? `${info.name} — power off in this game: it fights as a plain ${printedValue(card.rank)}` : `${info.name} — ${info.short}` : 'Face-down card')}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick(e as never) : undefined}
    >
      {showFace ? <Face card={card} off={off} glyphs={{ ...DEFAULT_GLYPHS, ...theme.glyphs }} /> : <div className="card-back-art" />}
      {peek && !faceUp && <div className="peek-badge">face down</div>}
    </div>
  );
}

// Traditional pip positions for 1–10, as [x, y] fractions of the pip area.
// Pips in the lower half are drawn upside-down, like a printed deck.
const L = 0, M = 0.5, R = 1;
const PIPS: Record<string, [number, number][]> = {
  '1': [[M, 0.5]],
  '2': [[M, 0], [M, 1]],
  '3': [[M, 0], [M, 0.5], [M, 1]],
  '4': [[L, 0], [R, 0], [L, 1], [R, 1]],
  '5': [[L, 0], [R, 0], [M, 0.5], [L, 1], [R, 1]],
  '6': [[L, 0], [R, 0], [L, 0.5], [R, 0.5], [L, 1], [R, 1]],
  '7': [[L, 0], [R, 0], [M, 0.25], [L, 0.5], [R, 0.5], [L, 1], [R, 1]],
  '8': [[L, 0], [R, 0], [M, 0.25], [L, 0.5], [R, 0.5], [M, 0.75], [L, 1], [R, 1]],
  '9': [[L, 0], [R, 0], [L, 1 / 3], [R, 1 / 3], [M, 0.5], [L, 2 / 3], [R, 2 / 3], [L, 1], [R, 1]],
  '10': [[L, 0], [R, 0], [M, 1 / 6], [L, 1 / 3], [R, 1 / 3], [L, 2 / 3], [R, 2 / 3], [M, 5 / 6], [L, 1], [R, 1]],
};

// U+FE0E asks for the plain text glyph, so iOS never swaps suits for emoji.
const TEXT = '︎';

function Face({ card, glyphs, off }: { card: Card; off: boolean; glyphs: Record<string, string> }) {
  const info = CARD_INFO[card.rank];
  const sym = card.suit ? SUIT_SYMBOL[card.suit] + TEXT : '';
  const color = suitColor(card);
  const label = card.rank === 'JESTER' ? '★' : card.rank;
  const special = ['K', 'Q', 'J', 'JESTER', '00', '0'].includes(card.rank);
  const pips = PIPS[card.rank];
  let middle;
  if (special) {
    middle = (
      <div className={`center glyph rank-${card.rank}`}>
        <span className="big">{glyphs[card.rank]}</span>
        {sym && <span className="mini-suit">{sym}</span>}
      </div>
    );
  } else if (card.rank === 'A') {
    middle = (
      <div className="center ace rank-A">
        <span className="ace-ring" />
        <span className="big">{sym || '★'}</span>
      </div>
    );
  } else {
    middle = (
      <>
        <div className={`center pips n${card.rank}`}>
          {pips.map(([x, y], i) => (
            <span key={i} className={`big pip ${y > 0.5 ? 'down' : ''}`} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>
              {sym}
            </span>
          ))}
          {card.rank === '1' && <span className="d20">d20</span>}
        </div>
        <div className={`center compact rank-${card.rank}`}>
          <span className="c-rk">{card.rank}</span>
          <span className="big">{sym}</span>
        </div>
      </>
    );
  }
  return (
    <div className="card-face" style={{ color }}>
      <div className="corner tl">
        <span className={`rk ${label.length > 1 ? 'two' : ''}`}>{label}</span>
        <span className="st">{sym}</span>
      </div>
      {middle}
      <div className={`ability ${off ? 'off' : ''} ${isLongName(info.name) ? 'long' : ''}`}>
        {/* non-breaking hyphen: "Double-O" never splits across lines */}
        <span>{info.name.replace(/-/g, '\u2011')}</span>
      </div>
      <div className="corner br">
        <span className={`rk ${label.length > 1 ? 'two' : ''}`}>{label}</span>
        <span className="st">{sym}</span>
      </div>
    </div>
  );
}

/** Names with a long word, or long overall, use the smaller label size so they fit on two lines. */
function isLongName(name: string): boolean {
  return name.length >= 12 || Math.max(...name.split(' ').map((w) => w.length)) >= 7;
}
