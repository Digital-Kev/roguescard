// The Jester who guides the tutorial, as a live glass hologram. The app has one hologram renderer, so
// each frame is drawn there and copied into this little canvas; during a battle the last frame stays.
import { useContext, useEffect, useRef, useState } from 'react';
import type { Card } from '../engine/types';
import { borrow, holoAvailable, ready } from '../holo/engine';
import { LOOKS } from '../holo/looks.js';
import { portrait, PORTRAIT_FIGURES, PORTRAIT_FOV, type PortraitPose } from '../holo/portrait';
import { Show } from '../holo/show.js';
import { HoloFigure } from './HoloFigure';
import { Battles3dCtx, ThemeCtx } from './themeCtx';

const JESTER_CARD: Card = { id: 'coach', rank: 'JESTER', suit: null };
const W = 240, H = 324;
const FRAME_MS = 1000 / 30;

export function JesterHolo({ pose = 'idle', big }: { pose?: PortraitPose; big?: boolean }) {
  const [classic, setClassic] = useState(() => !holoAvailable());
  const in3d = useContext(Battles3dCtx);
  if (classic || !in3d) return <div className={`coach-jester fig-actor ${big ? 'big' : ''}`}><HoloFigure card={JESTER_CARD} pose={pose} /></div>;
  return <GlassJester pose={pose} big={big} onFail={() => setClassic(true)} />;
}

function GlassJester({ pose, big, onFail }: { pose: PortraitPose; big?: boolean; onFail: () => void }) {
  const theme = useContext(ThemeCtx);
  const cv = useRef<HTMLCanvasElement>(null);
  const live = useRef({ theme, onFail });
  useEffect(() => {
    live.current = { theme, onFail };
  });

  useEffect(() => {
    let stop = false, frame = 0, last = 0, tries = 0;
    let show: Show | null = null;
    let drawn = '';
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    const g = cv.current?.getContext('2d');
    const drop = () => {
      try {
        show?.dispose();
      } catch {
        /* the renderer is already gone */
      }
      show = null;
    };
    const giveUp = () => {
      if (stop) return;
      stop = true;
      live.current.onFail();
    };

    const open = async () => {
      if (++tries > 3) return giveUp();
      drop();
      const { stage } = await ready(PORTRAIT_FIGURES, 30000);
      if (stop) return;
      show = new Show(stage, portrait(pose));
      show.calm = calm;
      const tick = (now: number) => {
        if (stop) return;
        try {
          const id = live.current.theme.id;
          // with reduced motion one still picture per theme is enough
          if ((!calm || drawn !== id) && now - last >= FRAME_MS - 4) {
            const got = borrow(stage, W, H, (canvas) => {
              show!.theme(LOOKS.find((l) => l.id === id) ?? LOOKS[0]);
              const S = show!.state(calm ? 10 : 10 + (now - start) / 1000, 0);
              S.fov = () => PORTRAIT_FOV;
              stage.draw(S);
              g?.drawImage(canvas, 0, 0, W, H);
            });
            if (got === 'gone') {
              open().catch(giveUp);
              return;
            }
            if (got === 'drawn') {
              last = now;
              if (!drawn) cv.current?.classList.add('on');
              drawn = id;
            }
          }
          frame = requestAnimationFrame(tick);
        } catch {
          giveUp();
        }
      };
      tick(performance.now());
    };
    open().catch(giveUp);
    return () => {
      stop = true;
      cancelAnimationFrame(frame);
      drop();
    };
  }, [pose]);

  return (
    <div className={`coach-jester glass ${big ? 'big' : ''}`}>
      <canvas ref={cv} width={W} height={H} role="img" aria-label="The Jester" />
    </div>
  );
}
