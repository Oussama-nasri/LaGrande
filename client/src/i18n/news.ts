// The words around the patch notes. The notes themselves are in releases.json.
import { lang, type Lang } from ".";
import type { NoteKind } from "../game/releases";

interface NewsWords {
  title: string;
  /** In the menu, until the notes have been opened. */
  updated: (version: string) => string;
  /** In the settings. */
  version: (version: string) => string;
  kinds: Record<NoteKind, string>;
}

const WORDS: Record<Lang, NewsWords> = {
  en: {
    title: "What's new",
    updated: (v) => `New version ${v}: see what changed`,
    version: (v) => `Version ${v}`,
    kinds: { new: "New", changed: "Changed", removed: "Removed", fixed: "Fixed" },
  },
  es: {
    title: "Novedades",
    updated: (v) => `Nueva versión ${v}: mira qué ha cambiado`,
    version: (v) => `Versión ${v}`,
    kinds: { new: "Nuevo", changed: "Cambio", removed: "Eliminado", fixed: "Arreglo" },
  },
  pt: {
    title: "Novidades",
    updated: (v) => `Nova versão ${v}: veja o que mudou`,
    version: (v) => `Versão ${v}`,
    kinds: { new: "Novo", changed: "Mudança", removed: "Removido", fixed: "Correção" },
  },
  fr: {
    title: "Nouveautés",
    updated: (v) => `Nouvelle version ${v} : vois ce qui a changé`,
    version: (v) => `Version ${v}`,
    kinds: { new: "Nouveau", changed: "Modifié", removed: "Retiré", fixed: "Corrigé" },
  },
  de: {
    title: "Neuigkeiten",
    updated: (v) => `Neue Version ${v}: Sieh, was sich geändert hat`,
    version: (v) => `Version ${v}`,
    kinds: { new: "Neu", changed: "Geändert", removed: "Entfernt", fixed: "Behoben" },
  },
  ar: {
    title: "الجديد",
    updated: (v) => `إصدار جديد ${v}: اطّلع على ما تغيّر`,
    version: (v) => `الإصدار ${v}`,
    kinds: { new: "جديد", changed: "تغيير", removed: "إزالة", fixed: "إصلاح" },
  },
};

export const newsWords = (): NewsWords => WORDS[lang()];
