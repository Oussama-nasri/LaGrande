import "@fontsource/cormorant-garamond/400.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/700.css";
import "@fontsource/cormorant-garamond/400-italic.css";
import "@fontsource/cormorant-garamond/600-italic.css";
import "@fontsource/cormorant-garamond/700-italic.css";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import "./ui/styles.css";

import { createRoot } from "react-dom/client";
import gsap from "gsap";
import { Table } from "./table/Table";
import { Controller } from "./game/controller";
import { initSounds } from "./audio/sound";
import { App } from "./ui/App";

// On a slow or busy machine, finish animations on time instead of stretching
// them frame by frame: the game state matters more than every frame.
gsap.ticker.lagSmoothing(0);

async function main() {
  // Card faces are drawn with these fonts, so they must be ready first.
  await Promise.all([
    document.fonts.load("700 40px 'Cormorant Garamond'"),
    document.fonts.load("italic 600 24px 'Cormorant Garamond'"),
    document.fonts.load("italic 700 24px 'Cormorant Garamond'"),
    document.fonts.load("400 12px 'DM Mono'"),
    document.fonts.load("500 12px 'DM Mono'"),
  ]);
  const host = document.createElement("div");
  host.id = "table";
  document.body.prepend(host);

  const table = new Table();
  await table.init(host);
  initSounds();
  const controller = new Controller(table);
  // Handy in the browser console during development.
  if (import.meta.env.DEV) Object.assign(window, { lagrande: controller, gsap });
  createRoot(document.getElementById("root")!).render(<App controller={controller} />);
  await controller.init();
}

main();
