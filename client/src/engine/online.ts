// The WebSocket to the room server. It reconnects by itself, with growing
// pauses, and pings once a minute: API Gateway closes a connection after ten
// idle minutes, and a missing pong is how a dead connection shows itself.
import type { ClientMsg, ServerMsg } from "./protocol";

export type Link = "connecting" | "open" | "reconnecting" | "unreachable";

let deployedUrl: string | null = null;
let deployedFeedbackUrl: string | null = null;

/**
 * Reads `config.json`, which the AWS deployment writes next to the game with
 * the WebSocket address of its stage and, in production, where suggestions go.
 * One build then serves every stage. No file (local development) is fine.
 */
export async function loadServerConfig(): Promise<void> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}config.json`, { cache: "no-store" });
    if (!res.ok) return;
    const config = (await res.json()) as { serverUrl?: unknown; feedbackUrl?: unknown };
    if (typeof config.serverUrl === "string" && /^wss?:\/\//.test(config.serverUrl)) deployedUrl = config.serverUrl;
    if (typeof config.feedbackUrl === "string" && config.feedbackUrl.startsWith("https://")) deployedFeedbackUrl = config.feedbackUrl;
  } catch {
    // Vite answers a missing file with the page itself: not JSON, so no config.
  }
}

/**
 * Where the server is: VITE_SERVER_URL if the build set it, else the deployed
 * stage's address from `config.json`, else the local server (`npm run server`)
 * on the same host, so a phone on the same Wi-Fi reaches it too.
 */
export function serverUrl(): string {
  const configured = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (configured) return configured;
  if (deployedUrl) return deployedUrl;
  const secure = location.protocol === "https:";
  return `${secure ? "wss" : "ws"}://${location.hostname || "localhost"}:8787`;
}

/** Where suggestions go, or null: then the game has no suggestion box. VITE_FEEDBACK_URL is for trying it on your own computer. */
export const feedbackUrl = (): string | null => (import.meta.env.VITE_FEEDBACK_URL as string | undefined) || deployedFeedbackUrl;

const PING_MS = 60_000;
const PONG_WAIT_MS = 10_000;
/** After this many failed attempts in a row the player is told, but tries continue. */
const ATTEMPTS_BEFORE_UNREACHABLE = 3;

export class OnlineClient {
  private ws: WebSocket | null = null;
  private outbox: string[] = [];
  private closed = false;
  private failures = 0;
  private pingTimer = 0;
  private pongTimer = 0;
  private retryTimer = 0;

  constructor(
    private url: string,
    private onMessage: (msg: ServerMsg) => void,
    /** `open` comes again after every reconnect: the caller then takes its seat back. */
    private onLink: (link: Link) => void,
  ) {
    this.connect();
  }

  send(msg: ClientMsg) {
    const text = JSON.stringify(msg);
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(text);
    else if (msg.type !== "ping") this.outbox.push(text);
  }

  /** Closes for good. */
  close() {
    this.closed = true;
    this.stopTimers();
    clearTimeout(this.retryTimer);
    this.ws?.close();
    this.ws = null;
  }

  /** Tries again at once, after the player asked to. */
  retry() {
    if (this.closed || this.ws?.readyState === WebSocket.OPEN) return;
    clearTimeout(this.retryTimer);
    this.failures = 0;
    this.connect();
  }

  private connect() {
    this.onLink(this.failures === 0 ? "connecting" : this.failures >= ATTEMPTS_BEFORE_UNREACHABLE ? "unreachable" : "reconnecting");
    const ws = new WebSocket(this.url);
    this.ws = ws;
    let opened = false;
    ws.onopen = () => {
      opened = true;
      this.failures = 0;
      this.onLink("open");
      for (const text of this.outbox.splice(0)) ws.send(text);
      this.pingTimer = window.setInterval(() => this.ping(), PING_MS);
    };
    ws.onmessage = (e) => {
      let parsed: ServerMsg | { type: "batch"; msgs: ServerMsg[] };
      try {
        parsed = JSON.parse(e.data as string);
      } catch {
        return;
      }
      // The AWS server packs a move and the bot turns after it into one batch.
      for (const msg of parsed.type === "batch" ? parsed.msgs : [parsed]) {
        if (msg.type === "pong") clearTimeout(this.pongTimer);
        else this.onMessage(msg);
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.stopTimers();
      this.ws = null;
      if (this.closed) return;
      if (!opened) this.failures++;
      // 0.5 s, 1 s, 2 s, ... up to 10 s between attempts.
      const wait = Math.min(10_000, 500 * 2 ** Math.max(0, this.failures - 1));
      this.onLink(this.failures >= ATTEMPTS_BEFORE_UNREACHABLE ? "unreachable" : "reconnecting");
      this.retryTimer = window.setTimeout(() => this.connect(), wait);
    };
  }

  private ping() {
    this.send({ type: "ping" });
    clearTimeout(this.pongTimer);
    // No answer: the connection is dead even if the browser has not noticed.
    this.pongTimer = window.setTimeout(() => this.ws?.close(), PONG_WAIT_MS);
  }

  private stopTimers() {
    clearInterval(this.pingTimer);
    clearTimeout(this.pongTimer);
  }
}
