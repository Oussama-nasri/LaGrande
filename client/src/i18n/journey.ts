// The words of the last part of the introduction: the eight games, one page
// each, from the easiest to the trickiest. Every page teaches one new idea.
// *Stars* mark bold words, ~waves~ what hurts and ^hats^ what pays (see
// Rich.tsx). {who} is the player who takes the trick.
import type { Contract } from "../engine/protocol";
import { lang, type Lang } from ".";

export interface GamePage {
  /** The situation and the question. */
  say: string;
  /** After the right card. */
  right: string;
  /** After a wrong card; by card when there are several. */
  wrong: string | Record<string, string>;
  /** The idea to keep, shown once it is solved. */
  note: string;
}

type Pages = Record<Contract, GamePage> & { inPlay: string };

const NONE = "";

const WORDS: Record<Lang, Pages> = {
  en: {
    greedy_hands: {
      say: "Every trick you take ~costs~ 5 here. The K♠ is winning: play a card that stays *under* it.",
      right: "Under the K♠: {who} takes the trick, and you pay nothing.",
      wrong: "The A♠ beats the K♠, so the trick is yours: ~+5~. Try again.",
      note: "In most games, the safe card is one that stays *under*.",
    },
    diamond_rush: {
      say: "Clubs were played first, and you have none. So you may play *any* card. Which one?",
      right: "Clever! Your K♦ lands in {who}'s pile. One less diamond to worry about.",
      wrong: "Safe, but you still hold the K♦. With no clubs, you can throw a diamond away for free. Try again.",
      note: "No card of the suit? That's your chance to get rid of a costly card.",
    },
    ladies_night: {
      say: "The A♥ is winning, so both your cards stay *under*. Which one do you play?",
      right: "Yes! Your Q♥ goes to {who}, under the A♥. That's 20 points you'll never pay.",
      wrong: "Safe, but your Q♥ is still in your hand. Under an ace, it could have gone for free. Try again.",
      note: "Safe anyway? Then play your most costly card.",
    },
    kill_the_king: {
      say: "The K♥ is on the table. Play the card that does *not* take it.",
      right: "Safe! {who} takes the King, and the deal is over.",
      wrong: "Ouch! The 10♥ beats the K♥, so the King is yours: ~+60~. Try again.",
      note: "Remember: the 10 beats the King. Once the King is taken, the deal stops.",
    },
    cursed_eight: {
      say: "This time you play *first*, so you choose the suit everyone must follow. Which card do you lead?",
      right: "Everyone had to play clubs, and {who}'s K♣ beat your 8. The 8♣ goes to {who}: ~+60~.",
      wrong: "Your A♥ takes the trick. No harm, but the 8♣ is still in your hand. Try again.",
      note: "Playing first is a weapon: lead the card you want to get rid of.",
    },
    last_call: {
      say: "Only the *last* trick costs here. Two tricks to go: which card do you play now?",
      right: "Right! This trick costs nothing, so let the ace take it. Your 7♠ waits for the last one.",
      wrong: "Safe for now, but your A♠ is left for the last trick, and nobody beats an ace: ~+40~. Try again.",
      note: "Think ahead: keep your weakest card for the end.",
    },
    la_grande: {
      say: "The big finale: all six punishments in one deal. Add them up…",
      right: NONE,
      wrong: NONE,
      note: "Scary? Take *every* card and it all turns around.",
    },
    jacks_ladder: {
      say: "No tricks here! Each J starts a row, and cards go next to it in order. Which card can you play?",
      right: "Yes! The K♠ goes next to the Q♠. The goal: empty your hand before everyone else.",
      wrong: { "8H": "The 8♥ needs the 9♥ and the 10♥ in its row first.", "7C": "There's no clubs row yet. Only the J♣ can start it." },
      note: "The one game where everyone hopes for points to come off. Can't play? You pass.",
    },
    inPlay: "in play",
  },
  es: {
    greedy_hands: {
      say: "Aquí cada baza que te llevas ~cuesta~ 5. El K♠ va ganando: juega una carta que quede *por debajo*.",
      right: "Por debajo del K♠: {who} se lleva la baza y tú no pagas nada.",
      wrong: "El A♠ gana al K♠, así que la baza es tuya: ~+5~. Inténtalo de nuevo.",
      note: "En casi todos los juegos, la carta segura es la que queda *por debajo*.",
    },
    diamond_rush: {
      say: "Primero se jugó trébol y no tienes ninguno. Así que puedes jugar *cualquier* carta. ¿Cuál?",
      right: "¡Bien pensado! Tu K♦ acaba en el montón de {who}. Un diamante menos del que preocuparte.",
      wrong: "A salvo, pero sigues con el K♦. Sin tréboles, puedes deshacerte de un diamante gratis. Inténtalo de nuevo.",
      note: "¿No tienes el palo? Es tu ocasión de librarte de una carta cara.",
    },
    ladies_night: {
      say: "El A♥ va ganando, así que tus dos cartas quedan *por debajo*. ¿Cuál juegas?",
      right: "¡Sí! Tu Q♥ se va con {who}, bajo el A♥. Son 20 puntos que nunca pagarás.",
      wrong: "A salvo, pero tu Q♥ sigue en tu mano. Bajo un as, podía irse gratis. Inténtalo de nuevo.",
      note: "¿Estás a salvo de todos modos? Juega tu carta más cara.",
    },
    kill_the_king: {
      say: "El K♥ está en la mesa. Juega la carta que *no* se lo lleva.",
      right: "¡A salvo! {who} se lleva el Rey, y la mano se acaba.",
      wrong: "¡Ay! El 10♥ gana al K♥, así que el Rey es tuyo: ~+60~. Inténtalo de nuevo.",
      note: "Recuerda: el 10 gana al Rey. En cuanto alguien se lleva el Rey, la mano se detiene.",
    },
    cursed_eight: {
      say: "Esta vez juegas *primero*: tú eliges el palo que todos deben seguir. ¿Con qué carta sales?",
      right: "Todos tuvieron que jugar trébol, y el K♣ de {who} ganó a tu 8. El 8♣ es para {who}: ~+60~.",
      wrong: "Tu A♥ se lleva la baza. Nada grave, pero el 8♣ sigue en tu mano. Inténtalo de nuevo.",
      note: "Jugar primero es un arma: sal con la carta de la que te quieres librar.",
    },
    last_call: {
      say: "Aquí solo cuesta la *última* baza. Quedan dos: ¿qué carta juegas ahora?",
      right: "¡Eso es! Esta baza no cuesta nada, así que deja que el as se la lleve. Tu 7♠ espera a la última.",
      wrong: "A salvo por ahora, pero te queda el A♠ para la última baza, y nadie gana a un as: ~+40~. Inténtalo de nuevo.",
      note: "Piensa por adelantado: guarda tu carta más débil para el final.",
    },
    la_grande: {
      say: "El gran final: los seis castigos en una sola mano. Súmalos…",
      right: NONE,
      wrong: NONE,
      note: "¿Da miedo? Llévate *todas* las cartas y todo se da la vuelta.",
    },
    jacks_ladder: {
      say: "¡Aquí no hay bazas! Cada J empieza una fila, y las cartas van a su lado en orden. ¿Qué carta puedes jugar?",
      right: "¡Sí! El K♠ va junto a la Q♠. La meta: vaciar tu mano antes que nadie.",
      wrong: { "8H": "El 8♥ necesita antes el 9♥ y el 10♥ en su fila.", "7C": "Aún no hay fila de tréboles. Solo la J♣ puede empezarla." },
      note: "El único juego en el que todos esperan que les quiten puntos. ¿No puedes jugar? Pasas.",
    },
    inPlay: "en juego",
  },
  pt: {
    greedy_hands: {
      say: "Aqui cada vaza que você leva ~custa~ 5. O K♠ está ganhando: jogue uma carta que fique *por baixo*.",
      right: "Por baixo do K♠: {who} leva a vaza e você não paga nada.",
      wrong: "O A♠ vence o K♠, então a vaza é sua: ~+5~. Tente de novo.",
      note: "Na maioria dos jogos, a carta segura é a que fica *por baixo*.",
    },
    diamond_rush: {
      say: "Jogaram paus primeiro e você não tem nenhum. Então pode jogar *qualquer* carta. Qual?",
      right: "Esperto! Seu K♦ vai para o monte de {who}. Menos um ouros com que se preocupar.",
      wrong: "Seguro, mas o K♦ continua na sua mão. Sem paus, dá para se livrar de um ouros de graça. Tente de novo.",
      note: "Não tem o naipe? É a sua chance de se livrar de uma carta cara.",
    },
    ladies_night: {
      say: "O A♥ está ganhando, então suas duas cartas ficam *por baixo*. Qual você joga?",
      right: "Isso! Sua Q♥ vai para {who}, por baixo do A♥. São 20 pontos que você nunca vai pagar.",
      wrong: "Seguro, mas a Q♥ continua na sua mão. Por baixo de um ás, ela ia de graça. Tente de novo.",
      note: "Já está seguro? Então jogue sua carta mais cara.",
    },
    kill_the_king: {
      say: "O K♥ está na mesa. Jogue a carta que *não* o leva.",
      right: "Salvo! {who} leva o Rei, e a mão termina.",
      wrong: "Ai! O 10♥ vence o K♥, então o Rei é seu: ~+60~. Tente de novo.",
      note: "Lembre: o 10 vence o Rei. Assim que alguém leva o Rei, a mão para.",
    },
    cursed_eight: {
      say: "Desta vez você joga *primeiro*: escolhe o naipe que todos devem seguir. Com qual carta você sai?",
      right: "Todos tiveram que jogar paus, e o K♣ de {who} venceu seu 8. O 8♣ vai para {who}: ~+60~.",
      wrong: "Seu A♥ leva a vaza. Nada grave, mas o 8♣ continua na sua mão. Tente de novo.",
      note: "Jogar primeiro é uma arma: saia com a carta de que você quer se livrar.",
    },
    last_call: {
      say: "Aqui só a *última* vaza custa. Faltam duas: qual carta você joga agora?",
      right: "Isso! Esta vaza não custa nada, então deixe o ás levá-la. Seu 7♠ espera pela última.",
      wrong: "Seguro por enquanto, mas sobra o A♠ para a última vaza, e ninguém vence um ás: ~+40~. Tente de novo.",
      note: "Pense à frente: guarde sua carta mais fraca para o fim.",
    },
    la_grande: {
      say: "O grande final: os seis castigos numa só mão. Some tudo…",
      right: NONE,
      wrong: NONE,
      note: "Assusta? Leve *todas* as cartas e tudo vira ao contrário.",
    },
    jacks_ladder: {
      say: "Aqui não há vazas! Cada J começa uma fila, e as cartas vão ao lado dele, em ordem. Qual carta você pode jogar?",
      right: "Isso! O K♠ vai ao lado da Q♠. O objetivo: esvaziar a mão antes de todos.",
      wrong: { "8H": "O 8♥ precisa antes do 9♥ e do 10♥ na fila.", "7C": "Ainda não há fila de paus. Só o J♣ pode começá-la." },
      note: "O único jogo em que todos torcem para perder pontos. Não pode jogar? Você passa.",
    },
    inPlay: "em jogo",
  },
  fr: {
    greedy_hands: {
      say: "Ici, chaque pli ramassé ~coûte~ 5. Le K♠ mène : joue une carte qui reste *dessous*.",
      right: "Sous le K♠ : {who} ramasse le pli, et tu ne paies rien.",
      wrong: "L'A♠ bat le K♠, donc le pli est pour toi : ~+5~. Réessaie.",
      note: "Dans la plupart des jeux, la carte sûre est celle qui reste *dessous*.",
    },
    diamond_rush: {
      say: "Trèfle a été joué en premier, et tu n'en as pas. Tu peux donc jouer *n'importe quelle* carte. Laquelle ?",
      right: "Malin ! Ton K♦ atterrit dans le tas de {who}. Un carreau de moins à surveiller.",
      wrong: "Aucun risque, mais tu gardes le K♦. Sans trèfle, tu peux te défausser d'un carreau gratuitement. Réessaie.",
      note: "Pas la couleur demandée ? C'est le moment de te débarrasser d'une carte coûteuse.",
    },
    ladies_night: {
      say: "L'A♥ mène, donc tes deux cartes restent *dessous*. Laquelle joues-tu ?",
      right: "Oui ! Ta Q♥ part chez {who}, sous l'A♥. 20 points que tu ne paieras jamais.",
      wrong: "Aucun risque, mais ta Q♥ reste dans ta main. Sous un as, elle partait gratuitement. Réessaie.",
      note: "Tu ne risques rien ? Alors joue ta carte la plus coûteuse.",
    },
    kill_the_king: {
      say: "Le K♥ est sur la table. Joue la carte qui ne le ramasse *pas*.",
      right: "Ouf ! {who} ramasse le Roi, et la donne s'arrête.",
      wrong: "Aïe ! Le 10♥ bat le K♥ : le Roi est pour toi, ~+60~. Réessaie.",
      note: "Souviens-toi : le 10 bat le Roi. Dès que le Roi est pris, la donne s'arrête.",
    },
    cursed_eight: {
      say: "Cette fois, tu joues *en premier* : tu choisis la couleur que tout le monde doit suivre. Quelle carte joues-tu ?",
      right: "Tout le monde a dû jouer trèfle, et le K♣ de {who} a battu ton 8. Le 8♣ est pour {who} : ~+60~.",
      wrong: "Ton A♥ ramasse le pli. Rien de grave, mais le 8♣ est toujours dans ta main. Réessaie.",
      note: "Jouer en premier est une arme : entame avec la carte dont tu veux te débarrasser.",
    },
    last_call: {
      say: "Ici, seul le *dernier* pli coûte. Il en reste deux : quelle carte joues-tu maintenant ?",
      right: "Bien vu ! Ce pli ne coûte rien, alors laisse l'as le ramasser. Ton 7♠ attend le dernier.",
      wrong: "Tranquille pour l'instant, mais il te reste l'A♠ pour le dernier pli, et personne ne bat un as : ~+40~. Réessaie.",
      note: "Pense à l'avance : garde ta carte la plus faible pour la fin.",
    },
    la_grande: {
      say: "Le grand final : les six punitions dans une seule donne. Fais le compte…",
      right: NONE,
      wrong: NONE,
      note: "Ça fait peur ? Ramasse *toutes* les cartes, et tout s'inverse.",
    },
    jacks_ladder: {
      say: "Pas de plis ici ! Chaque J ouvre une rangée, et les cartes se posent à côté, dans l'ordre. Quelle carte peux-tu jouer ?",
      right: "Oui ! Le K♠ se pose à côté de la Q♠. Le but : vider ta main avant tout le monde.",
      wrong: { "8H": "Le 8♥ a d'abord besoin du 9♥ et du 10♥ dans sa rangée.", "7C": "Il n'y a pas encore de rangée de trèfle. Seul le J♣ peut l'ouvrir." },
      note: "Le seul jeu où chacun espère perdre des points. Impossible de jouer ? Tu passes.",
    },
    inPlay: "en jeu",
  },
  de: {
    greedy_hands: {
      say: "Hier ~kostet~ jeder Stich, den du nimmst, 5. Der K♠ liegt vorn: Spiel eine Karte, die *darunter* bleibt.",
      right: "Unter dem K♠: {who} nimmt den Stich, und du zahlst nichts.",
      wrong: "Das A♠ schlägt den K♠, also gehört der Stich dir: ~+5~. Noch einmal.",
      note: "In den meisten Spielen ist die sichere Karte die, die *darunter* bleibt.",
    },
    diamond_rush: {
      say: "Zuerst kam Kreuz, und du hast keins. Also darfst du *jede* Karte spielen. Welche?",
      right: "Clever! Dein K♦ landet bei {who}. Ein Karo weniger, um das du dich sorgen musst.",
      wrong: "Sicher, aber du hast den K♦ noch. Ohne Kreuz kannst du ein Karo gratis loswerden. Noch einmal.",
      note: "Keine Karte der Farbe? Dann wirf eine teure Karte ab.",
    },
    ladies_night: {
      say: "Das A♥ liegt vorn, also bleiben beide Karten *darunter*. Welche spielst du?",
      right: "Ja! Deine Q♥ geht an {who}, unter dem A♥. 20 Punkte, die du nie zahlst.",
      wrong: "Sicher, aber deine Q♥ ist noch in deiner Hand. Unter einem Ass wäre sie gratis weg gewesen. Noch einmal.",
      note: "Bist du sowieso sicher? Dann spiel deine teuerste Karte.",
    },
    kill_the_king: {
      say: "Der K♥ liegt auf dem Tisch. Spiel die Karte, die ihn *nicht* nimmt.",
      right: "Geschafft! {who} nimmt den König, und die Runde ist vorbei.",
      wrong: "Autsch! Die 10♥ schlägt den K♥, also gehört der König dir: ~+60~. Noch einmal.",
      note: "Merk dir: Die 10 schlägt den König. Sobald er genommen ist, endet die Runde.",
    },
    cursed_eight: {
      say: "Diesmal spielst du *zuerst*: Du bestimmst die Farbe, die alle bedienen müssen. Mit welcher Karte kommst du raus?",
      right: "Alle mussten Kreuz spielen, und der K♣ von {who} hat deine 8 geschlagen. Die 8♣ geht an {who}: ~+60~.",
      wrong: "Dein A♥ nimmt den Stich. Kein Schaden, aber die 8♣ ist noch in deiner Hand. Noch einmal.",
      note: "Zuerst zu spielen ist eine Waffe: Spiel die Karte aus, die du loswerden willst.",
    },
    last_call: {
      say: "Hier kostet nur der *letzte* Stich. Noch zwei: Welche Karte spielst du jetzt?",
      right: "Richtig! Dieser Stich kostet nichts, also darf das Ass ihn nehmen. Deine 7♠ wartet auf den letzten.",
      wrong: "Jetzt sicher, aber dann bleibt dir das A♠ für den letzten Stich, und gegen ein Ass kommt keiner an: ~+40~. Noch einmal.",
      note: "Denk voraus: Heb deine schwächste Karte für den Schluss auf.",
    },
    la_grande: {
      say: "Das große Finale: alle sechs Strafen in einer Runde. Zähl zusammen…",
      right: NONE,
      wrong: NONE,
      note: "Unheimlich? Nimm *alle* Karten, und alles dreht sich um.",
    },
    jacks_ladder: {
      say: "Hier gibt es keine Stiche! Jeder J beginnt eine Reihe, und die Karten kommen der Reihe nach daneben. Welche Karte kannst du spielen?",
      right: "Ja! Der K♠ kommt neben die Q♠. Das Ziel: deine Hand vor allen anderen leeren.",
      wrong: { "8H": "Die 8♥ braucht erst die 9♥ und die 10♥ in ihrer Reihe.", "7C": "Es gibt noch keine Kreuz-Reihe. Nur der J♣ kann sie beginnen." },
      note: "Das einzige Spiel, in dem alle auf Minuspunkte hoffen. Du kannst nicht spielen? Dann passt du.",
    },
    inPlay: "im Spiel",
  },
  ar: {
    greedy_hands: {
      say: "هنا كل أكلة تأخذها ~تكلّفك~ 5. ورقة K♠ هي الأقوى الآن: العب ورقة تبقى *تحتها*.",
      right: "تحت K♠: يأخذ {who} الأكلة، ولا تدفع شيئاً.",
      wrong: "A♠ تغلب K♠، فالأكلة لك: ~+5~. حاول مجدداً.",
      note: "في معظم الألعاب، الورقة الآمنة هي التي تبقى *تحت*.",
    },
    diamond_rush: {
      say: "لُعب ♣ أولاً وليس معك منه شيء. إذن يمكنك لعب *أي* ورقة. أيّها تختار؟",
      right: "ذكاء! ذهبت K♦ إلى كومة {who}. ورقة ♦ أقل تقلق بشأنها.",
      wrong: "أنت بأمان، لكن K♦ ما زالت معك. بلا ♣ يمكنك التخلص من ورقة ♦ مجاناً. حاول مجدداً.",
      note: "ليس معك من اللون المطلوب؟ هذه فرصتك للتخلص من ورقة مكلفة.",
    },
    ladies_night: {
      say: "A♥ هي الأقوى، فورقتاك تبقيان *تحتها*. أيّهما تلعب؟",
      right: "أحسنت! ذهبت Q♥ إلى {who} تحت A♥. عشرون نقطة لن تدفعها أبداً.",
      wrong: "أنت بأمان، لكن Q♥ ما زالت في يدك. تحت الآص كانت ستذهب مجاناً. حاول مجدداً.",
      note: "أنت بأمان على أي حال؟ إذن العب أغلى أوراقك.",
    },
    kill_the_king: {
      say: "K♥ على الطاولة. العب الورقة التي *لا* تأخذه.",
      right: "نجوت! أخذ {who} الملك، وانتهت التوزيعة.",
      wrong: "آخ! 10♥ تغلب K♥، فالملك لك: ~+60~. حاول مجدداً.",
      note: "تذكّر: العشرة تغلب الملك. وحين يُؤخذ الملك تتوقف التوزيعة.",
    },
    cursed_eight: {
      say: "هذه المرة تلعب *أولاً*: أنت تختار اللون الذي على الجميع اتّباعه. بأي ورقة تبدأ؟",
      right: "اضطر الجميع إلى لعب ♣، وغلبت K♣ التي لعبها {who} ثمانيتك. صارت 8♣ من نصيب {who}: ~+60~.",
      wrong: "A♥ تأخذ الأكلة. لا ضرر، لكن 8♣ ما زالت في يدك. حاول مجدداً.",
      note: "اللعب أولاً سلاح: ابدأ بالورقة التي تريد التخلص منها.",
    },
    last_call: {
      say: "هنا الأكلة *الأخيرة* وحدها تكلّف. بقيت أكلتان: أي ورقة تلعب الآن؟",
      right: "صحيح! هذه الأكلة لا تكلّف شيئاً، فدع الآص يأخذها. ورقة 7♠ تنتظر الأخيرة.",
      wrong: "أنت بأمان الآن، لكن A♠ ستبقى للأكلة الأخيرة، ولا أحد يغلب الآص: ~+40~. حاول مجدداً.",
      note: "فكّر مسبقاً: احتفظ بأضعف ورقة للنهاية.",
    },
    la_grande: {
      say: "الختام الكبير: العقوبات الست كلها في توزيعة واحدة. اجمعها…",
      right: NONE,
      wrong: NONE,
      note: "مخيف؟ خذ *كل* الأوراق وينقلب كل شيء.",
    },
    jacks_ladder: {
      say: "لا أكلات هنا! كل J يبدأ صفاً، وتوضع الأوراق بجانبه بالترتيب. أي ورقة يمكنك لعبها؟",
      right: "نعم! توضع K♠ بجانب Q♠. الهدف: أن تُفرغ يدك قبل الجميع.",
      wrong: { "8H": "تحتاج 8♥ أولاً إلى 9♥ و10♥ في صفّها.", "7C": "لا يوجد صف ♣ بعد. وحده J♣ يمكنه أن يبدأه." },
      note: "اللعبة الوحيدة التي يتمنى فيها الجميع أن تُخصم نقاطهم. لا تستطيع اللعب؟ تمرّر.",
    },
    inPlay: "على المحك",
  },
};

export const journeyWords = () => WORDS[lang()];

/**
 * The full deal after each page: the coach's lines while it is played, and
 * the score at its end. {who}, {what}, {pts}, {suit}, {n} and {game} are filled in.
 */
interface Trial {
  play: string;
  skip: string;
  intro: string;
  void: string;
  ladder: string;
  took: string;
  tookYou: string;
  trick: string;
  last: string;
  out: string;
  outYou: string;
  double: string;
  best: string;
  over: string;
  trick1: string;
  tricksN: string;
  nothing: string;
  next: string;
  first: string;
  again: string;
  back: string;
  game: string;
}

const TRIAL: Record<Lang, Trial> = {
  en: {
    play: "Play a full round", skip: "Next game",
    intro: "One full deal against the bots. Every point is counted on the players' plates as it happens.",
    void: "No {suit} in your hand? Then you can play any card: get rid of a costly one.",
    ladder: "Play a card that fits at the end of a row, or start a row with a J. Nothing fits? You pass.",
    took: "{who} takes {what}: {pts}.", tookYou: "You take {what}: {pts}.", trick: "the trick", last: "the last trick",
    out: "{who} has no cards left: {pts}.", outYou: "You have no cards left: {pts}.", double: "(master ×2)",
    best: "Fewest points: well played!", over: "Round over", trick1: "1 trick", tricksN: "{n} tricks", nothing: "nothing",
    next: "Next: {game}", first: "Play your first match", again: "Play it again", back: "Back to the introduction", game: "Game {n} of 8",
  },
  es: {
    play: "Jugar una mano completa", skip: "Siguiente juego",
    intro: "Una mano completa contra los bots. Cada punto se cuenta en el marcador de cada jugador en cuanto ocurre.",
    void: "¿No tienes {suit}? Entonces puedes jugar cualquier carta: deshazte de una cara.",
    ladder: "Juega una carta que encaje al final de una fila, o empieza una fila con una J. ¿Nada encaja? Pasas.",
    took: "{who} se lleva {what}: {pts}.", tookYou: "Te llevas {what}: {pts}.", trick: "la baza", last: "la última baza",
    out: "{who} se queda sin cartas: {pts}.", outYou: "Te quedas sin cartas: {pts}.", double: "(maestro ×2)",
    best: "Los menos puntos: ¡bien jugado!", over: "Mano terminada", trick1: "1 baza", tricksN: "{n} bazas", nothing: "nada",
    next: "Siguiente: {game}", first: "Jugar mi primera partida", again: "Jugar otra vez", back: "Volver a la introducción", game: "Juego {n} de 8",
  },
  pt: {
    play: "Jogar uma mão completa", skip: "Próximo jogo",
    intro: "Uma mão completa contra os bots. Cada ponto é contado na placa de cada jogador assim que acontece.",
    void: "Sem {suit} na mão? Então pode jogar qualquer carta: livre-se de uma cara.",
    ladder: "Jogue uma carta que encaixe no fim de uma fila, ou comece uma fila com um J. Nada encaixa? Você passa.",
    took: "{who} leva {what}: {pts}.", tookYou: "Você leva {what}: {pts}.", trick: "a vaza", last: "a última vaza",
    out: "{who} ficou sem cartas: {pts}.", outYou: "Você ficou sem cartas: {pts}.", double: "(mestre ×2)",
    best: "Menos pontos: muito bem!", over: "Mão encerrada", trick1: "1 vaza", tricksN: "{n} vazas", nothing: "nada",
    next: "Próximo: {game}", first: "Jogar minha primeira partida", again: "Jogar de novo", back: "Voltar à introdução", game: "Jogo {n} de 8",
  },
  fr: {
    play: "Jouer une donne complète", skip: "Jeu suivant",
    intro: "Une donne complète contre les bots. Chaque point s'affiche sur la plaque du joueur au moment où il tombe.",
    void: "Pas de {suit} en main ? Alors tu peux jouer n'importe quelle carte : débarrasse-toi d'une carte coûteuse.",
    ladder: "Pose une carte au bout d'une rangée, ou ouvre une rangée avec un J. Rien ne va ? Tu passes.",
    took: "{who} ramasse {what} : {pts}.", tookYou: "Tu ramasses {what} : {pts}.", trick: "le pli", last: "le dernier pli",
    out: "{who} n'a plus de cartes : {pts}.", outYou: "Tu n'as plus de cartes : {pts}.", double: "(maître ×2)",
    best: "Le moins de points : bien joué !", over: "Donne terminée", trick1: "1 pli", tricksN: "{n} plis", nothing: "rien",
    next: "Suivant : {game}", first: "Jouer ma première partie", again: "Rejouer", back: "Retour à l'introduction", game: "Jeu {n} sur 8",
  },
  de: {
    play: "Eine ganze Runde spielen", skip: "Nächstes Spiel",
    intro: "Eine ganze Runde gegen die Bots. Jeder Punkt erscheint beim Spieler, sobald er fällt.",
    void: "Kein {suit} auf der Hand? Dann darfst du jede Karte spielen: Wirf eine teure ab.",
    ladder: "Leg eine Karte ans Ende einer Reihe, oder beginne eine Reihe mit einem J. Nichts passt? Dann passt du.",
    took: "{who} nimmt {what}: {pts}.", tookYou: "Du nimmst {what}: {pts}.", trick: "den Stich", last: "den letzten Stich",
    out: "{who} hat keine Karten mehr: {pts}.", outYou: "Du hast keine Karten mehr: {pts}.", double: "(Meister ×2)",
    best: "Die wenigsten Punkte: gut gespielt!", over: "Runde vorbei", trick1: "1 Stich", tricksN: "{n} Stiche", nothing: "nichts",
    next: "Weiter: {game}", first: "Meine erste Partie spielen", again: "Noch einmal", back: "Zurück zur Einführung", game: "Spiel {n} von 8",
  },
  ar: {
    play: "العب توزيعة كاملة", skip: "اللعبة التالية",
    intro: "توزيعة كاملة ضد البوتات. تُحتسب كل نقطة على لوحة اللاعب لحظة وقوعها.",
    void: "ليس معك {suit}؟ إذن يمكنك لعب أي ورقة: تخلّص من ورقة مكلفة.",
    ladder: "العب ورقة تناسب طرف أحد الصفوف، أو ابدأ صفاً بـJ. لا شيء يناسب؟ تمرّر.",
    took: "أخذ {who} {what}: {pts}.", tookYou: "أخذت {what}: {pts}.", trick: "الأكلة", last: "الأكلة الأخيرة",
    out: "لم يبقَ مع {who} أي ورقة: {pts}.", outYou: "لم يبقَ معك أي ورقة: {pts}.", double: "(السيّد ×2)",
    best: "أقل النقاط: أحسنت!", over: "انتهت التوزيعة", trick1: "أكلة واحدة", tricksN: "{n} أكلات", nothing: "لا شيء",
    next: "التالية: {game}", first: "العب مباراتك الأولى", again: "العب مجدداً", back: "العودة إلى المقدمة", game: "اللعبة {n} من 8",
  },
};

export const trialWords = () => TRIAL[lang()];

/** Fills {name} places in a line. */
export const fill = (line: string, values: Record<string, string | number>) =>
  line.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));

/**
 * The poison cards of the games that punish cards, said beside the cards
 * themselves. ^Hats^ mark what is safe; "poison" and the points are coloured.
 */
type Poisoned = "diamond_rush" | "ladies_night" | "kill_the_king" | "cursed_eight";

const POISON: Record<Lang, Record<Poisoned, string>> = {
  en: {
    diamond_rush: "Every ♦ is poison: +5 for each one you take.",
    ladies_night: "Every queen is poison: +20 for each one you take.",
    kill_the_king: "Only the K♥ is poison: +60 for whoever takes it. The other kings are ^safe^.",
    cursed_eight: "Only the 8♣ is poison: +60 for whoever takes it. The other eights are ^safe^.",
  },
  es: {
    diamond_rush: "Cada ♦ es veneno: +5 por cada uno que te lleves.",
    ladies_night: "Cada dama es veneno: +20 por cada una que te lleves.",
    kill_the_king: "Solo el K♥ es veneno: +60 para quien se lo lleve. Los otros reyes son ^seguros^.",
    cursed_eight: "Solo el 8♣ es veneno: +60 para quien se lo lleve. Los otros ochos son ^seguros^.",
  },
  pt: {
    diamond_rush: "Cada ♦ é veneno: +5 por cada um que você levar.",
    ladies_night: "Cada dama é veneno: +20 por cada uma que você levar.",
    kill_the_king: "Só o K♥ é veneno: +60 para quem o levar. Os outros reis são ^seguros^.",
    cursed_eight: "Só o 8♣ é veneno: +60 para quem o levar. Os outros oitos são ^seguros^.",
  },
  fr: {
    diamond_rush: "Chaque ♦ est du poison : +5 pour chacun que tu ramasses.",
    ladies_night: "Chaque dame est du poison : +20 pour chacune que tu ramasses.",
    kill_the_king: "Seul le K♥ est du poison : +60 pour qui le ramasse. Les autres rois sont ^sans danger^.",
    cursed_eight: "Seul le 8♣ est du poison : +60 pour qui le ramasse. Les autres huit sont ^sans danger^.",
  },
  de: {
    diamond_rush: "Jedes ♦ ist Gift: +5 für jedes, das du nimmst.",
    ladies_night: "Jede Dame ist Gift: +20 für jede, die du nimmst.",
    kill_the_king: "Nur der K♥ ist Gift: Wer ihn nimmt, bekommt +60. Die anderen Könige sind ^harmlos^.",
    cursed_eight: "Nur die 8♣ ist Gift: Wer sie nimmt, bekommt +60. Die anderen Achten sind ^harmlos^.",
  },
  ar: {
    diamond_rush: "كل ورقة ♦ سمّ: +5 عن كل واحدة تأخذها.",
    ladies_night: "كل بنت سمّ: +20 عن كل واحدة تأخذها.",
    kill_the_king: "K♥ وحده سمّ: +60 لمن يأخذه. وبقية الملوك ^آمنة^.",
    cursed_eight: "8♣ وحدها سمّ: +60 لمن يأخذها. وبقية الثمانيات ^آمنة^.",
  },
};

export const poisonWords = (): Partial<Record<Contract, string>> => POISON[lang()];
