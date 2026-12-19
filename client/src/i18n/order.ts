// The story that makes the order of the cards stick: three numbers, a family of
// three, a 10 that jumps over them all, and the ace. *Stars* mark bold words.
// Nobody "beats" anybody inside the family: they stand above each other.
import { lang, type Lang } from ".";

interface OrderWords {
  son: string;
  mother: string;
  father: string;
  /** Numbers, family, 10, ace: [title, what is said, small note]. */
  steps: [string, string, string][];
  sortTitle: string;
  sort: string;
  again: string;
  sorted: string;
  perfect: string;
  /** Said after a mistake: the piece of the story that answers it. */
  why: { numbers: string; family: string; above: string; ten: string; ace: string };
}

const WORDS: Record<Lang, OrderWords> = {
  en: {
    son: "son", mother: "mother", father: "father",
    steps: [
      ["The numbers", "7, 8, 9: the bigger the number, the stronger the card.", "This deck starts at 7."],
      ["The family", "Above them stands a *family*: J is the son, Q his mother, K his father.", "Each one is stronger than the one before."],
      ["The 10", "The *10* belongs next to the 9. But look: it jumps over the *whole family*!", "So the 10 is stronger than the King."],
      ["The ace", "The *ace* has a single heart, but it's *number one*. Nobody is stronger.", "3 numbers, 3 in the family, then the 10 and the ace."],
    ],
    sortTitle: "Your turn", sort: "Tap the cards from weakest to strongest.", again: "Show me again",
    sorted: "That's all eight, in order!", perfect: "Perfect! Not a single mistake.",
    why: { numbers: "The numbers come first, from small to big.", family: "The family goes son, mother, father.", above: "The whole family stands above the 9.", ten: "Remember: the 10 jumps over the whole family.", ace: "The ace is number one: nobody stands above it." },
  },
  es: {
    son: "hijo", mother: "madre", father: "padre",
    steps: [
      ["Los números", "7, 8, 9: cuanto mayor es el número, más fuerte es la carta.", "Esta baraja empieza en el 7."],
      ["La familia", "Por encima hay una *familia*: J es el hijo, Q la madre y K el padre.", "Cada uno es más fuerte que el anterior."],
      ["El 10", "El *10* debería ir junto al 9. Pero mira: ¡salta por encima de *toda la familia*!", "Por eso el 10 es más fuerte que el Rey."],
      ["El as", "El *as* tiene un solo corazón, pero es el *número uno*. Nadie es más fuerte.", "3 números, 3 de la familia, y luego el 10 y el as."],
    ],
    sortTitle: "Te toca", sort: "Toca las cartas de la más débil a la más fuerte.", again: "Enséñamelo otra vez",
    sorted: "¡Las ocho, en orden!", perfect: "¡Perfecto! Ni un solo error.",
    why: { numbers: "Primero van los números, de menor a mayor.", family: "La familia va así: hijo, madre, padre.", above: "Toda la familia está por encima del 9.", ten: "Recuerda: el 10 salta por encima de toda la familia.", ace: "El as es el número uno: no hay nadie por encima." },
  },
  pt: {
    son: "filho", mother: "mãe", father: "pai",
    steps: [
      ["Os números", "7, 8, 9: quanto maior o número, mais forte a carta.", "Este baralho começa no 7."],
      ["A família", "Acima deles há uma *família*: J é o filho, Q a mãe e K o pai.", "Cada um é mais forte que o anterior."],
      ["O 10", "O *10* deveria ficar ao lado do 9. Mas olhe: ele pula por cima da *família inteira*!", "Por isso o 10 é mais forte que o Rei."],
      ["O ás", "O *ás* tem um só coração, mas é o *número um*. Ninguém é mais forte.", "3 números, 3 da família, depois o 10 e o ás."],
    ],
    sortTitle: "Sua vez", sort: "Toque nas cartas da mais fraca à mais forte.", again: "Mostrar de novo",
    sorted: "As oito, em ordem!", perfect: "Perfeito! Nenhum erro.",
    why: { numbers: "Primeiro vêm os números, do menor ao maior.", family: "A família é assim: filho, mãe, pai.", above: "A família inteira fica acima do 9.", ten: "Lembre: o 10 pula por cima da família inteira.", ace: "O ás é o número um: ninguém fica acima dele." },
  },
  fr: {
    son: "fils", mother: "mère", father: "père",
    steps: [
      ["Les nombres", "7, 8, 9 : plus le nombre est grand, plus la carte est forte.", "Ce jeu de cartes commence au 7."],
      ["La famille", "Au-dessus, il y a une *famille* : J est le fils, Q la mère et K le père.", "Chacun est plus fort que le précédent."],
      ["Le 10", "Le *10* devrait être à côté du 9. Mais regarde : il saute par-dessus *toute la famille* !", "Le 10 est donc plus fort que le Roi."],
      ["L'as", "L'*as* n'a qu'un seul cœur, mais c'est le *numéro un*. Personne n'est plus fort.", "3 nombres, 3 de la famille, puis le 10 et l'as."],
    ],
    sortTitle: "À toi", sort: "Touche les cartes de la plus faible à la plus forte.", again: "Montre-moi encore",
    sorted: "Les huit, dans l'ordre !", perfect: "Parfait ! Pas une seule erreur.",
    why: { numbers: "D'abord les nombres, du plus petit au plus grand.", family: "La famille, c'est : fils, mère, père.", above: "Toute la famille est au-dessus du 9.", ten: "Souviens-toi : le 10 saute par-dessus toute la famille.", ace: "L'as est le numéro un : personne n'est au-dessus." },
  },
  de: {
    son: "Sohn", mother: "Mutter", father: "Vater",
    steps: [
      ["Die Zahlen", "7, 8, 9: Je größer die Zahl, desto stärker die Karte.", "Dieses Kartenspiel beginnt bei der 7."],
      ["Die Familie", "Darüber steht eine *Familie*: J ist der Sohn, Q die Mutter und K der Vater.", "Jeder ist stärker als der davor."],
      ["Die 10", "Die *10* gehört neben die 9. Aber schau: Sie springt über die *ganze Familie*!", "Darum ist die 10 stärker als der König."],
      ["Das Ass", "Das *Ass* hat nur ein Herz, ist aber die *Nummer eins*. Niemand ist stärker.", "3 Zahlen, 3 in der Familie, dann die 10 und das Ass."],
    ],
    sortTitle: "Du bist dran", sort: "Tippe die Karten an, von schwach bis stark.", again: "Noch mal zeigen",
    sorted: "Alle acht in der richtigen Reihenfolge!", perfect: "Perfekt! Kein einziger Fehler.",
    why: { numbers: "Zuerst kommen die Zahlen, von klein nach groß.", family: "Die Familie: Sohn, Mutter, Vater.", above: "Die ganze Familie steht über der 9.", ten: "Denk daran: Die 10 springt über die ganze Familie.", ace: "Das Ass ist die Nummer eins: Niemand steht darüber." },
  },
  ar: {
    son: "الابن", mother: "الأم", father: "الأب",
    steps: [
      ["الأرقام", "7 ثم 8 ثم 9: كلما كبر الرقم زادت قوة الورقة.", "تبدأ هذه الرزمة من الرقم 7."],
      ["العائلة", "فوقها *عائلة*: الابن J، ثم الأم Q، ثم الأب K.", "كل واحد أقوى ممّن قبله."],
      ["العشرة", "مكان *العشرة* بجانب التسعة. لكن انظر: إنها تقفز فوق *العائلة كلها*!", "لذلك العشرة أقوى من الملك."],
      ["الآس", "في *الآس* قلب واحد فقط، لكنه *رقم واحد*. لا أحد أقوى منه.", "3 أرقام، ثم 3 من العائلة، ثم العشرة والآس."],
    ],
    sortTitle: "دورك", sort: "المس الأوراق من الأضعف إلى الأقوى.", again: "أرني مرة أخرى",
    sorted: "الأوراق الثماني مرتّبة!", perfect: "ممتاز! بلا أي خطأ.",
    why: { numbers: "الأرقام أولاً، من الأصغر إلى الأكبر.", family: "ترتيب العائلة: الابن ثم الأم ثم الأب.", above: "العائلة كلها فوق التسعة.", ten: "تذكّر: العشرة تقفز فوق العائلة كلها.", ace: "الآس رقم واحد: لا أحد فوقه." },
  },
};

export const orderWords = (): OrderWords => WORDS[lang()];
