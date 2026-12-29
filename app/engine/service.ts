// Keeps one engine going for the whole app: one request at a time, the player's first, and a new
// engine with the same build when the old one hangs or crashes.
import { AppError } from "../core/errors.ts";
import type {
  BaseTarget, Blend, BuildChange, BuildInfo, BuildParts, CompareResult, CraftTarget, DataAnswer, DataQuery, EmptySlot, EssenceMod, Explained, FilterGear, FoundGem, FoundPassive, FutureStop, GearDetail, Inspected, LevelUp, LevelUpNumbers, LevelUpTrial, Outlook, Part, PassiveTree, PoolEntry, SkillChoice, SkillDps, StartOptions, TradeSlot, Trial, TrialResult,
} from "../core/types.ts";
import { PobEngine } from "./client.ts";

type Options = {
  host: string;
  script: string;
  /** How long one answer may take, in milliseconds. */
  timeoutMs?: number;
  /** After this long without requests PoB's memory is cleaned up. */
  idleMs?: number;
  log?: (event: "start" | "timeout" | "stopped" | "collect") => void;
};

type Build = { xml: string; skill?: SkillChoice; enemy?: "monster" | "boss" };

export type ShelfText = { id: string; text: string };

type Job = {
  run: (engine: PobEngine) => Promise<unknown>;
  /** Waits for requests of the player. */
  later: boolean;
  /** The number of the build that the answer is for. undefined: it does not depend on the build. */
  build?: number;
  /** Needs an engine of this PoB, in place of the one that runs. */
  pobDir?: string;
  resolve: (result: any) => void;
  reject: (error: unknown) => void;
};

export class EngineService {
  readonly #options: Required<Options>;
  #pobDir = "";
  #engine: PobEngine | null = null;
  /** What the engine must have loaded, also after a restart. */
  #build: Build | null = null;
  #shelf: ShelfText[] = [];
  #buildNumber = 0;
  #queue: Job[] = [];
  #isWorking = false;
  #isClosed = false;
  #idleTimer: NodeJS.Timeout | undefined;

  constructor(options: Options) {
    this.#options = { timeoutMs: 20_000, idleMs: 5000, log: () => {}, ...options };
  }

  /** Starts PoB from this folder, in place of the one that runs now. */
  open(pobDir: string): Promise<{ pobVersion: string }> {
    return this.#enqueue({ later: false, pobDir, run: (engine) => this.#call(engine, "hello") });
  }

  /** Compares wait for the old build no longer: they fail with `superseded`. After a build that
   * cannot be loaded the previous one stays. */
  load(xml: string, skill?: SkillChoice, enemy?: Build["enemy"]): Promise<BuildInfo> {
    this.#buildNumber++;
    for (const job of this.#queue.filter((job) => job.build !== undefined)) job.reject(superseded());
    this.#queue = this.#queue.filter((job) => job.build === undefined);
    return this.#enqueue({
      later: false,
      run: async (engine) => {
        const build = { xml, skill, enemy };
        try {
          const info = await this.#call<BuildInfo>(engine, "loadBuild", build);
          this.#build = build;
          this.#shelf = [];
          return info;
        } catch (error) {
          if (this.#build && !isStopped(error)) await this.#call(engine, "loadBuild", this.#build);
          throw error;
        }
      },
    });
  }

  compare(text: string, options: { matchWorn?: boolean; later?: boolean } = {}): Promise<CompareResult> {
    return this.#enqueue({
      later: options.later ?? false,
      build: this.#buildNumber,
      run: (engine) => this.#call(engine, "compareItem", { text, matchWorn: options.matchWorn }),
    });
  }

  /** The same at once, or null when PoB's fast calculator is not sure to be right for this item. */
  compareQuick(text: string, options: { matchWorn?: boolean; later?: boolean } = {}): Promise<CompareResult | null> {
    return this.#enqueue({ later: options.later ?? false, build: this.#buildNumber, run: (engine) => this.#call(engine, "compareItem", { text, matchWorn: options.matchWorn, quick: true }) });
  }

  /** What every line of the old and the new item does in this slot, or null when that is not sure to be right. About 10 ms for each line. */
  explain(text: string, slot: string, options: { later?: boolean } = {}): Promise<Explained | null> {
    return this.#enqueue({ later: options.later ?? false, build: this.#buildNumber, run: (engine) => this.#call(engine, "explainItem", { text, slot }) });
  }

  skillDps(): Promise<SkillDps[]> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "skillDps") });
  }

  /** The gear in use and these items, in every slot they fit. The other craft methods take the id of
   * one of these targets. All of them wait for requests of the player. */
  craftTargets(shelf: ShelfText[]): Promise<CraftTarget[]> {
    return this.#later(async (engine) => {
      const targets = await this.#call<CraftTarget[]>(engine, "craftTargets", { shelf });
      this.#shelf = shelf;
      return targets;
    });
  }

  /** Items without modifiers that the character could wear, for every slot. These are targets too. */
  craftBases(): Promise<BaseTarget[]> {
    return this.#later((engine) => this.#call(engine, "craftBases"));
  }

  /** The kinds of modifiers that can still appear. anySide: also after one has been removed. */
  craftPool(target: string, options: { anySide?: boolean } = {}): Promise<PoolEntry[]> {
    return this.#later((engine) => this.#call(engine, "craftPool", { target, ...options }));
  }

  /** What each essence puts on the item, by the name of the essence. */
  craftEssences(target: string): Promise<Record<string, EssenceMod>> {
    return this.#later((engine) => this.#call(engine, "craftEssences", { target }));
  }

  /** What fits in a socket of the item. */
  craftRunes(target: string): Promise<string[]> {
    return this.#later((engine) => this.#call(engine, "craftRunes", { target }));
  }

  /** About 10 ms for each trial, or 300 ms with `exact`: then the item is really worn. */
  tryCrafts(trials: Trial[], { exact, later = true }: { exact?: boolean; later?: boolean } = {}): Promise<TrialResult[]> {
    return this.#enqueue({ later, build: this.#buildNumber, run: (engine) => this.#call(engine, "tryCrafts", { trials, exact }) });
  }

  /** Everything that is on the gear in use, and in the other weapon set. */
  gearDetails(): Promise<GearDetail[]> {
    return this.#later((engine) => this.#call(engine, "gearDetails"));
  }

  /** Looks in PoB's data. Fails with `bad_query`, and says what it can be. */
  searchData(query: DataQuery): Promise<DataAnswer> {
    return this.#enqueue({ later: true, run: (engine) => this.#call(engine, "searchData", query) });
  }

  /** The build file with these changes. The build that is open stays as it is. Fails with `bad_change`. */
  editBuild(changes: BuildChange[]): Promise<string> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "editBuild", { changes }) });
  }

  /** What there is to change by hand. */
  describeBuild(): Promise<BuildParts> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "describeBuild") });
  }

  /** Skill gems with these words in their name, or supports for the skill at `group`. */
  findGems(query: string, group?: number): Promise<{ gems: FoundGem[]; more: number }> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "findGems", { query, group }) });
  }

  startOptions(): Promise<StartOptions> {
    return this.#enqueue({ later: false, run: (engine) => this.#call(engine, "startOptions") });
  }

  /** The build file of a character with nothing yet. */
  newBuild(params: { className: string; level: number; act: number }): Promise<string> {
    return this.#enqueue({ later: false, run: (engine) => this.#call(engine, "newBuild", params) });
  }

  /** What is in another build. The one that is open stays open. */
  inspect(xml: string, skill?: SkillChoice, enemy?: Build["enemy"]): Promise<Inspected> {
    return this.#enqueue({ later: false, run: (engine) => this.#call(engine, "inspectBuild", { xml, skill, enemy }) });
  }

  /** The character at these levels, one after the other. nodes: the passives that are new since the stop before. isNow: without any change.
   * About 0.3 seconds for each. */
  future(stops: { level: number; nodes: number[]; isNow?: boolean }[]): Promise<FutureStop[]> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "future", { stops }) });
  }

  /** The character without what is worn in each of these slots, one at a time. About 0.3 seconds for each. */
  emptySlots(slots: string[]): Promise<EmptySlot[]> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "emptySlots", { slots }) });
  }

  /** The open build with these parts of another one, each mix calculated as a build of its own. skill: the one of the other build that counts.
   * About 0.3 seconds for each, and 1.5 more the first time for a build. */
  blend(xml: string, skill: SkillChoice | undefined, mixes: Part[][]): Promise<(Blend | { error: string })[]> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "blendBuilds", { xml, skill, mixes }) });
  }

  /** The open build as a file for the build planner in the game. steps: passives that are still to come, with what the player reads at them. Fails with `no_planner` when this PoB cannot do that. */
  async plannerFile(name: string, steps?: { text: string; nodes: number[] }[]): Promise<string> {
    const { text } = await this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "plannerFile", { name, steps }) });
    return text;
  }

  /** Passives with these words in their name or in what they do, the closest first. */
  findPassives(query: string): Promise<{ passives: FoundPassive[]; more: number }> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "findPassives", { query }) });
  }

  /** What the trade site needs to know to search for this slot. Fails with `bad_slot`. */
  tradeSlot(slot: string): Promise<TradeSlot> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "tradeSlot", { slot }) });
  }

  /** The passives that are close, and the support gems that fit the main skill. */
  levelUp(): Promise<LevelUp> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "levelUp") });
  }

  /** Every passive with its place, and those that the character has. */
  passiveTree(): Promise<PassiveTree> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "passiveTree") });
  }

  /** About 5 ms for each trial, and 20 ms for a character with much on it. later: lets the requests of the player go first. */
  tryLevelUp(trials: LevelUpTrial[], { later = false } = {}): Promise<(LevelUpNumbers | { error: string })[]> {
    return this.#enqueue({ later, build: this.#buildNumber, run: (engine) => this.#call(engine, "tryLevelUp", { trials }) });
  }

  /** What the next act will be like. null: there is none. Takes about 1.5 seconds. */
  outlook(): Promise<Outlook | null> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "outlook") });
  }

  /** What the item filter of the game has to know about the character. */
  lootFilter(): Promise<FilterGear> {
    return this.#enqueue({ later: false, build: this.#buildNumber, run: (engine) => this.#call(engine, "lootFilter") });
  }

  /** The names of all runes and essences that PoB knows. */
  craftNames(): Promise<{ runes: string[]; essences: string[] }> {
    return this.#enqueue({ later: false, run: (engine) => this.#call(engine, "craftNames") });
  }

  async close(): Promise<void> {
    this.#isClosed = true;
    clearTimeout(this.#idleTimer);
    for (const job of this.#queue.splice(0)) job.reject(closed());
    await this.#engine?.stop();
    this.#engine = null;
  }

  #later<T>(run: (engine: PobEngine) => Promise<T>): Promise<T> {
    return this.#enqueue({ later: true, build: this.#buildNumber, run });
  }

  #call<T>(engine: PobEngine, method: string, params?: object): Promise<T> {
    return engine.call<T>(method, params, this.#options.timeoutMs);
  }

  #enqueue(job: Omit<Job, "resolve" | "reject">): Promise<any> {
    if (this.#isClosed) return Promise.reject(closed());
    return new Promise((resolve, reject) => {
      this.#queue.push({ ...job, resolve, reject });
      void this.#work();
    });
  }

  async #work(): Promise<void> {
    if (this.#isWorking) return;
    this.#isWorking = true;
    clearTimeout(this.#idleTimer);
    let wasLater = true;
    while (this.#queue.length > 0) {
      let next = this.#queue.findIndex((job) => !job.later);
      if (next < 0 && !wasLater) {
        // Who works something out for the player asks for one part after the other. The next part may only now be on its way.
        await new Promise((resolve) => setImmediate(resolve));
        next = this.#queue.findIndex((job) => !job.later);
      }
      next = Math.max(0, next);
      if (this.#queue.length === 0) break; // Closed meanwhile.
      const [job] = this.#queue.splice(next, 1);
      wasLater = job.later;
      try {
        const result = await this.#run(job);
        if (job.build !== undefined && job.build !== this.#buildNumber) throw superseded();
        job.resolve(result);
      } catch (error) {
        job.reject(error);
      }
    }
    this.#isWorking = false;
    if (!this.#isClosed) this.#idleTimer = setTimeout(() => void this.#collect(), this.#options.idleMs);
  }

  /** Tries once more in a new engine when the engine stops: that can have another cause than this request. */
  async #run(job: Job): Promise<unknown> {
    if (job.pobDir !== undefined) {
      await this.#engine?.stop();
      this.#engine = null;
      this.#pobDir = job.pobDir;
    }
    try {
      return await job.run(await this.#ready());
    } catch (error) {
      if (!isStopped(error) || this.#isClosed) throw error;
      this.#lose(error);
    }
    try {
      return await job.run(await this.#ready());
    } catch (error) {
      if (isStopped(error)) this.#lose(error);
      throw error;
    }
  }

  #lose(error: unknown): void {
    this.#options.log(String(error).includes("no answer to") ? "timeout" : "stopped");
    this.#engine = null;
  }

  async #ready(): Promise<PobEngine> {
    if (this.#engine) return this.#engine;
    const { host, script, timeoutMs, log } = this.#options;
    log("start");
    const engine = await PobEngine.start({ host, script, pobDir: this.#pobDir, timeoutMs: Math.max(timeoutMs, START_TIMEOUT) });
    if (this.#isClosed) {
      await engine.stop(); // close() did not know about this one yet.
      throw closed();
    }
    if (this.#build) await this.#call(engine, "loadBuild", this.#build);
    if (this.#shelf.length > 0) await this.#call(engine, "craftTargets", { shelf: this.#shelf });
    this.#engine = engine;
    return engine;
  }

  async #collect(): Promise<void> {
    if (this.#isWorking || !this.#engine) return;
    this.#options.log("collect");
    // Not through the queue, so that it does not count as work and start the timer again. The engine
    // answers in order, so a request that comes now only waits for the rest of the clean-up.
    await this.#call(this.#engine, "collect").catch(() => {});
  }
}

/** The first start after Windows has started reads all of PoB from the disk. */
const START_TIMEOUT = 60_000;

const closed = () => new AppError("closed", "the engine service is closed");

const superseded = () => new AppError("superseded", "another build was loaded meanwhile");

const isStopped = (error: unknown) => error instanceof AppError && error.code === "engine_stopped";
