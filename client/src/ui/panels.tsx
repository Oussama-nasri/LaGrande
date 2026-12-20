import { ChatButton } from "./chat";
import { Characters } from "../game/rivals";
import { Face } from "./faces";
import { Word } from "./rivals";
import { useEffect, useState, type CSSProperties } from "react";
import type { Contract } from "../engine/protocol";
import type { Controller, DealResult, Snapshot } from "../game/controller";
import { GameSigil, PixelArt, Spark } from "./icons";
import { MARK_ART, MARKS_FROM_DEAL } from "../game/marks";
import { MatchReportBlock } from "./stats";
import { Sticker, stickerFor } from "./stickers";
import { play } from "../audio/sound";
import { DealAdvice, OwlOffer } from "./owl";
import { placeOf } from "../game/stats";
import { gameDesc, gameName, t } from "../i18n";
import { Words } from "../i18n/Rich";
import { shareWords } from "../i18n/share";
import { SharePreview, playLink } from "./share";

/** Seconds between two reveals on the final screen. */
const REVEAL_S = 0.75;


/** Green for a clean deal (0 or less), red for points taken. */
function pointsClass(p: number) {
  return p > 0 ? "pts bad" : "pts good";
}
const fmt = (p: number) => (p > 0 ? `+${p}` : `${p}`);

export function ContractPicker({ snap, onChoose, remaining }: { snap: Snapshot; onChoose: (c: Contract) => void; remaining?: Contract[] }) {
  const view = snap.state?.view;
  const open = remaining ?? view!.remaining;
  // Jack's Ladder is not part of a quick match.
  const games = !remaining && view!.total_deals < 32 ? snap.contracts.filter((c) => c.id !== "jacks_ladder") : snap.contracts;
  return (
    <div className={`picker panel${snap.settings.help === "full" ? " helped" : ""}`} role="dialog" aria-label={t("picker.title")}>
      <div className="picker-head">
        <h2>{t("picker.title")}</h2>
        <div className="eyebrow">{t("picker.sub")}</div>
      </div>
      <div className="picker-grid">
        {games.map((c) => {
          const available = open.includes(c.id);
          const ladder = c.id === "jacks_ladder";
          return (
            <button
              key={c.id}
              className={`game-card tone-${c.id} ${available ? "" : "played"} ${ladder ? "ladder" : ""} ${c.id === "la_grande" ? "grande" : ""} ${!remaining && snap.suggested === c.id ? "suggested" : ""}`}
              disabled={!available}
              onClick={() => onChoose(c.id)}
            >
              <span className="game-no">{c.index + 1}</span>
              <GameSigil id={c.id} />
              <span className="game-name">{gameName(c.id)}</span>
              <span className="game-desc"><Words text={gameDesc(c.id)} /></span>
              <span className="game-total">
                {available ? (ladder ? t("picker.ladder") : t("picker.inPlay", c.base_total)) : t("picker.played")}
              </span>
              {!remaining && snap.suggested === c.id && <span className="game-tip"><Spark size={6} /> {t("picker.suggested")}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The seat with the lowest total, if nobody shares it. */
function soleLeader(totals: number[]): number | null {
  const best = Math.min(...totals);
  return totals.filter((p) => p === best).length === 1 ? totals.indexOf(best) : null;
}

/** Match totals that go back to 0 when hit exactly (the engine's `RESET_TOTALS`). */
const RESET_TOTALS = [500, 1000, 1500];
/** The reminder about them starts this many points below. */
const NEAR_RESET = 120;

export function DealResultPanel({ controller, snap, result, onContinue }: { controller: Controller; snap: Snapshot; result: DealResult; onContinue: () => void }) {
  const { totals } = result;
  const order = [0, 1, 2, 3].sort((a, b) => totals[a] - totals[b]);
  // The crown: who leads alone now, and who did before this deal.
  const before = totals.map((total, s) => (result.resets.find((r) => r.seat === s)?.from ?? total) - result.points[s]);
  const king = soleLeader(totals);
  const stolen = result.dealNumber > MARKS_FROM_DEAL && result.dealNumber < result.totalDeals && king !== null && king !== soleLeader(before);
  const worst = Math.max(...totals);
  const last = result.dealNumber >= MARKS_FROM_DEAL && totals.filter((p) => p === worst).length === 1 ? totals.indexOf(worst) : null;
  const mine = totals[snap.me];
  const faces = controller.faces;
  const goal = result.dealNumber < result.totalDeals ? RESET_TOTALS.find((r) => mine < r && r - mine <= NEAR_RESET) : undefined;
  return (
    <div className="scrim">
      <div className={`panel result tone-${result.contract}`} role="dialog" aria-label={t("result.aria")}>
        <ChatButton controller={controller} snap={snap} />
        {/* Only this part scrolls: the button under it is always in sight. */}
        <div className="result-body">
          <div className="result-scores">
            <div className="eyebrow">{t("result.eyebrow", result.dealNumber, result.totalDeals)}</div>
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
            {stolen && (
              <p className="crown-note">
                <PixelArt art={MARK_ART.crown} size={2} /> {t("result.crown", snap.names[king], king === snap.me)}
              </p>
            )}
            <table className="result-table">
              <thead>
                <tr><th /><th>{t("result.thisDeal")}</th><th>{t("result.total")}</th></tr>
              </thead>
              <tbody>
                {order.map((seat) => {
                  const reset = result.resets.find((r) => r.seat === seat);
                  const mark = result.marks[seat];
                  return (
                  <tr key={seat} className={seat === snap.me ? "me" : ""}>
                    <td>
                      <div className="result-who">
                        {/* The sign sits on the face's shoulder, as on the table. */}
                        <span className={`seat-badge${faces[seat] === null ? " bare" : ""}`}>
                          {faces[seat] !== null && <Face who={faces[seat]} mood={Characters.dealMood(result.points, seat)} size={1.5} />}
                          {mark ? <span className="mark" title={t(`mark.${mark}`)}><PixelArt art={MARK_ART[mark]} size={2} /></span> : seat === last && <Sticker id="potato" size={1} />}
                        </span>
                        <span className="result-name">
                          {snap.names[seat]}
                          {seat === result.master && <span className="tag">{t("result.masterTag")}</span>}
                        </span>
                      </div>
                    </td>
                    <td className={pointsClass(result.points[seat])}>{fmt(result.points[seat])}</td>
                    <td className="total">{reset && <s className="reset-from">{reset.from}</s>}{result.totals[seat]}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(goal !== undefined || result.word || result.advice) && (
            <div className="result-notes">
              {goal !== undefined && <p className="near-reset">{t("result.nearReset", mine, goal)}</p>}
              {result.word && <Word word={result.word} mood={Characters.dealMood(result.points, result.word.seat)} />}
              {result.advice && <DealAdvice controller={controller} advice={result.advice} points={result.points[snap.me]} contract={result.contract} />}
            </div>
          )}
        </div>
        <button className="btn primary" autoFocus onClick={onContinue}>
          {result.dealNumber >= result.totalDeals ? t("result.final") : t("result.next")} <kbd>Enter</kbd>
        </button>
      </div>
    </div>
  );
}

export function MatchEndPanel({
  controller,
  snap,
  onAgain,
  onMenu,
  onScores,
  onStats,
}: {
  controller: Controller;
  snap: Snapshot;
  onAgain: () => void;
  onMenu: () => void;
  onScores: () => void;
  onStats: () => void;
}) {
  const { totals, winners } = snap.matchEnd!;
  const rest = [0, 1, 2, 3].filter((s) => !winners.includes(s)).sort((a, b) => totals[a] - totals[b]);
  const won = winners.includes(snap.me);
  const faces = controller.faces;
  // Last place is revealed first, the king at the end.
  const step = (n: number) => ({ "--reveal": `${0.35 + n * REVEAL_S}s` }) as CSSProperties;
  const crowning = rest.length;
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const at = (n: number) => (still ? 0 : (0.35 + n * REVEAL_S) * 1000);
    const timers = still ? [] : rest.map((_, n) => setTimeout(() => play("pass", { rate: 0.8 + n * 0.15 }), at(n)));
    timers.push(setTimeout(() => play(won ? "win" : "lose"), at(crowning)));
    return () => timers.forEach(clearTimeout);
    // Once per finished match.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // With friends, only the host starts the rematch.
  const room = snap.online?.room;
  const waiting = room && room.host !== snap.me ? room.seats[room.host]?.name ?? "" : null;
  const [sharing, setSharing] = useState(false);
  return (
    <>
      <div className="scrim finale-scrim">
        <div className="panel finale" role="dialog" aria-label={t("end.aria")}>
          <header className="crowning" style={step(crowning)}>
            <div className="crown-rays" aria-hidden />
            <div className="crown-stickers">
              {winners.map((w) => <Sticker key={w} id="king" size={winners.length > 2 ? 3 : 5} />)}
            </div>
            <div className="eyebrow">{winners.length > 1 ? t("end.shared") : t("end.hail")}</div>
            <div className="king-faces">
              {winners.map((s) => faces[s] !== null && <Face key={s} who={faces[s]} mood="happy" size={3} />)}
            </div>
            <h2 className="finale-title">{won && winners.length === 1 ? t("end.youKing") : winners.map((w) => snap.names[w]).join(" & ")}</h2>
            <div className="king-line">
              <span className="king-title">{t("title.king")}</span>
              <span className="king-points">{t("t.pts", totals[winners[0]])}</span>
            </div>
            <p className="taunt">{t("taunt.king")}</p>
          </header>
          {rest.length > 0 && (
            <ol className="court">
              {rest.map((seat, i) => {
                const id = stickerFor(totals, seat);
                const place = placeOf(totals, seat);
                return (
                  <li key={seat} className={`court-card p${place}${seat === snap.me ? " me" : ""}`} style={step(rest.length - 1 - i)}>
                    <div className="court-art">
                      <Sticker id={id} size={3} />
                      {faces[seat] !== null && <Face who={faces[seat]} mood={place === 4 ? "mad" : place === 3 ? "hurt" : "think"} size={2} />}
                    </div>
                    <div className="court-text">
                      <div className="court-who">
                        <span className="place">{t("ordinal", place)}</span>
                        <span className="who">{snap.names[seat]}</span>
                        <span className="total">{totals[seat]}</span>
                      </div>
                      <div className="court-title">{t(`title.${id}`)}</div>
                      <p className="taunt">{id === "blackhole" ? t("taunt.blackhole", totals[seat]) : t(`taunt.${id}`)}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {snap.matchEnd!.word && <Word word={snap.matchEnd!.word} mood={winners.includes(snap.matchEnd!.word.seat) ? "happy" : "hurt"} />}
          {snap.matchReport && <MatchReportBlock report={snap.matchReport} onStats={onStats} />}
          {!snap.online && snap.settings.help !== "off" && <OwlOffer controller={controller} snap={snap} stars={false} />}
          <div className="row-actions">
            <button className="btn share-btn" onClick={() => { play("click"); setSharing(true); }}>{shareWords().button}</button>
            <button className="btn" onClick={onScores}>{t("end.scores")}</button>
            <ChatButton controller={controller} snap={snap} label />
            <button className="btn" onClick={onMenu}>{t("end.menu")}</button>
            {waiting === null ? (
              <button className="btn primary" onClick={onAgain}>{t("end.again")}</button>
            ) : (
              <span className="wait-host">{t("online.waitHost", waiting)}</span>
            )}
          </div>
        </div>
      </div>
      {sharing && (
        <SharePreview
          match={{ names: snap.names, totals, faces, me: snap.me, winners, word: snap.matchEnd!.word, link: playLink() }}
          onClose={() => setSharing(false)}
        />
      )}
    </>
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
