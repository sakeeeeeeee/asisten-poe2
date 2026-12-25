import { readFileSync } from "node:fs";

const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");

/** The example build. Made by scripts/make-fixture.lua; do not edit by hand. */
export const reference = read("reference.xml");

/** The example build with ringFire30 worn as Ring 1. Made by the same script. */
export const swapped = read("reference-ring-swapped.xml");

/** Multiplies one of the numbers that PoB saved in a build file. */
export function ubahPlayerStat(xml: string, stat: string, factor: number): string {
  return gantiPlayerStat(xml, stat, (saved) => String(Number(saved) * factor));
}

export function gantiPlayerStat(xml: string, stat: string, change: (saved: string) => string): string {
  const pattern = new RegExp(`(<PlayerStat stat="${stat}" value=")([^"]*)"`);
  if (!pattern.test(xml)) throw new Error(`no PlayerStat ${stat} in this build`);
  return xml.replace(pattern, (_, start, saved) => `${start}${change(saved)}"`);
}

/**
 * The build file with this item in the slot, or with nothing in it. For items that can be worn
 * together: PoB does not take off a shield next to a two-handed mace when it loads a file.
 */
export function pakai(xml: string, slot: string, item: string | null): string {
  const id = item === null ? 0 : 1 + Math.max(...[...xml.matchAll(/<Item id="(\d+)"/g)].map((m) => Number(m[1])));
  const pattern = new RegExp(`<Slot itemId="\\d+"([^>]* name="${slot}")`);
  if (!pattern.test(xml)) throw new Error(`no slot ${slot} in this build`);
  return xml
    .replace(pattern, (_, rest) => `<Slot itemId="${id}"${rest}`)
    .replace("<ItemSet ", (set) => (item === null ? set : `<Item id="${id}">\n${item}</Item>\n${set}`));
}

/** The build file with another main skill instead of Ice Strike. */
export function gantiSkill(xml: string, name: string): string {
  const pattern = /<Gem [^>]*nameSpec="Ice Strike"[^>]*>/;
  if (!pattern.test(xml)) throw new Error("no Ice Strike in this build");
  return xml.replace(pattern, `<Gem enabled="true" level="13" quality="0" nameSpec="${name}"/>`);
}

/**
 * The build file with this skill as the main skill and as the only one that may count for Full DPS.
 * With a support, that gem is added to the skill.
 */
export function pilihSkill(xml: string, name: string, fullDps: boolean, support?: string): string {
  const groups = xml.match(/<Skill [^]*?<\/Skill>/g) ?? [];
  const index = groups.findIndex((group) => group.match(/nameSpec="([^"]*)"/)?.[1] === name);
  if (index < 0) throw new Error(`no ${name} in this build`);
  const gem = support ? `<Gem enabled="true" level="1" quality="0" nameSpec="${support}"/>` : "";
  const group = groups[index].replace("</Skill>", `${gem}</Skill>`);
  const tick = (skill: string, on: boolean) => skill.replace(/includeInFullDPS="\w+"/, `includeInFullDPS="${on}"`);
  return xml
    .replace(/<Skill [^]*?<\/Skill>/g, (skill) => (skill === groups[index] ? tick(group, fullDps) : tick(skill, false)))
    .replace(/mainSocketGroup="\d+"/, `mainSocketGroup="${index + 1}"`);
}
