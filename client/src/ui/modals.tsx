import { useEffect, useState, type ReactNode } from "react";
import { storyWords } from "../i18n/story";
import type { DealSummary } from "../engine/protocol";
import type { Controller, Snapshot, Speed } from "../game/controller";
import type { LastTrick } from "../game/model";
import type { Help } from "../game/aids";
import { cardImage } from "../table/cardArt";
import { LANGS, gameDesc, gameName, playerName, t, type Lang } from "../i18n";
import { MARK_ART } from "../game/marks";
import { PixelArt } from "./icons";
import { Rich, Words } from "../i18n/Rich";
import { play } from "../audio/sound";
import { basicsWords } from "../i18n/basics";
import { faceWords } from "../i18n/face";
import { newsWords } from "../i18n/news";
import { feedbackWords } from "../i18n/feedback";
import { canSend } from "../game/feedback";
import { VERSION } from "../game/releases";
import { decode } from "./avatar";
import { OwnFace } from "./facemaker";
import { Face } from "./faces";

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="scrim" onClick={onClose}>
      <div className={`panel modal ${wide ? "wide" : ""}`} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="close" onClick={onClose} aria-label={t("close")}>×</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function ScoreSheet({ controller, snap, onClose }: { controller: Controller; snap: Snapshot; onClose: () => void }) {
  const [history, setHistory] = useState<DealSummary[] | null>(null);
  useEffect(() => {
    if (snap.state) controller.history().then(setHistory);
  }, [controller, snap.state]);
    const running = [0, 0, 0, 0];
  return (
    <Modal title={t("sheet.title")} onClose={onClose} wide>
      {!snap.state ? (
        <p className="muted">{t("sheet.noMatch")}</p>
      ) : !history ? (
        <p className="muted">{t("sheet.adding")}</p>
      ) : history.length === 0 ? (
        <p className="muted">{t("sheet.none")}</p>
      ) : (
        <div className="sheet-scroll">
          <table className="sheet">
            <thead>
              <tr>
                <th>#</th>
                <th>{t("sheet.master")}</th>
                <th>{t("sheet.game")}</th>
                {snap.names.map((n, i) => <th key={i} className={i === snap.me ? "me" : ""}>{controller.faces[i] !== null && <Face who={controller.faces[i]} size={1.5} />}{n}</th>)}
              </tr>
            </thead>
            <tbody>
              {history.map((d, i) => {
                d.points.forEach((p, s) => (running[s] = d.resets.includes(s) ? 0 : running[s] + p));
                const newMaster = i % 8 === 0 && i > 0 && snap.state!.view.total_deals === 32;
                return (
                  <tr key={i} className={newMaster ? "new-master" : ""}>
                    <td className="muted">{i + 1}</td>
                    <td>{snap.names[d.master]}</td>
                    <td>
                      {gameName(d.contract)}
                      {d.swept_by != null && <span className="swept" title={t("sheet.sweepTitle", snap.names[d.swept_by], d.swept_by === snap.me)}> ✦ {t("sheet.sweep")}</span>}
                    </td>
                    {d.points.map((p, s) => (
                      <td key={s} className={`${s === snap.me ? "me" : ""} ${p > 0 ? "bad" : p < 0 ? "good" : "zero"}`}>
                        {p === 0 ? "·" : p > 0 ? `+${p}` : p}
                        {d.resets.includes(s) && <span className="swept" title={t("rules.reset.h")}>→ 0</span>}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>{t("sheet.total")}</td>
                {running.map((t, s) => <td key={s} className={s === snap.me ? "me" : ""}>{t}</td>)}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Modal>
  );
}

export function RulesModal({ snap, onClose, onIntro, onStory }: { snap: Snapshot; onClose: () => void; onIntro: () => void; onStory?: () => void }) {
  const words = basicsWords();
  const p = (key: Parameters<typeof t>[0]) => <p><Rich text={t(key as "rules.goal")} terms /></p>;
  return (
    <Modal title={t("rules.title")} onClose={onClose} wide>
      <div className="rules">
        <section className="word-list">
          <button className="btn blue see-intro" onClick={onIntro}>{t("intro.again")}</button>
          {/* The opening story, from the menu only: it covers the whole screen. */}
          {onStory && <button className="btn see-intro see-story" onClick={onStory}>{storyWords().again}</button>}
          <h3>{words.list}</h3>
          <dl>
            {words.words.map(([word, meaning]) => <div key={word}><dt><Words text={word} /></dt><dd><Words text={meaning} /></dd></div>)}
          </dl>
        </section>
        <section>
          <h3>{t("rules.goal.h")}</h3>
          {p("rules.goal")}
          <h3>{t("rules.masters.h")}</h3>
          {p("rules.masters")}
          {p("rules.quick")}
          <h3>{t("rules.tricks.h")}</h3>
          {p("rules.tricks")}
          <h3>{t("rules.piles.h")}</h3>
          {p("rules.piles")}
          <h3>{t("rules.reset.h")}</h3>
          {p("rules.reset")}
          <h3>{t("rules.marks.h")}</h3>
          <ul className="marks-list">
            {(["crown", "comet", "blaze", "target"] as const).map((id) => (
              <li key={id}><span><PixelArt art={MARK_ART[id]} size={2} /></span> <span><Words text={t(`mark.${id}`)} /></span></li>
            ))}
          </ul>
        </section>
        <section>
          <h3>{t("rules.games.h")}</h3>
          <ol className="games-list">
            {snap.contracts.map((c) => (
              <li key={c.id}>
                <b>{gameName(c.id)}.</b> <Words text={gameDesc(c.id)} />
              </li>
            ))}
          </ol>
          <h3>{t("rules.ladder.h")}</h3>
          {p("rules.ladder")}
          {p("rules.aces")}
          <h3>{t("rules.sweep.h")}</h3>
          {p("rules.sweep")}
        </section>
        <section className="keys">
          <h3>{t("rules.keys.h")}</h3>
          <p>
            <kbd>H</kbd> {t("key.hint")} · <kbd>S</kbd> {t("key.sheet")} · <kbd>R</kbd> {t("key.rules")} · <kbd>P</kbd> {t("key.pass")} · <kbd>T</kbd> {t("key.chat")} · <kbd>Enter</kbd> {t("key.next")} · <kbd>Esc</kbd> {t("key.close")}
          </p>
        </section>
      </div>
    </Modal>
  );
}

/** The pixel level, from crisp to very coarse. */
export function PixelSlider({ controller, value }: { controller: Controller; value: number }) {
  return (
    <label className="setting pixel-setting">
      <span>{t("pixel.label")}</span>
      <input
        type="range"
        min={0}
        max={4}
        step={1}
        value={value}
        onChange={(e) => controller.updateSettings({ pixel: Number(e.target.value) })}
      />
      <span className="pixel-name">{t(`pixel.${value}` as "pixel.0")}</span>
    </label>
  );
}

/** The last trick, big: the cards in the order they were played, and who took it. */
export function LastTrickModal({ snap, trick, onClose }: { snap: Snapshot; trick: LastTrick; onClose: () => void }) {
  return (
    <Modal title={t("trick.title")} onClose={onClose} wide>
      <div className="trick-view" onClick={onClose}>
        {trick.cards.map((card, i) => {
          const seat = (trick.leader + i) % 4;
          const won = seat === trick.winner;
          return (
            <figure key={card} className={`trick-card ${won ? "won" : ""}`} style={{ animationDelay: `${i * 0.06}s` }}>
              <img src={cardImage(card)} alt={card} draggable={false} />
              <figcaption>
                <span className="who">{snap.names[seat]}</span>
                <span className="trick-tag">{[i === 0 && t("trick.led"), won && t("trick.took")].filter(Boolean).join(" · ") || " "}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>
      <p className="muted small trick-foot">
        {t("trick.foot", snap.names[trick.winner], trick.winner === 0)}
      </p>
    </Modal>
  );
}

export function SettingsModal({ controller, snap, onClose, onFace, onNews, onFeedback }: { controller: Controller; snap: Snapshot; onClose: () => void; onFace: () => void; onNews: () => void; onFeedback: () => void }) {
  const s = snap.settings;
  const words = faceWords();
  return (
    <Modal title={t("settings.title")} onClose={onClose}>
      <div className="settings">
        <label className="setting name-setting">
          <span>{t("menu.name")}</span>
          <input type="text" value={s.name} maxLength={14} onChange={(e) => controller.updateSettings({ name: e.target.value })} placeholder={playerName("")} dir="auto" />
        </label>
        <div className="setting">
          <span>{words.title}</span>
          <button type="button" className="face-setting" onClick={onFace}>
            <OwnFace code={s.face} size={2} />
            {decode(s.face) ? words.edit : words.make}
          </button>
        </div>
        <label className="setting">
          <span>{t("settings.volume")}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={s.volume}
            onChange={(e) => controller.updateSettings({ volume: Number(e.target.value), muted: false })}
          />
        </label>
        <label className="setting">
          <span>{t("settings.music")}</span>
          <input type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => controller.updateSettings({ music: Number(e.target.value) })} />
        </label>
        <PixelSlider controller={controller} value={s.pixel} />
        <label className="setting">
          <span>{t("settings.sound")}</span>
          <input type="checkbox" checked={!s.muted} onChange={(e) => controller.updateSettings({ muted: !e.target.checked })} />
        </label>
        <div className="setting">
          <span>{t("settings.pace")}</span>
          <div className="segmented small">
            {(["slow", "normal", "fast"] as Speed[]).map((sp) => (
              <button key={sp} className={s.speed === sp ? "on" : ""} onClick={() => controller.updateSettings({ speed: sp })}>
                {t(`speed.${sp}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="setting">
          <span>{t("help.label")}</span>
          <div className="segmented small">
            {(["full", "light", "off"] as Help[]).map((h) => (
              <button key={h} className={s.help === h ? "on" : ""} onClick={() => controller.updateSettings({ help: h })}>
                {t(`help.${h}` as "help.full")}
              </button>
            ))}
          </div>
        </div>
        <label className="setting">
          <span>{t("talk.label")}</span>
          <input type="checkbox" checked={s.talk} onChange={(e) => controller.updateSettings({ talk: e.target.checked })} />
        </label>
        <LanguagePicker controller={controller} value={s.lang} />
        <p className="muted small">{t("settings.note")}</p>
        <p className="settings-version">{newsWords().version(VERSION)} <button type="button" className="link-btn" onClick={onNews}>{newsWords().title}</button>
          {canSend() && <button type="button" className="link-btn" onClick={onFeedback}>{feedbackWords().title}</button>}
        </p>
      </div>
    </Modal>
  );
}

/** The game's languages, each written in itself. */
export function LanguagePicker({ controller, value }: { controller: Controller; value: Lang }) {
  return (
    <div className="setting lang-setting">
      <span>{t("menu.language")}</span>
      <div className="segmented small" role="radiogroup" aria-label={t("menu.language")}>
        {LANGS.map((l) => (
          <button
            key={l.id}
            role="radio"
            lang={l.id}
            aria-checked={value === l.id}
            className={value === l.id ? "on" : ""}
            onClick={() => {
              play("click");
              controller.updateSettings({ lang: l.id });
            }}
          >
            {l.label}
          </button>
        ))}
      </div>
    </div>
  );
}
