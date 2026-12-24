// The narrated explainer video at the top of Learn → How it works, with buttons that jump to a part.
// The game's own music stays silent while it plays.
import { useEffect, useRef, useState } from 'react';
import { audioMuted, holdMusic } from '../audio/audio';
import videoUrl from '../assets/explainer/explainer.mp4';
import posterUrl from '../assets/explainer/poster.jpg';
import captionsUrl from '../assets/explainer/captions.vtt?url&no-inline';
import chapters from '../assets/explainer/chapters.json';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function Explainer() {
  const video = useRef<HTMLVideoElement>(null);
  const [part, setPart] = useState(-1);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (video.current) video.current.muted = audioMuted();
    return () => holdMusic(false); // left the page while it was playing
  }, []);

  const jump = (at: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = at + 0.01;
    v.play().catch(() => {
      /* the person can still press play */
    });
  };

  return (
    <section className="explainer" aria-label="Explainer video">
      <h2>Watch how to play</h2>
      <video ref={video} controls playsInline preload="none" poster={posterUrl} src={videoUrl} width={1280} height={720}
        onPlay={() => holdMusic(true)} onPause={() => holdMusic(false)} onEnded={() => holdMusic(false)}
        onError={() => { holdMusic(false); setFailed(true); }}
        onTimeUpdate={(e) => { const t = e.currentTarget.currentTime; setPart(chapters.findLastIndex((c) => c.at <= t)); }}>
        <track kind="captions" src={captionsUrl} srcLang="en" label="English" />
      </video>
      {failed && <p role="alert">The video couldn't load. Check your connection, or read the steps below.</p>}
      <div className="explainer-parts" role="group" aria-label="Jump to a part">
        {chapters.map((c, i) => (
          <button key={c.name} type="button" className={part === i ? 'on' : ''} aria-current={part === i ? 'true' : undefined} onClick={() => jump(c.at)}>
            {c.name} <span>{clock(c.at)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
