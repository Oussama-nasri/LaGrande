// The parts of a player's face, drawn on the same 20×20 grid as the rivals.
// `avatar.ts` puts them together and adds the gestures. The rows are shared out
// so that no part can hide a gesture:
//
//   rows 6–7  brows      rows 8–10  eyes      rows 11–12  nose
//   rows 13–15  mouth; a beard always leaves room around it

export const SKINS = ["#ffe3cb", "#f8cda6", "#e8b48c", "#cf9763", "#b27847", "#8f5a35", "#6d4129", "#5a3526"];
export const HAIRS = ["#2a2238", "#4a2c20", "#7a4a2a", "#a2512a", "#d9622b", "#e0a040", "#f3dc9a", "#8f8a9c", "#e9e6f2", "#ff6fa5", "#3fa7e8", "#3cc98e", "#8a5cf0"];
export const IRISES = ["#4a2413", "#7d4d12", "#2c7a3c", "#2563c4", "#55607a", "#6d35b5"];
export const CLOTHS = ["#e8364f", "#ff8a3c", "#ffc23d", "#3cc98e", "#2fb4d8", "#3f63d8", "#8f6bf0", "#ff7fb0", "#f3ead6", "#3a3550"];
export const BACKS = ["#3b3289", "#14544f", "#6b2a58", "#1d4c7c", "#7a3a1c", "#2f5a2c", "#7c2338", "#34304e"];

/** Rows of art from `top` down. Ten columns are mirrored, twenty are drawn as they are. */
export interface Art { top: number; rows: string[] }
const art = (top: number, ...rows: string[]): Art => ({ top, rows });

/** H hair, h its shine, d its shade; B is hair behind the head, z very short hair. */
export const HAIR: (Art | null)[] = [
  null,
  // buzz cut
  art(2, ".....zzzzz", "....zzzzzz", "....zzzzzz", "....zzzzzz", "....z.....", "....z....."),
  // side part
  art(1, "......HHHHHHHH......", "....HHhhhHHHHHHH....", "...HHhhHHHHHHHHHH...", "...HhHHHHHHHdHHHH...", "...HHHHHHHHdHHHHH...", "...HHHHHHd.....dH...", "...HHd..........H...", "...H............H..."),
  // quiff
  art(0, "......hhhHHHHH......", "....HhhhHHHHHHHH....", "....HHHHHHHHHHHH....", "....HHHHHHHHHHHH....", "....dHHHHHHHHHHd....", "....dd........dd....", "....d..........d....", "....d..........d...."),
  // spikes
  art(0, "....H...H...H..H....", "...HH..HH..HHHHH....", "...HhHHhHHhHHHHHH...", "..HHhHHhHHhHHHHHH...", "...HHHHHHHHHHHHHHH..", "...HHHHHHHHHHHHHH...", "...HHdHHd.dHHd.HH...", "...H............H..."),
  // short curls
  art(1, ".....HHH.HHHH.HH....", "...HHhHHHhHHHHhHH...", "..HHhHHHhHHHHhHHHH..", "..HHHHdHHHHdHHHHHH..", "..HdHHHHdHHHHHdHHH..", "..HHH.HHH..HHH.HHH..", "..HH............HH..", "...H............H..."),
  // afro
  art(1, "....HHHHHHHHHHHH....", "..HHHhhHHHHHHHHHHH..", ".HHhhHHHHHHHHHHHHHH.", ".HhHHHHHHHHHHHHHHdH.", ".HHHHHHHHHHHHHHHHHH.", ".HHHHH........HHHHH.", ".HHHB..........BHHH.", ".HHHB..........BHdH.", ".HHBB..........BBHH.", ".HHBB..........BBHH.", "..HBB..........BBH..", "...BB..........BB..."),
  // bob
  art(1, "......HHHHHHHH......", "....HHHhhhhHHHHH....", "...HHhhHHHHHHHHHH...", "..HHhHHHHHHHHHHHHH..", "..HHHHHHHHHHHHHHHH..", "..HHHHHHHHHHHHHHHH..", "..HHB..........BHH..", "..HHB..........BHH..", "..HHB..........BHH..", "..HHB..........BHH..", "..HHB..........BHH..", "..HHB..........BHH..", "..HHB..........BHH..", "..HHBB........BBHH..", "..dHBB........BBHd.."),
  // long and straight, parted in the middle
  art(1, "......HHHHHHHH......", "....HHhhHHHhhHHH....", "...HHhHHHdHHHhHHH...", "..HHhHHHHdHHHHhHHH..", "..HHHHHHd.dHHHHHHH..", "..HHHHd......dHHHH..", "..HHH..........HHH..", "..HHB..........BHH..", "..HHB..........BHH..", "..HHB..........BHH..", "..HHB..........BHH..", "..HHB..........BHH..", "..HHB..........BHH..", "..HHBB........BBHH..", "..HHBBB......BBBHH..", "..HHBBBB....BBBBHH..", "..HHHBBB....BBBHHH..", "..dHHH........HHHd.."),
  // long waves
  art(1, ".....HHHHHHHHHH.....", "...HHhhHHHHHHHHHH...", "..HHhhHHHHHHHHHHHH..", "..HhHHHHHHHHdHHHHH..", ".HHHHHHHHHHd.dHHHHH.", ".HHHHHHd......dHHHH.", "..HHH..........HHH..", "..HHB..........BHH..", ".HHHB..........BHHH.", ".HhHB..........BHHH.", "..HHB..........BHH..", "..HHB..........BHH..", ".HHHB..........BHHH.", ".HhHBB........BBHHH.", "..HHBBB......BBBHH..", "..HHBBBB....BBBBHH..", ".HHHBBB......BBBHHH.", ".dHHH..........HHHd."),
  // ponytail, over the shoulder
  art(1, "......HHHHHHHH......", "....HHhhhHHHHHHH....", "...HHhhHHHHHHHHHH...", "...HhHHHHHHHHHHHHH..", "...HHHHHHHHHHHHHHHH.", "....HHHd....dHHHdHH.", "....H..........HdHH.", "................HHH.", "................HhH.", "................HhH.", "................HHH.", "................HHH.", "................HHH.", "................HH..", "................H..."),
  // top bun
  art(0, "........HHHH........", ".......HhhHHH.......", ".......HHHHHH.......", ".....HHddddddHH.....", "....HHhhHHHHHHHH....", "....HHHHHHHHHHHH....", "....HHd......dHH....", "....H..........H...."),
  // two puffs
  art(1, "......HHHHHHHH......", ".HHH.HhhHHdHHHH.HHH.", "HHhHHHhHHHdHHHHHHhHH", "HHHHdHHHHHdHHHHdHHHH", "HHHHdHHHHHdHHHHdHHHH", ".HHHHHHd....dHHHHHH.", "...HH..........HH...", "...H............H..."),
  // locs, with gold beads
  art(1, ".....HHHHHHHHHH.....", "...HhHdHhHdHhHdHH...", "..HhHdHhHdHhHdHhHH..", "..HHdHHdHHdHHdHHdH..", "..HdHHdHHdHHdHHdHH..", "..HdH.dH....Hd.HdH..", "..HdH..........HdH..", "..HdB..........BdH..", "..HdB..........BdH..", "..HdB..........BdH..", "..HdB..........BdH..", "..HdB..........BdH..", "..HdB..........BdH..", "..HdBB........BBdH..", "..HdBBB......BBBdH..", "..gdg..........gdg..", "..H.H..........H.H.."),
  // mohawk
  art(0, "........HhhH........", "........HhhH........", "........HhHH........", ".......HHhHHH.......", "....zzzHHhHHHzzz....", "....zzzHHHHHHzzz....", "....z....HH....z....", "....z..........z...."),
  // mop, down to the brows
  art(1, "......HHHHHHHH......", "....HHhhhHHHHHHH....", "...HHhhHHHHHHHHHH...", "..HHhHHHHHHHHHHHHH..", "..HHHHHHHHHHHHHHHH..", "..HHHhHHHhHHHhHHHH..", "..HHdHH.dHHd.HHdHH..", "..HH............HH..", "..HH............HH..", "...H............H..."),
  // bald on top
  art(6, "...HH..........HH...", "..HHH..........HHH..", "..HhH..........HHH..", "..HHH..........HHH..", "...HH..........HH..."),
];

/** The columns the skin fills, by row from 4 to 16. */
export const SHAPES: [number, number][][] = [
  // round
  [[6, 13], [5, 14], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [5, 14], [7, 12]],
  // square
  [[5, 14], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [5, 14]],
  // slim
  [[6, 13], [5, 14], [5, 14], [5, 14], [5, 14], [5, 14], [5, 14], [5, 14], [5, 14], [5, 14], [5, 14], [6, 13], [7, 12]],
  // heart
  [[5, 14], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [4, 15], [5, 14], [5, 14], [6, 13], [8, 11]],
];

/** H hair, h its shine, q stubble. Rows 13 and 14 stay open from column 7 to 12: the mouth lives there. */
export const BEARDS: (Art | null)[] = [
  null,
  // stubble
  art(11, "....q.....", "....qqqqqq", "....qqq...", "....qqq...", ".....qqqqq", ".......qqq"),
  // moustache
  art(12, "......HHHH"),
  // handlebar
  art(11, ".....H....", "......HHHH"),
  // goatee
  art(15, "........HH", "........HH", ".........H"),
  // moustache and goatee
  art(12, ".......HHH", ".......H..", ".......H..", ".......HHH", "........HH"),
  // full
  art(10, "....H.....", "....H.....", "....HHHHHH", "....HHH...", "....HHH...", "....HHhHHH", ".....HHHhH", ".......HHH"),
  // long
  art(10, "....H.....", "....H.....", "....HHHHHH", "....HHH...", "....HHH...", "....HHhHHH", "....HHHhHH", ".....HhHHH", "......HHhH", ".......HHH"),
];

/** s shade, l light. */
export const NOSES: Art[] = [
  art(11, ".........s"),
  art(11, "........ss", ".........s"),
  art(11, ".........l", "........ss"),
  art(9, "..........s.........", "..........s.........", "..........s.........", ".........ss........."),
  art(10, "..........s.........", "..........ss........", ".........ss........."),
];

/** p blush, f freckle, e mole, s line, n scar, w plaster, c and g paint. */
export const MARKS: (Art | null)[] = [
  null,
  art(11, ".....f.f..", "....f.f..."),
  art(11, "....pp....", "....pp...."),
  art(12, ".............e......"),
  // dimples
  art(12, "......s...", "......s..."),
  // the lines of a long life
  art(5, ".......sss", "", "", "", "....s.....", "....s.....", ".....s....", "......s..."),
  // a scar over the eye
  art(6, "............n.......", "............n.......", "", "", "", "............n.......", ".............n......"),
  // a plaster
  art(11, "....ww..............", "....wtw.............", ".....ww............."),
  // two stripes
  art(11, "....cc....", "..........", "....cc...."),
  // a star
  art(11, ".............g......", "............ggg.....", ".............g......"),
];

/**
 * On the head. C cloth, c its light, x its shade; the other letters are in
 * HAT_INK. `hair`: the first row where hair shows again; "none" hides it all.
 * `drop`: how many rows the head sinks to make room for something tall (the
 * art counts from the top of the picture, the hair from the head). `blink`:
 * rows that change while the eyes are shut.
 */
export interface Hat { hair: number | "all" | "none"; drop?: number; art: Art; blink?: Record<number, string> }
export const HAT_INK: Record<string, string> = {
  y: "#ffe14d", Y: "#d9a01f", h: "#fff6b0", o: "#ff8a3c", O: "#c4521a", n: "#56d364", N: "#23874a", b: "#8a5a34",
  e: "#b4bdd4", E: "#6f7a9c", p: "#ff9cc2", u: "#4fa8ff", R: "#a31d3a",
};
export const HATS: (Hat | null)[] = [
  null,
  // cap
  { hair: 6, art: art(1, "......CCCCCCC.......", "....CCccCCCCCCC.....", "...CCccCCCCCCCCC....", "...CcCCCCCCCCCCC....", "...CCCCCCCCCCCCCC...", "..xxxxxxxxxxxxxxxxx.") },
  // tarboosh
  { hair: 5, art: art(0, "......CCCCCCCg......", "......CcCCCCCCg.....", ".....CCcCCCCCCg.....", ".....CcCCCCCCCg.....", ".....CCCCCCCCCg.....", "....xxxxxxxxxxgg....") },
  // turban
  { hair: 7, art: art(0, "......CCCCCCCC......", "....CCccCCCCCCCC....", "...CccCCCxCCCCCCC...", "..CCCCCxxgxxCCCCCC..", "..CccxxCCxCCxxCCCC..", "..CxxCCCCxCCCCxxCC..", "...CCCC.....xCCCC...") },
  // hijab
  { hair: "none", art: art(1, "......CCCC", "....CCccCC", "...CCcCCCC", "..CCcCCCCC", "..CCCCCxxx", "..CCCx....", "..CCx.....", "..CCx.....", "..CCx.....", "..CCx.....", "..CCx.....", "..CCx.....", "..CCCx....", "..CCCCx...", "..CCCCCCxx", "..CCCccCCC", "..CCccCCCC", ".CCCCCCCCC") },
  // headscarf held by a cord
  { hair: "none", art: art(1, "......wwww", "....wwwwww", "...wwCwCwC", "..kkkkkkkk", "..wwwwwwww", "..wCww....", "..wwC.....", "..wCw.....", "..wwC.....", "..wCw.....", "..wwC.....", "..wCw.....", "..wwC.....", "..wCwC....", "..wwCw....", "..wCwCw...", "..wwCwC...", ".wwCwCw...") },
  // headphones
  { hair: "all", art: art(0, "......kkkk", "....kkkkkk", "...kk.....", "...k......", "..k.......", "..k.......", "..k.......", ".CCC......", ".CcC......", ".CcC......", ".CCC......", "..C.......") },
  // flowers
  { hair: "all", art: art(3, "....C....w....C.....", "...CgC..wgw..CgC.w..", "..w.C.CC.w.CC.C.wgw.", ".wgw..Cg....gC...w..", "..w.................") },
  // wizard
  { hair: 6, art: art(0, "..........CCC.......", "........CCCCCx......", ".......CCgCCC.......", "......CcCCCCCC......", ".....CcCCCCgCCC.....", "....CcCCCCCCCCCC....", ".xxxxxxxxxxxxxxxxxx.") },
  // halo
  { hair: 2, drop: 3, art: art(0,
    "......hhyyyyyy......",
    "....hy........yy....",
    "......YYYYYYYY......",
  ) },
  // horns
  { hair: "all", drop: 2, art: art(0,
    "..C.......",
    ".cC.......",
    ".cCC......",
    ".cCCx.....",
    "..CCCx....",
    "...CCx....",
  ) },
  // banana peel
  { hair: 3, drop: 3, art: art(0,
    ".........bb.........",
    ".........YY.........",
    "........yyyy........",
    "......hyyyyyyy......",
    ".....hyyYyyYyyy.....",
    "...hyyyYyyyyYyyyy...",
    "..hyyyYyyyyyyYyyyy..",
    "..yyyY..yyyy..Yyyy..",
    ".yyyY....yy....Yyyy.",
    ".yyY............Yyy.",
    ".yY..............Yy.",
    ".b................b.",
  ) },
  // fried egg
  { hair: 3, drop: 1, art: art(0,
    "....................",
    ".......wwwww........",
    ".....wwwyyywww......",
    "...wwwwyhhyyywwww...",
    "..wwwwwyhyyyywwwww..",
    "..wwwwwwyyyYwwwwww..",
    "...wwwe.wwwwww.eww..",
    "...we....ww.....e...",
  ) },
  // rubber duck
  { hair: 3, drop: 3, art: art(0,
    "..........yyy.......",
    ".........hykyoo.....",
    ".........yyyyoo.....",
    ".....y...yyyy.......",
    ".....yyyyyyyyy......",
    ".....yyYYYyyyy......",
    "......yyyyyyy.......",
  ), blink: { 1: ".........hyyyoo....." } },
  // propeller cap
  { hair: 5, drop: 2, art: art(0,
    "...eeeee.kk.eeeee...",
    ".........rr.........",
    ".......rryyuu.......",
    ".....rrryyyyuuu.....",
    "....rrrryyyyuuuu....",
    "...rrrryyyyyyuuuu...",
    "...rrrryyyyyyuuuu...",
    "..nnnnnnnnnnnnnnnn..",
  ), blink: { 0: "........ekke........" } },
  // traffic cone
  { hair: 4, drop: 3, art: art(0,
    ".........oo.........",
    "........oooo........",
    "........wwww........",
    ".......oooooo.......",
    ".......wwwwww.......",
    "......oooooooo......",
    "....OOOOOOOOOOOO....",
  ) },
  // saucepan
  { hair: 6, drop: 1, art: art(0,
    "......eeeeeeeee.....",
    ".....ewweeeeeeee....",
    ".....eweeeeeeeEE....",
    ".....eweeeeeeeEEbbbb",
    ".....eeeeeeeeeEEbbbb",
    ".....eeeeeeeeeEE....",
    "....EEEEEEEEEEEEE...",
  ) },
  // arrow
  { hair: "all", drop: 1, art: art(0,
    "....................",
    "....................",
    "....................",
    "....................",
    "rr................e.",
    ".rr...............ee",
    "bbbb............bbee",
    ".rr...............ee",
    "rr................e.",
  ) },
  // sprout
  { hair: 2, drop: 3, art: art(0,
    "....nnn.....nnn.....",
    "...nnNnn...nnNnn....",
    "....nnNn...nNnn.....",
    "......nNn.nNn.......",
    ".........N..........",
    ".........N..........",
    ".........N..........",
  ) },
  // birthday cake
  { hair: 4, drop: 3, art: art(0,
    "......y...y...y.....",
    "......p...u...p.....",
    "......p...u...p.....",
    ".....wwwwwwwwwww....",
    ".....pwppwpppwpp....",
    ".....ppppppppppp....",
    ".....wgwwrwwgwwr....",
    "....eeeeeeeeeeeee...",
  ), blink: { 0: ".....y...y...y......" } },
  // unicorn
  { hair: 2, drop: 3, art: art(0,
    "..........h.........",
    ".........pw.........",
    ".........wu.........",
    "...ww....up....ww...",
    "..wpww..pwwu..wwpw..",
    "..wppw..wuup..wppw..",
    "...wpw..uppw..wpw...",
  ) },
  // bunny ears
  { hair: 2, drop: 3, art: art(0,
    "....ww.....ww.......",
    "...wppw...wppwww....",
    "...wppw...wppwwww...",
    "...wppw...wpw.www...",
    "...wppw...wpw.......",
    "....wpw...wpw.......",
    "....www...www.......",
  ) },
  // shark
  { hair: 6, drop: 2, art: art(0,
    "........EE..........",
    "........eEE.........",
    ".....eeeeeeeeee.....",
    "....eeeeeeeeeeee....",
    "...eewkeeeeeekwee...",
    "..eeeeeeeeeeeeeeee..",
    "..eeRRRRRRRRRRRRee..",
    "..eewRwRwRwRwRwRee..",
    "..eE............Ee..",
  ), blink: { 4: "...eekkeeeeeekkee..." } },
];

/** V cloth, v its shade, u its light, S skin. Row 17 is at the neck. */
export const CLOTHES: Art[] = [
  // t-shirt
  art(18, "....VVVvSS", "..VVuVVVvv"),
  // shirt
  art(17, "......ww..", "...VVVwwwS", "..VuVVVwwk"),
  // hood
  art(16, "...vv.....", "..vVVv....", "..VVVVvvvv", ".VuVVVVwVV"),
  // jacket and tie
  art(17, "......w...", "....VVVwwr", "..VuVVVVwr"),
  // roll neck
  art(17, "......vVVV", "....VVvvvv", "..VuVVVVVV"),
  // straps
  art(18, "....SVSSSS", "..SSSVVVVV"),
  // stripes
  art(18, "....VVVvSS", "..wwwwwwww"),
  // scarf
  art(16, ".....VVVVV..........", ".....VuVVVVVVVV.....", "....VVVVVVVVVVVV....", "..kkkkkVVuVkkkkkkk.."),
  // dungarees
  art(18, "....wVwwSS", "..wwwVgVVV"),
];
