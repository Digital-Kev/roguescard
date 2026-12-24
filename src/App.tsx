import { useCallback, useEffect, useState } from 'react';
import { initAudio, onAudioState, audioRunning, resumeAudio, setMusic, setVolumes } from './audio/audio';
import { createGame } from './engine/game';
import type { GameEvent, GameState, Settings } from './engine/types';
import { THEME_BY_ID, THEMES, themeStyle } from './themes/themes';
import { Battles3dCtx, ThemeCtx } from './ui/themeCtx';
import { GameScreen } from './ui/GameScreen';
import { loadPrefs, loadSave, loadStats, saveGame, savePrefs, saveStats, type Prefs, type Stats } from './ui/prefs';
import { CardHoldInfo } from './ui/cardHold';
import { primeSpeech } from './ui/Coach';
import { tutorialSettings } from './tutorial/script';
import { Gallery, Learn, MainMenu, NewGame, SettingsPanel } from './ui/screens';

type Screen = 'menu' | 'new' | 'game' | 'learn' | 'gallery';

export default function App() {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [stats, setStats] = useState<Stats>(loadStats);
  const [screen, setScreen] = useState<Screen>('menu');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [learnOverlay, setLearnOverlay] = useState(false);
  const [game, setGame] = useState<{ state: GameState; events: GameEvent[]; key: number; tutorial?: boolean } | null>(null);
  const [save, setSave] = useState<GameState | null>(loadSave);
  const theme = THEME_BY_ID[prefs.theme] ?? THEMES[0];

  // theme → document
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme.id;
    for (const [k, v] of Object.entries(themeStyle(theme))) root.style.setProperty(k, v);
  }, [theme]);

  useEffect(() => {
    savePrefs(prefs);
    setVolumes(prefs.music, prefs.sfx, prefs.muted);
  }, [prefs]);

  useEffect(() => {
    if (screen !== 'game') setMusic(theme.music, 'menu');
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
    const g = createGame(s);
    saveGame(g.state);
    setGame({ state: g.state, events: g.events, key: Date.now() });
    setScreen('game');
  };

  const resume = () => {
    if (!save) return;
    setGame({ state: save, events: [], key: Date.now() });
    setScreen('game');
  };

  return (
    <ThemeCtx.Provider value={theme}>
    <Battles3dCtx.Provider value={prefs.battles3d}>
      <div className="app" data-theme={theme.id}>
        <div className="table-bg" />
        {screen === 'menu' && (
          <MainMenu canResume={!!save} stats={stats} onResume={resume} onTutorial={startTutorial}
            offerTutorial={!prefs.tutorialOffered} onSkipOffer={skipTutorialOffer} onNew={() => setScreen('new')} onLearn={() => setScreen('learn')} onGallery={() => setScreen('gallery')} onSettings={() => setSettingsOpen(true)} />
        )}
        {screen === 'new' && <NewGame initial={prefs.lastSettings} onStart={start} onBack={() => setScreen('menu')} />}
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
              setScreen('menu');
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
    </Battles3dCtx.Provider>
    </ThemeCtx.Provider>
  );
}
