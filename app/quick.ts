// Putusan kilat, without its window: reads what the player copied in the game exactly once, and has it judged.
import { itemName, looksLikeItem } from "./core/item-text.ts";
import { messageFor } from "./core/messages.ts";
import { type QuickBox, quickBox } from "./core/quick.ts";
import type { CheckAnswer } from "./core/types.ts";

type Options = {
  read: () => Promise<string>;
  check: (text: string) => Promise<CheckAnswer>;
  show: (box: QuickBox) => void;
};

export class QuickVerdict {
  #options: Options;
  /** The item to judge next. Only the last one counts: the player has moved on from the others. */
  #next: string | null = null;
  #isBusy = false;
  /** The item on the clipboard now, as far as it is known without reading it again. */
  item: string | null = null;

  constructor(options: Options) {
    this.#options = options;
  }

  /** The player copied something in the game. */
  async copied(): Promise<void> {
    const { read, check, show } = this.#options;
    const text = await read().catch(() => "");
    this.item = looksLikeItem(text) ? text : null;
    if (!this.item) return;
    show({ kind: "busy", name: itemName(text) });
    this.#next = text.replaceAll("\r\n", "\n");
    if (this.#isBusy) return;
    this.#isBusy = true;
    while (this.#next !== null) {
      const item: string = this.#next;
      this.#next = null;
      const answer = await check(item).catch((error): CheckAnswer => ({ ok: false, message: messageFor(error) }));
      if (this.#next === null) show(quickBox(answer, item));
    }
    this.#isBusy = false;
  }

  /** Something else is on the clipboard now, or nobody watches it any more. */
  forget(): void {
    this.item = null;
  }
}
