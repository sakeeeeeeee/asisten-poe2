// Takes one other build apart next to the character, a little further every time that somebody asks. So it stops by itself when the
// player leaves the screen.
import { listParts, planMixes, weighParts } from "./core/dissect.ts";
import { AppError } from "./core/errors.ts";
import { type Blend, type Dissection, type DissectPart, type Inspected, type Part, PARTS, type SkillChoice } from "./core/types.ts";
import type { EngineService } from "./engine/service.ts";

/** How many builds the engine calculates for one question: one or two seconds, in which an item that the player copies has to wait. */
const [FIRST, MORE] = [1, 3];

export class Dissecting {
  readonly #service: EngineService;
  readonly #xml: string;
  readonly #skill: SkillChoice | undefined;
  readonly #now: Inspected;
  readonly #then: Inspected;
  readonly #parts: DissectPart[];
  /** First both builds themselves, and then what planMixes wants to know. */
  readonly #mixes: Part[][];
  readonly #answers: (Blend | { error: string })[] = [];
  #work: Promise<void> | null = null;

  /** skill: the one of the other build that counts. */
  constructor(service: EngineService, xml: string, skill: SkillChoice | undefined, now: Inspected, then: Inspected) {
    [this.#service, this.#xml, this.#skill, this.#now, this.#then] = [service, xml, skill, now, then];
    this.#parts = listParts(now, then);
    this.#mixes = [[], [...PARTS], ...planMixes(this.#parts)];
  }

  async advance(): Promise<{ done: number; total: number; result: Dissection | null }> {
    this.#work ??= this.#ask().finally(() => (this.#work = null));
    await this.#work;
    const [done, total] = [this.#answers.length, this.#mixes.length];
    return { done, total, result: done === total ? this.#result() : null };
  }

  async #ask(): Promise<void> {
    const done = this.#answers.length;
    if (done === this.#mixes.length) return;
    this.#answers.push(...(await this.#service.blend(this.#xml, this.#skill, this.#mixes.slice(done, done === 0 ? FIRST : done + MORE))));
  }

  #result(): Dissection {
    const [mine, theirs, ...rest] = this.#answers;
    if ("error" in mine || "error" in theirs) throw new AppError("unreadable_build", "error" in mine ? mine.error : "error" in theirs ? theirs.error : "");
    return weighParts(this.#parts, rest, this.#now, this.#then, { mine, theirs });
  }
}
