# La Grande — Rules

The rules engine in `crates/core` implements exactly what is written here.
When a rule changes, change this file and the engine's tests together.

## Players, deck, ranks

- 4 players, seated 0–3. Play and every hand-off go **clockwise**: the player
  "to the left" of seat `s` is `(s + 1) % 4`, the player "to the right" is
  `(s + 3) % 4`.
- 32 cards: A, 10, K, Q, J, 9, 8, 7 in ♠ ♥ ♦ ♣.
- Trick rank, high to low: **A > 10 > K > Q > J > 9 > 8 > 7**.
- **Points are bad.** The player with the lowest total after the match wins
  (a tie is a shared win). Totals can go below zero because of Jack's Ladder.
- **Back to zero.** A player whose match total is **exactly 500, 1000 or 1500**
  when a deal ends goes back to **0** (`game::RESET_TOTALS`). Only the total
  after the whole deal counts, the master's doubling included; passing over one
  of these numbers changes nothing. Landing on one from above counts too.
  There is no reset at other multiples, such as 2000 or −500.

## Match structure

- Each player is **master** for 8 consecutive small games ("deals"), one per
  game type. Afterwards the role passes to the left. A match is 4 masters ×
  8 deals = **32 deals**.
- **Quick match** (`RuleConfig::quick`). A short match is **4 deals**: the
  master changes after every deal, so each player is master once. The games
  come from one shared list, so none is played twice, and Jack's Ladder stays
  out (its first master would win far too often over so few deals). Everything
  else is the same. The full 32 deals are called the **Grand Match** in the
  client.
- **The first master is drawn.** Each player draws a card from a shuffled
  deck; the highest card in trick order (A, 10, K, Q, J, 9, 8, 7) wins. Suits
  do not count: if two or more players tie for the highest card, only they
  draw again, until one is highest (`draw::draw_for_master`). In a quick match
  the client skips the show of the draw. Offline, it picks the first master at
  random, and gives a player's very first match a bot as first master, with a
  simple game already chosen.
- Before each deal the master picks one of the game types they have not played
  yet, in any order they like.
- By default the master **sees their hand before choosing** (the cards are
  dealt first). This is a rule option (`RuleConfig::master_sees_hand_before_choosing`).
- **The master's points count double** in every game, bonuses included. For
  example, a master who collects the K♥ in Kill the King scores 120 instead of
  60, and a master who finishes first in Jack's Ladder scores −200 instead of
  −100.

## Dealing

- Fresh shuffle before every deal.
- The **dealer** is the player to the master's right.
- The dealer gives 4 cards at a time, starting with the master and going
  clockwise (master, master+1, master+2, dealer), then a second round of 4
  each. Everyone ends with 8 cards.

## Trick games (games 1–7)

- The master leads the first trick.
- Players must **follow the led suit** if they can. Otherwise they may play any
  card. A player is never forced to play a particular card of the suit (for
  example the K♥), except when it is the only card of the led suit they hold.
- There are no trumps. The highest card of the led suit wins the trick. The
  winner collects the 4 cards and leads the next trick.
- **Collected cards stay face down.** Nobody may look through anyone's pile,
  their own included. Only the **last trick** may be looked at, whoever took it.
  Points are counted when the deal ends.

| # | Name | Scoring (points are bad) | Ends early when | Points per deal* |
|---|---|---|---|---|
| 1 | Diamond Rush | 5 per ♦ collected | all 8 ♦ collected | 40 |
| 2 | Kill the King | 60 for collecting K♥ | K♥ collected | 60 |
| 3 | The Cursed Eight | 60 for collecting 8♣ | 8♣ collected | 60 |
| 4 | Last Call | 40 for winning the 8th (final) trick | never | 40 |
| 5 | Ladies' Night | 20 per Queen collected | all 4 Queens collected | 80 |
| 6 | Greedy Hands | 5 per trick won | never | 40 |
| 7 | La Grande | all six rules above at once | never (all 8 tricks are played) | 320 |

\* Before the master's doubling.

In La Grande a card counts for every rule it hits: Q♦ is worth 5 + 20 = 25.

**Taking everything.** In La Grande, a player who collects **all 32 cards**
(every trick) does not score the 320 points: they win them instead and score
**−320** (**−640** for the master), and the others score 0.

## Game 8: Jack's Ladder

No tricks: the players build four rows on the table, one per suit, and try to
get rid of their cards first.

- In a row the cards run **7 – 8 – 9 – 10 – J – Q – K – A**. This is not the
  trick order: here the 10 sits between the 9 and the Jack.
- A row starts with its **Jack**. Any Jack can be placed at any time.
- After that, a card can only be placed directly next to its row's current ends:
  the 10 or Q next to the J, then the 9 or K, and so on outwards.

  ```
  J♥  →  10♥ J♥ Q♥  →  9♥ 10♥ J♥ Q♥ K♥  →  …  →  7♥ 8♥ 9♥ 10♥ J♥ Q♥ K♥ A♥
  ```
- The master plays first; turns go clockwise, one card per turn.
- **If you can place a card, you must.** If you have none that fits, you pass.
- **An ace earns another turn.** After placing an ace you play again at once,
  following the same rules (so aces can chain). The ace is not wild: it still
  needs its King on the row.
- **An ace may be held back.** If the only cards you could place are aces, you
  may pass instead, unless that ace is the last card in your hand.
- Players who have emptied their hand are skipped.
- The deal ends when **two players** have emptied their hands. The first scores
  **−100** and the second **−50** (doubled for the master). The others score 0.
- All 32 cards are dealt, so someone can always play and the deal never stalls.
  (Held-back aces cannot stall it either: at least three players are still in,
  there are only four aces, and a player down to one card must play it.)

## Invariant

Before the master's doubling, every deal hands out exactly its points from the
tables above, so a master's 8 deals hand out 640 − 150 = **490** points (1,960
per match). The one exception is a La Grande where one player took everything:
that deal hands out −320 instead of 320. A player's score in a deal is their
base score, doubled if they are the master. The engine's tests check both.
A match total is the sum of those scores since the player's last reset to 0.
