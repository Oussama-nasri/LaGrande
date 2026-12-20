// The three parts of the introduction: [name, the line that leads into it]. Every
// line starts from what the part before has taught. *Stars* mark bold words, ~waves~ what hurts.
import { lang, type Lang } from ".";

type Part = [name: string, link: string];

const WORDS: Record<Lang, [Part, Part, Part]> = {
  en: [
    ["The table and the cards", "First things first: who plays, how do you *win*, and which card is *stronger*?"],
    ["The words", "You know the cards. Now the words every player uses: *trick*, *suit*, *lead* and *master*."],
    ["The match", "You know the words. Now the best part: the *mini games*, and a full round of each one."],
  ],
  es: [
    ["La mesa y las cartas", "Lo primero: ¿quién juega, cómo se *gana* y qué carta es *más fuerte*?"],
    ["Las palabras", "Ya conoces las cartas. Ahora las palabras que usa todo jugador: *baza*, *palo*, *salir* y *maestro*."],
    ["La partida", "Ya conoces las palabras. Ahora lo mejor: los *minijuegos*, y una mano completa de cada uno."],
  ],
  pt: [
    ["A mesa e as cartas", "Primeiro: quem joga, como se *vence* e qual carta é *mais forte*?"],
    ["As palavras", "Você já conhece as cartas. Agora as palavras que todo jogador usa: *vaza*, *naipe*, *sair* e *mestre*."],
    ["A partida", "Você já conhece as palavras. Agora a melhor parte: os *minijogos*, e uma mão completa de cada um."],
  ],
  fr: [
    ["La table et les cartes", "Pour commencer : qui joue, comment *gagner*, et quelle carte est la *plus forte* ?"],
    ["Les mots", "Tu connais les cartes. Voici les mots de tous les joueurs : *pli*, *couleur*, *entamer* et *maître*."],
    ["La partie", "Tu connais les mots. Place au meilleur : les *mini-jeux*, et une donne complète de chacun."],
  ],
  de: [
    ["Tisch und Karten", "Zuerst: Wer spielt, wie *gewinnt* man, und welche Karte ist *stärker*?"],
    ["Die Wörter", "Du kennst die Karten. Jetzt die Wörter, die alle benutzen: *Stich*, *Farbe*, *ausspielen* und *Meister*."],
    ["Die Partie", "Du kennst die Wörter. Jetzt das Beste: die *Minispiele*, und von jedem eine ganze Runde."],
  ],
  ar: [
    ["الطاولة والأوراق", "لنبدأ من البداية: من يلعب، وكيف *تفوز*، وأي ورقة *أقوى*؟"],
    ["الكلمات", "عرفت الأوراق. والآن الكلمات التي يستعملها كل لاعب: *الأكلة* و*اللون* و*البدء* و*السيّد*."],
    ["المباراة", "عرفت الكلمات. والآن أجمل جزء: *الألعاب الصغيرة*، وتوزيعة كاملة من كل واحدة."],
  ],
};

export const chapterWords = () => WORDS[lang()];

/** The part's number, as on its card. */
export const chapterNumber = (i: number) => (lang() === "ar" ? String(i + 1) : ["I", "II", "III"][i]);
