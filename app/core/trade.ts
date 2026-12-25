// Turns what an upgrade needs into a search on the official trade site. Nothing here goes to the
// internet: the whole search is in the address, and the player's browser opens it.
//
// The site can add up stats, each with its own weight. With the value of a point of each stat as its
// weight, the sum is about the value of an item without its base. Points are not all worth the same:
// each point of a resistance adds more than the one before, up to the cap. So the weight is the least
// that a point is worth, and an item can only turn out better than the search says.
//
// For weapons to attack with that does not work, because their stats multiply each other. There the
// DPS of the weapon says more, but which one depends on the skill: some hardly use elemental damage.
import { gzipSync } from "node:zlib";
import { isDone, removalTrials, uncountedMods } from "./craft.ts";
import { round1 } from "./numbers.ts";
import thresholds from "./thresholds.json" with { type: "json" };
import type {
  Attribute, BuildInfo, CraftTarget, Focus, NoTradePlan, TradeBudget, TradeChoices, TradePlan, TradeSlot, Trial, TrialResult, WeaponDps,
} from "./types.ts";
import { belowCap, ELEMENTS, weigh } from "./verdict.ts";

const LIMITS = thresholds.trade;
const SITE = "https://www.pathofexile.com/trade2/search/poe2/";
const ATTRIBUTES: Record<Attribute, string> = { Str: "Strength", Dex: "Dexterity", Int: "Intelligence" };
/** PoB's name for the gems together. */
const SUPPORT_GEMS = "Support Gems";

/** The site shows the DPS of every weapon as if it had 20% quality, which adds at most this to the physical part. */
const SITE_QUALITY = 1.2;
/** An item can also have a modifier with two stats. Those are not tried, and add about this much at most. */
const NOT_TRIED = 1.3;
/** From here on two kinds of damage are about equally good. */
const ABOUT_EQUAL = 0.8;

export type TradeOptions = {
  focus: Focus;
  target: TradeChoices["target"];
  needsSpeed: boolean;
};

/** What to search for, with the search itself as the site knows it. */
export type TradeSearch = (TradePlan & { query: TradeQuery }) | NoTradePlan;
export type TradeQuery = { filters: Record<string, object>; [part: string]: unknown };

/** Asks for trials, and ends with what to search for. */
export type TradePlanning = Generator<Trial[], TradeSearch, TrialResult[]>;

export function* planTrade(slot: TradeSlot, worn: CraftTarget | null, info: BuildInfo, options: TradeOptions): TradePlanning {
  const none = (reason: string): NoTradePlan => ({ slot: slot.slot, worn: worn?.itemName ?? null, reason });
  const removals = worn?.open ? removalTrials(worn) : [];
  const results = yield [...slot.bases.map(({ id }) => ({ target: id, change: {} })), ...removals];

  // Every item that the character can wear here, also when other gear then lacks something: an item
  // with the right stats gives that back.
  const bases = slot.bases.flatMap((base, i) => {
    const result = results[i];
    return isDone(result) && !result.unmet.some(({ what, item }) => what === "level" || item === base.base)
      ? [{ ...base, result, score: weigh(result, options.focus).score }] : [];
  }).sort((a, b) => b.score - a.score);
  if (bases.length === 0) return none("Belum ada item dasar untuk slot ini yang bisa dipakai karaktermu.");

  const required: string[] = [];
  const must: { id: string; value: { min: number } }[] = [];
  const warnings = worn ? describeWorn(worn, uncountedMods(worn, results.slice(slot.bases.length)) ?? []) : [];
  // What the worn item holds up has to come back. The site adds up all lines of an item, also those of
  // its base, so the base that lacks the most counts.
  const old = worn?.itemName ?? "gear lamamu";
  for (const attribute of Object.keys(ATTRIBUTES) as Attribute[]) {
    const [most] = bases.flatMap(({ result }) => result.unmet.filter(({ what }) => what === attribute)).sort((a, b) => b.needs - b.has - (a.needs - a.has));
    if (!most) continue;
    const amount = Math.ceil(most.needs - most.has);
    const text = `${ATTRIBUTES[attribute]} minimal +${amount}, karena ${most.item === SUPPORT_GEMS ? "support gem-mu" : most.item} memakai ${ATTRIBUTES[attribute]} dari ${old}`;
    const id = slot.totals[attribute];
    if (!id) return none(`Gear pengganti di slot ini butuh ${text}, tapi stat itu tidak bisa muncul di sini.`);
    required.push(text);
    must.push({ id, value: { min: amount } });
  }
  for (const element of ELEMENTS) {
    const amount = Math.ceil(Math.max(...bases.map(({ result }) => belowCap(result, element))));
    if (amount === 0) continue;
    const cap = bases[0].result.resistCaps.after[element];
    const id = slot.totals[element];
    if (id) {
      required.push(`${element} Resistance minimal +${amount}%, karena ${old} yang menjaganya di batas ${cap}%`);
      must.push({ id, value: { min: amount } });
    } else warnings.push(`Tanpa ${old}, ${element} Resistance-mu turun ke bawah batas ${cap}%, dan gear di slot ini tidak bisa menggantinya`);
  }
  if (options.needsSpeed && slot.movementSpeed) {
    required.push(`Movement Speed minimal ${LIMITS.speed}%`);
    must.push({ id: slot.movementSpeed, value: { min: LIMITS.speed } });
  }

  const [best, worst] = [bases[0], bases.at(-1)!];
  let wanted: TradePlan["wanted"] = [];
  let weapon: TradePlan["weapon"] = null;
  const groups: object[] = [];
  const tooGood = `Hampir tidak ada ${slot.weapon ? "senjata" : "gabungan stat"} yang mencapai +${options.target}% di slot ini${worn ? ", jadi gear-mu sudah sangat bagus" : ""}. Coba target yang lebih rendah atau slot lain.`;
  if (slot.weapon) {
    const trials = weaponTrials(slot);
    const tried = yield bases.flatMap(({ id }) => trials.map((add) => ({ target: id, change: { toRare: true, add } })));
    const search = weaponSearch(bases.map(({ result, score }, i) => ({
      start: { ...result.weapon!, score },
      tried: tried.slice(i * trials.length, (i + 1) * trials.length)
        .flatMap((other) => (isDone(other) && other.weapon ? [{ ...other.weapon, score: weigh(other, options.focus).score }] : [])),
    })), options.target);
    if (!search) return none(tooGood);
    weapon = { ...search, now: round1(search.kind === "total" ? slot.weapon.physical + slot.weapon.elemental : slot.weapon[search.kind]) };
  } else {
    const halves = slot.stats.flatMap(({ half }) => (half ? [half] : []));
    const tried = yield [...slot.stats.map(({ modId }) => ({ modId, roll: 1 as const })), ...halves.map(({ modId, roll }) => ({ modId, roll }))]
      .map((mod) => ({ target: best.id, change: { toRare: true, add: [mod] } }));
    const gainOf = (result: TrialResult) => (isDone(result) ? round1(weigh(result, options.focus).score - best.score) : 0);
    const useful = slot.stats.flatMap((stat, i) => {
      const gain = gainOf(tried[i]);
      if (gain < LIMITS.smallest) return [];
      const perPoint = [gain / stat.amount, ...(stat.half ? [gainOf(tried[slot.stats.length + halves.indexOf(stat.half)]) / stat.half.amount] : [])];
      return [{ ...stat, gain, weight: Math.max(0.001, Math.round(Math.min(...perPoint) * 1000) / 1000) }];
    }).sort((a, b) => b.gain - a.gain);
    // What comes up must be better on any base, also on the worst one.
    const least = round1(options.target - worst.score);
    // An item has at most three modifiers on each side.
    const most = (["Prefix", "Suffix"] as const).flatMap((side) => useful.filter((stat) => stat.side === side).map(({ weight, amount }) => weight * amount).sort((a, b) => b - a).slice(0, 3));
    if (most.reduce((sum, value) => sum + value, 0) < least)
      return none(tooGood);
    const chosen = useful.slice(0, LIMITS.stats);
    wanted = chosen.map(({ text, gain }) => ({ text, gain }));
    groups.push({
      type: "weight",
      value: { min: least },
      filters: chosen.map(({ tradeId, weight }) => ({ id: tradeId, value: { weight } })),
    });
  }
  if (must.length > 0) groups.push({ type: "and", filters: must });

  const { Str, Dex, Int } = slot.limits;
  return {
    slot: slot.slot,
    worn: worn?.itemName ?? null,
    wanted, weapon, required,
    level: info.level,
    warnings,
    query: {
      // Only what can be bought without the seller.
      status: { option: "securable" },
      stats: groups,
      filters: {
        type_filters: { filters: { category: { option: slot.category }, rarity: { option: "nonunique" } } },
        ...(weapon ? { equipment_filters: { filters: { [DPS_FILTERS[weapon.kind]]: { min: weapon.least } } } } : {}),
        req_filters: { filters: { lvl: { max: info.level }, ...(slot.hasNeeds ? { str: { max: Str }, dex: { max: Dex }, int: { max: Int } } : {}) } },
      },
    },
  };
}

const DPS_FILTERS = { physical: "pdps", elemental: "edps", total: "dps" } as const;

/** What to add to a weapon to see what its damage is worth: physical damage, and each element. Then how
 * much there can be at most: attack speed adds to both kinds, so it says nothing about one of them. */
function weaponTrials({ stats }: TradeSlot): { modId: string; roll: 1 }[][] {
  const find = (...texts: RegExp[]) => texts.flatMap((text) => stats.filter((stat) => text.test(stat.text)).slice(0, 1).map(({ modId }) => ({ modId, roll: 1 as const })));
  const elements = ELEMENTS.map((element) => find(new RegExp(`^Adds .* ${element} Damage$`, "i")));
  const speed = find(/increased Attack Speed$/);
  const physical = find(/^\d+% increased Physical Damage$/, /^Adds .* Physical Damage$/i);
  return [physical, ...elements, [...physical, ...speed], [...elements.flat(), ...speed]].filter((add) => add.length > 0);
}

type Point = WeaponDps & { score: number };

/** The least DPS on the site with which a weapon reaches the target on any of the bases, or null when hardly any weapon does. */
function weaponSearch(bases: { start: Point; tried: Point[] }[], target: number): { kind: "physical" | "elemental" | "total"; least: number } | null {
  // The value goes up in a line with each kind of damage. Per base: what a point is worth, and what is missing without any damage.
  const lines = bases.flatMap(({ start, tried }) => {
    const slopes = (kind: keyof WeaponDps) => tried.filter((p) => p[kind] > start[kind] && (kind === "physical" ? p.elemental === start.elemental : p.physical === start.physical))
      .map((p) => (p.score - start.score) / (p[kind] - start[kind]));
    const [physical, elemental] = [Math.min(...slopes("physical")), Math.min(...slopes("elemental"))].map((slope) => (Number.isFinite(slope) ? Math.max(0, slope) : 0));
    if (physical === 0 && elemental === 0) return [];
    return [{ physical: physical / SITE_QUALITY, elemental, missing: target - (start.score - physical * start.physical - elemental * start.elemental) }];
  });
  const [{ physical, elemental } = { physical: 0, elemental: 0 }] = lines;
  const kind = Math.min(physical, elemental) >= ABOUT_EQUAL * Math.max(physical, elemental) ? "total" : physical > elemental ? "physical" : "elemental";
  const onSite = (dps: WeaponDps) => (kind === "elemental" ? 0 : dps.physical * SITE_QUALITY) + (kind === "physical" ? 0 : dps.elemental);
  const needs = lines.flatMap((line) => {
    const worth = kind === "total" ? Math.min(line.physical, line.elemental) : line[kind];
    return worth > 0 ? [line.missing / worth] : []; // The skill hardly uses this base.
  });
  if (needs.length === 0) return null;
  const least = round1(Math.max(...needs));
  const most = Math.max(...bases.flatMap(({ tried }) => tried.map(onSite))) * NOT_TRIED;
  return least <= most ? { kind, least } : null;
}

function describeWorn({ itemName, rarity, unread }: CraftTarget, uncounted: string[]): string[] {
  if (rarity === "UNIQUE" || rarity === "RELIC")
    return [`${itemName} itu unique, dan efeknya sebagian tidak masuk nilai. Baca efeknya dulu sebelum menggantinya`];
  return [
    ...(unread.length ? [`PoB belum membaca sebagian efek ${itemName}: ${unread.join("; ")}`] : []),
    ...(uncounted.length ? [`Tidak masuk nilai di ${itemName}: ${uncounted.join("; ")}`] : []),
  ];
}

/** The address of the search, like PoB makes it. budget: null for no limit. */
export function tradeUrl(league: string, query: TradeQuery, budget: TradeBudget | null): string {
  const name = league.trim();
  // These would become another place on the site.
  if (/^\.{0,2}$/.test(name)) throw new Error(`not the name of a league: ${league}`);
  const price = budget && { trade_filters: { filters: { price: { option: budget.currency, max: budget.amount } } } };
  const code = gzipSync(JSON.stringify({ ...query, filters: { ...query.filters, ...price } })).toString("base64").replaceAll("+", "-").replaceAll("/", "_");
  return `${SITE}${encodeURIComponent(name)}/${code}`;
}
