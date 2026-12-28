// Looks for a better place for the points of one character, a little further every time that somebody asks. So it stops by itself
// when the player leaves the screen, and an item that they copy meanwhile goes first.
import { AppError } from "./core/errors.ts";
import { newSearch, pickOptions, searchTrees } from "./core/rearrange.ts";
import type { Direction, Inspected, LevelUpNumbers, LevelUpTrial, PassiveTree, Rearrangement, TreeSearch } from "./core/types.ts";
import type { EngineService } from "./engine/service.ts";

/** In milliseconds: how long the player waits for a sign of life, and how long the engine works on one request. */
const [PART_MS, REQUEST_MS] = [400, 200];
/** How many of the passives that are being tried are worth showing. */
const MOST_SHOWN = 60;

type Result = LevelUpNumbers | { error: string };

export class Rearranging {
  readonly #service: EngineService;
  readonly #tree: PassiveTree;
  readonly #direction: Direction;
  /** Opens a build file like the character, to see what it really does. */
  readonly #inspect: (xml: string) => Promise<Inspected>;
  readonly #random: () => number;
  readonly #search = newSearch();
  #tried = 0;
  #steps: Generator<LevelUpTrial[], void, Result[]>;
  #asked: LevelUpTrial[] | null = null;
  #answers: Result[] = [];
  #size = 5;
  #trying: number[] = [];
  #options: Rearrangement[] | null = null;
  #work: Promise<TreeSearch> | null = null;

  constructor(service: EngineService, tree: PassiveTree, direction: Direction, inspect: (xml: string) => Promise<Inspected>, random: () => number = Math.random) {
    this.#random = random;
    this.#service = service;
    this.#tree = tree;
    this.#direction = direction;
    this.#inspect = inspect;
    this.#steps = searchTrees(tree, direction, this.#search, random);
  }

  /** again: when it is over, go on from the best that was found. */
  advance(again: boolean): Promise<TreeSearch> {
    this.#work ??= this.#advance(again).finally(() => (this.#work = null));
    return this.#work;
  }

  async #advance(again: boolean): Promise<TreeSearch> {
    if (this.#options && again) {
      this.#options = null;
      this.#search.part = 0;
      this.#steps = searchTrees(this.#tree, this.#direction, this.#search, this.#random);
    }
    const start = performance.now();
    this.#trying = [];
    while (!this.#options && performance.now() - start < PART_MS) {
      if (this.#asked && this.#answers.length < this.#asked.length) await this.#ask(this.#asked);
      else if (!this.#next()) this.#options = await this.#confirm();
      else if (this.#asked!.length === 0) await new Promise((resolve) => setImmediate(resolve));
    }
    const { part, start: numbers } = this.#search;
    // Not over before the options are certain.
    return { isDone: this.#options !== null, part: this.#options ? 1 : Math.min(0.99, part), tried: this.#tried, start: numbers, trying: this.#options ? [] : this.#trying, options: this.#options ?? [] };
  }

  /** false: the search is over. */
  #next(): boolean {
    const answers = this.#answers;
    const next = this.#steps.next(answers);
    this.#answers = [];
    this.#asked = next.done ? null : next.value;
    return !next.done;
  }

  async #ask(trials: LevelUpTrial[]): Promise<void> {
    const part = trials.slice(this.#answers.length, this.#answers.length + this.#size);
    const start = performance.now();
    const answers = await this.#service.tryLevelUp(part);
    this.#answers.push(...answers);
    this.#tried += answers.length;
    this.#size = Math.max(1, Math.min(40, Math.floor((REQUEST_MS * part.length) / (performance.now() - start))));
    this.#trying = [...new Set([...part.flatMap(({ nodes = [] }) => nodes), ...this.#trying])].slice(0, MOST_SHOWN);
  }

  /** Opens every option as a real build. What does less than was promised is not shown, and neither is what PoB refuses. */
  async #confirm(): Promise<Rearrangement[]> {
    const confirmed: Rearrangement[] = [];
    for (const { drop, take, end } of pickOptions(this.#tree, this.#search)) {
      const hasChoice = take.some((id) => this.#tree.nodes.find((node) => node.id === id)!.isAttribute);
      const xml = await this.#service.editBuild([{ refundAll: drop }, { takeAll: take, attribute: "Str" }]).catch((error) => {
        if (error instanceof AppError && error.code === "bad_change") return null;
        throw error;
      });
      if (xml === null) continue;
      const { info } = await this.#inspect(xml);
      const isTrue = end.dps === null || (info.dps.value ?? 0) >= end.dps * 0.99;
      // With an attribute that the player still has to choose, the number without it is the honest one.
      if (isTrue) confirmed.push({ drop, take, end: hasChoice || end.dps === null ? end : { ...end, dps: info.dps.value } });
    }
    return confirmed;
  }
}
