// The words of the face maker, in every language. The characters' names are
// things a person is ("a good sport"), never titles that assume who they are.
import type { Part, TemperId } from "../ui/avatar";
import type { Mood } from "../ui/faces";
import { lang, type Lang } from ".";

export type FaceTab = "face" | "hair" | "eyes" | "mouth" | "extras" | "clothes" | "temper";

interface FaceWords {
  title: string;
  /** On the menu, before and after a face was made. */
  make: string;
  edit: string;
  surprise: string;
  undo: string;
  done: string;
  /** Above the row of moods, and above the characters. */
  tryIt: string;
  how: string;
  tabs: Record<FaceTab, string>;
  /** The character has its own heading (`how`). */
  parts: Record<Exclude<Part, "temper">, string>;
  moods: Record<Mood, string>;
  tempers: Record<TemperId, { name: string; note: string }>;
}

const WORDS: Record<Lang, FaceWords> = {
  en: {
    title: "Your face",
    make: "Make your face",
    edit: "Change face",
    surprise: "Surprise me",
    undo: "Undo",
    done: "That's me!",
    tryIt: "Try a face",
    how: "How do you take a bad hand?",
    tabs: { face: "Face", hair: "Hair", eyes: "Eyes", mouth: "Mouth", extras: "Extras", clothes: "Clothes", temper: "Character" },
    parts: { skin: "Skin", shape: "Shape", nose: "Nose", marks: "Details", hair: "Hairstyle", hairColor: "Hair colour", beard: "Beard", brows: "Eyebrows", eyes: "Eyes", iris: "Eye colour", glasses: "Glasses", mouth: "Mouth", hat: "Headwear", hatColor: "Its colour", ears: "Ears", clothes: "Clothes", cloth: "Colour", back: "Background" },
    moods: { calm: "Calm", think: "Thinking", happy: "Happy", hurt: "Ouch", smug: "Smug", mad: "Angry" },
    tempers: {
      sunny: { name: "Sunny", note: "Laughs it off and deals again." },
      cool: { name: "Ice cold", note: "One raised eyebrow. That's all they get." },
      drama: { name: "Dramatic", note: "Every lost round is a tragedy in five acts." },
      fierce: { name: "Fierce", note: "Grits their teeth. Remembers everything." },
      shy: { name: "Shy", note: "Blushes when winning, and when losing too." },
      cheeky: { name: "Cheeky", note: "Tongue out, especially at the wrong moment." },
    },
  },
  es: {
    title: "Tu cara",
    make: "Crea tu cara",
    edit: "Cambiar cara",
    surprise: "Sorpréndeme",
    undo: "Deshacer",
    done: "¡Así soy yo!",
    tryIt: "Prueba un gesto",
    how: "¿Cómo te tomas una mala mano?",
    tabs: { face: "Cara", hair: "Pelo", eyes: "Ojos", mouth: "Boca", extras: "Extras", clothes: "Ropa", temper: "Carácter" },
    parts: { skin: "Piel", shape: "Forma", nose: "Nariz", marks: "Detalles", hair: "Peinado", hairColor: "Color del pelo", beard: "Barba", brows: "Cejas", eyes: "Ojos", iris: "Color de ojos", glasses: "Gafas", mouth: "Boca", hat: "En la cabeza", hatColor: "Su color", ears: "Orejas", clothes: "Ropa", cloth: "Color", back: "Fondo" },
    moods: { calm: "Calma", think: "Pensando", happy: "Alegría", hurt: "¡Ay!", smug: "Picardía", mad: "Enfado" },
    tempers: {
      sunny: { name: "Buen humor", note: "Se ríe y reparte otra vez." },
      cool: { name: "Sangre fría", note: "Levanta una ceja. Nada más." },
      drama: { name: "Puro drama", note: "Cada baza perdida es una tragedia en cinco actos." },
      fierce: { name: "Pura garra", note: "Aprieta los dientes. No olvida nada." },
      shy: { name: "Timidez", note: "Se sonroja al ganar, y al perder también." },
      cheeky: { name: "Descaro", note: "Saca la lengua, sobre todo cuando no toca." },
    },
  },
  pt: {
    title: "Seu rosto",
    make: "Crie seu rosto",
    edit: "Mudar rosto",
    surprise: "Me surpreenda",
    undo: "Desfazer",
    done: "Sou eu!",
    tryIt: "Teste uma careta",
    how: "Como você encara uma mão ruim?",
    tabs: { face: "Rosto", hair: "Cabelo", eyes: "Olhos", mouth: "Boca", extras: "Extras", clothes: "Roupa", temper: "Jeito" },
    parts: { skin: "Pele", shape: "Formato", nose: "Nariz", marks: "Detalhes", hair: "Penteado", hairColor: "Cor do cabelo", beard: "Barba", brows: "Sobrancelhas", eyes: "Olhos", iris: "Cor dos olhos", glasses: "Óculos", mouth: "Boca", hat: "Na cabeça", hatColor: "A cor", ears: "Orelhas", clothes: "Roupa", cloth: "Cor", back: "Fundo" },
    moods: { calm: "Calma", think: "Pensando", happy: "Alegria", hurt: "Ai!", smug: "Malícia", mad: "Raiva" },
    tempers: {
      sunny: { name: "Alto astral", note: "Ri de tudo e dá as cartas de novo." },
      cool: { name: "Sangue frio", note: "Uma sobrancelha levantada, e só." },
      drama: { name: "Puro drama", note: "Cada vaza perdida é uma tragédia em cinco atos." },
      fierce: { name: "Pura garra", note: "Range os dentes. Não esquece nada." },
      shy: { name: "Timidez", note: "Fica sem jeito ao ganhar, e ao perder também." },
      cheeky: { name: "Ousadia", note: "Mostra a língua, sempre na hora errada." },
    },
  },
  fr: {
    title: "Ton visage",
    make: "Crée ton visage",
    edit: "Changer",
    surprise: "Surprends-moi",
    undo: "Annuler",
    done: "C'est moi !",
    tryIt: "Essaie une mimique",
    how: "Comment prends-tu une mauvaise main ?",
    tabs: { face: "Visage", hair: "Cheveux", eyes: "Yeux", mouth: "Bouche", extras: "Extras", clothes: "Habits", temper: "Caractère" },
    parts: { skin: "Peau", shape: "Forme", nose: "Nez", marks: "Détails", hair: "Coiffure", hairColor: "Couleur des cheveux", beard: "Barbe", brows: "Sourcils", eyes: "Yeux", iris: "Couleur des yeux", glasses: "Lunettes", mouth: "Bouche", hat: "Sur la tête", hatColor: "Sa couleur", ears: "Oreilles", clothes: "Habits", cloth: "Couleur", back: "Fond" },
    moods: { calm: "Calme", think: "Réflexion", happy: "Joie", hurt: "Aïe !", smug: "Malice", mad: "Colère" },
    tempers: {
      sunny: { name: "Bonne humeur", note: "En rit, et redistribue." },
      cool: { name: "Sang-froid", note: "Un sourcil levé, et c'est tout." },
      drama: { name: "Grand drame", note: "Chaque pli perdu est une tragédie en cinq actes." },
      fierce: { name: "Force brute", note: "Serre les dents. N'oublie rien." },
      shy: { name: "Timidité", note: "Rougit en gagnant, et en perdant aussi." },
      cheeky: { name: "Insolence", note: "Tire la langue, surtout au mauvais moment." },
    },
  },
  de: {
    title: "Dein Gesicht",
    make: "Mach dein Gesicht",
    edit: "Ändern",
    surprise: "Überrasch mich",
    undo: "Zurück",
    done: "Das bin ich!",
    tryIt: "Probier eine Miene",
    how: "Wie nimmst du ein schlechtes Blatt?",
    tabs: { face: "Gesicht", hair: "Haare", eyes: "Augen", mouth: "Mund", extras: "Extras", clothes: "Kleidung", temper: "Charakter" },
    parts: { skin: "Haut", shape: "Form", nose: "Nase", marks: "Details", hair: "Frisur", hairColor: "Haarfarbe", beard: "Bart", brows: "Augenbrauen", eyes: "Augen", iris: "Augenfarbe", glasses: "Brille", mouth: "Mund", hat: "Auf dem Kopf", hatColor: "Farbe dazu", ears: "Ohren", clothes: "Kleidung", cloth: "Farbe", back: "Hintergrund" },
    moods: { calm: "Ruhig", think: "Grübelnd", happy: "Froh", hurt: "Autsch", smug: "Frech", mad: "Wütend" },
    tempers: {
      sunny: { name: "Sonnig", note: "Lacht darüber und gibt neu." },
      cool: { name: "Eiskalt", note: "Eine Augenbraue hoch. Mehr gibt es nicht." },
      drama: { name: "Dramatisch", note: "Jeder verlorene Stich ist eine Tragödie in fünf Akten." },
      fierce: { name: "Grimmig", note: "Beißt die Zähne zusammen. Vergisst nichts." },
      shy: { name: "Schüchtern", note: "Wird rot beim Gewinnen, beim Verlieren auch." },
      cheeky: { name: "Vorlaut", note: "Zunge raus, am liebsten im falschen Moment." },
    },
  },
  ar: {
    title: "وجهك",
    make: "اصنع وجهك",
    edit: "غيّر وجهك",
    surprise: "فاجئني",
    undo: "تراجع",
    done: "هذا أنا!",
    tryIt: "جرّب تعبيرًا",
    how: "كيف تتقبّل ورقًا سيئًا؟",
    tabs: { face: "الوجه", hair: "الشعر", eyes: "العينان", mouth: "الفم", extras: "إضافات", clothes: "الملابس", temper: "الطبع" },
    parts: { skin: "البشرة", shape: "الشكل", nose: "الأنف", marks: "تفاصيل", hair: "التسريحة", hairColor: "لون الشعر", beard: "اللحية", brows: "الحاجبان", eyes: "العينان", iris: "لون العينين", glasses: "النظارات", mouth: "الفم", hat: "على الرأس", hatColor: "لونه", ears: "الأذنان", clothes: "الملابس", cloth: "اللون", back: "الخلفية" },
    moods: { calm: "هدوء", think: "تفكير", happy: "فرح", hurt: "آخ!", smug: "مكر", mad: "غضب" },
    tempers: {
      sunny: { name: "مرح", note: "يضحك ويوزّع من جديد." },
      cool: { name: "بارد الأعصاب", note: "يرفع حاجبًا واحدًا، لا أكثر." },
      drama: { name: "درامي", note: "كل جولة خاسرة مأساة من خمسة فصول." },
      fierce: { name: "شرس", note: "يعضّ على أسنانه ولا ينسى شيئًا." },
      shy: { name: "خجول", note: "يحمرّ وجهه إذا فاز، وإذا خسر أيضًا." },
      cheeky: { name: "مشاكس", note: "يُخرج لسانه، خاصة في اللحظة الخطأ." },
    },
  },
};

export const faceWords = (): FaceWords => WORDS[lang()];
