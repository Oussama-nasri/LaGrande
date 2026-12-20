// The welcome before the three parts of the introduction: what kind of game this
// is, and why it is worth learning. *Stars* mark bold words.
import { lang, type Lang } from ".";

interface HelloWords {
  title: string;
  say: string;
  /** The roles, the strategy, who you play with. */
  facts: [string, string, string];
  promise: string;
}

const WORDS: Record<Lang, HelloWords> = {
  en: {
    title: "Welcome to La Grande",
    say: "Four players, one table, one *king of the ring*. Will it be you?",
    facts: [
      "*Play a role.* Everyone takes a turn as the master, who picks the game and risks double.",
      "*Stay sharp.* It's a game of strategy: remember which cards are out and which are still to come.",
      "*Friends or AI.* Made for four friends. Nobody around? The AI is always ready.",
    ],
    promise: "Learn the rules in a few minutes. Once they click, you'll have fun. Promise!",
  },
  es: {
    title: "Te damos la bienvenida",
    say: "Cuatro jugadores, una mesa y un solo *rey del ring*. ¿Serás tú?",
    facts: [
      "*Cada uno tiene su papel.* Por turnos, todos son el maestro: elige el juego y arriesga el doble.",
      "*Mantente alerta.* Es un juego de estrategia: recuerda qué cartas han salido y cuáles faltan.",
      "*Amigos o IA.* Pensado para cuatro amigos. ¿No hay nadie? La IA siempre está lista.",
    ],
    promise: "Las reglas se aprenden en unos minutos. Cuando las pilles, te vas a divertir. ¡Prometido!",
  },
  pt: {
    title: "Boas-vindas ao La Grande",
    say: "Quatro jogadores, uma mesa e um só *rei do ringue*. Será você?",
    facts: [
      "*Cada um tem seu papel.* Todos têm sua vez de ser o mestre, que escolhe o jogo e arrisca o dobro.",
      "*Fique de olho.* É um jogo de estratégia: lembre quais cartas já saíram e quais ainda faltam.",
      "*Amigos ou IA.* Feito para quatro amigos. Ninguém por perto? A IA está sempre pronta.",
    ],
    promise: "As regras se aprendem em poucos minutos. Quando você pegar o jeito, vai se divertir. Prometido!",
  },
  fr: {
    title: "Bienvenue dans La Grande",
    say: "Quatre joueurs, une table, un seul *roi du ring*. Ce sera toi ?",
    facts: [
      "*Chacun son rôle.* Tour à tour, chacun devient le maître : il choisit le jeu et risque le double.",
      "*Garde l'œil ouvert.* C'est un jeu de stratégie : retiens les cartes déjà jouées et celles qui restent.",
      "*Entre amis ou contre l'IA.* Fait pour quatre amis. Personne ? L'IA est toujours prête.",
    ],
    promise: "Les règles s'apprennent en quelques minutes. Après le déclic, tu vas t'amuser. Promis !",
  },
  de: {
    title: "Willkommen bei La Grande",
    say: "Vier Spieler, ein Tisch, ein *König im Ring*. Wirst du es?",
    facts: [
      "*Jeder hat seine Rolle.* Reihum ist jeder der Meister: Er wählt das Spiel und riskiert das Doppelte.",
      "*Kopf an.* Hier zählt Strategie: Merk dir, welche Karten schon weg sind und welche noch kommen.",
      "*Freunde oder KI.* Gemacht für vier Freunde. Keiner da? Die KI ist immer bereit.",
    ],
    promise: "Die Regeln lernst du in ein paar Minuten. Sobald es klick macht, hast du Spaß. Versprochen!",
  },
  ar: {
    title: "أهلاً بك في لا غراند",
    say: "أربعة لاعبين، وطاولة واحدة، و*ملك حلبة* واحد. هل ستكون أنت؟",
    facts: [
      "*لكلٍّ دوره.* يتناوب الجميع على دور السيّد: يختار اللعبة ويخاطر بالضعف.",
      "*ركّز جيداً.* إنها لعبة استراتيجية: تذكّر الأوراق التي لُعبت والأوراق التي لم تُلعب بعد.",
      "*مع الأصدقاء أو ضد الذكاء الاصطناعي.* صُنعت لأربعة أصدقاء. لا أحد حولك؟ الذكاء الاصطناعي جاهز دائماً.",
    ],
    promise: "تتعلّم القواعد في دقائق قليلة. وما إن تفهمها حتى تستمتع. هذا وعد!",
  },
};

export const helloWords = () => WORDS[lang()];
