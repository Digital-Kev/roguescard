# Plan.md — build plan

Status key: ☐ todo · ◐ in progress · ☑ done

Verified 2026-12-11: 26 rule/fuzz tests (2,000+ seeded computer-only games, 2–12 players, every option), production build, and in-browser play-throughs (7 players solo; 2-player pass-and-play; a hand-played war win and war loss; 12-player and phone layouts).

## Phase 0 — Agreement
- ☑ Grilling session; decisions recorded in `Spec.md` §10
- ☑ Scaffold (Vite React TS, Tone.js, Vitest)
- ☑ Docs: Claude.md, Spec.md, Plan.md, Style-Design.md, Read-me.md

## Phase 1 — Engine (pure TS)
- ☑ Types, seeded RNG, deck builder (64 cards × decks by player count)
- ☑ Setup: deal 10, choose 5 face‑down
- ☑ Turn flow: attack → reveal → resolve → refill → hand limit → next player
- ☑ Priority table + clash resolver for all 17 card types
- ☑ War chains, full defense
- ☑ King swing, Queen switch, Jack slap, 6 redirect, 0 combo, 00 double
- ☑ Scoring modes (True/Fives, Opponent/All, Defender scores), 10 difference
- ☑ End conditions, discard reshuffle
- ☑ Computer players (Easy/Normal/Hard) for every pending decision
- ☑ Event log for animation and audio

## Phase 2 — Verification harness
- ☑ Rule unit tests (one per card, priority conflicts, scoring modes)
- ☑ Seeded fuzz: thousands of computer‑only games, 2–12 players, every option; card conservation, 5/5 refills, termination, no stuck states

## Phase 3 — Playable UI
- ☑ Main menu, New Game options, pause menu
- ☑ Board: opponents' rows, your row and hand, draw/discard piles, scoreboard, log
- ☑ Decision prompts: setup, war target, King direction, 6 redirect, place face‑down, discard‑down
- ☑ Pass‑and‑play hand‑over screen
- ☑ Jack slap minigame (mouse/touch/keys)
- ☑ Tutorial: the Jester guides a set-up practice game vs Rook (hide cards, attack, suits, war, Jester dice, 10, Jack slap), read aloud, offered on first launch; "You're ready!" screen; one-time Jester tips for other specials in real games (`src/tutorial/`, `src/ui/Coach.tsx`)
- ☑ Card info: hover tooltip on desktop; press and hold a card on touch screens for its value, move, rules and tip
- ☑ Save/resume, stats

## Phase 4 — Animation
- ☑ FLIP movement for every card (deal, draw, place, discard), with a "hand‑placed" arc
- ☑ Shuffle and deal sequences, discard reshuffle
- ☑ Hologram arena: per‑card attack moves, dice rolls, clash, win/lose/tie/war, slap
- ☑ Hologram duel (Dec 2026): a character per card rises from the card, walks to the target on the table, flips it, and the two duel in the middle (swing/block/clash); Jack on attack or defense leads into the slap game
- ☑ Game won/lost finales
- ☑ Speed setting, skip, reduced motion

## Phase 5 — Themes
- ☑ ThemeSpec + 21 themes (Watercolor Spade house default, 10 classic‑inspired, 10 requested styles)
- ☑ Watercolor Spade logo and app icons (favicon, home‑screen icons, web manifest)
- ☑ Theme Gallery showing card + hologram battle samples per theme

## Phase 6 — Audio
- ☑ Music preset per theme (generative, Tone.js)
- ☑ Sound effect per event; volume/mute; starts on first click

## Phase 7 — Learn screens
- ☑ How it works, Rules, Card guide (every card + every move), FAQ

## Phase 8 — Polish & verify
- ☑ `npm test`, `npm run build` clean
- ☑ Browser play‑through: 2 players and 6+ players

## Later (not in scope now)
- Online multiplayer (engine is already serializable and deterministic)
- Hand‑drawn/generated art assets to replace the code‑made faces

## Phase 9 — Glass hologram battles (merged into `main` Dec 2026)
- ☑ 17 sculpted 3D glass fighters fight every battle in the game (`src/holo/`, WebGL2, code only), coloured per theme
- ☑ Falls back to the classic SVG arena when WebGL2 is missing, too slow, or fails mid‑battle
- ☑ Test build: `VITE_TEST_LABEL="…"` names it on the menu and keeps its saves apart from the live game's
- ☑ Backup: branch `backup/classic-holograms` and tag `classic-holograms` hold the game as it was with the old SVG holograms
- ☐ Check smoothness on a real iPad
- ☑ Theme Gallery and Card guide samples show the glass holograms

## Phase 10 — The Jester's voice
- ☑ All 29 tutorial lines recorded in one voice; `ui.test.ts` fails if a line changes without a new recording
- ☐ Listen on a real iPad

## Phase 11 — Battles without 3D
- ☑ Settings → Battle animations: 3D holograms, or Flat cards for older devices (no WebGL is created at all)
- ☑ Flat battles for all 17 cards: attack, guard, specials, dice, slap, redirect, war and scoring
- ☑ Full-screen lights, shockwaves, explosions and debris, with a finish per card
- ☑ The 4 throws its bowling ball overhead instead of charging
- ☐ Check on a real older device

## Phase 12 — Explainer video
- ☑ Narrated video (4:04) at the top of Learn → How it works: a turn, war, all 17 cards, animations, themes, help and rules
- ☑ Captions, and buttons that jump to each part; the music stays silent while it plays
- ☐ Watch it on a real iPad

## Phase 13 — More ways to play
- ☑ Quick game, house rules (powers on/off), large text, four suit colours
- ☑ 12 opponents with 5 personalities and comments after battles
- ☑ Daily challenge with streak and calendar; 22 achievements; 10 card backs
- ☑ Adventure: 8 tables and a boss; replay of the best battle
- ☑ Works without internet after the first visit (all but the explainer video)

## Phase 14 — Online tables and apps
- ☑ Online tables: room code, lobby, computer players, coming back after a lost connection, fair slaps (tested between two browsers on one computer)
- ☐ Put the server on Cloudflare (needs an account; `server/README.md`), then switch on the online button
- ☑ Android app builds and plays offline on a virtual Android 15 tablet (`android/README.md`)
- ☐ Try it on a real Android device; store key, store page, privacy policy
- ☐ iPhone and iPad app (needs a Mac)

## Known follow-ups
- Main JS bundle is ~590 kB (Tone.js); could lazy-load audio.
- Sound is generated in code and was checked for errors, not tuned by ear; adjust presets in `src/audio/audio.ts` to taste.
