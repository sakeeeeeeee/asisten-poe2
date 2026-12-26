// What the player can do now, picked from what the other screens found.
import type { LevelUpPlan, View } from "./types.ts";

const MOST = 3;

/** note: instead of a score that can be compared with the others. */
export type NextStep = { tab: "shelf" | "levelup" | "resources"; title: string } & ({ score: number; note: null } | { score: null; note: string });
type Scored = Extract<NextStep, { note: null }>;

/** plan: null while it is not known yet. What adds the most to the value comes first. */
export function nextSteps({ shelf, craft }: View, plan: LevelUpPlan | null): NextStep[] {
  const better = shelf.flatMap(({ itemName, verdict }) => {
    const best = verdict?.slots[0];
    return best?.verdict === "PAKAI" ? [{ ...best, title: `Pakai ${itemName} di ${best.slot}` }] : [];
  }).sort((a, b) => b.score - a.score);
  const worn = better.find(({ isOwnScale }) => !isOwnScale);
  const flask = better.find(({ isOwnScale }) => isOwnScale);
  const swap = plan?.support?.swaps[0];
  const passive = plan?.passives[0] ?? plan?.onePoint;
  const raise = plan?.gem?.levels.find(({ unmet }) => unmet.length === 0);
  const [step] = craft.suggestions;
  const steps: Scored[] = [
    ...(worn ? [{ tab: "shelf" as const, title: worn.title, score: worn.score, note: null }] : []),
    ...(swap ? [{ tab: "levelup" as const, title: `Ganti support ${swap.replaces} dengan ${swap.name} di ${plan!.support!.skill}`, score: swap.score, note: null }] : []),
    ...(passive ? [{ tab: "levelup" as const, title: `Ambil ${passive.name} di passive tree, ${passive.points} poin`, score: passive.score, note: null }] : []),
    ...(raise ? [{ tab: "levelup" as const, title: `Naikkan ${plan!.gem!.name} ke level ${raise.level}`, score: raise.score, note: null }] : []),
    ...(step ? [{ tab: "resources" as const, title: `${step.title[0]}${step.itemName}${step.title[1]}`, score: step.score.low, note: null }] : []),
  ];
  const { hint } = craft;
  return [
    ...steps.sort((a, b) => b.score - a.score),
    ...(flask ? [{ tab: "shelf" as const, title: flask.title, score: null, note: flask.replaces ? "lebih baik dari yang sekarang" : "slotnya masih kosong" }] : []),
    ...(hint?.stats.length ? [{ tab: "resources" as const, title: `Cari ${hint.slot} dengan ${hint.stats[0]}`, score: null, note: "sambil grinding" }] : []),
  ].slice(0, MOST);
}
