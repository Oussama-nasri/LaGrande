// The words of the basics: five scenes of the introduction, one new word each, and
// the word list in the rules. *Stars* mark what to show in bold.
import { lang, type Lang } from ".";

interface Scene {
  /** The new word. */
  word: string;
  say: string;
  note: string;
}

interface BasicsWords {
  table: Scene;
  /** `say` asks who won; the answer comes after the tap. */
  goal: Scene & { right: string; wrong: string };
  trick: Scene;
  mini: Scene;
  master: Scene;
  /** The word list: its heading, then [word, meaning]. */
  list: string;
  words: [string, string][];
}

const WORDS: Record<Lang, BasicsWords> = {
  en: {
    table: { word: "The players", say: "Four players share one table: you and three rivals.", note: "There are 32 cards, so everyone gets 8." },
    goal: { word: "The goal", say: "The last game is over. Who won? Tap the winner.", right: "Yes! Points are bad here: the *fewest* points win.", wrong: "Surprise! Points are bad here: the *fewest* points win.", note: "Points add up from the first game to the last." },
    trick: { word: "A trick", say: "Everyone plays one card. The strongest takes all four: that's a *trick*.", note: "8 cards each makes 8 tricks. Some of the cards you take cost points." },
    mini: { word: "A mini game", say: "A match is a row of *mini games*. Each has its own way to cost you points.", note: "Quick match: 4 mini games. Grand Match: 32." },
    master: { word: "The master", say: "The *master* picks the mini game, but the master's points count *double*.", note: "Everyone gets a turn at being master." },
    list: "Words to know",
    words: [
      ["Match", "4 mini games (Quick match) or 32 (Grand Match). The fewest points at the end win."],
      ["Mini game", "One hand of 8 cards each, with its own rule for what costs points. There are eight kinds."],
      ["Master", "Picks the mini game and plays first. The master's points count double."],
      ["Trick", "One card from each player. The strongest card of the first card's suit takes all four."],
      ["Suit", "♠ ♥ ♦ ♣. If you have the suit of the first card, you must play it."],
      ["Hand", "The cards you hold. Only you can see them."],
    ],
  },
  es: {
    table: { word: "Los jugadores", say: "Cuatro jugadores en una mesa: tú y tres rivales.", note: "Hay 32 cartas, así que a cada uno le tocan 8." },
    goal: { word: "El objetivo", say: "El último juego ha terminado. ¿Quién ganó? Toca a quien ganó.", right: "¡Sí! Aquí los puntos son malos: gana quien tiene *menos*.", wrong: "¡Sorpresa! Aquí los puntos son malos: gana quien tiene *menos*.", note: "Los puntos se suman desde el primer juego hasta el último." },
    trick: { word: "Una baza", say: "Cada uno juega una carta. La más fuerte se lleva las cuatro: eso es una *baza*.", note: "Con 8 cartas cada uno hay 8 bazas. Algunas cartas que te llevas cuestan puntos." },
    mini: { word: "Un minijuego", say: "Una partida es una serie de *minijuegos*. Cada uno te cuesta puntos a su manera.", note: "Partida rápida: 4 minijuegos. Gran Partida: 32." },
    master: { word: "El maestro", say: "El *maestro* elige el minijuego, pero sus puntos cuentan *doble*.", note: "A todos les toca ser maestro." },
    list: "Palabras clave",
    words: [
      ["Partida", "4 minijuegos (Partida rápida) o 32 (Gran Partida). Al final gana quien tiene menos puntos."],
      ["Minijuego", "Una mano de 8 cartas para cada uno, con su propia regla sobre lo que cuesta puntos. Hay ocho tipos."],
      ["Maestro", "Elige el minijuego y juega primero. Sus puntos cuentan doble."],
      ["Baza", "Una carta de cada jugador. La más fuerte del palo de la primera carta se lleva las cuatro."],
      ["Palo", "♠ ♥ ♦ ♣. Si tienes el palo de la primera carta, debes jugarlo."],
      ["Mano", "Las cartas que tienes. Solo tú las ves."],
    ],
  },
  pt: {
    table: { word: "Os jogadores", say: "Quatro jogadores na mesma mesa: você e três rivais.", note: "São 32 cartas, então cada um recebe 8." },
    goal: { word: "O objetivo", say: "O último jogo acabou. Quem venceu? Toque em quem venceu.", right: "Isso! Aqui pontos são ruins: vence quem tem *menos*.", wrong: "Surpresa! Aqui pontos são ruins: vence quem tem *menos*.", note: "Os pontos se somam do primeiro ao último jogo." },
    trick: { word: "Uma vaza", say: "Cada um joga uma carta. A mais forte leva as quatro: isso é uma *vaza*.", note: "Com 8 cartas cada, são 8 vazas. Algumas cartas que você leva custam pontos." },
    mini: { word: "Um minijogo", say: "Uma partida é uma série de *minijogos*. Cada um custa pontos do seu jeito.", note: "Partida rápida: 4 minijogos. Grande Partida: 32." },
    master: { word: "O mestre", say: "O *mestre* escolhe o minijogo, mas seus pontos contam em *dobro*.", note: "Todo mundo tem sua vez de ser mestre." },
    list: "Palavras para saber",
    words: [
      ["Partida", "4 minijogos (Partida rápida) ou 32 (Grande Partida). No fim, vence quem tem menos pontos."],
      ["Minijogo", "Uma mão de 8 cartas para cada um, com sua própria regra do que custa pontos. São oito tipos."],
      ["Mestre", "Escolhe o minijogo e joga primeiro. Seus pontos contam em dobro."],
      ["Vaza", "Uma carta de cada jogador. A mais forte do naipe da primeira carta leva as quatro."],
      ["Naipe", "♠ ♥ ♦ ♣. Se você tem o naipe da primeira carta, deve jogá-lo."],
      ["Mão", "As cartas que você tem. Só você as vê."],
    ],
  },
  fr: {
    table: { word: "Les joueurs", say: "Quatre joueurs à la même table : toi et trois rivaux.", note: "Il y a 32 cartes, donc 8 pour chacun." },
    goal: { word: "Le but", say: "Le dernier jeu est fini. Qui a gagné ? Touche le gagnant.", right: "Oui ! Ici, les points sont mauvais : le *plus petit* total gagne.", wrong: "Surprise ! Ici, les points sont mauvais : le *plus petit* total gagne.", note: "Les points s'additionnent du premier au dernier jeu." },
    trick: { word: "Un pli", say: "Chacun joue une carte. La plus forte ramasse les quatre : c'est un *pli*.", note: "8 cartes chacun, donc 8 plis. Certaines cartes ramassées coûtent des points." },
    mini: { word: "Un mini-jeu", say: "Une partie est une suite de *mini-jeux*. Chacun a sa façon de te coûter des points.", note: "Partie rapide : 4 mini-jeux. Grande Partie : 32." },
    master: { word: "Le maître", say: "Le *maître* choisit le mini-jeu, mais ses points comptent *double*.", note: "Chacun est maître à son tour." },
    list: "Les mots à connaître",
    words: [
      ["Partie", "4 mini-jeux (Partie rapide) ou 32 (Grande Partie). À la fin, le plus petit total gagne."],
      ["Mini-jeu", "Une main de 8 cartes chacun, avec sa propre règle sur ce qui coûte des points. Il y en a huit sortes."],
      ["Maître", "Il choisit le mini-jeu et joue en premier. Ses points comptent double."],
      ["Pli", "Une carte de chaque joueur. La plus forte de la couleur de la première carte ramasse les quatre."],
      ["Couleur", "♠ ♥ ♦ ♣. Si tu as la couleur de la première carte, tu dois en jouer une."],
      ["Main", "Les cartes que tu tiens. Personne d'autre ne les voit."],
    ],
  },
  de: {
    table: { word: "Die Spieler", say: "Vier Spieler an einem Tisch: du und drei Gegner.", note: "Es gibt 32 Karten, also bekommt jeder 8." },
    goal: { word: "Das Ziel", say: "Das letzte Spiel ist vorbei. Wer hat gewonnen? Tippe darauf.", right: "Genau! Punkte sind hier schlecht: Die *wenigsten* Punkte gewinnen.", wrong: "Überraschung! Punkte sind hier schlecht: Die *wenigsten* Punkte gewinnen.", note: "Die Punkte aller Spiele werden zusammengezählt." },
    trick: { word: "Ein Stich", say: "Jeder spielt eine Karte. Die stärkste nimmt alle vier: Das ist ein *Stich*.", note: "Jeder hat 8 Karten, also gibt es 8 Stiche. Manche Karten darin kosten Punkte." },
    mini: { word: "Ein Minispiel", say: "Eine Partie ist eine Reihe von *Minispielen*. Jedes kostet dich auf seine Art Punkte.", note: "Schnelle Partie: 4 Minispiele. Große Partie: 32." },
    master: { word: "Der Meister", say: "Der *Meister* wählt das Minispiel, aber seine Punkte zählen *doppelt*.", note: "Jeder ist einmal als Meister an der Reihe." },
    list: "Wichtige Wörter",
    words: [
      ["Partie", "4 Minispiele (Schnelle Partie) oder 32 (Große Partie). Am Ende gewinnen die wenigsten Punkte."],
      ["Minispiel", "Eine Runde mit 8 Karten für jeden und einer eigenen Regel, was Punkte kostet. Es gibt acht Arten."],
      ["Meister", "Wählt das Minispiel und spielt zuerst aus. Seine Punkte zählen doppelt."],
      ["Stich", "Eine Karte von jedem. Die stärkste in der Farbe der ersten Karte nimmt alle vier."],
      ["Farbe", "♠ ♥ ♦ ♣. Hast du die Farbe der ersten Karte, musst du sie spielen."],
      ["Hand", "Die Karten, die du hältst. Nur du siehst sie."],
    ],
  },
  ar: {
    table: { word: "اللاعبون", say: "أربعة لاعبين حول طاولة واحدة: أنت وثلاثة خصوم.", note: "في الرزمة 32 ورقة، فلكل لاعب 8." },
    goal: { word: "الهدف", say: "انتهت اللعبة الأخيرة. من الفائز؟ المس الفائز.", right: "نعم! النقاط سيئة هنا: يفوز صاحب *أقلّ* النقاط.", wrong: "مفاجأة! النقاط سيئة هنا: يفوز صاحب *أقلّ* النقاط.", note: "تُجمع النقاط من أول لعبة إلى آخر لعبة." },
    trick: { word: "الأكلة", say: "يلعب كل لاعب ورقة، والأقوى تأخذ الأربع: هذه هي *الأكلة*.", note: "لكل لاعب 8 أوراق، أي 8 أكلات. بعض الأوراق التي تأخذها تكلّف نقاطاً." },
    mini: { word: "اللعبة الصغيرة", say: "المباراة سلسلة من *الألعاب الصغيرة*، ولكل منها طريقتها في تكليفك النقاط.", note: "المباراة السريعة: 4 ألعاب صغيرة. المباراة الكبرى: 32." },
    master: { word: "السيّد", say: "*السيّد* يختار اللعبة الصغيرة، لكن نقاطه تُحتسب *مضاعفة*.", note: "يأتي دور كل لاعب ليكون السيّد." },
    list: "كلمات مهمة",
    words: [
      ["المباراة", "4 ألعاب صغيرة (المباراة السريعة) أو 32 (المباراة الكبرى). يفوز في النهاية صاحب أقلّ النقاط."],
      ["اللعبة الصغيرة", "توزيعة من 8 أوراق لكل لاعب، ولها قاعدتها الخاصة في ما يكلّف نقاطاً. وهي ثمانية أنواع."],
      ["السيّد", "يختار اللعبة الصغيرة ويلعب أولاً. نقاطه تُحتسب مضاعفة."],
      ["الأكلة", "ورقة من كل لاعب. أقوى ورقة من لون الورقة الأولى تأخذ الأربع."],
      ["اللون", "♠ ♥ ♦ ♣. إن كان لديك لون الورقة الأولى فعليك أن تلعبه."],
      ["اليد", "الأوراق التي تحملها. أنت وحدك تراها."],
    ],
  },
};

export const basicsWords = (): BasicsWords => WORDS[lang()];
