// The words of the "make it yours" screen a new player sees once, before the
// first card. Names already used elsewhere (your name, speeds, sound) stay in
// the catalogs.
import type { Help } from "../game/aids";
import type { Speed } from "../game/controller";
import { lang, type Lang } from ".";

interface SetupWords {
  title: string;
  /** Nothing here is required, and all of it can change later. */
  intro: string;
  speed: string;
  speeds: Record<Speed, string>;
  helps: Record<Help, string>;
  /** On to the first cards, or to the menu for those who know the game. */
  /** The way back into the introduction. */
  on: string;
  menu: string;
}

const WORDS: Record<Lang, SetupWords> = {
  en: {
    title: "Make it yours",
    intro: "Change what you like. It all stays in Settings for later.",
    speed: "Game speed",
    speeds: { slow: "Time to look at every card.", normal: "An easy rhythm.", fast: "Quick hands, short pauses." },
    helps: { full: "Arrows show what each of your cards would do.", light: "A gold frame marks the winning card.", off: "Just you and the cards." },
    on: "Carry on",
    menu: "I'm ready",
  },
  es: {
    title: "A tu manera",
    intro: "Cambia lo que quieras. Todo sigue en Ajustes para más tarde.",
    speed: "Velocidad",
    speeds: { slow: "Tiempo para mirar cada carta.", normal: "Un ritmo tranquilo.", fast: "Manos rápidas, pausas cortas." },
    helps: { full: "Unas flechas muestran qué haría cada carta tuya.", light: "Un marco dorado señala la carta que gana.", off: "Solo las cartas y tú." },
    on: "Seguir",
    menu: "¡Todo listo!",
  },
  pt: {
    title: "Do seu jeito",
    intro: "Mude o que quiser. Tudo continua em Ajustes para depois.",
    speed: "Velocidade",
    speeds: { slow: "Tempo para olhar cada carta.", normal: "Um ritmo tranquilo.", fast: "Mãos rápidas, pausas curtas." },
    helps: { full: "Setas mostram o que cada carta sua faria.", light: "Uma moldura dourada marca a carta que vence.", off: "Só você e as cartas." },
    on: "Continuar",
    menu: "Tudo pronto",
  },
  fr: {
    title: "À ta façon",
    intro: "Change ce que tu veux. Tout reste dans les Réglages pour plus tard.",
    speed: "Vitesse du jeu",
    speeds: { slow: "Le temps de regarder chaque carte.", normal: "Un rythme tranquille.", fast: "Des mains rapides, des pauses courtes." },
    helps: { full: "Des flèches montrent l'effet de chacune de tes cartes.", light: "Un cadre doré marque la carte gagnante.", off: "Juste toi et les cartes." },
    on: "Continuer",
    menu: "C'est tout bon !",
  },
  de: {
    title: "Ganz dein Stil",
    intro: "Ändere, was du magst. Später findest du alles in den Einstellungen.",
    speed: "Spieltempo",
    speeds: { slow: "Zeit, jede Karte anzusehen.", normal: "Ein ruhiger Rhythmus.", fast: "Flinke Hände, kurze Pausen." },
    helps: { full: "Pfeile zeigen, was jede deiner Karten bewirkt.", light: "Ein goldener Rahmen markiert die stärkste Karte.", off: "Nur du und die Karten." },
    on: "Weiter",
    menu: "Alles klar",
  },
  ar: {
    title: "على ذوقك",
    intro: "غيّر ما تريد. ستجد كل شيء في الإعدادات لاحقًا.",
    speed: "سرعة اللعب",
    speeds: { slow: "وقت كافٍ للنظر إلى كل ورقة.", normal: "إيقاع هادئ.", fast: "أيدٍ سريعة ووقفات قصيرة." },
    helps: { full: "أسهم تبيّن ما ستفعله كل ورقة في يدك.", light: "إطار ذهبي حول الورقة الرابحة.", off: "أنت والأوراق فقط." },
    on: "تابع",
    menu: "كل شيء جاهز",
  },
};

export const setupWords = (): SetupWords => WORDS[lang()];
