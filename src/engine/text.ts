// The solo human is called "You", so generated sentences like "You attacks" need
// second-person grammar. Applied to every sentence built from a player name.

const IRREGULAR: Record<string, string> = { is: 'are', has: 'have', was: 'were', does: 'do' };

function baseVerb(v: string): string {
  if (IRREGULAR[v]) return IRREGULAR[v];
  if (/(ss|sh|ch|x|z)es$/.test(v)) return v.slice(0, -2); // passes → pass, switches → switch
  if (/[^aeiou]ies$/.test(v)) return v.slice(0, -3) + 'y'; // tries → try
  return v.endsWith('s') ? v.slice(0, -1) : v;
}

export function youText(text: string): string {
  return text
    .replace(/\bYou's\b/g, 'Your')
    .replace(/\bYou (is|has|was|does|[a-z]+s)\b/g, (_m, v: string) => `You ${baseVerb(v)}`);
}
