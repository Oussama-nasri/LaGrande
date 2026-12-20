// Writing to friends in an online room: in the waiting room, from a button in
// the bar during a match, and on the final screen.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MAX_TEXT, type Controller, type OnlineView, type Snapshot } from "../game/controller";
import type { RoomInfo } from "../engine/protocol";
import { chatWords } from "../i18n/chat";
import { t } from "../i18n";
import { OwnFace } from "./facemaker";

/** Somebody else is (or was) in the room, so there is a point in writing. */
const hasCompany = (room: RoomInfo) => room.seats.some((s, i) => i !== room.you && s.kind === "human");

/** The writer's face today, if the seat is still theirs. */
function faceOf(room: RoomInfo, seat: number, name: string): string {
  const s = room.seats[seat];
  return s?.kind === "human" && s.name === name ? s.face ?? "" : "";
}

/** The messages and the field to write one. */
export function ChatBox({ controller, online, focus = false }: { controller: Controller; online: OnlineView; focus?: boolean }) {
  const words = chatWords();
  const room = online.room!;
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLOListElement>(null);
  const field = useRef<HTMLInputElement>(null);
  // The newest message stays in view.
  useLayoutEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [online.chat, online.waiting]);
  // On a phone, focus would throw the keyboard over the table: a tap asks for it.
  useEffect(() => {
    if (focus && !matchMedia("(pointer: coarse)").matches) field.current?.focus({ preventScroll: true });
  }, [focus]);
  const company = hasCompany(room);
  if (!company && !online.chat.length) return <p className="chat-empty">{words.alone}</p>;
  return (
    // Keys typed here are words, not shortcuts for the table.
    <div className="chat-box" onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}>
      <ol className="chat-log" ref={log} role="log" aria-label={words.title} tabIndex={0}>
        {!online.chat.length && !online.waiting.length && <li className="chat-empty">{words.empty}</li>}
        {online.chat.map((l, i) => {
          const mine = l.seat === room.you && l.name === room.seats[room.you]?.name;
          const same = i > 0 && online.chat[i - 1].seat === l.seat && online.chat[i - 1].name === l.name;
          return (
            <li key={`${l.at}:${l.seat}:${i}`} className={`chat-line${mine ? " mine" : ""}${same ? " same" : ""}`}>
              {!mine && !same && <OwnFace code={faceOf(room, l.seat, l.name)} size={1} />}
              {!mine && !same && <b dir="auto">{l.name}</b>}
              <span dir="auto">{l.text}</span>
            </li>
          );
        })}
        {online.waiting.map((text, i) => (
          <li key={`w${i}`} className="chat-line mine waiting">
            <span dir="auto">{text}</span>
            <small>{words.sending}</small>
          </li>
        ))}
      </ol>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (controller.sendChat(draft)) setDraft("");
          field.current?.focus({ preventScroll: true });
        }}
      >
        <input ref={field} value={draft} maxLength={MAX_TEXT} onChange={(e) => setDraft(e.target.value)} placeholder={words.write} aria-label={words.write} dir="auto" autoComplete="off" enterKeyHint="send" />
        <button className="btn blue" type="submit" disabled={!draft.trim()}>{words.send}</button>
      </form>
    </div>
  );
}

/** Opens the chat, and counts what came since it was last open. */
export function ChatButton({ controller, snap, label = false }: { controller: Controller; snap: Snapshot; label?: boolean }) {
  const online = snap.online;
  if (!online?.room || (!hasCompany(online.room) && !online.chat.length)) return null;
  const words = chatWords(), n = online.unread;
  return (
    <button className={`${label ? "btn" : "chip icon"} chat-btn`} aria-expanded={online.chatOpen} aria-label={n ? words.unread(n) : words.title} title={words.title} onClick={() => controller.toggleChat()}>
      <Bubble />
      {label && <span>{words.title}</span>}
      {n > 0 && <i className="chat-count" aria-hidden key={n}>{n > 9 ? "9+" : n}</i>}
    </button>
  );
}

/** The chat over a match, under the bar: out of the way of the hand, and of a phone's keyboard. */
export function ChatPanel({ controller, online }: { controller: Controller; online: OnlineView }) {
  const words = chatWords();
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && controller.toggleChat(false);
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [controller]);
  if (!online.room) return null;
  return (
    <section className="chat-panel panel" aria-label={words.title}>
      <header>
        <h3>{words.title}</h3>
        <button className="chip icon" onClick={() => controller.toggleChat(false)} aria-label={words.close} title={words.close}>✕</button>
      </header>
      {online.link !== "open" && <p className="chat-offline" role="status">{t("online.reconnecting")}</p>}
      <ChatBox controller={controller} online={online} focus />
    </section>
  );
}

const Bubble = () => (
  <svg viewBox="0 0 12 12" width="18" height="18" fill="currentColor" shapeRendering="crispEdges" aria-hidden>
    <path fillRule="evenodd" d="M2 1h8v1h1v6h-1v1H6v1H5v1H3V9H2V8H1V2h1zM3 4v2h1V4zM5 4v2h2V4zM8 4v2h1V4z" />
  </svg>
);
