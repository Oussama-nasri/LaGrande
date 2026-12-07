import { useState } from "react";
import type { Contract } from "../engine/protocol";
import type { DealResult, Snapshot } from "../game/controller";
import { GameSigil, Spark } from "./icons";
import { MatchReportBlock } from "./stats";

const ORDINAL = ["1st", "2nd", "3rd", "4th"];

function pointsClass(p: number) {
  return p > 0 ? "pts bad" : p < 0 ? "pts good" : "pts";
}
const fmt = (p: number) => (p > 0 ? `+${p}` : `${p}`);

export function ContractPicker({ snap, onChoose, remaining }: { snap: Snapshot; onChoose: (c: Contract) => void; remaining?: Contract[] }) {
  const open = remaining ?? snap.state!.view.remaining;
  return (
    <div className="picker panel" role="dialog" aria-label="Choose a game">
      <div className="picker-head">
        <h2>Choose a game</h2>
        <div className="eyebrow">Your hand is below · you are the master, your points count double</div>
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
              <span className="game-name">{c.name}</span>
              <span className="game-desc">{c.description}</span>
              <span className="game-total">
                {available ? (ladder ? "−200 if out first" : `${c.base_total} pts in play`) : "Played"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DealResultPanel({ snap, result, onContinue }: { snap: Snapshot; result: DealResult; onContinue: () => void }) {
  const info = snap.contracts.find((c) => c.id === result.contract);
  const order = [0, 1, 2, 3].sort((a, b) => result.totals[a] - result.totals[b]);
  return (
    <div className="scrim">
      <div className="panel result" role="dialog" aria-label="Deal result">
        <div className="eyebrow">Deal {result.dealNumber} of 32 · piles revealed</div>
        <h2>{info?.name}</h2>
        {result.sweptBy !== null && (
          <p className="sweep-note">
            <Spark size={12} /> {result.sweptBy === 0 ? "You" : snap.names[result.sweptBy]} took all 32 cards <Spark size={12} />
          </p>
        )}
        <table className="result-table">
          <thead>
            <tr><th /><th>This deal</th><th>Total</th></tr>
          </thead>
          <tbody>
            {order.map((seat) => (
              <tr key={seat} className={seat === 0 ? "me" : ""}>
                <td>
                  {snap.names[seat]}
                  {seat === result.master && <span className="tag">master ×2</span>}
                </td>
                <td className={pointsClass(result.points[seat])}>{fmt(result.points[seat])}</td>
                <td className="total">{result.totals[seat]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <button className="btn primary" autoFocus onClick={onContinue}>
          {result.dealNumber >= 32 ? "See the result" : "Next deal"} <kbd>Enter</kbd>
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
  const won = winners.includes(0);
  return (
    <div className="scrim">
      <div className="panel finale" role="dialog" aria-label="Match result">
        <div className="eyebrow">Thirty-two deals played</div>
        <h2 className="finale-title">{won ? (winners.length > 1 ? "A shared victory" : "You win La Grande") : `${winners.map((w) => snap.names[w]).join(" & ")} ${winners.length > 1 ? "win" : "wins"}`}</h2>
        <ol className="standings">
          {order.map((seat, i) => (
            <li key={seat} className={`${seat === 0 ? "me" : ""} ${winners.includes(seat) ? "winner" : ""}`}>
              <span className="place">{ORDINAL[i]}</span>
              <span className="who">{snap.names[seat]}</span>
              <span className="total">{totals[seat]}</span>
            </li>
          ))}
        </ol>
        {snap.matchReport && <MatchReportBlock report={snap.matchReport} onStats={onStats} />}
        <div className="row-actions">
          <button className="btn" onClick={onScores}>Score sheet</button>
          <button className="btn" onClick={onMenu}>Menu</button>
          <button className="btn primary" onClick={onAgain}>Play again</button>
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
  const name = master === 0 ? "Your" : `${snap.names[master]}'s`;
  return (
    <aside className={`master-games${open ? " open" : ""}`} aria-label={`${name} games`}>
      <button type="button" className="mg-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="mg-title">{name} games</span>
        <span className="mg-count">{played}/8</span>
      </button>
      <div className="mg-grid">
        {snap.contracts.map((c) => {
          const now = c.id === current;
          const done = !now && !view.remaining.includes(c.id);
          const state = now ? "now" : done ? "done" : "open";
          return (
            <div key={c.id} className={`mg-tile ${state}`} title={`${c.name}${now ? " (in play)" : done ? " (played)" : ""}`}>
              <GameSigil id={c.id} size={2} className="mg-sigil" />
              {done && <span className="mg-tick" aria-hidden>✓</span>}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
