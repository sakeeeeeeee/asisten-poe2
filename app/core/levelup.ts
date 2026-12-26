// Which passives and support gems to take next, and how far to raise the main skill gem. It only says what one step from here is worth. A plan
// for the whole tree is for PoB itself.
import { round1 } from "./numbers.ts";
import thresholds from "./thresholds.json" with { type: "json" };
import type { Focus, GemLevelAdvice, LevelUp, LevelUpNumbers, LevelUpPlan, LevelUpTrial, PassiveAdvice, SkillGem, Support, SupportAdvice, Worth } from "./types.ts";
import { weigh } from "./verdict.ts";

const LIMITS = thresholds.levelUp;

type Result = LevelUpNumbers | { error: string };
/** Asks for trials, and ends with the advice. */
export type LevelUpPlanning = Generator<LevelUpTrial[], LevelUpPlan, Result[]>;

/** tier: the highest tier of support gem to look at, or null for what the character uses already. */
export function* planLevelUp({ passives, refunds, skill }: LevelUp, focus: Focus, tier: number | null): LevelUpPlanning {
  const worthOf = (result: Result): Worth | null => ("error" in result ? null : weigh(result, focus));

  const results = passives.length ? yield passives.map(({ id }) => ({ passive: id })) : [];
  const advice = passives.flatMap((passive, i): PassiveAdvice[] => {
    const worth = worthOf(results[i]);
    const perPoint = worth ? round1(worth.score / passive.points) : 0;
    return worth && perPoint >= LIMITS.perPoint ? [{ ...passive, ...worth, perPoint }] : [];
  }).sort((a, b) => b.perPoint - a.perPoint || a.points - b.points);

  // Only what could do at least twice as much elsewhere is worth moving.
  const best = advice[0]?.perPoint ?? 0;
  const given = best && refunds.length ? yield refunds.map(({ id }) => ({ refund: id })) : [];
  const taken = new Set<number>();
  const movable = !best ? [] : refunds.flatMap(({ id, nodes }, i) => {
    const result = given[i];
    const worth = worthOf(result);
    // Without the attributes that other things need it is no refund but a loss.
    return worth && !("error" in result) && result.unmet.length === 0 ? [{ id, nodes, lost: round1(Math.max(0, -worth.score)) }] : [];
  }).filter(({ nodes, lost }) => (lost / nodes.length) * 2 < best)
    .sort((a, b) => a.lost / a.nodes.length - b.lost / b.nodes.length || b.nodes.length - a.nodes.length)
    .filter(({ nodes }) => {
      if (nodes.some(({ id }) => taken.has(id))) return false;
      nodes.forEach(({ id }) => taken.add(id));
      return true;
    }).slice(0, LIMITS.refunds);

  return {
    refunds: movable.map(({ id, nodes, lost }) => ({ id, names: nodes.map(({ name }) => name), stats: [...new Set(nodes.flatMap(({ stats }) => stats))], lost })),
    passives: advice.filter(({ kind }) => kind === "Notable").slice(0, LIMITS.passives),
    onePoint: advice.find(({ points }) => points === 1) ?? null,
    tried: passives.length,
    support: skill && (yield* planSupports(skill, tier ?? skill.tier, worthOf)),
    gem: skill?.gem ? yield* planGem(skill.gem, worthOf) : null,
  };
}

function* planGem({ levels, ...gem }: SkillGem, worthOf: (result: Result) => Worth | null): Generator<LevelUpTrial[], NonNullable<LevelUpPlan["gem"]>, Result[]> {
  // Nobody looks for an uncut gem of a low level when a higher one can be used.
  const highest = levels.slice(-LIMITS.gemLevels);
  const results = highest.length ? yield highest.map((gemLevel) => ({ gemLevel })) : [];
  const advice = highest.flatMap((level, i): GemLevelAdvice[] => {
    const result = results[i];
    const worth = worthOf(result);
    return worth && !("error" in result) && worth.score >= thresholds.craft.useful ? [{ level, ...worth, mana: result.mana, unmet: result.unmet }] : [];
  });
  return { ...gem, usable: levels.length, levels: advice.sort((a, b) => b.score - a.score) };
}

function* planSupports(
  { name, gems, supports }: NonNullable<LevelUp["skill"]>, tier: number, worthOf: (result: Result) => Worth | null,
): Generator<LevelUpTrial[], NonNullable<LevelUpPlan["support"]>, Result[]> {
  const within = supports.filter((support) => support.tier <= tier);
  const results = yield [...gems.map(({ index }) => ({ remove: index })), ...within.map(({ id }) => ({ add: id }))];
  const worths = gems.map((_, i) => worthOf(results[i])).map((worth) => (worth ? round1(-worth.score) : null));

  const describe = ({ family: _family, ...support }: Support, old: { name: string; index: number } | null, result: Result): SupportAdvice[] => {
    const worth = worthOf(result);
    // Without the attributes that it needs a support gem cannot be used.
    if (!worth || "error" in result || result.unmet.length > 0 || worth.score < thresholds.craft.useful) return [];
    return [{ ...support, ...worth, replaces: old?.name ?? null, remove: old?.index ?? null, mana: result.mana }];
  };
  const best = (advice: SupportAdvice[]) => advice.sort((a, b) => b.score - a.score).slice(0, LIMITS.supports);

  const added = within.map((support, i) => ({ support, result: results[gems.length + i] }));
  const additions = best(added.filter(({ support }) => !gems.some(({ family }) => family === support.family))
    .flatMap(({ support, result }) => describe(support, null, result)));

  // The best ones in place of the one that does the least, and higher versions in place of their own. A gem that adds
  // exactly nothing is one that PoB does not count, so nobody knows what the player would lose with it.
  const weakest = gems.flatMap((gem, i) => (worths[i] ? [{ ...gem, worth: worths[i] }] : [])).sort((a, b) => a.worth - b.worth)[0];
  const scoreOf = (result: Result) => worthOf(result)?.score ?? -Infinity;
  const candidates = !weakest ? [] : [
    ...added.filter(({ support }) => !gems.some(({ family }) => family === support.family))
      .sort((a, b) => scoreOf(b.result) - scoreOf(a.result)).slice(0, LIMITS.swapFrom).map(({ support }) => ({ support, old: weakest })),
    ...added.flatMap(({ support }) => gems.filter((gem) => gem.family === support.family && gem.tier < support.tier).map((old) => ({ support, old }))),
  ];
  const swapped = candidates.length ? yield candidates.map(({ support, old }) => ({ remove: old.index, add: support.id })) : [];
  return {
    skill: name, tier,
    gems: gems.map((gem, i) => ({ name: gem.name, worth: worths[i] })),
    swaps: best(candidates.flatMap(({ support, old }, i) => describe(support, old, swapped[i]))),
    additions,
  };
}

/** What the player has to find to raise this gem. */
export const uncutName = ({ isSpirit }: Pick<SkillGem, "isSpirit">) => (isSpirit ? "Uncut Spirit Gem" : "Uncut Skill Gem");
