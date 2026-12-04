/// <reference lib="webworker" />
// Runs the Rust engine (WebAssembly) off the main thread, so bots can think
// without freezing animations. Messages: { id, kind: "init" | "call", ... }.

interface Exports {
  memory: WebAssembly.Memory;
  lg_alloc(len: number): number;
  lg_free(ptr: number, len: number): void;
  lg_handle(ptr: number, len: number): void;
  lg_load_model(ptr: number, len: number): void;
  lg_reply_ptr(): number;
  lg_reply_len(): number;
}

let engine: Exports | null = null;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function invoke(fn: "lg_handle" | "lg_load_model", bytes: Uint8Array): unknown {
  const x = engine!;
  const ptr = x.lg_alloc(bytes.length);
  new Uint8Array(x.memory.buffer, ptr, bytes.length).set(bytes);
  try {
    x[fn](ptr, bytes.length);
  } finally {
    x.lg_free(ptr, bytes.length);
  }
  // Read after the call: memory.buffer may have grown and been replaced.
  const reply = new Uint8Array(x.memory.buffer, x.lg_reply_ptr(), x.lg_reply_len());
  return JSON.parse(decoder.decode(reply));
}

async function init(wasmUrl: string, modelUrl: string): Promise<{ model: string | null }> {
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`engine not found at ${wasmUrl} (run npm run engine)`);
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
  engine = instance.exports as unknown as Exports;

  let model: string | null = null;
  try {
    const m = await fetch(modelUrl);
    if (m.ok) {
      const reply = invoke("lg_load_model", new Uint8Array(await m.arrayBuffer())) as { ok?: string; error?: string };
      if (reply.ok) model = reply.ok;
      else console.warn("network not loaded:", reply.error);
    }
  } catch (e) {
    console.warn("network not loaded:", e);
  }
  return { model };
}

self.onmessage = async (msg: MessageEvent) => {
  const { id, kind } = msg.data as { id: number; kind: string };
  try {
    let result: unknown;
    if (kind === "init") {
      result = await init(msg.data.wasmUrl, msg.data.modelUrl);
    } else {
      if (!engine) throw new Error("engine not initialised");
      const reply = invoke("lg_handle", encoder.encode(JSON.stringify(msg.data.request))) as {
        ok?: unknown;
        error?: string;
      };
      if (reply.error !== undefined) throw new Error(reply.error);
      result = reply.ok;
    }
    self.postMessage({ id, ok: result });
  } catch (e) {
    self.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
  }
};
