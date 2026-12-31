# La Grande: web client

Play La Grande in the browser against three bots. The real Rust engine runs in
the page as WebAssembly, so the browser plays by exactly the same rules as the
simulator and the future server. It runs offline; no server is needed.

**Alpha, version 0.19.0.** The game shows both on the logo and at the table
(`ui/release.tsx`). See [Versions and patch notes](#versions-and-patch-notes).

## Run it

You need Node.js 20+ and Rust with the WebAssembly target (once):

```powershell
rustup target add wasm32-unknown-unknown
```

Then, from `client/`:

```powershell
npm install
```
```powershell
npm run dev
```

Open http://localhost:5173. `npm run dev` first builds the engine
(`crates/wasm`) and copies it to `public/engine/lagrande.wasm`. If
`models/gen3.lgw` exists, it is copied to `public/models/bot.lgw`, and the
**Navigator** bots play that trained network. Without it, Navigator uses a light
search bot instead.

To use another trained model, set its path in `LAGRANDE_MODEL` before running:
`$env:LAGRANDE_MODEL = "..\models\gen3.lgw"; npm run dev`

For a production build, run `npm run build`. The static site lands in `dist/`;
host it anywhere that serves files (it uses relative paths).

## The design: night arcade observatory

The look borrows the *principles* of lo-fi arcade card games (a tight neon
palette on a near-black night, chunky pixel type, hard shadows, a CRT veil and
lots of "juice") but all the art and the theme are La Grande's own.

- **One colour, one meaning.** Gold: act now, or winning (the main button, whose
  turn it is, the card leading the round, the king). Red: costs points. Green:
  safe. Cyan: information, help, and what is selected. Violet: everything else,
  kept quiet. A new element takes the colour of its meaning, and at most one
  gold button per screen. Text keeps a contrast of at least 4.5 to 1; the roles
  and their colours are at the top of `ui/styles.css` (and `PLATE` in
  `table/Table.ts`).
- **What the eye sees first.** The cards in play are the brightest thing: the
  sky and the astrolabe stay dark behind them. Each player has a plate with a
  big score, which turns solid gold on their turn. On yours, a light comes on
  under the hand, the cards you may play stand up, and the others sink back.
- **Sky.** GLSL shaders (`table/scenes.ts`) paint the sky at low resolution and
  it is scaled up with hard pixels. A slow vortex of nebula lies behind the menu
  and the choosing. Penalties flash it red; a sweep flashes it gold.
- **A place for each game.** Choosing a game opens its own sky out of the
  astrolabe, like the iris of an old cartoon, and the place changes as the
  tricks are taken:

  | Game | Place | What changes |
  |---|---|---|
  | Diamond Rush | a cave of amber crystals | they light up |
  | Kill the King | a red throne hall | the torches burn higher |
  | The Cursed Eight | a swamp under a ghostly 8 | the fog thickens |
  | Last Call | a desert with a giant hourglass | the sand runs out, the sun sets |
  | Ladies' Night | a ballroom by moonlight | the lights turn |
  | Greedy Hands | a vault | gold piles up, a bolt lights for each trick |
  | La Grande | an eclipse behind the astrolabe | it closes to totality as seven planets line up |
  | Jack's Ladder | stairs above the clouds | they climb to the aurora |

  `table/themes.ts` holds the rest of each place: the engraving on the
  astrolabe, the colour of the dust and what drifts in the air
  (`table/weather.ts`: petals, embers, coins…). The bar, the banner and the
  picker take its tone from `--tone` at the end of `ui/styles.css`; that is
  decoration only, so the colours above keep their meanings.
- **One shader for each place.** All nine in one took five seconds to compile on
  an Intel laptop. Now they are separate and compile one by one in the background
  while the menu is up (`Sky.warm`). Pixi compiles them as GLSL ES 1.00, so no
  array constructors.
- **CRT.** A filter curves the picture slightly and fringes the colours; the
  fringing spikes on big moments. Scanlines and a vignette are a CSS veil over
  the table only: the interface sits above it, so words stay crisp.
- **Cards** (`table/cardArt.ts`, `table/pixel.ts`) are pixel art at
  100 × 140: cheap-paper faces, a four-colour deck (near-black spades,
  crimson hearts, amber diamonds, green clubs) and big bitmap rank letters. Spades
  and clubs must never look alike: the spade is one solid pointed leaf, the club
  three separate balls on a thin stem (`PIP` in `pixel.ts`), and the corner suit
  is as large as the pips, because a fanned hand shows little else. The King,
  Queen and Jack are traditional double-headed portraits in a window onto the
  night sky, each with its own celestial body (the King's sun, the Queen's
  crescent moon, the Jack's comet plume). The aces are ringed planets.
  Portraits are drawn with pixel shapes and given an automatic ink outline.
- **Pixel level.** A slider (in Settings) runs from Crisp to Retro; Soft is the
  default, and whoever still had the old default, Arcade, was moved to it once.
  It sets the sky's resolution, the glass curve, the colour fringe, the scanlines and, at
  the top two levels, a screen-wide snap to the cards' own pixel grid.
- **Table.** A pixel astrolabe whose needle swings to whoever plays; each
  player is a constellation of eight stars, one lit per trick won (or per card
  laid in Jack's Ladder). Only the last trick is visible, small, in its winner's
  sky; click it to see it enlarged, in play order, with who led and who took it.
- **Table talk.** A match opens with the draw for the first master: the deck
  is spread face down, each bot reaches in and takes a card, you click the one
  you want, then the cards turn over one by one (ties draw again). When the
  deal stops because a penalty set ran out (all the queens, all the diamonds,
  the K♥, the 8♣) a small gold notice says so. La Grande never says it: there,
  players keep count themselves. The game picker docks above the hand so the master can read every card.
  A small panel in the table's empty top-right corner lists the current
  master's eight games: played ones ticked, the one in play lit.
- **Phones and tablets.** Upright screens get a tall table (opponents in a
  row along the top, a big hand across the bottom); wide screens, including
  phones held sideways, keep the classic one. The table switches when the
  device turns. On narrow screens the top bar folds Scores, Rules, sound,
  settings and Menu into one button, and on phones the master's games panel
  folds to its title until tapped. The bar's left side names the master, with
  their face, since their points count double.
- **Juice.** Cards sway while idle, lift and tilt toward the pointer, land with
  a punch and a puff of pixel dust. Tricks with points shake the screen with a
  decaying sine; score totals count up with momentum and pop. Each card of a
  trick sounds a little higher than the last.
- **Type.** Jersey 10 for titles and numbers, Pixelify Sans for the interface.
  Panels and buttons are solid blocks with ink outlines and a drop ledge.

## First visit and match lengths

- **Before anything, once, a story** (`ui/story.tsx`, words in `i18n/story.ts`):
  under a minute of cards in the night sky, with no people in it. A face-down
  deck waits for a first tap (which also wakes the sound), then bursts into
  thirty-two stars; the Kings' suns, the Queens' moons, the Jacks' comets and the
  Aces' planets come forward, as the card art draws them; the deck lines up and
  one card burns: the King of Hearts, +60; every hand tries to get rid of him;
  the fewest points win; tonight he is in your hand; the title. It has a score
  of its own, "Thirty-Two Stars" (`STORY` in `audio/music.ts`), and every shot
  lasts whole bars of it, so the cards land on the music. Skip (or Escape) at
  any moment; with reduced motion nothing flies. `settings.told` keeps it to
  once; an invite link skips it, and the rules can play it again from the menu.
  In development, `storyTimeline.pause(seconds)` shows any moment of it.
- **Newcomers** (no save, no lesson, no deal played, `settings.met` unset) see
  the title and, before anything to read, something to do (`ui/opening.tsx`):
  three rivals across the table and a fan of five cards where the K♥ glows.
  One tap throws it at Karim: it spins over, he takes +60 with a shake and a
  burst, and the menu tune starts on that tap (the browser's first, which wakes
  the sound). The fan then steps aside for one line (the fewest points win) and
  the eight game signs, this one lit: "1 game of 8". The fan leans toward the
  pointer; with reduced motion the card simply lands. The Play button below
  works with or without the throw, and calls louder after it. It opens **the
  introduction** (`ui/warmup.tsx`). Nothing is asked before the player has played
  a little: **Make it yours** (`ui/setup.tsx`) comes once, between part I and
  part II (Back returns to the end of part I and skips it; Carry on goes on to
  part II). It holds the name, face, game speed, music, look, sound and whether
  the rivals talk. Every choice has a default, so one tap on the gold button is
  enough. The speed is shown, not described: a small round plays again and again
  with the real table's pauses (`SPEED` in the controller). Whoever picks "I know
  the game" gets Make it yours at once, and then the menu. In the introduction,
  a welcome says what kind of game this is (`ui/hello.tsx`, `i18n/hello.ts`),
  then come three parts. No scene uses an idea
  that comes later:
  1. *The table and the cards*: the four players, the goal (tap who won: the fewest
     points), then the cards (`ui/order.tsx`): their order as a story on a
     staircase, with the numbers, a family (son, mother, father, each with the
     light the opening story gives them: comet, moon, sun), the 10 that jumps
     over them, and the ace. Then two tests: sort all eight, and five duels where a
     missed pair comes back until it is right. `why` picks the hint after a mistake.
  2. *The words*: a trick and two to judge, following suit (pick the one card you
     may play), the lead (tap who starts the next trick), and the master, who
     chooses and counts double.
  3. *The match*: what a mini game is, the stakes (punished, safe, doubled or
     rewarded, shown on a total), then the eight games (`ui/journey.tsx`,
     `i18n/journey.ts`), one page each, from the easiest to the trickiest, each
     with one new idea asked as a small puzzle: go under (Greedy Hands), throw a
     card away (Diamond Rush), unload while safe (Ladies' Night), the 10 beats the
     King (Kill the King), play first (Cursed Eight), think ahead (Last Call),
     everything at once (La Grande, added up to 320), and rows instead of tricks
     (Jack's Ladder). A wrong card says why and comes back; the right one shows
     what to remember, and leads to a **full deal of that game**.

  Each part opens with its own card and a line that leads on from the part before
  (`ui/chapters.tsx`, `i18n/chapters.ts`); parts already reached can be tapped
  there. **Skip** goes to the next part, **Back** one page back (from the first
  page, to Make it yours), and **Next** in the header returns through pages
  already seen without answering again. The words of the scenes
  (`i18n/basics.ts`) also open the rules window as a list.

  **Important words have a colour** in every text that teaches the game: cyan for a
  word to know, red for what costs points, green for what pays. `i18n/terms.ts`
  lists them for each language; `Words` and `Rich terms` (`i18n/Rich.tsx`) draw
  them, once per text. New texts need no marks, only one of those two.

  Each game's **full deal** (`game/guide.ts`, `ui/guide.tsx`) is played against
  the gentlest bots, with a rival as master (Kill the King uses a short list of
  deals where the player holds the K♥ and always gets a chance to throw it). The
  tips are computed from the `PlayerView`, so they fit whatever the player does.
  Each costly trick says who took what, and its points go up on the taker's
  plate as it falls, the master's doubled. At the end, a score sheet shows what
  everyone took and paid, then leads back to the next game's page, or after the
  last one, to a first match against the gentlest bots. These deals are not saved
  and do not count in the stats.
- **The introduction can be seen again** from the menu, the Rules window (also
  during a match) and Learn to play. It is then a window over the current screen
  (`Warmup` with `onClose`): every page is open, and closing it changes neither
  the settings nor the match.
- **"I know the game"** opens the same screen with the card help added, then goes
  straight to the menu.
- **Quick match** (4 deals) and **Grand Match** (32) start from the menu; in an
  online room the host picks. Quick matches keep their own record
  (`stats.quick`) and leave the totals of full matches alone.
- A player's first quick match opens with an easy game chosen by a bot, and the
  opponents are set to Apprentice.

## Card help

`game/aids.ts` works out what a newcomer needs to see, from the table and the
player's own hand only. It never peeks, and never counts played cards. The
setting `help` has three levels:

| Level | What it shows |
|---|---|
| `full` | Everything in `light`, plus arrows on playable cards (green: cannot take the round; amber: strongest so far; red: takes it), a short introduction the first time each game is met, a suggested game, and why a round became yours (twice a deal at most) |
| `light` | The line of strength beside the hand, a gold frame on the winning card, and the cost on cards that cost points |
| `off` | The plain table |

At every level, a costly card lying in the middle of the table burns, as the
King of Hearts does in the opening story: stepped red bands of light behind it
(`burnLight` in `table/Table.ts`), full for 60 points (the K♥, the 8♣), dimmer
for 20 and more (the queens). Diamonds stay plain. It shows only what everybody
can see on the table, never what anybody has taken.

Newcomers start on `full`. It steps back to `light` once, after 4 finished
matches (`HELP_MATCHES`). "I know the game" (unless they choose otherwise there), and anybody who played before this
existed, get `off`. With help on, the hand runs from weak to strong, like the
line. Introductions and suggestions are offline only. La Grande and Jack's
Ladder are never suggested: `gentleGame` picks a simpler one.

## The suggestion box

A link in the menu, and one in the settings during a match, open a box where
players write to the game's maker (`ui/feedback.tsx`, `game/feedback.ts`, words
in `i18n/feedback.ts`). It posts three fields to the
[harness](https://github.com/Oussama-nasri/LaGrande-harness): a random number for
the message, one for the player (`lagrande.player.v1` in the browser, made on the
first message) and the text, up to 2,000 characters. Those are the only fields
its door accepts, so change both sides together. The harness removes contact
details, sorts the message and reports to the maker's phone.

- The address comes from `config.json` (`feedbackUrl` in `infra/cdk.json`,
  production only). Without one, the game shows no box.
- Sending the same text again after a failure keeps its number, so it never
  counts twice; edited text gets a new one. What was written survives closing
  the window.
- Five messages a day per player, as in the harness, which silently drops more.
- To try it without sending anything, run
  `python -m harness rehearse --origins http://localhost:5173` in the harness, and
  start the game with `$env:VITE_FEEDBACK_URL = "http://localhost:8799/feedback"`.

## The owl

`game/coach.ts` reads each finished offline deal (`reviewDeal`) and decides what
is worth teaching. Lessons are picked by what happened, not by their order.

- **The moment:** the costliest round the player took when another legal card
  would have stayed under, with everyone else's cards as they fell. Taking on
  purpose for a sweep of La Grande is left alone.
- **The lesson:** what the player's deals called for most (`needs`). A lesson
  opened from the result panel or from a game's introduction is a detour: the
  match is saved first, and `backToPlay` returns to it.
- **Stars:** one per lesson, lit when it is finished. What the player already did
  in a game (`proven`) is never shown: it only keeps that lesson from being
  offered.
- **Turn back time:** once a match, the move log is cut just before that round
  and restored. The record forgets the deal (`StatsKeeper.rollback`) and the
  match counts as played with a hint.

All of it follows the `help` setting: nothing shows when it is `off`, and
nothing of it runs online. Progress is in `lagrande.coach.v1`.

## The rivals

`ui/faces.tsx` draws Nadia, Karim and Sofia as 20 × 20 pixel heads with six
moods each (calm, think, happy, hurt, smug, mad). Their face looks out of a
window in their name plate: it thinks on their turn, looks smug while they wear
the crown, blinks, and jumps when something happens to them. On the menu all
four sit behind the table's edge under the logo (`Seats` in `ui/rivals.tsx`),
the player first, and the rivals take turns to say hello or bring up the last
match.

`game/rivals.ts` decides who reacts to what: a costly trick, a sweep, becoming
master, going out first, the player taking the lead. It also keeps how past
matches against each of them went (`lagrande.rivals.v1`), so the first words of
a match can be about the last one. Lines are in `i18n/talk.ts`, in all six
languages. The rules that keep it from getting tiresome:

- at least 11 seconds between two remarks, unless it is a big moment;
- nothing while a panel is open, in the guided game or in the lessons;
- never over a tip: a greeting waits for the tip to go, a passing remark is
  dropped;
- the nudge to a slow player comes once per match, and never with full card help;
- bubbles never take a click, and hang clear of the cards in play;
- "Rivals talk" in Settings turns the words off. The faces stay.

They react only to what everybody at the table saw, so a face never gives away
a hidden card. To add a line, add it to `talk.ts`; to add a moment, add it to
`Line` there and call it from `Characters`.

Each rival also plays in character (`crates/core/src/target.rs`): the hunter
goes for the leader, the grudge for whoever gave him the most points in the game being played, the trickster
for the master. That is taste, not strength. Strength is the level:

## The player's own face

`ui/facemaker.tsx` is the screen (a mirror that looks at the pointer, and every
choice drawn on the face made so far). `ui/avatar.ts` draws the face and
`ui/avatarArt.ts` holds the art: the same 20 × 20 grid as the rivals.

A face is layers that stay put, then a gesture on top: brows, eyes, mouth. So
that any mix of parts can still make every face:

- Every part keeps to its rows (listed at the top of `avatarArt.ts`), and a
  beard leaves room around the mouth.
- Brows and lips get darker or lighter until they show on the chosen skin.
- Glasses take part: dark ones slide down when the eyes have something to say,
  and the monocle drops.
- Something tall on the head (a duck, a traffic cone) sinks the whole face a few
  rows (`drop`), gesture included, so neither is cut.
- The character (`temper`) maps the six moods to gestures, in `GESTURES`.

At the table the player's own plate opens the maker when tapped (not in the
guided game); without a face it shows an empty window with a question mark.
Online it opens the reactions instead (below), which link to the maker.

## Versions and patch notes

`src/releases.json` is the only place to edit. Each change players can notice
gets a note there, in the six languages, under a new version at the top:

```json
{ "version": "0.3.1", "date": "2026-12-31", "notes": [{ "kind": "fixed", "text": { "en": "…", "es": "…", "pt": "…", "fr": "…", "de": "…", "ar": "…" } }] }
```

| What changed | `kind` | Next version |
| --- | --- | --- |
| Only fixes | `fixed` | last number: 0.3.0 → 0.3.1 |
| Something added or changed | `new`, `changed` | middle number: 0.3.1 → 0.4.0 |
| Something players had is gone or stops working (a saved match, a rule, old links) | `removed`, or any with `"breaking": true` on the release | first number: 1.4.2 → 2.0.0; during the alpha, the middle one |
| The game leaves the alpha | any | 1.0.0 |

`npm run release` refuses a number that does not follow from the notes, or a
note that misses a language. Then it copies the version to `package.json`,
`package-lock.json` and the two READMEs, and writes `../CHANGELOG.md`.
`npm run dev` and `npm run build` run it first, so a wrong number never gets
deployed. The Rust crates are internal and keep their own version.

In the game (`ui/release.tsx`), a returning player sees a line above the logo
until they open the notes of the new version. The version on the logo and the
settings open them again. Newcomers are only told about the next version.

## Reactions between friends

In an online room the player's own plate (or the E key) opens a small picker
over it (`ui/react.tsx`): five gestures of their own face (laugh, smirk, wince,
fume, wonder) and eight short lines (well played, oops, hurry up, ouch, take
that, why me, good game, thanks). A gesture makes the face move on every
screen; a line also goes in a bubble by the plate. Without a face there are only
the lines, and a link to make one.

Only a number travels (`react` in the protocol); each browser says the line in
its own language (`i18n/react.ts`), so friends who play in Arabic and French
read each other. The list is in `game/reactions.ts`: numbers are kept forever,
new ones go at the end, under the server's limit of 32. One reaction a second at
most: the browser waits, and the server drops quicker ones.

## Chat between friends

`ui/chat.tsx` shows the same messages in three places: in the waiting room,
under the top bar during a match (its button or the T key; also on the result
panel, where the veil hides the bar), and on the final screen. Its words are in
`i18n/chat.ts`. While it is closed, a friend's message also goes in a bubble by
their plate, cut at 80 characters, and the button counts what is unread.

The logic is in `game/controller.ts` (`sendChat`, `heard`, `catchUp`). A message
shows as "sending…" until the server sends it back. One written without a
connection waits, and goes out once the server has given the seat back and sent
the room's last messages, so it is neither lost nor sent twice. Messages are
shown as plain text, each in its own reading direction.

The face is saved and sent to friends as a short code, one character per part
(`encode`/`decode`). Add new choices at the end of a list and new parts at the
end of `PARTS`, or old codes will show somebody else. If choices must go, raise
the version (the code's first character) and translate old codes in `decode`, as
was done when four look-alike hats left.

## The picture to share

The final screen's Share draws a square picture of the match (`ui/sharecard.ts`):
the wordmark, the player's face with the sticker they earned, the four results,
a rival's last word and a link to the game. `ui/share.tsx` shows it first, then
hands it to the phone's share sheet, or saves it as `la-grande.png` where a
browser cannot share files. Its words are in `i18n/share.ts`.

## Music

`audio/music.ts` plays quiet chiptune made in the browser: no files, only
oscillators (pulse waves, a triangle bass, a noise tick and a soft bell) through
Howler's own audio graph, so the volume and the sound switch apply to it too.
Settings has its own Music slider (0 turns it off; it starts at the middle).

On the menu and the other screens it is "Night Watch" (A minor, 88 bpm, 16 bars):
a melody, then a round without it. At the table, before a game is chosen, "Low
Lamp" (A minor, 70 bpm, 8 bars), softer and sparser for thinking, with now and
then a high bell like a star. Then each game has its own tune: a march for Kill
the King, a clock for Last Call, a waltz for Ladies' Night, a bass on tiptoe for
Greedy Hands. La Grande opens with a gong and gains a drum, a choir and at last a
melody as the eclipse closes (`p.heat`, 0 to 1). A new screen or game crossfades
to its tune. A hidden page fades the music out, and it starts again on return.

Measured at the default setting, the menu tune sits about 16 dB under the sound
effects and the table tune about 20 dB under; the games' tunes are set close to
the table's, La Grande's a little above. The notes are written in the file
(`line("E5:2 A5:2 G5 E5 D5:2")`, lengths in eighths), so a tune is changed there.

## Opponents

| Level | Bot | Notes |
|---|---|---|
| Apprentice | `heuristic` | Rule-based play |
| Navigator | `nn` | The trained network (`gen3`), instant |
| Astronomer | `ismcts:2000` | Search with 2,000 iterations per card; a few milliseconds per move in WebAssembly |

## How it is built

```
client/
├── scripts/release.mjs        checks the version against the patch notes, then writes it and the changelog
├── scripts/build-engine.mjs   builds crates/wasm and copies the .wasm + model into public/
├── scripts/gen_sounds.py      synthesizes the sound effects (stdlib Python, deterministic)
├── public/sounds/*.wav        the generated sounds
└── src/
    ├── main.tsx               boot: fonts → PixiJS table → controller → React UI
    ├── engine/
    │   ├── protocol.ts        TypeScript types of the engine's JSON (View, Action, Event…)
    │   ├── worker.ts          Web Worker: loads the .wasm and the model, answers requests
    │   └── client.ts          promise API over the worker
    ├── game/
    │   ├── controller.ts      runs the match: bot turns, events → animations + sounds, saving
    │   ├── guide.ts           the introduction's full deals: their games and live tips
    │   ├── aids.ts            card help: winning card, verdict per card, line of strength
    │   ├── coach.ts           the owl: reads a deal, picks the lesson, keeps the stars
    │   ├── rivals.ts         the three rivals: what they react to, say and remember
    │   ├── reactions.ts       what friends can send each other online: gestures and lines
    │   ├── model.ts           what the table draws, built from a PlayerView
    │   └── cards.ts           card helpers, sorting, penalty cards, short rule texts
    ├── table/
    │   ├── Table.ts           PixiJS scene: every card is tweened (GSAP) to where the model says
    │   ├── cardArt.ts         the pixel-art deck, authored bitmap by bitmap
    │   ├── pixel.ts           palette, glyph bitmaps, pixel texture helpers
    │   ├── fx.ts              the sky (which scene, how far it has come) and the CRT filter
    │   ├── scenes.ts          the shaders: the nebula and a place for each game
    │   ├── themes.ts          each place's engraving, dust and air
    │   └── weather.ts         what drifts in the air: petals, embers, coins, fog lights
    ├── audio/sound.ts         Howler.js sound effects
    ├── audio/music.ts         the background music, made in the browser
    ├── i18n/                  the six languages; talk.ts holds the rivals' lines, chat.ts the chat's words, face.ts the face maker's words, setup.ts the first screen's, basics.ts the basics and the word list, order.ts the story of the card order, hello.ts its welcome, story.ts the opening story, feedback.ts the suggestion box, chapters.ts the introduction's three parts, terms.ts the words to highlight
    └── ui/                    React: faces.tsx (the rivals' portraits), avatar.ts and avatarArt.ts (the player's face), facemaker.tsx, sharecard.ts and share.tsx (the picture to share), react.tsx (reactions online), chat.tsx (messages online), story.tsx (the opening story, once), opening.tsx (the first tap: pass the poison), setup.tsx (make it yours, on the first visit), warmup.tsx (the introduction: its order, duels and first tricks), hello.tsx (the welcome), chapters.tsx (the opening of each part), basics.tsx (the table, the goal, the words), order.tsx (the order of the cards), menu, game picker (icons.tsx: pixel game sigils), results, score sheet, rules, settings
```

**One protocol.** The engine speaks JSON: `{"cmd":"act","action":{…}}` in,
`{"ok":{events, state}}` out. The values are the engine's own serde types
(`PlayerView`, `Action`, `Event`), which is also what the server will send over
WebSockets. Going online later replaces `engine/client.ts`, not the UI.

**No wasm-bindgen.** `crates/wasm` exports a handful of plain functions
(`lg_alloc`, `lg_handle`, `lg_reply_ptr`, …) that pass bytes through linear
memory, and `worker.ts` is the matching JavaScript side. That keeps the toolchain
to `cargo` alone.

**Declarative table.** `Table.render(model)` computes a target (position,
rotation, scale, face up or down) for every card and tweens each sprite there.
Events only add the drama: pauses, sounds, banners, shooting stars. The table
therefore can't drift from the engine's state, and the controller ends each step
by rendering the engine's own view.

**Saving.** After every move the match (`seed` + move log, a few kB) is stored in
`localStorage`. "Resume the match" replays it through the engine.

## Keys

`H` hint · `S` score sheet · `R` rules · `P` pass (Jack's Ladder) · `E` reactions (online) · `T` chat (online) · `Enter` next deal · `Esc` close
