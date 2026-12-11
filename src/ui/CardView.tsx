import { useContext, type CSSProperties, type MouseEventHandler } from 'react';
import { CARD_INFO, SUIT_SYMBOL } from '../engine/cards';
import type { Card } from '../engine/types';
import { ThemeCtx } from './themeCtx';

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
  if (!card.suit) return 'var(--accent)';
  return card.suit === 'H' || card.suit === 'D' ? 'var(--suit-red)' : 'var(--suit-black)';
}

export function CardView({ card, faceUp, size = 'md', selected, targetable, dim, peek, cid, onClick, className = '', style, title }: Props) {
  const theme = useContext(ThemeCtx);
  const cls = ['card', `card-${size}`, faceUp && card ? 'face' : 'back', selected && 'selected', targetable && 'targetable', dim && 'dim', peek && 'peek', onClick && 'clickable', className]
    .filter(Boolean)
    .join(' ');
  if (!card) return <div className={`card card-${size} empty ${className}`} style={style} data-t={theme.id} />;
  const info = CARD_INFO[card.rank];
  const showFace = faceUp || peek;
  return (
    <div
      className={cls}
      data-cid={cid ?? card.id}
      data-t={theme.id}
      onClick={onClick}
      style={style}
      title={title ?? (faceUp || peek ? `${info.name} — ${info.short}` : 'Face-down card')}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick(e as never) : undefined}
    >
      {showFace ? <Face card={card} glyphs={{ ...DEFAULT_GLYPHS, ...theme.glyphs }} /> : <div className="card-back-art" />}
      {peek && !faceUp && <div className="peek-badge">face down</div>}
    </div>
  );
}

function Face({ card, glyphs }: { card: Card; glyphs: Record<string, string> }) {
  const info = CARD_INFO[card.rank];
  const sym = card.suit ? SUIT_SYMBOL[card.suit] : '';
  const color = suitColor(card);
  const label = card.rank === 'JESTER' ? '★' : card.rank;
  const special = ['K', 'Q', 'J', 'JESTER', '00', '0'].includes(card.rank);
  const glyph = special ? glyphs[card.rank] : card.rank === 'A' ? sym || '★' : sym || '◆';
  return (
    <div className="card-face" style={{ color }}>
      <div className="corner tl">
        <span className="rk">{label}</span>
        <span className="st">{sym}</span>
      </div>
      <div className={`center ${special ? 'glyph' : ''} rank-${card.rank}`}>
        <span className="big">{glyph}</span>
        {!special && card.rank !== 'A' && <span className="num">{card.rank}</span>}
        {special && sym && <span className="mini-suit">{sym}</span>}
      </div>
      <div className="ability">{info.name}</div>
      <div className="corner br">
        <span className="rk">{label}</span>
        <span className="st">{sym}</span>
      </div>
    </div>
  );
}
