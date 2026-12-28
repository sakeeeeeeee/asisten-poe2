// Recognizing the text of an item. The screens use this too, so nothing here may need Node.

/** Whether the text is an item that the game or PoB copied. Says nothing about PoB knowing it. */
export function looksLikeItem(text: string): boolean {
  return /^\s*Item Class: [^\n]+\nRarity: /.test(text);
}

/** The text on the clipboard when it is an item that the app has not seen yet, and else null. */
export function clipboardItem(text: string, last: string | null): string | null {
  return text !== last && looksLikeItem(text) ? text : null;
}

/** Whether PoB should know the item: something to wear, and no currency, gem or map. */
export const isGear = (text: string): boolean =>
  /^\s*Item Class: (Body Armours|Helmets|Gloves|Boots|Rings|Amulets|Belts|.*Shields|Targes|Bucklers|Foci|Quivers|.*[Ss]taves|.*[Bb]ows|Spears|Wands|Sceptres|Daggers|Claws|Flails|Talismans|Traps|.*(Maces|Swords|Axes)|Jewels|(Life|Mana) Flasks|Charms)\r?\n/.test(text);

/** Whether the game still hides the mods of the item. */
export const isUnidentified = (text: string): boolean => /^Unidentified\s*$/m.test(text);

/** The name in the text of an item, for example "Cinder Coil, Iron Ring". */
export function itemName(text: string): string {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith("Rarity: ")) + 1;
  const end = lines.findIndex((line, index) => index >= start && line.startsWith("---"));
  return lines.slice(start, end < 0 ? start + 2 : end).join(", ");
}

/** What the item does, line by line, without what the game says about the mods and how high they can be. */
export function itemLines(text: string): string[] {
  const parts = text.split(/\r?\n-{4,}\r?\n/);
  const start = parts.findIndex((part) => /^Item Level: /m.test(part));
  if (start < 0) return [];
  const isAdvanced = /^\{ /m.test(text);
  return parts.slice(start + 1)
    // What is left at the end of a unique item is its story.
    .filter((part) => (isAdvanced ? /^\{ /m.test(part) : !/^Rarity: Unique/m.test(text) || /\d/.test(part)))
    .flatMap((part) => part.split(/\r?\n/))
    .filter((line) => line.trim() && !/^\{ |^\(.*\)$|^Note: /.test(line))
    .map((line) => line.replace(/(\d)\([\d.–-]+\)/g, "$1").replace(/ \((implicit|enchant|rune|crafted|fractured|desecrated)\)$/, "").trim());
}
