// What the Forty-Five API sends the browser. Groups appear only once solved,
// or all of them once the game is over.

import type { GuessRecord } from "./engine.ts";

export type PublicGroup = { difficulty: 1 | 2 | 3 | 4; label: string; words: string[]; explanation: string };

export type TodayPuzzle = {
  puzzleId: string;
  number: number;
  date: string;
  words: string[];
  nextResetAt: string;
  /** A past day's puzzle (the archive): played for fun, never on boards or streaks. */
  archive?: boolean;
};

/** A hint: only the group's IB subject, never its name or words. */
export type PublicHint = { difficulty: 1 | 2 | 3 | 4; subject: string };

export type PlayView = {
  guesses: GuessRecord[];
  /** Group subjects given as hints, in order (missing in games saved before hints existed). */
  hints?: PublicHint[];
  /** Guesses + hints recorded so far; the browser sends it back as `expected`. */
  moves?: number;
  mistakes: number;
  solved: PublicGroup[]; // in the order found
  finished: boolean;
  won: boolean;
  score: number | null;
  seconds: number | null;
  /** When the clock started (database time; signed in only), for the live timer. */
  startedAt?: string | null;
  /** Every group, only when finished. */
  reveal: PublicGroup[] | null;
};

export type GuessResponse =
  | { ok: true; result: "correct" | "one_away" | "wrong"; group?: PublicGroup; play: PlayView }
  | { ok: false; reason: "invalid" | "repeat" | "finished" | "stale" | "no_puzzle" | "rate_limited" | "error"; play?: PlayView };

export type HintResponse =
  | { ok: true; hint: PublicHint; play: PlayView }
  | { ok: false; reason: "no_hint" | "finished" | "stale" | "no_puzzle" | "rate_limited" | "invalid" | "error"; play?: PlayView };

export type BoardRow = { rank: number; name: string; isMe: boolean; score: number; seconds: number; isPro?: boolean; isAmbassador?: boolean };
export type AllTimeRow = { rank: number; name: string; isMe: boolean; total: number; games: number; average: number; isPro?: boolean; isAmbassador?: boolean };

export type MyStats = {
  played: number;
  wins: number;
  streak: number;
  maxStreak: number;
  average: number | null;
  /** score → number of games, best first. */
  distribution: { score: number; count: number }[];
};
