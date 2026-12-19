# Rogue's Card

**Play online:** https://digital-kev.github.io/roguescard/

A War‑style card game with special cards, dice, slaps and hologram battles, for 2–12 players in the browser.

Each player keeps **5 cards face down** (defense) and **5 in hand** (attack). On your turn, aim a hand card at an opponent's face‑down card. Higher card wins; ties start a **War**. First to 100 (or 200, 300, or most points when the cards run out) wins.

## Play
```
npm install
npm run dev
```
Open http://localhost:5173.

- **Solo**: you vs 1–11 computer players (Easy / Normal / Hard).
- **Pass‑and‑play**: several humans share one device; a hand‑over screen hides hands between turns.

## Features
- 64‑card deck with Jester, 0 and 00; 1–4 decks depending on player count
- 17 card abilities: Big Swing, Switch, Slap, Ten Wins, Nine Lives, Wild, Neutral, Flip, Reverse, Low Ball, Reverse Wild, Multiply, Nat, Zero to Hero, Double‑O Heaven…
- Four dice: 1–6, 1–20, 8–15, 0–5
- Suit advantage ♥ > ♠ > ♦ > ♣ > ♥ (+2)
- Options: target score, True or Fives scoring, opponent‑only or all‑cards counting, attack‑loss rule, defender scoring
- Hologram battles with a signature move per card, plus a Jack slap minigame
- A Jester-guided tutorial for new players (offered on first launch, and on the main menu)
- 21 themes, each with its own generated music (default: Watercolor Spade, matching the logo)
- In‑game How it works, Rules, Card guide and FAQ

## Docs
| File | What |
|---|---|
| `Spec.md` | Full rules and decisions |
| `Plan.md` | Build plan and status |
| `Style-Design.md` | Themes, animation catalog, sound |
| `Claude.md` | Notes for AI‑assisted development |

## Scripts
| Command | Does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm test` | Rule tests + fuzz harness |
| `npm run build` | Type‑check and build to `dist/` |
| `npm run preview` | Serve the built game |
