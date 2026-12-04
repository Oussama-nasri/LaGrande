# La Grande: web client

Play La Grande in the browser against three bots. The real Rust engine runs in
the page as WebAssembly, so the browser plays by exactly the same rules as the
simulator and the future server. It runs offline; no server is needed.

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
`models/gen1.lgw` exists, it is copied to `public/models/bot.lgw`, and the
**Navigator** bots play that trained network. Without it, Navigator uses a light
search bot instead.

To use another trained model, set its path in `LAGRANDE_MODEL` before running:
`$env:LAGRANDE_MODEL = "..\models\gen2.lgw"; npm run dev`

For a production build, run `npm run build`. The static site lands in `dist/`;
host it anywhere that serves files (it uses relative paths).

## The design: Midnight observatory

The table is a night-sky star chart. A brass astrolabe sits in the middle and
its needle (the alidade) swings to whoever is to play. Each player is a
constellation of eight stars, one lit per trick won, or per card laid in Jack's
Ladder. Cards are engraved plates in gold on ink blue: the Ace is a ringed
planet, the King a sun, the Queen a crescent moon, the Jack a comet. A finished
trick spirals into the winner's patch of sky and stays there, small and face up,
until the next trick replaces it.

Collected cards are face down, as at a real table: only the last trick can be
seen, and nobody's points show until the deal ends. When someone takes all 32
cards in La Grande, shooting stars fall over their constellation.

Type is Cormorant Garamond with DM Mono for the numbers. Sounds are glass
bells, gongs and air, synthesized with a small reverb by `scripts/gen_sounds.py`.

## Opponents

| Level | Bot | Notes |
|---|---|---|
| Apprentice | `heuristic` | Rule-based play |
| Navigator | `nn` | The trained network (`gen1`), instant |
| Astronomer | `ismcts:2000` | Search with 2,000 iterations per card; a few milliseconds per move in WebAssembly |

## How it is built

```
client/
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
    │   ├── model.ts           what the table draws, built from a PlayerView
    │   └── cards.ts           card helpers, sorting, penalty cards, short rule texts
    ├── table/
    │   ├── Table.ts           PixiJS scene: every card is tweened (GSAP) to where the model says
    │   └── cardArt.ts         the observatory card faces and star-chart back, drawn with Canvas 2D
    ├── audio/sound.ts         Howler.js sound effects
    └── ui/                    React: menu, game picker (icons.tsx: game sigils), results, score sheet, rules, settings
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

`H` hint · `S` score sheet · `R` rules · `P` pass (Jack's Ladder) · `Enter` next deal · `Esc` close
