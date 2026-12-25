// What the player can do now, picked from what the other screens found.
import type { LevelUpPlan, View } from "./types.ts";

const MOST = 3;

export type NextStep = { tab: "shelf" | "levelup" | "resources"; title: string; /** null: it depends on what drops. */ score: number | null };

/** plan: null while it is not known yet. What adds the most to the value comes first. */
export function nextSteps({ shelf, craft }: View, plan: LevelUpPlan | null): NextStep[] {
  const worn = shelf.flatMap(({ itemName, verdict }): (NextStep & { score: number })[] => {
    const best = verdict?.slots[0];
    return best?.verdict === "PAKAI" ? [{ tab: "shelf", title: `Pakai ${itemName} di ${best.slot}`, score: best.score }] : [];
  }).sort((a, b) => b.score - a.score).slice(0, 1);
  const swap = plan?.support?.swaps[0];
  const passive = plan?.passives[0] ?? plan?.onePoint;
  const [step] = craft.suggestions;
  const steps: (NextStep & { score: number })[] = [
    ...worn,
    ...(swap ? [{ tab: "levelup" as const, title: `Ganti support ${swap.replaces} dengan ${swap.name} di ${plan!.support!.skill}`, score: swap.score }] : []),
    ...(passive ? [{ tab: "levelup" as const, title: `Ambil ${passive.name} di passive tree, ${passive.points} poin`, score: passive.score }] : []),
    ...(step ? [{ tab: "resources" as const, title: `${step.title[0]}${step.itemName}${step.title[1]}`, score: step.score.low }] : []),
  ];
  const { hint } = craft;
  return [
    ...steps.sort((a, b) => b.score - a.score),
    ...(hint?.stats.length ? [{ tab: "resources" as const, title: `Cari ${hint.slot} dengan ${hint.stats[0]}`, score: null }] : []),
  ].slice(0, MOST);
}
