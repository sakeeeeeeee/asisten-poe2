// What would change when another build takes the place of the character, as the player reads it.
import { describeDifference } from "./history.ts";
import type { BuildInfo, Inspected } from "./types.ts";

const MOST_NAMES = 6;

export function compareBuilds(now: Inspected, then: Inspected): string[] {
  const change = (what: string, from: string, to: string) => (from === to ? [] : [`${what}${from} → ${to}`]);
  return [
    ...change("Class: ", now.info.className, then.info.className),
    ...change("Ascendancy: ", ascendancyOf(now.info), ascendancyOf(then.info)),
    ...change("Level ", String(now.info.level), String(then.info.level)),
    ...change("Sampai di: ", describeAct(now.info.act), describeAct(then.info.act)),
    ...comparePassives(now, then),
    ...compareItems(now, then),
    ...compareSkills(now, then),
    ...change("Skill yang dihitung: ", now.info.mainSkill ?? "tidak ada", then.info.mainSkill ?? "tidak ada"),
    ...compareQuests(now, then),
    ...(isAlike(now.config, then.config) ? [] : ["Pengaturan di tab Config PoB berbeda"]),
  ];
}

const ascendancyOf = ({ ascendClassName }: BuildInfo) => (ascendClassName === "None" ? "belum ada" : ascendClassName);
const describeAct = (act: number) => (act === 7 ? "Endgame" : `Act ${act}`);
const isAlike = (a: string[], b: string[]) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

function comparePassives(now: Inspected, then: Inspected): string[] {
  // The same place can hold another attribute, or count for one weapon set only.
  const key = ({ id, name, set }: Inspected["passives"][number]) => `${id} ${set} ${name}`;
  const missing = (from: Inspected, other: Inspected) => {
    const known = new Set(other.passives.map(key));
    return from.passives.filter((passive) => !known.has(key(passive)));
  };
  const describe = (what: string, passives: Inspected["passives"]) => {
    if (passives.length === 0) return [];
    const names = passives.filter(({ isBig }) => isBig).map(({ name }) => name);
    const more = names.length > MOST_NAMES ? `, dan ${names.length - MOST_NAMES} lainnya` : "";
    return [`Passive ${what}: ${passives.length}${names.length > 0 ? ` (${names.slice(0, MOST_NAMES).join(", ")}${more})` : ""}`];
  };
  return [...describe("diambil", missing(then, now)), ...describe("dilepas", missing(now, then))];
}

function compareItems(now: Inspected, then: Inspected): string[] {
  const [before, after] = [now, then].map(({ items }) => new Map(items.map((item) => [item.slot, item])));
  return [...new Set([...before.keys(), ...after.keys()])].flatMap((slot) => {
    const [from, to] = [before.get(slot), after.get(slot)];
    if (!to) return [`${from!.label}: ${from!.name} dilepas`];
    if (!from) return [`${to.label}: ${to.name}`];
    if (from.name !== to.name) return [`${to.label}: ${from.name} → ${to.name}`];
    return isAlike(from.lines, to.lines) ? [] : [`${to.label}: efek ${to.name} berubah`];
  });
}

function compareSkills(now: Inspected, then: Inspected): string[] {
  // The attack of a weapon and the skill of an item have no gem: they come with the gear, at the level of the character.
  const isGem = ({ maxLevel, supports }: Inspected["parts"]["skills"][number]) => maxLevel !== null || supports.length > 0;
  const rest = [...now.parts.skills];
  const changes: string[] = [];
  const added: string[] = [];
  for (const skill of then.parts.skills) {
    const names = skill.supports.map(({ name }) => name);
    const at = rest.findIndex(({ name }) => name === skill.name);
    if (at < 0) {
      if (isGem(skill)) added.push(`Skill baru: ${skill.name} level ${skill.level}${names.length > 0 ? ` (${names.join(", ")})` : ""}`);
      continue;
    }
    const [before] = rest.splice(at, 1);
    if (skill.maxLevel !== null && before.level !== skill.level) changes.push(`${skill.name} level ${before.level} → ${skill.level}`);
    const supports = describeDifference(before.supports.map(({ name }) => name), names);
    if (supports) changes.push(`Support ${skill.name}: ${supports}`);
  }
  return [...changes, ...rest.filter(isGem).map(({ name }) => `Skill dilepas: ${name}`), ...added];
}

function compareQuests(now: Inspected, then: Inspected): string[] {
  const [before, after] = [now, then].map(({ parts }) => parts.quests.filter(({ isTaken }) => isTaken)
    .map(({ name, options, option }) => (option === null ? name : `${name} (${options[option - 1].name})`)));
  const change = describeDifference(before, after);
  return change ? [`Hadiah quest: ${change}`] : [];
}
