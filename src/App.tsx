import { useCallback, useEffect, useState } from 'react';
import { setMusic, setVolumes, unlockAudio } from './audio/audio';
import { createGame } from './engine/game';
import type { GameEvent, GameState, Settings } from './engine/types';
import { THEME_BY_ID, THEMES, themeStyle } from './themes/themes';
import { ThemeCtx } from './ui/themeCtx';
import { GameScreen } from './ui/GameScreen';
import { loadPrefs, loadSave, loadStats, savePrefs, saveStats, type Prefs, type Stats } from './ui/prefs';
import { Gallery, Learn, MainMenu, NewGame, SettingsPanel } from './ui/screens';

type Screen = 'menu' | 'new' | 'game' | 'learn' | 'gallery';

export default function App() {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [stats, setStats] = useState<Stats>(loadStats);
  const [screen, setScreen] = useState<Screen>('menu');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [learnOverlay, setLearnOverlay] = useState(false);
  const [game, setGame] = useState<{ state: GameState; events: GameEvent[]; key: number } | null>(null);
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

  // audio needs a user gesture
  useEffect(() => {
    const unlock = () => {
      unlockAudio().then(() => setVolumes(prefs.music, prefs.sfx, prefs.muted));
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onStats = useCallback((fn: (s: Stats) => Stats) => {
    setStats((s) => {
      const n = fn(s);
      saveStats(n);
      return n;
    });
  }, []);

  const start = (s: Settings) => {
    setPrefs((p) => ({ ...p, lastSettings: s }));
    const g = createGame(s);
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
      <div className="app" data-theme={theme.id}>
        <div className="table-bg" />
        {screen === 'menu' && (
          <MainMenu canResume={!!save} stats={stats} onResume={resume} onNew={() => setScreen('new')} onLearn={() => setScreen('learn')} onGallery={() => setScreen('gallery')} onSettings={() => setSettingsOpen(true)} />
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
        {settingsOpen && <SettingsPanel prefs={prefs} onChange={setPrefs} onClose={() => setSettingsOpen(false)} />}
      </div>
    </ThemeCtx.Provider>
  );
}
