// Takes the character through the next levels, a little further every time that somebody asks. So it stops by itself when the player
// leaves the screen.
import { pickLevels, pointsAt } from "./core/future.ts";
import type { Direction, Forecast, FutureStop } from "./core/types.ts";
import type { EngineService } from "./engine/service.ts";

/** How many levels the engine calculates for one question: about a second. */
const PART = 3;

type Options = {
  direction: Direction; level: number; gem: string | null;
  /** The passives for so many points in this direction, one after the other. */
  plan: (points: number) => Promise<number[]>;
};

export class Forecasting {
  readonly #service: EngineService;
  readonly #options: Options;
  readonly #levels: number[];
  readonly #stops: FutureStop[] = [];
  #nodes: number[] | null = null;
  #work: Promise<void> | null = null;

  constructor(service: EngineService, options: Options) {
    this.#service = service;
    this.#options = options;
    this.#levels = pickLevels(options.level);
  }

  async advance(): Promise<{ done: number; total: number; result: Forecast | null }> {
    this.#work ??= this.#step().finally(() => (this.#work = null));
    await this.#work;
    const { direction, gem } = this.#options;
    // Finding the way is one of the steps.
    const [done, total] = [this.#stops.length + Number(this.#nodes !== null), this.#levels.length + 1];
    return { done, total, result: done === total ? { direction, gem, nodes: this.#nodes!, stops: this.#stops } : null };
  }

  async #step(): Promise<void> {
    const { level: now, plan } = this.#options;
    if (this.#nodes === null) {
      this.#nodes = this.#levels.length > 0 ? await plan(this.#levels.at(-1)! - now) : [];
      return;
    }
    const nodes = this.#nodes;
    const from = this.#stops.length;
    const part = this.#levels.slice(from, from + PART);
    if (part.length === 0) return;
    // The engine starts from the character as it is every time, so the first of them gets everything so far.
    this.#stops.push(...(await this.#service.future(part.map((level, i) => ({
      level, isNow: from + i === 0, nodes: nodes.slice(i === 0 ? 0 : pointsAt(part[i - 1], now, nodes), pointsAt(level, now, nodes)),
    })))));
  }
}
