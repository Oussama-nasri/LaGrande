import type { Contract } from "../engine/protocol";
import type { DealResult, Snapshot } from "../game/controller";
import { GameSigil, Spark } from "./icons";

const ORDINAL = ["1st", "2nd", "3rd", "4th"];

function pointsClass(p: number) {
  return p > 0 ? "pts bad" : p < 0 ? "pts good" : "pts";
}
const fmt = (p: number) => (p > 0 ? `+${p}` : `${p}`);

export function ContractPicker({ snap, onChoose }: { snap: Snapshot; onChoose: (c: Contract) => void }) {
  const view = snap.state!.view;
  return (
    <div className="picker" role="dialog" aria-label="Choose a game">
      <div className="picker-head">
        <div className="eyebrow">You are the master · your points count double</div>
        <h2>Which sky tonight?</h2>
        <p>Study your hand below, then choose one of the games still open.</p>
      </div>
      <div className="picker-grid">
        {snap.contracts.map((c) => {
          const available = view.remaining.includes(c.id);
          const ladder = c.id === "jacks_ladder";
          return (
            <button
              key={c.id}
              className={`game-card ${available ? "" : "played"} ${ladder ? "ladder" : ""}`}
              disabled={!available}
              onClick={() => onChoose(c.id)}
            >
              <span className="game-no">{["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][c.index]}</span>
              <GameSigil id={c.id} />
              <span className="game-name">{c.name}</span>
              <span className="game-desc">{c.description}</span>
              <span className="game-total">
                {available ? (ladder ? "−200 if out first" : `${c.base_total} pts in the sky`) : "Already observed"}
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
        <div className="eyebrow">Deal {result.dealNumber} of 32 · the piles are revealed</div>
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
}: {
  snap: Snapshot;
  onAgain: () => void;
  onMenu: () => void;
  onScores: () => void;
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
        <div className="row-actions">
          <button className="btn" onClick={onScores}>Score sheet</button>
          <button className="btn" onClick={onMenu}>Menu</button>
          <button className="btn primary" onClick={onAgain}>Play again</button>
        </div>
      </div>
    </div>
  );
}
