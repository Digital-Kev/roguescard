import { useCallback, useEffect, useState } from 'react';
import { initAudio, onAudioState, audioRunning, resumeAudio, setMusic, setVolumes } from './audio/audio';
import { createGame } from './engine/game';
import { botsFor } from './progress/cast';
import { dailyFor, dayKey } from './progress/daily';
import { STAGES, stageSettings } from './progress/adventure';
import { backUnlocked } from './progress/achievements';
import { newMeta, type GameMeta, type Mode, type Progress } from './progress/store';
import type { GameEvent, GameState, Rank, Settings } from './engine/types';
import { THEME_BY_ID, THEMES, themeStyle } from './themes/themes';
import { Battles3dCtx, PowersOffCtx, ThemeCtx } from './ui/themeCtx';
import { GameScreen } from './ui/GameScreen';
import { clearSave, loadPrefs, loadProgress, loadSave, loadStats, saveGame, savePrefs, saveProgress, saveStats, type Prefs, type SavedGame, type Stats } from './ui/prefs';
import { CardHoldInfo } from './ui/cardHold';
import { primeSpeech } from './ui/Coach';
import { tutorialSettings } from './tutorial/script';
import { Adventure, Daily, Trophies } from './ui/progressScreens';
import { fourColourVars } from './ui/suitColours';
import { Online } from './ui/Online';
import { cleanCode } from './online/protocol';
import { TABLES_URL } from './online/link';
import { Gallery, Learn, MainMenu, NewGame, SettingsPanel } from './ui/screens';

const NO_RANKS: Rank[] = [];
const newSeed = () => (Date.now() ^ (Math.random() * 1e9)) >>> 0;

/** About five minutes: two opponents, first to 75, and the winner scores both cards. */
const QUICK: Partial<Settings> = { playerCount: 3, humanCount: 1, target: 75, countMode: 'all', off: [] };

/** Table code from an invitation link (?table=ABCDE). */
const INVITED = TABLES_URL ? cleanCode(new URLSearchParams(location.search).get('table') ?? '') : '';
const ONLINE_META = newMeta({ mode: 'online' });

type Screen = 'online' | 'daily' | 'adventure' | 'trophies' | 'menu' | 'new' | 'game' | 'learn' | 'gallery';

/** A number for each new game at a table, so its screen starts fresh. */
const gameKeys = new WeakMap<object, number>();
let lastKey = 0;
const gameKey = (g: object) => gameKeys.get(g) ?? (gameKeys.set(g, ++lastKey), lastKey);

export default function App() {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [stats, setStats] = useState<Stats>(loadStats);
  const [screen, setScreen] = useState<Screen>(INVITED ? 'online' : 'menu');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [learnOverlay, setLearnOverlay] = useState(false);
  const [game, setGame] = useState<{ state: GameState; events: GameEvent[]; key: number; tutorial?: boolean; meta?: GameMeta } | null>(null);
  const [save, setSave] = useState<SavedGame | null>(() => loadSave());
  const [progress, setProgress] = useState<Progress>(loadProgress);
  const stage = screen === 'game' && game?.meta?.mode === 'adventure' ? STAGES[game.meta.stage ?? 0] : null;
  const theme = THEME_BY_ID[stage?.theme ?? prefs.theme] ?? THEMES[0]; // adventure tables bring their own look
  const back = progress.back && backUnlocked(progress.back, progress) ? progress.back : undefined;

  // theme → document
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme.id;
    for (const [k, v] of Object.entries(themeStyle(theme))) root.style.setProperty(k, v);
    for (const [k, v] of Object.entries(fourColourVars(theme, prefs.fourColours))) root.style.setProperty(k, v);
    root.classList.toggle('big-text', prefs.bigText);
    root.classList.toggle('four-colours', prefs.fourColours);
  }, [theme, prefs.fourColours, prefs.bigText]);

  const onProgress = useCallback((p: Progress) => {
    saveProgress(p);
    setProgress(p);
  }, []);

  useEffect(() => {
    savePrefs(prefs);
    setVolumes(prefs.music, prefs.sfx, prefs.muted);
  }, [prefs]);

  useEffect(() => {
    if (screen !== 'game' && screen !== 'online') setMusic(theme.music, 'menu');
  }, [screen, theme]);

  // audio needs a user gesture (listeners stay on: phones re-suspend audio in the background)
  const [soundOn, setSoundOn] = useState(audioRunning());
  useEffect(() => {
    initAudio();
    return onAudioState(setSoundOn);
  }, []);

  const onStats = useCallback((fn: (s: Stats) => Stats) => {
    setStats((s) => {
      const n = fn(s);
      saveStats(n);
      return n;
    });
  }, []);

  const startTutorial = () => {
    primeSpeech(); // iOS: speech must first start inside a tap
    setPrefs((p) => ({ ...p, tutorialOffered: true }));
    const g = createGame(tutorialSettings());
    setGame({ state: g.state, events: g.events, key: Date.now(), tutorial: true });
    setScreen('game');
  };
  const skipTutorialOffer = () => setPrefs((p) => ({ ...p, tutorialOffered: true }));

  const start = (s: Settings) => {
    setPrefs((p) => ({ ...p, lastSettings: s }));
    launch({ ...s, bots: botsFor(s.playerCount - s.humanCount, s.difficulty) });
  };
  /** Deals a game and opens it. `settings` are kept inside the game only, never as the New game defaults. */
  const launch = (settings: Settings, meta = newMeta()) => {
    const g = createGame(settings);
    saveGame(g.state, meta);
    setGame({ state: g.state, events: g.events, key: Date.now(), meta });
    setScreen('game');
  };
  const quick = () => launch({ ...prefs.lastSettings, ...QUICK, humanNames: undefined, valueMode: 'true', lossRule: 'keep', defenderScores: false, bots: botsFor(2, prefs.lastSettings.difficulty), seed: newSeed() });
  const playDaily = (date: string) => {
    const d = dailyFor(date);
    launch(d.settings, newMeta({ mode: 'daily', date, goal: d.goal.id }));
  };
  const playStage = (i: number, help = false) => launch(stageSettings(i, newSeed(), help), newMeta({ mode: 'adventure', stage: i, help }));

  const resume = (saved: SavedGame | null) => {
    if (!saved) return;
    setGame({ state: saved.state, events: [], key: Date.now(), meta: saved.meta });
    setScreen('game');
  };

  /** Today's unfinished challenge; one from an earlier day is thrown away. */
  const todaysSave = () => {
    const s = loadSave('daily');
    if (s && s.meta.date !== dayKey()) clearSave('daily');
    return s && s.meta.date === dayKey() ? s : null;
  };

  // Android's back button: close what is open, else return to the menu
  useEffect(() => {
    const back = (e: Event) => {
      if (settingsOpen) setSettingsOpen(false);
      else if (learnOverlay) setLearnOverlay(false);
      else if (screen === 'game' || document.querySelector('.game')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      else if (screen !== 'menu') setScreen('menu');
      else return;
      e.preventDefault();
    };
    window.addEventListener('app-back', back);
    return () => window.removeEventListener('app-back', back);
  }, [screen, settingsOpen, learnOverlay]);

  return (
    <ThemeCtx.Provider value={theme}>
    <Battles3dCtx.Provider value={prefs.battles3d}>
    <PowersOffCtx.Provider value={(screen === 'game' && game?.state.settings.off) || NO_RANKS}>
      <div className="app" data-back={back} data-theme={theme.id}>
        <div className="table-bg" />
        {screen === 'menu' && (
          <MainMenu canResume={!!save} stats={stats} onResume={() => resume(save)} onQuick={quick} progress={progress} onOpen={setScreen} onTutorial={startTutorial}
            offerTutorial={!prefs.tutorialOffered} onSkipOffer={skipTutorialOffer} onNew={() => setScreen('new')} onLearn={() => setScreen('learn')} onGallery={() => setScreen('gallery')} onSettings={() => setSettingsOpen(true)} />
        )}
        {screen === 'new' && <NewGame initial={prefs.lastSettings} onStart={start} onBack={() => setScreen('menu')} />}
        {screen === 'online' && (
          <Online name={prefs.playerName} onName={(playerName) => setPrefs((p) => ({ ...p, playerName }))} invited={INVITED} onBack={() => setScreen('menu')}
            renderGame={(g, link, exit) => (
              <GameScreen key={`${link.code}-${gameKey(g)}`} initial={g.state} initialEvents={g.events} initialMeta={ONLINE_META} remote={link} prefs={prefs} theme={theme}
                progress={progress} onProgress={onProgress} onStats={onStats} onPrefs={setPrefs} paused={settingsOpen || learnOverlay}
                onOver={() => link.send({ t: 'start' })} onOpenSettings={() => setSettingsOpen(true)} onOpenLearn={() => setLearnOverlay(true)} onExit={exit} />
            )} />
        )}
        {screen === 'daily' && <Daily progress={progress} saved={todaysSave()} onPlay={playDaily} onResume={() => resume(todaysSave())} onBack={() => setScreen('menu')} />}
        {screen === 'adventure' && <Adventure progress={progress} saved={loadSave('adventure')} onPlay={playStage} onResume={() => resume(loadSave('adventure'))} onBack={() => setScreen('menu')} />}
        {screen === 'trophies' && <Trophies progress={progress} onPick={(id) => onProgress({ ...progress, back: id })} onBack={() => setScreen('menu')} />}
        {screen === 'learn' && <Learn onBack={() => setScreen('menu')} />}
        {screen === 'gallery' && <Gallery current={theme.id} onPick={(id) => setPrefs((p) => ({ ...p, theme: id }))} onBack={() => setScreen('menu')} />}
        {screen === 'game' && game && (
          <GameScreen
            key={game.key}
            initial={game.state}
            initialEvents={game.events}
            prefs={prefs}
            theme={theme}
            onStats={onStats}
            onPrefs={setPrefs}
            initialMeta={game.meta}
            progress={progress}
            onProgress={onProgress}
            onOver={(c, m) => {
              setSave(loadSave());
              if (c === 'map') setScreen('adventure');
              else if (m.mode === 'adventure') playStage((m.stage ?? 0) + (c === 'next' ? 1 : 0), c === 'again' && m.help);
              else if (m.mode === 'daily') playDaily(dayKey());
              else launch({ ...game.state.settings, seed: newSeed() });
            }}
            tutorial={game.tutorial}
            paused={settingsOpen || learnOverlay}
            onTutorialChoice={(c) => {
              if (c === 'replay') startTutorial();
              else {
                setSave(loadSave());
                setScreen(c === 'real' ? 'new' : 'menu');
              }
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenLearn={() => setLearnOverlay(true)}
            onExit={() => {
              setSave(loadSave());
              const m: Mode = game.meta?.mode ?? 'normal';
              setScreen(m === 'daily' || m === 'adventure' ? m : 'menu');
            }}
          />
        )}
        {learnOverlay && (
          <div className="overlay learn-overlay">
            <div className="panel wide">
              <Learn onBack={() => setLearnOverlay(false)} initialTab="cards" />
            </div>
          </div>
        )}
        {!soundOn && !prefs.muted && (
          <button className="sound-pill" onClick={() => resumeAudio()} title="Browsers start sound after your first tap">
            🔈 Tap for sound
          </button>
        )}
        {settingsOpen && <SettingsPanel prefs={prefs} onChange={setPrefs} onClose={() => setSettingsOpen(false)} />}
        <CardHoldInfo />
      </div>
    </PowersOffCtx.Provider>
    </Battles3dCtx.Provider>
    </ThemeCtx.Provider>
  );
}
