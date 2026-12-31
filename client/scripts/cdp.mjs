// A tiny Chrome DevTools Protocol client, with no dependencies: it starts a
// headless Chrome, opens one page and lets a script drive it. Used by
// capture-media.mjs to take the README's screenshots and artwork.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ port = 9333 } = {}) {
  const exe = CANDIDATES.find((p) => existsSync(p));
  if (!exe) throw new Error("No Chrome or Edge found: set CHROME_PATH");
  const profile = mkdtempSync(join(tmpdir(), "lagrande-cdp-"));
  const proc = spawn(exe, [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    // Software rendering looks the same everywhere; CHROME_GPU=1 is much faster.
    ...(process.env.CHROME_GPU ? ["--enable-gpu"] : ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]),
    "--hide-scrollbars",
    "--mute-audio",
    "--autoplay-policy=no-user-gesture-required",
    "--window-size=1280,800",
    "about:blank",
  ], { stdio: "ignore" });
  // A script that fails must not leave its browser running.
  process.on("exit", () => proc.kill());

  let targets;
  for (let i = 0; i < 50; i++) {
    try {
      targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      if (targets.some((t) => t.type === "page")) break;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  const page = targets?.find((t) => t.type === "page");
  if (!page) throw new Error("Chrome did not start");

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else if (msg.method) {
      for (const fn of listeners.get(msg.method) ?? []) fn(msg.params);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, { resolve, reject });
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  // Chrome can go away mid-call (Browser.close never answers): fail what is left.
  ws.onclose = () => {
    for (const { reject } of pending.values()) reject(new Error("Chrome closed the connection"));
    pending.clear();
  };
  const on = (method, fn) => listeners.set(method, [...(listeners.get(method) ?? []), fn]);

  await send("Page.enable");
  await send("Runtime.enable");
  on("Runtime.exceptionThrown", (p) => console.warn("  page error:", p.exceptionDetails?.exception?.description?.split("\n")[0]));

  const api = {
    send,
    /** Evaluates an expression (or async IIFE body) in the page and returns its value. */
    async eval(expression) {
      const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async viewport(width, height, scale = 1, mobile = false) {
      await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile });
      if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      else await send("Emulation.setTouchEmulationEnabled", { enabled: false });
    },
    async goto(url) {
      const loaded = new Promise((r) => on("Page.loadEventFired", r));
      await send("Page.navigate", { url });
      await loaded;
    },
    /** Waits until an expression is truthy in the page. */
    async until(expression, timeout = 60000, every = 250) {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        if (await api.eval(expression).catch(() => false)) return;
        await sleep(every);
      }
      throw new Error(`timed out waiting for: ${expression}`);
    },
    async shot({ format = "jpeg", quality = 90, clip, transparent = false } = {}) {
      if (transparent) await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
      const r = await send("Page.captureScreenshot", { format, quality: format === "png" ? undefined : quality, clip, captureBeyondViewport: false });
      if (transparent) await send("Emulation.setDefaultBackgroundColorOverride", {});
      return Buffer.from(r.data, "base64");
    },
    async close() {
      await Promise.race([send("Browser.close").catch(() => {}), sleep(2000)]);
      ws.close();
      await sleep(500);
      proc.kill();
      try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold it */ }
    },
    sleep,
  };
  return api;
}
