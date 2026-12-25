// What each currency does to an item. The facts are in craft-rules.json, each with the page where it
// was looked up. The player can import a newer file, so everything in it is checked here.
import bundled from "./craft-rules.json" with { type: "json" };
import { AppError } from "./errors.ts";
import type { Rarity } from "./types.ts";

const ACTIONS = ["socket", "upgrade-keep", "upgrade-discard", "add", "replace", "remove", "reroll", "corrupt"] as const;
const RARITIES: Rarity[] = ["NORMAL", "MAGIC", "RARE", "UNIQUE", "RELIC"];
/** The only sites that a source may point to, because the app opens these pages. */
const SOURCES = ["https://poe2db.tw/", "https://www.pathofexile.com/"];
const PATCH = /^(\d+)\.(\d+)\.(\d+)([a-z]?)$/;

export type CraftRule = {
  /** The full name of an item, the first words of the names it is for, or "augment" for everything in a socket. */
  resource: string;
  action: (typeof ACTIONS)[number];
  /** What it can be used on. */
  rarities: Rarity[];
  /** How many modifiers it adds. */
  adds: number;
  /** Whether the player knows beforehand which modifier that is. */
  isGuaranteed: boolean;
  /** For the player. */
  text: string;
  source: string;
};

/** checked: the day that somebody compared the rules with their sources, as YYYY-MM-DD. */
export type CraftRules = { patch: string; checked: string; rules: CraftRule[] };

/** Whether the app may open this address. */
export const isSource = (url: string): boolean => SOURCES.some((site) => url.startsWith(site));

export const isPatch = (text: string): boolean => PATCH.test(text);

/** Reads a file with rules. Fails with `bad_rules`; the message names the wrong field, for the player too. */
export function parseRules(json: string): CraftRules {
  let file: any;
  try {
    file = JSON.parse(json.replace(/^\uFEFF/, ""));
  } catch {
    return bad("bukan JSON");
  }
  if (typeof file?.patch !== "string" || !isPatch(file.patch)) bad("patch");
  if (typeof file.checked !== "string" || !isDate(file.checked)) bad("checked");
  if (!Array.isArray(file.rules) || file.rules.length === 0) bad("rules");
  const names = new Set<string>();
  const rules = file.rules.map((rule: any, index: number): CraftRule => {
    const field = (name: string) => `rules[${index}]${name && `.${name}`}`;
    if (typeof rule !== "object" || rule === null) bad(field(""));
    const { resource, action, rarities, adds, isGuaranteed, text, source } = rule;
    if (!isText(resource) || names.has(resource)) bad(field("resource"));
    names.add(resource);
    if (!ACTIONS.includes(action)) bad(field("action"));
    if (!Array.isArray(rarities) || rarities.length === 0 || !rarities.every((r) => RARITIES.includes(r))) bad(field("rarities"));
    if (!Number.isInteger(adds) || adds < 0 || adds > 6) bad(field("adds"));
    if (typeof isGuaranteed !== "boolean") bad(field("isGuaranteed"));
    if (!isText(text)) bad(field("text"));
    if (!isText(source) || !isSource(source)) bad(field("source"));
    return { resource, action, rarities, adds, isGuaranteed, text, source };
  });
  return { patch: file.patch, checked: file.checked, rules };
}

function bad(what: string): never {
  throw new AppError("bad_rules", `yang salah: ${what}`);
}

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

const isDate = (text: string) =>
  /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text);

export const bundledRules: CraftRules = parseRules(JSON.stringify(bundled));

/** The rule for a resource: the one with exactly this name, or else the longest that the name starts with. */
export function ruleFor({ rules }: CraftRules, resource: string): CraftRule | null {
  const matches = rules.filter((rule) => resource === rule.resource || resource.startsWith(`${rule.resource} `));
  return matches.sort((a, b) => b.resource.length - a.resource.length)[0] ?? null;
}

/** Whether something that the item has now can be lost. Not a field of the file, so that a file cannot
 * claim that a step is harmless. */
export function isRisky(rule: CraftRule, rarity: Rarity): boolean {
  return ["replace", "remove", "reroll", "corrupt"].includes(rule.action)
    || (rule.action === "upgrade-discard" && rarity !== "NORMAL");
}

/** Whether the game has a newer patch than the one that the rules were checked for. */
export function isOutdated({ patch }: CraftRules, gamePatch: string): boolean {
  const [ours, theirs] = [patch, gamePatch].map((text) => PATCH.exec(text)?.slice(1) ?? []);
  for (const [i, part] of ours.entries()) {
    const difference = i < 3 ? Number(theirs[i]) - Number(part) : (theirs[i] ?? "").localeCompare(part);
    if (difference) return difference > 0;
  }
  return false;
}

/** The rules that were checked last. */
export const newestRules = (ours: CraftRules, imported: CraftRules | null): CraftRules =>
  imported && imported.checked >= ours.checked ? imported : ours;
