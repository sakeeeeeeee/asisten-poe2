// Turns what an upgrade needs into a search on the official trade site. Nothing here goes to the
// internet: the whole search is in the address, and the player's browser opens it.
//
// The site can add up stats, each with its own weight. With the value of a point of each stat as its
// weight, the sum is about the value of an item without its base. For weapons that does not work,
// because their stats multiply each other; there the DPS of the weapon says more.
import { gzipSync } from "node:zlib";
import { isDone, removalTrials, uncountedMods } from "./craft.ts";
import { round1 } from "./numbers.ts";
import thresholds from "./thresholds.json" with { type: "json" };
import type {
  Attribute, BuildInfo, CraftTarget, Focus, NoTradePlan, TradeChoices, TradeCurrency, TradePlan, TradeSlot, Trial, TrialNumbers, TrialResult,
} from "./types.ts";
import { weigh } from "./verdict.ts";

const LIMITS = thresholds.trade;
const SITE = "https://www.pathofexile.com/trade2/search/poe2/";
const ATTRIBUTES: Record<Attribute, string> = { Str: "Strength", Dex: "Dexterity", Int: "Intelligence" };
/** PoB's name for the gems together. */
const SUPPORT_GEMS = "Support Gems";

export type TradeOptions = {
  focus: Focus;
  target: TradeChoices["target"];
  needsSpeed: boolean;
  budget: { currency: TradeCurrency; amount: number } | null;
};

/** Asks for trials, and ends with what to search for. */
export type TradePlanning = Generator<Trial[], (TradePlan & { query: object }) | NoTradePlan, TrialResult[]>;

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
  for (const { attribute, amount, who } of listMissing(bases.map(({ result }) => result))) {
    const text = `${ATTRIBUTES[attribute]} minimal +${amount}, karena ${who} memakai ${ATTRIBUTES[attribute]} dari ${worn?.itemName ?? "gear lamamu"}`;
    const id = slot.attributes[attribute];
    if (!id) return none(`Gear pengganti di slot ini butuh ${text}, tapi stat itu tidak bisa muncul di sini.`);
    required.push(text);
    must.push({ id, value: { min: amount } });
  }
  if (options.needsSpeed && slot.movementSpeed) {
    required.push(`Movement Speed minimal ${LIMITS.speed}%`);
    must.push({ id: slot.movementSpeed, value: { min: LIMITS.speed } });
  }

  const [best, worst] = [bases[0], bases.at(-1)!];
  let wanted: TradePlan["wanted"] = [];
  let weaponDps: TradePlan["weaponDps"] = null;
  const groups: object[] = [];
  if (slot.weaponDps !== null) {
    weaponDps = { least: round1(slot.weaponDps * (1 + LIMITS.weaponDps / 100)), now: round1(slot.weaponDps) };
  } else {
    const tried = yield slot.stats.map(({ modId }) => ({ target: best.id, change: { toRare: true, add: [{ modId, roll: 1 }] } }));
    const useful = slot.stats.flatMap((stat, i) => {
      const result = tried[i];
      const gain = isDone(result) ? round1(weigh(result, options.focus).score - best.score) : 0;
      return gain >= LIMITS.smallest ? [{ ...stat, gain }] : [];
    }).sort((a, b) => b.gain - a.gain);
    // An item has at most three modifiers on each side.
    const most = (["Prefix", "Suffix"] as const).flatMap((side) => useful.filter((stat) => stat.side === side).slice(0, 3));
    if (best.score + most.reduce((sum, { gain }) => sum + gain, 0) < options.target)
      return none(`Tidak ada gabungan stat yang mencapai +${options.target}% di slot ini, jadi gear-mu sudah sangat bagus. Coba target yang lebih rendah atau slot lain.`);
    const chosen = useful.slice(0, LIMITS.stats);
    wanted = chosen.map(({ text, gain }) => ({ text, gain }));
    groups.push({
      type: "weight",
      // What comes up must be better on any base, also on the worst one.
      value: { min: round1(options.target - worst.score) },
      filters: chosen.map(({ tradeId, gain, amount }) => ({ id: tradeId, value: { weight: Math.max(0.001, Math.round((gain / amount) * 1000) / 1000) } })),
    });
  }
  if (must.length > 0) groups.push({ type: "and", filters: must });

  const { Str, Dex, Int } = info.attributes;
  const { budget } = options;
  return {
    slot: slot.slot,
    worn: worn?.itemName ?? null,
    wanted, weaponDps, required,
    level: info.level,
    warnings: worn ? describeWorn(worn, uncountedMods(worn, results.slice(slot.bases.length)) ?? []) : [],
    query: {
      // Only what can be bought without the seller.
      status: { option: "securable" },
      stats: groups,
      filters: {
        type_filters: { filters: { category: { option: slot.category }, rarity: { option: "nonunique" } } },
        ...(weaponDps ? { equipment_filters: { filters: { dps: { min: weaponDps.least } } } } : {}),
        req_filters: { filters: { lvl: { max: info.level }, ...(slot.hasNeeds ? { str: { max: Str }, dex: { max: Dex }, int: { max: Int } } : {}) } },
        ...(budget ? { trade_filters: { filters: { price: { option: budget.currency, max: budget.amount } } } } : {}),
      },
    },
  };
}

/** The attributes that other gear or gems lack once the worn item is gone, whatever comes in its place. */
function listMissing(results: TrialNumbers[]): { attribute: Attribute; amount: number; who: string }[] {
  const lacks = (result: TrialNumbers, attribute: string) => result.unmet.filter(({ what }) => what === attribute).sort((a, b) => b.needs - b.has - (a.needs - a.has))[0];
  return (Object.keys(ATTRIBUTES) as Attribute[]).flatMap((attribute) => {
    // Some bases give attributes themselves, so the one that lacks the least counts.
    const missing = results.map((result) => lacks(result, attribute));
    if (missing.some((entry) => !entry)) return [];
    const least = missing.reduce((a, b) => (b!.needs - b!.has < a!.needs - a!.has ? b : a))!;
    return [{ attribute, amount: Math.ceil(least.needs - least.has), who: least.item === SUPPORT_GEMS ? "support gem-mu" : least.item }];
  });
}

function describeWorn({ itemName, rarity, unread }: CraftTarget, uncounted: string[]): string[] {
  if (rarity === "UNIQUE" || rarity === "RELIC")
    return [`${itemName} itu unique, dan efeknya sebagian tidak masuk nilai. Baca efeknya dulu sebelum menggantinya`];
  return [
    ...(unread.length ? [`PoB belum membaca sebagian efek ${itemName}: ${unread.join("; ")}`] : []),
    ...(uncounted.length ? [`Tidak masuk nilai di ${itemName}: ${uncounted.join("; ")}`] : []),
  ];
}

/** The address of the search, like PoB makes it. */
export function tradeUrl(league: string, query: object): string {
  const name = league.trim();
  // These would become another place on the site.
  if (/^\.{0,2}$/.test(name)) throw new Error(`not the name of a league: ${league}`);
  const code = gzipSync(JSON.stringify(query)).toString("base64").replaceAll("+", "-").replaceAll("/", "_");
  return `${SITE}${encodeURIComponent(name)}/${code}`;
}
