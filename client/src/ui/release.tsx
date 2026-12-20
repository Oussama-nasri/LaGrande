// The Alpha sign and the version, on the logo and at the table, and the patch
// notes behind them.
import { useEffect } from "react";
import { RELEASES, VERSION, readNews } from "../game/releases";
import { lang } from "../i18n";
import { newsWords } from "../i18n/news";
import { Modal } from "./modals";

export const STAGE = "Alpha";

/** Latin letters in every language, like the logo. With `onOpen` it opens the patch notes. */
export function Release({ className, onOpen }: { className: string; onOpen?: () => void }) {
  const label = <><b>{STAGE}</b> <span>v{VERSION}</span></>;
  if (!onOpen) return <span className={`release ${className}`} dir="ltr">{label}</span>;
  const title = newsWords().title;
  return (
    <button type="button" className={`release ${className}`} dir="ltr" onClick={onOpen} title={title} aria-label={`${STAGE} v${VERSION}: ${title}`}>
      {label}
    </button>
  );
}

/** What changed in each version, newest first. */
export function NewsModal({ onClose }: { onClose: () => void }) {
  const words = newsWords();
  useEffect(readNews, []);
  // Western digits, as everywhere in the game. The date is a day, not a moment.
  const day = new Intl.DateTimeFormat(`${lang()}-u-nu-latn`, { dateStyle: "long", timeZone: "UTC" });
  return (
    <Modal title={words.title} onClose={onClose}>
      {RELEASES.map((r) => (
        <section key={r.version} className="news-release">
          <h3>
            <bdi>{r.version}</bdi>
            <time dateTime={r.date}>{day.format(new Date(r.date))}</time>
          </h3>
          <ul>
            {r.notes.map((n, i) => (
              <li key={i}>
                <span className={`tag news-${n.kind}`}>{words.kinds[n.kind]}</span>
                <span>{n.text[lang()]}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Modal>
  );
}
