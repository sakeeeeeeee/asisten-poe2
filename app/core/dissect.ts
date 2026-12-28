// Where the difference between two builds comes from. PoB calculates the mixes; this says which ones, and what follows from them.
import type { Blend, BuildInfo, DissectedPart, Dissection, DissectPart, Inspected, Part, PartWorth } from "./types.ts";
import { PARTS } from "./types.ts";

/** The slots that go together, like in blend.lua. */
const SLOTS: Partial<Record<Part, string[]>> = {
  weapon: ["Weapon 1", "Weapon 2"], helmet: ["Helmet"], body: ["Body Armour"], gloves: ["Gloves"], boots: ["Boots"],
  amulet: ["Amulet"], rings: ["Ring"], belt: ["Belt"], flasks: ["Flask", "Charm"],
};
/** Under this the two are as good as the same, and shares of nothing mean nothing. */
const SAME = Math.log(1.03);
const MOST_NAMES = 5;

type Item = Inspected["items"][number];
const partOf = ({ slot }: Item): Part => {
  if (slot.startsWith("Jewel")) return "tree";
  return (Object.keys(SLOTS) as Part[]).find((part) => SLOTS[part]!.some((name) => slot.startsWith(name))) ?? "other";
};
const itemsOf = (build: Inspected, part: Part) => build.items.filter((item) => partOf(item) === part);
const sorted = (list: string[]) => JSON.stringify([...list].sort());

type Skill = Inspected["parts"]["skills"][number];
/** The attack of a weapon and the skill of an item have no gem: they come with the gear. */
const gemsOf = ({ parts }: Inspected) => parts.skills.filter(({ maxLevel, supports }) => maxLevel !== null || supports.length > 0)
  .map(({ name, level, maxLevel, supports }) => `${name} ${maxLevel === null ? "" : level} ${supports.map((one) => one.name).sort().join()}`);
const takenOf = ({ passives, parts, info }: Inspected) => [
  info.className, parts.ascendancy, ...passives.map(({ id, name, set }) => `${id} ${set} ${name}`), ...parts.quests.filter(({ isTaken }) => isTaken).map(({ id, option }) => `quest ${id} ${option}`),
];

/** Whether two builds have the same in this part. */
function isSame(part: Part, now: Inspected, then: Inspected): boolean {
  const same = (of: (build: Inspected) => string[]) => sorted(of(now)) === sorted(of(then));
  const items = same((build) => itemsOf(build, part).map(({ slot, name, lines }) => JSON.stringify([slot, name, [...lines].sort()])));
  if (part === "gems") return same(gemsOf);
  if (part === "tree") return items && same(takenOf);
  if (part === "config") return now.info.act === then.info.act && same(({ config }) => config);
  if (part === "level") return now.info.level === then.info.level;
  return items;
}

/** PoB writes "Hate Branch, Sinister Quarterstaff", which looks like two items in a list. */
const nameOf = ({ name }: Item) => name.replace(/^([^,]+), ([^,]+)$/, "$1 ($2)");
/** For example "Enemy Shocked" for "conditionEnemyShocked=true". These are PoB's own words, without its way of writing them. */
const readSetting = (setting: string) => setting.replace(/^condition/, "").replace(/=true$/, "").replace("=", " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (one) => one.toUpperCase());

const names = (all: string[]) => (all.length > MOST_NAMES ? [...all.slice(0, MOST_NAMES), `dan ${all.length - MOST_NAMES} lainnya`] : all);
const act = ({ act }: BuildInfo) => (act === 7 ? "Endgame" : `Act ${act}`);

/** What one of the builds has in this part, for the player to recognize it. other: to leave out what both have. */
function describe(part: Part, build: Inspected, other: Inspected): string[] {
  const { info, parts, passives, config } = build;
  if (part === "level") return [`Level ${info.level}`];
  if (part === "config") return [...(info.act === other.info.act ? [] : [`Sampai di ${act(info)}`]), ...names(config.filter((one) => !other.config.includes(one)).map(readSetting))];
  if (part === "gems") {
    const main: Skill | undefined = parts.skills.find(({ name }) => name === info.mainSkill);
    if (!main) return [];
    return [`${main.name}${main.maxLevel === null ? "" : ` level ${main.level}`}`, ...main.supports.map(({ name }) => name)];
  }
  // Many have the same weapon in both sets.
  const items = [...new Set(itemsOf(build, part).map(nameOf))];
  if (part !== "tree") return names(items);
  const known = new Set(other.passives.map(({ id }) => id));
  const big = passives.filter(({ id, isBig, name }) => isBig && !known.has(id) && name !== "Jewel Socket").map(({ name }) => name);
  return [`${passives.length} poin${parts.ascendancy === "None" ? "" : `, ${parts.ascendancy}`}`, ...(items.length > 0 ? [`${items.length} jewel`] : []), ...names(big)];
}

/** The parts that differ. With another main skill, weapon and gems are one part: the skill of the other does not work with the weapon of the character. */
export function listParts(now: Inspected, then: Inspected): DissectPart[] {
  const different = PARTS.filter((part) => !isSame(part, now, then));
  const together: Part[] = now.info.mainSkill === then.info.mainSkill ? [] : ["weapon", "gems"];
  const make = (id: DissectPart["id"], parts: Part[]): DissectPart => ({
    id, parts, mine: parts.flatMap((part) => describe(part, now, then)), theirs: parts.flatMap((part) => describe(part, then, now)),
    level: Math.max(0, ...parts.flatMap((part) => itemsOf(then, part)).map(({ level }) => level)),
  });
  return [
    ...(together.some((part) => different.includes(part)) ? [make("skill", ["gems", "weapon"])] : []),
    ...different.filter((part) => !together.includes(part)).map((part) => make(part, [part])),
  ];
}

/** For every part the character with it from the other, and the other without it. */
export const planMixes = (parts: DissectPart[]): Part[][] =>
  parts.flatMap(({ parts }) => [parts, PARTS.filter((part) => !parts.includes(part))]);

type Answer = Blend | { error: string };
type Measure = "dps" | "ehp";

/** answers: to planMixes, in that order. mine, theirs: the builds themselves. */
export function weighParts(parts: DissectPart[], answers: Answer[], now: Inspected, then: Inspected, ends: { mine: Blend; theirs: Blend }): Dissection {
  const read = (answer: Answer, measure: Measure) => ("error" in answer ? null : answer[measure]);
  const { mine, theirs } = ends;
  const whole = (measure: Measure) => (mine[measure] && theirs[measure] ? Math.log(theirs[measure] / mine[measure]) : null);
  const gainOf = (i: number, measure: Measure): number | null => {
    if (whole(measure) === null) return null;
    const [withIt, withoutIt] = [read(answers[2 * i], measure), read(answers[2 * i + 1], measure)];
    // Zero is no measure: it only says that something does not work together.
    const gains = [...(withIt ? [Math.log(withIt / mine[measure]!)] : []), ...(withoutIt ? [Math.log(theirs[measure]! / withoutIt)] : [])];
    if (gains.length === 0) return null;
    return gains.reduce((sum, one) => sum + one, 0) / gains.length;
  };
  /** Up and down both count: two builds can each be better somewhere, and still end up the same. */
  const judge = (measure: Measure): { worths: (PartWorth | null)[]; rest: number | null } => {
    const gains = parts.map((_, i) => gainOf(i, measure));
    const all = gains.reduce<number>((sum, one) => sum + Math.abs(one ?? 0), 0);
    const share = (gain: number) => (all < SAME ? null : (100 * gain) / all);
    return {
      worths: gains.map((gain, i) => (gain === null ? null : { times: Math.exp(gain), share: share(Math.abs(gain)), alone: read(answers[2 * i], measure) })),
      rest: whole(measure) === null ? null : share(whole(measure)! - gains.reduce<number>((sum, one) => sum + (one ?? 0), 0)),
    };
  };
  const [dps, ehp] = [judge("dps"), judge("ehp")];
  const judged = parts.map((part, i): DissectedPart => ({ ...part, dps: dps.worths[i], ehp: ehp.worths[i] }));
  return {
    mine: { dps: mine.dps, ehp: mine.ehp }, theirs: { dps: theirs.dps, ehp: theirs.ehp }, skill: { mine: now.info.mainSkill, theirs: then.info.mainSkill },
    myLevel: now.info.level, parts: judged, rest: { dps: dps.rest, ehp: ehp.rest },
  };
}
