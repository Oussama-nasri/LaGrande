// The words of the picture shared at the end of a match, in every language.
import { lang, type Lang } from ".";

interface ShareWords {
  /** On the final screen. */
  button: string;
  title: string;
  /** Sends the picture with the phone's own share sheet. */
  send: string;
  /** Downloads it, where a browser cannot share files. */
  save: string;
  saved: string;
  /** At the bottom of the picture, before the link. */
  dare: string;
  /** Sent with the picture. */
  text: string;
}

const WORDS: Record<Lang, ShareWords> = {
  en: {
    button: "Share",
    title: "Show off your night",
    send: "Share",
    save: "Save picture",
    saved: "Picture saved",
    dare: "Can you beat me?",
    text: "I just played La Grande. Can you beat me?",
  },
  es: {
    button: "Compartir",
    title: "Presume de tu noche",
    send: "Compartir",
    save: "Guardar imagen",
    saved: "Imagen guardada",
    dare: "¿Puedes ganarme?",
    text: "Acabo de jugar a La Grande. ¿Puedes ganarme?",
  },
  pt: {
    button: "Compartilhar",
    title: "Mostre a sua noite",
    send: "Compartilhar",
    save: "Salvar imagem",
    saved: "Imagem salva",
    dare: "Consegue me vencer?",
    text: "Acabei de jogar La Grande. Consegue me vencer?",
  },
  fr: {
    button: "Partager",
    title: "Montre ta soirée",
    send: "Partager",
    save: "Enregistrer l'image",
    saved: "Image enregistrée",
    dare: "Tu peux me battre ?",
    text: "Je viens de jouer à La Grande. Tu peux me battre ?",
  },
  de: {
    button: "Teilen",
    title: "Zeig deinen Abend",
    send: "Teilen",
    save: "Bild speichern",
    saved: "Bild gespeichert",
    dare: "Schlägst du mich?",
    text: "Ich habe gerade La Grande gespielt. Schlägst du mich?",
  },
  ar: {
    button: "مشاركة",
    title: "تباهَ بسهرتك",
    send: "مشاركة",
    save: "حفظ الصورة",
    saved: "تم حفظ الصورة",
    dare: "هل تستطيع هزيمتي؟",
    text: "لعبتُ للتو La Grande. هل تستطيع هزيمتي؟",
  },
};

export const shareWords = (): ShareWords => WORDS[lang()];
