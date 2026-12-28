// Putusan kilat, without its window: reads what the player copied in the game exactly once, and has it judged. Copying the
// same item again while its verdict is there puts it on the shelf.
import { itemName, looksLikeItem } from "./core/item-text.ts";
import { messageFor } from "./core/messages.ts";
import { type QuickBox, quickBox } from "./core/quick.ts";
import type { Answer, CheckAnswer } from "./core/types.ts";

type Options = {
  read: () => Promise<string>;
  /** The verdict at once, or null when that is not sure to be right. */
  glance?: (text: string) => Promise<CheckAnswer | null>;
  check: (text: string) => Promise<CheckAnswer>;
  isShelved?: (text: string) => boolean;
  shelve?: (text: string) => Promise<Answer>;
  show: (box: QuickBox) => void;
  /** In milliseconds: how long the full calculation leaves room for a next item. The engine cannot be interrupted. */
  waits?: number;
  /** In milliseconds: how long a box is there. */
  stays?: number;
};

/** The item that was copied last. pending: its verdict is still to come. offer: the box says that it can be put on the shelf. */
type Last = { text: string; state: "pending" | "offer" | "shown" | "saving" | "saved"; until: number; wantsShelf: boolean };

export class QuickVerdict {
  #options: Options;
  /** The item to judge next. Only the last one counts: the player has moved on from the others. */
  #next: string | null = null;
  #last: Last | null = null;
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
    const { read, glance, show } = this.#options;
    const copied = await read().catch(() => "");
    this.item = looksLikeItem(copied) ? copied : null;
    if (!this.item) return;
    const text = copied.replaceAll("\r\n", "\n");

    const last = this.#last;
    if (last?.text === text && Date.now() < last.until) {
      if (last.state === "saving") return;
      if (last.state === "offer") return this.#save(last);
      if (last.state === "pending") {
        last.wantsShelf = true;
        return;
      }
    }

    this.#last = { text, state: "pending", until: Infinity, wantsShelf: false };
    this.#next = text;
    // During a full calculation it can take a while before it is the turn of this one.
    if (this.#isFull || !glance) show({ kind: "busy", name: itemName(text) });
    this.#hurry();
    if (this.#isBusy) return;
    this.#isBusy = true;
    while (this.#next !== null) {
      const item: string = this.#next;
      this.#next = null;
      await this.#judge(item);
    }
    this.#isBusy = false;
  }

  /** Something else is on the clipboard now, or nobody watches it any more. */
  forget(): void {
    this.item = null;
  }

  async #judge(item: string): Promise<void> {
    const { glance, check, show, waits = 600 } = this.#options;
    const soon = (await glance?.(item).catch(() => null)) ?? null;
    if (this.#next !== null) return;
    const first = soon && this.#box(soon, item);
    if (first) this.#present(first);
    else if (glance) show({ kind: "busy", name: itemName(item) });
    if (soon && !soon.ok) return; // Working it out in full says the same.
    if (first) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, waits);
        this.#hurry = () => (clearTimeout(timer), resolve());
      });
      // To put it on the shelf it is worked out in full too.
      if (this.#next !== null || this.#isKept()) return;
    }
    this.#isFull = true;
    const answer = await check(item).catch((error): CheckAnswer => ({ ok: false, message: messageFor(error) }));
    this.#isFull = false;
    const box = this.#box(answer, item);
    // The same again would only start its clock again.
    if (this.#next === null && !this.#isKept() && JSON.stringify(box) !== JSON.stringify(first)) this.#present(box);
  }

  #isKept(): boolean {
    return this.#last?.state === "saving" || this.#last?.state === "saved";
  }

  #box(answer: CheckAnswer, item: string): QuickBox {
    const { isShelved, shelve } = this.#options;
    return quickBox(answer, item, { canOffer: Boolean(shelve), isThere: isShelved?.(item) ?? false });
  }

  /** Shows the verdict of the last item, and does what the player asked for while it was still to come. */
  #present(box: QuickBox): void {
    const { show, stays = 6000 } = this.#options;
    show(box);
    const last = this.#last!;
    last.state = box.kind === "verdict" && box.shelf === "offer" ? "offer" : "shown";
    last.until = Date.now() + stays;
    if (last.wantsShelf && last.state === "offer") void this.#save(last);
  }

  async #save(last: Last): Promise<void> {
    const { shelve, show } = this.#options;
    const name = itemName(last.text);
    last.state = "saving";
    show({ kind: "busy", name, text: "Menyimpan ke Rak…" });
    const answer = await shelve!(last.text).catch((error): Answer => ({ ok: false, message: messageFor(error) }));
    last.state = answer.ok ? "saved" : "shown";
    // The player may have copied something else meanwhile.
    if (this.#last === last) show({ kind: "note", name, text: answer.ok ? "Tersimpan di Rak. Nilainya dihitung lagi setiap kali karaktermu berubah." : answer.message });
  }
}
