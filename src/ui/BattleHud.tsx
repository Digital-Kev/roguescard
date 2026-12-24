// The written side of a battle, shared by the 3D and the flat arena.
import type { ClashSide } from '../engine/types';
import type { ResultKind } from '../holo/compile';
import { DieFace, DieLabel } from './DiceTray';

export const RESULT: Record<ResultKind, string> = { win: 'ATTACK WINS', lose: 'DEFENSE HOLDS', tie: 'TIE', void: 'NINE LIVES', fullDefense: 'FULL DEFENSE', warWin: 'WAR WON!', warLose: 'WAR LOST' };

/** Name, card, dice and value of one fighter, in its top corner. */
export function Corner({ side, name, title, move, info, shown, lost }: { side: 'atk' | 'def'; name: string; title: string; move: string; info?: ClashSide; shown: boolean; lost: boolean }) {
  return (
    <div className={`holo3d-side ${side} ${lost ? 'lost' : ''}`}>
      <div className="h-name">{name}</div>
      <div className="h-card">{title}</div>
      <div className="h-move">{info?.stripped ? <span className="badge strip">ability removed</span> : move}</div>
      {info && shown && (
        <div className="h-row">
          <span className="battle-value">{info.value}</span>
          {info.rolls.length > 0 && (
            <span className="dice-row">
              {info.rolls.map((r, i) => (
                <span className={`die die-${r.die} landed`} key={i}>
                  <DieFace die={r.die} value={r.value} />
                  <DieLabel die={r.die} />
                </span>
              ))}
            </span>
          )}
          {info.suitBonus !== 0 && <span className="badge suit">suit {info.suitBonus > 0 ? '+' : ''}{info.suitBonus}</span>}
        </div>
      )}
    </div>
  );
}
