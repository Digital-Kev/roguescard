import type { GameState } from '../engine/types';
import { youText } from '../engine/text';
import { LINES } from '../progress/cast';
import { STAGES } from '../progress/adventure';
import { dayKey, goalById } from '../progress/daily';
import { liveStreak, type GameMeta, type Progress } from '../progress/store';

export type OverChoice = 'menu' | 'again' | 'next' | 'map';

export function GameOver({ state, meta, progress, onReplay, onChoose, host }: {
  state: GameState; meta: GameMeta; progress: Progress; onReplay?: () => void; /** Online: may this player deal again? */ host?: boolean; onChoose: (c: OverChoice) => void;
}) {
  const humanWon = state.winners.some((w) => state.players[w].isHuman);
  const ranked = state.players.slice().sort((a, b) => b.score - a.score);
  const stage = meta.mode === 'adventure' ? STAGES[meta.stage ?? 0] : null;
  const last = stage !== null && meta.stage === STAGES.length - 1;
  const day = meta.mode === 'daily' && meta.date ? progress.days[meta.date] : undefined;
  const streak = liveStreak(progress, dayKey());
  const winner = state.players[state.winners[0]];
  const boast = winner?.style ? LINES[winner.style].over[state.turn % 2] : null;
  const title = stage && humanWon ? (last ? 'You beat the Rogue!' : `${stage.name} cleared!`) : humanWon ? 'Victory!' : 'Defeat';
  return (
    <div className={`overlay gameover ${humanWon ? 'won' : 'lost'}`}>
      <div className="panel">
        <div className="trophy">{humanWon ? (last ? '👑' : '🏆') : '🂠'}</div>
        <h1>{title}</h1>
        <p>{youText(`${state.winners.map((w) => state.players[w].name).join(' & ')} win${state.winners.length > 1 ? '' : 's'} the game.`)}</p>
        {boast && <p className="boast">“{boast}” <span className="muted">{winner.name}</span></p>}
        {meta.mode === 'daily' && meta.goal && (
          <p className="over-note">
            {day ? <b>★ Daily goal complete{day === 'win' ? ', and you won the game!' : '!'}</b> : <><b>Goal not reached:</b> {goalById(meta.goal).text}. You can try again today.</>}
            {day && streak > 0 && <><br />Streak: {streak} day{streak > 1 ? 's' : ''}. A new challenge comes tomorrow.</>}
          </p>
        )}
        {last && humanWon && <p className="over-note">Every table on the road is yours. The Rogue tips a hat and leaves you a new card back.</p>}
        <ol className="final-scores">
          {ranked.map((p) => <li key={p.id} className={state.winners.includes(p.id) ? 'w' : ''}><span>{p.name}</span><b>{p.score}</b></li>)}
        </ol>
        {stage && humanWon && !last && <button className="btn primary big" onClick={() => onChoose('next')}>Next opponent</button>}
        {stage && !humanWon && <button className="btn primary big" onClick={() => onChoose('again')}>Try again</button>}
        {meta.mode === 'normal' && <button className="btn primary big" onClick={() => onChoose('again')}>Play again</button>}
        {meta.mode === 'daily' && !day && <button className="btn primary big" onClick={() => onChoose('again')}>Try again</button>}
        {onReplay && <button className="btn big" onClick={onReplay}>▶ Watch the best battle</button>}
        {stage && <button className="btn big" onClick={() => onChoose('map')}>Adventure map</button>}
        {meta.mode === 'online' && host && <button className="btn primary big" onClick={() => onChoose('again')}>Deal another game</button>}
        {meta.mode === 'online' && !host && <p className="muted">The host can deal another game.</p>}
        <button className="btn big" onClick={() => onChoose('menu')}>{meta.mode === 'online' ? 'Back to the table' : 'Back to menu'}</button>
      </div>
    </div>
  );
}
