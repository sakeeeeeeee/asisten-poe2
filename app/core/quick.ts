// Putusan kilat: what is in the small box above the game, and where the box is. The box is a page, so nothing here may need Node.
import { itemName } from "./item-text.ts";
import { hasScore, verdictText } from "./messages.ts";
import { percent } from "./numbers.ts";
import type { CheckAnswer, Verdict } from "./types.ts";

export const QUICK_PLACES = { top: "Tengah atas", "top-left": "Kiri atas", "top-right": "Kanan atas", bottom: "Tengah bawah" } as const;
export type QuickPlace = keyof typeof QUICK_PLACES;

/** What the player chose. */
export type QuickChoice = { isOn: boolean; place: QuickPlace };
/** problem: for the player, why it does not work although it is on. */
export type QuickView = QuickChoice & { problem: string | null };

export type QuickBox =
  | { kind: "busy"; name: string }
  | {
    kind: "verdict"; verdict: Verdict; stamp: string;
    /** null when the score says nothing. */
    gain: string | null; isLoss: boolean;
    name: string; rarity: string; where: string; reasons: string[];
    /** There is more to know, in Cek item. */
    hasNotes: boolean;
  }
  | { kind: "note"; name: string | null; text: string };

/** The box is read in a glance, during the game. The rest is in Cek item. */
const REASONS = 2;

export function quickBox(answer: CheckAnswer, text: string): QuickBox {
  if (!answer.ok) return { kind: "note", name: itemName(text), text: answer.message };
  const { itemName: name, rarity, slots: [best], noSlot } = answer.verdict;
  if (!best) return { kind: "note", name, text: noSlot ?? "" };
  return {
    kind: "verdict", verdict: best.verdict, stamp: verdictText(best), gain: hasScore(best) ? percent(best.score) : null, isLoss: best.score < 0,
    name, rarity, where: `${best.slot}, ${best.replaces ? `mengganti ${best.replaces}` : "masih kosong"}`,
    reasons: best.reasons.slice(0, REASONS), hasNotes: best.notes.length > 0,
  };
}

type Size = { width: number; height: number };

/** Where the window with the box goes on this screen. The box itself keeps some room to the sides. */
export function placeOf(screen: Size & { x: number; y: number }, place: QuickPlace, { width, height }: Size) {
  const right = screen.width - width;
  return {
    x: screen.x + (place === "top-left" ? 0 : place === "top-right" ? right : Math.round(right / 2)),
    y: screen.y + (place === "bottom" ? screen.height - height : 0),
    width, height,
  };
}
