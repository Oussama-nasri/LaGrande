// Card help on screen: the line of strength, the arrows inside texts, and the
// short introduction of a game somebody meets for the first time.
import { Fragment } from "react";
import type { Card, Contract } from "../engine/protocol";
import type { Controller, Snapshot } from "../game/controller";
import { cardCost, type LineView } from "../game/aids";
import { SUIT_SYMBOL, TRICK_ORDER, cardLabel, type SuitLetter } from "../game/cards";
import { gameDesc, gameName, t } from "../i18n";
import { Words } from "../i18n/Rich";
import { cardImage } from "../table/cardArt";
import { GameSigil, PixelArt } from "./icons";
import { IntroLesson } from "./owl";

const UP = ["...w...", "..www..", ".wwwww.", "wwwwwww", "..www..", "..www..", "..www.."];

export function Arrow({ up, size = 2 }: { up?: boolean; size?: number }) {
  return (
    <span className={`arrow ${up ? "up" : "down"}`} aria-hidden>
      <PixelArt art={up ? UP : [...UP].reverse()} size={size} />
    </span>
  );
}

/** Text with ▲ and ▼ drawn as the same arrows the cards carry, and its important words in colour. */
export function Tip({ text }: { text: string }) {
  return <>{text.split(/([▲▼])/).map((part, i) => (part === "▲" || part === "▼" ? <Arrow key={i} up={part === "▲"} /> : <Fragment key={i}><Words text={part} /></Fragment>))}</>;
}

/** Eight ranks from weakest to strongest; always left to right. */
export function Ranks({ suit, mine = [], table = [], best, zones, only }: {
  suit: SuitLetter | null;
  mine?: string[];
  table?: string[];
  best?: string;
  /** Colour what stays under the strongest card and what beats it. */
  zones?: boolean;
  /** Show just these ranks: the line while it is being built. */
  only?: string[];
}) {
  const bar = best ? TRICK_ORDER.indexOf(best) : -1;
  return (
    <div className={`ranks suit-${suit ?? "none"}`} dir="ltr">
      {TRICK_ORDER.map((r, i) => {
        if (only && !only.includes(r)) return null;
        const zone = zones && bar >= 0 && i !== bar ? (i < bar ? " under" : " over") : "";
        return (
          <span key={r} className={`rank-slot${mine.includes(r) ? " mine" : ""}${table.includes(r) ? " table" : ""}${r === best ? " best" : ""}${zone}`}>
            <b>{r}</b>
            <i>{suit ? SUIT_SYMBOL[suit] : ""}</i>
          </span>
        );
      })}
    </div>
  );
}

/** The line of strength beside the hand, with one sentence about this round. */
export function StrengthLine({ line, snap }: { line: LineView; snap: Snapshot }) {
  const zones = line.help === "full" && line.turn === "follow";
  const best = line.best && t("line.best", cardLabel(line.best.card), line.best.seat === snap.me ? t("you") : snap.names[line.best.seat]);
  const text = line.turn === "lead" ? t("line.lead") : line.turn === "free" ? t(line.dump && line.help === "full" ? "line.dump" : "line.free", SUIT_SYMBOL[line.suit!], line.dump ? cardLabel(line.dump) : "") : best ?? t("line.idle");
  return (
    <aside className={`strength${line.turn ? " live" : ""}`} aria-label={t("line.title")}>
      <p className="strength-text" key={text}><Tip text={text} /></p>
      <Ranks suit={line.suit} mine={line.mine} table={line.table} best={line.best?.rank} zones={zones} />
      <div className="strength-ends" dir="ltr">
        <span><Arrow /> {t("line.weak")}</span>
        <span>{t("line.strong")} <Arrow up /></span>
      </div>
    </aside>
  );
}

/** The cards that hurt in each game, or none when it is about the rounds themselves. */
const SHOW: Record<Contract, Card[]> = {
  diamond_rush: ["7D", "9D", "KD", "AD"],
  kill_the_king: ["KH"],
  cursed_eight: ["8C"],
  last_call: [],
  ladies_night: ["QS", "QH", "QC", "QD"],
  greedy_hands: [],
  la_grande: ["KH", "8C", "QS", "7D"],
  jacks_ladder: ["JS", "JH", "JC", "JD"],
};

export function GameIntro({ controller, snap }: { controller: Controller; snap: Snapshot }) {
  const { contract, master } = snap.intro!;
  const mine = master === snap.me;
  return (
    <div className="scrim intro-scrim">
      <div className={`panel game-intro tone-${contract}`} role="dialog" aria-label={gameName(contract)}>
        <div className="intro-head">
          <GameSigil id={contract} size={4} />
          <h2>{gameName(contract)}</h2>
        </div>
        {SHOW[contract].length > 0 && (
          <div className="intro-cards">
            {SHOW[contract].map((c) => (
              <figure key={c}>
                <img src={cardImage(c)} alt={cardLabel(c)} draggable={false} />
                {cardCost(contract, c) > 0 && <figcaption>{cardCost(contract, c)}</figcaption>}
              </figure>
            ))}
          </div>
        )}
        <p className="intro-rule"><Words text={gameDesc(contract)} /></p>
        <p className="intro-master"><b>×2</b> <Words text={t("intro.double", mine ? "" : snap.names[master], mine)} /></p>
        <IntroLesson controller={controller} snap={snap} contract={contract} />
        <button className="btn primary big" autoFocus onClick={() => controller.closeIntro()}>{t("guide.go")}</button>
      </div>
    </div>
  );
}
