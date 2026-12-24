// Daily challenge, Adventure map, and Achievements with the card backs they unlock.
import { useMemo, useState } from 'react';
import { sfx } from '../audio/audio';
import { ACHIEVEMENTS, BACKS, backUnlocked, needOf } from '../progress/achievements';
import { STAGES } from '../progress/adventure';
import { castMember } from '../progress/cast';
import { dailyFor, dayKey } from '../progress/daily';
import { liveStreak, type Progress } from '../progress/store';
import { THEME_BY_ID, themeStyle } from '../themes/themes';
import type { SavedGame } from './prefs';

function Head({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="screen-head">
      <button className="btn" onClick={onBack}>← Back</button>
      <h1>{title}</h1>
    </div>
  );
}

// ------------------------------------------------------------------ Daily challenge
export function Daily({ progress, saved, onPlay, onResume, onBack }: { progress: Progress; saved: SavedGame | null; onPlay: (date: string) => void; onResume: () => void; onBack: () => void }) {
  const [today] = useState(dayKey);
  const d = useMemo(() => dailyFor(today), [today]);
  const done = progress.days[today];
  const streak = liveStreak(progress, today);
  // the current month, starting on Monday
  const [y, m, day] = today.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const days = new Date(y, m, 0).getDate();
  return (
    <div className="screen form-screen daily-screen">
      <Head title="Daily challenge" onBack={onBack} />
      <div className="form-grid daily-card">
        <p className="daily-date">{new Date(y, m - 1, day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h2 className="daily-goal">{done ? '★ ' : ''}{d.goal.text}</h2>
        <p>Everyone gets this same deal today. First to 100 points, and the winner of a battle scores both cards.</p>
        <p><b>Your opponents:</b> {d.settings.bots!.map((b) => b.name).join(' and ')}. {d.settings.bots!.map((b) => castMember(b.name)?.blurb).join(' ')}</p>
        {done && <p><b>{done === 'win' ? 'Goal complete, and you won the game!' : 'Goal complete!'}</b> {done === 'goal' ? 'Win the game too for a gold day.' : 'A new challenge comes tomorrow.'}</p>}
        <div className="form-actions">
          {saved && <button className="btn primary big" onClick={onResume}>Continue</button>}
          <button className={`btn big ${saved ? '' : 'primary'}`} onClick={() => { sfx('click'); onPlay(today); }}>{saved ? 'Start again' : done ? 'Play again' : 'Play today’s challenge'}</button>
        </div>
      </div>
      <div className="form-grid">
        <p className="daily-streak">🔥 Streak: <b>{streak}</b> day{streak === 1 ? '' : 's'} · Best: <b>{progress.bestStreak}</b> · Completed: <b>{Object.keys(progress.days).length}</b></p>
        <div className="calendar" aria-label="This month">
          {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
          {Array.from({ length: days }, (_, i) => {
            const grade = progress.days[`${today.slice(0, 8)}${String(i + 1).padStart(2, '0')}`];
            return <span key={i} className={`cal ${grade ?? ''} ${i + 1 === day ? 'today' : ''}`} title={grade === 'win' ? 'Goal and game won' : grade ? 'Goal complete' : undefined}>{i + 1}{grade && <i>★</i>}</span>;
          })}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Adventure
export function Adventure({ progress, saved, onPlay, onResume, onBack }: { progress: Progress; saved: SavedGame | null; onPlay: (i: number, help?: boolean) => void; onResume: () => void; onBack: () => void }) {
  const at = Math.min(progress.stage, STAGES.length - 1);
  const [open, setOpen] = useState(saved?.meta.stage ?? at);
  return (
    <div className="screen form-screen adventure-screen">
      <Head title="Adventure" onBack={onBack} />
      <p>Eight tables, eight opponents, and the Rogue at the end of the road. Each table has its own look and its own rule.</p>
      <ol className="road">
        {STAGES.map((s, i) => {
          const locked = i > progress.stage;
          const t = THEME_BY_ID[s.theme];
          const mine = saved?.meta.stage === i;
          return (
            <li key={s.name} className={`stop ${locked ? 'locked' : ''} ${open === i && !locked ? 'open' : ''} ${s.boss ? 'boss' : ''}`} style={themeStyle(t) as React.CSSProperties}>
              <button className="stop-head" disabled={locked} aria-expanded={open === i} onClick={() => { sfx('click'); setOpen(i); }}>
                <span className="stop-n">{i < progress.stage ? '★' : locked ? '🔒' : i + 1}</span>
                <span><b>{locked && s.boss ? 'The last table' : s.name}</b><small>{s.boss ? 'Boss battle' : s.bots.map((b) => b.name).join(' and ')} · {t.name}</small></span>
              </button>
              {open === i && !locked && (
                <div className="stop-body">
                  <p className="boast">“{s.hello}”</p>
                  <p><b>Table rule:</b> {s.rule}</p>
                  <p className="muted">First to {String(s.options.target ?? 100)} points.</p>
                  <div className="form-actions">
                    {mine && <button className="btn primary" onClick={onResume}>Continue</button>}
                    {progress.losses >= 3 && i === progress.stage && <button className="btn" onClick={() => onPlay(i, true)}>Play an easier version</button>}
                    <button className={`btn ${mine ? '' : 'primary'}`} onClick={() => { sfx('click'); onPlay(i); }}>{mine ? 'Start again' : i < progress.stage ? 'Play again' : 'Sit down'}</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ------------------------------------------------------------------ Achievements
/** Progress towards achievements that build up over many games. */
function soFar(id: string, p: Progress): number | null {
  if (id === 'ten') return p.wins;
  if (id === 'slap') return p.slaps;
  if (id === 'cards') return p.cards.filter((r) => r !== '0').length;
  if (id === 'streak') return p.bestStreak;
  if (id === 'road' || id === 'rogue') return p.stage;
  return null;
}

export function Trophies({ progress, onPick, onBack }: { progress: Progress; onPick: (back: string) => void; onBack: () => void }) {
  const got = ACHIEVEMENTS.filter((a) => progress.got[a.id]).length;
  return (
    <div className="screen form-screen trophies-screen">
      <Head title="Achievements" onBack={onBack} />
      <h2>Card backs</h2>
      <p>Your choice shows on the table in every theme. (In 3D battles, cards keep the theme's own back.)</p>
      <div className="backs">
        {[{ id: '', name: 'Theme’s own' }, ...BACKS].map((b) => {
          const free = !b.id || backUnlocked(b.id, progress);
          const by = ACHIEVEMENTS.find((a) => a.back === b.id);
          return (
            <button key={b.id} className={`back-pick ${progress.back === b.id ? 'on' : ''}`} disabled={!free} aria-pressed={progress.back === b.id} onClick={() => { sfx('click'); onPick(b.id); }}>
              <span className="back-sample" data-back={b.id || undefined}><span className="card card-md back"><span className="card-back-art" /></span></span>
              <b>{b.name}</b>
              <small>{free ? (progress.back === b.id ? 'In use' : 'Tap to use') : `🔒 ${by?.text}`}</small>
            </button>
          );
        })}
      </div>
      <h2>{got} of {ACHIEVEMENTS.length} earned</h2>
      <p className="muted">Earned in games with one human player.</p>
      <ul className="trophies">
        {ACHIEVEMENTS.map((a) => {
          const n = soFar(a.id, progress);
          const have = !!progress.got[a.id];
          return (
            <li key={a.id} className={have ? 'got' : ''}>
              <span className="unlock-icon">{a.icon}</span>
              <div>
                <b>{a.name}</b>
                <p>{a.text}{!have && n !== null && ` (${Math.min(n, needOf(a))}/${needOf(a)})`}</p>
                {a.back && <small>Card back: {BACKS.find((b) => b.id === a.back)?.name}</small>}
              </div>
              {have && <span className="tick" aria-label="Earned">✓</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
