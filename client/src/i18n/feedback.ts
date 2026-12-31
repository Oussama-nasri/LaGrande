// The words of the suggestion box, in every language.
import { lang, type Lang } from ".";

interface FeedbackWords {
  /** In the menu, and above the box. */
  title: string;
  ask: string;
  /** Shown in the empty box: what a useful message looks like. */
  example: string;
  /** Who reads it and for how long it is kept. */
  privacy: string;
  send: string;
  sending: string;
  thanks: string;
  failed: string;
  enough: string;
}

const WORDS: Record<Lang, FeedbackWords> = {
  en: {
    title: "Suggestion box",
    ask: "An idea? Something broken or unclear?",
    example: "For example: the hint button is too small on my phone.",
    privacy: "An AI sorts your message, then the game's maker reads it. It is sent with a random number, not your name, so please leave out personal details. It is deleted after 90 days, but the maker's private chat may keep a short copy.",
    send: "Send",
    sending: "Sending…",
    thanks: "Thank you! Your message is on its way.",
    failed: "That did not go through. Please try again in a moment.",
    enough: "That is five messages today, thank you! Please come back tomorrow.",
  },
  es: {
    title: "Buzón de sugerencias",
    ask: "¿Una idea? ¿Algo que falla o no se entiende?",
    example: "Por ejemplo: el botón de pista es muy pequeño en mi móvil.",
    privacy: "Una IA clasifica tu mensaje y luego lo lee quien hace el juego. Se envía con un número al azar, no con tu nombre, así que no incluyas datos personales. Se borra a los 90 días, pero puede quedar una copia breve en el chat privado de quien hace el juego.",
    send: "Enviar",
    sending: "Enviando…",
    thanks: "¡Gracias! Tu mensaje está en camino.",
    failed: "No se ha podido enviar. Inténtalo de nuevo en un momento.",
    enough: "Ya van cinco mensajes hoy, ¡gracias! Vuelve mañana.",
  },
  pt: {
    title: "Caixa de sugestões",
    ask: "Uma ideia? Algo quebrado ou confuso?",
    example: "Por exemplo: o botão de dica é pequeno demais no meu celular.",
    privacy: "Uma IA organiza sua mensagem e depois quem faz o jogo a lê. Ela vai com um número aleatório, não com seu nome, então não inclua dados pessoais. É apagada após 90 dias, mas uma cópia curta pode ficar no chat privado de quem faz o jogo.",
    send: "Enviar",
    sending: "Enviando…",
    thanks: "Agradecemos! Sua mensagem está a caminho.",
    failed: "Não foi possível enviar. Tente de novo daqui a pouco.",
    enough: "Já são cinco mensagens hoje, agradecemos! Volte amanhã.",
  },
  fr: {
    title: "Boîte à idées",
    ask: "Une idée ? Quelque chose de cassé ou de flou ?",
    example: "Par exemple : le bouton d'indice est trop petit sur mon téléphone.",
    privacy: "Une IA trie ton message, puis la personne qui crée le jeu le lit. Il part avec un numéro au hasard, pas avec ton nom : n'y mets pas d'informations personnelles. Il est supprimé après 90 jours, mais une courte copie peut rester dans la messagerie privée de cette personne.",
    send: "Envoyer",
    sending: "Envoi…",
    thanks: "Merci ! Ton message est en route.",
    failed: "L'envoi a échoué. Réessaie dans un instant.",
    enough: "Déjà cinq messages aujourd'hui, merci ! Reviens demain.",
  },
  de: {
    title: "Ideenbox",
    ask: "Eine Idee? Ist etwas kaputt oder unklar?",
    example: "Zum Beispiel: Der Tipp-Knopf ist auf meinem Handy zu klein.",
    privacy: "Eine KI sortiert deine Nachricht, dann wird sie von der Person gelesen, die das Spiel macht. Sie wird mit einer Zufallsnummer gesendet, nicht mit deinem Namen. Schreib bitte nichts Persönliches hinein. Sie wird nach 90 Tagen gelöscht, eine kurze Kopie kann aber im privaten Chat dieser Person bleiben.",
    send: "Senden",
    sending: "Wird gesendet…",
    thanks: "Danke! Deine Nachricht ist unterwegs.",
    failed: "Das hat nicht geklappt. Versuch es gleich noch einmal.",
    enough: "Das waren heute schon fünf Nachrichten, danke! Komm morgen wieder.",
  },
  ar: {
    title: "صندوق الاقتراحات",
    ask: "لديك فكرة؟ هل هناك شيء معطّل أو غير واضح؟",
    example: "مثلًا: زر التلميح صغير جدًا على هاتفي.",
    privacy: "يفرز ذكاء اصطناعي رسالتك، ثم يقرؤها صاحب اللعبة. تُرسل برقم عشوائي وليس باسمك، فلا تكتب معلومات شخصية. تُحذف بعد 90 يومًا، لكن قد تبقى نسخة قصيرة في محادثة صاحب اللعبة الخاصة.",
    send: "إرسال",
    sending: "جارٍ الإرسال…",
    thanks: "شكرًا! رسالتك في الطريق.",
    failed: "لم تُرسل الرسالة. حاول مرة أخرى بعد قليل.",
    enough: "هذه خمس رسائل اليوم، شكرًا! عُد غدًا.",
  },
};

export const feedbackWords = (): FeedbackWords => WORDS[lang()];
