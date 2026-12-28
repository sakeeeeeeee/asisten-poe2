// What the player can do now, picked from what the other screens found.
import { uncutName } from "./levelup.ts";
import type { LevelUpPlan, RouteStep, View } from "./types.ts";

const MOST = 3;

/** The thing in the game that the step is about, and how to get it. points: how many passives that takes. */
type Thing = { plate: { name: string; kind: "passive" | "gem" | "item"; rarity?: string }; points: number | null; detail: string };
/** title: the whole step in one sentence. note: instead of a score that can be compared with the others. */
export type NextStep = { tab: "shelf" | "levelup" | "resources"; title: string } & Thing & ({ score: number; note: null } | { score: null; note: string });
type Scored = Extract<NextStep, { note: null }>;

/** plan: null while it is not known yet. What adds the most to the value comes first. */
export function nextSteps({ shelf, craft, character }: View, plan: LevelUpPlan | null): NextStep[] {
  const better = shelf.flatMap(({ itemName, rarity, verdict }) => {
    const best = verdict?.slots[0];
    if (best?.verdict !== "PAKAI") return [];
    const thing: Thing = { plate: { name: itemName, kind: "item", rarity }, points: null, detail: `Dari Rak, untuk ${best.slot}` };
    return [{ ...best, title: `Pakai ${itemName} di ${best.slot}`, thing }];
  }).sort((a, b) => b.score - a.score);
  const worn = better.find(({ isOwnScale }) => !isOwnScale);
  const flask = better.find(({ isOwnScale }) => isOwnScale);
  const swap = plan?.support?.swaps[0];
  // Who has chosen a direction goes that way.
  const ahead = character?.plan?.steps.findIndex(({ isDone }) => !isDone) ?? -1;
  const passive = ahead >= 0 ? null : (plan?.passives[0] ?? plan?.onePoint);
  const raise = plan?.gem?.levels.find(({ unmet }) => unmet.length === 0);
  const [step] = craft.suggestions;
  const { hint } = craft;

  const steps: Scored[] = [];
  if (worn) steps.push({ tab: "shelf", title: worn.title, ...worn.thing, score: worn.score, note: null });
  if (swap) {
    const { skill } = plan!.support!;
    steps.push({
      tab: "levelup", title: `Ganti support ${swap.replaces} dengan ${swap.name} di ${skill}`, score: swap.score, note: null,
      plate: { name: swap.name, kind: "gem" }, points: null, detail: `Support ${skill}, menggantikan ${swap.replaces}`,
    });
  }
  if (passive) steps.push({
    tab: "levelup", title: `Ambil ${passive.name} di passive tree, ${passive.points} poin`, score: passive.score, note: null,
    plate: { name: passive.name, kind: "passive" }, points: passive.points, detail: describeWay(passive),
  });
  if (ahead >= 0) steps.push(describeStep(character!.plan!.steps[ahead], ahead + 1));
  if (raise) {
    const gem = plan!.gem!;
    steps.push({
      tab: "levelup", title: `Naikkan ${gem.name} ke level ${raise.level}`, score: raise.score, note: null,
      plate: { name: `${gem.name} level ${raise.level}`, kind: "gem" }, points: null, detail: `Butuh ${uncutName(gem)} level ${raise.level}`,
    });
  }
  if (step) steps.push({
    tab: "resources", title: `${step.title[0]}${step.itemName}${step.title[1]}`, score: step.score.low, note: null,
    plate: { name: step.itemName, kind: "item", rarity: step.rarity }, points: null, detail: `${step.title[0]}item ini${step.title[1]}`,
  });

  const others: NextStep[] = [];
  if (flask) others.push({ tab: "shelf", title: flask.title, ...flask.thing, score: null, note: flask.replaces ? "lebih baik dari yang sekarang" : "slotnya masih kosong" });
  if (hint?.stats.length) others.push({
    tab: "resources", title: `Cari ${hint.slot} dengan ${hint.stats[0]}`, score: null, note: "sambil grinding",
    plate: { name: hint.base, kind: "item" }, points: null, detail: `Untuk ${hint.slot}, dengan ${hint.stats[0]}`,
  });
  return [...steps.sort((a, b) => b.score - a.score), ...others].slice(0, MOST);
}

const describeStep = ({ name, nodes, score }: RouteStep, number: number): Scored => ({
  tab: "levelup", title: `Ambil ${name} di passive tree, ${nodes.length} poin`, score, note: null,
  plate: { name, kind: "passive" }, points: nodes.length, detail: `${nodes.length} poin passive, langkah ${number} di rencanamu`,
});

/** For example "4 poin passive, lewat Attack Damage dan Attribute". */
function describeWay({ path, points }: { path: string[]; points: number }): string {
  const through = [...new Set(path.slice(0, -1))];
  return `${points} poin passive${through.length > 0 ? `, lewat ${new Intl.ListFormat("id-ID").format(through)}` : ""}`;
}
