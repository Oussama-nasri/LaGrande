// The suggestion box: sends what a player writes to the harness, which sorts it
// and passes it on to the game's maker (github.com/Oussama-nasri/LaGrande-harness,
// `harness/cloud/door.py`). It takes exactly three fields: a random number for
// the message, one for the player, and the text. No name, no address, nothing
// from the game.
import { feedbackUrl } from "../engine/online";

const PLAYER_KEY = "lagrande.player.v1";
const SENT_KEY = "lagrande.feedback.v1";
const DAY_MS = 86_400_000;
export const MAX_CHARS = 2000;
/** The harness drops more than this in a day, so the player is told here. */
const PER_DAY = 5;

/** Is there anywhere to send it? The random numbers need a secure page. */
export const canSend = () => feedbackUrl() !== null && typeof crypto.randomUUID === "function";

/** Browser storage can be full or switched off: the box works without it. */
function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Then it lasts until the page is closed.
  }
}

let sent: number[] | null = null;
function sentToday(): number[] {
  if (!sent) {
    try {
      const times: unknown = JSON.parse(stored(SENT_KEY) ?? "[]");
      sent = Array.isArray(times) ? times.filter((at) => typeof at === "number") : [];
    } catch {
      sent = [];
    }
  }
  return (sent = sent.filter((at) => Date.now() - at < DAY_MS));
}

export const enoughToday = () => sentToday().length >= PER_DAY;

let player = "";
/** Never shown and never in a link: whoever knows it could read replies meant for this player. */
function playerId(): string {
  player ||= stored(PLAYER_KEY) ?? "";
  if (!player) store(PLAYER_KEY, (player = crypto.randomUUID()));
  return player;
}

/** What is being written: it outlives the window. */
let text = "";
/** The number of this exact text, so a second try is not a second message. */
let id = "";

export const draft = () => text;
export function write(value: string) {
  if (value !== text) id = "";
  text = value;
}
/** The text as it travels. Cutting at the limit can leave half an emoji, which nobody can store. */
const ready = () => text.replace(/\p{Surrogate}/gu, "").trim();
export const canSubmit = () => ready() !== "";

export async function sendFeedback(): Promise<boolean> {
  const url = feedbackUrl();
  if (!url) return false;
  const mine = (id ||= crypto.randomUUID());
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: mine, player: playerId(), text: ready() }),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  sent = [...sentToday(), Date.now()];
  store(SENT_KEY, JSON.stringify(sent));
  if (id === mine) id = text = "";
  return true;
}
