// Artwork for the README and the repository page, composed from the game's
// own pieces: the live nebula, the pixel deck, the title type and the game
// sigils. See press.html; `npm run media` captures it.
import "@fontsource/jersey-10/400.css";
import "@fontsource/pixelify-sans/400.css";
import "@fontsource/pixelify-sans/700.css";
import "./ui/styles.css";
import "./press.css";

import { createRoot } from "react-dom/client";
import type { Contract } from "./engine/protocol";
import { Table } from "./table/Table";
import { cardImage } from "./table/cardArt";
import { GameSigil, Spark } from "./ui/icons";

type Kind = "banner" | "social" | "logo" | "order" | "ladder" | "sigils";
const kind = (new URLSearchParams(location.search).get("kind") ?? "banner") as Kind;
const GAMES: Contract[] = ["diamond_rush", "kill_the_king", "cursed_eight", "last_call", "ladies_night", "greedy_hands", "la_grande", "jacks_ladder"];

function Card({ card, style, className }: { card: string; style?: React.CSSProperties; className?: string }) {
  return <img className={`press-card ${className ?? ""}`} src={cardImage(card)} alt="" style={style} draggable={false} />;
}

function Title() {
  return (
    <h1 className="title press-title">
      <span className="title-small">LA</span>
      <span className="title-big">GRANDE</span>
    </h1>
  );
}

/** A fan of cards; each entry is a card and its angle in degrees. */
function Fan({ cards }: { cards: [string, number][] }) {
  const mid = (cards.length - 1) / 2;
  return (
    <div className="press-fan">
      {cards.map(([c, deg], i) => (
        <Card
          key={c}
          card={c}
          style={{
            transform: `translateX(${(i - mid) * 50}%) translateY(${Math.abs(i - mid) ** 1.6 * 7}%) rotate(${deg}deg)`,
            zIndex: i,
          }}
        />
      ))}
    </div>
  );
}

function Sigils() {
  return (
    <div className="press-sigils">
      {GAMES.map((g) => (
        <span key={g} className="press-sigil"><GameSigil id={g} size={3} /></span>
      ))}
    </div>
  );
}

function Hero({ tall }: { tall: boolean }) {
  return (
    <div className={`press-hero${tall ? " tall" : ""}`}>
      <div className="press-copy">
        <div className="hero-kicker"><Spark size={10} /> A trick-taking card game for four, under the night sky <Spark size={10} /></div>
        <Title />
        <p className="press-tagline">8 games · 4 masters · 32 deals.<br />Take as <b>few</b> points as you can.</p>
        <Sigils />
      </div>
      <Fan cards={[["JS", -24], ["QD", -12], ["KH", 0], ["8C", 12], ["AH", 24]]} />
    </div>
  );
}

function Logo() {
  return (
    <div className="press-logo">
      <div className="logo-ring" />
      <div className="logo-fan">
        <Card card="QD" style={{ transform: "translateX(-46%) rotate(-16deg)" }} />
        <Card card="8C" style={{ transform: "translateX(46%) rotate(16deg)" }} />
        <Card card="KH" style={{ transform: "translateY(-8%)", zIndex: 2 }} />
      </div>
      <Title />
    </div>
  );
}

/** A labelled row of cards on its own night panel, so it reads on light and dark pages alike. */
function Strip({ cards, mark, left, right, title, outward }: { cards: string[]; mark?: string; left: string; right: string; title: string; outward?: string }) {
  return (
    <div className="press-strip">
      <div className="strip-title">{title}</div>
      <div className="strip-cards">
        {cards.map((c) => <Card key={c} card={c} className={c === mark ? "mark" : ""} />)}
      </div>
      {outward ? (
        <div className="strip-ends"><span>{left}</span><span className="strip-arrow back" /><span className="strip-mid">{outward}</span><span className="strip-arrow" /><span>{right}</span></div>
      ) : (
        <div className="strip-ends"><span>{left}</span><span className="strip-arrow" /><span>{right}</span></div>
      )}
    </div>
  );
}

function Press() {
  switch (kind) {
    case "banner": return <Hero tall={false} />;
    case "social": return <Hero tall />;
    case "logo": return <Logo />;
    case "order":
      return <Strip title="Trick order, in every suit" cards={["AS", "10S", "KS", "QS", "JS", "9S", "8S", "7S"]} left="strongest" right="weakest" />;
    case "ladder":
      return <Strip title="Jack's Ladder: rows grow out from the Jack" cards={["7H", "8H", "9H", "10H", "JH", "QH", "KH", "AH"]} mark="JH" left="down to the 7" outward="the Jack starts the row" right="up to the Ace" />;
    case "sigils":
      return <div className="press-sigil-sheet">{GAMES.map((g) => <span key={g} data-game={g}><GameSigil id={g} size={8} /></span>)}</div>;
  }
}

async function main() {
  document.documentElement.dataset.press = kind;
  document.documentElement.dataset.pixel = "2";
  await Promise.all([document.fonts.load("40px 'Jersey 10'"), document.fonts.load("700 16px 'Pixelify Sans'")]);
  if (kind === "banner" || kind === "social" || kind === "logo") {
    const host = document.createElement("div");
    host.id = "table";
    document.body.prepend(host);
    const table = new Table();
    await table.init(host);
    table.menu();
  }
  createRoot(document.getElementById("root")!).render(<Press />);
  // Let the nebula settle for a moment before anyone captures it.
  await new Promise((r) => setTimeout(r, 1200));
  Object.assign(window, { pressReady: true });
}

main();
