// The final screen's Share: the picture first, then the phone's share sheet
// (or a download, where a browser cannot share files).
import { useEffect, useRef, useState } from "react";
import { shareWords } from "../i18n/share";
import { play } from "../audio/sound";
import { Modal } from "./modals";
import { Spark } from "./icons";
import { canSharePictures, drawShareCard, sharePicture, type ShareMatch } from "./sharecard";

/** Where friends can play: this page, without the protocol or a query. */
export const playLink = () => `${location.host}${location.pathname}`.replace(/\/$/, "");

export function SharePreview({ match, onClose }: { match: ShareMatch; onClose: () => void }) {
  const words = shareWords();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [picture, setPicture] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let live = true;
    void drawShareCard(match).then((c) => {
      if (!live) return;
      canvas.current = c;
      setPicture(c.toDataURL("image/png"));
    });
    return () => {
      live = false;
    };
    // One picture per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const send = async () => {
    if (!canvas.current) return;
    play("click");
    const done = await sharePicture(canvas.current, `${words.text} ${match.link}`);
    if (done === "saved") setSaved(true);
  };
  return (
    <Modal title={words.title} onClose={onClose}>
      <div className="share-preview">
        {picture ? <img src={picture} alt={words.title} /> : <span className="share-wait"><Spark size={14} /></span>}
      </div>
      <div className="row-actions share-actions">
        <button className="btn primary" disabled={!picture} onClick={() => void send()}>
          {canSharePictures() ? words.send : words.save}
        </button>
      </div>
      {saved && <p className="share-saved" role="status">{words.saved}</p>}
    </Modal>
  );
}
