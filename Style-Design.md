# Style-Design.md — look, motion and sound

## 1. Principles
- **Tactile table, holographic battles.** Cards move like a real hand placed them (arc, small rotation, settle, shadow). Battles happen in a hologram arena above the table.
- **Every card has a signature move**, driven by its attributes (§4).
- **Themes are data.** One `ThemeSpec` per theme: CSS variables + face style + back pattern + hologram style + music preset. All art is made in code (CSS/SVG). No copied branded decks.
- **Readable first.** The rank and suit corners are always legible at hand size; color is never the only signal (suits keep their shapes).

### Card face layout (shared by all themes)
- **Corners**: rank over suit, top‑left and (rotated) bottom‑right.
- **2–10**: traditional pip layouts; pips in the lower half are upside‑down like a printed deck. **1 (Nat)** is one pip with a small "d20" tag; the **Ace** is one large suit inside a ring, so the two never look alike.
- **J, Q, K, Jester, 0, 00**: one central glyph (themes may swap glyphs, e.g. Tarot numerals) with a small suit underneath.
- **Ability name**: its own strip between the bottom corners, wrapping to two lines instead of being cut off.
- **Small cards** (≤ 74 px wide: rows, piles, phone hands): pips and ability strip give way to a large rank above one suit, via a container query.
- Suit symbols carry U+FE0E so phones never swap them for emoji. Unsuited cards (Jester, 00) use `--special-ink`, a deeper accent on light card stock.
- **Respect the player's time.** Speed setting (Slow/Normal/Fast/Instant), Skip button, `prefers-reduced-motion` makes Instant the starting speed and stops decorative loops; the player's Speed choice wins after that.

## 2. Layout
```
┌──────────────────────────────────────────────┐
│ scoreboard (all players, turn marker, target)│
├──────────────────────────────────────────────┤
│  opponent seats: name, score, 5 face-down    │
│  slots, hand count (wrap to rows for 7–12)   │
│                                              │
│      [draw pile]   ARENA   [discard pile]    │
│                                              │
│  your face-down row (5 slots)                │
│  your hand (5 fanned cards)    prompt/actions│
└──────────────────────────────────────────────┘
```
Phone (under 700 px wide): the opponents become a horizontal scroller; the hand fans tighter. Crowded tables (10–12 players) cap the opponents area so the hand stays on screen.

## 3. The 21 themes

### 3.0 House style (default)
| id | Name | Table / card | Hologram style | Music |
|---|---|---|---|---|
| spade | Watercolor Spade | warm paper with blue and violet washes, logo on the card back | paint bloom (violet/blue) | Lydian, soft drums, 80 |

The logo and app icon are the Watercolor Spade: a blue watercolor spade with a smaller violet spade centred inside it, over a pale blue and a lilac circle (`src/assets/logo.svg`, `public/favicon.svg`, PNG icons in `public/`).

### 3.1 Inspired by classic card styles (original designs)
| id | Name | Table / card | Hologram style | Music |
|---|---|---|---|---|
| classic | Classic Casino (Original) — the first default | green felt, ivory cards, serif | cyan scanlines | lounge, Dorian, 96 bpm |
| deco | Art Deco Gold | black lacquer, gold fan backs | gold sunrays | Mixolydian swing, 110 |
| victorian | Victorian Ornate | burgundy velvet, filigree borders | sepia ghost | harmonic‑minor waltz, 84 |
| woodblock | Ukiyo Woodblock | indigo waves, washi paper | ink brush strokes | pentatonic pluck, 80 |
| flat | Flat Modern | flat brights, rounded geometry | clean vector shapes | major marimba, 118 |
| steampunk | Steampunk Brass | copper, rivets, gears | steam + spinning gears | minor brass‑square, 100 |
| watercolor | Watercolor Wash | soft paper, pastel bleeds | paint bloom | Lydian pad, 72 |
| pixel | 16‑Bit Pixel | chunky pixel frames | pixel sprites | chiptune, 140 |
| cosmic | Cosmic Nebula | deep‑space gradient, stars | starfield warp | ambient, 64 |
| noir | Noir Ink | black/white/red only | smoke | minor blues, 88 |

### 3.2 Requested styles
| id | Name | Table / card | Hologram style | Music |
|---|---|---|---|---|
| cyberanime | Retro Anime Cyberpunk | 90s cel anime, magenta/cyan HUD | mecha HUD targeting | city‑pop funk, 108 |
| synthwave | Neon Synthwave Glitch | sunset grid, chromatic split | RGB glitch | synthwave saw arps, 100 |
| gummy | Glass / Gummy | translucent candy, glossy bevel | jelly wobble + bubbles | bubbly pluck, 124 |
| renaissance | Renaissance Painting | umber oil, gold leaf | divine light rays | Aeolian lute, 76 |
| tarot | 1800s Tarot | aged paper, woodcut lines, roman numerals | mystic sigils | Phrygian drone, 70 |
| cel | Cel‑Shaded | thick outlines, 2‑tone shading | speed lines | upbeat major, 132 |
| popart | Pop Art | halftone dots, primaries | comic burst "POW" | surf rock, 128 |
| midcentury | Mid‑Century Minimal | mustard/teal/orange, atomic shapes | atomic starbursts | bossa, 92 |
| darkfantasy | Luxury Dark Fantasy | black velvet, crimson, gold | dark flames | harmonic‑minor choir, 70 |
| doodle | Child's Doodle | crayon on lined paper, wobbly | scribbles | toy piano, 110 |

The **Theme Gallery** shows all 21 with a sample hand, a card back and a live hologram battle sample. The house style comes first, then the 10 examples of popular card looks, then the 10 requested styles.

## 4. Animation catalog

### 4.1 Table movement
| Event | Animation |
|---|---|
| Shuffle | Deck splits into two halves, riffles (cards interleave with a slight bend), squares up |
| Deal | Cards fly one at a time from the deck to each seat in an arc with rotation, a soft drop shadow and a settle bounce ("hand‑placed") |
| Place face‑down | Card slides from hand to slot, flips to its back mid‑arc, taps down |
| Draw | Top card lifts off the deck, arcs into the hand, fan re‑spaces |
| Play (attack) | Card lifts off the hand (or the computer player's seat) and a hologram figure materializes out of it in a beam of light |
| Challenge + reveal | The attacker's hologram walks across the table to the target card and taps it; the card flips (3D rotateY) and the defender's hologram rises out of it |
| Discard | Card spins lightly into the discard pile, lands askew |
| Discard reshuffle | "Reshuffle" banner in the arena; the draw pile riffles as the discards become the new draw pile |
| Row shuffle (Keep rule / 9 / Queen) | The 5 slots slide over each other and swap places |

### 4.1b The hologram duel
Each card is an original line-art character drawn in SVG (`HoloFigure.tsx`), coloured by the theme's hologram colours with scanlines, flicker and a dark rim so it reads on light tables too:

| Cards | Character | Duel move |
|---|---|---|
| K | Crowned king with a greatsword | Big overhead swing |
| Q | Queen with a tall crown and orb sceptre | Casts (arms raised) |
| J | Young knight with a feathered cap and an oversized glove | Slap |
| A | Lancer with a plumed helm and kite shield | Lance thrust |
| Jester | Jester with a three-point hat, juggling dice | Casts |
| 0 | Caped hero with a ring emblem | Punch |
| 00 | Winged figure with twin halos holding a d20 | Casts |
| 1–10 | Armoured soldier, rank on the chest, suit on the shield, plus a rank prop (10 crown, 9 cat ears and tail, 8 wild die, 7 wave staff, 6 flip shield, 5 hourglass, 4 bowling ball, 3 orbiting dice, 2 twin echo, 1 d20) | Sword strike |

Sequence: rise from the card → travel to the target → tap → flip → defender rises → both glide to the middle (the table dims only now) → step in, attack vs block, sparks → dice are thrown in from each fighter's side as 3D cubes, bounce off the screen edges like the walls of a box on a new random path each time, tumble to a stop showing the rolled face, then glide under their owner → values → the decisive exchange → the loser dissolves into particles, the winner raises its arm, points stream to the score chip. A Jack on either side swings its glove, the other blocks, "SLAP JACK!", and the slap minigame opens; afterwards the duel resumes on the stage. The King's second swing, a 6 redirect and a war each send the hologram back across the table to its next target. On phones the opponents row scrolls the target into view first; when a target can't be shown (gallery previews) the same steps play on the stage. Durations follow the Speed setting; Instant skips the arena; reduced motion stops the idle loops.

### 4.1c Glass battles
In a game, `HoloArena.tsx` plays the battle script with 3D glass fighters instead of the SVG duel: the two table cards light up, the stage fades in, each fighter rises from its card, dice are thrown on the table, they fight with a move per card, and the loser breaks into dust. Then the table fades back and the points fly to the score.

- `src/holo/figures.js` sculpts the fighters in a worker while the cards are dealt; `compile.ts` turns the script into one timed battle (no rules in it, only results from the events); `show.js` and `stage.js` draw it.
- `looks.js` holds one look per theme (same ids as the themes). A new theme needs a look; without one it uses the first.
- Fast shortens the staging and drops slow motion. Reduced motion removes the screen shake. Resolution drops by itself on slower devices.
- Any failure hands the same script to the classic arena, so a battle always finishes. The Card guide and Theme Gallery samples play the same glass battles in a small frame (`compact`), one at a time because they share the one renderer.

### 4.1d Flat battles (3D switched off)
Settings → Battle animations → **Flat cards (no 3D)** swaps every battle, the gallery and guide samples and the tutorial Jester for versions without WebGL. The two table cards fly up, flip and fight each other as cards.

- `src/flat/moves.ts` gives each card an attack and a guard, `src/flat/art.ts` holds the drawings (inline SVG, coloured by the theme's hologram colours), and `FlatArena.tsx` plays the same event script as the 3D arena.
- Only `transform` and `opacity` are animated; no filters, blur or 3D transforms, so old devices keep up. The flip is a sideways squeeze.
- The loser's card splits in two and the halves fly to the edges of the screen; on a tie both cards clash and shake.
- `src/flat/screen.ts` makes battles fill the whole screen: a lamp over each card, shockwaves, edge glow, a fireball at the winning blow, and debris that bounces off the screen's sides. `FLAT_BLAST` in `moves.ts` gives each card its own finish (King: one huge cut and a cracked screen; 3: lightning; 10: a gold pillar and falling crowns; Jack: a giant hand…).
- Glows are small pictures scaled up, to save memory. When frames get slow, the number of pieces drops by itself.
- Flash safety: everything bright in a blow peaks together as one flash, `flash()` runs at most twice a second, and Fast lights up only winning blows. Reduced motion has no flash, shake or debris.
- The choice is fixed when a battle starts; changing it takes effect from the next battle.

Moves must never look suggestive: no hip or chest charges. The 4 lifts its ball overhead with both hands and throws, feet planted.

### 4.2 Hologram signature moves (by card attribute)
| Card | Move | Description |
|---|---|---|
| Jester | Juggle | Five dice juggled in an arc, then slam down showing the sum |
| A | Ace Strike | Lance of light. Under Reverse it shrinks into a "1" needle |
| K | Big Swing | Wide arc slash across the target, then pivots to the neighbor |
| Q | Switch | Swirling vortex swaps hand and row |
| J | Slap | Giant hand slam; slap minigame starts |
| 10 | Crown Beam | Crown descends, beam auto‑wins; the difference counts up |
| 9 | Nine Lives | Nine cat‑eye shields absorb the hit; card flips back |
| 8 | Wild | A wild die bursts out and rolls 8–15 |
| 7 | Neutral Wave | Grey shockwave drains the opponent's glow |
| 6 | Flip | Card spins and teleports the attack to a new target |
| 5 | Reverse | Rewind arrows circle; the scale flips |
| 4 | Low Ball | Bowling ball knocks the opponent down to a 0–5 die |
| 3 | Reverse Wild | Twin dice tumble; the lower roll glows |
| 2 | Multiply | Card clones ×N to match the die |
| 1 | Nat | A d20 spins and lands |
| 0 | Zero to Hero | Golden hero aura lifts the combo card; auto‑win |
| 00 | Double‑O Heaven | Twin halos, two d20s; the winner's points double |

### 4.3 Outcomes
| Outcome | Animation |
|---|---|
| Win battle | Loser hologram shatters into particles that stream to the winner's score; "+N" pops |
| Lose battle | Attacker hologram fizzles and drops; defender pulses |
| Tie → War | Both holograms lock blades; screen shakes; "WAR!" banner, stack grows |
| Win war | "WAR WON!" tag; the war stack bursts into a star fountain, the loser's card shatters; score stream to the winner's chip |
| Lose war / full defense | "WAR LOST": the attacker's card and the war stack fade to grey and slide away; a full defense shows the "FULL DEFENSE" tag |
| Void (9) | Shield flash; "NINE LIVES" |
| Jack slap | Cards flip in two stacks; a hand slams the trigger card; "SLAP!" |
| Win game | Confetti + trophy hologram + crowd swell |
| Lose game | Lights dim, cards collapse, minor‑key sting |

## 4b. Tutorial coach
The Jester (a small live glass hologram juggling dice, drawn by the battle renderer in `JesterHolo`; the classic line figure where 3D isn't available or is switched off) guides new players through a set-up practice game against Rook. A speech bubble sits in the upper middle of the table, with a voice on/off button, Skip and Next. During a lesson only the card or target the Jester asks for can be tapped: it gets a pulsing ring in the theme accent, and the other hand cards fade back. Tutorial lines are spoken in the Jester's own recorded voice (`src/audio/jester/`, matched to the on-screen text in `src/tutorial/voice.ts`): high, silly and giggly but gentle, made with CosyVoice3 in VoiceStudio. The music dips while he talks, and the device's built-in voice steps in if a recording is missing or can't load (Settings → Tutorial voice). In real games a smaller Jester tip appears bottom right the first time each special card battles (Settings → Jester tips); the game waits until "Got it".

**Explainer video** (`src/ui/Explainer.tsx`, files in `src/assets/explainer/`): filmed from the real game, with a soft, lower-pitched storyteller as narrator (also CosyVoice3) so the Jester keeps his own voice. It loads only when played, has captions, and must be filmed again if a rule or screen it shows changes.

## 5. Sound
- All synthesized with Tone.js. Music and effects have separate volumes and a mute, and run through a master compressor + limiter so they are loud enough on phone speakers.
- **Starting sound**: browsers only allow audio after a tap/click/key. The game listens on every gesture type (a touch `pointerdown` does not count on phones), resumes audio whenever the phone suspended it, and asks iOS for media playback so the silent switch does not mute it. A "Tap for sound" pill shows until audio is running; Settings has a test sound.
- **Music**: a generative loop per theme (chords + bass + arpeggio + light drums from the theme preset). It plays during the game and gets quieter during the arena. The menu uses a calmer variant.
- **Effects**: shuffle (filtered noise riffle), deal/draw (short noise tick + pitch), place (thump), flip (swish), play (rising sweep), every special move (its own synth gesture), dice (clicky noise bursts), clash (metallic hit), win (major arpeggio), lose (falling minor), war (drum hit + low brass), slap (sharp noise crack), shuffle row, game won (fanfare), game lost (sting).

## 6. Accessibility
- Keyboard: 1–5 picks a hand card (then click a highlighted target), Esc opens the pause menu, Space (or A / L) slaps.
- Instant speed skips the arena and shows a one‑line battle result instead.
- Suits use both color and shape. Focus rings are visible. Holograms never flash more than 3 times per second.
- **Large text** scales the interface by 18% and enlarges the card corners. **Four suit colours**: red hearts, black (white on dark cards) spades, blue diamonds, green clubs; a test checks every theme for a contrast of at least 4.5.

## 7. Card backs
Unlocked backs are CSS only (`[data-back]` in `index.css`). They show on the table and in flat battles in every theme; the gallery, the guides and 3D battles keep the theme's own back.
