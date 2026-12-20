// The words of the chat between friends in an online room, in every language.
import { lang, type Lang } from ".";

interface ChatWords {
  title: string;
  /** In the empty field. */
  write: string;
  send: string;
  close: string;
  /** Before anybody has written. */
  empty: string;
  /** Nobody else is in the room yet. */
  alone: string;
  /** Under a message that has not reached the server yet. */
  sending: string;
  /** On the chat button, for screen readers. */
  unread: (n: number) => string;
}

const WORDS: Record<Lang, ChatWords> = {
  en: {
    title: "Table chat",
    write: "Write a message",
    send: "Send",
    close: "Close the chat",
    empty: "Nothing yet. Say hello!",
    alone: "You can chat here once a friend joins.",
    sending: "sending…",
    unread: (n) => `Chat, ${n} new`,
  },
  es: {
    title: "Chat de la mesa",
    write: "Escribe un mensaje",
    send: "Enviar",
    close: "Cerrar el chat",
    empty: "Nada todavía. ¡Saluda!",
    alone: "Podrás chatear aquí cuando entre un amigo.",
    sending: "enviando…",
    unread: (n) => `Chat, ${n} sin leer`,
  },
  pt: {
    title: "Chat da mesa",
    write: "Escreva uma mensagem",
    send: "Enviar",
    close: "Fechar o chat",
    empty: "Nada ainda. Diga oi!",
    alone: "Você poderá conversar aqui quando um amigo entrar.",
    sending: "enviando…",
    unread: (n) => `Chat, ${n} não lidas`,
  },
  fr: {
    title: "Discussion",
    write: "Écris un message",
    send: "Envoyer",
    close: "Fermer la discussion",
    empty: "Rien pour l'instant. Dis bonjour !",
    alone: "Tu pourras discuter ici dès qu'un ami arrive.",
    sending: "envoi…",
    unread: (n) => `Discussion, ${n} non lus`,
  },
  de: {
    title: "Tisch-Chat",
    write: "Nachricht schreiben",
    send: "Senden",
    close: "Chat schließen",
    empty: "Noch nichts. Sag Hallo!",
    alone: "Hier könnt ihr chatten, sobald jemand dazukommt.",
    sending: "wird gesendet…",
    unread: (n) => `Chat, ${n} neu`,
  },
  ar: {
    title: "دردشة الطاولة",
    write: "اكتب رسالة",
    send: "إرسال",
    close: "إغلاق الدردشة",
    empty: "لا شيء بعد. ألقِ التحية!",
    alone: "يمكنك الدردشة هنا عندما ينضم صديق.",
    sending: "جارٍ الإرسال…",
    unread: (n) => `الدردشة، ${n} غير مقروءة`,
  },
};

export const chatWords = (): ChatWords => WORDS[lang()];
