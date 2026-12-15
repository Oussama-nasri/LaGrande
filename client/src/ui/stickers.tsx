// The stickers handed out with each match's titles: original pixel art with a
// white die-cut edge, drawn as crisp SVG like the game sigils in icons.tsx.
import { placeOf } from "../game/stats";
import type { Seat } from "../engine/protocol";

export type StickerId = "king" | "heir" | "pebble" | "satellite" | "broom" | "blackhole" | "jester" | "potato";

const COLORS: Record<string, string> = {
  "g": "#ffc23d",
  "o": "#d9821f",
  "m": "#fff1c2",
  "y": "#f5d98a",
  "r": "#e8364f",
  "R": "#a41d33",
  "c": "#4fe0ff",
  "C": "#1f8db3",
  "k": "#15102e",
  "v": "#9b8cff",
  "V": "#6254b8",
  "w": "#f3ead6",
  "W": "#c4b9a8",
  "b": "#b9794a",
  "B": "#84502e",
  "p": "#ff8fa8",
  "a": "#f07d14",
  "t": "#3fe3bf",
  "#": "#ffffff",
};

const ART: Record<StickerId, string[]> = {
  king: [
    ".....###...###...###......",
    "....##k##.##k##.##k##.....",
    "....#kgk###kgk###kgk#.....",
    "....#kggk#kgggk#kggk#.....",
    "....#kgggkgggggkgggk#.....",
    "....#kgggggggggggggk#.....",
    "....#kgggrggcggrgggk#.....",
    "....#koooooooooooook#.....",
    "....##kkkkkkkkkkkkk##.....",
    ".....###kkmmmmmykk##......",
    ".....##kmmmmmmmmmyk##.....",
    "....##kmmmmmmmmmmmyk##....",
    "...##kmmmmmmmmmmmyyyk##...",
    "...#kkkkkkkkkkkkkkkkkk#...",
    "...#kmkcwkkkmmkcwkkkyk#...",
    "...#kmkckkkkmmkckkkkyk#...",
    "...#kmmkkkkmmmmkkkkyyk#...",
    "...#kmmmmmmmmmmmmmmyyk#...",
    "...#kypmmmmmmmmmkmpyyk#...",
    "...#kymyymkmmmmkmmyyyk#...",
    "...##kyymmmkkkkmmyyyk##...",
    "....##kyymmmmmmmyyyk##....",
    ".....##kyyyyyyyyyyk##.....",
    "......##kkyyyyyykk##......",
    ".......###kkkkkk###.......",
    ".........########.........",
  ],
  heir: [
    "..........................",
    ".......###.###.###........",
    "......##k###k###k##.......",
    "......#kwk#kwk#kwk#.......",
    "......#kwwkwwwkwwk#.......",
    "......#kwwwwwwwwwk#.......",
    "......#kwcwwrwwcwk#.......",
    "......#kWWWWWWWWWk###.....",
    "......##kkkggggkk##k##....",
    "....#####kggggggk#kck##...",
    "...##kkkkkggggggkkccck#...",
    "..##kggggggggggggoocok##..",
    "..#kggggwwgggwwgooooook#..",
    "..##kgggwkgggwkgoooook##..",
    "...##kggwwgggwwoooook##...",
    "....#kgggggggggoooook#....",
    "....##kgggggkkoooook##....",
    ".....##kgggkgokoook##.....",
    ".....##kgggggoooook##.....",
    ".....#kgggggoooooook#.....",
    ".....#kgggggoooooook#.....",
    ".....#kggggkkkkooook#.....",
    ".....#kggkk####kkook#.....",
    ".....##kk###..###kk##.....",
    "......####......####......",
    "..........................",
  ],
  pebble: [
    "..........................",
    "..........................",
    "..........................",
    "..........................",
    ".........########.........",
    ".......###kkkkkk####......",
    ".....###kkvvvvvVkkk##.....",
    "....##kkvvvvvvvvvvVk##....",
    "....#kvvVVVvvvvvvvvVk#....",
    "....#kvvVkVvvvvkvvvVk##...",
    "...##kvvkvvvvvvvkvvVVk#...",
    "...#kvvvwwkvvwwkvvvVVk##..",
    "..##kvvvwkkvvwkkvvvVVVk#..",
    "..#kvvvvvcvvvvvvvvvVVVk#..",
    "..#kVvvvvcvvkkvvvvvVVVk#..",
    "..##kvvvvvvkvvkvvvVVVVk#..",
    "...#kVvVVvvvvvvvvvVVVk##..",
    "...##kvvvvvvvvvvVVVVVk#...",
    "....#kVVVvvvvvVVVVVVVk#...",
    "....##kVVVVVVVVVVVVVk##...",
    ".....#kVVVVVVVVVVVkk##....",
    ".....##kkkkVVVVVkk###.....",
    "......#####kkkkk###.......",
    "..........#######.........",
    "..........................",
    "..........................",
  ],
  satellite: [
    "..........................",
    "..........................",
    "..........................",
    "............####..........",
    "...........##kk##.........",
    "...........#krrk#.....###.",
    "..........##krrk#...###k##",
    ".......####kWkk######kkak#",
    "......##kkkkWkkkkk##kakk##",
    ".######kwwwwwwwwwWk##kkak#",
    "##kkkkkkwwwwwwwwwWkkkk#k##",
    "#kCCCCCCwkwkwwkwkWCCCCk##.",
    "#kCcCCcCwwkwwwwkwWCcCCck##",
    "#kCcCCcCwkwkwwkwkWCcCCcCk#",
    "#kCcCCcCwwwwwwwwwWCcCCcCk#",
    "#kCcCCcCwwwwwwwwwWCcCCcCk#",
    "#kCCCCCCwwwwkkwwwWCCCCCCk#",
    "##kkkkkkwwwkwwkwwWkkkkkk##",
    ".######kwwwwwwwwwWk######.",
    "......#kWWWWWWWWWWk#......",
    "......##kkkaaaakkk##......",
    ".......####krrk####.......",
    "..........##kk##..........",
    "...........####...........",
    "..........................",
    "..........................",
  ],
  broom: [
    "..........................",
    "....................####..",
    "...................##kk##.",
    "..................##kbbk#.",
    ".................##kbbBk#.",
    "................##kbbBk##.",
    "...............##kbbBk##..",
    "....###.......##kbbBk##...",
    "...##k##.....##kbbBk##....",
    "..##kmk##...##kbbBk##.....",
    "..#kmmmk#####kbbBk##......",
    "..##kmk##kk#kbbBk##.......",
    "...##k##krrkbbBk##........",
    "...###kkggrrbBk##.........",
    "..##kkgggggrrk##..........",
    "..#kgggggoggrrk#####......",
    "..#kggggoggggrrk##k##.....",
    "..#kgggogggoggk##kmk##....",
    ".##kggogggoggk##kmmmk##...",
    ".#kggogggoggok#kmmmmmk#...",
    ".##kggggoggok###kmmmk###..",
    "..##kggoggogk####kmk##k##.",
    "...##kkkkokk#k#k##k##kck#.",
    "....###kok##kckck#####k##.",
    "......##k####k#k##...###..",
    ".......###..#####.........",
  ],
  blackhole: [
    "..........................",
    "..........................",
    ".........########.........",
    ".......###kkkkkk###.......",
    "......##kkVVVVVVkk##......",
    ".....##kVVVkkkkVVVk##.....",
    "....##kVVkkkkkkkkVVk##....",
    "....#kVVwwwkkwwwkkVVk#....",
    "...##kVkwwkkkwwkkkkVk##...",
    "..##kVkkwwwkkwwwkkkkVk##..",
    ".##kkVkkkkkkkkkkkkkkVkk##.",
    "##kaaVkkkwwRwwRwwkkkVaak##",
    "#kaggVkkkRRRRRRRRkkkVggak#",
    "#agggVkkRRRwwwwwRRkkVggga#",
    "#aaggVkkRRRwrwrwRRkkVggaa#",
    "#kaagVkkkRRwrrrwRkkkVgaak#",
    "##kaaaVkkkRwwrwwkkkVaaak##",
    ".##kkagVkkkwwwwwkkVgakk##.",
    "..###kaggggwwwwwgggak###..",
    "....#kraaaaaaaaaaaark#....",
    "....##krrrrrrrrrrrrk##....",
    ".....##kkkkkkkkkkkk##.....",
    "......##############......",
    "..........................",
    "..........................",
    "..........................",
  ],
  jester: [
    "...........###............",
    "..........##k##...........",
    ".....######kmk##.####.....",
    "...###kk##kmmmk###kk###...",
    ".###kkrrk##kmk###kCCkk##..",
    "##kkrrrrrk##kk##kCCCCCk##.",
    "#krrrrrrrrkkggkkCCCCCCCk#.",
    "#krrrrrrrrrkggkCCCCCCCCk#.",
    "#krrrrrrrrrggggCCCCCCCCk#.",
    "#krrrrrrrrrggggCCCCCCCCk#.",
    "#krrkkrrrrrgggggCCCCkkCk##",
    "#kmk#krrrrggggggCCCCk#kmk#",
    "#mmmkkrrrrgggggggCCCkkmmm#",
    "#kmk#kooooooooooooook#kmk#",
    "##k##kooooooooooooook##k##",
    ".#####kwwwwwwwwwwwwk#####.",
    ".....#kwwkwwwwwwkwwk#.....",
    ".....#kwwwkwwwwkwwwk#.....",
    ".....#kwwkwwrrwwkwwk#.....",
    ".....#kwpkwwwwwwkpwk#.....",
    ".....##kwwkkkkkkwwk##.....",
    "......##kwwwppwwwk##......",
    ".......##kwwwwwwk##.......",
    "........##kkkkkk##........",
    ".........########.........",
    "..........................",
  ],
  potato: [
    "...........#####..........",
    "..........##k#k##.........",
    "..........#ktktk#.........",
    ".........###ktk####.......",
    "........##kkktbkkk##......",
    ".......##kbbbbbbbbk##.....",
    "......##kbbbbbbBbbbk#.....",
    ".....##kbBbbbbbbbbbk##....",
    ".....#kbbbbbbbbbbbbbk#....",
    ".....#kbwwwbbwwbbbbbk#....",
    "....##kbwwkbbkwbbbbbk##...",
    "....#kbbwwwbbwwbbbbBBk#...",
    "....#kbbbbbbbbbbbbBBBk####",
    "....#kbbbkbbbbbbbbbBBkkkk#",
    "....#kbbbbkkkkkbbbbBBkttt#",
    "....#kBbbbbbbppbbbbBttCCC#",
    "....#kBbbbbbbppbbbbBCttkk#",
    "######kbBbbbbbbbbbtttCCk##",
    "#kkkkkkBbbbbbbbtttCCCkk##.",
    "#tttttkBbbtttttCCCBBk###..",
    "#CCtttttttCCCCCbBBBk##....",
    "#kkCCCCCCCBbbbBBBBk##.....",
    "###kkkkkkkBBBBBBBk##......",
    "..########kkkkkkk##.......",
    ".........#########........",
    "..........................",
  ],
};

/** Third and last place draw from a small pool, so the mocking stays fresh. */
const THIRD: StickerId[] = ["pebble", "satellite", "broom"];
const LAST: StickerId[] = ["blackhole", "jester", "potato"];

/**
 * The sticker a seat earned. It depends only on the totals, so friends in an
 * online room all see the same titles. Tied players share a place.
 */
export function stickerFor(totals: number[], seat: Seat): StickerId {
  const place = placeOf(totals, seat);
  if (place === 1) return "king";
  if (place === 2) return "heir";
  const pool = place === 3 ? THIRD : LAST;
  const pick = pool[(Math.abs(totals.reduce((a, b) => a + b, 0)) / 5 + seat) % pool.length];
  // The black hole boasts about its points, so it needs some.
  return pick === "blackhole" && totals[seat] <= 0 ? "jester" : pick;
}

/** A sticker's pixel rows and palette, for pictures drawn outside the page. */
export const stickerArt = (id: StickerId) => ({ rows: ART[id], colors: COLORS });

export function Sticker({ id, size = 4, className = "" }: { id: StickerId; size?: number; className?: string }) {
  const art = ART[id];
  const w = art[0].length, h = art.length;
  const rects = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; ) {
      const c = art[y][x];
      let end = x + 1;
      while (end < w && art[y][end] === c) end++;
      if (c !== ".") rects.push(<rect key={`${x},${y}`} x={x} y={y} width={end - x + 0.02} height={1.02} fill={COLORS[c]} />);
      x = end;
    }
  }
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w * size} height={h * size} shapeRendering="crispEdges" className={`sticker ${className}`} aria-hidden>
      {rects}
    </svg>
  );
}
