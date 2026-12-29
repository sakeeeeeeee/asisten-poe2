// Why an item makes the character better or worse: the one line, on the old or on the new item, that does the most of it.
import { formatNumber, percent, round1 } from "./numbers.ts";
import thresholds from "./thresholds.json" with { type: "json" };
import { CARD_HITS, type Explained, type Focus, INFINITE, type SlotResult, type WithoutLine } from "./types.ts";

/** All in percent of what the character has now. dps: null when there is nothing to compare. */
type Effect = { dps: number | null; hits: number };
type State = { dps: number | null; hits: number[] };

/** From one state to another. now: the character as it is, which everything is measured by. */
function effect(now: State, from: State, to: State): Effect {
  const known = now.hits.flatMap((hit, i) => (hit > 0 && [hit, from.hits[i], to.hits[i]].every((value) => value < INFINITE) ? [((to.hits[i] - from.hits[i]) / hit) * 100] : []));
  return {
    dps: now.dps && from.dps !== null && to.dps !== null ? ((to.dps - from.dps) / now.dps) * 100 : null,
    hits: known.length > 0 ? known.reduce((sum, value) => sum + value, 0) / known.length : 0,
  };
}

/** A sentence for the player, or null when no line explains at least half of it. */
export function findCause(slot: SlotResult, lines: Explained, focus: Focus): string | null {
  const now: State = { dps: slot.dps.before.value, hits: CARD_HITS.map((type) => slot.before[`${type}MaximumHitTaken`]) };
  const then: State = { dps: slot.dps.after.value, hits: CARD_HITS.map((type) => slot.after[`${type}MaximumHitTaken`]) };
  const total = effect(now, now, then);
  const weight = thresholds.durabilityWeight[focus];
  const isDamage = total.dps !== null && Math.abs(total.dps) * (1 - weight) >= Math.abs(total.hits) * weight;
  const pick = ({ dps, hits }: Effect) => (isDamage ? (dps ?? 0) : hits);
  const change = pick(total);
  if (Math.abs(change) < thresholds.cause.least) return null;

  // A line of the old item goes, and one of the new item comes.
  const candidates = [
    ...lines.old.map((line) => ({ line, isOld: true, share: pick(effect(now, now, line)) / change })),
    ...lines.now.map((line: WithoutLine) => ({ line, isOld: false, share: pick(effect(now, line, then)) / change })),
  ].sort((a, b) => b.share - a.share);
  const [best] = candidates;
  if (!best || best.share < thresholds.cause.share) return null;
  const where = best.isOld ? `di ${slot.replaces?.split(",")[0] ?? "item lama"} ikut hilang` : "di item ini";
  return `${isDamage ? "DPS" : "Ketahanan"} ${change > 0 ? "naik" : "turun"} terutama karena ${best.line.text} ${where}.`;
}

/** Mana is not in the score, so the player has to know when a lot of it goes. */
export function warnMana({ mana: { before, after } }: SlotResult): string | null {
  const change = before > 0 ? round1((after / before - 1) * 100) : 0;
  return change <= -thresholds.cause.mana ? `Mana turun ${formatNumber(before)} → ${formatNumber(after)} (${percent(change)}). Itu tidak masuk nilai.` : null;
}
