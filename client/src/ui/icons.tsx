// Pixel sigils for the eight games, authored by hand as tiny colour bitmaps
// and drawn as crisp SVG squares, so they match the pixel cards on the table.
// Each one shows what its game is about: the card to avoid (K♥, 8♣, a queen),
// or the thing that happens. All are 17 × 18 cells, so they line up, and their
// CSS widths are multiples of 17 to keep the pixels square.
import type { Contract } from "../engine/protocol";

export const COLORS: Record<string, string> = {
  g: "#ffc23d", // gold
  o: "#d9821f", // deep gold
  a: "#f07d14", // amber (diamonds)
  r: "#e8364f", // crimson (hearts)
  t: "#3fe3bf", // teal glow
  c: "#4fe0ff", // cyan
  w: "#f3ead6", // paper
  m: "#fff1c2", // moon
  v: "#9b8cff", // lavender
  k: "#15102e", // ink
  S: "#ffd98a", // shine on amber
  R: "#a81c3c", // crimson in shadow
  T: "#0b7a2c", // the clubs' green, as printed on the cards
  V: "#5a44c0", // violet in shadow
  L: "#ff9bd0", // pink (the queens)
  P: "#ffb27a", // skin
};

type Art = string[];

const ART: Record<Contract, Art> = {
  diamond_rush: [
    ".................",
    "..........a......",
    ".........aSa.....",
    "........aSSSa....",
    ".ggg...aSSaaaa...",
    "......aSSaaaaaa..",
    ".....aSSaaaaaaaa.",
    "ggg.aSSaaaaaaaaoa",
    "....aSaaaaaaaaooa",
    ".....aaaaaaaaooa.",
    "ggggg.aaaaaaooa..",
    ".......aaaaooa...",
    "........aaooa....",
    "..ggg....aoa..g..",
    "..........a..ggg.",
    "..............g..",
    ".................",
    ".................",
  ],
  kill_the_king: [
    "...g....g....g...",
    "...gg..ggg..gg...",
    "...ggggggggggg...",
    "...ogrgggggrgo...",
    "...ooooooooooo...",
    "..rrrrr...rrrrr..",
    ".rrrrrrr.rrrrrrr.",
    "rrrwwwrrrrwwwrrrr",
    "rrrwwwrrrwwwrrrRr",
    "rrrwwwrrwwwrrrrRr",
    ".rrwwwwwwwrrrrRr.",
    ".rrwwwwwwwrrrrRr.",
    "..rwwwrrwwwrrRr..",
    "...wwwrrrwwwrr...",
    "...wwwrrrrwwwr...",
    ".....rrrrrrR.....",
    "......rrrRr......",
    ".......rrr.......",
  ],
  cursed_eight: [
    "..v...........v..",
    "..vv.........vv..",
    "..Vvwwwwwwwwwvv..",
    "v..wwwTTTTTwww..v",
    "...wwTTwwwTTww...",
    "v..wwTTwwwTTww..v",
    "vv.wwwTTTTTwww.vv",
    ".v.wwTTwwwTTww.v.",
    ".v.wwTTwwwTTww.v.",
    "vv.wwwTTTTTwww.vv",
    "v..wwwwwwwwwww..v",
    "vv.wwwwTTTwwww.vv",
    "Vv.wwwwTTTwwww.vV",
    ".vvwwTTwTwTTwwvv.",
    ".VvwwTTTTTTTwwvV.",
    "..VwwwwwTwwwwwV..",
    "...wwwwTTTwwww...",
    "....wwwwwwwww....",
  ],
  last_call: [
    ".ggggggggggggggg.",
    ".ooooooooooooooo.",
    "...w.........w...",
    "...w.........w...",
    "...ww.......ww...",
    "....wwo...oww....",
    ".....wwooow......",
    "......wwoww......",
    ".......www.......",
    "......ww.ww......",
    ".....ww.r.ww.....",
    "....ww..r..ww....",
    "...ww..ooo..ww...",
    "...w.ooooooo.w...",
    "...wooooooooow...",
    ".ggggggggggggggg.",
    ".ooooooooooooooo.",
    ".................",
  ],
  ladies_night: [
    ".................",
    ".....mmmmm.......",
    "...mmmmm.g.g.g...",
    "..mmmm...ggggg...",
    ".mmmm....ooooo...",
    ".mmm....LLLLLLL..",
    "mmmm...LLLLLLLLL.",
    "mmm....LLL...LLL.",
    "mmm....LLL...LLL.",
    "mmm....LLL...LLL.",
    "mmm....LLL...LLL.",
    "mmmm...LLL.L.LLL.",
    ".mmm...LLL.LLLLL.",
    ".mmmm...LLLLLLL..",
    "..mmmmm......LLL.",
    "...mmmmmmmmm.....",
    ".....mmmmmmm.....",
    ".................",
  ],
  greedy_hands: [
    "......kkkkk......",
    ".kkkkkkwwwkkkkkk.",
    ".kwwwwkwvwkwwwwk.",
    ".kwvvwkwvwkwvvwk.",
    ".kwvvwkwvwkwvvwk.",
    ".kwvvwkwvwkwvvwk.",
    ".kwwwwkwvwkwwwwk.",
    "..kkkkkkkkkkkkkk.",
    "..kPPkPPkPPkPPk..",
    ".kkPPkPPkPPkPPkk.",
    "kPkPPkPPkPPkPPkPk",
    "kPPkkPkkPkkPkkPPk",
    "kPPPPPPPPPPPPPPk.",
    ".kPPPPPPPPPPPPk..",
    "..kPPPPPPPPPkk...",
    "...kggggggggk....",
    "...kooooooook....",
    ".................",
  ],
  la_grande: [
    "........g........",
    "........g........",
    ".r.....ggg.....r.",
    "..rr...gmg...rr..",
    "..rrr..gmg..rrr..",
    "...rrggmmmggrr...",
    "....rgmmwmmgr....",
    "..gggmmwwwmmggg..",
    "ggmmmmwwwwwmmmmgg",
    "..gggmmwwwmmggg..",
    "....rgmmwmmgr....",
    "...rrggmmmggrr...",
    "..rrr..gmg..rrr..",
    "..rr...gmg...rr..",
    ".r.....ggg.....r.",
    "........g........",
    "........g........",
    ".................",
  ],
  jacks_ladder: [
    "..cc.........cc..",
    "..cc.........cc..",
    "..ccccccccccccc..",
    "..cc.........cc..",
    "..cc.gggggg..cc..",
    "..cc....gg...cc..",
    "..cccc..gg.cccc..",
    "..cc....gg...cc..",
    "..cc....gg...cc..",
    "..cc.gg.gg...cc..",
    "..cc.gg.gg.cccc..",
    "..cc.ggggg...cc..",
    "..cc..ggg....cc..",
    "..cc.........cc..",
    "..ccccccccccccc..",
    "..cc.........cc..",
    "..cc.........cc..",
    ".................",
  ],
};

export function PixelArt({ art, size = 4, className }: { art: Art; size?: number; className?: string }) {
  const w = art[0].length, h = art.length;
  const rects = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = COLORS[art[y][x]];
      if (!c) continue;
      // Neighbours of one colour become one rectangle.
      const from = x;
      while (art[y][x + 1] === art[y][from]) x++;
      rects.push(<rect key={`${from},${y}`} x={from} y={y} width={x - from + 1.02} height={1.02} fill={c} />);
    }
  }
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w * size} height={h * size} shapeRendering="crispEdges" className={className} aria-hidden>
      {rects}
    </svg>
  );
}

export function GameSigil({ id, size = 4, className = "sigil" }: { id: Contract; size?: number; className?: string }) {
  return <PixelArt art={ART[id]} size={size} className={className} />;
}

const SPARK: Art = ["..g..", "..g..", "ggwgg", "..g..", "..g.."];
const SPARK_DIM: Art = ["..o..", "..o..", "ooooo", "..o..", "..o.."];

const LETTER: Art = [
  "kkkkkkkkkkkkkkk",
  "kkwwwwwwwwwwwkk",
  "kwkwwwwwwwwwkwk",
  "kwwkwwwwwwwkwwk",
  "kwwwkwwwwwkwwwk",
  "kwwwwkgggkwwwwk",
  "kwwwwggwggwwwwk",
  "kwwwwwgggwwwwwk",
  "kwwwwwwwwwwwwwk",
  "kwwwwwwwwwwwwwk",
  "kkkkkkkkkkkkkkk",
];

/** A sealed letter: the suggestion box. */
export const Letter = ({ size, className }: { size: number; className: string }) => <PixelArt art={LETTER} size={size} className={className} />;

/** A tiny four-pointed pixel star used as an ornament. */
export const Spark = ({ size = 10, dim = false }: { size?: number; dim?: boolean }) => (
  <PixelArt art={dim ? SPARK_DIM : SPARK} size={Math.max(1, Math.round(size / 5))} className="spark" />
);
