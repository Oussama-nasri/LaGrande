import { useEffect, useState } from "react";
import type { Controller, OnlineView, Snapshot } from "../game/controller";
import type { RoomInfo } from "../engine/protocol";
import { playerName, t } from "../i18n";
import { rivalsAt } from "../game/rivals";
import { chatWords } from "../i18n/chat";
import { faceWords } from "../i18n/face";
import { decode } from "./avatar";
import { ChatBox } from "./chat";
import { OwnFace } from "./facemaker";
import { Face } from "./faces";
import { Spark } from "./icons";

/** Seconds before an absent player's seat may go to a bot (the server checks it too). */
const TAKEOVER_AFTER_S = 30;

/** Re-renders once a second while `on`, for countdowns. */
function useTicker(on: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [on]);
}

/** Seconds a seat's player has been gone, counted from when the seating arrived. */
function awaySeconds(online: OnlineView, seat: number): number | null {
  const ms = online.room?.seats[seat]?.away_ms;
  return ms == null ? null : Math.floor((ms + Date.now() - online.receivedAt) / 1000);
}

function LinkStatus({ controller, online }: { controller: Controller; online: OnlineView }) {
  if (online.link === "open") return null;
  return (
    <p className={`link-status ${online.link}`} role="status">
      {online.link === "connecting" ? t("online.connecting") : online.link === "reconnecting" ? t("online.reconnecting") : t("online.unreachable")}
      {online.link === "unreachable" && (
        <button className="chip" onClick={() => controller.retryOnline()}>{t("online.retry")}</button>
      )}
    </p>
  );
}

/** The friends screen: open or join a room, then wait in it for the host to start. */
export function OnlineScreen({ controller, snap, onFace }: { controller: Controller; snap: Snapshot; onFace: () => void }) {
  const online = snap.online;
  if (!online) return null;
  return (
    <div className="online-screen">
      <section className="panel online-panel" aria-label={t("online.title")}>
        <div className="panel-title">{t("online.title")}</div>
        <LinkStatus controller={controller} online={online} />
        {online.room ? (
          <Lobby controller={controller} room={online.room} online={online} onFace={onFace} />
        ) : (
          <EntryForm controller={controller} snap={snap} online={online} onFace={onFace} />
        )}
      </section>
    </div>
  );
}

function EntryForm({ controller, snap, online, onFace }: { controller: Controller; snap: Snapshot; online: OnlineView; onFace: () => void }) {
  const words = faceWords();
  const [code, setCode] = useState(online.code);
  useEffect(() => setCode(online.code), [online.code]);
  const ready = online.link === "open" && !online.pending;
  return (
    <>
      <p className="online-intro">{t("online.intro")}</p>
      {/* Who friends will see: a face and a name. */}
      <div className="who-am-i">
        <button type="button" className="face-btn" onClick={onFace} title={decode(snap.settings.face) ? words.edit : words.make} aria-label={decode(snap.settings.face) ? words.edit : words.make}>
          <OwnFace code={snap.settings.face} size={3} />
        </button>
        <label className="field">
          <span className="label">{t("menu.name")}</span>
          <input
            value={snap.settings.name}
            maxLength={14}
            onChange={(e) => controller.updateSettings({ name: e.target.value })}
            placeholder={playerName("")}
            dir="auto"
            autoFocus={!snap.settings.name}
          />
        </label>
      </div>
      <button className="btn primary big wide" disabled={!ready} onClick={() => controller.createRoom()}>
        {t("online.create")}
      </button>
      <div className="online-or"><span>{t("online.or")}</span></div>
      <form
        className="join-row"
        onSubmit={(e) => {
          e.preventDefault();
          controller.joinRoom(code);
        }}
      >
        <label className="field">
          <span className="label">{t("online.code")}</span>
          <input
            className="code-input"
            value={code}
            maxLength={6}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            placeholder="ABCDE"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
          />
        </label>
        <button className="btn blue" type="submit" disabled={!ready || code.length < 4}>{t("online.join")}</button>
      </form>
      <div className="row-actions">
        <button className="btn" onClick={() => controller.leaveRoom()}>{t("online.back")}</button>
      </div>
    </>
  );
}

function Lobby({ controller, room, online, onFace }: { controller: Controller; room: RoomInfo; online: OnlineView; onFace: () => void }) {
  const words = faceWords();
  const [quick, setQuick] = useState(true);
  const me = room.you;
  const isHost = room.host === me;
  const humans = room.seats.filter((s) => s.kind === "human").length;
  const empty = room.seats.filter((s) => s.kind !== "human").length;
  useTicker(room.seats.some((s) => s.away_ms != null));
  const hostName = room.seats[room.host]?.name ?? "";
  return (
    <>
      <div className="room-code-block">
        <span className="label">{t("online.code")}</span>
        <div className="room-code" dir="ltr">
          {[...room.room].map((ch, i) => <span key={i}>{ch}</span>)}
        </div>
        <button className="btn blue" onClick={() => controller.copyInvite()}>{t("online.invite")}</button>
        <p className="muted small">{t("online.share")}</p>
      </div>

      <div className="seat-head">
        <span className="label">{t("online.players", humans)}</span>
      </div>
      <ol className="seat-list">
        {room.seats.map((seat, i) => {
          const away = awaySeconds(online, i);
          const rival = rivalsAt(room)[i];
          return (
            <li key={i} className={`seat-row ${seat.kind}${i === me ? " me" : ""}${seat.kind === "human" && !seat.connected ? " away" : ""}`}>
              <span className="seat-no">{i + 1}</span>
              {rival !== null && <Face who={rival} size={1.5} />}
              {seat.kind === "human" && i !== me && <OwnFace code={seat.face ?? ""} size={1.5} />}
              {i === me && (
                <button type="button" className="face-btn small" onClick={onFace} title={words.edit} aria-label={words.edit}>
                  <OwnFace code={seat.face ?? ""} size={1.5} />
                </button>
              )}
              <span className="seat-name" dir="auto">
                {seat.kind === "human" ? seat.name : t("online.empty")}
              </span>
              <span className="seat-tags">
                {i === me && <span className="tag">{t("online.youTag")}</span>}
                {i === room.host && <span className="tag gold">{t("online.hostTag")}</span>}
                {seat.kind === "human" && !seat.connected && <span className="tag red">{t("online.awayTag")}</span>}
                {seat.standin && <span className="tag">{t("online.standinTag")}</span>}
              </span>
              {seat.kind === "human" && !seat.connected && i !== me && (
                <TakeoverButton controller={controller} seat={i} away={away} />
              )}
            </li>
          );
        })}
      </ol>

      <div className="lobby-chat">
        <span className="label">{chatWords().title}</span>
        <ChatBox controller={controller} online={online} />
      </div>

      {isHost ? (
        <>
          <div className="segmented length-pick" role="radiogroup" aria-label={t("menu.newMatch")}>
            {[true, false].map((q) => (
              <button key={String(q)} role="radio" aria-checked={quick === q} className={quick === q ? "on" : ""} onClick={() => setQuick(q)}>
                {q ? t("menu.quick") : t("menu.grand")}
                <small>{q ? t("menu.quickNote") : t("menu.grandNote")}</small>
              </button>
            ))}
          </div>
          <button className="btn primary big wide" disabled={online.link !== "open"} onClick={() => controller.startOnline(quick)}>
            {t("online.start", empty)}
          </button>
        </>
      ) : (
        <p className="wait-host"><Spark size={8} /> {t("online.waitHost", hostName)} <Spark size={8} /></p>
      )}
      <div className="row-actions">
        <button className="btn" onClick={() => controller.leaveRoom()}>{t("online.leave")}</button>
      </div>
    </>
  );
}

function TakeoverButton({ controller, seat, away }: { controller: Controller; seat: number; away: number | null }) {
  const left = Math.max(0, TAKEOVER_AFTER_S - (away ?? 0));
  return (
    <button className="chip" disabled={left > 0} onClick={() => controller.takeover(seat)}>
      {left > 0 ? t("online.takeoverIn", left) : t("online.takeover")}
    </button>
  );
}

/** During a match with friends: a lost connection, ours or someone else's. */
export function OnlineDock({ controller, snap }: { controller: Controller; snap: Snapshot }) {
  const online = snap.online;
  const room = online?.room;
  const absent = room ? room.seats.map((s, i) => ({ s, i })).filter(({ s, i }) => i !== room.you && s.kind === "human" && !s.connected && !s.standin) : [];
  useTicker(absent.length > 0);
  if (!online || (online.link === "open" && absent.length === 0)) return null;
  return (
    <div className="online-dock panel" role="status">
      <LinkStatus controller={controller} online={online} />
      {online.link === "open" &&
        absent.map(({ s, i }) => (
          <div key={i} className="dock-row">
            <span dir="auto">{t("online.away", s.name ?? "")}</span>
            <TakeoverButton controller={controller} seat={i} away={awaySeconds(online, i)} />
          </div>
        ))}
    </div>
  );
}
