// The game's languages. `t(key, ...)` returns the text for the current
// language; React re-renders whenever the settings change, so a switch shows
// at once. Arabic turns the whole page right to left.
import type { Contract } from "../engine/protocol";
import type { Achievement } from "../game/stats";
import type { Lesson } from "../game/lessons";
import { en, type Catalog } from "./en";
import { fr, frContent } from "./fr";
import { ar, arContent } from "./ar";
import { es, esContent } from "./es";
import { pt, ptContent } from "./pt";
import { de, deContent } from "./de";
import type { Content } from "./types";

export type Lang = "en" | "es" | "pt" | "fr" | "de" | "ar";

/** Each language named in itself, as players look for it. */
export const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "es", label: "Español" },
  { id: "pt", label: "Português" },
  { id: "fr", label: "Français" },
  { id: "de", label: "Deutsch" },
  { id: "ar", label: "العربية" },
];

const CATALOGS: Record<Lang, Catalog> = { en, es, pt, fr, de, ar };
const CONTENT: Record<Lang, Content | null> = { en: null, es: esContent, pt: ptContent, fr: frContent, de: deContent, ar: arContent };

let current: Lang = "en";

export const lang = () => current;
export const isRtl = () => current === "ar";

export function setLang(l: Lang) {
  current = CATALOGS[l] ? l : "en";
  const root = document.documentElement;
  root.lang = current;
  root.dir = isRtl() ? "rtl" : "ltr";
}

/**
 * The canvas draws text only with fonts already loaded, so the Arabic faces
 * are fetched before the table needs them. Latin text never downloads them.
 */
export async function loadScriptFonts(): Promise<void> {
  if (current !== "ar") return;
  const sample = "لا غراند";
  await Promise.all([
    document.fonts.load("40px 'Lalezar'", sample),
    document.fonts.load("400 16px 'Noto Kufi Arabic'", sample),
    document.fonts.load("600 16px 'Noto Kufi Arabic'", sample),
    document.fonts.load("700 16px 'Noto Kufi Arabic'", sample),
  ]);
}

/** The browser's language when it is one of ours, else English. */
export function browserLang(): Lang {
  for (const tag of navigator.languages ?? [navigator.language]) {
    const base = tag.slice(0, 2).toLowerCase();
    if (base in CATALOGS) return base as Lang;
  }
  return "en";
}

type Args<V> = V extends (...a: infer P) => string ? P : [];

export function t<K extends keyof Catalog>(key: K, ...args: Args<Catalog[K]>): string {
  const v = (CATALOGS[current][key] ?? en[key]) as unknown;
  return typeof v === "function" ? (v as (...a: unknown[]) => string)(...args) : (v as string);
}

export const gameName = (id: Contract) => t(`game.${id}.name`);
export const gameDesc = (id: Contract) => t(`game.${id}.desc`);
export const gameShort = (id: Contract) => t(`game.${id}.short`);
export const botNames = () => [t("bot.0"), t("bot.1"), t("bot.2")];

/** The player's chosen name, or "You" in the current language. */
export function playerName(name: string): string {
  const n = name.trim();
  return !n || n === "You" ? t("you") : n;
}

export function achName(a: Achievement): string {
  return CONTENT[current]?.achievements[a.id]?.[0] ?? a.name;
}
export function achDesc(a: Achievement): string {
  return CONTENT[current]?.achievements[a.id]?.[1] ?? a.desc;
}

/** A lesson with its words in the current language; the play stays the same. */
export function localLesson(lesson: Lesson): Lesson {
  const text = CONTENT[current]?.lessons[lesson.id];
  if (!text) return lesson;
  return {
    ...lesson,
    title: text.title,
    steps: lesson.steps.map((step, i) => {
      const s = text.steps[i];
      if (!s) return step;
      const fail = s.fail;
      return {
        ...step,
        coach: s.coach,
        goal: s.goal ?? step.goal,
        show: step.show && { ...step.show, caption: s.caption ?? step.show.caption },
        success: s.success,
        fail: fail === undefined ? step.fail : typeof fail === "function" ? fail : () => fail,
      };
    }),
  };
}

/** Wraps text in Unicode isolates so a run like "7 8 9 10 J Q K A" keeps its order in Arabic. */
export const ltr = (s: string) => `⁦${s}⁩`;

// Start in the saved language (or the browser's), before anything is drawn.
setLang(
  ((): Lang => {
    try {
      const saved = JSON.parse(localStorage.getItem("lagrande.settings.v1") ?? "{}").lang;
      return saved in CATALOGS ? saved : browserLang();
    } catch {
      return browserLang();
    }
  })(),
);
