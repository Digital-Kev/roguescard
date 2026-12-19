# Tutorial walkthrough — design

## Why
New players, especially kids in a family, need to learn Rogue's Card by playing, not by reading the
How to play page. The tutorial should get them from "never played" to "ready for a real game" in a
few minutes, with a friendly guide.

## Decisions (from the user)
- **Style:** a guided practice game against one computer player (Rook), with a set-up deal.
- **Scope:** the basics, plus three showcase specials: Jester (5 dice), 10 (Crown Beam), Jack (slap game).
  Other specials get a one-time tip the first time they turn up in a real game.
- **When:** offered on first launch ("New here? Try the tutorial", with Skip), and always on the main menu.
- **Audience:** families including kids: very simple words, short steps, big pointers.
- **Ending:** both: after the lessons, a "You're ready!" screen with Keep playing this game
  (coach goes quiet, easy computer player), Replay tutorial, Start a real game, and Main menu.
- **Coach:** the game's own Jester character beside each tip bubble.
- **Read aloud:** yes, using the device's built-in voice, on by default in the tutorial, with a speaker on/off button.

## Approaches
- **A. Set-up deal through the real engine (chosen).** The engine gets an optional fixed card order
  (tutorial only) and a fixed seed, so every lesson happens on cue, with the real board, arena, dice and slap game.
  Rook's moves come from the lesson script. Rules stay in the engine.
- B. A separate fake replay. Rejected: it would copy the rules into the UI and drift from the real game.
- C. Tips during a random real game. Rejected as the main tutorial: lessons could arrive late or never.
  (Used for the one-time tips on the other specials.)

## Lesson script (about 5 minutes)
1. **Welcome.** Jester: "Hi! I'm the Jester. Beat other players' cards to score points!"
2. **Your cards.** You get 10 cards. Hold any card to see what it does.
3. **Hide your defense.** Coach highlights 5 cards; tap them, then Place face down. "Rook can't see these."
4. **First attack.** Tap your 8, then tap one of Rook's hidden cards. It's a 4: you win and score it.
5. **Suit advantage.** A battle where your suit beats Rook's: +2, shown on the scores.
6. **Rook attacks you.** Watch your hidden card defend.
7. **Tie, then War.** A 7 meets a 7; play one more card; the winner takes them all.
8. **Jester.** Attack with the Jester: roll 5 dice and add them up.
9. **10, Crown Beam.** Always wins, but only scores the difference.
10. **Jack slap.** A Jack starts the slap game: tap fast when the cue appears.
11. **Refill.** Everyone draws back to 5 in hand and 5 face down.
12. **You're ready!** The four buttons above.

During the lessons only the card or target the coach points at can be tapped; everything else is dimmed.
A Skip tutorial button is always visible.

## Builder notes (my calls)
- Engine: an optional `preset` deck order in game settings, used instead of the shuffle; normal games are unchanged.
  A rule test checks card conservation and that the preset is respected.
- The tutorial picks a seed that makes the Jester's roll win; the lesson text does not promise a number.
- The coach reads `pending()` and the game events to know when a step is done; no rule logic in the coach.
- Read-aloud uses the browser's speech voice; it starts after a tap, which iOS requires.
- One-time tips for the other specials are on by default with a Settings switch; seen tips are saved locally.
- Honors the Speed setting and reduced motion; "Instant" skips coach animations.
- Original art only; the Jester is the game's own character.
