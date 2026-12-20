// The version and the patch notes, from one list: src/releases.json.
//
// To release a change, add an entry at the top of that file and run
// `npm run release` (`npm run dev` and `npm run build` do it too). This script
//   1. checks that the number follows from what changed (semantic versioning),
//   2. copies it to package.json, package-lock.json and the two READMEs,
//   3. writes ../CHANGELOG.md from the English notes.
// The game itself reads src/releases.json, so it cannot show another number.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const read = (path) => readFileSync(at(path), "utf8");
const KINDS = { new: "Added", changed: "Changed", removed: "Removed", fixed: "Fixed" };
const LANGS = ["en", "es", "pt", "fr", "de", "ar"];

/** What is wrong with the list, in words. Newest release first. */
export function problems(releases) {
  const found = [];
  releases.forEach(({ version, date, breaking, notes }, i) => {
    const say = (what) => found.push(`${version ?? `entry ${i + 1}`}: ${what}`);
    const now = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(version)?.slice(1).map(Number);
    if (!now) return say("the version must look like 1.2.3");
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date))) say("the date must look like 2026-12-31");
    if (!notes?.length) return say("there are no notes");
    for (const { kind, text } of notes) {
      if (!(kind in KINDS)) say(`"${kind}" is not a kind of note (${Object.keys(KINDS).join(", ")})`);
      const missing = LANGS.filter((l) => !text?.[l]?.trim());
      if (missing.length) say(`a note has no text in ${missing.join(", ")}: "${text?.en ?? ""}"`);
    }
    const before = releases[i + 1];
    if (!before) return;
    if (date < before.date) say(`it is dated before ${before.version}`);
    const [major, minor, patch] = before.version.split(".").map(Number);
    const next = { major: `${major + 1}.0.0`, minor: `${major}.${minor + 1}.0`, patch: `${major}.${minor}.${patch + 1}` };
    // Leaving the alpha (1.0.0) is a decision, not something the notes tell.
    if (major === 0 && version === "1.0.0") return;
    // What is gone breaks things for whoever used it. Before 1.0.0, a break
    // only raises the middle number.
    const breaks = breaking || notes.some((n) => n.kind === "removed");
    const step = breaks && major > 0 ? "major" : breaks || notes.some((n) => n.kind !== "fixed") ? "minor" : "patch";
    if (version !== next[step]) {
      const why = breaks ? "it removes or breaks something players had" : step === "minor" ? "it adds or changes something" : "it only fixes things";
      say(`after ${before.version} it must be ${next[step]}, because ${why}`);
    }
  });
  return found;
}

/** The English notes as a Markdown changelog. */
function changelog(releases) {
  const parts = releases.map(({ version, date, notes }) => {
    const groups = Object.entries(KINDS)
      .map(([kind, title]) => [title, notes.filter((n) => n.kind === kind)])
      .filter(([, list]) => list.length)
      .map(([title, list]) => `### ${title}\n\n${list.map((n) => `- ${n.text.en}`).join("\n")}`);
    return `## ${version} (${date})\n\n${groups.join("\n\n")}`;
  });
  return `# Changelog

<!-- Written by client/scripts/release.mjs from client/src/releases.json. Edit that file, not this one. -->

What changed in each version of La Grande, as players read it in the game.
Versions follow [semantic versioning](https://semver.org): the last number goes
up for fixes, the middle one when something is added or changed, and the first
one when something players had stops working. While the game is in alpha (0.x),
the middle number covers that too.

${parts.join("\n\n")}
`;
}

/** Writes a file only if its text changes, with the line endings it has. */
function save(path, text) {
  let old = "";
  try { old = read(path); } catch { /* a new file */ }
  const next = old.includes("\r\n") ? text.replace(/\r?\n/g, "\r\n") : text;
  if (next === old) return;
  writeFileSync(at(path), next);
  console.log(`  updated ${path.replace("../", "")}`);
}

/** Puts the version in the places of `path` that show it, marked by what comes before. */
function stamp(path, version, ...before) {
  let text = read(path);
  for (const mark of before) {
    const place = new RegExp(`(${mark})\\d+\\.\\d+\\.\\d+`);
    if (!place.test(text)) console.warn(`  ${path}: no version found after "${mark}"`);
    text = text.replace(place, `$1${version}`);
  }
  save(path, text);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const releases = JSON.parse(read("src/releases.json"));
  const found = problems(releases);
  if (found.length) {
    console.error(`src/releases.json:\n${found.map((p) => `  ${p}`).join("\n")}`);
    process.exit(1);
  }
  const { version } = releases[0];
  stamp("package.json", version, '"version": "');
  stamp("package-lock.json", version, '^\\{\\s*"name": "lagrande-client",\\s*"version": "', '"": \\{\\s*"name": "lagrande-client",\\s*"version": "');
  stamp("README.md", version, "Alpha, version ");
  stamp("../README.md", version, "Alpha · version ", 'alt="Version ', "badge/version-");
  save("../CHANGELOG.md", changelog(releases));
  console.log(`La Grande ${version}`);
}
