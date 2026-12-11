// FLIP card movement: every element with data-cid animates from its previous position
// (or from the deck anchor if it is new) with a "hand-placed" arc and settle.
import { useLayoutEffect, useRef, type RefObject } from 'react';

export function useCardFlip(root: RefObject<HTMLElement | null>, speed: number, version: unknown) {
  const rects = useRef(new Map<string, DOMRect>());
  const first = useRef(true);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const deckEl = el.querySelector('[data-anchor="deck"]');
    const deck = deckEl?.getBoundingClientRect();
    const nodes = Array.from(el.querySelectorAll<HTMLElement>('[data-cid]'));
    const next = new Map<string, DOMRect>();
    const moves: { n: HTMLElement; prev: DOMRect; r: DOMRect; isNew: boolean }[] = [];
    for (const n of nodes) {
      const id = n.dataset.cid!;
      // A card still in flight: start the new move from where it is now, and measure
      // its real layout position (getBoundingClientRect includes animation transforms).
      const flying = n.getAnimations().filter((a) => a.id === 'flip');
      const visual = flying.length ? n.getBoundingClientRect() : undefined;
      // still waiting at the deck for its staggered deal slot
      const waiting = flying.some((a) => Number(a.currentTime ?? 0) < Number(a.effect?.getTiming().delay ?? 0));
      flying.forEach((a) => a.cancel());
      const r = n.getBoundingClientRect();
      next.set(id, r);
      if (speed === 0) continue;
      const had = visual ?? rects.current.get(id);
      const prev = had ?? (deck && !n.closest('[data-noflip]') ? deck : undefined);
      if (!prev) continue;
      const dx = prev.left - r.left;
      const dy = prev.top - r.top;
      if (Math.abs(dx) < 3 && Math.abs(dy) < 3) continue;
      moves.push({ n, prev, r, isNew: !had || waiting });
    }
    const newCount = moves.filter((m) => m.isNew).length;
    const per = newCount ? Math.min(45, 2600 / newCount) : 0;
    let k = 0;
    for (const { n, prev, r, isNew } of moves) {
      const dx = prev.left - r.left;
      const dy = prev.top - r.top;
      const s = Math.max(0.3, Math.min(2.5, prev.width / Math.max(1, r.width)));
      const lift = Math.min(90, 30 + Math.hypot(dx, dy) * 0.12);
      const rot = (dx > 0 ? -1 : 1) * (6 + Math.random() * 6);
      const delay = isNew ? k++ * per * speed : 0;
      const anim = n.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(${s})`, boxShadow: '0 2px 4px rgba(0,0,0,.3)', zIndex: 50 },
          { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) rotate(${rot * -0.4}deg) scale(${(s + 1) / 2 + 0.08})`, boxShadow: '0 30px 40px rgba(0,0,0,.35)', zIndex: 50, offset: 0.5 },
          { transform: 'translate(0, -4px) rotate(0deg) scale(1.02)', boxShadow: '0 8px 12px rgba(0,0,0,.3)', zIndex: 50, offset: 0.85 },
          { transform: 'translate(0,0) rotate(0) scale(1)', boxShadow: '0 2px 4px rgba(0,0,0,.25)', zIndex: 50 },
        ],
        { duration: (first.current ? 650 : 560) * speed, delay, easing: 'cubic-bezier(.25,.8,.25,1)', fill: 'backwards' },
      );
      anim.id = 'flip';
    }
    rects.current = next;
    first.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);
}
