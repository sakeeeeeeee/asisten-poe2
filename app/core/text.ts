// Reading what the player pastes.
import { inflateSync } from "node:zlib";
import { AppError } from "./errors.ts";

/** Whether the text is an item that the game or PoB copied. Says nothing about PoB knowing it. */
export function looksLikeItem(text: string): boolean {
  return /^\s*Item Class: [^\n]+\nRarity: /.test(text);
}

/** The text on the clipboard when it is an item that the app has not seen yet, and else null. */
export function clipboardItem(text: string, last: string | null): string | null {
  return text !== last && looksLikeItem(text) ? text : null;
}

/** The name in the text of an item, for example "Cinder Coil, Iron Ring". */
export function itemName(text: string): string {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith("Rarity: ")) + 1;
  const end = lines.findIndex((line, index) => index >= start && line.startsWith("---"));
  return lines.slice(start, end < 0 ? start + 2 : end).join(", ");
}

/** The build file in a code from "Generate" in PoB. */
export function decodeBuildCode(code: string): string {
  let xml = "";
  try {
    xml = inflateSync(Buffer.from(code.replace(/\s/g, ""), "base64url")).toString("utf8");
  } catch {
    // The check below reports it.
  }
  if (!xml.includes("<PathOfBuilding2")) throw new AppError("not_a_build_code", "the text is not a build code of PoB for PoE2");
  return xml;
}
