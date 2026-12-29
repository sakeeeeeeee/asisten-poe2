// What is written on the card of the character. The screen draws it, so nothing here may need Node.
import { round1 } from "./numbers.ts";
import { type BuildInfo, type BuildParts, type Card, CARD_HITS, type EmptySlot, type Enemy, type GearDetail, type Gift, INFINITE, type Resist } from "./types.ts";

const RESISTS: Resist[] = ["Fire", "Cold", "Lightning", "Chaos"];
/** The order on the card. */
const SLOTS = ["Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Belt", "Ring 1", "Ring 2", "Ring 3"];
const MOST_LINES = 6;
/** Less than this is no reason to mention it, in percent. */
const LEAST_GIFT = 0.5;

/** The same with fewer words: what is left out does not change what it means on a piece of gear. */
export const shortLine = (text: string): string =>
  text
    .replace(/^Adds (\d[\d.]*) to (\d[\d.]*) (\w+ Damage)( to Attacks)?$/i, "$1–$2 $3")
    .replace(/^([+-][\d.]+%?) to /, "$1 ")
    .replace(/\bmaximum (Life|Mana|Energy Shield)\b/, "$1");

/** How much a player cares about it. 0: not worth a place on the card. */
const WEIGHTS: [RegExp, number][] = [
  [/Light Radius|satisfy|Stun Threshold|^Has \d|Reduced Attribute/i, 0],
  [/to Level of all/, 6],
  [/reduced Damage$|^Allies|Thorns/i, 0.5],
  [/Damage taken/i, 2],
  [/Damage|(Attack|Cast) Speed|Critical|additional (Arrow|Projectile)/i, 5],
  [/Movement Speed/, 4.5],
  [/maximum Life|Resistance|Spirit/, 4],
  [/Energy Shield|Evasion|Armour|Block/, 3],
  [/Strength|Dexterity|Intelligence|Attributes|Accuracy/, 2],
];
const weigh = (text: string): number => WEIGHTS.find(([pattern]) => pattern.test(text))?.[1] ?? 1;

/** The lines that say the most about the item, the most important one first. */
export const pickLines = (lines: GearDetail["lines"]): string[] =>
  lines
    .filter(({ text, kind }) => kind !== "bonded" && weigh(text) > 0)
    .map(({ text }) => text)
    .sort((a, b) => weigh(b) - weigh(a))
    .slice(0, MOST_LINES)
    .map(shortLine);

/** dps, hits: of the character as it is. empty: without the item. null: it makes neither of them better. */
export function giftOf(dps: number | null, hits: number[], empty: EmptySlot): Gift | null {
  if (dps && !empty.dps) return { kind: "source" };
  const damage = dps && empty.dps ? (dps / empty.dps - 1) * 100 : 0;
  // What is endless says nothing about how much more it is.
  const known = hits.flatMap((hit, i) => (hit < INFINITE && empty.hits[i] < INFINITE ? [[hit, empty.hits[i]]] : []));
  const [now, before] = [0, 1].map((side) => known.reduce((sum, pair) => sum + pair[side], 0));
  const toughness = before > 0 ? (now / before - 1) * 100 : 0;
  const best = Math.max(damage, toughness);
  return best < LEAST_GIFT ? null : { kind: damage >= toughness ? "dps" : "hit", percent: round1(best) };
}

const ICONS: Record<string, string> = {
  Quarterstaff: "quarterstaff", Staff: "staff", Bow: "bow", Crossbow: "crossbow", Wand: "wand", Sceptre: "sceptre", "One Hand Mace": "mace", "Two Hand Mace": "maul", Spear: "spear", Flail: "flail", Talisman: "talisman",
  "One Hand Sword": "sword", "Two Hand Sword": "sword", "One Hand Axe": "axe", "Two Hand Axe": "axe", Dagger: "dagger", Claw: "dagger",
  "Tower Shield": "shield", "Crest Shield": "shield", Targe: "shield", Buckler: "buckler", Focus: "focus", Quiver: "quiver",
  Helmet: "helmet", "Body Armour": "body-armour", Gloves: "gloves", Boots: "boots", Amulet: "amulet", Belt: "belt",
};
/** All pictures of gear that there are. */
export const ICON_NAMES = [...new Set(Object.values(ICONS)), "ring", "ring-gem"];

/** Which picture an item gets. A type that this app does not know gets the one that fits the slot. */
export const iconOf = (type: string, slot: string, base: string): string =>
  slot.startsWith("Ring") ? (/^(Iron|Gold) /.test(base) ? "ring" : "ring-gem") : (ICONS[type] ?? ICONS[slot] ?? (slot === "Weapon 2" ? "shield" : "sword"));

const describeEnemy = ({ kind, level }: Enemy): string => `${kind === "None" ? "monster" : kind === "Boss" ? "boss" : `${kind} boss`} level ${level}`;

/** empties: the character without each of its gear, as far as that is known. */
export function makeCard(info: BuildInfo, gear: GearDetail[], parts: BuildParts, empties: EmptySlot[]): Card {
  const { stats, dps } = info;
  const hits = CARD_HITS.map((type) => stats[`${type}MaximumHitTaken`]);
  return {
    who: info.ascendClassName === "None" ? info.className : info.ascendClassName, level: info.level,
    skill: info.mainSkill, gemLevel: parts.skills.find(({ isMain, maxLevel }) => isMain && maxLevel !== null)?.level ?? null, supports: info.gems,
    dps: dps.value, enemy: describeEnemy(info.enemy),
    life: stats.Life, energyShield: stats.EnergyShield, physicalHit: stats.PhysicalMaximumHitTaken,
    resists: RESISTS.map((type) => ({ type, value: stats[`${type}Resist`], cap: info.resistCaps[type], hit: stats[`${type}MaximumHitTaken`] })),
    points: info.spentPoints,
    gear: wornGear(gear).map(({ slot, name, base, type, rarity, lines }) => {
      const empty = empties.find((one) => one.slot === slot);
      const own = name.replace(`, ${base}`, "");
      return { slot, name: own, base: own === name ? null : base, rarity, icon: iconOf(type, slot, base), lines: pickLines(lines), gift: empty ? giftOf(dps.value, hits, empty) : null };
    }),
  };
}

/** What the numbers are for, in the order of the card. */
export const wornGear = (gear: GearDetail[]): GearDetail[] => SLOTS.flatMap((slot) => gear.find((item) => item.slot === slot && item.isUsed) ?? []);
