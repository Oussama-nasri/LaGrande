// Pixel sigils for the eight games, authored by hand as tiny colour bitmaps
// and drawn as crisp SVG squares, so they match the pixel cards on the table.
import type { Contract } from "../engine/protocol";

export const COLORS: Record<string, string> = {
  g: "#ffc23d", // gold
  o: "#d9821f", // deep gold
  a: "#f07d14", // amber (diamonds)
  r: "#e8364f", // crimson (hearts)
  t: "#3fe3bf", // teal glow (clubs)
  c: "#4fe0ff", // cyan
  w: "#f3ead6", // paper
  m: "#fff1c2", // moon
  v: "#9b8cff", // lavender
  k: "#15102e", // ink
};

type Art = string[];

const ART: Record<Contract, Art> = {
  diamond_rush: [
    "..g.......g..",
    ".ggg.....ggg.",
    "..g...a...g..",
    ".....aaa.....",
    "....aaaaa....",
    "...aaaaaaa...",
    "..aaaaaaaaa..",
    "...aaaaaaa...",
    "....aaaaa....",
    ".g...aaa...g.",
    "ggg...a...ggg",
    ".g.........g.",
  ],
  kill_the_king: [
    "..g...g...g..",
    "..gg.ggg.gg..",
    "..ggggggggg..",
    "..ooooooooo..",
    ".............",
    "...rrr.rrr...",
    "..rrrrrrrrr..",
    "..rrrrrrrrr..",
    "...rrrrrrr...",
    "....rrrrr....",
    ".....rrr.....",
    "......r......",
  ],
  cursed_eight: [
    "...ttttttt...",
    "..tt.....tt..",
    "..tt.....tt..",
    "...ttttttt...",
    "..tt.....tt..",
    "..tt.....tt..",
    "...ttttttt...",
    ".............",
    ".....www.....",
    "...ww.w.ww...",
    "...wwwwwww...",
    "......w......",
  ],
  last_call: [
    ".ggggggggggg.",
    "..w.......w..",
    "..ww.....ww..",
    "...ww...ww...",
    "....wwoww....",
    ".....wow.....",
    ".....wow.....",
    "....w.o.w....",
    "...w..o..w...",
    "..w..ooo..w..",
    "..w.ooooo.w..",
    ".ggggggggggg.",
  ],
  ladies_night: [
    "....mmmm.....",
    "..mmmm.....w.",
    ".mmm......www",
    ".mmm.......w.",
    "mmm..........",
    "mmm.....w....",
    "mmm....www...",
    "mmm.....w....",
    ".mmm.........",
    ".mmmm.....w..",
    "..mmmmmm.....",
    "....mmmmm....",
  ],
  greedy_hands: [
    "kkkkkkkk.....",
    "kvvvvvvk.....",
    "kvkkkkkkkk...",
    "kvkwwwwwwwk..",
    "kvkwrrrrrwk..",
    "kvkwrwwwwwk..",
    "kkkwrrrrwwk..",
    "..kwwwwwrwk..",
    "..kwwwwwrwk..",
    "..kwrrrrwwk..",
    "..kwwwwwwwk..",
    "..kkkkkkkkk..",
  ],
  la_grande: [
    "......g......",
    "......g......",
    ".....ggg.....",
    ".r...gwg...r.",
    "....ggwgg....",
    "ggggggwwggggg",
    "gwwwwwwwwwwwg",
    "ggggggwwggggg",
    "....ggwgg....",
    ".r...gwg...r.",
    ".....ggg.....",
    "......g......",
  ],
  jacks_ladder: [
    ".............",
    ".c.c.ggg.c.c.",
    ".....ggg.....",
    ".............",
    ".c.c.ggg.c.c.",
    ".....ggg.....",
    ".............",
    ".c.c.ggg.c.c.",
    ".....ggg.....",
    ".............",
    ".c.c.ggg.c.c.",
    ".....ggg.....",
  ],
};

export function PixelArt({ art, size = 4, className }: { art: Art; size?: number; className?: string }) {
  const w = art[0].length, h = art.length;
  const rects = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = COLORS[art[y][x]];
      if (c) rects.push(<rect key={`${x},${y}`} x={x} y={y} width={1.02} height={1.02} fill={c} />);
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

/** A tiny four-pointed pixel star used as an ornament. */
export const Spark = ({ size = 10, dim = false }: { size?: number; dim?: boolean }) => (
  <PixelArt art={dim ? SPARK_DIM : SPARK} size={Math.max(1, Math.round(size / 5))} className="spark" />
);
