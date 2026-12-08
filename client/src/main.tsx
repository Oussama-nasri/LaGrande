import "@fontsource/jersey-10/400.css";
import "@fontsource/pixelify-sans/400.css";
import "@fontsource/pixelify-sans/500.css";
import "@fontsource/pixelify-sans/600.css";
import "@fontsource/pixelify-sans/700.css";
// Arabic: each face downloads only when Arabic text is on screen.
import "@fontsource/lalezar/400.css";
import "@fontsource/noto-kufi-arabic/400.css";
import "@fontsource/noto-kufi-arabic/600.css";
import "@fontsource/noto-kufi-arabic/700.css";
import "./ui/styles.css";

import { createRoot } from "react-dom/client";
import gsap from "gsap";
import { Table } from "./table/Table";
import { Controller } from "./game/controller";
import { initSounds } from "./audio/sound";
import { App } from "./ui/App";
import { loadScriptFonts } from "./i18n";

// On a slow or busy machine, finish animations on time instead of stretching
// them frame by frame: the game state matters more than every frame.
gsap.ticker.lagSmoothing(0);

async function main() {
  // Card faces are drawn with these fonts, so they must be ready first.
  await Promise.all([
    document.fonts.load("40px 'Jersey 10'"),
    document.fonts.load("400 16px 'Pixelify Sans'"),
    document.fonts.load("600 16px 'Pixelify Sans'"),
    document.fonts.load("700 16px 'Pixelify Sans'"),
  ]);
  // The controller reads the saved language; its fonts must be ready too.
  await loadScriptFonts();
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
