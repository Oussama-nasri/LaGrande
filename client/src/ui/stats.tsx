// The player's record: a few big numbers, what to aim for next, how each of
// the eight games goes, and the achievements.
import { useState } from "react";
import type { Contract } from "../engine/protocol";
import type { Controller, Snapshot } from "../game/controller";
import {
  ACHIEVEMENTS, FAIR_SHARE, GROUPS, achievement, closeness, form, nextGoals,
  type Achievement, type BadgeArt, type Difficulty, type MatchReport, type Stats,
} from "../game/stats";
import { cardImage } from "../table/cardArt";
import { GameSigil, PixelArt, Spark } from "./icons";
import { play } from "../audio/sound";
import { achDesc, achName, gameName, lang, t } from "../i18n";

const BADGES: Record<BadgeArt, string[]> = {
  sun: [".....g.....", ".g...g...g.", "..g.....g..", "....ggg....", "...gmmmg...", "gg.gmmmg.gg", "...gmmmg...", "....ggg....", "..g.....g..", ".g...g...g.", ".....g....."],
  book: ["...........", "cwwwwcwwwwc", "cwvvwcwvvwc", "cwwwwcwwwwc", "cwvvwcwvvwc", "cwwwwcwwwwc", "cwvvwcwvvwc", "cwwwwcwwwwc", "ccccccccccc", ".....g.....", "....g.g...."],
  trophy: ["ggggggggggg", "g.gggwggg.g", "g.gggwggg.g", ".g.ggggg.g.", "..ggggggg..", "...ooooo...", "....ggg....", ".....g.....", "....ggg....", "...ooooo...", "..ggggggg.."],
  ghost: ["...wwwww...", "..wwwwwww..", ".wwwwwwwww.", ".wwkkwkkww.", ".wwkkwkkww.", ".wwwwwwwww.", ".wwwwwwwww.", ".wwwwwwwww.", ".wwwwwwwww.", ".ww.www.ww.", ".w...w...w."],
  crown: ["...........", "...........", "g....g....g", "gg..ggg..gg", "ggg.ggg.ggg", "ggggggggggg", "ggrggcggrgg", "ggggggggggg", "ooooooooooo", "...........", "..........."],
  feather: [".........wc", "........wcc", ".......wcc.", "......wccc.", ".....wccc..", "....wccc...", "...wccc....", "..wccc.....", "..ccc......", ".w.........", "w.........."],
  snow: [".....c.....", ".c...c...c.", "..c..c..c..", "...c.c.c...", "....ccc....", "ccccccccccc", "....ccc....", "...c.c.c...", "..c..c..c..", ".c...c...c.", ".....c....."],
  arrow: [".....t.....", "....ttt....", "...ttttt...", "..ttttttt..", ".ttttttttt.", "....ttt....", "....ttt....", "....ttt....", "....ttt....", "....ttt....", "....ttt...."],
  shield: [".ggggggggg.", ".gvvvgvvvg.", ".gvvvgvvvg.", ".gvvvgvvvg.", ".ggggggggg.", ".gvvvgvvvg.", ".gvvvgvvvg.", "..gvvgvvg..", "...gvgvg...", "....ggg....", ".....g....."],
  comet: ["...........", "........gg.", ".......gmmg", "......gmmmg", ".....ggmmg.", "....aagg...", "...aaa.....", "..aa.......", ".aa........", "a..........", "..........."],
  eye: ["...........", "...........", "...ccccc...", ".cc.....cc.", "c...vvv...c", "c..vvkvv..c", "c...vvv...c", ".cc.....cc.", "...ccccc...", "...........", "..........."],
  flame: [".....r.....", "....rr.....", "....rrr....", "...rrarr...", "..rrraarr..", "..rraaaarr.", ".rraaggaarr", ".rraggggarr", ".rragmmgar.", "..raggggar.", "...raaaar.."],
  star: [".....g.....", ".....g.....", "....ggg....", "ggggggggggg", ".ggggmgggg.", "..ggggggg..", "...ggggg...", "..ggg.ggg..", ".gg.....gg.", "g.........g", "..........."],
  stack: ["......wwwww", "......wvvvw", "....wwwwwvw", "....wcccwvw", "..wwwwwwwvw", "..wgggggwww", "..wgggggw..", "..wgggggw..", "..wgggggw..", "..wwwwwww..", "..........."],
  hands: [".g.........", "ggg.wwwww..", ".g.wwwwwww.", "...wwwwwww.", "...wwwwwww.", "...wwwwwww.", "...wwwwwww.", "...wwwwwww.", "....wwwww.g", "........ggg", ".........g."],
  constellation: ["g..........", ".v.........", "..v....g...", "...v..v.v..", "....gv...v.", "..........g", "....v......", "...v.......", "..g....g...", "...v..v....", "....gv....."],
};

const RIVALS: { id: Difficulty; stars: number; tone: string }[] = [
  { id: "easy", stars: 1, tone: "cyan" },
  { id: "medium", stars: 2, tone: "gold" },
  { id: "hard", stars: 3, tone: "crimson" },
];
const tier = (n: number) => t(`tier.${n}` as "tier.1");

export function Badge({ a, size = 4, locked = false }: { a: Achievement; size?: number; locked?: boolean }) {
  const icon = a.icon;
  const art =
    "card" in icon ? <img className="badge-card" src={cardImage(icon.card)} alt="" draggable={false} style={{ height: size * 11 }} />
    : "sigil" in icon ? <GameSigil id={icon.sigil} size={Math.max(1, size - 1)} className="badge-art" />
    : <PixelArt art={BADGES[icon.badge]} size={size} className="badge-art" />;
  return <span className={`badge tier-${a.tier}${locked ? " locked" : ""}`}>{art}</span>;
}

function Stars({ n }: { n: number }) {
  return (
    <span className="tier-stars" aria-label={tier(n)}>
      {Array.from({ length: 3 }, (_, i) => <Spark key={i} size={8} dim={i >= n} />)}
    </span>
  );
}

function Meter({ value, goal }: { value: number; goal: number }) {
  const pct = Math.min(100, (value / goal) * 100);
  return (
    <span className="meter" aria-label={t("meter", Math.min(value, goal), goal)}>
      <span className="meter-fill" style={{ width: `${pct}%` }} />
      <span className="meter-text">{Math.min(value, goal)} / {goal}</span>
    </span>
  );
}

function AchievementCard({ a, stats, compact }: { a: Achievement; stats: Stats; compact?: boolean }) {
  const at = stats.unlocked[a.id];
  return (
    <div className={`ach tier-${a.tier}${at ? " got" : ""}${compact ? " compact" : ""}`}>
      <Badge a={a} locked={!at} />
      <div className="ach-body">
        <div className="ach-name">
          {achName(a)} <Stars n={a.tier} />
        </div>
        <div className="ach-desc">{achDesc(a)}</div>
        {at ? (
          <div className="ach-date">{t("ach.unlocked", new Date(at).toLocaleDateString(lang()))}</div>
        ) : a.goal && a.progress ? (
          <Meter value={a.progress(stats)} goal={a.goal} />
        ) : null}
      </div>
    </div>
  );
}

const fmt1 = (n: number) => {
  const r = Math.round(n * 10) / 10;
  return r > 0 ? `+${r}` : `${r}`;
};

function GameRows({ snap, stats }: { snap: Snapshot; stats: Stats }) {
  const rows = snap.contracts.map((c) => {
    const g = stats.games[c.id];
    const avg = g && g.deals ? g.base / g.deals : null;
    return { c, g, avg, f: avg === null ? null : form(c.id, avg) };
  });
  const rated = rows.filter((r) => r.f !== null && (r.g?.deals ?? 0) >= 2);
  // Name a best game only if it beats a fair share, and a game to practise only if it falls short.
  const bestRow = rated.length >= 2 ? rated.reduce((a, b) => (b.f! < a.f! ? b : a)) : null;
  const worstRow = rated.length >= 2 ? rated.reduce((a, b) => (b.f! > a.f! ? b : a)) : null;
  const best = bestRow && bestRow.f! < -0.1 ? bestRow.c.id : null;
  const worst = worstRow && worstRow.f! > 0.1 ? worstRow.c.id : null;
  return (
    <div className="game-rows">
      {rows.map(({ c, g, avg, f }) => {
        const verdict = f === null ? null : f < -0.25 ? "strong" : f > 0.25 ? "weak" : "even";
        return (
          <div key={c.id} className={`game-row${f === null ? " unplayed" : ""}`}>
            <GameSigil id={c.id} size={2} className="gr-sigil" />
            <div className="gr-name">
              {gameName(c.id)}
              {c.id === best && <span className="gr-tag good">{t("gr.best")}</span>}
              {c.id === worst && best !== worst && <span className="gr-tag bad">{t("gr.practise")}</span>}
            </div>
            {avg === null || f === null ? (
              <div className="gr-empty">{t("gr.unplayed")}</div>
            ) : (
              <>
                <div className={`gr-avg ${verdict}`}>{fmt1(avg)}</div>
                <div className="gr-meter" title={t("gr.fair", FAIR_SHARE[c.id as Contract])}>
                  <span className="gr-par" />
                  <span className={`gr-bar ${f < 0 ? "good" : "bad"}`} style={f < 0 ? { right: "50%", width: `${-f * 50}%` } : { left: "50%", width: `${f * 50}%` }} />
                </div>
                <div className="gr-clean">{t("gr.clean", Math.round((g!.clean / g!.deals) * 100))}</div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Record({ controller, snap, stats }: { controller: Controller; snap: Snapshot; stats: Stats }) {
  const winRate = stats.matches ? Math.round((stats.wins / stats.matches) * 100) : 0;
  const avg = stats.matches ? Math.round(stats.totalPoints / stats.matches) : null;
  const fresh = stats.matches === 0 && stats.deals === 0;
  return (
    <>
      {fresh && (
        <div className="panel stats-callout">
          <div>
            <h2>{t("rec.freshTitle")}</h2>
            <p>{t("rec.freshBody")}</p>
          </div>
          <button className="btn primary big" onClick={() => void controller.newMatch(true)}>{t("menu.quick")}</button>
        </div>
      )}
      <div className="hero-stats">
        <div className="hero-stat">
          <span className="hs-value">{stats.matches}</span>
          <span className="hs-label">{t("rec.matches")}</span>
          <span className="hs-sub">{t("rec.dealsPlayed", stats.deals)}</span>
        </div>
        <div className="hero-stat">
          <span className="hs-value">{stats.wins}</span>
          <span className="hs-label">{t("rec.wins")}</span>
          <span className="hs-sub">{stats.matches ? t("rec.winRate", winRate) : t("rec.noMatch")}</span>
        </div>
        <div className="hero-stat gold">
          <span className="hs-value">{stats.best ?? "–"}</span>
          <span className="hs-label">{t("rec.best")}</span>
          <span className="hs-sub">{avg === null ? t("rec.lower") : t("rec.average", avg)}</span>
        </div>
        <div className={`hero-stat${stats.streak >= 2 ? " hot" : ""}`}>
          <span className="hs-value">{stats.streak}</span>
          <span className="hs-label">{t("rec.streak")}</span>
          <span className="hs-sub">{t("rec.bestEver", stats.bestStreak)}</span>
        </div>
      </div>

      <section className="stats-block">
        <h2 className="block-title"><Spark size={10} /> {t("rec.nextGoals")}</h2>
        <div className="goal-row">
          {nextGoals(stats).map((a) => <AchievementCard key={a.id} a={a} stats={stats} compact />)}
        </div>
      </section>

      <div className="stats-columns">
        <section className="stats-block">
          <h2 className="block-title">{t("rec.games")}</h2>
          <p className="block-note">{t("rec.gamesNote")}</p>
          <GameRows snap={snap} stats={stats} />
        </section>
        <div className="stats-side">
          <section className="stats-block">
            <h2 className="block-title">{t("rec.rivals")}</h2>
            <div className="rival-list">
              {RIVALS.map((r) => {
                const s = stats.rivals[r.id];
                return (
                  <div key={r.id} className={`rival tone-${r.tone}${s.played ? "" : " unmet"}`}>
                    <span className="rank-name">{t(`diff.${r.id}`)}</span>
                    <span className="rank-stars">{Array.from({ length: 3 }, (_, i) => <Spark key={i} size={10} dim={i >= r.stars} />)}</span>
                    <span className="rival-line">
                      {s.played ? t("rec.rivalLine", s.won, s.played, s.best) : t("rec.notFaced")}
                    </span>
                  </div>
                );
              })}
              {stats.quick.played > 0 && (
                <div className="rival tone-cyan">
                  <span className="rank-name">{t("menu.quick")}</span>
                  <span />
                  <span className="rival-line">{t("rec.quick", stats.quick.won, stats.quick.played)}</span>
                </div>
              )}
            </div>
          </section>
          <section className="stats-block">
            <h2 className="block-title">{t("rec.last")}</h2>
            {stats.recent.length ? (
              <div className="recent">
                {stats.recent.map((m, i) => (
                  <div key={m.at + i} className={`recent-pip p${m.place}${m.won ? " won" : ""}`} title={t("rec.pip", t("ordinal", m.place), m.total)}>
                    <span className="rp-place">{t("ordinal", m.place)}</span>
                    <span className="rp-total">{m.total}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="block-note">{t("rec.lastEmpty")}</p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function Achievements({ stats }: { stats: Stats }) {
  return (
    <div className="ach-groups">
      {GROUPS.map((g, gi) => {
        const list = ACHIEVEMENTS.filter((a) => a.group === g);
        const got = list.filter((a) => stats.unlocked[a.id]).length;
        return (
          <section key={g} className="chapter ach-group">
            <h2 className="chapter-name">
              {t(`group.${gi}` as "group.0")} <span className="ach-count">{got} / {list.length}</span>
            </h2>
            <div className="ach-list">
              {[...list].sort((a, b) => closeness(b, stats) - closeness(a, stats) || a.tier - b.tier).map((a) => (
                <AchievementCard key={a.id} a={a} stats={stats} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function StatsScreen({ controller, snap }: { controller: Controller; snap: Snapshot }) {
  const [tab, setTab] = useState<"record" | "achievements">("record");
  const [confirm, setConfirm] = useState(false);
  const stats = snap.stats;
  const got = Object.keys(stats.unlocked).length;
  const pick = (t: typeof tab) => {
    play("click");
    setTab(t);
  };
  return (
    <div className="learn stats">
      <header className="learn-head">
        <button className="chip" onClick={() => controller.toMenu()}>{t("learn.back")}</button>
        <h1 className="learn-title">{t("stats.title")}</h1>
        <div className="learn-progress" aria-label={t("stats.count", got, ACHIEVEMENTS.length)}>
          <b>{got}</b> / {ACHIEVEMENTS.length} <Spark size={10} />
        </div>
      </header>
      <div className="segmented stats-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "record"} className={tab === "record" ? "on" : ""} onClick={() => pick("record")}>{t("stats.tabStats")}</button>
        <button role="tab" aria-selected={tab === "achievements"} className={tab === "achievements" ? "on" : ""} onClick={() => pick("achievements")}>
          {t("stats.tabAch")} <span className="tab-count">{got}/{ACHIEVEMENTS.length}</span>
        </button>
      </div>
      <div className="stats-body">
        {tab === "record" ? <Record controller={controller} snap={snap} stats={stats} /> : <Achievements stats={stats} />}
      </div>
      {tab === "record" && stats.matches + stats.deals > 0 && (
        <footer className="learn-foot">
          {confirm ? (
            <>
              <span className="muted">{t("stats.eraseQ")}</span>
              <button className="btn red" onClick={() => { controller.resetStats(); setConfirm(false); }}>{t("stats.erase")}</button>
              <button className="btn" onClick={() => setConfirm(false)}>{t("stats.keep")}</button>
            </>
          ) : (
            <button className="btn quiet" onClick={() => setConfirm(true)}>{t("stats.reset")}</button>
          )}
        </footer>
      )}
    </div>
  );
}

/** The pop-up for a freshly unlocked achievement. */
export function UnlockToast({ id, duration }: { id: string; duration: number }) {
  const a = achievement(id);
  return (
    <div className={`unlock tier-${a.tier}`} role="status" style={{ animationDuration: `${duration}ms` }}>
      <Badge a={a} size={4} />
      <div>
        <div className="unlock-kicker">{t("unlock.kicker", tier(a.tier))}</div>
        <div className="unlock-name">{achName(a)}</div>
        <div className="unlock-desc">{achDesc(a)}</div>
      </div>
    </div>
  );
}

/** At the end of a match: personal best, streak, and what was unlocked. */
export function MatchReportBlock({ report, onStats }: { report: MatchReport; onStats: () => void }) {
  return (
    <div className="match-report">
      {report.newBest && <div className="mr-best"><Spark size={10} /> {t("report.best", report.total)} <Spark size={10} /></div>}
      {report.streak >= 2 && <div className="mr-streak">{t("report.streak", report.streak)}</div>}
      {report.unlocked.length > 0 && (
        <div className="mr-unlocks">
          {report.unlocked.map((id) => {
            const a = achievement(id);
            return (
              <div key={id} className="mr-unlock" title={achDesc(a)}>
                <Badge a={a} size={3} />
                <span>{achName(a)}</span>
              </div>
            );
          })}
        </div>
      )}
      <button className="link-btn" onClick={onStats}>{t("report.see")}</button>
    </div>
  );
}
