import { readFileSync } from "node:fs";
import type { Stats } from "../../app/core/types.ts";

const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");

/** The example build. Made by scripts/make-fixture.lua; do not edit by hand. */
export const reference = read("reference.xml");

/**
 * An item, and the numbers of the example build with that item in each slot it fits. The self-test
 * expects these numbers from PoB `pobVersion`. Made by the same script.
 */
export const referensi: { pobVersion: string; item: string; after: Record<string, Stats> } =
  JSON.parse(read("reference.json"));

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

/** The build file with one more line in the custom modifiers of PoB's Config tab. */
export const denganMod = (xml: string, line: string): string =>
  xml.replace(/<CustomModifierBlock [^>]*>/, (tag) => `${tag}${line}\n`);

/** The example build with enough attributes for every item in the tests. Without the numbers that PoB
 * saved, because those are of the example build. */
export const kuat = denganMod(reference, "+200 to all Attributes").replace(/<PlayerStat [^>]*>/g, "");

/** The build file with one more skill, after the others. */
export function tambahSkill(xml: string, name: string, options: { level?: number; inFullDps?: boolean } = {}): string {
  const gem = `<Gem enabled="true" level="${options.level ?? 13}" quality="0" nameSpec="${name}"/>`;
  const group = `<Skill enabled="true" includeInFullDPS="${options.inFullDps ?? false}" mainActiveSkill="1">${gem}</Skill>`;
  return xml.replace("</SkillSet>", `${group}</SkillSet>`);
}

const SKILL = /<Skill [^]*?<\/Skill>/g;

/** The position in the build file of the skill group that starts with this gem. */
function posisiSkill(xml: string, name: string): number {
  const index = (xml.match(SKILL) ?? []).findIndex((group) => group.match(/nameSpec="([^"]*)"/)?.[1] === name);
  if (index < 0) throw new Error(`no ${name} in this build`);
  return index;
}

/** Changes the text of one skill group in the build file. */
export function ubahSkill(xml: string, name: string, change: (group: string) => string): string {
  const position = posisiSkill(xml, name);
  let index = 0;
  return xml.replace(SKILL, (group) => (index++ === position ? change(group) : group));
}

/** The build file with this skill as the main skill and as the only one that may count for Full DPS. */
export function pilihSkill(xml: string, name: string, fullDps: boolean): string {
  const tick = (group: string, on: boolean) => group.replace(/includeInFullDPS="\w+"/, `includeInFullDPS="${on}"`);
  return ubahSkill(xml.replace(SKILL, (group) => tick(group, false)), name, (group) => tick(group, fullDps))
    .replace(/mainSocketGroup="\d+"/, `mainSocketGroup="${posisiSkill(xml, name) + 1}"`);
}

/** The build file with a support gem added to this skill. */
export function dukung(xml: string, name: string, support: string): string {
  const gem = `<Gem enabled="true" level="1" quality="0" nameSpec="${support}"/>`;
  return ubahSkill(xml, name, (group) => group.replace("</Skill>", `${gem}</Skill>`));
}

/** The build file with this skill turned off. */
export function matikan(xml: string, name: string): string {
  return ubahSkill(xml, name, (group) => group.replace('<Skill enabled="true"', '<Skill enabled="false"'));
}

/** The gear that the build file wears, with the text of each item as PoB wrote it. */
export function terpakai(xml: string): { slot: string; text: string }[] {
  const items = new Map([...xml.matchAll(/<Item id="(\d+)"[^>]*>([^<]*)/g)].map(([, id, text]) => [id, text.trim()]));
  return [...xml.matchAll(/<Slot itemId="(\d+)"[^>]* name="([^"]+)"/g)]
    .filter(([, id]) => id !== "0")
    .map(([, id, slot]) => ({ slot, text: items.get(id)! }));
}
