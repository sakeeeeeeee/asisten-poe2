// What the player can do now, picked from what the other screens found.
import { uncutName } from "./levelup.ts";
import type { LevelUpPlan, View } from "./types.ts";

const MOST = 3;

/** The thing in the game that the step is about, and how to get it. points: how many passives that takes. */
type Thing = { plate: { name: string; kind: "passive" | "gem" | "item"; rarity?: string }; points: number | null; detail: string };
/** title: the whole step in one sentence. note: instead of a score that can be compared with the others. */
export type NextStep = { tab: "shelf" | "levelup" | "resources"; title: string } & Thing & ({ score: number; note: null } | { score: null; note: string });
type Scored = Extract<NextStep, { note: null }>;

/** plan: null while it is not known yet. What adds the most to the value comes first. */
export function nextSteps({ shelf, craft }: View, plan: LevelUpPlan | null): NextStep[] {
  const better = shelf.flatMap(({ itemName, rarity, verdict }) => {
    const best = verdict?.slots[0];
    return best?.verdict === "PAKAI" ? [{ ...best, title: `Pakai ${itemName} di ${best.slot}`, thing: { plate: { name: itemName, kind: "item", rarity }, points: null, detail: `Dari Rak, untuk ${best.slot}` } satisfies Thing }] : [];
  }).sort((a, b) => b.score - a.score);
  const worn = better.find(({ isOwnScale }) => !isOwnScale);
  const flask = better.find(({ isOwnScale }) => isOwnScale);
  const swap = plan?.support?.swaps[0];
  const passive = plan?.passives[0] ?? plan?.onePoint;
  const raise = plan?.gem?.levels.find(({ unmet }) => unmet.length === 0);
  const [step] = craft.suggestions;
  const steps: Scored[] = [
    ...(worn ? [{ tab: "shelf" as const, title: worn.title, ...worn.thing, score: worn.score, note: null }] : []),
    ...(swap ? [{ tab: "levelup" as const, title: `Ganti support ${swap.replaces} dengan ${swap.name} di ${plan!.support!.skill}`, plate: { name: swap.name, kind: "gem" as const }, points: null, detail: `Support ${plan!.support!.skill}, menggantikan ${swap.replaces}`, score: swap.score, note: null }] : []),
    ...(passive ? [{ tab: "levelup" as const, title: `Ambil ${passive.name} di passive tree, ${passive.points} poin`, plate: { name: passive.name, kind: "passive" as const }, points: passive.points, detail: describeWay(passive), score: passive.score, note: null }] : []),
    ...(raise ? [{ tab: "levelup" as const, title: `Naikkan ${plan!.gem!.name} ke level ${raise.level}`, plate: { name: `${plan!.gem!.name} level ${raise.level}`, kind: "gem" as const }, points: null, detail: `Butuh ${uncutName(plan!.gem!)} level ${raise.level}`, score: raise.score, note: null }] : []),
    ...(step ? [{ tab: "resources" as const, title: `${step.title[0]}${step.itemName}${step.title[1]}`, plate: { name: step.itemName, kind: "item" as const, rarity: step.rarity }, points: null, detail: `${step.title[0]}item ini${step.title[1]}`, score: step.score.low, note: null }] : []),
  ];
  const { hint } = craft;
  return [
    ...steps.sort((a, b) => b.score - a.score),
    ...(flask ? [{ tab: "shelf" as const, title: flask.title, ...flask.thing, score: null, note: flask.replaces ? "lebih baik dari yang sekarang" : "slotnya masih kosong" }] : []),
    ...(hint?.stats.length ? [{ tab: "resources" as const, title: `Cari ${hint.slot} dengan ${hint.stats[0]}`, plate: { name: hint.base, kind: "item" as const }, points: null, detail: `Untuk ${hint.slot}, dengan ${hint.stats[0]}`, score: null, note: "sambil grinding" }] : []),
  ].slice(0, MOST);
}

/** For example "4 poin passive, lewat Attack Damage dan Attribute". */
function describeWay({ path, points }: { path: string[]; points: number }): string {
  const through = [...new Set(path.slice(0, -1))];
  return `${points} poin passive${through.length > 0 ? `, lewat ${new Intl.ListFormat("id-ID").format(through)}` : ""}`;
}
