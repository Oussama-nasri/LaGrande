// Builds the game server Lambda for arm64 Linux into target/lambda/lagrande-lambda/bootstrap.zip.
// The zip is made on Linux so `bootstrap` keeps its executable bit: a zip made
// on Windows would lose it, and Lambda would refuse to start the function.
//
// On Linux with cargo-lambda installed (as in CI), it builds directly.
// Anywhere else (this Windows PC) it builds inside the official cargo-lambda
// Docker image, with downloads and build files kept in Docker volumes so the
// next build is quick. Docker Desktop must be running.
import { spawnSync } from "node:child_process";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const lambdaArgs = ["lambda", "build", "--release", "--arm64", "--output-format", "zip", "--lambda-dir", "target/lambda", "--manifest-path", "crates/lambda/Cargo.toml"];

const run = (cmd, args, opts = {}) => {
  console.log(`> ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit", ...opts });
  if (r.error) throw r.error;
  return r.status ?? 1;
};

const hasCargoLambda = spawnSync("cargo", ["lambda", "--version"], { stdio: "ignore", shell: process.platform === "win32" }).status === 0;
let status;
if (process.platform === "linux" && hasCargoLambda) {
  status = run("cargo", lambdaArgs);
} else {
  status = run("docker", [
    "run", "--rm",
    "-v", `${root}:/code`,
    "-v", "lagrande-cargo-registry:/usr/local/cargo/registry",
    "-v", "lagrande-lambda-target:/target",
    "-e", "CARGO_TARGET_DIR=/target",
    "-w", "/code",
    "ghcr.io/cargo-lambda/cargo-lambda:latest",
    "cargo", ...lambdaArgs,
  ]);
}
if (status !== 0) {
  console.error("\nThe Lambda build failed. Off Linux, is Docker Desktop running?");
  process.exit(status);
}
console.log("Lambda -> target/lambda/lagrande-lambda/bootstrap.zip");
