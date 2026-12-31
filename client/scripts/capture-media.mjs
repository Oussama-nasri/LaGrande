// Captures the README's screenshots and artwork into docs/media/.
//
//   npm run dev          (in one terminal: the dev server must be running)
//   npm run media        (in another)
//
// It drives a headless Chrome (or Edge) with a fresh profile, so your own
// browser data is never touched. The screenshots are real game states: the
// script plays through the game's controller (window.lagrande, dev only) as a
// player would, then photographs the moments worth showing.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./cdp.mjs";
import { animatedWebp } from "./webp.mjs";

const URL_BASE = process.env.LAGRANDE_URL ?? "http://localhost:5173";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "../../docs/media");
const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const only = process.argv.slice(2);
const want = (name) => only.length === 0 || only.includes(name);

mkdirSync(join(OUT, "sigils"), { recursive: true });
try {
  await fetch(URL_BASE);
} catch {
  console.error(`No dev server at ${URL_BASE}: start it with \`npm run dev\` first.`);
  process.exit(1);
}

const b = await launch({ port: Number(process.env.MEDIA_PORT ?? 9333) });
// Runs before the page's own code: the live site's address for suggestions (so
// the menu looks as players see it; nothing is sent), and a clock that can run
// slower, so a slow software renderer still films smooth motion.
await b.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
  const fetched = window.fetch.bind(window);
  window.fetch = (url, options) => String(url).endsWith("config.json")
    ? Promise.resolve(new Response('{"feedbackUrl":"https://feedback.invalid/"}'))
    : fetched(url, options);
  const real = performance.now.bind(performance), start = Date.now() - real();
  const later = window.setTimeout.bind(window), frame = window.requestAnimationFrame.bind(window);
  let slow = 1, from = real(), at = from;
  const now = () => at + (real() - from) / slow;
  window.slowClock = (k) => { at = now(); from = real(); slow = k; };
  performance.now = now;
  Date.now = () => start + now();
  window.setTimeout = (fn, ms = 0, ...rest) => later(fn, ms * slow, ...rest);
  window.requestAnimationFrame = (fn) => frame(() => fn(now()));
})()` });
const save = (name, buf) => {
  writeFileSync(join(OUT, name), buf);
  console.log(`  ${name}  ${(buf.length / 1024).toFixed(0)} kB`);
};

// ---------- artwork ----------

async function press(kind, w, h, scale, format, file, element) {
  await b.viewport(w, h, scale);
  await b.goto(`${URL_BASE}/press.html?kind=${kind}`);
  await b.until("window.pressReady");
  let clip;
  if (element) {
    const r = await b.eval(`(() => { const r = document.querySelector(${JSON.stringify(element)}).getBoundingClientRect(); return { x: r.x - 8, y: r.y - 8, width: r.width + 16, height: r.height + 22 }; })()`);
    clip = { ...r, scale: 1 };
  }
  save(file, await b.shot({ format, quality: 92, clip, transparent: format === "png" }));
}

if (want("art")) {
  console.log("artwork");
  await press("banner", 1280, 400, 2, "jpeg", "banner.jpg");
  await press("social", 1280, 640, 1, "jpeg", "social-preview.jpg");
  await press("logo", 512, 512, 1, "png", "logo.png");
  await press("order", 1100, 320, 1.5, "png", "trick-order.png", ".press-strip");
  await press("ladder", 1100, 320, 1.5, "png", "ladder-order.png", ".press-strip");
  // The game sigils as small SVG files, crisp at any size.
  await b.viewport(1280, 400, 1);
  await b.goto(`${URL_BASE}/press.html?kind=sigils`);
  await b.until("window.pressReady");
  const sigils = await b.eval(`[...document.querySelectorAll('[data-game]')].map((s) => [s.dataset.game, s.innerHTML])`);
  for (const [id, svg] of sigils) {
    const file = svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
    writeFileSync(join(OUT, "sigils", `${id}.svg`), file);
  }
  console.log(`  sigils/*.svg  ${sigils.length} files`);
}

// ---------- the game ----------

/**
 * Calls a controller action without waiting for it: a played card's promise
 * settles only once the deal moves on, which can mean after the result panel
 * this script has yet to dismiss.
 */
const act = (call) => b.eval(`void window.lagrande.${call}`);
const snapshot = (expr) => b.eval(`(() => { const s = window.lagrande.getSnapshot(); return ${expr}; })()`);
// The deal-result panel waits for the player while the game still counts as busy.
const idle = "(() => { const s = window.lagrande.getSnapshot(); return s.state && (s.dealResult || (!s.busy && s.state.current_player === 0)); })()";

async function open(setup = "") {
  await b.goto(`${URL_BASE}/`);
  // A player who has seen the opening story and the first screen. The rivals keep
  // quiet, so no speech bubble covers what a picture is about.
  await b.eval(`${setup || "0"};
    localStorage.setItem("lagrande.settings.v1", JSON.stringify({ met: true, told: true, softened: true, talk: false }));
    localStorage.setItem("lagrande.news.v1", ${JSON.stringify(VERSION)})`);
  await b.goto(`${URL_BASE}/`);
  await b.until("window.lagrande && window.lagrande.getSnapshot().ready");
  await b.eval("window.lagrande.updateSettings({ speed: 'fast', name: '', lang: 'en' })");
}

/** A new match with the player as the first master, without the opening draw. */
async function newMatch(seed) {
  await b.eval(`(async () => {
    const c = window.lagrande;
    c.keeper.startMatch("medium");
    const state = await c.engine.newMatch(${seed}, 0, c.botsFor("medium"), 0);
    c.begin(state);
  })()`);
  await b.until(idle);
}

/**
 * Plays the player's turns (the first legal card, or a pass) until `stop`
 * is true at the player's turn. Deal results are continued automatically
 * unless `stopAtResult`.
 */
async function playUntil(stop, { stopAtResult = false, choose = [] } = {}) {
  for (let guard = 0; guard < 120; guard++) {
    await b.until(idle, process.env.MEDIA_DEBUG ? 20000 : 120000).catch(async (e) => {
      console.log("   stuck:", JSON.stringify(await b.eval(`(() => { const s = window.lagrande.getSnapshot(); return { busy: s.busy, screen: s.screen, dealResult: !!s.dealResult, banner: s.banner, phase: s.state && s.state.view.phase, cur: s.state && s.state.current_player, keys: Object.keys(s).filter((k) => s[k] && typeof s[k] !== "function").join(",") }; })()`)));
      throw e;
    });
    const s = await snapshot("({ result: !!s.dealResult, choosing: s.choosing, legal: s.state.view.legal, contract: s.state.view.contract, trick: s.state.view.current_trick.length, tricks: s.state.view.tricks.length, table: s.state.view.table.length })");
    if (process.env.MEDIA_DEBUG) console.log("   turn", JSON.stringify({ ...s, legal: s.legal.length }));
    if (s.result) {
      if (stopAtResult) return;
      await act("continueDeal()");
      await b.sleep(400);
      continue;
    }
    if (await b.eval(`(() => { const s = window.lagrande.getSnapshot(); const v = s.state.view; return ${stop}; })()`)) return;
    if (s.choosing) {
      const pick = choose.shift() ?? s.legal[0].value;
      await act(`chooseContract(${JSON.stringify(pick)})`);
    } else {
      const cards = s.legal.filter((a) => a.type === "play_card").map((a) => a.value);
      if (cards.length) await act(`human({ type: "play_card", value: ${JSON.stringify(lowest(cards))} })`);
      else await act("pass()");
    }
    await b.sleep(300);
  }
  throw new Error("the game did not reach the wanted moment");
}

const STRENGTH = ["7", "8", "9", "J", "Q", "K", "10", "A"];
/** The weakest legal card: the script ducks, as a careful player would. */
const lowest = (cards) => cards.sort((a, b) => STRENGTH.indexOf(a.slice(0, -1)) - STRENGTH.indexOf(b.slice(0, -1)))[0];

const shot = async (file, settle = 900) => {
  await b.sleep(settle);
  save(file, await b.shot({ format: "jpeg", quality: 86 }));
};

if (want("demo")) {
  console.log("demo");
  // A few tricks of Kill the King, filmed at the game's normal speed.
  const SLOW = 3, WIDTH = 720, HEIGHT = 450, SECONDS = 9, STEP = 80;
  await b.viewport(1280, 800, 1);
  await open("localStorage.clear()");
  await newMatch(Number(process.env.DEMO_SEED ?? 11));
  await playUntil("v.phase === 'playing' && v.tricks_won.reduce((a, b) => a + b, 0) >= " + (process.env.DEMO_FROM ?? 2), { choose: ["kill_the_king"] });
  await b.eval("window.lagrande.updateSettings({ speed: 'normal' })");
  await b.eval(`slowClock(${SLOW})`);
  await b.send("Animation.enable");
  await b.send("Animation.setPlaybackRate", { playbackRate: 1 / SLOW });
  const frames = [];
  let start = 0, last = 0, wait = 0;
  for (;;) {
    const s = await b.eval(`(() => { const s = lagrande.getSnapshot(), v = s.state.view; return { at: performance.now(), mine: !s.busy && s.state.current_player === 0 && !s.dealResult, result: !!s.dealResult, cards: v.legal.filter((a) => a.type === "play_card").map((a) => a.value) }; })()`);
    if (frames.length) frames.at(-1).ms = s.at - last;
    last = s.at;
    start ||= s.at;
    const next = Date.now() + STEP * SLOW;
    const file = await b.shot({ format: "webp", quality: 42, clip: { x: 0, y: 0, width: 1280, height: 800, scale: WIDTH / 1280 } });
    frames.push({ file, ms: 100 });
    if (process.env.MEDIA_DEBUG) console.log("   frame", frames.length, Math.round(s.at - start), s.mine);
    if (s.mine && s.cards.length) {
      // Long enough to see whose turn it is.
      wait ||= s.at;
      if (s.at - wait > 700) {
        await act(`human({ type: "play_card", value: ${JSON.stringify(lowest(s.cards))} })`);
        wait = 0;
      }
    }
    if (s.result || s.at - start > SECONDS * 1000) break;
    await b.sleep(Math.max(0, next - Date.now()));
  }
  frames.at(-1).ms = 1000;
  console.log(`  ${frames.length} frames, ${((last - start) / 1000).toFixed(1)} s`);
  save("demo.webp", animatedWebp(frames, WIDTH, HEIGHT));
}

if (want("game")) {
  console.log("game, desktop");
  await b.viewport(1280, 800, 1.5);
  await open();
  await shot("menu.jpg", 1500);

  await newMatch(20261206);
  await playUntil("s.choosing");
  await shot("choose-game.jpg");
  // La Grande, mid-trick: two or three cards down and the player to move.
  await playUntil("v.phase === 'playing' && v.contract === 'la_grande' && v.current_trick.length >= 2 && v.tricks_won.reduce((a, b) => a + b, 0) >= 2", { choose: ["la_grande"] });
  await shot("la-grande.jpg", 1400);
  await playUntil("false", { stopAtResult: true });
  await shot("deal-result.jpg", 1200);
  await act("continueDeal()");
  await playUntil("v.phase === 'playing' && v.contract === 'jacks_ladder' && v.table.length >= 11", { choose: ["jacks_ladder"] });
  await shot("jacks-ladder.jpg", 1400);
}

if (want("learn")) {
  console.log("lessons");
  await b.viewport(1280, 800, 1.5);
  const done = ["trick", "order", "follow", "lead", "points"];
  await open(`localStorage.setItem("lagrande.lessons.v1", ${JSON.stringify(JSON.stringify(done))})`);
  await b.eval("window.lagrande.openLearn()");
  await shot("learn.jpg", 1200);
  await b.eval("window.lagrande.startLesson(1)");
  await b.until("window.lagrande.getSnapshot().lesson?.status === 'playing'", 60000);
  await shot("lesson.jpg", 1500);
}

if (want("stats")) {
  console.log("stats");
  await b.viewport(1280, 800, 1.5);
  await open("localStorage.clear()");
  // A plausible record, fed through the same recorder the game uses.
  await b.eval(`(() => {
    const k = window.lagrande.keeper;
    const order = ["diamond_rush","kill_the_king","cursed_eight","last_call","ladies_night","greedy_hands","la_grande","jacks_ladder"];
    const typical = { diamond_rush: [0,5,10,15], kill_the_king: [0,0,0,60], cursed_eight: [0,0,0,60], last_call: [0,0,0,40], ladies_night: [0,0,20,40], greedy_hands: [5,10,10,15], la_grande: [30,55,80,110], jacks_ladder: [0,0,-50,-100] };
    let r = 7;
    const rand = () => (r = (r * 16807) % 2147483647) / 2147483647;
    const results = [[1,"easy"],[2,"easy"],[1,"easy"],[1,"medium"],[3,"medium"],[1,"medium"],[2,"medium"],[1,"medium"],[4,"hard"],[1,"medium"],[2,"hard"]];
    for (const [place, diff] of results) {
      k.startMatch(diff);
      const totals = [0, 0, 0, 0];
      let n = 0;
      for (let m = 0; m < 4; m++) for (const ct of order) {
        n++;
        const t = typical[ct];
        const mine = t[Math.floor(rand() * t.length)] * (m === 0 ? 2 : 1);
        const pts = [mine, 40 + Math.floor(rand() * 40), 50 + Math.floor(rand() * 40), 45 + Math.floor(rand() * 40)];
        pts.forEach((p, i) => (totals[i] += p));
        k.contract(ct, m, ct === "kill_the_king" ? ["KH"] : ["7S"]);
        k.dealEnded(ct, pts, [...totals], n, m, null);
      }
      const others = [...totals].slice(1).sort((a, b) => a - b);
      const mine = place === 1 ? others[0] - 30 : place === 2 ? others[0] + 20 : place === 3 ? others[1] + 20 : others[2] + 20;
      const fin = [mine, ...totals.slice(1)];
      k.matchEnded(fin, [0, 1, 2, 3].filter((i) => fin[i] === Math.min(...fin)));
    }
  })()`);
  await b.goto(`${URL_BASE}/`);
  await b.until("window.lagrande && window.lagrande.getSnapshot().ready");
  await b.eval("window.lagrande.openStats()");
  await shot("stats.jpg", 1500);
  await b.eval("[...document.querySelectorAll('.stats-tabs button')][1].click()");
  await shot("achievements.jpg", 1200);
}

if (want("phone")) {
  console.log("phone");
  await b.viewport(390, 844, 2.5, true);
  await open("localStorage.clear()");
  await newMatch(7);
  await playUntil("v.phase === 'playing' && v.contract !== 'jacks_ladder' && v.current_trick.length >= 2 && v.tricks_won.reduce((a, b) => a + b, 0) >= 1", { choose: ["kill_the_king"] });
  await shot("phone-table.jpg", 1400);
  await b.eval("window.lagrande.toMenu()");
  await b.eval("localStorage.removeItem('lagrande.save.v1')");
  await shot("phone-menu.jpg", 1200);
}

await b.close();
console.log(`done: ${OUT}`);
