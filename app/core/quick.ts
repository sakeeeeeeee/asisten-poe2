// Putusan kilat: what is in the small box above the game, and where the box is. The box is a page, so nothing here may need Node.
import { itemName } from "./item-text.ts";
import { hasScore, verdictText } from "./messages.ts";
import { percent } from "./numbers.ts";
import type { CheckAnswer, SlotVerdict, Verdict } from "./types.ts";
import { canWear } from "./verdict.ts";

export const QUICK_PLACES = { top: "Tengah atas", "top-left": "Kiri atas", "top-right": "Kanan atas", bottom: "Tengah bawah" } as const;
export type QuickPlace = keyof typeof QUICK_PLACES;

/** What the player presses in the game after putting an item on, as Electron and as the player write it. */
export const WEAR_KEY = { code: "Control+Shift+C", name: "Ctrl+Shift+C" };

/** What the player chose. */
export type QuickChoice = { isOn: boolean; place: QuickPlace };
/** problem: for the player, why it does not work although it is on. isKeyTaken: another program has WEAR_KEY. */
export type QuickView = QuickChoice & { problem: string | null; isKeyTaken: boolean };

export type QuickBox =
  | { kind: "busy"; name: string; /** What is going on, when it is not calculating. */ text?: string }
  | {
    kind: "verdict"; verdict: Verdict; stamp: string;
    /** null when the score says nothing. */
    gain: string | null; isLoss: boolean;
    name: string; rarity: string; where: string; reasons: string[]; remarks: string[];
    /** There is more to know, in Cek item. */
    hasNotes: boolean;
    /** offer: pressing Ctrl+C again puts the item on the shelf. there: it is on the shelf already. */
    shelf: "offer" | "there" | null;
    /** Pressing WEAR_KEY says that the item is worn now. */
    wear: boolean;
  }
  | { kind: "note"; name: string | null; text: string };

/** Where the player would put it on, or null when the app would not advise that or does not know where. */
export function placeToWear(answer: CheckAnswer): SlotVerdict | null {
  const best = answer.ok ? answer.verdict.slots[0] : undefined;
  return best && best.verdict !== "LEWATI" && canWear(best) ? best : null;
}

/** hasKey: WEAR_KEY works now. */
export function quickBox(answer: CheckAnswer, text: string, shelf: { canOffer: boolean; isThere: boolean } = { canOffer: false, isThere: false }, hasKey = false): QuickBox {
  if (!answer.ok) return { kind: "note", name: itemName(text), text: answer.message };
  const { itemName: name, rarity, slots: [best], noSlot } = answer.verdict;
  if (!best) return { kind: "note", name, text: noSlot ?? "" };
  return {
    kind: "verdict", verdict: best.verdict, stamp: verdictText(best), gain: hasScore(best) ? percent(best.score) : null, isLoss: best.score < 0,
    name, rarity, where: `${best.slot}, ${best.replaces ? `mengganti ${best.replaces}` : "masih kosong"}`,
    // All of them: the one that goes down is often the last.
    reasons: best.reasons, remarks: best.remarks, hasNotes: best.notes.length > 0,
    // What is worse than the gear in use is not worth a place, and then a second press only shows it again.
    shelf: shelf.isThere ? "there" : shelf.canOffer && best.verdict !== "LEWATI" ? "offer" : null,
    wear: hasKey && placeToWear(answer) !== null,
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
