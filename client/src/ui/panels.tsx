import { useState } from "react";
import type { Contract } from "../engine/protocol";
import type { DealResult, Snapshot } from "../game/controller";
import { GameSigil, Spark } from "./icons";
import { MatchReportBlock } from "./stats";
import { gameDesc, gameName, t } from "../i18n";


function pointsClass(p: number) {
  return p > 0 ? "pts bad" : p < 0 ? "pts good" : "pts";
}
const fmt = (p: number) => (p > 0 ? `+${p}` : `${p}`);

export function ContractPicker({ snap, onChoose, remaining }: { snap: Snapshot; onChoose: (c: Contract) => void; remaining?: Contract[] }) {
  const open = remaining ?? snap.state!.view.remaining;
  return (
    <div className="picker panel" role="dialog" aria-label={t("picker.title")}>
      <div className="picker-head">
        <h2>{t("picker.title")}</h2>
        <div className="eyebrow">{t("picker.sub")}</div>
      </div>
      <div className="picker-grid">
        {snap.contracts.map((c) => {
          const available = open.includes(c.id);
          const ladder = c.id === "jacks_ladder";
          return (
            <button
              key={c.id}
              className={`game-card ${available ? "" : "played"} ${ladder ? "ladder" : ""}`}
              disabled={!available}
              onClick={() => onChoose(c.id)}
            >
              <span className="game-no">{c.index + 1}</span>
              <GameSigil id={c.id} />
              <span className="game-name">{gameName(c.id)}</span>
              <span className="game-desc">{gameDesc(c.id)}</span>
              <span className="game-total">
                {available ? (ladder ? t("picker.ladder") : t("picker.inPlay", c.base_total)) : t("picker.played")}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DealResultPanel({ snap, result, onContinue }: { snap: Snapshot; result: DealResult; onContinue: () => void }) {
    const order = [0, 1, 2, 3].sort((a, b) => result.totals[a] - result.totals[b]);
  return (
    <div className="scrim">
      <div className="panel result" role="dialog" aria-label={t("result.aria")}>
        <div className="eyebrow">{t("result.eyebrow", result.dealNumber)}</div>
        <h2>{gameName(result.contract)}</h2>
        {result.sweptBy !== null && (
          <p className="sweep-note">
            <Spark size={12} /> {t("result.swept", snap.names[result.sweptBy], result.sweptBy === snap.me)} <Spark size={12} />
          </p>
        )}
        {result.resets.map(({ seat, from }) => (
          <p key={seat} className="sweep-note">
            <Spark size={12} /> {t("result.reset", snap.names[seat], seat === snap.me, from)} <Spark size={12} />
          </p>
        ))}
        <table className="result-table">
          <thead>
            <tr><th /><th>{t("result.thisDeal")}</th><th>{t("result.total")}</th></tr>
          </thead>
          <tbody>
            {order.map((seat) => {
              const reset = result.resets.find((r) => r.seat === seat);
              return (
              <tr key={seat} className={seat === snap.me ? "me" : ""}>
                <td>
                  {snap.names[seat]}
                  {seat === result.master && <span className="tag">{t("result.masterTag")}</span>}
                </td>
                <td className={pointsClass(result.points[seat])}>{fmt(result.points[seat])}</td>
                <td className="total">{reset && <s className="reset-from">{reset.from}</s>}{result.totals[seat]}</td>
              </tr>
              );
            })}
          </tbody>
        </table>
        <button className="btn primary" autoFocus onClick={onContinue}>
          {result.dealNumber >= 32 ? t("result.final") : t("result.next")} <kbd>Enter</kbd>
        </button>
      </div>
    </div>
  );
}

export function MatchEndPanel({
  snap,
  onAgain,
  onMenu,
  onScores,
  onStats,
}: {
  snap: Snapshot;
  onAgain: () => void;
  onMenu: () => void;
  onScores: () => void;
  onStats: () => void;
}) {
  const { totals, winners } = snap.matchEnd!;
  const order = [0, 1, 2, 3].sort((a, b) => totals[a] - totals[b]);
  const won = winners.includes(snap.me);
  // With friends, only the host starts the rematch.
  const room = snap.online?.room;
  const waiting = room && room.host !== snap.me ? room.seats[room.host]?.name ?? "" : null;
  return (
    <div className="scrim">
      <div className="panel finale" role="dialog" aria-label={t("end.aria")}>
        <div className="eyebrow">{t("end.eyebrow")}</div>
        <h2 className="finale-title">{won ? (winners.length > 1 ? t("end.shared") : t("end.youWin")) : t("end.theyWin", winners.map((w) => snap.names[w]))}</h2>
        <ol className="standings">
          {order.map((seat, i) => (
            <li key={seat} className={`${seat === snap.me ? "me" : ""} ${winners.includes(seat) ? "winner" : ""}`}>
              <span className="place">{t("ordinal", i + 1)}</span>
              <span className="who">{snap.names[seat]}</span>
              <span className="total">{totals[seat]}</span>
            </li>
          ))}
        </ol>
        {snap.matchReport && <MatchReportBlock report={snap.matchReport} onStats={onStats} />}
        <div className="row-actions">
          <button className="btn" onClick={onScores}>{t("end.scores")}</button>
          <button className="btn" onClick={onMenu}>{t("end.menu")}</button>
          {waiting === null ? (
            <button className="btn primary" onClick={onAgain}>{t("end.again")}</button>
          ) : (
            <span className="wait-host">{t("online.waitHost", waiting)}</span>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * A small panel in the table's empty top-right corner: the current master's
 * eight games, with the ones already played ticked off and the one in play lit.
 */
export function MasterGames({ snap }: { snap: Snapshot }) {
  // On phones the panel folds to its title; a tap opens it.
  const [open, setOpen] = useState(false);
  const view = snap.state?.view;
  if (!view || snap.contracts.length === 0) return null;
  const master = view.master;
  const current = view.phase === "playing" ? view.contract : null;
  const played = snap.contracts.filter((c) => !view.remaining.includes(c.id) && c.id !== current).length;
  const title = master === snap.me ? t("mg.yours") : t("mg.theirs", snap.names[master]);
  return (
    <aside className={`master-games${open ? " open" : ""}`} aria-label={title}>
      <button type="button" className="mg-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="mg-title">{title}</span>
        <span className="mg-count">{played}/8</span>
      </button>
      <div className="mg-grid">
        {snap.contracts.map((c) => {
          const now = c.id === current;
          const done = !now && !view.remaining.includes(c.id);
          const state = now ? "now" : done ? "done" : "open";
          return (
            <div key={c.id} className={`mg-tile ${state}`} title={`${gameName(c.id)}${now ? t("mg.inPlay") : done ? t("mg.played") : ""}`}>
              <GameSigil id={c.id} size={2} className="mg-sigil" />
              {done && <span className="mg-tick" aria-hidden>✓</span>}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
