// Putusan kilat, without its window: reads what the player copied in the game exactly once, and has it judged.
import { itemName, looksLikeItem } from "./core/item-text.ts";
import { messageFor } from "./core/messages.ts";
import { type QuickBox, quickBox } from "./core/quick.ts";
import type { CheckAnswer } from "./core/types.ts";

type Options = {
  read: () => Promise<string>;
  /** The verdict at once, or null when that is not sure to be right. */
  glance?: (text: string) => Promise<CheckAnswer | null>;
  check: (text: string) => Promise<CheckAnswer>;
  show: (box: QuickBox) => void;
  /** In milliseconds: how long the full calculation leaves room for a next item. The engine cannot be interrupted. */
  waits?: number;
};

export class QuickVerdict {
  #options: Options;
  /** The item to judge next. Only the last one counts: the player has moved on from the others. */
  #next: string | null = null;
  #isBusy = false;
  /** The engine is at the full calculation, which cannot be interrupted. */
  #isFull = false;
  /** Ends the wait for a next item. */
  #hurry = () => {};
  /** The item on the clipboard now, as far as it is known without reading it again. */
  item: string | null = null;

  constructor(options: Options) {
    this.#options = options;
  }

  /** The player copied something in the game. */
  async copied(): Promise<void> {
    const { read, glance, check, show, waits = 600 } = this.#options;
    const text = await read().catch(() => "");
    this.item = looksLikeItem(text) ? text : null;
    if (!this.item) return;
    this.#next = text.replaceAll("\r\n", "\n");
    // During a full calculation it can take a while before it is the turn of this one.
    if (this.#isFull || !glance) show({ kind: "busy", name: itemName(text) });
    this.#hurry();
    if (this.#isBusy) return;
    this.#isBusy = true;
    while (this.#next !== null) {
      const item: string = this.#next;
      this.#next = null;
      const soon = (await glance?.(item).catch(() => null)) ?? null;
      if (this.#next !== null) continue;
      const first = soon && quickBox(soon, item);
      if (first) show(first);
      else if (glance) show({ kind: "busy", name: itemName(item) });
      if (soon && !soon.ok) continue; // Working it out in full says the same.
      if (first) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, waits);
          this.#hurry = () => (clearTimeout(timer), resolve());
        });
        if (this.#next !== null) continue;
      }
      this.#isFull = true;
      const answer = await check(item).catch((error): CheckAnswer => ({ ok: false, message: messageFor(error) }));
      this.#isFull = false;
      const box = quickBox(answer, item);
      // The same again would only start its clock again.
      if (this.#next === null && JSON.stringify(box) !== JSON.stringify(first)) show(box);
    }
    this.#isBusy = false;
  }

  /** Something else is on the clipboard now, or nobody watches it any more. */
  forget(): void {
    this.item = null;
  }
}
