// Hologram characters that step out of the cards. Original line art, drawn in code.
// Every figure faces right in a 120×160 box with its feet at y≈154; the arena mirrors
// the defender. Arms are separate groups so CSS poses can swing, thrust and block.
//   .arm-main pivots at the right shoulder (70,52) and holds the weapon
//   .arm-off  pivots at the left shoulder (50,52) and holds the shield / prop
import type { ReactNode } from 'react';
import type { Card, Rank } from '../engine/types';

const SUIT: Record<string, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const TEXT = '︎'; // keep suit glyphs as text on iOS

type Body = 'king' | 'queen' | 'jack' | 'ace' | 'jester' | 'hero' | 'angel' | 'soldier';

function bodyFor(rank: Rank): Body {
  switch (rank) {
    case 'K': return 'king';
    case 'Q': return 'queen';
    case 'J': return 'jack';
    case 'A': return 'ace';
    case 'JESTER': return 'jester';
    case '0': return 'hero';
    case '00': return 'angel';
    default: return 'soldier';
  }
}

/** Head and the shoulder joints shared by most bodies. */
const Head = ({ y = 30 }: { y?: number }) => <circle className="sh" cx="60" cy={y} r="10" />;
const Legs = () => (
  <g className="legs">
    <path className="sh" d="M50 92 L58 92 L55 148 L45 148 Z" />
    <path className="sh" d="M62 92 L70 92 L79 148 L69 148 Z" />
    <path className="ln" d="M43 151 L56 151 M68 151 L82 151" />
  </g>
);
/** An arm from the shoulder down toward the hand at (hx,hy). */
const Arm = ({ side, hx, hy }: { side: 'main' | 'off'; hx: number; hy: number }) => {
  const [sx, sy] = side === 'main' ? [70, 52] : [50, 52];
  return (
    <>
      <path className="sh" d={`M${sx - 3} ${sy - 2} L${sx + 3} ${sy + 2} L${hx + 2.5} ${hy} L${hx - 2.5} ${hy - 1} Z`} />
      <circle className="sh" cx={hx} cy={hy} r="3.4" />
    </>
  );
};
const Emblem = ({ x, y, children, size = 13 }: { x: number; y: number; children: ReactNode; size?: number }) => (
  <g className="emblem" transform={`translate(${x} ${y})`}>
    <text className="tx" fontSize={size}>{children}</text>
  </g>
);

function King({ suit }: { suit: string }) {
  return (
    <>
      <path className="sh dim" d="M48 54 Q30 100 26 150 L42 150 Z" />
      <path className="sh" d="M47 50 Q60 44 73 50 L83 150 Q60 156 37 150 Z" />
      <path className="ln" d="M60 52 L60 150 M50 88 L70 88" />
      <Emblem x={60} y={72} size={18}>{suit}</Emblem>
      <Head />
      <path className="sh" d="M51 33 Q60 52 69 33 Q60 40 51 33 Z" />
      <path className="ac" d="M49 23 L49 12 L54 17 L60 8 L66 17 L71 12 L71 23 Z" />
      <g className="arm-off"><Arm side="off" hx={42} hy={80} /></g>
      <g className="arm-main">
        <Arm side="main" hx={88} hy={78} />
        <g className="weapon">
          <path className="ac blade" d="M86 72 L87.5 8 L89 2 L90.5 8 L92 72 Z" />
          <path className="hl" d="M89 10 L89 66" />
          <path className="ac" d="M79 72 L99 72 L99 76 L79 76 Z" />
          <path className="ln" d="M89 76 L89 86" />
        </g>
      </g>
    </>
  );
}

function Queen({ suit }: { suit: string }) {
  return (
    <>
      <path className="ln" d="M50 30 Q48 48 43 58 M70 30 Q72 48 77 58" />
      <path className="sh" d="M50 50 Q60 45 70 50 L75 88 Q90 138 93 150 Q60 158 27 150 Q30 138 45 88 Z" />
      <path className="ln" d="M45 88 Q60 94 75 88 M52 100 Q60 130 50 150 M68 100 Q60 130 70 150" />
      <Emblem x={60} y={68} size={17}>{suit}</Emblem>
      <Head />
      <path className="ac" d="M50 22 L48 8 L55 15 L60 3 L65 15 L72 8 L70 22 Z" />
      <circle className="ac" cx="48" cy="7" r="1.8" />
      <circle className="ac" cx="60" cy="2.5" r="1.8" />
      <circle className="ac" cx="72" cy="7" r="1.8" />
      <g className="arm-off"><Arm side="off" hx={44} hy={78} /></g>
      <g className="arm-main">
        <Arm side="main" hx={86} hy={76} />
        <g className="weapon">
          <path className="ac" d="M85 84 L88 84 L93 20 L90 20 Z" />
          <circle className="ac orb" cx="92" cy="15" r="6" />
          <path className="hl" d="M92 7 L92 23 M84 15 L100 15" />
        </g>
      </g>
    </>
  );
}

function Jack({ suit }: { suit: string }) {
  return (
    <>
      <Legs />
      <path className="sh" d="M48 50 Q60 46 72 50 L75 96 L45 96 Z" />
      <path className="ac" d="M46 86 L74 86 L74 90 L46 90 Z" />
      <path className="ln" d="M60 52 L60 86" />
      <Head />
      <path className="ln" d="M51 34 Q49 40 52 43 M69 34 Q71 40 68 43" />
      <path className="ac" d="M48 27 Q60 11 73 24 L75 28 L47 28 Z" />
      <path className="ac" d="M71 21 Q84 4 94 5 Q86 13 74 25 Z" />
      <g className="arm-off">
        <Arm side="off" hx={41} hy={78} />
        <circle className="sh shield" cx="38" cy="80" r="10" />
        <Emblem x={38} y={80} size={14}>{suit}</Emblem>
      </g>
      <g className="arm-main">
        <Arm side="main" hx={86} hy={76} />
        {/* the oversized slapping glove */}
        <g className="glove">
          <path className="ac" d="M82 70 Q86 64 94 66 L104 60 Q108 60 106 65 L99 70 L110 66 Q113 67 110 71 L100 76 L109 76 Q112 78 108 81 L98 82 L104 85 Q105 89 100 89 L90 88 Q81 86 82 70 Z" />
          <path className="hl" d="M88 74 L96 72" />
        </g>
      </g>
    </>
  );
}

function Ace({ suit }: { suit: string }) {
  return (
    <>
      <Legs />
      <path className="sh" d="M47 50 Q60 45 73 50 L71 94 L49 94 Z" />
      <path className="ln" d="M49 62 L60 70 L71 62 M52 82 L68 82" />
      <Head />
      <path className="ac" d="M49 31 Q49 17 60 17 Q71 17 71 31 L71 34 L49 34 Z" />
      <path className="ln" d="M51 28 L71 28" />
      <path className="ac" d="M58 18 Q50 2 68 5 Q61 10 63 18 Z" />
      <g className="arm-off">
        <Arm side="off" hx={41} hy={76} />
        <path className="sh shield" d="M28 62 L52 62 L52 80 L40 98 L28 80 Z" />
        <Emblem x={40} y={76} size={16}>{suit}</Emblem>
      </g>
      <g className="arm-main">
        <Arm side="main" hx={86} hy={76} />
        <g className="weapon">
          <path className="ac blade" d="M82 82 L90 72 L119 30 L116 28 Z" />
          <path className="hl" d="M88 76 L116 31" />
          <path className="ac" d="M80 70 L93 86 L95 72 Z" />
        </g>
      </g>
    </>
  );
}

function Jester() {
  return (
    <>
      <g className="legs">
        <path className="sh" d="M51 94 L58 94 L54 146 L46 146 Z" />
        <path className="sh" d="M62 94 L69 94 L77 146 L69 146 Z" />
        <path className="ln" d="M46 149 L36 148 Q30 145 34 141 M72 149 L84 148 Q90 145 86 141" />
      </g>
      <path className="sh" d="M48 50 Q60 46 72 50 L76 94 L44 94 Z" />
      <path className="ac" d="M44 94 L48 101 L52 94 L56 101 L60 94 L64 101 L68 94 L72 101 L76 94 Z" />
      <path className="ln" d="M48 50 L72 94 M72 50 L48 94 M60 48 L44 72 M60 48 L76 72 M44 72 L60 94 L76 72" />
      <path className="ac" d="M48 47 L52 42 L56 47 L60 42 L64 47 L68 42 L72 47 L68 51 L52 51 Z" />
      <Head y={31} />
      <path className="ac" d="M49 25 Q38 8 27 16 L45 23 Z" />
      <path className="ac" d="M55 22 Q59 2 66 3 L63 22 Z" />
      <path className="ac" d="M66 24 Q82 7 93 15 L73 26 Z" />
      <circle className="sh" cx="27" cy="16" r="2.6" />
      <circle className="sh" cx="66" cy="3" r="2.6" />
      <circle className="sh" cx="93" cy="15" r="2.6" />
      <g className="arm-off"><Arm side="off" hx={38} hy={46} /></g>
      <g className="arm-main"><Arm side="main" hx={84} hy={46} /></g>
      <g className="juggle">
        {[[40, 18], [60, -6], [82, 20]].map(([x, y], i) => (
          <g key={i} className={`jd jd${i}`} transform={`translate(${x} ${y})`}>
            <rect className="ac" x="-5" y="-5" width="10" height="10" rx="2" />
            <circle className="pip" cx="0" cy="0" r="1.3" />
          </g>
        ))}
      </g>
    </>
  );
}

function Hero() {
  return (
    <>
      <path className="ac dim cape" d="M48 52 Q24 96 20 148 Q42 138 60 150 L60 60 Z" />
      <Legs />
      <path className="sh" d="M44 50 Q60 43 76 50 L70 94 L50 94 Z" />
      <circle className="ac" cx="60" cy="68" r="8" />
      <circle className="ln" cx="60" cy="68" r="4" />
      <Head />
      <path className="ac" d="M50 28 L70 28 L70 32 L50 32 Z" />
      <g className="arm-off"><Arm side="off" hx={48} hy={82} /></g>
      <g className="arm-main">
        <Arm side="main" hx={90} hy={64} />
        <circle className="ac fist" cx="92" cy="63" r="5.5" />
      </g>
    </>
  );
}

function Angel() {
  return (
    <>
      <path className="sh dim wing" d="M50 58 C40 34 22 24 4 28 C8 33 9 36 8 40 C13 42 14 45 12 49 C18 51 18 54 16 58 C22 60 23 63 22 67 C32 69 42 68 50 68 Z" />
      <path className="ln wing" d="M46 60 C34 46 22 38 10 38 M46 63 C34 54 24 50 14 50 M46 66 C38 62 30 60 20 61" />
      <path className="sh dim wing" d="M70 58 C80 34 98 24 116 28 C112 33 111 36 112 40 C107 42 106 45 108 49 C102 51 102 54 104 58 C98 60 97 63 98 67 C88 69 78 68 70 68 Z" />
      <path className="ln wing" d="M74 60 C86 46 98 38 110 38 M74 63 C86 54 96 50 106 50 M74 66 C82 62 90 60 100 61" />
      <path className="sh" d="M49 50 Q60 45 71 50 L80 150 Q60 156 40 150 Z" />
      <path className="ln" d="M60 52 L60 150 M52 90 L68 90" />
      <Head />
      <ellipse className="halo" cx="60" cy="14" rx="13" ry="3.6" />
      <ellipse className="halo" cx="60" cy="6" rx="9" ry="2.6" />
      <g className="arm-off"><Arm side="off" hx={44} hy={80} /></g>
      <g className="arm-main">
        <Arm side="main" hx={86} hy={60} />
        <path className="ac" d="M86 42 L95 47 L95 57 L86 62 L77 57 L77 47 Z" />
        <path className="hl" d="M86 42 L86 62 M77 47 L95 57 M95 47 L77 57" />
      </g>
    </>
  );
}

/** The number cards: an armoured soldier with the rank on the chest and a rank prop. */
function Soldier({ rank, suit }: { rank: Rank; suit: string }) {
  const helmet = <path className="ac" d="M49 31 Q49 17 60 17 Q71 17 71 31 L71 34 L49 34 Z" />;
  const body = (
    <>
      <Legs />
      <path className="sh" d="M47 50 Q60 45 73 50 L71 94 L49 94 Z" />
      <Emblem x={60} y={70} size={rank === '10' ? 13 : 15}>{rank}</Emblem>
      <Head />
      {helmet}
    </>
  );
  const sword = (
    <g className="weapon">
      <path className="ac blade" d="M86.5 72 L88.5 34 L90.5 72 Z" />
      <path className="ac" d="M82 72 L95 72 L95 75 L82 75 Z" />
    </g>
  );
  const roundShield = (
    <>
      <circle className="sh shield" cx="38" cy="80" r="11" />
      <Emblem x={38} y={80} size={14}>{suit}</Emblem>
    </>
  );
  let off: ReactNode = roundShield;
  let main: ReactNode = sword;
  let extra: ReactNode = null;
  switch (rank) {
    case '10':
      extra = <path className="ac crown10" d="M46 12 L46 0 L53 6 L60 -4 L67 6 L74 0 L74 12 Z" />;
      break;
    case '9':
      extra = (
        <>
          <path className="ac" d="M50 21 L51 9 L58 18 Z M62 18 L69 9 L70 21 Z" />
          <path className="ln tail" d="M50 90 Q28 96 32 118 Q36 128 26 134" />
        </>
      );
      break;
    case '8':
      off = (
        <g>
          <rect className="ac" x="27" y="67" width="22" height="22" rx="4" />
          {[[33, 73], [43, 73], [38, 78], [33, 83], [43, 83]].map(([x, y], i) => <circle key={i} className="pip" cx={x} cy={y} r="1.6" />)}
        </g>
      );
      break;
    case '7':
      main = (
        <g className="weapon">
          <path className="ac" d="M87 90 L89 90 L91 26 L89 26 Z" />
          <circle className="ln" cx="90" cy="22" r="6" />
          <circle className="ln" cx="90" cy="22" r="10" />
        </g>
      );
      break;
    case '6':
      off = (
        <>
          <circle className="sh shield" cx="38" cy="80" r="11" />
          <path className="ln" d="M31 76 A8 8 0 0 1 45 76 M45 84 A8 8 0 0 1 31 84 M45 76 L46 71 M45 76 L40 75 M31 84 L30 89 M31 84 L36 85" />
        </>
      );
      break;
    case '5':
      off = (
        <g>
          <path className="ac" d="M30 66 L46 66 L38 78 L46 90 L30 90 L38 78 Z" />
          <path className="ln" d="M28 65 L48 65 M28 91 L48 91" />
        </g>
      );
      break;
    case '4':
      off = (
        <g>
          <circle className="ac" cx="38" cy="80" r="10" />
          <circle className="pip" cx="35" cy="76" r="1.6" />
          <circle className="pip" cx="40" cy="75" r="1.6" />
          <circle className="pip" cx="38" cy="80" r="1.6" />
        </g>
      );
      break;
    case '3':
      extra = (
        <g className="orbit">
          <rect className="ac" x="30" y="4" width="10" height="10" rx="2" />
          <rect className="ac" x="80" y="10" width="10" height="10" rx="2" />
        </g>
      );
      break;
    case '2':
      // a twin echo behind the soldier
      extra = <g className="clone-echo" transform="translate(-16 4)">{body}</g>;
      break;
    case '1':
      off = (
        <g>
          <path className="ac" d="M38 68 L48 74 L48 86 L38 92 L28 86 L28 74 Z" />
          <path className="hl" d="M38 68 L38 92 M28 74 L48 86 M48 74 L28 86" />
        </g>
      );
      break;
  }
  return (
    <>
      {rank === '2' && extra}
      {body}
      {rank !== '2' && extra}
      <g className="arm-off">
        <Arm side="off" hx={41} hy={78} />
        {off}
      </g>
      <g className="arm-main">
        <Arm side="main" hx={88} hy={78} />
        {main}
      </g>
    </>
  );
}

export function HoloFigure({ card, pose = 'idle' }: { card: Card; pose?: string }) {
  const suit = card.suit ? SUIT[card.suit] + TEXT : '★';
  const body = bodyFor(card.rank);
  let inner: ReactNode;
  switch (body) {
    case 'king': inner = <King suit={suit} />; break;
    case 'queen': inner = <Queen suit={suit} />; break;
    case 'jack': inner = <Jack suit={suit} />; break;
    case 'ace': inner = <Ace suit={suit} />; break;
    case 'jester': inner = <Jester />; break;
    case 'hero': inner = <Hero />; break;
    case 'angel': inner = <Angel />; break;
    default: inner = <Soldier rank={card.rank} suit={suit} />;
  }
  return (
    <svg className={`hf hf-${body} p-${pose}`} viewBox="0 -8 120 168" aria-hidden="true">
      <g className="fig">{inner}</g>
    </svg>
  );
}
