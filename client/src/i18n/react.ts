// The words of the reactions friends send each other online, in every language.
// `lines` follow the order of the lines in game/reactions.ts.
import { lang, type Lang } from ".";

interface ReactWords {
  /** The picker's name, for screen readers. */
  title: string;
  /** The gestures, for screen readers and as tooltips: laugh, smirk, wince, fume, wonder. */
  gestures: [string, string, string, string, string];
  lines: [string, string, string, string, string, string, string, string];
  /** Opens the face maker from the picker. */
  change: string;
  make: string;
}

const WORDS: Record<Lang, ReactWords> = {
  en: {
    title: "React",
    gestures: ["Laugh", "Smirk", "Wince", "Fume", "Wonder"],
    lines: ["Well played!", "Oops!", "Hurry up!", "Ouch!", "Take that!", "Why me?!", "Good game!", "Thanks!"],
    change: "Change my face",
    make: "Make my face",
  },
  es: {
    title: "Reaccionar",
    gestures: ["Reír", "Sonrisa pícara", "Mueca", "Enfado", "Duda"],
    lines: ["¡Bien jugado!", "¡Ups!", "¡Date prisa!", "¡Ay!", "¡Toma ya!", "¿¡Por qué yo!?", "¡Buena partida!", "¡Gracias!"],
    change: "Cambiar mi cara",
    make: "Crear mi cara",
  },
  pt: {
    title: "Reagir",
    gestures: ["Rir", "Sorriso maroto", "Careta", "Bravo", "Hmm"],
    lines: ["Bem jogado!", "Ops!", "Anda logo!", "Ai!", "Toma essa!", "Por que eu?!", "Boa partida!", "Valeu!"],
    change: "Mudar meu rosto",
    make: "Criar meu rosto",
  },
  fr: {
    title: "Réagir",
    gestures: ["Rire", "Sourire narquois", "Grimace", "Colère", "Hmm"],
    lines: ["Bien joué !", "Oups !", "Dépêche-toi !", "Aïe !", "Et toc !", "Pourquoi moi ?!", "Bonne partie !", "Merci !"],
    change: "Changer mon visage",
    make: "Créer mon visage",
  },
  de: {
    title: "Reagieren",
    gestures: ["Lachen", "Grinsen", "Autsch-Gesicht", "Wut", "Grübeln"],
    lines: ["Gut gespielt!", "Hoppla!", "Mach schon!", "Autsch!", "Da hast du's!", "Warum ich?!", "Gutes Spiel!", "Danke!"],
    change: "Mein Gesicht ändern",
    make: "Mein Gesicht machen",
  },
  ar: {
    title: "تفاعل",
    gestures: ["ضحكة", "ابتسامة ماكرة", "تألّم", "غضب", "تفكير"],
    lines: ["أحسنت اللعب!", "يا للخطأ!", "أسرع!", "آخ!", "خذ هذه!", "لماذا أنا؟!", "مباراة جميلة!", "شكرًا!"],
    change: "تغيير وجهي",
    make: "صنع وجهي",
  },
};

export const reactWords = (): ReactWords => WORDS[lang()];
