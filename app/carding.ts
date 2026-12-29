// Works out what is on the card of the character, a little further every time that somebody asks. So it stops by itself when the
// player leaves the screen.
import { makeCard, wornGear } from "./core/card.ts";
import type { BuildInfo, BuildParts, Card, EmptySlot, GearDetail } from "./core/types.ts";
import type { EngineService } from "./engine/service.ts";

/** How many slots the engine calculates for one question: about a second. */
const PART = 2;

export class Carding {
  readonly #service: EngineService;
  readonly #info: BuildInfo;
  #read: { gear: GearDetail[]; parts: BuildParts; slots: string[] } | null = null;
  readonly #empties: EmptySlot[] = [];
  #work: Promise<void> | null = null;

  constructor(service: EngineService, info: BuildInfo) {
    [this.#service, this.#info] = [service, info];
  }

  async advance(): Promise<{ done: number; total: number; card: Card }> {
    this.#work ??= this.#step().finally(() => (this.#work = null));
    await this.#work;
    const { gear, parts, slots } = this.#read!;
    // Reading the character is one of the steps.
    const [done, total] = [this.#empties.length + 1, slots.length + 1];
    return { done, total, card: makeCard(this.#info, gear, parts, this.#empties) };
  }

  async #step(): Promise<void> {
    if (!this.#read) {
      const [gear, parts] = await Promise.all([this.#service.gearDetails(), this.#service.describeBuild()]);
      this.#read = { gear, parts, slots: wornGear(gear).map(({ slot }) => slot) };
      return;
    }
    const next = this.#read.slots.slice(this.#empties.length, this.#empties.length + PART);
    if (next.length > 0) this.#empties.push(...(await this.#service.emptySlots(next)));
  }
}
