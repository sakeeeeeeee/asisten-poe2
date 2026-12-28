// Turns what the player has into at most three steps. Nothing here talks to the engine: a candidate
// asks for the trials it needs, and gets the results.
//
// The odds of a modifier are not known, so nothing here estimates them. A random step is worth
// mentioning when at least one kind of modifier helps even with its lowest value.
import { type CraftRule, type CraftRules, isRisky, ruleFor } from "./craft-rules.ts";
import { percent, round1 } from "./numbers.ts";
import thresholds from "./thresholds.json" with { type: "json" };
import type {
  BaseTarget, Change, CraftTarget, EssenceMod, Focus, GrindHint, Outcome, PoolEntry, Resources, Side, Stats, Suggestion, Trial, TrialNumbers, TrialResult, Unreadable,
} from "./types.ts";
import { listDifferences, weigh } from "./verdict.ts";

export type CraftOptions = {
  focus: Focus;
  /** How many percent of a currency one step may take. */
  share: 10 | 25 | 50 | 100;
  /** Whether the player wants to see steps that can ruin gear in use. */
  allowRiskyWorn: boolean;
  /** Whether the game has a newer patch than the rules. */
  isOutdated: boolean;
};

/** An item with what the engine says about it. */
export type CraftItem = {
  target: CraftTarget;
  /** Its value now, compared with the gear in use: 0 for that gear itself. */
  base: number;
  /** The name of the gear in use in its slot. */
  worn: string | null;
  /** The names of what fits in its sockets. */
  runes: string[];
  essences: Record<string, EssenceMod>;
};

/** Asks for trials, gets their results, and ends with the advice, or null when the step is not useful. */
export type Evaluation = Generator<Trial[], Advice | null, TrialResult[]>;

export type Candidate = {
  id: string;
  kind: Suggestion["kind"];
  targetId: string;
  focus: Focus;
} & Plan;

type Plan = {
  /** Which modifiers `evaluate` must get: those with room now, those with room after one is gone, or none. */
  pool: "open" | "any" | null;
  evaluate(pool: PoolEntry[]): Evaluation;
};

export type Advice = {
  suggestion: Suggestion;
  slot: string;
  /** To put the best first within its kind: compared one by one, higher is better. */
  order: number[];
  /** How many of the resource all steps together may take. */
  limit: number;
  /** The trials that the values in the suggestion come from. */
  proof: { trial: Trial; score: number }[];
};

const { useful: USEFUL, max: MAX_STEPS, shelf: MAX_SHELF } = thresholds.craft;
const KINDS: Suggestion["kind"][] = ["certain", "random", "risky"];
const SIDES: Side[] = ["Prefix", "Suffix"];

const ITEM_NAMES: Record<keyof Resources["currency"], string> = {
  Exalted: "Exalted Orb", Divine: "Divine Orb", Chaos: "Chaos Orb", Regal: "Regal Orb",
  Alchemy: "Orb of Alchemy", Vaal: "Vaal Orb", Annulment: "Orb of Annulment",
};

/** The gear in use, and of the shelf the best items in the slot where each is best.
 * results: of trying every target of the shelf as it is, in the same order. */
export function pickItems(targets: CraftTarget[], results: TrialResult[], focus: Focus): Omit<CraftItem, "runes" | "essences">[] {
  const worn = targets.filter((target) => !isOnShelf(target));
  const shelf = targets.filter(isOnShelf).flatMap((target, index) => {
    const result = results[index];
    if (target.isLocked || !isUsable(result)) return [];
    const name = worn.find((other) => other.slot === target.slot)?.itemName ?? null;
    return [{ target, base: weigh(result, focus).score, worn: name }];
  }).sort((a, b) => b.base - a.base);
  const best = shelf.filter((item, index) => index === shelf.findIndex((other) => itemId(other.target) === itemId(item.target)));
  return [...worn.map((target) => ({ target, base: 0, worn: target.itemName })), ...best.slice(0, MAX_SHELF)];
}

/** Whether `pickItems` leaves items of the shelf out: looking at everything on a long shelf would take minutes. */
export const isShelfCut = (targets: CraftTarget[]): boolean => new Set(targets.filter(isOnShelf).map(itemId)).size > MAX_SHELF;

/** Every step that the rules allow with these resources. Whether it helps is for `evaluate` to say. */
export function listCandidates(items: CraftItem[], resources: Resources, rules: CraftRules, options: CraftOptions): Candidate[] {
  const candidates: Candidate[] = [];
  for (const { name, count, isOrb } of listOwned(resources)) {
    const rule = ruleFor(rules, name) ?? (isOrb ? null : ruleFor(rules, "augment"));
    if (!rule) continue;
    const limit = isOrb ? Math.max(1, Math.floor((count * options.share) / 100)) : count;
    for (const item of items) {
      const { target } = item;
      if (target.isLocked || !rule.rarities.includes(target.rarity)) continue;
      const canRuin = isRisky(rule, target.rarity);
      if (canRuin && (options.isOutdated || (!isOnShelf(target) && !options.allowRiskyWorn))) continue;
      const kind = canRuin ? "risky" : rule.isGuaranteed ? "certain" : "random";
      const step: Step = { ...item, rule, kind, name, count, limit, share: isOrb ? options.share : null, focus: options.focus };
      const plan = planStep(step);
      if (plan) candidates.push({ id: `${name} > ${target.id}`, kind, targetId: target.id, focus: options.focus, ...plan });
    }
  }
  return candidates;
}

/** The steps to show, the best first: one for each item and each slot, and never more than the player can pay. */
export function choose(advice: Advice[]): Advice[] {
  const chosen: Advice[] = [];
  for (const next of advice.toSorted(compareAdvice)) {
    const { resource, uses } = next.suggestion;
    const isTaken = chosen.some((other) => other.suggestion.itemId === next.suggestion.itemId || other.slot === next.slot);
    const spent = chosen.reduce((sum, { suggestion }) => sum + (suggestion.resource === resource ? suggestion.uses : 0), 0);
    if (!isTaken && spent + uses <= next.limit) chosen.push(next);
    if (chosen.length === MAX_STEPS) break;
  }
  return chosen;
}

function compareAdvice(a: Advice, b: Advice): number {
  const kind = KINDS.indexOf(a.suggestion.kind) - KINDS.indexOf(b.suggestion.kind);
  return kind || b.order.map((value, i) => value - a.order[i]).find((difference) => difference !== 0) || 0;
}

/** Checks an advice from the fast calculator with an engine that really puts the items on. When the
 * most important numbers differ, everything is calculated again that way. */
export function* confirm(candidate: Candidate, advice: Advice, pool: PoolEntry[]): Evaluation {
  if (advice.suggestion.kind !== "certain") {
    const results = yield advice.proof.map(({ trial }) => trial);
    if (results.every((result, i) => isUsable(result) && weigh(result, candidate.focus).score === advice.proof[i].score)) return advice;
  }
  return yield* candidate.evaluate(pool);
}

/** Everything that the player has some of. */
export const listOwned = ({ currency, items }: Resources): { name: string; count: number; isOrb: boolean }[] => [
  ...Object.entries(currency).map(([key, count]) => ({ name: ITEM_NAMES[key as keyof typeof ITEM_NAMES], count, isOrb: true })),
  ...items.map((item) => ({ ...item, isOrb: false })),
].filter(({ count }) => count > 0);

/** Whether the player still has enough for this step. */
export const canPay = (resources: Resources, { resource, uses }: Suggestion): boolean =>
  listOwned(resources).some(({ name, count }) => name === resource && count >= uses);

/** The items for which a resource of the player needs to know what is on them, and that is not known. */
export function listUnreadable(targets: CraftTarget[], resources: Resources, rules: CraftRules): Unreadable {
  const isNeeded = listOwned(resources).some(({ name }) => !["socket", "corrupt"].includes(ruleFor(rules, name)?.action ?? "socket"));
  const unreadable = isNeeded ? targets.filter(({ open, isLocked }) => !open && !isLocked) : [];
  const names = (list: CraftTarget[]) => [...new Set(list.map(({ itemName }) => itemName))];
  return { worn: names(unreadable.filter((target) => !isOnShelf(target))), shelf: names(unreadable.filter(isOnShelf)) };
}

/** The resources after a step. A negative amount gives them back. */
export function spend(resources: Resources, resource: string, amount: number): Resources {
  const left = (count: number) => Math.max(0, count - amount);
  return {
    currency: Object.fromEntries(Object.entries(resources.currency).map(([key, count]) =>
      [key, ITEM_NAMES[key as keyof typeof ITEM_NAMES] === resource ? left(count) : count])),
    items: resources.items.map((item) => (item.name === resource ? { ...item, count: left(item.count) } : item)),
  };
}

/** What the player has and should not use, with the reason. */
export function notAdvised(resources: Resources, rules: CraftRules): string | null {
  const owned = listOwned(resources).find(({ name }) => ruleFor(rules, name)?.action === "corrupt");
  return owned ? `${owned.name}, karena hasilnya tidak bisa dihitung dan item tidak bisa diubah lagi` : null;
}

// ---- What to look for ------------------------------------------------------------

/** Trying modifiers on a base in every slot would take too long. */
const MAX_HINT_SLOTS = 4;
const HINT_STATS = 3;
/** What a hint has to raise: the value for a focus, or only what the character survives. */
export type HintAim = Focus | "durability";
const valueFor = (result: Parameters<typeof weigh>[0], aim: HintAim): number => (aim === "durability" ? weigh(result, "tahan").durability : weigh(result, aim).score);

/** The best base for each slot, the slot with the best one first. results: of every base as it is.
 * Not for the slot of a unique, or of an item with lines that PoB does not read: how good those are is
 * often not in the numbers, and then every other item seems better. */
export function bestBases(bases: BaseTarget[], results: TrialResult[], worn: CraftTarget[], aim: HintAim): { base: BaseTarget; score: number }[] {
  const unknown = worn.filter(({ rarity, unread }) => ["UNIQUE", "RELIC"].includes(rarity) || unread.length > 0).map(({ slot }) => slot);
  const usable = bases.flatMap((base, i) => {
    const result = results[i];
    return isUsable(result) && !unknown.includes(base.slot) ? [{ base, score: valueFor(result, aim) }] : [];
  }).sort((a, b) => b.score - a.score);
  return usable.filter(({ base }, i) => i === usable.findIndex((other) => other.base.slot === base.slot)).slice(0, MAX_HINT_SLOTS);
}

/** The trials for `rankHints`: the base with one modifier, of the highest tier but with its lowest value. */
export const hintTrials = (base: BaseTarget, pool: PoolEntry[]): Trial[] =>
  pool.map(({ high }) => ({ target: base.id, change: { toRare: true, add: [{ modId: high.modId, roll: 0 }] } }));

type HintSlot = { base: BaseTarget; score: number; worn: string | null; pool: PoolEntry[]; results: TrialResult[] };

/** The slots where a base with only one good modifier already wins, the one that wins the most first. */
export function rankHints(slots: HintSlot[], aim: HintAim): Omit<GrindHint, "uncounted">[] {
  const hints = slots.flatMap(({ base, score, worn, pool, results }): Omit<GrindHint, "uncounted">[] => {
    const good = pool.flatMap(({ high }, i) => {
      const result = results[i];
      const value = isUsable(result) ? valueFor(result, aim) : score;
      return value > score ? [{ stat: withoutNumbers(high.text), value }] : [];
    }).sort((a, b) => b.value - a.value);
    if (!good[0] || good[0].value < USEFUL) return [];
    const stats = [...new Set(good.map(({ stat }) => stat))].slice(0, HINT_STATS);
    return [{ slot: base.slot, worn, base: base.base, score, scoreWithStat: good[0].value, stats }];
  });
  return hints.sort((a, b) => b.scoreWithStat - a.scoreWithStat);
}

/** The trials for `uncountedMods`: the item as it is, and without each of its modifiers. */
export const removalTrials = ({ id, mods }: CraftTarget): Trial[] =>
  [{ target: id, change: {} }, ...mods.map((_, index) => ({ target: id, change: { remove: [index] } }))];

/** The modifiers without which all numbers stay the same, or null when it is not known which it has. */
export function uncountedMods({ open, mods }: CraftTarget, [now, ...without]: TrialResult[]): string[] | null {
  if (!open || !now || !isDone(now)) return null;
  return mods.filter((_, i) => { const result = without[i]; return isDone(result) && isUnchanged(result, now); }).map(({ text }) => text);
}

/** "+45 to maximum Life" becomes "maximum Life", and "Adds 5 to 9 Fire damage" becomes "Adds Fire damage". */
const withoutNumbers = (text: string) => text.split(" / ").map((line) => line
  .replace(/\d+(\.\d+)? to \d+(\.\d+)?/g, "").replace(/^[+-]?\d+(\.\d+)?%? (to|of) /, "").replace(/[+-]?\d+(\.\d+)?%?/g, "")
  .replace(/\s+/g, " ").trim()).join(" dan ");

// ---- One step ------------------------------------------------------------------

/** One resource on one item. */
type Step = CraftItem & {
  rule: CraftRule;
  kind: Suggestion["kind"];
  name: string;
  count: number;
  limit: number;
  /** null for runes and essences: those are not bought in numbers. */
  share: number | null;
  focus: Focus;
};

/** Whether this step is possible at all, and how to find out what it brings. */
function planStep(step: Step): Plan | null {
  const { target, rule } = step;
  if (rule.action === "socket") {
    const sockets = freeSockets(step);
    return step.runes.includes(step.name) && sockets.length > 0 ? { pool: null, evaluate: () => fillSocket(step, sockets) } : null;
  }
  // For everything else it must be known which modifiers the item has.
  if (!target.open) return null;
  if (rule.isGuaranteed) {
    const mod = step.essences[step.name];
    // What happens when the item has such a modifier already, or has no room, is not in the sources.
    if (!mod || target.open[mod.side] === 0 || target.mods.some(({ group }) => group === mod.group)) return null;
    if (rule.action === "upgrade-keep") return { pool: null, evaluate: () => addKnown(step, mod) };
    return rule.action === "replace" && removable(target).length > 0 ? { pool: null, evaluate: () => replaceWithKnown(step, mod) } : null;
  }
  switch (rule.action) {
    case "add":
    case "upgrade-keep":
      return room(target) > 0 ? { pool: "open", evaluate: (pool) => addRandom(step, pool) } : null;
    case "upgrade-discard":
      return target.mods.some(({ isFixed }) => isFixed) ? null : { pool: "any", evaluate: (pool) => startOver(step, pool) };
    case "replace":
      return removable(target).length > 0 ? { pool: "any", evaluate: (pool) => replaceRandom(step, pool) } : null;
    case "remove":
      return removable(target).length > 0 ? { pool: null, evaluate: () => removeRandom(step) } : null;
    case "reroll":
      // Whether a fractured modifier is rolled again is not in the sources.
      return target.hasRanges && !target.mods.some(({ isFixed }) => isFixed) ? { pool: null, evaluate: () => rollAgain(step) } : null;
    default:
      return null;
  }
}

/** The sockets worth filling, an empty one first. */
function freeSockets({ target, name }: Step): { index: number; rune: string | null }[] {
  return target.sockets.map((rune, index) => ({ index, rune }))
    .filter(({ rune, index }) => rune !== name && target.sockets.indexOf(rune) === index)
    .sort((a, b) => Number(a.rune !== null) - Number(b.rune !== null));
}

function* fillSocket(step: Step, sockets: { index: number; rune: string | null }[]): Evaluation {
  const results = yield sockets.map(({ index }) => tryOut(step, { rune: { socket: index, name: step.name } }));
  const [best] = sockets.map((socket, i) => ({ ...socket, result: results[i] }))
    .flatMap(({ result, ...socket }) => (isUsable(result) ? [{ ...socket, result, score: weigh(result, step.focus).score }] : []))
    .sort((a, b) => b.score - a.score);
  if (!best || !isUseful(step, best.score)) return null;
  const [now, empty] = best.rune ? yield [tryOut(step, {}), tryOut(step, { rune: { socket: best.index, name: "None" } })] : [];
  const isUncounted = now && isDone(now) && isDone(empty) && isUnchanged(empty, now);
  const socket = step.target.sockets.length === 1 ? "Soketnya" : `Soket ke-${best.index + 1}`;
  return advise(step, {
    score: { low: best.score, high: best.score },
    now: best.rune ? `${socket} berisi ${best.rune}` : `${socket} kosong`,
    result: describeResult(step, best.result),
    risk: best.rune ? `${best.rune} yang lama hilang${isUncounted ? ". Efeknya tidak masuk nilai, jadi cek dulu apa gunanya buatmu" : ""}` : "Tidak ada efek yang hilang, tapi isi soket tidak bisa diambil lagi",
    order: [best.score],
  });
}

/** An essence that makes a magic item rare. */
function* addKnown(step: Step, mod: EssenceMod): Evaluation {
  const results = yield ROLLS.map((roll) => tryOut(step, { toRare: true, add: [{ modId: mod.modId, roll }] }));
  if (!results.every(isUsable)) return null;
  const [low, high] = results.map((result) => weigh(result, step.focus).score).sort((a, b) => a - b);
  if (!isUseful(step, low)) return null;
  return advise(step, {
    score: { low, high },
    result: `Jadi rare, efek lama tetap, ditambah ${mergeText(mod.low, mod.high)}`,
    risk: "Tidak ada efek yang hilang",
    order: [low],
  });
}

/** Exalted and Regal: one more modifier. */
function* addRandom(step: Step, pool: PoolEntry[]): Evaluation {
  const base: Change = step.rule.action === "upgrade-keep" ? { toRare: true } : {};
  const rolls = pool.map((entry) => rollsOf(step, entry, base));
  const [now, ...results] = yield [tryOut(step, base), ...rolls.flatMap(({ trials }) => trials)];
  if (!isUsable(now)) return null;
  const rows = readRolls(step, rolls.map((roll) => ({ ...roll, without: now })), results);
  const found = summarize(step, rows);
  if (!found) return null;
  const uses = base.toRare ? 1 : Math.min(room(step.target), step.limit);
  const isFull = uses === room(step.target);
  return advise(step, {
    ...found,
    uses,
    now: base.toRare ? undefined : describeRoom(step.target),
    result: `${base.toRare ? "Jadi rare, efek lama tetap. " : ""}${uses > 1 ? "Tiap kali bertambah" : "Bertambah"} 1 dari ${rows.length} jenis stat. ${countUseful(found, "menaikkan nilai")}`,
    risk: `Stat-nya bisa yang kurang berguna. Efek lama tidak hilang${describeBlocked(rows)}`,
    stop: base.toRare ? undefined : `Setelah ${uses} ${step.name}, ${isFull ? "karena tempatnya penuh" : `karena batas belanjamu ${step.share}%`}`,
  });
}

/** Alchemy: the item gets several modifiers at once, and loses those it has. */
function* startOver(step: Step, pool: PoolEntry[]): Evaluation {
  const { target, rule } = step;
  const base: Change = { toRare: true, remove: target.mods.map((_, index) => index) };
  const rolls = pool.map((entry) => rollsOf(step, entry, base));
  const [bare, ...results] = yield [tryOut(step, base), ...rolls.flatMap(({ trials }) => trials)];
  if (!isUsable(bare)) return null;
  const rows = readRolls(step, rolls.map((roll) => ({ ...roll, without: bare })), results);
  const found = summarize(step, rows);
  if (!found) return null;

  // The best modifiers that fit together.
  const together: Row[] = [];
  for (const row of rows.filter((row) => !row.blocked)) {
    const limit = target.open![row.entry.side] + target.mods.filter(({ side }) => side === row.entry.side).length;
    const isFull = together.filter(({ entry }) => entry.side === row.entry.side).length >= limit;
    if (!isFull && together.length < rule.adds && !together.some(({ entry }) => entry.group === row.entry.group)) together.push(row);
  }
  const best = tryOut(step, { ...base, add: together.map(({ entry }) => ({ modId: entry.high.modId, roll: 1 })) });
  const [result] = yield [best];
  if (!isUsable(result)) return null;
  const low = weigh(bare, step.focus).score;
  const high = weigh(result, step.focus).score;
  return advise(step, {
    ...found,
    score: { low: Math.min(low, found.score.low), high },
    order: [found.order[0], high],
    proof: [{ trial: tryOut(step, base), score: low }, { trial: best, score: high }, found.proof[2]],
    result: `Jadi rare dengan ${rule.adds} dari ${rows.length} jenis stat. ${countUseful(found, "sudah cukup untuk menaikkan nilai")}`,
    risk: `${target.mods.length ? `Efek lamanya hilang: ${target.mods.map(({ text }) => text).join(", ")}` : "Stat-nya bisa yang kurang berguna"}${describeBlocked(rows)}`,
  });
}

/** Chaos: one modifier goes and another comes. For every kind that could come, the least useful one
 * that makes room for it is taken as lost: with that the player sees what is possible at best. */
function* replaceRandom(step: Step, pool: PoolEntry[]): Evaluation {
  const { target } = step;
  const losses = yield* tryLosses(step);
  if (!losses) return null;
  const rolls = pool.flatMap((entry) => {
    const loss = losses.found.find(({ index }) => fitsWithout(target, entry, index));
    return loss ? [{ ...rollsOf(step, entry, { remove: [loss.index] }), without: loss.result }] : [];
  });
  const rows = readRolls(step, rolls, yield rolls.flatMap(({ trials }) => trials));
  const found = summarize(step, rows);
  if (!found) return null;
  const worst = losses.found.at(-1)!;
  return advise(step, {
    ...found,
    score: { low: Math.min(worst.score, found.score.low), high: found.score.high },
    proof: [{ trial: worst.trial, score: worst.score }, ...found.proof.slice(1)],
    result: `1 efek acak hilang, lalu masuk 1 dari ${rows.length} jenis stat. ${countUseful(found, "menaikkan nilai")}, kalau yang hilang efek yang paling tidak berguna`,
    risk: `${losses.risk}${describeBlocked(rows)}`,
  });
}

/** An essence that takes the place of a random modifier. */
function* replaceWithKnown(step: Step, mod: EssenceMod): Evaluation {
  const { target } = step;
  const losses = yield* tryLosses(step);
  if (!losses) return null;
  const rolls = losses.found.map(({ index, result }) => ({
    text: `Hilang: ${target.mods[index].text}`,
    entry: { group: mod.group, side: mod.side, low: { modId: mod.modId, text: mod.low }, high: { modId: mod.modId, text: mod.high } },
    trials: ROLLS.map((roll) => tryOut(step, { remove: [index], add: [{ modId: mod.modId, roll }] })),
    without: result,
  }));
  const rows = readRolls(step, rolls, yield rolls.flatMap(({ trials }) => trials));
  const found = summarize(step, rows);
  return found && advise(step, {
    ...found,
    result: `1 efek acak hilang, lalu ditambah ${mergeText(mod.low, mod.high)}`,
    risk: `${losses.risk}${describeBlocked(rows)}`,
  });
}

/** Annulment. */
function* removeRandom(step: Step): Evaluation {
  const losses = yield* tryLosses(step);
  if (!losses) return null;
  const rows = losses.found.map(({ index, score, trial }): Row => ({
    text: `Hilang: ${step.target.mods[index].text}`, low: score, high: score, isCounted: score !== step.base, blocked: null,
    entry: NOTHING, proof: [{ trial, score }, { trial, score }],
  }));
  const found = summarize(step, rows);
  return found && advise(step, {
    ...found,
    result: `1 dari ${removable(step.target).length} efek hilang. ${countUseful(found, "menaikkan nilai", false)} kalau hilang`,
    risk: losses.risk,
  });
}

/** Divine. */
function* rollAgain(step: Step): Evaluation {
  const trials = ROLLS.map((reroll) => tryOut(step, { reroll }));
  const results = yield trials;
  if (!results.every(isUsable)) return null;
  const proof = results.map((result, i) => ({ trial: trials[i], score: weigh(result, step.focus).score })).sort((a, b) => a.score - b.score);
  const [low, high] = proof.map(({ score }) => score);
  if (!isUseful(step, high)) return null;
  return advise(step, {
    score: { low, high },
    order: [0, high],
    proof,
    result: "Angka semua efeknya diacak lagi di dalam rentangnya",
    risk: "Angkanya bisa lebih rendah dari sekarang, dan tidak bisa dikembalikan",
  });
}

// ---- Parts of a step ------------------------------------------------------------

/** The lowest and the highest value. */
const ROLLS = [0, 1] as const;
const NOTHING: PoolEntry = { group: "", side: "Prefix", low: { modId: "", text: "" }, high: { modId: "", text: "" } };

type Proof = Advice["proof"][number];
/** One line of `outcomes`, with where it comes from. */
type Row = Outcome & { entry: PoolEntry; proof: [low: Proof, high: Proof] };
type Rolls = { text: string; entry: PoolEntry; trials: Trial[]; without: TrialNumbers };

const isOnShelf = (target: CraftTarget) => target.id.startsWith("shelf:");
/** See Suggestion.itemId. */
export const itemId = (target: CraftTarget) => (isOnShelf(target) ? target.id.slice(0, -target.slot.length - 1) : target.id);
const room = ({ open }: CraftTarget) => (open ? open.Prefix + open.Suffix : 0);
const removable = ({ mods }: CraftTarget) => mods.flatMap((mod, index) => (mod.isFixed ? [] : [index]));
const tryOut = ({ target }: Step, change: Change): Trial => ({ target: target.id, change });

/** Better than the gear in use, and better than the item is now. */
const isUseful = ({ base }: Step, score: number) => score >= USEFUL && round1(score - base) >= USEFUL;

/** Why the item could not be used like this, or null. A skill that could not be used before does not count. */
function whyBlocked({ unmet, skillBlocked, dps }: TrialNumbers): string | null {
  const [first] = unmet;
  if (first) return first.what === "level" ? `butuh level ${first.needs}` : `butuh ${first.needs} ${ATTRIBUTES[first.what]} untuk ${first.item}`;
  return skillBlocked !== null && dps.before.value !== 0 ? "skill utamamu tidak bisa dipakai" : null;
}

const ATTRIBUTES = { Str: "Strength", Dex: "Dexterity", Int: "Intelligence" };

export const isDone = (result: TrialResult): result is TrialNumbers => !("error" in result);
const isUsable = (result: TrialResult): result is TrialNumbers => isDone(result) && whyBlocked(result) === null;

function rollsOf(step: Step, entry: PoolEntry, base: Change): Omit<Rolls, "without"> {
  const add = ({ modId }: { modId: string }, roll: 0 | 1) => tryOut(step, { ...base, add: [{ modId, roll }] });
  return { text: mergeText(entry.low.text, entry.high.text), entry, trials: [add(entry.low, 0), add(entry.high, 1)] };
}

/** Two results for each entry: with its lowest and with its highest value. The best first. */
function readRolls({ focus }: Step, rolls: Rolls[], results: TrialResult[]): Row[] {
  return rolls.flatMap(({ text, entry, trials, without }, i): Row[] => {
    const pair = results.slice(i * 2, i * 2 + 2);
    if (!pair.every(isDone)) return [];
    const proof = pair.map((result, roll): Proof => ({ trial: trials[roll], score: weigh(result, focus).score })).sort((a, b) => a.score - b.score);
    return [{
      text, entry, low: proof[0].score, high: proof[1].score, proof: [proof[0], proof[1]],
      isCounted: pair.some((result) => !isUnchanged(result, without)),
      blocked: pair.map(whyBlocked).find((reason) => reason !== null) ?? null,
    }];
  }).sort((a, b) => Number(a.blocked !== null) - Number(b.blocked !== null) || Number(b.isCounted) - Number(a.isCounted) || b.high - a.high);
}

/** Whether two trials end with the same numbers. The fast calculator leaves Full DPS out when it does not count. */
const isUnchanged = (a: TrialNumbers, b: TrialNumbers) => isClose(a.dps.after.value, b.dps.after.value)
  && (Object.keys(a.after) as (keyof Stats)[]).every((stat) => stat === "FullDPS" || isClose(a.after[stat], b.after[stat]));
/** The fast calculator adds in another order each time, so the last digits can differ. */
const isClose = (a: number | null, b: number | null) => a === b || Math.abs((a ?? 0) - (b ?? 0)) <= 1e-9 * Math.max(Math.abs(a ?? 0), Math.abs(b ?? 0));

type Summary = { score: Suggestion["score"]; order: number[]; outcomes: Outcome[]; proof: Proof[]; useful: number; uncounted: number; kinds: number };

/** What a random step brings, or null when no result is sure to help. */
function summarize(step: Step, rows: Row[]): Summary | null {
  const open = rows.filter(({ blocked }) => blocked === null);
  const useful = open.filter(({ low }) => isUseful(step, low));
  if (useful.length === 0) return null;
  const lowest = open.reduce((a, b) => (b.low < a.low ? b : a));
  const highest = open.reduce((a, b) => (b.high > a.high ? b : a));
  const surest = useful.reduce((a, b) => (b.low > a.low ? b : a));
  return {
    score: { low: lowest.low, high: highest.high },
    order: [useful.length / rows.length, highest.high],
    outcomes: rows.map(({ text, low, high, isCounted, blocked }) => ({ text, low, high, isCounted, blocked })),
    proof: [lowest.proof[0], highest.proof[1], surest.proof[0]],
    useful: useful.length,
    uncounted: rows.filter(({ isCounted }) => !isCounted).length,
    kinds: rows.length,
  };
}

function countUseful({ useful, uncounted, kinds }: Summary, helps: string, withUncounted = true): string {
  const who = useful === kinds ? "Semuanya" : `${useful} di antaranya`;
  return `${who} ${helps} minimal ${USEFUL}%${withUncounted && uncounted > 0 ? `, dan ${uncounted} tidak masuk nilai` : ""}`;
}

type Loss = { index: number; result: TrialNumbers; score: number; trial: Trial };

/** What the item is without each of the modifiers that can go: the least harmful first. */
function* tryLosses(step: Step): Generator<Trial[], { found: Loss[]; risk: string } | null, TrialResult[]> {
  const { target, focus, base } = step;
  const trials = removable(target).map((index) => ({ index, trial: tryOut(step, { remove: [index] }) }));
  const [now, ...results] = yield [tryOut(step, {}), ...trials.map(({ trial }) => trial)];
  const uncounted: string[] = [];
  const found: Loss[] = [];
  const blocked: string[] = [];
  for (const [i, result] of results.entries()) {
    if (!isDone(result)) continue;
    const { index, trial } = trials[i];
    const reason = whyBlocked(result);
    if (reason) blocked.push(`Kalau ${target.mods[index].text} hilang: ${reason}`);
    else found.push({ index, trial, result, score: weigh(result, focus).score });
    if (isDone(now) && isUnchanged(result, now)) uncounted.push(target.mods[index].text);
  }
  if (found.length === 0) return null;
  found.sort((a, b) => b.score - a.score);
  const worst = found.at(-1)!;
  const what = worst.score < base ? `${target.mods[worst.index].text} bisa hilang` : "Efek yang hilang tidak bisa dipilih";
  const others = uncounted.length ? [`Yang tidak masuk nilai juga bisa hilang: ${uncounted.join(", ")}`] : [];
  return { found, risk: [`${what}, dan tidak bisa dikembalikan`, ...others, ...blocked].join(". ") };
}

/** Whether a modifier of this kind can come when the one at `index` is gone. */
function fitsWithout({ open, mods }: CraftTarget, { side, group }: PoolEntry, index: number): boolean {
  return (open![side] > 0 || mods[index].side === side) && mods.every((mod, i) => i === index || mod.group !== group);
}

// ---- Texts ---------------------------------------------------------------------

type Details = {
  score: Suggestion["score"];
  order: number[];
  result: string;
  risk: string;
  now?: string;
  stop?: string;
  uses?: number;
  outcomes?: Outcome[];
  proof?: Proof[];
};

/** null for a step that can ruin the item and has more to lose than to win. */
function advise(step: Step, details: Details): Advice | null {
  const { target, base, name, count, limit, share, kind, rule } = step;
  const { score, order, result, risk, outcomes = [], proof = [] } = details;
  const isRiskyStep = kind === "risky";
  if (isRiskyStep && score.high - base <= base - score.low) return null;
  const isRepeated = isRiskyStep && share !== null && rule.action !== "upgrade-discard";
  const uses = details.uses ?? (isRepeated ? limit : 1);
  const verb = rule.action === "socket" ? ["Pasang", "di"] : ["Pakai", "ke"];
  const place = !isOnShelf(target) ? `(${target.slot})` : rule.action === "socket" ? "(di Rak)" : "di Rak";
  const now = [
    ...(isOnShelf(target) ? [`Di Rak, nilainya ${percent(base)} dibanding ${step.worn ?? "slot yang kosong"}`] : []),
    ...(details.now ? [details.now] : isOnShelf(target) && isRiskyStep ? [] : [describeItem(target)]),
    ...(isOnShelf(target) && target.unread.length ? [`PoB belum membaca: ${target.unread.join(", ")}`] : []),
  ];
  return {
    slot: target.slot,
    order,
    limit,
    proof,
    suggestion: {
      id: `${name} > ${target.id}`,
      itemId: itemId(target),
      kind,
      resource: name,
      uses,
      owned: count,
      itemName: target.itemName,
      rarity: target.rarity,
      title: [`${verb[0]} ${name} ${verb[1]} `, ` ${place}`],
      subtitle: isRiskyStep ? "Bisa merusak item ini" : kind === "random" ? "Hasilnya acak"
        : rule.action === "socket" ? "Hasilnya pasti" : "Stat-nya pasti, angkanya dalam rentang",
      score,
      facts: {
        now: now.join(". "),
        result,
        cost: `${uses} dari ${count} ${name}${isRepeated ? `. Batas belanjamu ${limit} (${share}%)` : ""}`,
        risk,
        stop: details.stop ?? (isRepeated ? `Kalau nilainya sudah +${thresholds.use}% atau lebih, atau setelah ${uses} ${name}` : "Cukup sekali"),
      },
      outcomes,
    },
  };
}

const RARITY = { NORMAL: "normal", MAGIC: "magic", RARE: "rare", UNIQUE: "unique", RELIC: "unique" };

const describeItem = ({ rarity, mods }: CraftTarget) => `Item ${RARITY[rarity]}${mods.length ? ` dengan ${mods.length} efek` : ""}`;

function describeRoom({ open }: CraftTarget): string {
  const parts = SIDES.filter((side) => open![side] > 0).map((side) => `${open![side]} tempat ${side.toLowerCase()}`);
  return `Masih ada ${parts.join(" dan ")} kosong`;
}

function describeBlocked(rows: Row[]): string {
  const count = rows.filter(({ blocked }) => blocked !== null).length;
  return count ? `. ${count} jenis stat bisa membuat item ini belum bisa kamu pakai` : "";
}

/** The largest changes, like in "Cek item". The value already says how the durability changes. */
function describeResult(step: Step, result: TrialNumbers): string {
  const all = listDifferences(result, weigh(result, step.focus), null);
  const others = all.filter(({ short }) => short !== null);
  const text = (others.length ? others : all).slice(0, 3).map(({ reason }) => reason).join(", ");
  return isOnShelf(step.target) ? `Dibanding ${step.worn ?? "slot yang kosong"}: ${text}` : text;
}

/** "+20 to maximum Life" and "+29 to maximum Life" become "+(20–29) to maximum Life", like in the game. */
function mergeText(low: string, high: string): string {
  const NUMBER = /\d+(?:\.\d+)?/g;
  if (low.replace(NUMBER, "#") !== high.replace(NUMBER, "#")) return `${low} sampai ${high}`;
  const others = high.match(NUMBER) ?? [];
  let i = 0;
  return low.replace(NUMBER, (number) => {
    const [from, to] = [number, others[i++]].sort((a, b) => Number(a) - Number(b));
    return from === to ? from : `(${from}–${to})`;
  });
}
