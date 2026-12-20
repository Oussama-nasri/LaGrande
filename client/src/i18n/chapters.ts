// The five parts of the introduction: [name, the line that leads into it]. Every
// line starts from what the part before has taught. *Stars* mark bold words, ~waves~ what hurts.
import { lang, type Lang } from ".";

type Part = [name: string, link: string];

const WORDS: Record<Lang, [Part, Part, Part, Part, Part]> = {
  en: [
    ["The table", "First things first: who plays, and how do you *win*?"],
    ["The cards", "You know who plays. Next: which card is *stronger*?"],
    ["The tricks", "You know which card is stronger. Next: who *takes* the cards?"],
    ["The match", "You know who takes the cards. Next: how does a *match* work, and what ~costs points~?"],
    ["The eight games", "Now the best part: the *eight games*, one at a time, from the easiest to the trickiest."],
  ],
  es: [
    ["La mesa", "Lo primero: ¿quién juega y cómo se *gana*?"],
    ["Las cartas", "Ya sabes quién juega. Ahora: ¿qué carta es *más fuerte*?"],
    ["Las bazas", "Ya sabes qué carta es más fuerte. Ahora: ¿quién *se lleva* las cartas?"],
    ["La partida", "Ya sabes quién se lleva las cartas. Ahora: ¿cómo funciona una *partida* y qué ~cuesta puntos~?"],
    ["Los ocho juegos", "Ahora lo mejor: los *ocho juegos*, uno a uno, del más fácil al más astuto."],
  ],
  pt: [
    ["A mesa", "Primeiro: quem joga e como se *vence*?"],
    ["As cartas", "Você já sabe quem joga. Agora: qual carta é *mais forte*?"],
    ["As vazas", "Você já sabe qual carta é mais forte. Agora: quem *leva* as cartas?"],
    ["A partida", "Você já sabe quem leva as cartas. Agora: como funciona uma *partida* e o que ~custa pontos~?"],
    ["Os oito jogos", "Agora a melhor parte: os *oito jogos*, um de cada vez, do mais fácil ao mais esperto."],
  ],
  fr: [
    ["La table", "Pour commencer : qui joue, et comment *gagner* ?"],
    ["Les cartes", "Tu sais qui joue. Maintenant : quelle carte est la *plus forte* ?"],
    ["Les plis", "Tu sais quelle carte est la plus forte. Maintenant : qui *ramasse* les cartes ?"],
    ["La partie", "Tu sais qui ramasse les cartes. Maintenant : comment se joue une *partie*, et qu'est-ce qui ~coûte des points~ ?"],
    ["Les huit jeux", "Place au meilleur : les *huit jeux*, un par un, du plus simple au plus rusé."],
  ],
  de: [
    ["Der Tisch", "Zuerst: Wer spielt, und wie *gewinnt* man?"],
    ["Die Karten", "Du weißt, wer spielt. Jetzt: Welche Karte ist *stärker*?"],
    ["Die Stiche", "Du weißt, welche Karte stärker ist. Jetzt: Wer *nimmt* die Karten?"],
    ["Die Partie", "Du weißt, wer die Karten nimmt. Jetzt: Wie läuft eine *Partie*, und was ~kostet Punkte~?"],
    ["Die acht Spiele", "Jetzt kommt das Beste: die *acht Spiele*, eins nach dem anderen, vom leichtesten bis zum kniffligsten."],
  ],
  ar: [
    ["الطاولة", "لنبدأ من البداية: من يلعب، وكيف *تفوز*؟"],
    ["الأوراق", "عرفت من يلعب. والآن: أي ورقة *أقوى*؟"],
    ["الأكلات", "عرفت أي ورقة أقوى. والآن: من *يأخذ* الأوراق؟"],
    ["المباراة", "عرفت من يأخذ الأوراق. والآن: كيف تسير *المباراة*، وما الذي ~يكلّف نقاطاً~؟"],
    ["الألعاب الثمانية", "والآن أجمل جزء: *الألعاب الثمانية*، واحدة تلو الأخرى، من الأسهل إلى الأدهى."],
  ],
};

export const chapterWords = () => WORDS[lang()];

/** The part's number, as on its card. */
export const chapterNumber = (i: number) => (lang() === "ar" ? String(i + 1) : ["I", "II", "III", "IV", "V"][i]);
