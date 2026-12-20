// The four parts of the introduction: [name, the line that leads into it]. Every
// line starts from what the part before has taught. *Stars* mark bold words, ~waves~ what hurts.
import { lang, type Lang } from ".";

type Part = [name: string, link: string];

const WORDS: Record<Lang, [Part, Part, Part, Part]> = {
  en: [
    ["The table", "First things first: who plays, and how do you *win*?"],
    ["The cards", "You know who plays. Next: which card is *stronger*?"],
    ["The tricks", "You know which card is stronger. Next: who *takes* the cards?"],
    ["The mini games", "You know who takes the cards. Next: which ones ~cost points~?"],
  ],
  es: [
    ["La mesa", "Lo primero: ¿quién juega y cómo se *gana*?"],
    ["Las cartas", "Ya sabes quién juega. Ahora: ¿qué carta es *más fuerte*?"],
    ["Las bazas", "Ya sabes qué carta es más fuerte. Ahora: ¿quién *se lleva* las cartas?"],
    ["Los minijuegos", "Ya sabes quién se lleva las cartas. Ahora: ¿cuáles ~cuestan puntos~?"],
  ],
  pt: [
    ["A mesa", "Primeiro: quem joga e como se *vence*?"],
    ["As cartas", "Você já sabe quem joga. Agora: qual carta é *mais forte*?"],
    ["As vazas", "Você já sabe qual carta é mais forte. Agora: quem *leva* as cartas?"],
    ["Os minijogos", "Você já sabe quem leva as cartas. Agora: quais ~custam pontos~?"],
  ],
  fr: [
    ["La table", "Pour commencer : qui joue, et comment *gagner* ?"],
    ["Les cartes", "Tu sais qui joue. Maintenant : quelle carte est la *plus forte* ?"],
    ["Les plis", "Tu sais quelle carte est la plus forte. Maintenant : qui *ramasse* les cartes ?"],
    ["Les mini-jeux", "Tu sais qui ramasse les cartes. Maintenant : lesquelles ~coûtent des points~ ?"],
  ],
  de: [
    ["Der Tisch", "Zuerst: Wer spielt, und wie *gewinnt* man?"],
    ["Die Karten", "Du weißt, wer spielt. Jetzt: Welche Karte ist *stärker*?"],
    ["Die Stiche", "Du weißt, welche Karte stärker ist. Jetzt: Wer *nimmt* die Karten?"],
    ["Die Minispiele", "Du weißt, wer die Karten nimmt. Jetzt: Welche ~kosten Punkte~?"],
  ],
  ar: [
    ["الطاولة", "لنبدأ من البداية: من يلعب، وكيف *تفوز*؟"],
    ["الأوراق", "عرفت من يلعب. والآن: أي ورقة *أقوى*؟"],
    ["الأكلات", "عرفت أي ورقة أقوى. والآن: من *يأخذ* الأوراق؟"],
    ["الألعاب الصغيرة", "عرفت من يأخذ الأوراق. والآن: أيّها ~يكلّف نقاطاً~؟"],
  ],
};

export const chapterWords = () => WORDS[lang()];

/** The part's number, as on its card. */
export const chapterNumber = (i: number) => (lang() === "ar" ? String(i + 1) : ["I", "II", "III", "IV"][i]);
