// The lessons, from the bare basics to the match. Each step is one small
// situation on the table with one goal: the player learns by playing it, not
// by reading. Keep the lines short: one idea per step.
import type { Card, Contract, Seat } from "../engine/protocol";
import { SUIT_SYMBOL, rankOf, suitOf } from "./cards";
import type { LastTrick } from "./model";

/** What happened during a step, for its check and its feedback. */
export interface StepLog {
  plays: { seat: Seat; card: Card }[];
  /** The player's own cards, in order. */
  mine: Card[];
  tricks: { winner: Seat; cards: Card[]; points: number }[];
  /** The player's moves (cards and passes). */
  moves: number;
  passed: boolean;
  tappedLast: boolean;
  chose: Contract | null;
}

type Text = string | ((log: StepLog, names: string[]) => string);

export interface Step {
  contract?: Contract | null;
  master?: Seat;
  /** Every seat's cards: 0 is the player, then Nadia (left), Karim (top), Sofia (right). */
  hands: Card[][];
  /** Who plays first. Play goes clockwise: you, Nadia, Karim, Sofia. */
  leader?: Seat;
  trick?: [Seat, Card][];
  ladder?: Card[];
  lastTrick?: LastTrick;
  tricksWon?: number[];
  /** The number of the first trick played (8 is the last trick of a deal). */
  trickNo?: number;
  /** How many tricks the step plays (trick games). */
  tricks?: number;
  /** Cards each bot plays, in order. Without one, a bot plays its lowest legal card. */
  script?: Partial<Record<Seat, (Card | "pass")[]>>;
  /** A demonstration: everyone plays from the script, the player's card too. */
  watch?: boolean;
  /** Something other than playing a card: tap the last trick, pick a game, or pass. */
  task?: "last" | "choose";
  /** Jack's Ladder: how many moves the player makes in this step. */
  humanMoves?: number;
  /** The games on offer when the task is to choose one. */
  remaining?: Contract[];
  /** The one line said at the start of the step. */
  coach: string;
  /** The goal, as a short chip. */
  goal?: string;
  /** A row of small cards shown with the line. */
  show?: { cards: Card[]; caption?: string; mark?: Card[] };
  /** The right cards, glowing on Hint (and after a few idle seconds). */
  hint?: Card[];
  check?: (log: StepLog) => boolean;
  success: Text;
  fail?: (log: StepLog, names: string[]) => string;
  /** The step ends with a grand sweep. */
  sweep?: boolean;
}

export interface Lesson {
  id: string;
  chapter: number;
  title: string;
  icon: { card: Card } | { sigil: Contract };
  steps: Step[];
}

export const CHAPTERS = ["Tricks", "Points are bad", "The eight games", "Jack's Ladder", "The match"];

const label = (c: Card) => `${rankOf(c)}${SUIT_SYMBOL[suitOf(c)]}`;
const won = (log: StepLog, i = 0) => log.tricks[i]?.winner === 0;
const none = (log: StepLog) => log.tricks.every((t) => t.winner !== 0);
const first = (log: StepLog) => log.mine[0] ?? "";
const SPADES = ["AS", "10S", "KS", "QS", "JS", "9S", "8S", "7S"];
const DIAMONDS = ["AD", "10D", "KD", "QD", "JD", "9D", "8D", "7D"];

export const LESSONS: Lesson[] = [
  // ---------------- Tricks ----------------
  {
    id: "trick",
    chapter: 0,
    title: "Take a trick",
    icon: { card: "AS" },
    steps: [
      {
        watch: true,
        leader: 1,
        hands: [["8S"], ["9S"], ["AS"], ["7S"]],
        script: { 0: ["8S"], 1: ["9S"], 2: ["AS"], 3: ["7S"] },
        coach: "Everyone plays one card in turn. Watch.",
        success: "Karim's Ace is the highest: he takes all four cards. That's a trick.",
      },
      {
        leader: 1,
        hands: [["AS", "8S"], ["9S"], ["KS"], ["7S"]],
        script: { 1: ["9S"], 2: ["KS"], 3: ["7S"] },
        coach: "Your turn last. Take the trick!",
        goal: "Take the trick",
        hint: ["AS"],
        check: (l) => won(l),
        success: "Your Ace beats the King: the four cards are yours.",
        fail: () => "Karim's K♠ beat your 8♠. Try your Ace.",
      },
    ],
  },
  {
    id: "order",
    chapter: 0,
    title: "The order",
    icon: { card: "10H" },
    steps: [
      {
        leader: 2,
        hands: [["10H", "QH", "7H"], ["9H"], ["KH"], ["8H"]],
        script: { 2: ["KH"], 3: ["8H"], 1: ["9H"] },
        coach: "Careful: the 10 ranks second, above the King.",
        show: { cards: SPADES, caption: "strongest → weakest", mark: ["10S"] },
        goal: "Beat the King",
        hint: ["10H"],
        check: (l) => won(l),
        success: "The 10 beats the King. Only an Ace beats a 10.",
        fail: (l) => `Your ${label(first(l))} is below the K. The 10 is higher.`,
      },
      {
        leader: 3,
        hands: [["QD", "9D", "8D"], ["7D"], ["AS"], ["JD"]],
        script: { 3: ["JD"], 1: ["7D"], 2: ["AS"] },
        coach: "Now the other way: stay under Sofia's Jack.",
        show: { cards: DIAMONDS, caption: "strongest → weakest", mark: ["JD"] },
        goal: "Lose this trick",
        hint: ["9D", "8D"],
        check: (l) => !won(l),
        success: "You stayed under: Sofia takes it. Here, losing tricks on purpose is the skill.",
        fail: () => "The Q is above the J, so you took it. Go lower.",
      },
    ],
  },
  {
    id: "follow",
    chapter: 0,
    title: "Follow suit",
    icon: { card: "7H" },
    steps: [
      {
        leader: 1,
        hands: [["AC", "KH", "7H", "9S"], ["9H"], ["10H"], ["8H"]],
        script: { 1: ["9H"], 2: ["10H"], 3: ["8H"] },
        coach: "Hearts were led. If you have a heart, you must play one.",
        goal: "Follow suit",
        check: () => true,
        success: "Always play the led suit when you can. The game greys out the rest.",
      },
      {
        leader: 2,
        hands: [["AS", "KD"], ["7C"], ["8C"], ["9C"]],
        script: { 2: ["8C"], 3: ["9C"], 1: ["7C"] },
        coach: "No clubs at all? Then you may play any card.",
        goal: "Play any card",
        check: () => true,
        success: (l) => `Your ${label(first(l))} can't win: only clubs count. There are no trumps.`,
      },
    ],
  },
  {
    id: "lead",
    chapter: 0,
    title: "The winner leads",
    icon: { card: "7C" },
    steps: [
      {
        leader: 0,
        lastTrick: { leader: 1, winner: 0, cards: ["7S", "9S", "8S", "AS"] },
        tricksWon: [1, 0, 0, 0],
        hands: [["7C", "AH"], ["9C", "8H"], ["KC", "7H"], ["8C", "9H"]],
        coach: "You took the last trick, so you lead the next one.",
        goal: "Lead any card",
        check: () => true,
        success: (l, names) => {
          const w = l.tricks[0].winner;
          return w === 0
            ? "You won again, so you lead again. The golden needle points at whoever plays."
            : `${names[w]} won, so ${names[w]} leads next. The golden needle points at whoever plays.`;
        },
      },
    ],
  },
  // ---------------- Points are bad ----------------
  {
    id: "points",
    chapter: 1,
    title: "Points are bad",
    icon: { sigil: "diamond_rush" },
    steps: [
      {
        watch: true,
        contract: "diamond_rush",
        leader: 1,
        hands: [["7D"], ["KD"], ["9D"], ["AD"]],
        script: { 0: ["7D"], 1: ["KD"], 2: ["9D"], 3: ["AD"] },
        coach: "Points are bad. In Diamond Rush, every ♦ you take costs 5.",
        success: "Sofia took four diamonds: +20 for her. The lowest total wins the match.",
      },
      {
        contract: "diamond_rush",
        leader: 2,
        hands: [["AD", "9D"], ["KD"], ["10D"], ["8D"]],
        script: { 2: ["10D"], 3: ["8D"], 1: ["KD"] },
        coach: "Don't take the diamonds.",
        goal: "Stay under the 10♦",
        hint: ["9D"],
        check: none,
        success: "Karim's 10 takes them, not you. Clean!",
        fail: () => "+20 for you. Play under the 10 to stay clean.",
      },
      {
        contract: "diamond_rush",
        leader: 1,
        hands: [["JD", "7C"], ["8S"], ["KS"], ["9S"]],
        script: { 1: ["8S"], 2: ["KS"], 3: ["9S"] },
        coach: "No spades? Get rid of a diamond on someone else's trick.",
        goal: "Dump your ♦",
        hint: ["JD"],
        check: (l) => suitOf(first(l)) === "D",
        success: "Karim takes your diamond. Dumping bad cards is half the game.",
        fail: () => "You kept your J♦. When you can't follow, throw away danger.",
      },
    ],
  },
  {
    id: "piles",
    chapter: 1,
    title: "Hidden piles",
    icon: { card: "QS" },
    steps: [
      {
        task: "last",
        lastTrick: { leader: 2, winner: 2, cards: ["QS", "KS", "9S", "7S"] },
        tricksWon: [1, 2, 1, 0],
        hands: [["AH", "8D", "9C"], ["7H", "JD", "10C"], ["9H", "QD", "KC"], ["10H", "8C", "7D"]],
        coach: "Taken cards stay face down. Only the last trick can be seen.",
        goal: "Tap the last trick",
        check: (l) => l.tappedLast,
        success: "Points stay hidden until the deal ends: remember what goes by.",
      },
    ],
  },
  // ---------------- The eight games ----------------
  {
    id: "king",
    chapter: 2,
    title: "Kill the King",
    icon: { sigil: "kill_the_king" },
    steps: [
      {
        contract: "kill_the_king",
        leader: 2,
        hands: [["KH", "8H"], ["7H"], ["AH"], ["9H"]],
        script: { 2: ["AH"], 3: ["9H"], 1: ["7H"] },
        coach: "The K♥ costs 60. Karim led the A♥: hide your King under it.",
        goal: "Get rid of the K♥",
        hint: ["KH"],
        check: (l) => l.mine.includes("KH") && none(l),
        success: "+60 for Karim, and the deal stops there.",
        fail: () => "The K♥ is still in your hand. Drop it while the Ace covers it.",
      },
    ],
  },
  {
    id: "eight",
    chapter: 2,
    title: "The Cursed Eight",
    icon: { sigil: "cursed_eight" },
    steps: [
      {
        contract: "cursed_eight",
        leader: 3,
        hands: [["8C", "9H"], ["AS"], ["7S"], ["10S"]],
        script: { 3: ["10S"], 1: ["AS"], 2: ["7S"] },
        coach: "The 8♣ costs 60. You have no spades: dump it!",
        goal: "Dump the 8♣",
        hint: ["8C"],
        check: (l) => first(l) === "8C",
        success: "Nadia's Ace takes the 8♣: +60 for her.",
        fail: () => "The 8♣ is still yours. Throw it away when you can't follow.",
      },
    ],
  },
  {
    id: "queens",
    chapter: 2,
    title: "Ladies' Night",
    icon: { sigil: "ladies_night" },
    steps: [
      {
        contract: "ladies_night",
        leader: 1,
        hands: [["QC", "7C"], ["AC"], ["8C"], ["9C"]],
        script: { 1: ["AC"], 2: ["8C"], 3: ["9C"] },
        coach: "Each queen costs 20. Hide yours under Nadia's Ace.",
        goal: "Drop the Q♣",
        hint: ["QC"],
        check: (l) => first(l) === "QC",
        success: "Nadia takes the queen: +20 for her.",
        fail: () => "You kept the Q♣. Drop queens under a bigger card.",
      },
    ],
  },
  {
    id: "last",
    chapter: 2,
    title: "Last Call",
    icon: { sigil: "last_call" },
    steps: [
      {
        contract: "last_call",
        leader: 0,
        trickNo: 7,
        tricks: 2,
        tricksWon: [2, 2, 1, 1],
        hands: [["AS", "7H"], ["9S", "KH"], ["8S", "10H"], ["7S", "9H"]],
        coach: "The last trick costs 40. Two tricks left, and you lead: plan ahead.",
        goal: "Don't take the last trick",
        hint: ["AS"],
        check: (l) => !won(l, 1),
        success: "Ace first, then the little heart: Karim takes the last trick, +40.",
        fail: () => "Your A♠ took the last trick. Play your big cards early.",
      },
    ],
  },
  {
    id: "greedy",
    chapter: 2,
    title: "Greedy Hands",
    icon: { sigil: "greedy_hands" },
    steps: [
      {
        contract: "greedy_hands",
        leader: 0,
        hands: [["AC", "7C"], ["9C"], ["KC"], ["8C"]],
        coach: "Every trick costs 5. Lead low and let someone else take it.",
        goal: "Lose the trick",
        hint: ["7C"],
        check: none,
        success: "Karim's King takes it: +5 for him.",
        fail: () => "Your Ace took it: +5. Lead your lowest card.",
      },
    ],
  },
  {
    id: "grande",
    chapter: 2,
    title: "La Grande",
    icon: { sigil: "la_grande" },
    steps: [
      {
        contract: "la_grande",
        leader: 2,
        hands: [["QD", "8H"], ["AS"], ["7S"], ["9S"]],
        script: { 2: ["7S"], 3: ["9S"], 1: ["AS"] },
        coach: "La Grande plays all six rules at once. The Q♦ counts twice!",
        show: { cards: ["QD"], caption: "♦ 5 + queen 20 = 25" },
        goal: "Dump the Q♦",
        hint: ["QD"],
        check: (l) => first(l) === "QD",
        success: "Nadia takes 25 for the Q♦ and 5 for the trick: +30.",
        fail: () => "You kept the Q♦, worth 25. Dump it when you can't follow.",
      },
      {
        watch: true,
        sweep: true,
        contract: "la_grande",
        leader: 0,
        trickNo: 8,
        tricksWon: [7, 0, 0, 0],
        hands: [["AS"], ["7S"], ["8S"], ["9S"]],
        script: { 0: ["AS"], 1: ["7S"], 2: ["8S"], 3: ["9S"] },
        coach: "One rare way out: take every single card.",
        success: "All 32 cards: the 320 points turn into −320 (−640 for the master).",
      },
    ],
  },
  // ---------------- Jack's Ladder ----------------
  {
    id: "jacks",
    chapter: 3,
    title: "Rows of Jacks",
    icon: { sigil: "jacks_ladder" },
    steps: [
      {
        contract: "jacks_ladder",
        leader: 0,
        hands: [["JH", "9C", "AS"], ["JS", "7D"], ["QS", "8C"], ["10H", "9D"]],
        script: { 1: ["JS"], 2: ["QS"], 3: ["10H"] },
        coach: "No tricks here: build rows. A row starts with its Jack.",
        goal: "Lay the J♥",
        hint: ["JH"],
        check: () => true,
        success: "Rows grow outwards from the Jack, one card at a time.",
      },
      {
        contract: "jacks_ladder",
        leader: 0,
        ladder: ["JH", "JS", "QS", "10H"],
        hands: [["9H", "KS", "8C"], ["7D"], ["8D"], ["9D"]],
        coach: "A card fits right next to a row's end.",
        show: { cards: ["7H", "8H", "9H", "10H", "JH", "QH", "KH", "AH"], caption: "a row, left to right" },
        goal: "Play a card that fits",
        hint: ["9H", "KS"],
        check: () => true,
        success: (l) => `The ${label(first(l))} fits. A row runs 7 8 9 10 J Q K A.`,
      },
    ],
  },
  {
    id: "aces",
    chapter: 3,
    title: "Pass and aces",
    icon: { card: "AH" },
    steps: [
      {
        contract: "jacks_ladder",
        leader: 0,
        ladder: ["JH"],
        hands: [["7C", "9S"], ["10H"], ["QH"], ["JS"]],
        coach: "Nothing fits? Then you pass.",
        goal: "Pass",
        check: (l) => l.passed,
        success: "If a card fits you must play it. Pass only when none does.",
      },
      {
        contract: "jacks_ladder",
        leader: 0,
        ladder: ["JH", "QH", "KH", "JS"],
        humanMoves: 2,
        hands: [["AH", "10S", "7D"], ["9D"], ["8D"], ["7S"]],
        coach: "An Ace earns you another turn straight away.",
        goal: "Lay the A♥, then play again",
        hint: ["AH"],
        check: (l) => l.mine[0] === "AH" && l.mine.length >= 2,
        success: "Aces chain. First player out scores −100, second −50.",
        fail: () => "Lay the A♥ first: it gives you a second card.",
      },
    ],
  },
  // ---------------- The match ----------------
  {
    id: "master",
    chapter: 4,
    title: "Masters",
    icon: { card: "KS" },
    steps: [
      {
        task: "choose",
        master: 0,
        remaining: ["diamond_rush", "kill_the_king", "last_call", "ladies_night", "la_grande"],
        hands: [
          ["AS", "10H", "KD", "QC", "JS", "9H", "8D", "7C"],
          ["KS", "QH", "JD", "10C", "9S", "8H", "7D", "AC"],
          ["QS", "JH", "10D", "9C", "8S", "7H", "AD", "KC"],
          ["10S", "AH", "9D", "8C", "7S", "KH", "QD", "JC"],
        ],
        coach: "You're the master: look at your hand, then pick a game.",
        goal: "Choose a game",
        check: () => true,
        success: "Each master plays all 8 games once, in any order, and scores double. Four masters: 32 deals.",
      },
    ],
  },
];
