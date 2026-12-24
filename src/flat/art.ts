// Flat battle art: small original SVG drawings, facing right. `--c` is the owner's hologram colour.
const svg = (body: string) => `<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="var(--c)" stroke="#0c0920" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
const shine = (d: string, w = 3) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" opacity=".85"/>`;
const pts = (n: number, r1: number, r2: number) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (i * Math.PI) / n - Math.PI / 2, r = i % 2 ? r2 : r1;
    return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');

export const ART = {
  sword: svg(`<path d="M50 3 58 15V68H42V15Z" fill="#f4f7ff"/><path d="M50 10V64" stroke="var(--c)" stroke-width="4"/><rect x="28" y="67" width="44" height="8" rx="4"/><rect x="45" y="75" width="10" height="15" fill="#5b4636"/><circle cx="50" cy="93" r="5"/>`),
  sabre: svg(`<path d="M46 70C44 45 50 22 72 4 70 32 62 52 58 70Z" fill="#f4f7ff"/><path d="M52 66C52 46 57 28 67 14" fill="none" stroke="var(--c)" stroke-width="4"/><path d="M34 72H68C70 84 60 90 54 90" fill="none" stroke-width="7"/><path d="M34 72H68C70 84 60 90 54 90" fill="none" stroke="var(--c)" stroke-width="3.5"/><rect x="46" y="75" width="10" height="19" fill="#5b4636"/>`),
  lance: svg(`<path d="M4 46H62V54H4Z"/><path d="M60 34 97 50 60 66 67 50Z" fill="#f4f7ff"/><path d="M12 38 4 50 12 62H24L16 50 24 38Z" fill="#fff"/>${shine('M26 48H60', 2)}`),
  magic: svg(`<circle cx="50" cy="50" r="30" opacity=".45" stroke="none"/><polygon points="${pts(6, 44, 17)}"/><circle cx="50" cy="50" r="10" fill="#fff" stroke="none"/>`),
  orb: svg(`<circle cx="50" cy="50" r="46" opacity=".3" stroke="none"/><circle cx="50" cy="50" r="32"/>${shine('M34 44C36 35 43 30 52 30', 6)}`),
  hand: svg(`<path d="M30 92C22 78 14 66 9 54 7 46 15 43 20 49L29 60V20C29 11 41 11 41 20V44 11C41 2 54 2 54 11V44 16C54 7 66 7 66 16V48 28C66 20 78 20 78 28V66C78 80 74 86 70 92Z" fill="#fff6e6"/><path d="M28 88H72V98H28Z"/>`),
  crown: svg(`<path d="M10 78 4 26 28 48 50 12 72 48 96 26 90 78Z" fill="#ffd54a"/><rect x="10" y="76" width="80" height="12" rx="4"/><circle cx="50" cy="60" r="7"/><circle cx="26" cy="64" r="5"/><circle cx="74" cy="64" r="5"/><circle cx="50" cy="12" r="5" fill="#fff"/>`),
  claws: svg(['M14 10C40 26 60 52 70 92 46 64 28 38 14 10Z', 'M38 4C62 24 78 48 84 82 66 52 52 28 38 4Z', 'M4 32C24 48 40 66 48 96 28 74 14 54 4 32Z'].map((d) => `<path d="${d}" fill="#fff"/>`).join('')),
  cards: svg(`<rect x="22" y="8" width="56" height="84" rx="7" fill="#fff"/><path d="M50 28 66 50 50 72 34 50Z"/>`),
  staff: svg(`<rect x="46" y="26" width="8" height="70" rx="4" fill="#8a6a48"/><circle cx="50" cy="20" r="16"/><path d="M42 14H58L48 28" fill="none" stroke="#fff" stroke-width="5"/>`),
  shield: svg(`<path d="M50 5 88 18V48C88 72 70 88 50 96 30 88 12 72 12 48V18Z"/><path d="M50 17 77 26V48C77 66 64 78 50 84Z" fill="#fff" opacity=".45" stroke="none"/><path d="M50 30V68M32 48H68" stroke="#fff" stroke-width="6"/>`),
  ball: svg(`<circle cx="50" cy="50" r="45"/><circle cx="56" cy="26" r="5" fill="#0c0920"/><circle cx="70" cy="34" r="5" fill="#0c0920"/><circle cx="58" cy="42" r="6" fill="#0c0920"/>${shine('M16 48C17 33 26 21 38 16', 6)}`),
  die: svg(`<rect x="10" y="10" width="80" height="80" rx="16" fill="#fff"/>${[[30, 30], [70, 30], [50, 50], [30, 70], [70, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" stroke="none"/>`).join('')}`),
  d20: svg(`<path d="M50 4 91 27V73L50 96 9 73V27Z"/><path d="M50 24 76 68H24Z" fill="#fff" opacity=".85"/><path d="M50 4V24M91 27 50 24 9 27 24 68 9 73M91 27 76 68 91 73M24 68 50 96 76 68" fill="none" stroke-width="3"/>`),
  star: svg(`<polygon points="${pts(5, 47, 20)}" fill="#ffe27a"/><polygon points="${pts(5, 26, 11)}" stroke="none"/>`),
  halo: svg(`<ellipse cx="50" cy="50" rx="44" ry="15" fill="none" stroke-width="13"/><ellipse cx="50" cy="50" rx="44" ry="15" fill="none" stroke="#ffe27a" stroke-width="7"/>`),
  // effects
  ring: svg(`<circle cx="50" cy="50" r="45" fill="none" stroke="var(--c)" stroke-width="5"/>`),
  impact: svg(`<polygon points="${pts(9, 49, 24)}" fill="#fff" stroke="var(--c)" stroke-width="5"/><polygon points="${pts(9, 30, 15)}" stroke="none"/>`),
  reverse: svg(`<path d="M18 44A34 34 0 0 1 78 30M82 56A34 34 0 0 1 22 70" fill="none" stroke="#fff" stroke-width="11"/><path d="M18 44A34 34 0 0 1 78 30M82 56A34 34 0 0 1 22 70" fill="none" stroke="var(--c)" stroke-width="6"/><path d="M88 14 84 42 62 28ZM12 86 16 58 38 72Z"/>`),
  back: svg(`<rect x="20" y="6" width="60" height="88" rx="8" fill="#fff"/><rect x="27" y="13" width="46" height="74" rx="5"/><path d="M50 30 63 50 50 70 37 50Z" fill="#fff"/>`),
} as const;
export type ArtName = keyof typeof ART;
