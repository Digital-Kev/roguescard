# Rogue's Card — Game Specification

Source of truth for the rules. The engine (`src/engine/`) must match this document. If they disagree, fix one of them in the same change.

## 1. Goal

A War-style card game for 2–12 players. Each player has **5 cards face down** (their defense row) and **5 cards in hand**. On your turn you attack one face-down card of another player with a card from your hand. The higher card wins the battle and the winner records points. The first player to reach the target score wins.

## 2. Components

### 2.1 One deck = 64 cards
| Cards | Count |
|---|---|
| Ranks 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, J, Q, K, A in ♥ ♠ ♦ ♣ | 60 |
| Jester (no suit) | 2 |
| Double‑O "00" (no suit) | 2 |

### 2.2 Decks by player count
| Players | Decks | Cards |
|---|---|---|
| 2–3 | 1 | 64 |
| 4–6 | 2 | 128 |
| 7–9 | 3 | 192 |
| 10–12 | 4 | 256 |

### 2.3 Dice
| Die | Range | Used by |
|---|---|---|
| Normal | 1–6 | Jester (×5), 3, 2 |
| Nat | 1–20 | 1, 00 |
| High | 8–15 | 8 |
| Low | 0–5 | 4 |

## 3. Setup

1. Shuffle the decks together and deal **10 cards** to each player. The rest becomes the **draw pile** in the middle.
2. Each player **chooses** 5 of their 10 cards and places them face down in a row of 5 slots facing the other players. The other 5 are their hand.
3. Player 1 (the first human) goes first. Turns pass clockwise.

## 4. A turn

1. The attacker picks **one card from hand** (optionally plus a **0** for a Zero‑to‑Hero combo) and **one face‑down slot of another player**.
2. The defender's card flips face up. Abilities apply (§6), dice are rolled, and the battle is resolved (§5).
3. **Win**: the attacker records points (§7). Both battle cards go to the **discard pile**.
4. **Lose**: the attacker's card is discarded. The defender's card follows the *Attack‑loss rule* (§8): **Keep** (default; the card flips back down and the defender's row is shuffled) or **Discard**.
5. **Tie**: a **War** starts (§5.3).
6. **Refill**: the attacker draws back up to 5 cards in hand. The defender draws 1 card per empty slot into their hand, then chooses that many cards from their hand to place face down in the empty slots.
7. **Hand limit**: at the end of every turn, any player holding more than 5 cards discards down to 5 (their choice).
8. **One attack per turn**, then play passes to the next player.

## 5. Battle resolution

### 5.1 Priority of effects (highest first)

This order lives in one place: `src/engine/priority.ts`.

1. **0 combo** (Zero to Hero). The attacker wins automatically.
2. **9 on defense** (Nine Lives). The battle is void and nobody scores.
3. **Nullifiers**: 7 (Neutral), 4 (Low Ball) and 00 (Double‑O, attack only) strip the opponent's ability. If both cards are nullifiers, both are stripped and the bare numbers fight.
4. **10** (Ten Wins). The 10 wins automatically; 10 vs 10 is a tie.
5. **Redirects and minigames**: 6 Flip (defense), J Slap (attack or defense).
6. **Value effects**: Jester, A, 8, 3, 2, 1, 00 rolls, 4's low ball on the opponent.
7. **Suit bonus**: +2 battle value against the suit you beat (♥>♠>♦>♣>♥). Under Reverse it becomes −2, so it still helps.
8. **Reverse** (5, or 3): the lower value wins.

### 5.2 Comparison
Higher battle value wins (lower under Reverse). Equal values are a tie.

### 5.3 War (ties)
- The attacker plays another card from hand against **another unrevealed face‑down card** of the same defender, chosen by the attacker.
- This repeats on every further tie.
- Every card involved goes into the **pot**. A war win scores **every card in the pot**, the attacker's own included.
- Losing any war battle loses the whole war: no points, and the normal loss handling applies to every pot card.
- **Full defense**: if the defender has no unrevealed cards left, or the attacker has no cards in hand, the defender has defended fully. Every pot card is discarded and nobody scores.
- During a war, K, Q, J and 6 act as plain numbers. A 0 combo, 9 on defense and every value effect still apply.

## 6. Cards

"Attack" means played from hand; "Defense" means revealed from a face‑down slot. Abilities fire in the roles listed. In any other role the card is a plain number.

| Card | Value | Name | Role | Effect |
|---|---|---|---|---|
| Jester | 15 | Jester | both | Roll 5 normal dice; the sum is the battle value. |
| A | 14 | Ace | both | 14, or automatically 1 when Reverse is active. Always scores 14 points. |
| K | 13 | Big Swing | attack | If the first battle is **won**, swing again at the slot to the left or right of the first target (attacker's choice; forced at the end of a row). It's a separate battle with all rules. A 0 combo only covers the first battle, and a 6 can redirect the swing even if the first attack was redirected. If the first battle ties, a normal war starts and the swing is lost. |
| Q | 12 | Switch | attack | Battles at 12. Afterwards (win or lose, but not in a war), the defender swaps their whole hand with their face‑down row and the row is shuffled. |
| J | 11 | Slap | both | Slap minigame (§6.1), whether the Jack attacks or defends. The winner of the slap wins the battle. If the draw pile has fewer than 2 cards, it's a plain 11. |
| 10 | 10 | Ten Wins | both | Wins automatically. Scores the difference: \|10 − opponent's printed value\|. A 10 vs 10 is a tie. |
| 9 | 9 | Nine Lives | defense | Battle void: the defender loses nothing, the card flips back down, and the row is shuffled. The attacker's card is discarded and nobody scores. On attack, it's a plain 9. |
| 8 | 8 | Wild Card | both | Roll the high die (8–15) for the battle value. |
| 7 | 7 | Neutral | both | Removes the opponent's ability; numbers only. |
| 6 | 6 | Flip | defense | The defender redirects the attack to a face‑down card of **another player** (in a 2‑player game, to another of their own unrevealed cards). Then they draw 1 free card and may swap the 6 with a card from their hand (face down). Only one redirect per battle. |
| 5 | 5 | Reverse | both | Lowest value wins. |
| 4 | 4 | Low Ball | both | The opponent rolls the low die (0–5) as their value, and their ability is removed. |
| 3 | 3 | Reverse Wild | both | Both values become a normal die roll (1–6). The lower roll wins. |
| 2 | 2 | Multiply | both | Value = 2 × a normal die roll. |
| 1 | 1 | Nat | both | Value = a Nat (1–20) roll. |
| 0 | 0 | Zero to Hero | attack (combo) | Played together with another hand card: auto‑win, then draw 2 extra cards (discard down to 5 at the end of the turn). A 0 played alone, or revealed face down, is a plain 0. |
| 00 | — | Double‑O Heaven | attack | Both roll a Nat (1–20); the defender's ability is ignored. If the attacker wins, they score **double** the defender's points. On defense it's a plain 0. |

### 6.1 Jack slap minigame
- The draw pile is split in half, one half per battler.
- Both flip one card at a time, at the same moment.
- When a **J, Jester or 8** shows, the first player to slap wins.
- If no trigger card shows, they slap on the final card.
- A slap on a non‑trigger card is a **false slap** and forfeits.
- Afterwards the cards return to the draw pile, which is reshuffled.
- When a person is playing, a "Get ready" pause comes first (about 1.8 s), then a new pair flips about every 1.2 s.
- A computer player's reaction time after a trigger card shows depends on difficulty: Easy about 1.5 s, Normal about 1.1 s, Hard about 0.8 s (each varies a little). The trigger card glows.
- In pass‑and‑play, each human gets their own slap key/zone (A / L, or the left/right tap zone).

## 7. Scoring

Points are recorded on the scoreboard; the captured cards go to the discard pile.

| Option | Values |
|---|---|
| **Value mode** | *True* (printed value; A 14, Jester 15, 0/00 = 0) · *Fives* (0–9 and 00 = 5, 10–Jester = 10) |
| **Count mode** | *Opponent only* (default; the winner scores the loser's card) · *All cards* (the winner scores both cards) |
| **Defender scores** | Off (traditional) · On: a defender who wins scores the attacker's card |

- Rolled values never change points.
- Exceptions: **10** scores the difference (always using true values), and **00** scores double the defender's card points.
- The suit bonus affects battle value only, never points.
- A war win scores every card in the pot in both count modes.
- The King's second swing scores like any other battle. A card never pays the attacker twice: in *All cards* mode, a King that scored in its first battle isn't counted again on the swing.

## 8. Options (start menu)

| Option | Choices | Default |
|---|---|---|
| Players | 2–12 | 4 |
| Humans (pass‑and‑play) | 1–players | 1 |
| Computer difficulty | Easy / Normal / Hard | Normal |
| Card powers | All on / Simple / choose each card (§8.1) | All on |
| Win condition | 50 / 100 / 200 / 300 points / Until cards are gone | 100 |
| Value mode | True / Fives | True |
| Count mode | Opponent only / All cards | Opponent only |
| Attack‑loss rule | Keep (flip back, shuffle row) / Discard | Keep |
| Defender scores | Off / On | Off |
| Animation speed | Slow / Normal / Fast / Instant | Normal |
| Battle animations | 3D holograms / Flat cards (no 3D) | 3D holograms |
| Music / effects volume | 0–100 | 60 / 80 |
| Text size | Normal / Large | Normal |
| Suit colours | Two / Four | Two |
| Opponents' comments | On / Off | On |
| Theme | 21 themes | Watercolor Spade (the old default, Classic Casino, is kept as "Classic Casino (Original)") |

### 8.1 House rules
- Any card's power can be switched off (`settings.off`). The card then fights as its printed number in every role: no dice, no swing, no swap, no slap, no flip, no combo.
- *Simple* turns off Q, J, 7, 6, 5, 4, 3, 0 and 00.

### 8.2 Computer personalities
- Each computer player has a style (Bold, Sneaky, Careful, Wild or Holds grudges): small weights in `src/engine/styles.ts` on top of the normal judgement of cards and targets. Difficulty still decides how strong they are.
- Games made without styles (the tutorial, older saves) play exactly as before.

### 8.3 Ways to play
| Mode | Rules |
|---|---|
| Quick game | 3 players, first to 75, *All cards* (about 22 turns) |
| Daily challenge | One deal and one goal per calendar day, the same for everyone: 3 players, first to 100, *All cards*. The deal is one where the computer proved the goal can be reached. Unlimited tries. Reaching the goal completes the day; winning too makes it a gold day |
| Adventure | 8 opponents, each with a theme and a table rule; the last is the boss. After 3 losses an easier version is offered |

Achievements (22) and the 10 card backs they unlock are earned in games with one human player, never in the tutorial. They are listed in `src/progress/achievements.ts`. Each mode keeps its own unfinished game.

## 9. End of game
- **Points mode**: as soon as a player's score reaches the target, they win.
- **Until cards are gone**: when the draw pile is empty and a refill is needed, the game ends at the end of that turn. The highest score wins; a tie is a shared win.
- **Points modes**: when the draw pile is empty and a draw is needed, the discard pile is shuffled to form a new draw pile.

## 10. Decisions log (from the grilling session, 2026‑12‑11)

| # | Decision |
|---|---|
| Q1 | Web app: TypeScript + React + Vite |
| Q2 | Solo vs computer players + pass‑and‑play; the engine is kept separate so online play can be added later |
| Q3 | 2–12 players; decks per §2.2 |
| Q4 | Computer difficulty Easy/Normal/Hard, default Normal |
| Q5 | 64‑card deck per §2.1 |
| Q6 | Players choose their face‑down cards |
| Q7 | The defender draws, then chooses a card from hand for each empty slot |
| Q8 | One attack per turn |
| Q9 | Attack‑loss rule option, default Keep; "Defender scores" option, default Off |
| Q10 | The attacker picks the war target; a war pays out the whole pot; both refill afterwards |
| Q11 | Reshuffle the discard pile in points modes; "until cards are gone" ends when the pile is empty |
| Q12 | Suit bonus = +2 battle value |
| Q13 | Points use printed values (10 and 00 are the exceptions) |
| Q14 | Fives mode: 0 → 5, Jester → 10, 00 doubles the opponent's mode value |
| Q15 | Abilities fire on defense unless marked attack‑only (6 is defense‑only per Q22) |
| Q16 | Priority table §5.1 |
| Q17 | Ace picks 14 or 1 automatically |
| Q18 | The King's second swing happens only after a win |
| Q19 | Queen: battle first, then the swap |
| Q20 | Jack slap: a false slap forfeits; computer reaction times by difficulty; per‑player slap keys |
| Q21 | 10 vs 10 is a tie; a defensive 9 still voids against a 10 |
| Q22 | 6 is a defensive redirect to another player (to your own row in 2‑player games) |
| Q23 | 3: both roll a d6 and the lower roll wins |
| Q24 | 0 combo: scores the defender's card, draw 2, discard down to 5 at end of turn; a revealed 0 is plain |
| Q25 | 00: d20 vs d20, the defender's ability is ignored, double points on a win |
| Q26 | 10 original "classic" themes + the user's 10 styles, all made in code |
| Q27 | Music **and** effects generated in code with Tone.js; sounds for every animation and action |
| Q28 | Settings, stats and an unfinished game are saved in the browser |
| Q29 | (Dec 2026, user) A Jack starts the slap minigame on defense too: e.g. a King attacks, a Jack is revealed, and the slap decides the battle. A King that wins the slap still gets its swing. |
| Q30 | (Dec 2026, user) The slap game was too fast to beat the computer: slower flips, a ready pause, slower computer reactions, and the trigger card glows. |

Defaults the grilling session didn't cover, decided during the build:
- Captured cards go to the discard pile (the score is a number on the scoreboard).
- The King's swing at the end of a row has one forced direction.
- A Jack with a draw pile of fewer than 2 cards is a plain 11.
- A second 6 revealed during a redirect is a plain 6 (one redirect per battle).
- If a 9 voids a war battle, the war ends with no points (the loss rule applies to the defender's cards).
