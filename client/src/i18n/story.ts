// The opening story's words (ui/story.tsx): one line per shot, the shots' order.
// [Brackets] burn red (what costs points), {braces} shine green (what wins).
// Only cards in it, no people; nothing the introduction teaches later.
import { lang, type Lang } from ".";

interface StoryWords {
  /** The first tap, which also wakes the sound. */
  begin: string;
  /** The rules' way to see it again. */
  again: string;
  /** Ten lines: the stars, the court twice, shine, burn, his name, his price, the chase, the rule, your hand. */
  lines: string[];
}

const WORDS: Record<Lang, StoryWords> = {
  en: {
    begin: "Tap to begin",
    again: "Watch the story",
    lines: [
      "Every night, thirty-two cards light up the sky.",
      "The Kings carry suns. The Queens carry moons.",
      "The Jacks ride comets. The Aces hold whole planets.",
      "All of them shine.",
      "One of them [burns].",
      "[The King of Hearts.]",
      "Whoever ends up with him takes [sixty points].",
      "So every hand tries to get rid of him…",
      "…because here, {the fewest points win}.",
      "Tonight, he is in your hand.",
    ],
  },
  es: {
    begin: "Toca para empezar",
    again: "Ver la historia",
    lines: [
      "Cada noche, treinta y dos cartas iluminan el cielo.",
      "Los Reyes llevan soles. Las Damas llevan lunas.",
      "Las Jotas montan cometas. Los Ases sostienen planetas enteros.",
      "Todas brillan.",
      "Una de ellas [arde].",
      "[El Rey de corazones.]",
      "Quien se quede con él se lleva [sesenta puntos].",
      "Así que cada mano intenta deshacerse de él…",
      "…porque aquí {gana quien tiene menos puntos}.",
      "Esta noche, está en tu mano.",
    ],
  },
  pt: {
    begin: "Toque para começar",
    again: "Ver a história",
    lines: [
      "Toda noite, trinta e duas cartas iluminam o céu.",
      "Os Reis carregam sóis. As Damas carregam luas.",
      "Os Valetes montam cometas. Os Ases seguram planetas inteiros.",
      "Todas brilham.",
      "Uma delas [queima].",
      "[O Rei de copas.]",
      "Quem ficar com ele leva [sessenta pontos].",
      "Então cada mão tenta se livrar dele…",
      "…porque aqui {vence quem tem menos pontos}.",
      "Esta noite, ele está na sua mão.",
    ],
  },
  fr: {
    begin: "Touche pour commencer",
    again: "Voir l'histoire",
    lines: [
      "Chaque nuit, trente-deux cartes illuminent le ciel.",
      "Les Rois portent des soleils. Les Dames, des lunes.",
      "Les Valets chevauchent des comètes. Les As tiennent des planètes entières.",
      "Toutes brillent.",
      "L'une d'elles [brûle].",
      "[Le Roi de cœur.]",
      "Qui finit avec lui prend [soixante points].",
      "Alors chaque main essaie de s'en débarrasser…",
      "…car ici, {c'est le moins de points qui gagne}.",
      "Ce soir, il est dans ta main.",
    ],
  },
  de: {
    begin: "Tippe, um zu beginnen",
    again: "Die Geschichte ansehen",
    lines: [
      "Jede Nacht leuchten zweiunddreißig Karten am Himmel.",
      "Die Könige tragen Sonnen. Die Damen tragen Monde.",
      "Die Buben reiten auf Kometen. Die Asse halten ganze Planeten.",
      "Alle leuchten.",
      "Eine von ihnen [brennt].",
      "[Der Herz-König.]",
      "Wer ihn am Ende hat, bekommt [sechzig Punkte].",
      "Also versucht jede Hand, ihn loszuwerden …",
      "… denn hier {gewinnen die wenigsten Punkte}.",
      "Heute Nacht ist er in deiner Hand.",
    ],
  },
  ar: {
    begin: "اضغط للبدء",
    again: "شاهد الحكاية",
    lines: [
      "كل ليلة، تضيء اثنتان وثلاثون ورقة السماء.",
      "الملوك يحملون الشموس، والبنات يحملن الأقمار.",
      "الأولاد يركبون المذنّبات، والآسات تحمل كواكب كاملة.",
      "كلها تلمع.",
      "لكن واحدة منها [تحترق].",
      "[ملك الكوبة.]",
      "من ينتهي به المطاف معه يأخذ [ستين نقطة].",
      "لذلك تحاول كل يد أن تتخلّص منه…",
      "…لأن الفائز هنا {صاحب أقل النقاط}.",
      "الليلة، هو في يدك.",
    ],
  },
};

export const storyWords = () => WORDS[lang()];
