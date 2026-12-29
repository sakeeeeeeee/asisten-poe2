// "Mesin waktu": until which level the gear of now is good enough. Which levels to look at, and what the numbers mean.
import { round1 } from "./numbers.ts";
import thresholds from "./thresholds.json" with { type: "json" };
import type { FutureStop, Unmet } from "./types.ts";

const LIMITS = thresholds.future;

/** Levels from now until the end of the campaign, or some way ahead for who is close to that. Empty at level 100. */
export function pickLevels(level: number): number[] {
  const end = Math.min(100, level + LIMITS.ahead > LIMITS.until ? level + LIMITS.ahead : LIMITS.until);
  const step = Math.max(1, Math.ceil((end - level) / (LIMITS.stops - 1)));
  const levels: number[] = [];
  for (let one = level; one < end; one += step) levels.push(one);
  return levels.length > 0 ? [...levels, end] : [];
}

/** How many of the passives on the way there are at this level: one for each level. */
export const pointsAt = (level: number, now: number, nodes: number[]): number => Math.min(nodes.length, Math.max(0, level - now));

/** In seconds: how long a normal monster of that level takes. null: PoB has no damage for the skill. */
export const killTime = ({ dps, life }: FutureStop): number | null => (dps ? life / dps : null);
/** The damage that it takes at this stop to kill as fast as now. */
export const neededDps = (stop: FutureStop, now: FutureStop): number | null => {
  const time = killTime(now);
  return time === null ? null : stop.life / time;
};

export type FutureVerdict = {
  /** From where killing takes clearly longer than now. times: how many times as long. */
  slower: { level: number; times: number } | null;
  /** How many times as long it takes at the last stop. */
  atEnd: number | null;
  /** From where one hit of a boss can kill. isNow: already today. */
  deadly: { level: number; isNow: boolean } | null;
  /** The first attribute that is not enough any more, and for what. */
  lacking: (Unmet & { level: number }) | null;
};

/** stops: the first one is now. */
export function judgeFuture(stops: FutureStop[]): FutureVerdict {
  const [now] = stops;
  const before = killTime(now);
  const timesAt = (stop: FutureStop) => {
    const time = killTime(stop);
    return before === null || time === null ? null : time / before;
  };
  const slower = stops.find((stop) => (timesAt(stop) ?? 0) >= LIMITS.slower);
  // Rounded like the player sees it, so that "1,0" never means that one hit kills.
  const deadly = stops.find(({ hits }) => round1(hits) < 1);
  const known = new Set(now.unmet.map(({ what, item }) => `${what} ${item}`));
  const lacking = stops.flatMap(({ level, unmet }) => unmet.filter(({ what, item }) => !known.has(`${what} ${item}`)).map((one) => ({ ...one, level })))[0];
  return {
    slower: slower ? { level: slower.level, times: timesAt(slower)! } : null, atEnd: timesAt(stops.at(-1)!),
    deadly: deadly ? { level: deadly.level, isNow: deadly === now } : null, lacking: lacking ?? null,
  };
}
