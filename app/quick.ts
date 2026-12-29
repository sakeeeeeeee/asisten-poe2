// Putusan kilat, without its window: reads what the player copied in the game exactly once, and has it judged. Copying the
// same item again while its verdict is there puts it on the shelf, and WEAR_KEY says that the character wears it now.
import { itemName, looksLikeItem } from "./core/item-text.ts";
import { messageFor } from "./core/messages.ts";
import { placeToWear, type QuickBox, quickBox, WEAR_KEY } from "./core/quick.ts";
import type { Answer, CheckAnswer } from "./core/types.ts";

type Options = {
  read: () => Promise<string>;
  /** The verdict at once, or null when that is not sure to be right. */
  glance?: (text: string) => Promise<CheckAnswer | null>;
  check: (text: string) => Promise<CheckAnswer>;
  isShelved?: (text: string) => boolean;
  shelve?: (text: string) => Promise<Answer>;
  /** The character wears it in this slot now. */
  wear?: (text: string, slot: string) => Promise<Answer>;
  /** It does not after all. */
  unwear?: () => Promise<Answer>;
  /** Whether WEAR_KEY would do something now. Returns whether it is free to use. */
  wantKey?: (isWanted: boolean) => boolean;
  show: (box: QuickBox) => void;
  /** In milliseconds: how long the full calculation leaves room for a next item. The engine cannot be interrupted. */
  waits?: number;
  /** In milliseconds: how long a box is there. */
  stays?: number;
  /** In milliseconds: how long the player has to put the item on in the game and press WEAR_KEY. */
  keeps?: number;
};

/** The item that was copied last. pending: its verdict is still to come. offer: the box says that it can be put on the shelf.
 * place: where it can be worn. until, keyUntil: how long its box is there, and how long WEAR_KEY is about it. */
type Last = {
  text: string; state: "pending" | "offer" | "shown" | "saving" | "saved" | "wearing" | "worn"; until: number; wantsShelf: boolean;
  place: { slot: string; replaces: string | null } | null; keyUntil: number;
};

export class QuickVerdict {
  #options: Options;
  /** The item to judge next. Only the last one counts: the player has moved on from the others. */
  #next: string | null = null;
  #last: Last | null = null;
  #isBusy = false;
  /** The engine is at the full calculation, which cannot be interrupted. */
  #isFull = false;
  #keyTimer: NodeJS.Timeout | undefined;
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
    // The game can take WEAR_KEY for another copy.
    if (last?.text === text && last.state === "wearing") return;
    if (last?.text === text && Date.now() < last.until) {
      if (last.state === "saving" || last.state === "worn") return;
      if (last.state === "offer") return this.#save(last);
      if (last.state === "pending") {
        last.wantsShelf = true;
        return;
      }
    }

    this.#last = { text, state: "pending", until: Infinity, wantsShelf: false, place: null, keyUntil: 0 };
    this.#wantKey(0);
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

  /** The player does not want any of this any more. */
  drop(): void {
    this.forget();
    this.#last = null;
    this.#wantKey(0);
  }

  /** The player pressed WEAR_KEY: the last item is worn now, or is not after all. */
  async pressed(): Promise<void> {
    const last = this.#last;
    if (!last?.place || Date.now() >= last.keyUntil || last.state === "wearing" || last.state === "saving") return;
    const { wear, unwear, show, stays = 6000, keeps = 120_000 } = this.#options;
    const name = itemName(last.text);
    const { slot, replaces } = last.place;
    const isBack = last.state === "worn";
    last.state = "wearing";
    show({ kind: "busy", name, text: isBack ? "Membatalkan…" : "Mencatat…" });
    const answer = await (isBack ? unwear!() : wear!(last.text, slot)).catch((error): Answer => ({ ok: false, message: messageFor(error) }));
    const isWorn = answer.ok !== isBack;
    last.state = isWorn ? "worn" : "shown";
    // The player may have copied something else meanwhile.
    if (this.#last !== last) return;
    last.until = Date.now() + stays;
    // Only as long as the box says that it can be taken back.
    this.#wantKey((last.keyUntil = Date.now() + (isWorn ? stays : keeps)));
    show({
      kind: "note", name,
      text: !answer.ok ? answer.message : isBack ? "Dibatalkan. Karaktermu kembali seperti tadi."
        : `Tercatat dipakai di ${slot}${replaces ? `, menggantikan ${replaces}` : ""}. ${WEAR_KEY.name} lagi untuk membatalkan.`,
    });
  }

  /** until: how long WEAR_KEY does something. Returns whether it is free to use. */
  #wantKey(until: number): boolean {
    clearTimeout(this.#keyTimer);
    const left = until - Date.now();
    if (left > 0) this.#keyTimer = setTimeout(() => this.#options.wantKey?.(false), left);
    return this.#options.wantKey?.(left > 0) ?? false;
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
    if (this.#next !== null || this.#isKept()) return;
    const box = this.#box(answer, item);
    // The same again would only start its clock again.
    if (JSON.stringify(box) !== JSON.stringify(first)) this.#present(box);
  }

  #isKept(): boolean {
    return ["saving", "saved", "wearing", "worn"].includes(this.#last?.state ?? "");
  }

  /** Only for the item that was copied last: WEAR_KEY is about this one from now on. */
  #box(answer: CheckAnswer, item: string): QuickBox {
    const { isShelved, shelve, wear, keeps = 120_000 } = this.#options;
    const best = wear ? placeToWear(answer) : null;
    const last = this.#last!;
    last.place = best && { slot: best.slot, replaces: best.replaces };
    last.keyUntil = best ? Date.now() + keeps : 0;
    return quickBox(answer, item, { canOffer: Boolean(shelve), isThere: isShelved?.(item) ?? false }, this.#wantKey(last.keyUntil));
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
