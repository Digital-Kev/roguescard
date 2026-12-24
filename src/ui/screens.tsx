import { useContext, useEffect, useState } from 'react';
import { sfx, testSound, unmute } from '../audio/audio';
import { ALL_RANKS, CARD_INFO, decksFor, SUIT_SYMBOL } from '../engine/cards';
import type { Card, Rank, Settings } from '../engine/types';
import { STAGES } from '../progress/adventure';
import { ACHIEVEMENTS } from '../progress/achievements';
import { botsFor, castMember, STYLE_NAME } from '../progress/cast';
import { dayKey } from '../progress/daily';
import { liveStreak, type Progress } from '../progress/store';
import { warmFlat } from '../flat/screen';
import { warmUp } from '../holo/engine';
import { THEMES, themeStyle, type ThemeSpec } from '../themes/themes';
import { BattleArena } from './HoloArena';
import { CardView } from './CardView';
import { Explainer } from './Explainer';
import { Battles3dCtx, ThemeCtx } from './themeCtx';
import { SIMPLE_OFF } from './houseRules';
import { TABLES_URL } from '../online/link';
import { JesterHolo } from './JesterHolo';
import logoUrl from '../assets/logo.svg';
import { demoScript, DEMO_NAMES } from './demo';
import { TEST_LABEL, type Prefs, type Speed, type Stats } from './prefs';

// ------------------------------------------------------------------ Main menu
export function MainMenu({ canResume, stats, onResume, onNew, onLearn, onGallery, onSettings, onTutorial, offerTutorial, onSkipOffer, onQuick, onOpen, progress }: {
  canResume: boolean; stats: Stats; onResume: () => void; onNew: () => void; onLearn: () => void; onGallery: () => void; onSettings: () => void;
  onTutorial: () => void; offerTutorial: boolean; onSkipOffer: () => void;
  onQuick: () => void; onOpen: (s: 'online' | 'daily' | 'adventure' | 'trophies') => void; progress: Progress;
}) {
  const today = dayKey();
  const streak = liveStreak(progress, today);
  const fan: Card[] = [
    { id: 'm1', rank: 'JESTER', suit: null }, { id: 'm2', rank: 'A', suit: 'S' }, { id: 'm3', rank: 'K', suit: 'H' },
    { id: 'm4', rank: '10', suit: 'D' }, { id: 'm5', rank: '00', suit: null },
  ];
  return (
    <div className="screen menu-screen">
      <div className="title-fan">
        {fan.map((c, i) => <CardView key={c.id} card={c} faceUp size="lg" style={{ ['--i' as string]: i - 2 }} className="fan-card" />)}
      </div>
      <div className="title-lockup">
        <img className="game-logo" src={logoUrl} alt="" width={84} height={84} />
        <h1 className="game-title">Rogue's Card</h1>
        {TEST_LABEL && <p className="test-label">{TEST_LABEL}</p>}
      </div>
      <p className="tagline">War with tricks: dice, slaps and hologram battles.</p>
      <div className="menu-buttons">
        {canResume && <button className="btn primary big" onClick={onResume}>Continue game</button>}
        <button className={`btn ${canResume ? '' : 'primary'} big`} onClick={onNew}>New game</button>
        {TABLES_URL && <button className="btn big" onClick={() => onOpen('online')}>Play with friends online</button>}
        <div className="menu-grid">
          <button className="btn tile" onClick={onQuick}><b>⚡ Quick game</b><small>About 5 minutes</small></button>
          <button className="btn tile" onClick={() => onOpen('daily')}><b>📅 Daily challenge</b><small>{progress.days[today] ? `Done today ★${streak > 1 ? ` · ${streak} in a row` : ''}` : streak > 0 ? `Keep your streak of ${streak}` : 'One deal, one goal'}</small></button>
          <button className="btn tile" onClick={() => onOpen('adventure')}><b>🗺️ Adventure</b><small>{progress.stage >= STAGES.length ? 'Finished! Play again' : `Opponent ${progress.stage + 1} of ${STAGES.length}`}</small></button>
          <button className="btn tile" onClick={() => onOpen('trophies')}><b>🏅 Achievements</b><small>{ACHIEVEMENTS.filter((a) => progress.got[a.id]).length} of {ACHIEVEMENTS.length} · card backs</small></button>
        </div>
        <button className="btn big" onClick={onTutorial}>★ Tutorial: learn by playing</button>
        <button className="btn big" onClick={onLearn}>How to play · Rules · Cards · FAQ</button>
        <button className="btn big" onClick={onGallery}>Theme gallery (21 designs)</button>
        <button className="btn big" onClick={onSettings}>Settings</button>
      </div>
      {offerTutorial && (
        <div className="overlay tutorial-offer">
          <div className="panel">
            <JesterHolo big />
            <h2>New here?</h2>
            <p>The Jester can show you how to play in a quick practice game.</p>
            <div className="menu-buttons">
              <button className="btn primary big" onClick={onTutorial}>Yes, show me!</button>
              <button className="btn big" onClick={onSkipOffer}>Skip, I know how to play</button>
            </div>
          </div>
        </div>
      )}
      <p className="stats-line">Games {stats.played} · Wins {stats.won} · Best score {stats.bestScore} · Wars started {stats.wars} · Slaps won {stats.slaps}</p>
    </div>
  );
}

// ------------------------------------------------------------------ New game
export function NewGame({ initial, onStart, onBack }: { initial: Settings; onStart: (s: Settings) => void; onBack: () => void }) {
  const [s, setS] = useState<Settings>({ ...initial, humanCount: Math.max(1, Math.min(initial.humanCount, initial.playerCount)) });
  const [names, setNames] = useState<string[]>(initial.humanNames ?? []);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    sfx('click');
    setS((x) => {
      const n = { ...x, [k]: v };
      if (n.humanCount > n.playerCount) n.humanCount = n.playerCount;
      return n;
    });
  };
  const decks = decksFor(s.playerCount);
  const off = s.off ?? [];
  const [powersOpen, setPowersOpen] = useState(off.length > 0);
  const foes = botsFor(s.playerCount - s.humanCount);
  return (
    <div className="screen form-screen">
      <h1>New game</h1>
      <div className="form-grid">
        <Field label="Players" hint={`${decks} deck${decks > 1 ? 's' : ''} · ${decks * 64} cards`}>
          <input type="range" min={2} max={12} value={s.playerCount} onChange={(e) => set('playerCount', Number(e.target.value))} />
          <b className="range-val">{s.playerCount}</b>
        </Field>
        <Field label="Humans (pass‑and‑play)" hint={s.humanCount > 1 ? 'Hands hide between turns' : 'You vs computer players'}>
          <input type="range" min={1} max={s.playerCount} value={s.humanCount} onChange={(e) => set('humanCount', Number(e.target.value))} />
          <b className="range-val">{s.humanCount}</b>
        </Field>
        {s.humanCount > 1 && (
          <Field group label="Names">
            <div className="names">
              {Array.from({ length: s.humanCount }, (_, i) => (
                <input key={i} placeholder={`Player ${i + 1}`} value={names[i] ?? ''} onChange={(e) => setNames((n) => { const c = n.slice(); c[i] = e.target.value; return c; })} />
              ))}
            </div>
          </Field>
        )}
        {foes.length > 0 && (
          <Field group label="Your opponents">
            <div className="foes">{foes.map((f) => <span key={f.name} title={castMember(f.name)?.blurb}><b>{f.name}</b> {STYLE_NAME[f.style]}</span>)}</div>
          </Field>
        )}
        <Field group label="Computer difficulty">
          <Seg value={s.difficulty} options={[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]} onChange={(v) => set('difficulty', v)} />
        </Field>
        <Field group label="Win condition">
          <Seg value={String(s.target)} options={[['50', '50 pts'], ['100', '100 pts'], ['200', '200 pts'], ['300', '300 pts'], ['deck', 'Until cards are gone']]} onChange={(v) => set('target', v === 'deck' ? 'deck' : (Number(v) as 100))} />
        </Field>
        <Field group label="Card powers" hint={off.length ? 'House rules: cards that are off fight as plain numbers' : 'All special powers are on'}>
          <Seg value={!off.length ? 'all' : sameRanks(off, SIMPLE_OFF) ? 'simple' : 'own'} options={[['all', 'All on'], ['simple', 'Simple (younger players)'], ['own', 'Choose…']]}
            onChange={(v) => { if (v !== 'own') set('off', v === 'simple' ? SIMPLE_OFF : []); setPowersOpen(v === 'own'); }} />
          {powersOpen && (
            <div className="powers">
              {ALL_RANKS.map((r) => (
                <button type="button" key={r} role="switch" aria-checked={!off.includes(r)} className={off.includes(r) ? '' : 'on'} title={CARD_INFO[r].short}
                  onClick={() => set('off', off.includes(r) ? off.filter((x) => x !== r) : [...off, r])}>
                  <b>{r === 'JESTER' ? '★' : r}</b> {CARD_INFO[r].name}
                </button>
              ))}
            </div>
          )}
        </Field>
        <Field group label="Card values" hint={s.valueMode === 'true' ? 'Points = printed value (A 14, Jester 15)' : '0–9 score 5 · 10 and up score 10'}>
          <Seg value={s.valueMode} options={[['true', 'True value'], ['fives', 'Multiples of 5']]} onChange={(v) => set('valueMode', v)} />
        </Field>
        <Field group label="Counting" hint={s.countMode === 'opponent' ? "Winner scores the loser's card" : 'Winner scores both cards (faster game)'}>
          <Seg value={s.countMode} options={[['opponent', 'Opponent cards only'], ['all', 'All cards']]} onChange={(v) => set('countMode', v)} />
        </Field>
        <Field group label="When an attack fails" hint={s.lossRule === 'keep' ? "Defender's card flips back and their row is shuffled" : 'Both cards are discarded; defender refills'}>
          <Seg value={s.lossRule} options={[['keep', 'Defender keeps card'], ['discard', 'Both discard']]} onChange={(v) => set('lossRule', v)} />
        </Field>
        <Field group label="Defender scores on a win" hint={s.defenderScores ? "Defender scores the attacker's card" : 'Traditional: only attackers score'}>
          <Seg value={s.defenderScores ? 'on' : 'off'} options={[['off', 'Off (traditional)'], ['on', 'On']]} onChange={(v) => set('defenderScores', v === 'on')} />
        </Field>
      </div>
      <div className="form-actions">
        <button className="btn big" onClick={onBack}>Back</button>
        <button className="btn primary big" onClick={() => { sfx('click'); onStart({ ...s, humanNames: names, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 }); }}>Deal the cards</button>
      </div>
    </div>
  );
}

const sameRanks = (a: Rank[], b: Rank[]) => a.length === b.length && a.every((r) => b.includes(r));

/** `group`: several buttons or inputs. A <label> there would pass a tap on the text to the first one. */
function Field({ label, hint, group, children }: { label: string; hint?: string; group?: boolean; children: React.ReactNode }) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className="field" {...(group ? { role: 'group', 'aria-label': label } : {})}>
      <span className="field-label">{label}</span>
      <div className="field-ctl">{children}</div>
      {hint && <span className="field-hint">{hint}</span>}
    </Tag>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: string; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup">
      {options.map(([v, l]) => (
        <button type="button" key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ Settings
export function SettingsPanel({ prefs, onChange, onClose }: { prefs: Prefs; onChange: (p: Prefs) => void; onClose: () => void }) {
  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) => onChange({ ...prefs, [k]: v });
  return (
    <div className="overlay" onClick={onClose}>
      <div className="panel settings-panel" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>
        <Field label={`Music volume ${Math.round(prefs.music * 100)}`}>
          <input type="range" min={0} max={1} step={0.05} value={prefs.music} onChange={(e) => set('music', Number(e.target.value))} />
        </Field>
        <Field label={`Effects volume ${Math.round(prefs.sfx * 100)}`}>
          <input type="range" min={0} max={1} step={0.05} value={prefs.sfx} onChange={(e) => set('sfx', Number(e.target.value))} />
        </Field>
        <Field group label="Sound">
          <Seg value={prefs.muted ? 'off' : 'on'} options={[['on', 'On'], ['off', 'Muted']]} onChange={(v) => { if (v === 'on') unmute(); set('muted', v === 'off'); }} />
        </Field>
        <Field group label="Check sound" hint="On iPhone/iPad, sound plays even with the silent switch on. Turn up the media volume if you hear nothing.">
          <button className="btn" onClick={() => testSound()}>🔊 Play test sound</button>
        </Field>
        <Field group label="Jester tips" hint="A one-time tip the first time each special card battles in a real game">
          <Seg value={prefs.jesterTips ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onChange={(v) => set('jesterTips', v === 'on')} />
        </Field>
        <Field group label="Tutorial voice" hint="The Jester reads tutorial tips aloud">
          <Seg value={prefs.coachVoice ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onChange={(v) => set('coachVoice', v === 'on')} />
        </Field>
        <Field group label="Animation speed" hint="Instant skips battle animations and shows a one-line result instead">
          <Seg<Speed> value={prefs.speed} options={[['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant']]} onChange={(v) => set('speed', v)} />
        </Field>
        <Field group label="Battle animations" hint="Flat cards turns off all 3D: the cards themselves fight. Best for older or slower devices.">
          <Seg value={prefs.battles3d ? '3d' : 'flat'} options={[['3d', '3D holograms'], ['flat', 'Flat cards (no 3D)']]} onChange={(v) => set('battles3d', v === '3d')} />
        </Field>
        <Field group label="Text size" hint="Larger words, scores and card numbers">
          <Seg value={prefs.bigText ? 'big' : 'normal'} options={[['normal', 'Normal'], ['big', 'Large']]} onChange={(v) => set('bigText', v === 'big')} />
        </Field>
        <Field group label="Suit colours" hint="Four colours: hearts red, spades black or white, diamonds blue, clubs green">
          <Seg value={prefs.fourColours ? 'four' : 'two'} options={[['two', 'Two (classic)'], ['four', 'Four']]} onChange={(v) => set('fourColours', v === 'four')} />
        </Field>
        <Field group label="Opponents' comments" hint="Computer players say something after a battle">
          <Seg value={prefs.chatter ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onChange={(v) => set('chatter', v === 'on')} />
        </Field>
        <Field label="Theme">
          <select value={prefs.theme} onChange={(e) => set('theme', e.target.value)}>
            {THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
        <button className="btn primary big" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Gallery
export function Gallery({ current, onPick, onBack }: { current: string; onPick: (id: string) => void; onBack: () => void }) {
  const [preview, setPreview] = useState<{ theme: string; rank: Rank; key: number } | null>(null);
  const in3d = useContext(Battles3dCtx);
  useEffect(() => {
    (in3d ? warmUp : warmFlat)();
  }, [in3d]);
  const sample: Card[] = [
    { id: 'g1', rank: 'A', suit: 'S' }, { id: 'g2', rank: 'K', suit: 'H' }, { id: 'g3', rank: '7', suit: 'D' }, { id: 'g4', rank: 'JESTER', suit: null },
  ];
  const ranks: Rank[] = ['K', 'JESTER', '10', '4', '00', '8', '2', '1', '3', 'A'];
  const group = (g: ThemeSpec['group']) => THEMES.filter((t) => t.group === g);
  const tile = (t: ThemeSpec, i: number) => (
    <ThemeCtx.Provider value={t} key={t.id}>
      <div className={`theme-tile ${current === t.id ? 'active' : ''}`} data-theme={t.id} style={themeStyle(t) as React.CSSProperties}>
        <div className="tile-table">
          <div className="tile-cards" style={{ visibility: preview?.theme === t.id ? 'hidden' : undefined }}>
            {sample.map((c, k) => <CardView key={c.id} card={c} faceUp size="md" style={{ ['--i' as string]: k - 1.5 }} className="fan-card" />)}
            <CardView card={sample[0]} faceUp={false} size="md" cid={`back-${t.id}`} />
          </div>
          {preview?.theme === t.id && (
            <BattleArena key={preview.key} script={demoScript(preview.rank, preview.key)} names={DEMO_NAMES} speed={0.8} compact onDone={() => setPreview(null)} />
          )}
        </div>
        <div className="tile-info">
          <h3>{t.name}</h3>
          <p>{t.blurb}</p>
          <div className="tile-actions">
            <button className="btn" onClick={() => setPreview({ theme: t.id, rank: ranks[i % ranks.length], key: Date.now() })}>▶ Battle preview</button>
            <button className="btn primary" onClick={() => onPick(t.id)}>{current === t.id ? '✓ In use' : 'Use theme'}</button>
          </div>
        </div>
      </div>
    </ThemeCtx.Provider>
  );
  return (
    <div className="screen gallery-screen">
      <div className="screen-head">
        <button className="btn" onClick={onBack}>← Back</button>
        <h1>Theme gallery</h1>
      </div>
      <h2>House style</h2>
      <div className="gallery-grid">{group('house').map(tile)}</div>
      <h2>Inspired by classic card looks</h2>
      <div className="gallery-grid">{group('classic').map((t, i) => tile(t, i + 1))}</div>
      <h2>Styles you requested</h2>
      <div className="gallery-grid">{group('style').map((t, i) => tile(t, i + 4))}</div>
    </div>
  );
}

// ------------------------------------------------------------------ Learn
type Tab = 'how' | 'rules' | 'cards' | 'moves' | 'faq';

export function Learn({ onBack, initialTab = 'how' }: { onBack: () => void; initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  return (
    <div className="screen learn-screen">
      <div className="screen-head">
        <button className="btn" onClick={onBack}>← Back</button>
        <h1>Learn</h1>
      </div>
      <nav className="tabs">
        {([['how', 'How it works'], ['rules', 'Rules'], ['cards', 'Card guide'], ['moves', 'Moves'], ['faq', 'FAQ']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => { sfx('click'); setTab(k); }}>{l}</button>
        ))}
      </nav>
      <div className="learn-body">
        {tab === 'how' && <HowItWorks />}
        {tab === 'rules' && <Rules />}
        {tab === 'cards' && <CardGuide />}
        {tab === 'moves' && <Moves />}
        {tab === 'faq' && <Faq />}
      </div>
    </div>
  );
}

function HowItWorks() {
  const steps = [
    ['Deal', 'Everyone gets 10 cards. The rest is the draw pile in the middle.'],
    ['Hide your defense', 'Choose 5 cards to place face down in front of you. The other 5 are your hand.'],
    ['Attack', "On your turn, pick a hand card and aim it at any opponent's face-down card."],
    ['Battle', 'The defender flips the card. Abilities fire, dice roll, and the higher value wins (lower under Reverse).'],
    ['Score', "Win and you score the defender's card. Lose and your card is discarded."],
    ['Tie → War', 'Play another hand card against another face-down card. The winner of the war takes every card in it.'],
    ['Refill', 'Attacker and defender draw back to 5 in hand and 5 face down. Then the next player attacks.'],
    ['Win', 'First to the target score wins (50 / 100 / 200 / 300), or the most points when the cards run out.'],
  ];
  return (
    <>
    <Explainer />
    <div className="how">
      {steps.map(([t, d], i) => (
        <div key={t} className="how-step">
          <span className="how-n">{i + 1}</span>
          <div><h3>{t}</h3><p>{d}</p></div>
        </div>
      ))}
      <div className="how-step tip">
        <span className="how-n">♥</span>
        <div><h3>Suit advantage</h3><p>{SUIT_SYMBOL.H} beats {SUIT_SYMBOL.S}, {SUIT_SYMBOL.S} beats {SUIT_SYMBOL.D}, {SUIT_SYMBOL.D} beats {SUIT_SYMBOL.C}, {SUIT_SYMBOL.C} beats {SUIT_SYMBOL.H}. Facing the suit you beat gives you +2 battle value.</p></div>
      </div>
    </div>
    </>
  );
}

function Rules() {
  return (
    <div className="rules prose">
      <h2>Setup</h2>
      <ul>
        <li>One deck has 64 cards: 0–10, J, Q, K, A in four suits, plus 2 Jesters and 2 Double-O (00).</li>
        <li>Decks in play: 2–3 players → 1 · 4–6 → 2 · 7–9 → 3 · 10–12 → 4.</li>
        <li>Deal 10 each. Everyone chooses 5 to place face down; 5 stay in hand.</li>
      </ul>
      <h2>Your turn</h2>
      <ol>
        <li>Pick one hand card (optionally with a 0 for a Zero to Hero combo) and one opponent face-down card.</li>
        <li>The card flips. Effects resolve in this order: <b>0 combo</b> → <b>9 on defense</b> → <b>7 / 4 / 00 strip abilities</b> → <b>10 auto-wins</b> → <b>6 redirect / J slap</b> → <b>dice and values</b> → <b>suit +2</b> → <b>Reverse</b>.</li>
        <li><b>Win:</b> score the defender's card. Both cards go to the discard pile.</li>
        <li><b>Lose:</b> your card is discarded. The defender's card flips back down and their row is shuffled (or both are discarded, depending on the option).</li>
        <li><b>Tie:</b> WAR. Play another hand card at another face-down card of the same defender. Win any war battle to take the whole pot (every card, yours included). Lose one and the war is lost. If the defender runs out of face-down cards, or you run out of hand cards, it's a <b>full defense</b>: everything is discarded.</li>
        <li><b>Refill:</b> the attacker draws back to 5. The defender draws, then chooses which cards go face down into empty slots. A hand over 5 is discarded down to 5 at the end of the turn.</li>
      </ol>
      <h2>Dice</h2>
      <ul>
        <li><b>Normal</b> 1–6 · <b>Nat</b> 1–20 · <b>High</b> 8–15 · <b>Low</b> 0–5</li>
      </ul>
      <h2>Scoring options</h2>
      <ul>
        <li><b>True value:</b> points equal the printed value (A 14, Jester 15, 0 and 00 = 0). <b>Multiples of 5:</b> 0–9 score 5, 10 and up score 10.</li>
        <li><b>Opponent cards only</b> (default) or <b>all cards</b> (you also score your own winning card).</li>
        <li><b>Defender scores</b> (optional): a defender who wins scores the attacker's card.</li>
        <li>Dice never change points. A 10 scores the difference; 00 scores double.</li>
      </ul>
      <h2>Winning</h2>
      <ul>
        <li>First to 100 / 200 / 300 wins. In "until cards are gone", the game ends when the draw pile runs out; highest score wins.</li>
        <li>In point games, the discard pile is reshuffled into a new draw pile when needed.</li>
      </ul>
    </div>
  );
}

function CardGuide() {
  const [demo, setDemo] = useState<{ rank: Rank; key: number } | null>(null);
  const in3d = useContext(Battles3dCtx);
  useEffect(() => {
    (in3d ? warmUp : warmFlat)();
  }, [in3d]);
  return (
    <div className="card-guide">
      {ALL_RANKS.map((r) => {
        const info = CARD_INFO[r];
        const card: Card = { id: `cg-${r}`, rank: r, suit: r === 'JESTER' || r === '00' ? null : 'H' };
        return (
          <div className="guide-row" key={r}>
            <CardView card={card} faceUp size="md" />
            <div className="guide-text">
              <h3>{info.name} <span className="muted">· value {info.value} · {roleLabel(info.role)}</span></h3>
              <p>{info.long}</p>
              <p className="tip">💡 {info.tip}</p>
            </div>
            <button className="btn" onClick={() => setDemo({ rank: r, key: Date.now() })}>▶ See it</button>
            {demo?.rank === r && (
              <div className="guide-demo">
                <BattleArena key={demo.key} script={demoScript(r, demo.key)} names={DEMO_NAMES} speed={1} compact onDone={() => {}} />
                <button className="btn" onClick={() => setDemo({ rank: r, key: Date.now() })}>↻ Replay (new dice)</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function roleLabel(r: string) {
  return { both: 'attack & defense', attack: 'attack only', defense: 'defense only', combo: 'combo from hand' }[r];
}

function Moves() {
  const moves: [string, string][] = [
    ['Attack', 'Select a hand card, then click an opponent face-down card. Keys 1–5 select hand cards.'],
    ['Zero to Hero combo', 'With a 0 in hand, select another card and toggle "Zero to Hero" (or click the 0). The combo always wins and you draw 2 extra cards.'],
    ['War', 'After a tie, select another hand card and click one of the defender’s remaining face-down cards. Repeat until someone wins.'],
    ['Big Swing (King)', 'After the King wins, click the card left or right of the first target for a second battle.'],
    ['Switch (Queen)', 'After the battle, the defender’s hand and face-down row trade places and the row is shuffled.'],
    ['Slap (Jack)', 'Watch the two flipping piles and press SPACE / tap your zone the instant a J, Jester or 8 appears. Too early = you lose.'],
    ['Flip (6)', 'When your face-down 6 is attacked, choose a new target from another player. Then you draw a free card and may swap the 6 out.'],
    ['Place', 'After a battle, refill empty face-down slots by choosing cards from your hand.'],
    ['Discard down', 'If you hold more than 5 cards at the end of a turn, choose which to discard.'],
    ['Pass-and-play', 'With 2+ humans, a hand-over screen hides cards between players. Slap keys: A (attacker) and L (defender).'],
    ['Speed & skip', 'Use Settings → Animation speed, or the Skip button during a battle.'],
    ['No 3D', 'On an older device, choose Settings → Battle animations → Flat cards. The cards fight each other without any 3D.'],
  ];
  return (
    <div className="moves">
      {moves.map(([t, d]) => (
        <div className="move-item" key={t}><h3>{t}</h3><p>{d}</p></div>
      ))}
    </div>
  );
}

function Faq() {
  const qa: [string, string][] = [
    ['What beats a 10?', 'A 7, 4 or 00 removes its ability (then it is a plain 10). A defensive 9 voids the battle. A Zero to Hero combo beats everything. Another 10 ties.'],
    ['Does a defending card use its ability?', 'Yes, unless it is attack-only (K, Q, 00, and a lone 0). The 9 and 6 only work on defense. A defending Jack starts the slap game just like an attacking one.'],
    ['Do dice rolls change my score?', 'No. Dice only set the battle value. Points come from the printed value (10 and 00 have special scoring).'],
    ['What happens when two nullifiers meet (7 vs 4)?', 'They strip each other and the plain numbers fight.'],
    ['Who picks the next card in a war?', 'The attacker picks both the hand card and which face-down card to hit.'],
    ['When does the suit bonus apply?', 'When your suit beats the opponent’s suit (♥>♠>♦>♣>♥): +2 battle value. Under Reverse it becomes −2, so it still helps you.'],
    ['What if the draw pile runs out?', 'In point games, the discard pile is shuffled into a new draw pile. In "until cards are gone", the game ends at the end of that turn.'],
    ['Can the Ace be 1?', 'Yes, automatically, whenever Reverse (a 5 or a 3) is active. It still scores 14 points.'],
    ['What does Double-O score?', "If it wins, double the defender's card points."],
    ['Is there online play?', 'Not yet. The engine is built so online multiplayer can be added later.'],
    ['Where is my progress saved?', 'In this browser: settings, stats and an unfinished game.'],
  ];
  return (
    <div className="faq">
      {qa.map(([q, a]) => (
        <details key={q}><summary>{q}</summary><p>{a}</p></details>
      ))}
    </div>
  );
}
