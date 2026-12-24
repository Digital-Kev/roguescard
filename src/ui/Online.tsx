// Play with friends: make or join a table, wait in the lobby, then play. The game itself is GameScreen.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { sfx } from '../audio/audio';
import { newTable, TableLink, type GameNews } from '../online/link';
import { cleanCode, MAX_SEATS, type RoomOptions } from '../online/protocol';
import { SIMPLE_OFF } from './houseRules';
import { deviceToken } from './prefs';
import { PowersOffCtx } from './themeCtx';

/** Invitations sent from the Android or iOS app open the web version. */
const SITE = 'https://digital-kev.github.io/roguescard/';
const inApp = location.protocol === 'capacitor:' || location.hostname === 'appassets.androidplatform.net';

const LAST = 'roguescard.table';
const lastTable = () => { try { return sessionStorage.getItem(LAST) ?? ''; } catch { return ''; } };
const rememberTable = (code: string) => { try { sessionStorage.setItem(LAST, code); } catch { /* only a convenience */ } };

interface Props {
  name: string;
  onName: (n: string) => void;
  /** Table code from an invitation link. */
  invited: string;
  onBack: () => void;
  renderGame: (g: GameNews, link: TableLink, exit: () => void) => ReactNode;
}

export function Online(p: Props) {
  const [link, setLink] = useState<TableLink | null>(null);
  const live = useRef<TableLink | null>(null);
  useEffect(() => () => live.current?.close(), []);
  const [code, setCode] = useState(p.invited || lastTable());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const join = (c: string) => {
    live.current?.close();
    const l = new TableLink(c, p.name, deviceToken());
    live.current = l;
    rememberTable(c);
    setLink(l);
  };
  const make = async () => {
    setBusy(true);
    setProblem('');
    try {
      join(await newTable());
    } catch {
      setProblem('The game server could not be reached. Check your internet connection and try again.');
    }
    setBusy(false);
  };
  const drop = (text = '') => {
    live.current = null;
    setLink(null);
    setProblem(text);
  };

  if (link) return <Table link={link} onGone={drop} renderGame={p.renderGame} />;
  const named = p.name.trim().length > 0;
  return (
    <div className="screen form-screen">
      <div className="screen-head"><button className="btn" onClick={p.onBack}>← Back</button><h1>Play with friends</h1></div>
      <div className="form-grid">
        <p>Everyone plays on their own phone, tablet or computer. One person makes a table and shares its code.</p>
        <label className="field"><span className="field-label">Your name</span>
          <span className="field-ctl"><input className="text-in" maxLength={14} value={p.name} placeholder="What should we call you?" onChange={(e) => p.onName(e.target.value)} /></span>
          <span className="field-hint">The other players see this. A first name or nickname is enough.</span></label>
        <label className="field"><span className="field-label">Table code</span>
          <span className="field-ctl">
            <input className="text-in code-in" value={code} placeholder="ABCDE" autoCapitalize="characters" autoComplete="off" onChange={(e) => setCode(cleanCode(e.target.value))} />
            <button className={`btn ${code.length === 5 ? 'primary' : ''}`} disabled={!named || code.length !== 5} onClick={() => { sfx('click'); join(code); }}>Join this table</button>
          </span></label>
        {problem && <p className="warn-text" role="alert">{problem}</p>}
      </div>
      <div className="form-actions"><button className="btn big" disabled={!named || busy} onClick={() => { sfx('click'); void make(); }}>{busy ? 'Making a table…' : 'Make a new table'}</button></div>
    </div>
  );
}

function Table({ link, onGone, renderGame }: { link: TableLink; onGone: (why?: string) => void; renderGame: Props['renderGame'] }) {
  useSyncExternalStore(link.subscribe, link.snapshot);
  const [shared, setShared] = useState('');
  const room = link.room;
  // after a finished game people can look at the lobby again
  const [lobby, setLobby] = useState<GameNews | null>(null);
  const closed = link.status === 'closed';
  useEffect(() => {
    if (closed) onGone(link.notice?.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closed]);
  const exit = () => { link.leave(); onGone(); };

  if (link.opening && lobby !== link.opening) {
    return (
      <PowersOffCtx.Provider value={link.opening.state.settings.off ?? []}>
        {renderGame(link.opening, link, () => (room?.playing ? exit() : setLobby(link.opening)))}
      </PowersOffCtx.Provider>
    );
  }
  if (!room) return <div className="screen form-screen"><h1>Finding table {link.code}…</h1><button className="btn big" onClick={exit}>Cancel</button></div>;

  const host = room.you === room.host;
  const o = room.options;
  const set = (x: Partial<RoomOptions>) => { sfx('click'); link.send({ t: 'options', options: { ...o, ...x } }); };
  const url = `${inApp ? SITE : location.origin + location.pathname}?table=${link.code}`;
  const invite = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "Rogue's Card", text: `Join my table in Rogue's Card. Code: ${link.code}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setShared('Link copied. Paste it in a message to your friends.');
      }
    } catch {
      setShared(`Tell your friends the code: ${link.code}`);
    }
  };
  const seg = <T extends string | number>(value: T, options: [T, string][], pick: (v: T) => void) => (
    <div className="seg">{options.map(([v, l]) => <button key={v} className={v === value ? 'on' : ''} aria-pressed={v === value} disabled={!host} onClick={() => pick(v)}>{l}</button>)}</div>
  );
  const people = room.seats.length;
  return (
    <div className="screen form-screen lobby">
      <div className="screen-head"><button className="btn" onClick={exit}>← Leave</button><h1>Your table</h1></div>
      <div className="form-grid">
        <p>Table code</p>
        <p className="table-code">{link.code}</p>
        <button className="btn primary" onClick={() => void invite()}>Invite friends</button>
        {shared && <p role="status">{shared}</p>}
        <ul className="lobby-seats">
          {room.seats.map((s, i) => <li key={i} className={s.online ? '' : 'away'}>{i === room.host ? '★ ' : ''}{s.name}{i === room.you ? ' (you)' : ''}{s.online ? '' : ' · away'}</li>)}
        </ul>
      </div>
      <div className="form-grid">
        <div className="field"><span className="field-label">Computer players</span><div className="field-ctl">{seg(o.bots, Array.from({ length: Math.min(4, MAX_SEATS - people + 1) }, (_, i) => [i, String(i)] as [number, string]), (bots) => set({ bots }))}</div></div>
        <div className="field"><span className="field-label">Win condition</span><div className="field-ctl">{seg(String(o.target), [['50', '50 pts'], ['100', '100 pts'], ['200', '200 pts']], (v) => set({ target: Number(v) as 50 }))}</div></div>
        <div className="field"><span className="field-label">Winner scores</span><div className="field-ctl">{seg(o.countMode, [['opponent', "Opponent's card"], ['all', 'Both cards (faster)']], (countMode) => set({ countMode }))}</div></div>
        <div className="field"><span className="field-label">Card powers</span><div className="field-ctl">{seg(o.off.length ? 'simple' : 'all', [['all', 'All on'], ['simple', 'Simple']], (v) => set({ off: v === 'simple' ? SIMPLE_OFF : [] }))}</div></div>
      </div>
      {link.notice && <p className="warn-text" role="alert">{link.notice.text}</p>}
      <div className="form-actions">
        {host ? <button className="btn primary big" disabled={people + o.bots < 2} onClick={() => { sfx('click'); link.send({ t: 'start' }); }}>{people + o.bots < 2 ? 'Waiting for players…' : 'Deal the cards'}</button>
          : <p>{room.seats[room.host]?.name} starts the game.</p>}
      </div>
      {link.status === 'lost' && <div className="lost-line" role="status">Connection lost. Trying again…</div>}
    </div>
  );
}
