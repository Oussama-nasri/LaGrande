// Builds the Rust engine for the browser and copies it, plus the trained
// network if there is one, into public/. Run from client/: node scripts/build-engine.mjs
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const client = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = resolve(client, "..");
const wasmOut = join(root, "target/wasm32-unknown-unknown/release/lagrande_wasm.wasm");

if (process.env.SKIP_ENGINE) {
  console.log("SKIP_ENGINE set: using the existing public/engine/lagrande.wasm");
} else {
  const cargoHome = join(homedir(), ".cargo", "bin");
  const env = { ...process.env, PATH: `${cargoHome}${process.platform === "win32" ? ";" : ":"}${process.env.PATH}` };
  const args = ["build", "--release", "-p", "lagrande-wasm", "--target", "wasm32-unknown-unknown"];
  console.log(`cargo ${args.join(" ")}`);
  const result = spawnSync("cargo", args, { cwd: root, env, stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) {
    console.error("\nEngine build failed. Install the target once with: rustup target add wasm32-unknown-unknown");
    process.exit(result.status ?? 1);
  }
}

mkdirSync(join(client, "public/engine"), { recursive: true });
if (existsSync(wasmOut)) {
  copyFileSync(wasmOut, join(client, "public/engine/lagrande.wasm"));
  console.log("engine  -> public/engine/lagrande.wasm");
} else if (!existsSync(join(client, "public/engine/lagrande.wasm"))) {
  console.error("No engine build found.");
  process.exit(1);
}

// The Medium bots play the trained network: the current generation, models/gen3.lgw.
const model = process.env.LAGRANDE_MODEL ?? join(root, "models/gen3.lgw");
mkdirSync(join(client, "public/models"), { recursive: true });
if (existsSync(model)) {
  copyFileSync(model, join(client, "public/models/bot.lgw"));
  console.log(`network -> public/models/bot.lgw (from ${model})`);
} else {
  console.log(`no network at ${model}: Medium bots fall back to search`);
}
