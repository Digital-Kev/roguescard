// The Jester's recorded voice: one recording per line the coach says, matched by the exact on-screen text.
// After changing a line in Coach.tsx, record it again (ui.test.ts checks); until then the device's own voice reads it.
const FILES = import.meta.glob<string>('../audio/jester/*.mp3', { query: '?url', import: 'default', eager: true });

/** Recording name → on-screen text. */
export const VOICE_LINES: Record<string, string> = {
  '01-hello': "Hi! I'm the Jester, and I'll show you how to play Rogue's Card. You win by beating other players' cards to score points!",
  '02-your-cards': 'These are your 10 cards. Press and hold any card to see what it does. On a computer, just point at it.',
  '03-hide-five': 'First, hide 5 cards face down. They guard you when Rook attacks. Tap the 5 glowing cards, then tap Place face down.',
  '04-rook-hid': 'Rook hid 5 cards too. Nobody can see hidden cards, not even me!',
  '05-tap-ace': 'Your turn! Tap your Ace (A). An Ace is worth 14, which is very strong.',
  '06-attack-rook': "Now tap the glowing card in Rook's row to attack it!",
  '07-won-queen': "You won! Rook's hidden card was a Queen. A Queen is worth 12, so you scored 12 points!",
  '08-refill': 'After each battle, players fill back up to 5 cards in their hand and 5 hidden cards. You drew a new card, and Rook hid a new one.',
  '09-rook-attacks': "Now it's Rook's turn to attack you. Let's watch!",
  '10-king-saved': "Your King saved you! Rook's Ace is 14 and your King is 13, but your clubs beat Rook's hearts, so your King got +2. 13 + 2 = 15, and 15 wins!",
  '11-suits': 'Suits beat each other in a circle: ♥ beats ♠, ♠ beats ♦, ♦ beats ♣, and ♣ beats ♥. The winning suit gets +2.',
  '12-other-ace': 'Your turn. Tap your other Ace.',
  '13-glowing-row': "Now tap the glowing card in Rook's row.",
  '14-tie-war': "It's a tie: Ace against Ace! A tie starts a WAR. Play one more card: tap your Queen.",
  '15-war-target': 'Now tap the glowing card. The winner takes ALL the cards in the war!',
  '16-won-war': 'You won the war and took every card: 14 + 14 + 12 + 0 = 40 points!',
  '17-rook-again': "Rook's turn again. Watch which card Rook picks.",
  '18-zero': 'Rook beat your 0, but a 0 is worth 0 points, so Rook scored nothing! Now hide a new card in your empty spot: tap the glowing card, then tap Place.',
  '19-try-jester': 'Your turn! Try the Jester ★. The Jester rolls 5 dice and adds them up. Tap the Jester.',
  '20-good-luck': 'Tap the glowing card. Good luck with the dice!',
  '21-dice-won': "The dice added up to 26! That beat Rook's King, which is 13, so you scored 13 points.",
  '22-rooks-turn': "Now it's Rook's turn.",
  '23-tap-ten': 'This is a 10, the Crown Beam! A 10 always wins, but it only scores the difference between 10 and the other card. Tap your 10.',
  '24-glowing': 'Tap the glowing card.',
  '25-ten-scores': '10 beats 0, and 10 − 0 = 10 points. Against a King it would only score 3, because 13 − 10 = 3. Use your 10s on very high or very low cards!',
  '26-jack': 'Last one: the Jack starts the SLAP game! Cards flip over two at a time. When a J, a Jester ★ or an 8 shows up, tap SLAP as fast as you can, but not too early! Tap your Jack.',
  '27-ready-slap': 'Tap the glowing card, then get ready to SLAP!',
  '28-slap-won': 'You were the fastest! You won the slap, so you won the battle.',
  '29-slap-lost': 'Rook slapped first this time. Keep practising and you will be faster!',
};

const urlOf = (id: string) => FILES[`../audio/jester/${id}.mp3`];
const BY_TEXT = new Map(Object.entries(VOICE_LINES).map(([id, text]) => [text, urlOf(id)]));

/** The recording of a line, if there is one. */
export const recordingOf = (text: string): string | undefined => BY_TEXT.get(text);

/** Every recording, in the order the lesson plays them. */
export const VOICE_URLS: string[] = Object.keys(VOICE_LINES).map(urlOf).filter(Boolean);
