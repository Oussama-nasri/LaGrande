import { useEffect, useState, type ReactNode } from "react";
import type { DealSummary } from "../engine/protocol";
import type { Controller, Snapshot, Speed } from "../game/controller";
import type { LastTrick } from "../game/model";
import { cardImage } from "../table/cardArt";

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="scrim" onClick={onClose}>
      <div className={`panel modal ${wide ? "wide" : ""}`} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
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
  const name = (id: string) => snap.contracts.find((c) => c.id === id)?.name ?? id;
  const running = [0, 0, 0, 0];
  return (
    <Modal title="Score sheet" onClose={onClose} wide>
      {!snap.state ? (
        <p className="muted">Start a match to keep score.</p>
      ) : !history ? (
        <p className="muted">Adding up…</p>
      ) : history.length === 0 ? (
        <p className="muted">No deal finished yet.</p>
      ) : (
        <div className="sheet-scroll">
          <table className="sheet">
            <thead>
              <tr>
                <th>#</th>
                <th>Master</th>
                <th>Game</th>
                {snap.names.map((n, i) => <th key={i} className={i === 0 ? "me" : ""}>{n}</th>)}
              </tr>
            </thead>
            <tbody>
              {history.map((d, i) => {
                d.points.forEach((p, s) => (running[s] += p));
                const newMaster = i % 8 === 0 && i > 0;
                return (
                  <tr key={i} className={newMaster ? "new-master" : ""}>
                    <td className="muted">{i + 1}</td>
                    <td>{snap.names[d.master]}</td>
                    <td>
                      {name(d.contract)}
                      {d.swept_by != null && <span className="swept" title={`${snap.names[d.swept_by]} took all 32 cards`}> ✦ sweep</span>}
                    </td>
                    {d.points.map((p, s) => (
                      <td key={s} className={`${s === 0 ? "me" : ""} ${p > 0 ? "bad" : p < 0 ? "good" : "zero"}`}>
                        {p === 0 ? "·" : p > 0 ? `+${p}` : p}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>Total</td>
                {running.map((t, s) => <td key={s} className={s === 0 ? "me" : ""}>{t}</td>)}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Modal>
  );
}

export function RulesModal({ snap, onClose }: { snap: Snapshot; onClose: () => void }) {
  return (
    <Modal title="How to play" onClose={onClose} wide>
      <div className="rules">
        <section>
          <h3>The goal</h3>
          <p>
            Four players, a 32-card deck (A, 10, K, Q, J, 9, 8, 7). <b>Points are bad:</b> the lowest total after
            32 deals wins.
          </p>
          <h3>Masters</h3>
          <p>
            Each player is <b>master</b> for eight deals in a row and picks one of the eight games for each, in any
            order. The master plays first, and <b>the master's points count double</b>. Then the role passes
            clockwise.
          </p>
          <h3>Tricks</h3>
          <p>
            In games 1–7 everyone plays one card per trick. You must <b>follow the suit led</b> if you can; there are
            no trumps. The highest card of the led suit wins: <b>A &gt; 10 &gt; K &gt; Q &gt; J &gt; 9 &gt; 8 &gt; 7</b>.
            The winner leads the next trick.
          </p>
          <h3>Face-down piles</h3>
          <p>
            The cards you collect stay <b>face down</b>. Only the <b>last trick</b> may be looked at, whoever took it,
            and nobody's points are shown until the deal ends. Count the cards in your head.
          </p>
        </section>
        <section>
          <h3>The eight games</h3>
          <ol className="games-list">
            {snap.contracts.map((c) => (
              <li key={c.id}>
                <b>{c.name}.</b> {c.description}
              </li>
            ))}
          </ol>
          <h3>Jack's Ladder</h3>
          <p>
            Each suit builds a row 7 · 8 · 9 · 10 · J · Q · K · A, starting from its Jack and growing outwards. Any
            Jack may be laid at any time. If a card of yours fits you must play one; if none fits you pass.
          </p>
          <p>
            <b>Aces.</b> Laying an ace earns you another turn straight away, and aces can chain. An ace still needs
            its King on the row. If the only cards that fit are aces you may hold them back and pass, unless the ace
            is your last card.
          </p>
          <h3>The grand sweep</h3>
          <p>
            In La Grande, a player who takes <b>all 32 cards</b> turns all 320 penalty points
            into a reward and scores <b>−320</b> (−640 for the master).
          </p>
        </section>
        <section className="keys">
          <h3>Keys</h3>
          <p><kbd>H</kbd> hint · <kbd>S</kbd> score sheet · <kbd>R</kbd> rules · <kbd>P</kbd> pass · <kbd>Enter</kbd> next deal · <kbd>Esc</kbd> close</p>
        </section>
      </div>
    </Modal>
  );
}

const PIXEL_NAMES = ["Crisp", "Soft", "Arcade", "Chunky", "Retro"];

/** The pixel level, from crisp to very coarse. */
export function PixelSlider({ controller, value }: { controller: Controller; value: number }) {
  return (
    <label className="setting pixel-setting">
      <span>Pixels</span>
      <input
        type="range"
        min={0}
        max={4}
        step={1}
        value={value}
        onChange={(e) => controller.updateSettings({ pixel: Number(e.target.value) })}
      />
      <span className="pixel-name">{PIXEL_NAMES[value] ?? ""}</span>
    </label>
  );
}

/** The last trick, big: the cards in the order they were played, and who took it. */
export function LastTrickModal({ snap, trick, onClose }: { snap: Snapshot; trick: LastTrick; onClose: () => void }) {
  return (
    <Modal title="Last trick" onClose={onClose} wide>
      <div className="trick-view" onClick={onClose}>
        {trick.cards.map((card, i) => {
          const seat = (trick.leader + i) % 4;
          const won = seat === trick.winner;
          return (
            <figure key={card} className={`trick-card ${won ? "won" : ""}`} style={{ animationDelay: `${i * 0.06}s` }}>
              <img src={cardImage(card)} alt={card} draggable={false} />
              <figcaption>
                <span className="who">{snap.names[seat]}</span>
                <span className="trick-tag">{[i === 0 && "led", won && "took it"].filter(Boolean).join(" · ") || " "}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>
      <p className="muted small trick-foot">
        {snap.names[trick.winner]} took this trick. Older tricks stay face down.
      </p>
    </Modal>
  );
}

export function SettingsModal({ controller, snap, onClose }: { controller: Controller; snap: Snapshot; onClose: () => void }) {
  const s = snap.settings;
  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="settings">
        <label className="setting">
          <span>Volume</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={s.volume}
            onChange={(e) => controller.updateSettings({ volume: Number(e.target.value), muted: false })}
          />
        </label>
        <PixelSlider controller={controller} value={s.pixel} />
        <label className="setting">
          <span>Sound</span>
          <input type="checkbox" checked={!s.muted} onChange={(e) => controller.updateSettings({ muted: !e.target.checked })} />
        </label>
        <div className="setting">
          <span>Pace</span>
          <div className="segmented small">
            {(["slow", "normal", "fast"] as Speed[]).map((sp) => (
              <button key={sp} className={s.speed === sp ? "on" : ""} onClick={() => controller.updateSettings({ speed: sp })}>
                {sp[0].toUpperCase() + sp.slice(1)}
              </button>
            ))}
          </div>
        </div>
        <p className="muted small">Opponent difficulty is set when a match starts, from the menu.</p>
      </div>
    </Modal>
  );
}
