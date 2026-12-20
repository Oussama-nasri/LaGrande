// The basics of the introduction: one picture of the table, and one new word per
// scene. The players, the goal, a trick, following suit, the lead, the master, a
// mini game, the stakes. They belong to
// different parts of it; ui/warmup.tsx has the order.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { Contract } from "../engine/protocol";
import type { Snapshot } from "../game/controller";
import { MARK_ART } from "../game/marks";
import { play } from "../audio/sound";
import { gameName, t } from "../i18n";
import { basicsWords } from "../i18n/basics";
import { fill } from "../i18n/journey";
import { Rich } from "../i18n/Rich";
import { backImage, cardImage } from "../table/cardArt";
import { OwnFace } from "./facemaker";
import { Face, type Mood, type Rival } from "./faces";
import { GameSigil, PixelArt } from "./icons";

export const BASICS = ["table", "goal", "trick", "follow", "lead", "mini", "master", "stakes"] as const;
export type BasicsScene = (typeof BASICS)[number];

/** Everybody's total, by seat, after each of the last games. You win this one. */
const TOTALS = [[10, 30, 5, 0], [10, 60, 45, 90], [40, 140, 85, 110]];
const WINNER = 0;

/** One card from each seat, in the order they are played; the King takes them. */
const TRICK: { seat: number; card: string }[] = [{ seat: 1, card: "9C" }, { seat: 2, card: "KC" }, { seat: 3, card: "JC" }, { seat: 0, card: "7C" }];
const TAKER = 2;

/** What each master picks, one after the other. */
const PICKS: { seat: number; game: Contract }[] = [{ seat: 1, game: "ladies_night" }, { seat: 2, game: "diamond_rush" }, { seat: 3, game: "kill_the_king" }, { seat: 0, game: "last_call" }];

/** What a mini game adds for each costly thing. La Grande adds them all up; Jack's Ladder adds nothing. */
export const PUNISH: Partial<Record<Contract, number>> = { diamond_rush: 5, kill_the_king: 60, cursed_eight: 60, last_call: 40, ladies_night: 20, greedy_hands: 5 };
/** The two games that take points off. */
export const REWARD: Partial<Record<Contract, number>> = { la_grande: -320, jacks_ladder: -100 };

/** The four things that can happen to a total, each starting from the same one. */
const BEFORE = 140;
const OUTCOMES: { id: "punish" | "safe" | "risk" | "reward"; change: number; mood: Mood }[] = [
  { id: "punish", change: 60, mood: "hurt" },
  { id: "safe", change: 0, mood: "smug" },
  { id: "risk", change: 120, mood: "mad" },
  { id: "reward", change: -100, mood: "happy" },
];
export const signed = (n: number) => (n < 0 ? `−${-n}` : n ? `+${n}` : "0");

/** Counts 0, 1, 2… with its own wait before each step; null stops it. */
export function useSteps(wait: (step: number) => number | null, loop = Infinity) {
  const [step, setStep] = useState(0);
  const ms = wait(step);
  useEffect(() => {
    if (ms === null) return;
    const id = window.setTimeout(() => setStep((n) => (n + 1) % loop), ms);
    return () => window.clearTimeout(id);
  }, [step, ms, loop]);
  return step;
}

/** Everybody's name by seat, before the first match too. */
export const seatNames = (snap: Snapshot) => (snap.names.length === 4 ? snap.names : [t("you"), t("bot.0"), t("bot.1"), t("bot.2")]);

/** The four seats around the table, as in the game: you below, play going round. */
function Stage({ snap, mood, tag, onPick, className = "", children }: { snap: Snapshot; mood?: (seat: number) => Mood; tag?: (seat: number) => ReactNode; onPick?: (seat: number) => void; className?: string; children?: ReactNode }) {
  const names = seatNames(snap);
  return (
    <div className={`b-stage ${className}`} dir="ltr">
      <div className="b-felt" aria-hidden />
      {names.map((name, seat) => {
        const inside = (
          <>
            {seat === 0 ? <OwnFace code={snap.settings.face} mood={mood?.(0)} size={3} /> : <Face who={(seat - 1) as Rival} mood={mood?.(seat)} size={3} />}
            <span className={`w-name${seat === 0 ? " you" : ""}`} dir="auto">{name}</span>
            {tag?.(seat)}
          </>
        );
        return onPick
          ? <button key={seat} type="button" className={`b-seat s${seat} pick`} onClick={() => onPick(seat)}>{inside}</button>
          : <div key={seat} className={`b-seat s${seat}`}>{inside}</div>;
      })}
      {children}
    </div>
  );
}

/** A scene's frame: the word, what it means, the picture, a small note and the way on. */
export function Frame({ word, say, tone = "", note, onNext, nextLabel, other, className = "", children }: { word: string; say: string; tone?: string; note?: string; onNext?: () => void; nextLabel?: string; other?: { label: string; onClick: () => void }; className?: string; children: ReactNode }) {
  return (
    <section className={`w-scene b-scene ${className}`}>
      <div className="b-head">
        <span className="b-word">{word}</span>
        <h1 className={`w-say b-say ${tone}`} key={say} aria-live="polite"><span><Rich text={say} terms /></span></h1>
      </div>
      {children}
      <div className="b-foot">
        <p className="w-note">{note && <Rich text={note} terms />}</p>
        {onNext && <button className="btn primary big" autoFocus onClick={() => { play("click"); onNext(); }}>{nextLabel ?? t("warm.next")}</button>}
        {other && <button className="btn other" onClick={() => { play("click"); other.onClick(); }}>{other.label}</button>}
      </div>
    </section>
  );
}

type SceneProps = { snap: Snapshot; onDone: () => void };

/** Four players, and eight cards landing in front of each. */
function TableScene({ snap, onDone }: SceneProps) {
  const w = basicsWords().table;
  const dealt = useSteps((n) => (n >= 8 ? null : n ? 130 : 700));
  useEffect(() => {
    if (dealt) play("deal", { rate: 0.95 + dealt * 0.03 });
  }, [dealt]);
  return (
    <Frame word={w.word} say={w.say} note={w.note} onNext={onDone}>
      <Stage snap={snap} tag={(seat) => (
        <span className="b-fan" aria-hidden>
          {Array.from({ length: 8 }, (_, i) => <img key={i} src={backImage()} alt="" className={i < dealt ? `in from${seat}` : ""} draggable={false} />)}
        </span>
      )} />
    </Frame>
  );
}

/** The totals grow, then: who won? Most people tap the biggest number. */
function GoalScene({ snap, onDone }: SceneProps) {
  const w = basicsWords().goal;
  const step = useSteps((n) => (n >= TOTALS.length ? null : n ? 750 : 600));
  const [picked, setPicked] = useState<number | null>(null);
  const asking = step >= TOTALS.length && picked === null;
  const totals = step ? TOTALS[step - 1] : [0, 0, 0, 0];
  useEffect(() => {
    if (step) play("click", { rate: 0.8 + step * 0.15 });
  }, [step]);
  const pick = (seat: number) => {
    setPicked(seat);
    play(seat === WINNER ? "win" : "penalty");
  };
  return (
    <Frame word={w.word} say={picked === null ? w.say : picked === WINNER ? w.right : w.wrong} tone={picked === null ? "" : picked === WINNER ? "good" : "bad"} note={picked === null ? "" : w.note} onNext={picked === null ? undefined : onDone}>
      <Stage
        snap={snap}
        className={picked === null ? "" : "judged"}
        onPick={asking ? pick : undefined}
        mood={(seat) => (picked === null ? "think" : seat === WINNER ? "happy" : "hurt")}
        tag={(seat) => (
          <>
            <b className={`b-total${picked !== null ? (seat === WINNER ? " best" : " over") : ""}`} key={totals[seat]}>{t("t.pts", totals[seat])}</b>
            {picked !== null && seat === WINNER && <span className="b-crown"><PixelArt art={MARK_ART.crown} size={3} /></span>}
          </>
        )}
      />
    </Frame>
  );
}

/** Four cards land one by one, the strongest takes them, and again. */
function TrickScene({ snap, onDone }: SceneProps) {
  const w = basicsWords().trick;
  const n = TRICK.length;
  const step = useSteps((i) => (i < n ? (i ? 620 : 800) : i === n ? 1500 : 1600), n + 2);
  const [quiet, setQuiet] = useState(false);
  const taken = step > n;
  useEffect(() => {
    // Heard once; after that the picture goes on in silence.
    if (quiet) return;
    if (step > 0 && step <= n) play("play", { rate: 1 + 0.07 * (step - 1) });
    if (taken) {
      play("collect");
      setQuiet(true);
    }
  }, [step]);
  return (
    <Frame word={w.word} say={w.say} note={w.note} onNext={onDone}>
      <Stage snap={snap} mood={(seat) => (taken && seat === TAKER ? "smug" : "calm")} className={taken ? "taken" : ""}>
        {TRICK.map(({ seat, card }, i) => (
          <span key={card} className={`b-card from${seat}${i < step ? " in" : ""}${seat === TAKER && step >= n ? " won" : ""}`} aria-hidden>
            <img src={cardImage(card)} alt="" draggable={false} />
          </span>
        ))}
      </Stage>
    </Frame>
  );
}

/** A spade is led; of three cards, only the spade may follow. */
const LED = "9S";
const HELD = ["KH", "JS", "AD"];
const FOLLOWS = "JS";

/** Which card may you play? A wrong one says why, and the hand stays. */
function FollowScene({ snap, onDone }: SceneProps) {
  const w = basicsWords().follow;
  const names = seatNames(snap);
  const [picked, setPicked] = useState<string | null>(null);
  const ok = picked === FOLLOWS;
  const pick = (card: string) => {
    setPicked(card);
    play(card === FOLLOWS ? "win" : "penalty");
  };
  const say = fill(picked === null ? w.say : ok ? w.right : w.wrong, { who: names[1] });
  return (
    <Frame word={w.word} say={say} tone={picked === null ? "" : ok ? "good" : "bad"} note={ok ? w.note : ""} onNext={ok ? onDone : undefined}>
      <div className="w-round j-round" dir="ltr">
        <div className="w-seat in">
          <span className="w-name" dir="auto">{names[1]}</span>
          <span className="w-card"><img src={cardImage(LED)} alt="" draggable={false} /></span>
          <span className="w-first">{t("warm.first")}</span>
        </div>
        <div className="w-seat in">
          <span className="w-name you" dir="auto">{names[0]}</span>
          {ok ? <span className="w-card best landed"><img src={cardImage(FOLLOWS)} alt="" draggable={false} /></span> : <span className="w-slot">?</span>}
        </div>
      </div>
      <div className="w-hand j-hand" dir="ltr">
        {HELD.filter((c) => !(ok && c === FOLLOWS)).map((c) => (
          <button key={c} className={`w-card${picked === c && !ok ? " no" : ""}`} disabled={ok} onClick={() => pick(c)} aria-label={c}>
            <img src={cardImage(c)} alt="" draggable={false} />
          </button>
        ))}
      </div>
    </Frame>
  );
}

/** A trick has been taken: who starts the next one? */
function LeadScene({ snap, onDone }: SceneProps) {
  const w = basicsWords().lead;
  const names = seatNames(snap);
  const [picked, setPicked] = useState<number | null>(null);
  const ok = picked === TAKER;
  const pick = (seat: number) => {
    setPicked(seat);
    play(seat === TAKER ? "win" : "penalty");
  };
  const say = fill(picked === null ? w.say : ok ? w.right : w.wrong, { who: names[TAKER] });
  return (
    <Frame word={w.word} say={say} tone={picked === null ? "" : ok ? "good" : "bad"} note={ok ? w.note : ""} onNext={ok ? onDone : undefined}>
      <Stage
        snap={snap}
        onPick={ok ? undefined : pick}
        mood={(seat) => (ok && seat === TAKER ? "smug" : "calm")}
        tag={(seat) => <b className={`b-master${ok && seat === TAKER ? "" : " off"}`} aria-hidden={!(ok && seat === TAKER)}>{t("warm.first")}</b>}
      >
        {TRICK.map(({ seat, card }) => (
          <span key={card} className={`b-card from${seat} in${seat === TAKER ? " won" : ""}`} aria-hidden>
            <img src={cardImage(card)} alt="" draggable={false} />
          </span>
        ))}
      </Stage>
    </Frame>
  );
}

/** The eight mini games; each shows in turn how it punishes and what it pays, until one is tapped. */
function MiniScene({ snap, onDone }: SceneProps) {
  const w = basicsWords().mini;
  const [chosen, setChosen] = useState<Contract | null>(null);
  const turn = useSteps(() => (chosen ? null : 2600), snap.contracts.length || 1);
  const shown = chosen ?? snap.contracts[turn]?.id;
  return (
    <Frame word={w.word} say={w.say} note={w.note} onNext={onDone}>
      <div className="b-games">
        <div className="b-tiles">
          {snap.contracts.map((c) => (
            <button key={c.id} type="button" className={`${c.id === shown ? "on" : ""}${c.id === "la_grande" ? " grande" : ""}`} aria-pressed={c.id === shown} onClick={() => { play("click"); setChosen(c.id); }}>
              <GameSigil id={c.id} size={3} />
              <span>{gameName(c.id)}</span>
            </button>
          ))}
        </div>
        {shown && <Prices key={shown} game={shown} />}
      </div>
    </Frame>
  );
}

/** One mini game in two lines: what it punishes, and what you get for dodging or winning. */
function Prices({ game }: { game: Contract }) {
  const { labels, punish, dodge, pays } = basicsWords().stakes;
  const add = PUNISH[game];
  const off = REWARD[game];
  return (
    <dl className="b-prices">
      <div className={game === "jacks_ladder" ? "" : "bad"}>
        <dt>{labels.punish}</dt>
        <dd>{add && <b dir="ltr">{signed(add)}</b>} {punish[game]}</dd>
      </div>
      <div className="good">
        <dt>{off ? labels.reward : labels.safe}</dt>
        <dd><b dir="ltr">{off ? signed(off) : 0}</b> {pays[game] ?? dodge}</dd>
      </div>
    </dl>
  );
}

/** The whole system in one picture: your total, and the four things that can happen to it. */
function StakesScene({ snap, onDone }: SceneProps) {
  const w = basicsWords().stakes;
  const [chosen, setChosen] = useState<number | null>(null);
  const turn = useSteps(() => (chosen === null ? 3600 : null), OUTCOMES.length);
  const at = chosen ?? turn;
  const { id, change, mood } = OUTCOMES[at];
  const tone = change > 0 ? "bad" : change < 0 ? "good" : "";
  const pick = (i: number) => {
    setChosen(i);
    play(OUTCOMES[i].change > 0 ? "penalty" : OUTCOMES[i].change < 0 ? "win" : "chime");
  };
  return (
    <Frame word={w.word} say={w.say} note={w.note} onNext={onDone}>
      <div className="b-games">
        <div className="b-score" dir="ltr">
          <OwnFace code={snap.settings.face} mood={mood} size={3} />
          <b className="b-total" dir="auto">{t("t.pts", BEFORE)}</b>
          <span className={`b-change ${tone}`} key={id}>{change ? signed(change) : "+0"}</span>
          <span aria-hidden>=</span>
          <b className={`b-total now ${tone}`} key={`${id}=`} dir="auto">{t("t.pts", BEFORE + change)}</b>
        </div>
        <p className={`b-desc${id === "reward" ? " paid" : ""}`} key={id}><Rich text={w.lines[id]} terms /></p>
        <div className="b-tiles four">
          {OUTCOMES.map((o, i) => (
            <button key={o.id} type="button" className={i === at ? "on" : ""} aria-pressed={i === at} onClick={() => pick(i)}>
              <b className={`b-change ${o.change > 0 ? "bad" : o.change < 0 ? "good" : ""}`} dir="ltr">{signed(o.change)}</b>
              <span>{w.labels[o.id]}</span>
            </button>
          ))}
        </div>
      </div>
    </Frame>
  );
}

/** The role goes round the table; each master picks another mini game. */
function MasterScene({ snap, onDone }: SceneProps) {
  const w = basicsWords().master;
  const { seat: master, game } = PICKS[useSteps(() => 2400, PICKS.length)];
  return (
    <Frame word={w.word} say={w.say} note={w.note} onNext={onDone}>
      <Stage
        snap={snap}
        mood={(seat) => (seat === master ? "smug" : "calm")}
        // Everybody keeps room for the title, so nobody moves when it goes round.
        tag={(seat) => <b key={String(seat === master)} className={`b-master${seat === master ? "" : " off"}`} dir="auto" aria-hidden={seat !== master}>{t("bar.master", "×2").replace(/\*/g, "")}</b>}
      >
        <div className="b-pick" key={game} style={{ "--x": [0, -1, 0, 1][master], "--y": [1, 0, -1, 0][master] } as CSSProperties}>
          <GameSigil id={game} size={4} />
          <span dir="auto">{gameName(game)}</span>
        </div>
      </Stage>
    </Frame>
  );
}

const SCENES: Record<BasicsScene, (p: SceneProps) => ReactNode> = { table: TableScene, goal: GoalScene, trick: TrickScene, follow: FollowScene, lead: LeadScene, mini: MiniScene, master: MasterScene, stakes: StakesScene };

export function Basics({ scene, ...rest }: { scene: BasicsScene } & SceneProps) {
  const Scene = SCENES[scene];
  return <Scene {...rest} />;
}
