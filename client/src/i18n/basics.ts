// The words of the basics: five scenes of the introduction, one new word each, and
// the word list in the rules. *Stars* mark bold words, ~waves~ what hurts and
// ^hats^ what pays (see Rich.tsx).
import type { Contract } from "../engine/protocol";
import { lang, type Lang } from ".";

interface Scene {
  /** The new word. */
  word: string;
  say: string;
  note: string;
}

interface Stakes extends Scene {
  labels: Record<Outcome, string>;
  /** What happens, told for each outcome. */
  lines: Record<Outcome, string>;
  /** After a game's "+60": for what. */
  punish: Record<Contract, string>;
  /** After "0": how. Two games pay more than that. */
  dodge: string;
  pays: Partial<Record<Contract, string>>;
}
type Outcome = "punish" | "safe" | "risk" | "reward";

interface BasicsWords {
  table: Scene;
  /** `say` asks who won; the answer comes after the tap. */
  goal: Scene & { right: string; wrong: string };
  trick: Scene;
  /** Both ask something; {who} is a rival's name. */
  follow: Scene & { right: string; wrong: string };
  lead: Scene & { right: string; wrong: string };
  mini: Scene;
  master: Scene;
  stakes: Stakes;
  /** The word list: its heading, then [word, meaning]. */
  list: string;
  words: [string, string][];
}

const WORDS: Record<Lang, BasicsWords> = {
  en: {
    table: { word: "The players", say: "Four players share one table: you and three rivals.", note: "There are 32 cards, so everyone gets 8." },
    goal: { word: "The goal", say: "The last game is over. Who won? Tap the winner.", right: "Yes! Points are bad here: the *fewest* points win.", wrong: "Surprise! Points are bad here: the *fewest* points win.", note: "Points add up from the first game to the last." },
    trick: { word: "A trick", say: "Everyone plays one card. The strongest takes all four: that's a *trick*.", note: "8 cards each makes 8 tricks. Some of the cards you take ~cost~ points." },
    mini: { word: "A mini game", say: "A match is a row of *mini games*. Each has its own way to ~cost~ you points.", note: "Quick match: 4 mini games. Grand Match: 32." },
    master: { word: "The master", say: "Each deal has a *master*, who chooses the game and plays the first card. The ~risk~: the master's points count *double*.", note: "Everyone gets a turn at being master." },
    follow: { word: "Follow suit", say: "{who} starts with a ♠. If you have a ♠, you *must* play one. Tap the card you may play.", right: "Yes! The J♠ follows the *suit*. With no ♠ at all, any card would do.", wrong: "You have a ♠, so you must play it: the J♠.", note: "The first card of a trick sets its *suit*. Everyone follows it if they can." },
    lead: { word: "Lead", say: "{who} took this trick. Who plays first in the next one? Tap them.", right: "Right! Whoever takes a trick *leads* the next one: they play its first card.", wrong: "Not quite: whoever took the trick leads the next one. Here, {who}.", note: "Taking a trick isn't only bad: it lets you choose the next suit." },
    stakes: {
      word: "The stakes", say: "Play badly and you're ~punished~. Play well and you can be ^rewarded^.", note: "The biggest reward: take all 32 cards in La Grande.",
      labels: { punish: "Punishment", safe: "Safe", risk: "Double risk", reward: "Reward" },
      lines: {
        punish: "You take the King of Hearts. Your ~punishment~: 60 points on your total.",
        safe: "Somebody else takes the King. They are punished, and you pay nothing.",
        risk: "You are the master and you take the King. The ~risk~ was double, so it's 120 points.",
        reward: "You play all your cards first in Jack's Ladder. Your ^reward^: 100 points come off your total.",
      },
      punish: { diamond_rush: "for each diamond you take", kill_the_king: "for the King of Hearts", cursed_eight: "for the 8 of Clubs", last_call: "for the last trick", ladies_night: "for each queen you take", greedy_hands: "for each trick you take", la_grande: "All six punishments at once", jacks_ladder: "Nobody is punished here" },
      dodge: "points if you dodge",
      pays: { la_grande: "if you take all 32 cards", jacks_ladder: "if you finish first, −50 if second" },
    },
    list: "Words to know",
    words: [
      ["Match", "4 mini games (Quick match) or 32 (Grand Match). The fewest points at the end win."],
      ["Mini game", "One hand of 8 cards each, with its own rule for what costs points. There are eight kinds."],
      ["Punishment", "Points added to your total. Each mini game punishes something else."],
      ["Reward", "Points taken off your total. Only La Grande (all 32 cards) and Jack's Ladder (first two to finish) give one."],
      ["Master", "Picks the mini game and plays first. The master's points count double."],
      ["Trick", "One card from each player. The strongest card of the first card's suit takes all four."],
      ["Suit", "♠ ♥ ♦ ♣. If you have the suit of the first card, you must play it."],
      ["Hand", "The cards you hold. Only you can see them."],
    ],
  },
  es: {
    table: { word: "Los jugadores", say: "Cuatro jugadores en una mesa: tú y tres rivales.", note: "Hay 32 cartas, así que a cada uno le tocan 8." },
    goal: { word: "El objetivo", say: "El último juego ha terminado. ¿Quién ganó? Toca a quien ganó.", right: "¡Sí! Aquí los puntos son malos: gana quien tiene *menos*.", wrong: "¡Sorpresa! Aquí los puntos son malos: gana quien tiene *menos*.", note: "Los puntos se suman desde el primer juego hasta el último." },
    trick: { word: "Una baza", say: "Cada uno juega una carta. La más fuerte se lleva las cuatro: eso es una *baza*.", note: "Con 8 cartas cada uno hay 8 bazas. Algunas cartas que te llevas ~cuestan~ puntos." },
    mini: { word: "Un minijuego", say: "Una partida es una serie de *minijuegos*. Cada uno te ~cuesta~ puntos a su manera.", note: "Partida rápida: 4 minijuegos. Gran Partida: 32." },
    master: { word: "El maestro", say: "Cada mano tiene un *maestro*, que elige el juego y juega la primera carta. El ~riesgo~: sus puntos cuentan *doble*.", note: "A todos les toca ser maestro." },
    follow: { word: "Seguir el palo", say: "{who} sale con un ♠. Si tienes ♠, *debes* jugar uno. Toca la carta que puedes jugar.", right: "¡Sí! La J♠ sigue el *palo*. Sin ningún ♠, valdría cualquier carta.", wrong: "Tienes un ♠, así que debes jugarlo: la J♠.", note: "La primera carta de una baza marca su *palo*. Todos lo siguen si pueden." },
    lead: { word: "Salir", say: "{who} se llevó esta baza. ¿Quién juega primero en la siguiente? Toca a quien sea.", right: "¡Eso es! Quien se lleva una baza *sale* en la siguiente: juega su primera carta.", wrong: "No exactamente: quien se llevó la baza sale en la siguiente. Aquí, {who}.", note: "Llevarse una baza no es solo malo: te deja elegir el palo siguiente." },
    stakes: {
      word: "Lo que está en juego", say: "Si juegas mal, hay ~castigo~. Si juegas bien, puede haber ^premio^.", note: "El mayor premio: llevarte las 32 cartas en La Grande.",
      labels: { punish: "Castigo", safe: "A salvo", risk: "Riesgo doble", reward: "Premio" },
      lines: {
        punish: "Te llevas el Rey de corazones. Tu ~castigo~: 60 puntos más en tu total.",
        safe: "Otro se lleva el Rey. El castigo es suyo y tú no pagas nada.",
        risk: "Eres maestro y te llevas el Rey. El ~riesgo~ era doble: son 120 puntos.",
        reward: "Juegas todas tus cartas antes que nadie en La Escalera de Jotas. Tu ^premio^: 100 puntos menos en tu total.",
      },
      punish: { diamond_rush: "por cada diamante que te llevas", kill_the_king: "por el Rey de corazones", cursed_eight: "por el 8 de tréboles", last_call: "por la última baza", ladies_night: "por cada dama que te llevas", greedy_hands: "por cada baza que te llevas", la_grande: "Los seis castigos a la vez", jacks_ladder: "Aquí no hay castigo" },
      dodge: "puntos si lo esquivas",
      pays: { la_grande: "si te llevas las 32 cartas", jacks_ladder: "si terminas primero, −50 si segundo" },
    },
    list: "Palabras clave",
    words: [
      ["Partida", "4 minijuegos (Partida rápida) o 32 (Gran Partida). Al final gana quien tiene menos puntos."],
      ["Minijuego", "Una mano de 8 cartas para cada uno, con su propia regla sobre lo que cuesta puntos. Hay ocho tipos."],
      ["Castigo", "Puntos que se suman a tu total. Cada minijuego castiga algo distinto."],
      ["Premio", "Puntos que se restan de tu total. Solo los dan La Grande (las 32 cartas) y La Escalera de Jotas (los dos primeros en terminar)."],
      ["Maestro", "Elige el minijuego y juega primero. Sus puntos cuentan doble."],
      ["Baza", "Una carta de cada jugador. La más fuerte del palo de la primera carta se lleva las cuatro."],
      ["Palo", "♠ ♥ ♦ ♣. Si tienes el palo de la primera carta, debes jugarlo."],
      ["Mano", "Las cartas que tienes. Solo tú las ves."],
    ],
  },
  pt: {
    table: { word: "Os jogadores", say: "Quatro jogadores na mesma mesa: você e três rivais.", note: "São 32 cartas, então cada um recebe 8." },
    goal: { word: "O objetivo", say: "O último jogo acabou. Quem venceu? Toque em quem venceu.", right: "Isso! Aqui pontos são ruins: vence quem tem *menos*.", wrong: "Surpresa! Aqui pontos são ruins: vence quem tem *menos*.", note: "Os pontos se somam do primeiro ao último jogo." },
    trick: { word: "Uma vaza", say: "Cada um joga uma carta. A mais forte leva as quatro: isso é uma *vaza*.", note: "Com 8 cartas cada, são 8 vazas. Algumas cartas que você leva ~custam~ pontos." },
    mini: { word: "Um minijogo", say: "Uma partida é uma série de *minijogos*. Cada um ~custa~ pontos do seu jeito.", note: "Partida rápida: 4 minijogos. Grande Partida: 32." },
    master: { word: "O mestre", say: "Cada mão tem um *mestre*, que escolhe o jogo e joga a primeira carta. O ~risco~: seus pontos contam em *dobro*.", note: "Todo mundo tem sua vez de ser mestre." },
    follow: { word: "Seguir o naipe", say: "{who} sai com um ♠. Se você tem ♠, *deve* jogar um. Toque na carta que pode jogar.", right: "Isso! O J♠ segue o *naipe*. Sem nenhum ♠, qualquer carta serviria.", wrong: "Você tem um ♠, então precisa jogá-lo: o J♠.", note: "A primeira carta de uma vaza define o *naipe*. Todos o seguem se puderem." },
    lead: { word: "Sair", say: "{who} levou esta vaza. Quem joga primeiro na próxima? Toque no jogador.", right: "Isso! Quem leva uma vaza *sai* na próxima: joga a primeira carta.", wrong: "Não é bem assim: quem levou a vaza sai na próxima. Aqui, {who}.", note: "Levar uma vaza não é só ruim: você escolhe o próximo naipe." },
    stakes: {
      word: "O que está em jogo", say: "Se jogar mal, vem o ~castigo~. Se jogar bem, pode vir o ^prêmio^.", note: "O maior prêmio: levar as 32 cartas em La Grande.",
      labels: { punish: "Castigo", safe: "A salvo", risk: "Risco dobrado", reward: "Prêmio" },
      lines: {
        punish: "Você leva o Rei de copas. Seu ~castigo~: 60 pontos a mais no seu total.",
        safe: "Outra pessoa leva o Rei. O castigo é dela, e você não paga nada.",
        risk: "Você é o mestre e leva o Rei. O ~risco~ era dobrado: são 120 pontos.",
        reward: "Você joga todas as suas cartas primeiro na Escada dos Valetes. Seu ^prêmio^: 100 pontos a menos no seu total.",
      },
      punish: { diamond_rush: "por cada carta de ouros que levar", kill_the_king: "pelo Rei de copas", cursed_eight: "pelo 8 de paus", last_call: "pela última vaza", ladies_night: "por cada dama que levar", greedy_hands: "por cada vaza que levar", la_grande: "Os seis castigos de uma vez", jacks_ladder: "Aqui não há castigo" },
      dodge: "pontos se você escapar",
      pays: { la_grande: "se levar as 32 cartas", jacks_ladder: "se terminar primeiro, −50 se segundo" },
    },
    list: "Palavras para saber",
    words: [
      ["Partida", "4 minijogos (Partida rápida) ou 32 (Grande Partida). No fim, vence quem tem menos pontos."],
      ["Minijogo", "Uma mão de 8 cartas para cada um, com sua própria regra do que custa pontos. São oito tipos."],
      ["Castigo", "Pontos somados ao seu total. Cada minijogo castiga uma coisa diferente."],
      ["Prêmio", "Pontos tirados do seu total. Só La Grande (as 32 cartas) e A Escada dos Valetes (os dois primeiros a terminar) dão um."],
      ["Mestre", "Escolhe o minijogo e joga primeiro. Seus pontos contam em dobro."],
      ["Vaza", "Uma carta de cada jogador. A mais forte do naipe da primeira carta leva as quatro."],
      ["Naipe", "♠ ♥ ♦ ♣. Se você tem o naipe da primeira carta, deve jogá-lo."],
      ["Mão", "As cartas que você tem. Só você as vê."],
    ],
  },
  fr: {
    table: { word: "Les joueurs", say: "Quatre joueurs à la même table : toi et trois rivaux.", note: "Il y a 32 cartes, donc 8 pour chacun." },
    goal: { word: "Le but", say: "Le dernier jeu est fini. Qui a gagné ? Touche le gagnant.", right: "Oui ! Ici, les points sont mauvais : le *plus petit* total gagne.", wrong: "Surprise ! Ici, les points sont mauvais : le *plus petit* total gagne.", note: "Les points s'additionnent du premier au dernier jeu." },
    trick: { word: "Un pli", say: "Chacun joue une carte. La plus forte ramasse les quatre : c'est un *pli*.", note: "8 cartes chacun, donc 8 plis. Certaines cartes ramassées ~coûtent~ des points." },
    mini: { word: "Un mini-jeu", say: "Une partie est une suite de *mini-jeux*. Chacun a sa façon de te ~coûter~ des points.", note: "Partie rapide : 4 mini-jeux. Grande Partie : 32." },
    master: { word: "Le maître", say: "Chaque donne a un *maître*, qui choisit le jeu et joue la première carte. Le ~risque~ : ses points comptent *double*.", note: "Chacun est maître à son tour." },
    follow: { word: "Fournir", say: "{who} entame à ♠. Si tu as du ♠, tu *dois* en jouer. Touche la carte que tu peux jouer.", right: "Oui ! Le J♠ suit la *couleur*. Sans aucun ♠, n'importe quelle carte irait.", wrong: "Tu as du ♠, donc tu dois en jouer : le J♠.", note: "La première carte d'un pli fixe sa *couleur*. Chacun la suit s'il le peut." },
    lead: { word: "Entamer", say: "{who} a ramassé ce pli. Qui joue en premier au suivant ? Touche le bon joueur.", right: "Exact ! Qui ramasse un pli *entame* le suivant : il en joue la première carte.", wrong: "Pas tout à fait : qui a ramassé le pli entame le suivant. Ici, {who}.", note: "Ramasser un pli n'a pas que des défauts : tu choisis la couleur suivante." },
    stakes: {
      word: "Les enjeux", say: "Joue mal : ~punition~. Joue bien : peut-être une ^récompense^.", note: "La plus grande récompense : ramasser les 32 cartes à La Grande.",
      labels: { punish: "Punition", safe: "À l'abri", risk: "Risque double", reward: "Récompense" },
      lines: {
        punish: "Tu ramasses le Roi de cœur. Ta ~punition~ : 60 points de plus sur ton total.",
        safe: "Quelqu'un d'autre ramasse le Roi. La punition est pour lui, et toi, tu ne paies rien.",
        risk: "Tu es le maître et tu ramasses le Roi. Le ~risque~ était double : 120 points.",
        reward: "Tu poses toutes tes cartes en premier à L'Échelle des Valets. Ta ^récompense^ : 100 points de moins sur ton total.",
      },
      punish: { diamond_rush: "par carreau ramassé", kill_the_king: "pour le Roi de cœur", cursed_eight: "pour le 8 de trèfle", last_call: "pour le dernier pli", ladies_night: "par dame ramassée", greedy_hands: "par pli ramassé", la_grande: "Les six punitions à la fois", jacks_ladder: "Ici, pas de punition" },
      dodge: "point si tu l'évites",
      pays: { la_grande: "si tu ramasses les 32 cartes", jacks_ladder: "si tu finis premier, −50 si deuxième" },
    },
    list: "Les mots à connaître",
    words: [
      ["Partie", "4 mini-jeux (Partie rapide) ou 32 (Grande Partie). À la fin, le plus petit total gagne."],
      ["Mini-jeu", "Une main de 8 cartes chacun, avec sa propre règle sur ce qui coûte des points. Il y en a huit sortes."],
      ["Punition", "Des points ajoutés à ton total. Chaque mini-jeu punit autre chose."],
      ["Récompense", "Des points retirés de ton total. Seuls La Grande (les 32 cartes) et L'Échelle des Valets (les deux premiers à finir) en donnent."],
      ["Maître", "Il choisit le mini-jeu et joue en premier. Ses points comptent double."],
      ["Pli", "Une carte de chaque joueur. La plus forte de la couleur de la première carte ramasse les quatre."],
      ["Couleur", "♠ ♥ ♦ ♣. Si tu as la couleur de la première carte, tu dois en jouer une."],
      ["Main", "Les cartes que tu tiens. Personne d'autre ne les voit."],
    ],
  },
  de: {
    table: { word: "Die Spieler", say: "Vier Spieler an einem Tisch: du und drei Gegner.", note: "Es gibt 32 Karten, also bekommt jeder 8." },
    goal: { word: "Das Ziel", say: "Das letzte Spiel ist vorbei. Wer hat gewonnen? Tippe darauf.", right: "Genau! Punkte sind hier schlecht: Die *wenigsten* Punkte gewinnen.", wrong: "Überraschung! Punkte sind hier schlecht: Die *wenigsten* Punkte gewinnen.", note: "Die Punkte aller Spiele werden zusammengezählt." },
    trick: { word: "Ein Stich", say: "Jeder spielt eine Karte. Die stärkste nimmt alle vier: Das ist ein *Stich*.", note: "Jeder hat 8 Karten, also gibt es 8 Stiche. Manche Karten darin ~kosten~ Punkte." },
    mini: { word: "Ein Minispiel", say: "Eine Partie ist eine Reihe von *Minispielen*. Jedes ~kostet~ dich auf seine Art Punkte.", note: "Schnelle Partie: 4 Minispiele. Große Partie: 32." },
    master: { word: "Der Meister", say: "Jede Runde hat einen *Meister*, der das Spiel wählt und die erste Karte spielt. Das ~Risiko~: Seine Punkte zählen *doppelt*.", note: "Jeder ist einmal Meister." },
    follow: { word: "Farbe bedienen", say: "{who} spielt ♠ aus. Hast du ♠, *musst* du eine spielen. Tippe die Karte an, die du spielen darfst.", right: "Ja! Der J♠ bedient die *Farbe*. Ganz ohne ♠ ginge jede Karte.", wrong: "Du hast ein ♠, also musst du es spielen: den J♠.", note: "Die erste Karte eines Stichs bestimmt die *Farbe*. Alle bedienen sie, wenn sie können." },
    lead: { word: "Ausspielen", say: "{who} hat diesen Stich genommen. Wer spielt im nächsten zuerst? Tippe auf den Platz.", right: "Richtig! Wer einen Stich nimmt, darf den nächsten *ausspielen*, also seine erste Karte legen.", wrong: "Nicht ganz: Wer den Stich genommen hat, spielt den nächsten aus. Hier {who}.", note: "Einen Stich zu nehmen ist nicht nur schlecht: Du bestimmst die nächste Farbe." },
    stakes: {
      word: "Was auf dem Spiel steht", say: "Spielst du schlecht, gibt es eine ~Strafe~. Spielst du gut, winkt eine ^Belohnung^.", note: "Die größte Belohnung: alle 32 Karten in La Grande nehmen.",
      labels: { punish: "Strafe", safe: "Sicher", risk: "Doppeltes Risiko", reward: "Belohnung" },
      lines: {
        punish: "Du nimmst den Herz-König. Deine ~Strafe~: 60 Punkte mehr auf deinem Konto.",
        safe: "Jemand anders nimmt den König und bekommt die Strafe. Du zahlst nichts.",
        risk: "Du bist der Meister und nimmst den König. Das ~Risiko~ war doppelt: 120 Punkte.",
        reward: "Du spielst in der Bubenleiter als Erstes alle Karten aus. Deine ^Belohnung^: 100 Punkte weniger auf deinem Konto.",
      },
      punish: { diamond_rush: "für jede Karo-Karte", kill_the_king: "für den Herz-König", cursed_eight: "für die Kreuz-8", last_call: "für den letzten Stich", ladies_night: "für jede Dame", greedy_hands: "für jeden Stich", la_grande: "Alle sechs Strafen auf einmal", jacks_ladder: "Hier gibt es keine Strafe" },
      dodge: "Punkte, wenn du ausweichst",
      pays: { la_grande: "wenn du alle 32 Karten nimmst", jacks_ladder: "als Erster fertig, −50 als Zweiter" },
    },
    list: "Wichtige Wörter",
    words: [
      ["Partie", "4 Minispiele (Schnelle Partie) oder 32 (Große Partie). Am Ende gewinnen die wenigsten Punkte."],
      ["Minispiel", "Eine Runde mit 8 Karten für jeden und einer eigenen Regel, was Punkte kostet. Es gibt acht Arten."],
      ["Strafe", "Punkte, die zu deinem Konto dazukommen. Jedes Minispiel bestraft etwas anderes."],
      ["Belohnung", "Punkte, die von deinem Konto abgehen. Nur La Grande (alle 32 Karten) und Die Bubenleiter (die ersten zwei) geben eine."],
      ["Meister", "Wählt das Minispiel und spielt zuerst aus. Seine Punkte zählen doppelt."],
      ["Stich", "Eine Karte von jedem. Die stärkste in der Farbe der ersten Karte nimmt alle vier."],
      ["Farbe", "♠ ♥ ♦ ♣. Hast du die Farbe der ersten Karte, musst du sie spielen."],
      ["Hand", "Die Karten, die du hältst. Nur du siehst sie."],
    ],
  },
  ar: {
    table: { word: "اللاعبون", say: "أربعة لاعبين حول طاولة واحدة: أنت وثلاثة خصوم.", note: "في الرزمة 32 ورقة، فلكل لاعب 8." },
    goal: { word: "الهدف", say: "انتهت اللعبة الأخيرة. من الفائز؟ المس الفائز.", right: "نعم! النقاط سيئة هنا: يفوز صاحب *أقلّ* النقاط.", wrong: "مفاجأة! النقاط سيئة هنا: يفوز صاحب *أقلّ* النقاط.", note: "تُجمع النقاط من أول لعبة إلى آخر لعبة." },
    trick: { word: "الأكلة", say: "يلعب كل لاعب ورقة، والأقوى تأخذ الأربع: هذه هي *الأكلة*.", note: "لكل لاعب 8 أوراق، أي 8 أكلات. بعض الأوراق التي تأخذها ~تكلّف~ نقاطاً." },
    mini: { word: "اللعبة الصغيرة", say: "المباراة سلسلة من *الألعاب الصغيرة*، ولكل منها طريقتها في ~تكليفك~ النقاط.", note: "المباراة السريعة: 4 ألعاب صغيرة. المباراة الكبرى: 32." },
    master: { word: "السيّد", say: "لكل توزيعة *سيّد* يختار اللعبة ويلعب الورقة الأولى. ~الخطر~: نقاطه تُحتسب *مضاعفة*.", note: "يأتي دور كل لاعب ليكون السيّد." },
    follow: { word: "اتّباع اللون", say: "بدأ {who} بورقة ♠. إن كان معك ♠ *فعليك* أن تلعبه. اضغط الورقة التي يحق لك لعبها.", right: "نعم! J♠ تتبع *اللون*. لو لم يكن معك أي ♠ لجازت أي ورقة.", wrong: "معك ♠، فعليك أن تلعبه: J♠.", note: "الورقة الأولى في الأكلة تحدد *لونها*. والجميع يتبعه إن استطاع." },
    lead: { word: "البدء", say: "أخذ {who} هذه الأكلة. من يلعب أولاً في الأكلة التالية؟ اضغط عليه.", right: "صحيح! من يأخذ أكلة *يبدأ* التالية: يلعب ورقتها الأولى.", wrong: "ليس تماماً: من أخذ الأكلة يبدأ التالية. هنا {who}.", note: "أخذ الأكلة ليس سيئاً دائماً: يتيح لك اختيار اللون التالي." },
    stakes: {
      word: "العقوبة والمكافأة", say: "إن أسأت اللعب فهناك ~عقوبة~، وإن أحسنته فقد تنال ^مكافأة^.", note: "أكبر مكافأة: أن تأخذ الأوراق الـ32 كلها في لا غراند.",
      labels: { punish: "عقوبة", safe: "نجاة", risk: "خطر مضاعف", reward: "مكافأة" },
      lines: {
        punish: "أخذت ملك الكوبة. ~عقوبتك~: تُضاف 60 نقطة إلى مجموعك.",
        safe: "أخذ لاعب آخر الملك. العقوبة له، وأنت لا تدفع شيئاً.",
        risk: "أنت السيّد وأخذت الملك. كان ~الخطر~ مضاعفاً: 120 نقطة.",
        reward: "لعبت كل أوراقك قبل الجميع في سلّم الأولاد. ^مكافأتك^: تُخصم 100 نقطة من مجموعك.",
      },
      punish: { diamond_rush: "عن كل ورقة ديناري تأخذها", kill_the_king: "عن ملك الكوبة", cursed_eight: "عن ثمانية السباتي", last_call: "عن الأكلة الأخيرة", ladies_night: "عن كل بنت تأخذها", greedy_hands: "عن كل أكلة تأخذها", la_grande: "العقوبات الست كلها معاً", jacks_ladder: "لا عقوبة هنا" },
      dodge: "نقطة إن تفاديتها",
      pays: { la_grande: "إن أخذت الأوراق الـ32 كلها", jacks_ladder: "إن أنهيت أولاً، و−50 إن كنت الثاني" },
    },
    list: "كلمات مهمة",
    words: [
      ["المباراة", "4 ألعاب صغيرة (المباراة السريعة) أو 32 (المباراة الكبرى). يفوز في النهاية صاحب أقلّ النقاط."],
      ["اللعبة الصغيرة", "توزيعة من 8 أوراق لكل لاعب، ولها قاعدتها الخاصة في ما يكلّف نقاطاً. وهي ثمانية أنواع."],
      ["العقوبة", "نقاط تُضاف إلى مجموعك. كل لعبة صغيرة تعاقب على شيء مختلف."],
      ["المكافأة", "نقاط تُخصم من مجموعك. لا تمنحها إلا لا غراند (الأوراق الـ32 كلها) وسلّم الأولاد (أول لاعبَين ينهيان)."],
      ["السيّد", "يختار اللعبة الصغيرة ويلعب أولاً. نقاطه تُحتسب مضاعفة."],
      ["الأكلة", "ورقة من كل لاعب. أقوى ورقة من لون الورقة الأولى تأخذ الأربع."],
      ["اللون", "♠ ♥ ♦ ♣. إن كان لديك لون الورقة الأولى فعليك أن تلعبه."],
      ["اليد", "الأوراق التي تحملها. أنت وحدك تراها."],
    ],
  },
};

export const basicsWords = (): BasicsWords => WORDS[lang()];
