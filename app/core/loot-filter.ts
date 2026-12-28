// Writes an item filter for the game that fits one character. The rules of these files are at https://www.pathofexile.com/item-filter/about.
// Nothing is ever hidden: what does not fit is only small and dim, so a wrong guess costs the player nothing.
import type { FilterGear, FilterKind } from "./types.ts";

/** slots: where the player should look for something better. gem: the uncut gem that raises the main skill, or null. */
export type FilterWishes = { slots: string[]; gem: { base: string; level: number } | null; title: string };

/** How something looks on the ground, from what counts most to what counts least. The game shows 32 without a filter. */
const LOOKS = {
  treasure: ["SetFontSize 45", "SetTextColor 30 16 2", "SetBorderColor 255 236 170", "SetBackgroundColor 233 182 74 255", "PlayAlertSound 1 250", "PlayEffect Yellow", "MinimapIcon 0 Yellow Star"],
  wanted: ["SetFontSize 44", "SetTextColor 10 28 4", "SetBorderColor 214 250 182", "SetBackgroundColor 132 204 96 255", "PlayAlertSound 2 220", "PlayEffect Green", "MinimapIcon 0 Green Diamond"],
  unique: ["SetFontSize 43", "SetTextColor 244 176 118", "SetBorderColor 237 160 100", "SetBackgroundColor 52 26 8 255", "PlayAlertSound 3 220", "PlayEffect Orange", "MinimapIcon 0 Orange Star"],
  useful: ["SetFontSize 39", "SetTextColor 244 226 104", "SetBorderColor 240 220 90", "SetBackgroundColor 30 27 10 240", "PlayEffect Yellow Temp", "MinimapIcon 1 Yellow Circle"],
  base: ["SetFontSize 37", "SetTextColor 224 244 208", "SetBorderColor 132 204 96", "SetBackgroundColor 16 26 12 235", "MinimapIcon 2 Green Square"],
  gem: ["SetFontSize 38", "SetTextColor 130 236 224", "SetBorderColor 111 224 211", "SetBackgroundColor 8 30 30 240", "MinimapIcon 1 Cyan Triangle"],
  currency: ["SetFontSize 36", "SetTextColor 246 230 189", "SetBorderColor 146 124 75", "SetBackgroundColor 30 24 12 235"],
  magic: ["SetFontSize 33", "SetTextColor 169 180 255", "SetBackgroundColor 14 15 32 220"],
  faded: ["SetFontSize 30", "SetTextColor 176 164 96 200", "SetBackgroundColor 10 10 12 150"],
  dim: ["SetFontSize 26", "SetTextColor 160 154 140 170", "SetBackgroundColor 8 8 10 120"],
};
type Look = keyof typeof LOOKS;

/** Worth stopping for at any level. Part of a name is enough, so "Greater Exalted Orb" is in it too. */
const TREASURES = ["Mirror of Kalandra", "Divine Orb", "Exalted Orb", "Chaos Orb", "Orb of Annulment", "Fracturing Orb", "Regal Orb", "Orb of Alchemy", "Vaal Orb", "Orb of Chance"];
const UNCUT = ["Uncut Skill Gem", "Uncut Support Gem", "Uncut Spirit Gem"];

const names = (list: string[]) => list.map((name) => `"${name}"`).join(" ");
const isClass = (...list: string[]) => `Class == ${names(list)}`;

/** The conditions for one combination of defences. `at`: for the stat that tells how good the base is. */
function defences({ armour, evasion, energyShield, least }: FilterKind, at = `>= ${least.value}`): string[] {
  const has = { BaseArmour: armour, BaseEvasion: evasion, BaseEnergyShield: energyShield };
  return Object.entries(has).map(([stat, isThere]) => `${stat} ${!isThere ? "0" : stat === least.stat ? at : "> 0"}`);
}

export function writeFilter({ gear, others, flasks, level }: FilterGear, { slots, gem, title }: FilterWishes): string {
  const lines: string[] = [];
  const say = (text: string) => lines.push("", `# ${text}`);
  const show = (look: Look, ...conditions: string[]) => lines.push("Show", ...conditions.map((line) => `\t${line}`), ...LOOKS[look].map((line) => `\t${line}`));
  const isWanted = (item: FilterGear["gear"][number]) => item.slots.some((slot) => slots.includes(slot));
  /** One block for all of them that have no defences, and one for every combination of the others that the character can wear. */
  const pieces = (list: FilterGear["gear"], look: Look, rarity: string) => {
    const plain = list.filter(({ hasDefences }) => !hasDefences).map(({ className }) => className);
    if (plain.length > 0) show(look, isClass(...plain), rarity);
    for (const { className, kinds } of list) for (const kind of kinds) show(look, isClass(className), rarity, ...defences(kind));
  };

  // The name of a character can have any letter, and the game reads some of those as something else.
  lines.push(`# Filter loot dari Asisten PoE2, untuk ${title.replace(/[^\w .'-]/g, "?").slice(0, 60)}.`,
    "# Tidak ada item yang disembunyikan: yang tidak cocok hanya kecil dan redup.",
    `# Buat lagi di aplikasi setelah naik beberapa level. Yang ini untuk level ${level}.`);
  say("Currency yang berharga");
  show("treasure", isClass("Stackable Currency"), `BaseType ${names(TREASURES)}`);
  say("Unique");
  show("unique", "Rarity Unique");
  if (gem) {
    say("Uncut gem yang bisa menaikkan skill utama");
    show("wanted", `BaseType ${names([gem.base])}`, `GemLevel >= ${gem.level}`);
  }
  say("Uncut gem, rune, dan currency lain");
  show("gem", `BaseType ${names(UNCUT)}`);
  show("gem", isClass("Augment"));
  show("currency", isClass("Stackable Currency"));
  if (gear.length > 0) {
    say("Rare di slot yang paling perlu diperbaiki");
    pieces(gear.filter(isWanted), "wanted", "Rarity Rare");
    say("Rare lain yang bisa dipakai");
    pieces(gear.filter((item) => !isWanted(item)), "useful", "Rarity Rare");
    say("Base yang lebih baik dari yang dipakai sekarang");
    for (const { className, better, kinds } of gear) {
      if (better.length > 0) show("base", isClass(className), "Rarity Normal Magic", `BaseType == ${names(better)}`);
      for (const kind of kinds) if (kind.better !== null) show("base", isClass(className), "Rarity Normal Magic", ...defences(kind, `> ${kind.better}`));
    }
  }
  for (const { className, better } of flasks) if (better.length > 0) show("base", isClass(className), `BaseType == ${names(better)}`);
  show("useful", isClass("Jewels"));
  show("magic", isClass("Charms"));
  if (gear.length > 0) {
    say("Magic yang bisa dipakai");
    pieces(gear, "magic", "Rarity Magic");
  }
  const rest = [...gear.map(({ className }) => className), ...others];
  if (rest.length > 0) {
    say("Gear lain: tetap terlihat, tapi redup");
    show("faded", isClass(...rest), "Rarity Rare");
    show("dim", isClass(...rest), "Rarity Normal Magic");
  }
  return `${lines.join("\r\n")}\r\n`;
}
