// Recognizing the text of an item. The screens use this too, so nothing here may need Node.

/** Whether the text is an item that the game or PoB copied. Says nothing about PoB knowing it. */
export function looksLikeItem(text: string): boolean {
  return /^\s*Item Class: [^\n]+\nRarity: /.test(text);
}

/** The text on the clipboard when it is an item that the app has not seen yet, and else null. */
export function clipboardItem(text: string, last: string | null): string | null {
  return text !== last && looksLikeItem(text) ? text : null;
}

/** Whether the game still hides the mods of the item. */
export const isUnidentified = (text: string): boolean => /^Unidentified\s*$/m.test(text);

/** The name in the text of an item, for example "Cinder Coil, Iron Ring". */
export function itemName(text: string): string {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith("Rarity: ")) + 1;
  const end = lines.findIndex((line, index) => index >= start && line.startsWith("---"));
  return lines.slice(start, end < 0 ? start + 2 : end).join(", ");
}
