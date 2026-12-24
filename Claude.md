# Claude.md — working on Rogue's Card

## What this is
A browser card game ("War" with special cards, dice and holograms) for 2–12 players: solo vs computer players, or pass‑and‑play. See `Spec.md` for the rules, `Plan.md` for build status and `Style-Design.md` for themes, animation and audio.

## Stack
- Vite + React 19 + TypeScript (strict; `verbatimModuleSyntax`, `erasableSyntaxOnly`: use `import type`, no `enum`)
- Tone.js for music and sound effects, all generated in code (the only recordings are the Jester's tutorial lines and the explainer video)
- Vitest for engine tests
- No backend except the optional online tables. Settings, stats and saved games live in `localStorage`.

## Commands
```
npm install
npm run dev        # http://localhost:5173
npm test           # vitest run (rules + fuzz)
npm run build      # tsc -b && vite build
```

## Layout
| Path | Purpose |
|---|---|
| `src/engine/` | **Pure game rules.** No React, no DOM, no timers, no `Math.random`. |
| `src/engine/types.ts` | Card, Player, State, Action, Event, Pending decision types |
| `src/engine/priority.ts` | The single priority table for special effects (Spec §5.1) |
| `src/engine/battle.ts` | Resolves one clash between two cards |
| `src/engine/game.ts` | `createGame`, `apply(state, action) → { state, events }`, `pending(state)` |
| `src/engine/ai.ts` | Computer players: answer any pending decision |
| `src/engine/styles.ts` | Computer personalities (weights used by `ai.ts`) |
| `src/engine/*.test.ts` | Rule tests + seeded fuzz harness |
| `src/themes/` | 20 `ThemeSpec` entries (data) + theme CSS |
| `src/audio/` | Tone.js music presets per theme + sound effects per event; `jester/` holds the recorded tutorial voice |
| `src/holo/` | 3D glass hologram battles (WebGL2): fighters, looks per theme, script → timed battle |
| `src/flat/` | Battles without 3D: each card's flat attack, guard and drawings (played by `src/ui/FlatArena.tsx`) |
| `src/progress/` | Daily challenge, adventure, achievements, card backs, the cast of opponents, and what a game has recorded (`tally.ts`). Pure; reads `GameEvent`s |
| `src/online/` | Online tables: what each player may see (`view.ts`), the table itself (`room.ts`, pure), the player's connection (`link.ts`) |
| `server/` | Cloudflare worker for online tables + a local stand-in (`npm run tables`); see its README |
| `android/` | Android app around the finished build; see its README |
| `tools/sw.js` | Offline support; filled in by `vite.config.ts` at build time |
| `src/ui/` | React screens, board, hologram arena, slap minigame, docs screens |

## Rules of the road
- **Engine/UI boundary**: the UI only calls `apply()` and reads `pending()`. Every visual and sound reacts to `GameEvent`s. Never put rule logic in components.
- **Randomness**: only through the seeded RNG stored in state (`rng.ts`). The fuzz harness depends on runs being reproducible.
- **Rule changes**: update `Spec.md` in the same change, plus a rule test. The priority order is edited in `priority.ts` only.
- **Old games stay the same**: `golden.test.ts` proves that games without newer options play out exactly as before. New `Settings` fields must be optional.
- **Online secrecy**: a player's device never gets the real `GameState`; new state or events that name cards need a rule in `view.ts` (checked by `room.test.ts`).
- **Card conservation**: the fuzz test asserts the total card count never changes. Any new move must keep that true.
- **Themes are data**: add a theme by adding a `ThemeSpec` entry and CSS block, not new components. All themes must be original (no copying branded decks).
- **Animations** read the speed setting and honor `prefers-reduced-motion` (it picks the default speed and stops decorative loops; the user's Speed setting wins). "Instant" must skip all of them.

## Testing
- `npm test` must pass before calling work done.
- Verify UI changes in the browser: a 2‑player game and a 6+‑player game.
