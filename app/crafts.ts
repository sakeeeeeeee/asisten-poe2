// Works out the suggestions in the background, whenever the character, the shelf or the resources
// change. The fast calculator looks at everything; what the player gets to see is then checked by
// really putting the items on.
import {
  type Advice, bestBases, canPay, type Candidate, choose, confirm, type CraftItem, type CraftOptions, type Evaluation, type HintAim, hintTrials, isShelfCut, itemId,
  listCandidates, listUnreadable, pickItems, rankHints, removalTrials, uncountedMods,
} from "./core/craft.ts";
import { type CraftRules, ruleFor } from "./core/craft-rules.ts";
import { AppError } from "./core/errors.ts";
import { messageFor } from "./core/messages.ts";
import type { CraftTarget, EssenceMod, Focus, GrindHint, PoolEntry, Resources, Suggestion, Trial, TrialResult, Unreadable } from "./core/types.ts";
import type { EngineService, ShelfText } from "./engine/service.ts";

type Engine = Pick<EngineService, "craftTargets" | "craftPool" | "craftEssences" | "craftRunes" | "craftBases" | "tryCrafts">;

export type CraftInput = {
  /** Another object for every build that the engine opens. */
  build: object;
  shelf: ShelfText[];
  /** The items, like Suggestion.itemId, that the player has changed since. */
  skip: string[];
  resources: Resources;
  rules: CraftRules;
  options: CraftOptions;
} | null;

export type CraftResult = {
  suggestions: Suggestion[];
  hint: GrindHint | null;
  unreadable: Unreadable;
  isShelfCut: boolean;
  /** For the player: why nothing could be calculated, or null. */
  problem: string | null;
  isBusy: boolean;
};

const NOTHING: CraftResult = { suggestions: [], hint: null, unreadable: { worn: [], shelf: [] }, isShelfCut: false, problem: null, isBusy: false };

/** A check of the player has to wait for the request that is going on, so none may take much longer than this. */
const REQUEST_MS = 400;
/** The most trials in one request, and how many there are in the first. */
const TRIALS = { fast: { most: 40, first: 10 }, exact: { most: 2, first: 1 } };

/** What the engine has answered about one build. */
class Answers {
  targets: { shelf: string; list: CraftTarget[] } | null = null;
  readonly hints = new Map<HintAim, GrindHint[]>();
  /** How many trials to put in the next request. */
  readonly size = { fast: TRIALS.fast.first, exact: TRIALS.exact.first };
  readonly #byTarget = new Map<string, Map<string, unknown>>();

  of(targetId: string): Map<string, unknown> {
    const known = this.#byTarget.get(targetId) ?? new Map();
    this.#byTarget.set(targetId, known);
    return known;
  }

  forgetItem(shelfId: string): void {
    for (const id of this.#byTarget.keys()) if (id.startsWith(`shelf:${shelfId}:`)) this.#byTarget.delete(id);
  }
}

export class CraftAdvisor {
  readonly #engine: Engine;
  readonly #onChange: () => void;
  readonly #delayMs: number;
  #result = NOTHING;
  #input: CraftInput = null;
  #key = "";
  /** The engine opened its build again in the middle, so the work has to be done again. */
  #isInterrupted = false;
  #answers = new Answers();
  #run = 0;
  #work: Promise<unknown> = Promise.resolve();

  /** delayMs: how long nothing may change before the work starts, so that typing a number does not start it for each digit. */
  constructor(engine: Engine, onChange: () => void, delayMs = 300) {
    this.#engine = engine;
    this.#onChange = onChange;
    this.#delayMs = delayMs;
  }

  get result(): CraftResult {
    return this.#result;
  }

  /** Takes over the situation. `result` is right at once: without what no longer counts. Does not call onChange. */
  update(input: CraftInput): void {
    const previous = this.#input;
    if (!input) {
      if (previous) this.#run++;
      this.#input = null;
      this.#result = NOTHING;
      return;
    }
    const { build, ...others } = input;
    const key = JSON.stringify(others);
    if (build === previous?.build && key === this.#key && !this.#isInterrupted) return;
    this.#input = input;
    this.#key = key;
    this.#isInterrupted = false;
    if (build !== previous?.build) {
      this.#answers = new Answers();
      this.#result = { ...NOTHING, isBusy: true };
    } else {
      const changed = previous.shelf.filter((old) => !input.shelf.some(({ id, text }) => id === old.id && text === old.text)).map(({ id }) => id);
      for (const id of changed) this.#answers.forgetItem(id);
      const gone = new Set([...input.skip, ...changed.map((id) => `shelf:${id}`)]);
      const suggestions = this.#result.suggestions.filter((s) => !gone.has(s.itemId) && canPay(input.resources, s));
      this.#result = { ...this.#result, suggestions, isBusy: true };
    }
    const run = ++this.#run;
    this.#work = Promise.all([this.#work, this.#start(run, input)]);
  }

  /** What to look for with another focus than the player's, by slot, the best first. Fails with `superseded` when the character changes meanwhile. */
  async hints(aim: HintAim): Promise<GrindHint[]> {
    const [input, answers] = [this.#input, this.#answers];
    if (!input) throw new AppError("no_build", "no character is loaded");
    const work = new Work(this.#engine, answers, input, () => answers === this.#answers);
    return work.hints(aim).catch((error) => {
      throw error === STOPPED ? new AppError("superseded", "the character has changed") : error;
    });
  }

  /** Resolves when there is nothing left to do. */
  async idle(): Promise<void> {
    let work;
    do {
      work = this.#work;
      await work;
    } while (work !== this.#work);
  }

  async #start(run: number, input: NonNullable<CraftInput>): Promise<void> {
    await new Promise((done) => setTimeout(done, this.#delayMs));
    if (run !== this.#run) return;
    const publish = (result: Partial<CraftResult>) => {
      if (run !== this.#run) return;
      this.#result = { ...this.#result, ...result };
      this.#onChange();
    };
    try {
      await new Work(this.#engine, this.#answers, input, () => run === this.#run).run(publish);
    } catch (error) {
      if (error instanceof AppError && error.code === "superseded" && run === this.#run) this.#isInterrupted = true;
      else publish({ suggestions: [], problem: messageFor(error), isBusy: false });
    }
  }
}

/** Thrown to get out of work that nobody waits for any more. */
const STOPPED = new Error("the situation has changed");

/** Finding the suggestions for one situation. */
class Work {
  readonly #engine: Engine;
  readonly #answers: Answers;
  readonly #input: NonNullable<CraftInput>;
  readonly #isCurrent: () => boolean;

  constructor(engine: Engine, answers: Answers, input: NonNullable<CraftInput>, isCurrent: () => boolean) {
    this.#engine = engine;
    this.#answers = answers;
    this.#input = input;
    this.#isCurrent = isCurrent;
  }

  async run(publish: (result: Partial<CraftResult>) => void): Promise<void> {
    const { resources, rules, options, skip } = this.#input;
    const targets = (await this.#targets()).filter((target) => !skip.includes(itemId(target)));
    const candidates = listCandidates(await this.#items(targets), resources, rules, options);
    let advice: Advice[] = [];
    for (const candidate of candidates) {
      const found = await this.#attempt(candidate, async (pool) => this.#drive(candidate.evaluate(pool), "fast"));
      if (found) advice.push(found);
    }

    // Only what would be shown is checked. What does not survive makes room for the next one.
    const checked = new Set<string>();
    for (;;) {
      const next = choose(advice).find(({ suggestion }) => !checked.has(suggestion.id));
      if (!next) break;
      const { id } = next.suggestion;
      checked.add(id);
      const candidate = candidates.find((candidate) => candidate.id === id)!;
      const sure = await this.#attempt(candidate, async (pool) => this.#drive(confirm(candidate, next, pool), "exact"));
      advice = advice.flatMap((other) => (other !== next ? [other] : sure ? [sure] : []));
    }
    const suggestions = choose(advice).map(({ suggestion }) => suggestion);
    publish({ suggestions, unreadable: listUnreadable(targets, resources, rules), isShelfCut: isShelfCut(targets), problem: null, isBusy: false });

    const [hint = null] = await this.hints(options.focus, targets);
    publish({ hint });
  }

  /** null when the engine cannot handle this one: the others can still be useful. */
  async #attempt(candidate: Candidate, work: (pool: PoolEntry[]) => Promise<Advice | null>): Promise<Advice | null> {
    try {
      return await work(candidate.pool ? await this.#pool(candidate.targetId, candidate.pool === "any") : []);
    } catch (error) {
      if (error === STOPPED || (error instanceof AppError && error.code === "superseded")) throw error;
      return null;
    }
  }

  async #targets(): Promise<CraftTarget[]> {
    const shelf = JSON.stringify(this.#input.shelf);
    if (this.#answers.targets?.shelf !== shelf)
      this.#answers.targets = { shelf, list: await this.#ask(this.#engine.craftTargets(this.#input.shelf)) };
    return this.#answers.targets.list;
  }

  /** The items worth looking at, with what fits on them. */
  async #items(targets: CraftTarget[]): Promise<CraftItem[]> {
    const { resources, rules, options } = this.#input;
    const names = resources.items.filter(({ count }) => count > 0).map(({ name }) => name);
    const hasCurrency = Object.values(resources.currency).some((count) => count > 0);
    if (names.length === 0 && !hasCurrency) return [];
    const isRune = (name: string) => (ruleFor(rules, name)?.action ?? "socket") === "socket";

    const now: TrialResult[] = [];
    // One by one, so that an item which stops the engine does not take the others along.
    for (const target of targets.filter(({ id }) => id.startsWith("shelf:")))
      now.push(...(await this.#try([{ target: target.id, change: {} }], "fast").catch((error) => {
        if (error === STOPPED || error.code === "superseded") throw error;
        return [{ error: String(error) }];
      })));
    const items: CraftItem[] = [];
    for (const item of pickItems(targets, now, options.focus)) {
      const { id, sockets, open } = item.target;
      const runes = sockets.length > 0 && names.some(isRune) ? await this.#once(id, "runes", () => this.#engine.craftRunes(id)) : [];
      const essences: Record<string, EssenceMod> = open && names.some((name) => !isRune(name))
        ? await this.#once(id, "essences", () => this.#engine.craftEssences(id)) : {};
      items.push({ ...item, runes, essences });
    }
    return items;
  }

  /** What to look for, by slot, the best first. */
  async hints(aim: HintAim, all?: CraftTarget[]): Promise<GrindHint[]> {
    if (!this.#answers.hints.has(aim)) {
      const targets = all ?? (await this.#targets());
      const bases = await this.#once("bases", "all", () => this.#engine.craftBases());
      const now = await this.#try(bases.map(({ id }) => ({ target: id, change: {} })), "fast");
      const slots = [];
      for (const { base, score } of bestBases(bases, now, targets.filter(({ id }) => id.startsWith("worn:")), aim)) {
        const pool = await this.#pool(base.id, false);
        const worn = targets.find(({ id }) => id === `worn:${base.slot}`)?.itemName ?? null;
        slots.push({ base, score, worn, pool, results: await this.#try(hintTrials(base, pool), "fast") });
      }
      const hints: GrindHint[] = [];
      for (const found of rankHints(slots, aim)) {
        const worn = targets.find(({ id }) => id === `worn:${found.slot}`);
        hints.push({ ...found, uncounted: worn ? uncountedMods(worn, await this.#try(worn.open ? removalTrials(worn) : [], "fast")) : [] });
      }
      this.#answers.hints.set(aim, hints);
    }
    return this.#answers.hints.get(aim)!;
  }

  #pool(targetId: string, anySide: boolean): Promise<PoolEntry[]> {
    return this.#once(targetId, `pool ${anySide}`, () => this.#engine.craftPool(targetId, { anySide }));
  }

  async #drive(evaluation: Evaluation, how: keyof typeof TRIALS): Promise<Advice | null> {
    let next = evaluation.next();
    while (!next.done) next = evaluation.next(await this.#try(next.value, how));
    return next.value;
  }

  /** Asks the engine only for the trials that it has not done before for this build. */
  async #try(trials: Trial[], how: keyof typeof TRIALS): Promise<TrialResult[]> {
    const place = ({ target, change }: Trial) => ({ known: this.#answers.of(target), key: `${how} ${JSON.stringify(change)}` });
    const missing = trials.filter((trial) => { const { known, key } = place(trial); return !known.has(key); });
    while (missing.length > 0) {
      const part = missing.splice(0, this.#answers.size[how]);
      const start = performance.now();
      const results = await this.#ask(this.#engine.tryCrafts(part, { exact: how === "exact" }));
      const each = (performance.now() - start) / part.length;
      this.#answers.size[how] = Math.max(1, Math.min(TRIALS[how].most, Math.floor(REQUEST_MS / each)));
      part.forEach((trial, n) => { const { known, key } = place(trial); known.set(key, results[n]); });
    }
    return trials.map((trial) => { const { known, key } = place(trial); return known.get(key) as TrialResult; });
  }

  async #once<T>(targetId: string, key: string, ask: () => Promise<T>): Promise<T> {
    const known = this.#answers.of(targetId);
    if (!known.has(key)) known.set(key, await this.#ask(ask()));
    return known.get(key) as T;
  }

  async #ask<T>(answer: Promise<T>): Promise<T> {
    const value = await answer;
    if (!this.#isCurrent()) throw STOPPED;
    return value;
  }
}

/** Runs a plan that asks for trials, in parts, so that a check of an item can come in between. */
export async function followPlan<T, R, Answer>(plan: Generator<T[], R, Answer[]>, ask: (trials: T[]) => Promise<Answer[]>): Promise<R> {
  let size = 5;
  let next = plan.next();
  while (!next.done) {
    const answers: Answer[] = [];
    while (answers.length < next.value.length) {
      const part = next.value.slice(answers.length, answers.length + size);
      const start = performance.now();
      answers.push(...(await ask(part)));
      size = Math.max(1, Math.min(40, Math.floor((REQUEST_MS * part.length) / (performance.now() - start))));
    }
    next = plan.next(answers);
  }
  return next.value;
}
