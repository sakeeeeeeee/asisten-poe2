// The whole app without its window: finds PoB and the character, follows changes, judges items and
// keeps the shelf. The screens show `view` and call the methods.
import { randomUUID } from "node:crypto";
import { basename, join } from "node:path";
import { ClaudeReader } from "./claude/answers.ts";
import { ClaudeServer } from "./claude/pipe.ts";
import { TOOLS } from "./claude/tools.ts";
import { AppError } from "./core/errors.ts";
import { listOwned, notAdvised, spend } from "./core/craft.ts";
import { bundledRules, type CraftRules, isOutdated, isPatch, newestRules, parseRules } from "./core/craft-rules.ts";
import { FOCUS_OF, follow, planOne } from "./core/build-plan.ts";
import { planLevelUp, uncutName } from "./core/levelup.ts";
import { writeFilter } from "./core/loot-filter.ts";
import { planTrade, type TradeSearch, tradeUrl } from "./core/trade.ts";
import { formatDate, messageFor } from "./core/messages.ts";
import { encodeBuildCode, readBuildText } from "./core/build-code.ts";
import { compareBuilds } from "./core/build-diff.ts";
import { listPlayers, progressOf } from "./core/game-log.ts";
import type { Health } from "./core/health.ts";
import { isGear, isUnidentified, itemName, looksLikeItem } from "./core/item-text.ts";
import type {
  Answer, BuildChange, BuildFile, BuildInfo, BuildPlan, CardAnswer, Character, CheckAnswer, CompareResult, CraftChoices, CraftView, DataAnswer, DataQuery, Direction, EnemyChoice, Explained, ExploreAnswer, ExportAnswer, ExportKind, FindAnswer, Focus, GearDetail, GemsAnswer, ImportAnswer, ImportPreview, Inspected, ItemVerdict, LevelUpAnswer, LevelUpPlan, NewCharacter, PartsAnswer, PassiveAnswer, PlanView, PobStatus, Resources, ShelfView,
  LogbookView, OutlookAnswer, PlayersAnswer, DissectAnswer, ForecastAnswer, RearrangeAnswer, SetupStep, SkillChoice, SkillDps, SkillQuestion, Snapshot, StartAnswer, State, ToughSlotsAnswer, TradeAnswer, TradeBudget, TradeChoices, TradeCurrency, TradeView, TreeAnswer, UndoStep, View,
} from "./core/types.ts";
import { CURRENCIES, DIRECTIONS, ENEMY_CHOICES, INFINITE, PLAN_POINTS, SUPPORT_TIERS, TRADE_CURRENCIES, TRADE_TARGETS } from "./core/types.ts";
import thresholds from "./core/thresholds.json" with { type: "json" };
import { bestSlot, judgeItem, needsMatched } from "./core/verdict.ts";
import { Carding } from "./carding.ts";
import { CraftAdvisor, type CraftInput, followPlan } from "./crafts.ts";
import { Dissecting } from "./dissecting.ts";
import { RoutePlanner } from "./planner.ts";
import { downloadBuild, findBuildLink } from "./data/build-links.ts";
import { findGameLog } from "./data/game-log.ts";
import { findBuilds, findPob, readBuild, watchBuild } from "./data/pob-files.ts";
import { Store } from "./data/store.ts";
import { chooseEngine, completeTrees, lacksTree, readPobVersion, removeOldCopies } from "./engine/guard.ts";
import { EngineService } from "./engine/service.ts";
import { Logbook } from "./logbook.ts";

type Options = {
  /** Where the app keeps its data. */
  dataDir: string;
  /** Folders of the player, to look for PoB and the builds. */
  appData: string;
  documents: string;
  /** The folder of this app. */
  programDir: string;
  /** The folder of the PoB that comes with the app, or null when it has none. */
  bundled: string | null;
  host: string;
  script: string;
  /** The example build and ring, to try a new version of PoB with. */
  reference: { xml: string; item: string };
  watch?: { intervalMs: number; stableMs: number };
  /** Where the game can be, to find its log. */
  logs?: { programFiles: string[]; intervalMs?: number; settleMs?: number };
  /** The tests do not use the internet. */
  fetch?: typeof globalThis.fetch;
};

/** The character that the engine has open. */
type Loaded = { id: string; xml: string; info: BuildInfo; savedAt: number; history: Snapshot[]; question: SkillQuestion | null };

/** What the engine said about an item, or why it could not. */
type Evaluation = { result: CompareResult; matched?: CompareResult; explained?: { slot: string; lines: Explained } } | { note: string };

/** A step that the player has done. The app does not know the new item until it is imported or copied again. */
type Done = { itemId: string; resource: string; uses: number; league: string };

type Topic = "data" | "disk" | "pob" | "copy" | "build" | "numbers" | "replaced";

/** A build that the player is looking at. before: the version of the character that it was compared with. */
type Pending = { preview: ImportPreview; xml: string; before: { id: string; xml: string } | null; dissecting: Dissecting | null };

/** How far back the player can go. */
const MOST_UNDO = 10;

const CRAFT_CHOICES: CraftChoices = { share: 25, allowRiskyWorn: false, gamePatch: null };
const SHARES = [10, 25, 50, 100];

const HITS = ["Physical", "Fire", "Cold", "Lightning", "Chaos"] as const;

export class Assistant {
  /** Resolves when the app has looked for PoB and has loaded the character. */
  readonly ready: Promise<void>;
  readonly #options: Options & { copiesDir: string };
  readonly #store: Store;
  readonly #service: EngineService;
  readonly #advisor: CraftAdvisor;
  readonly #listeners = new Set<(view: View) => void>();
  #view: View;

  #isReady = false;
  #isClosed = false;
  #busy: string | null = null;
  readonly #notices = new Map<Topic, string>();
  #pob: PobStatus = { kind: "missing" };
  /** The folder of the PoB that the player has installed. */
  #installed: string | null = null;
  /** The PoB that the engine was started for, or null when there is no engine. */
  #engineFor: { installed: string; pobDir: string; dir: string } | null = null;
  #cleaningUp: Promise<void> = Promise.resolve();
  #builds: BuildFile[] = [];
  #craftNames: View["craftNames"] = { runes: [], essences: [] };
  #loaded: Loaded | null = null;
  /** The versions of the loaded character before the last changes. */
  #undo: UndoStep[] = [];
  /** What `wear` did last, to take exactly that back. steps: how many there were with it. */
  #wornNow: { what: string; steps: number } | null = null;
  #stopWatching = () => {};
  #pending: Pending | null = null;
  readonly #evaluations = new Map<string, Evaluation>();
  readonly #claude: ClaudeServer;
  #claudeRead: View["claude"]["lastRead"] = null;
  #claudeProblem: string | null = null;
  /** Switching on and off, one after the other. */
  #claudeWork: Promise<void> = Promise.resolve();
  #rules: CraftRules;
  #done: Done[] = [];
  /** The last plan for buying, because the player opens it right after seeing it. */
  #trade: { info: BuildInfo; key: string; plan: TradeSearch } | null = null;
  #levelUp: { info: BuildInfo; key: string; plan: LevelUpPlan } | null = null;
  #outlook: { info: BuildInfo; answer: OutlookAnswer } | null = null;
  #carding: { info: BuildInfo; maker: Carding } | null = null;
  readonly #planner: RoutePlanner;
  /** Working out the rest of the chosen plan again. */
  #replanning: Promise<void> | null = null;
  readonly #logbook: Logbook;
  /** What the quests gave to the character that is open, as far as the log says. */
  #questPoints: { characterId: string; points: number } | null = null;
  /** The player checked gear that this PoB does not know. */
  #hasUnknown = false;
  /** When something from the log was last written down, since the app was opened. */
  #notedAt: number | null = null;
  /** Writing down what the log says, one after the other. */
  #noting: Promise<void> = Promise.resolve();
  /** The engine is opening another build, so what it says now is not about `#loaded`. */
  #isLoading = false;
  #shelfRun = 0;
  #shelfWork: Promise<void> = Promise.resolve();
  /** Everything that changes the character in the engine, one after the other. */
  #changes: Promise<unknown> = Promise.resolve();

  /** Throws `newer_state` when the data is of a newer version of the app. */
  static async start(options: Options): Promise<Assistant> {
    const store = await Store.open(options.dataDir);
    return new Assistant(options, store, await store.loadRules());
  }

  private constructor(options: Options, store: Store, importedRules: string | null) {
    this.#options = { ...options, copiesDir: join(options.dataDir, "pob") };
    this.#store = store;
    this.#service = new EngineService({ host: options.host, script: options.script });
    this.#advisor = new CraftAdvisor(this.#service, () => this.#emit());
    this.#planner = new RoutePlanner(this.#service);
    this.#rules = newestRules(bundledRules, readRules(importedRules));
    const { programFiles = [], ...timing } = options.logs ?? {};
    this.#logbook = new Logbook({ find: () => findGameLog({ chosen: store.state.gameLog ?? null, programFiles }), onNews: () => void this.#noteProgress(), ...timing });
    this.#claude = new ClaudeServer({
      dataDir: options.dataDir,
      reader: new ClaudeReader(this),
      onRead: (tool) => {
        this.#claudeRead = { tool: TOOLS.find(({ name }) => name === tool)?.title ?? tool, at: Date.now() };
        this.#emit();
      },
    });
    if (store.notice) this.#notices.set("data", store.notice);
    this.#busy = "Memeriksa Path of Building…";
    this.#view = this.#buildView();
    void this.#switchClaude();
    this.ready = this.rescan().then(() => {
      this.#isReady = true;
      this.#emit();
    });
  }

  get view(): View {
    return this.#view;
  }

  /** The folder of the PoB that calculates, or null while there is none. */
  get engineDir(): string | null {
    return this.#engineFor?.dir ?? null;
  }

  /** For Periksa aplikasi. */
  get health(): Pick<Health, "data" | "log" | "claude"> {
    const { logbook, claude } = this.#view.character ? { logbook: this.#view.character.logbook, claude: this.#view.claude } : { logbook: null, claude: this.#view.claude };
    return {
      data: { hasUnknown: this.#hasUnknown },
      log: { isOn: logbook !== null, problem: logbook?.problem ?? null, writtenAt: logbook && this.#logbook.writtenAt, notedAt: this.#notedAt },
      claude: { isAllowed: claude.isAllowed, problem: claude.problem, readAt: claude.lastRead?.at ?? null },
    };
  }

  /** Returns a function that removes the listener. */
  onChange(listener: (view: View) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Resolves when nothing is being calculated in the background. */
  async idle(): Promise<void> {
    let work;
    do {
      work = [this.#changes, this.#shelfWork, this.#cleaningUp, this.#noting];
      await Promise.all(work);
      await this.#replanning;
      await this.#advisor.idle();
    } while (work[0] !== this.#changes || work[1] !== this.#shelfWork || work[2] !== this.#cleaningUp);
  }

  async close(): Promise<void> {
    if (this.#isClosed) return;
    this.#isClosed = true;
    this.#stopWatching();
    this.#logbook.stop();
    await this.#switchClaude();
    this.#advisor.update(null);
    await this.#service.close();
    await this.idle();
    await this.#save(() => {});
  }

  // ---- PoB and characters ------------------------------------------------------

  /** Looks for PoB and builds again. */
  rescan(): Promise<void> {
    return this.#change(async () => {
      const isRestarted = await this.#findEngine();
      this.#builds = this.#pob.kind === "ok"
        ? (await findBuilds({ pobDir: this.#installed, documents: this.#options.documents })).builds
        : [];
      // With old data on the screen the file gets another try.
      if (isRestarted || this.#loaded?.id !== this.#store.state.activeId || this.#notices.has("build")) await this.#loadActive();
    });
  }

  async setPobDir(dir: string): Promise<void> {
    await this.#save((state) => void (state.pobDir = dir));
    await this.rescan();
  }

  /** Adds the character of a build file and makes it the active one. */
  addCharacter(path: string): Promise<Answer> {
    return this.#answer(async () => {
      const known = this.#store.state.characters.find((c) => c.source.kind === "file" && c.source.path === path);
      if (known) return this.#activate(known.id);
      const build = await readBuild(path).catch(() => {
        throw new AppError("bad_build", `cannot read ${path}`);
      });
      await this.#add(basename(path).replace(/\.xml$/i, ""), { kind: "file", path }, build.xml, build.savedAt, build.signature);
    });
  }

  /** Reads a build without changing anything. text: a code, a build file or a link. file: the name of the file that it was in. */
  async previewImport(text: string, file?: string): Promise<ImportAnswer> {
    try {
      if (!this.#engineFor) throw new AppError("no_pob", "there is no engine");
      const link = file === undefined ? findBuildLink(text) : null;
      const xml = readBuildText(link ? await downloadBuild(link.url, this.#options.fetch) : text);
      const from = link ? `link ${link.site}` : file === undefined ? "kode" : `berkas ${file}`;
      let preview: ImportPreview | null = null;
      await this.#change(async () => {
        this.#setBusy("Membaca build…");
        const loaded = this.#loaded;
        const then = await this.#inspect(xml);
        const now = loaded && (await this.#inspect(loaded.xml));
        preview = describeImport(from, now, then);
        // The skill of the character when the build has it too, and otherwise its own.
        const skill = (then.info.skillFound && this.#active()?.skill) || then.info.fileSkill || undefined;
        this.#pending = { preview, xml, before: loaded && { id: loaded.id, xml: loaded.xml }, dissecting: now && new Dissecting(this.#service, xml, skill, now, then) };
      });
      if (!preview) throw new AppError("closed", "the app is closing");
      return { ok: true, preview };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** Finds out a little further where the difference comes from between the character and the build that the player has read about.
   * Until there is a result the screen asks again; without that it stops. */
  async dissect(id: string): Promise<DissectAnswer> {
    try {
      const pending = this.#pending;
      const loaded = this.#loaded;
      if (pending?.preview.id !== id || !pending.dissecting || loaded?.id !== pending.before?.id || loaded?.xml !== pending.before?.xml) throw new AppError("old_preview", "another build was read meanwhile");
      return { ok: true, ...(await pending.dissecting.advance()) };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** With the skill and the enemy of the character that is open, so that the numbers can be compared. */
  async #inspect(xml: string): Promise<Inspected> {
    const { pobDir, dir } = this.#engineFor!;
    await completeTrees(xml, pobDir, dir).catch(() => {});
    if (await lacksTree(xml, dir)) throw new AppError("old_tree", "a passive tree of an older version");
    const { skill, enemy } = this.#active() ?? {};
    return this.#service.inspect(xml, skill ?? undefined, enemy === "pob" ? undefined : enemy).catch((error) => {
      throw new AppError("unreadable_build", String(error));
    });
  }

  /** Takes over the build that the player has read about: as a new character with this name, or with null in the place of
   * the one that is open. That can be undone like any other change. */
  applyImport(id: string, name: string | null): Promise<Answer> {
    return this.#answer(async () => {
      const pending = this.#pending;
      if (pending?.preview.id !== id) throw new AppError("old_preview", "another build was read meanwhile");
      const { preview: { from, title }, xml, before } = pending;
      if (name !== null) {
        const savedAt = Date.now();
        await this.#add(String(name).trim() || title, { kind: "code", savedAt }, xml, savedAt);
      } else {
        await this.#change(async () => {
          const character = this.#active();
          const loaded = this.#loaded;
          if (!character || !loaded || loaded.id !== before?.id || loaded.xml !== before.xml) throw superseded();
          await this.#replace(character, loaded, xml, { what: `Impor dari ${from}`, skill: character.skill });
        });
      }
      this.#pending = null;
    });
  }

  /** For a file about the character, without what Windows does not allow in a name. what: which file it is, or "". */
  fileName(what: string, ending: string): string {
    const name = this.#active()?.name.replace(/[<>:"/\\|?*\x00-\x1f]+/g, " ").trim().replace(/[. ]+$/, "") || "Karakter";
    return `${name}${what && ` ${what}`} level ${this.#loaded?.info.level ?? 1}.${ending}`;
  }

  /** The character as the app knows it now, for PoB or for the game. */
  async exportBuild(kind: ExportKind): Promise<ExportAnswer> {
    try {
      const character = this.#active();
      const loaded = this.#loaded;
      if (!character || !loaded) throw new AppError("no_build", "no character is loaded");
      const plan = this.#planView(character, loaded.info);
      const fileName = (ending: string) => this.fileName(kind === "plan" ? "rencana" : "", ending);
      if (kind === "game") return { ok: true, text: await this.#service.plannerFile(character.name), fileName: fileName("build") };
      if (kind === "plan") {
        const steps = plan?.steps.flatMap(({ name, nodes }, i) => (nodes.length > 0 ? [{ text: `Langkah ${i + 1}: ${name}`, nodes }] : [])) ?? [];
        if (steps.length === 0) throw new AppError("no_plan", "there is nothing left of a plan");
        return { ok: true, text: await this.#service.plannerFile(`${character.name} rencana`, steps), fileName: fileName("build") };
      }
      if (kind === "filter") return { ok: true, text: await this.#writeFilter(character), fileName: `Asisten PoE2 ${fileName("filter")}` };
      if (kind === "pob") return { ok: true, text: loaded.xml, fileName: fileName("xml") };
      if (kind === "code") return { ok: true, text: encodeBuildCode(loaded.xml), fileName: fileName("txt") };
      throw new AppError("bad_params", String(kind));
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** The item filter of the game, with what the character needs now on top. */
  async #writeFilter({ focus }: Character): Promise<string> {
    const [gear, levelUp, hints] = await Promise.all([this.#service.lootFilter(), this.#service.levelUp(), this.#advisor.hints(focus)]);
    const gem = levelUp.skill?.gem;
    const level = gem?.levels[0] ?? gem?.next?.level;
    const { className, level: own } = this.#loaded!.info;
    return writeFilter(gear, { slots: hints.map(({ slot }) => slot), gem: gem && level ? { base: uncutName(gem), level } : null, title: `${className} level ${own}` });
  }

  /** What a new character can be. */
  async startOptions(): Promise<StartAnswer> {
    try {
      if (!this.#engineFor) throw new AppError("no_pob", "there is no engine");
      return { ok: true, options: await this.#service.startOptions() };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** Makes a character with only a class and a level, which the player fills in here. */
  createCharacter({ name, className, level, act }: NewCharacter): Promise<Answer> {
    return this.#answer(async () => {
      if (!this.#engineFor) throw new AppError("no_pob", "there is no engine");
      const xml = await this.#service.newBuild({ className, level, act });
      const savedAt = Date.now();
      await this.#add(name.trim() || className, { kind: "code", savedAt }, xml, savedAt, undefined, true);
    });
  }

  activate(id: string): Promise<Answer> {
    return this.#answer(() => this.#activate(id));
  }

  /** Forgets the character and its shelf. The build in PoB stays. */
  async removeCharacter(id: string): Promise<void> {
    await this.#save((state) => {
      state.characters = state.characters.filter((c) => c.id !== id);
      state.shelf = state.shelf.filter((item) => item.characterId !== id);
      if (state.activeId === id) state.activeId = state.characters[0]?.id ?? null;
    });
    await this.#change(async () => {
      if (this.#loaded?.id !== this.#store.state.activeId) await this.#loadActive();
      await this.#store.forget(id).catch(() => {}); // Nothing reads those files any more.
    });
  }

  /** The damage of every skill, to choose the main one from. */
  skillDps(): Promise<SkillDps[]> {
    return this.#service.skillDps();
  }

  confirmSkill(skill: SkillChoice): Promise<Answer> {
    return this.#answer(() => this.#change(async () => {
      const character = this.#active();
      if (!character || !this.#loaded) throw new AppError("no_build", "no character is loaded");
      const { xml, savedAt, info: { fileSkill } } = this.#loaded;
      await this.#load(character, xml, savedAt, { skill, fileSkill });
      await this.#save(() => {});
    }));
  }

  /** Against whom the numbers are. */
  setEnemy(enemy: EnemyChoice): Promise<Answer> {
    return this.#answer(() => this.#change(async () => {
      const character = this.#active();
      if (!character || !this.#loaded) throw new AppError("no_build", "no character is loaded");
      if (!ENEMY_CHOICES.includes(enemy)) throw new AppError("bad_params", String(enemy));
      if ((character.enemy ?? "pob") !== enemy) await this.#load(character, this.#loaded.xml, this.#loaded.savedAt, { enemy });
      await this.#save(() => void (character.enemy = enemy));
    }));
  }

  /** Brings what the player did in the game into the character. what: the change, for the player to recognize it.
   * shelfId: the item of the shelf that is worn now. */
  edit(changes: BuildChange[], what: string, shelfId?: string): Promise<Answer> {
    return this.#answer(() => this.#change(() => this.#editNow(changes, what, shelfId)));
  }

  /** The player put it on in the game. Takes it from the shelf when it was there. */
  async wear(text: string, slot: string): Promise<Answer> {
    const what = `${itemName(text)} dipakai di ${slot}`;
    const answer = await this.edit([{ wear: text, place: slot }], what, this.#store.state.shelf.find((item) => item.text === text && item.characterId === this.#loaded?.id)?.id);
    if (answer.ok) this.#wornNow = { what, steps: this.#undo.length };
    return answer;
  }

  /** The player did not put it on after all. Not when something else has changed since: that would be taken back then. */
  unwear(): Promise<Answer> {
    const worn = this.#wornNow;
    const isLast = worn !== null && this.#undo.length === worn.steps && this.#undo.at(-1)?.what === worn.what;
    return isLast ? this.undo() : Promise.resolve({ ok: false, message: messageFor(new AppError("changed_since", "there is a newer change")) });
  }

  /** Only inside a `#change`: nothing else may change the character meanwhile. */
  async #editNow(changes: BuildChange[], what: string, shelfId?: string): Promise<void> {
    const character = this.#active();
    const loaded = this.#loaded;
    if (!character || !loaded) throw new AppError("no_build", "no character is loaded");
    if (this.#setupStep(loaded) !== "done") throw new AppError("no_skill", "the skill is not confirmed");
    const shelfItem = this.#store.state.shelf.find(({ id }) => id === shelfId);
    const xml = await this.#service.editBuild(changes);
    // The first skill of a character becomes its main skill, which only the new file says.
    const isNew = changes.some(({ addSkill }) => addSkill) && isSameSkill(character.skill, loaded.info.fileSkill);
    await this.#replace(character, loaded, xml, { what: what.slice(0, 200), shelfItem }, isNew ? { skill: null } : {}, true);
    await this.#save((state) => void (state.shelf = state.shelf.filter((item) => item !== shelfItem)));
  }

  /** Puts a new version in the place of the loaded one, as a step that the player can take back.
   * step.skill: the main skill to go back to; without it, the one before when this changes it. */
  async #replace(
    character: Character, loaded: Loaded, xml: string, step: Pick<UndoStep, "what" | "shelfItem" | "skill">, choice: Partial<Pick<Character, "skill">> = {}, isOwn = false,
  ): Promise<void> {
    const { skill, editedAt } = character;
    const now = Math.max(Date.now(), loaded.savedAt + 1);
    await this.#load(character, xml, now, { editedAt: now, ...choice }, isOwn);
    const back: UndoStep = { ...step, xml: loaded.xml, savedAt: loaded.savedAt, editedAt };
    if (!isSameSkill(skill, character.skill)) back.skill = skill;
    this.#undo = [...this.#undo, back].slice(-MOST_UNDO);
    this.#notices.delete("replaced");
    await this.#write(() => this.#store.saveUndo(character.id, this.#undo));
    await this.#save(() => {});
  }

  /** Goes back to the character before the last change. */
  undo(): Promise<Answer> {
    return this.#answer(() => this.#change(async () => {
      const character = this.#active();
      const loaded = this.#loaded;
      const step = this.#undo.at(-1);
      if (!character || !loaded || !step) throw new AppError("nothing_to_undo", "there is no change");
      await this.#load(character, step.xml, step.savedAt, { editedAt: step.editedAt, ...(step.skill === undefined ? {} : { skill: step.skill }) }, true);
      this.#undo = this.#undo.slice(0, -1);
      await this.#write(async () => {
        await this.#store.removeSnapshot(character.id, loaded.savedAt);
        await this.#store.saveUndo(character.id, this.#undo);
      });
      this.#loaded!.history = await this.#store.history(character.id);
      await this.#save((state) => void (step.shelfItem && state.shelf.push(step.shelfItem)));
    }));
  }

  // ---- The log of the game -------------------------------------------------------

  /** Who is in the log, for the player to say which one is this character. Only then the log is read for the first time. */
  async findPlayers(): Promise<PlayersAnswer> {
    try {
      const loaded = this.#loaded;
      if (!loaded) throw new AppError("no_build", "no character is loaded");
      if (!(await this.#logbook.open())) throw new AppError("no_game_log", "there is no log");
      const { className, ascendClassName, level } = loaded.info;
      const players = listPlayers(this.#logbook.events, [className, ascendClassName], level);
      if (players.length === 0) throw new AppError("no_players", "nobody gained a level");
      return { ok: true, players };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** From now on the level and the act of the character follow this name in the log. null: not any more. */
  setLogbook(who: string | null): Promise<Answer> {
    return this.#answer(async () => {
      const character = this.#active();
      if (!character || !this.#loaded) throw new AppError("no_build", "no character is loaded");
      if (who !== null && !this.#logbook.events.some((event) => event.kind === "level" && event.who === who)) throw new AppError("bad_params", "not in the log");
      await this.#save(() => {
        if (who === null) delete character.logbook;
        else character.logbook = { who, readTo: 0 };
      });
      this.#followLog();
      await this.#noting;
      this.#emit();
    });
  }

  /** The log that the player pointed at. */
  async setGameLog(path: string): Promise<void> {
    await this.#save((state) => void (state.gameLog = path));
    this.#logbook.forget();
  }

  /** Reads the log only for a character that follows it. */
  #followLog(): void {
    if (!this.#active()?.logbook || this.#isClosed) return this.#logbook.stop();
    this.#logbook.start();
    void this.#noteProgress();
  }

  #noteProgress(): Promise<void> {
    return (this.#noting = this.#noting.then(() => this.#noteNext()).catch(() => {}));
  }

  /** Writes down how far the character is by now, as a change that the player can take back. */
  async #noteNext(): Promise<void> {
    const news = this.#logNews();
    if (!news) return;
    if (this.#logbook.events.length > 0) this.#questPoints = { characterId: news.character.id, points: news.questPoints };
    // A change of the player or an import can still be going on, and what the log says is only new when it is more than that.
    // When it is refused, the next thing in the log or the next change tries it again.
    if (news.changes.length > 0 || news.isRead) await this.#change(async () => {
      const news = this.#logNews();
      if (!news) return;
      if (news.changes.length > 0) {
        await this.#editNow(news.changes, news.what);
        this.#notedAt = Date.now();
      }
      const { character, who, readTo } = news;
      if (character.logbook?.who === who) await this.#save(() => void (character.logbook = { who, readTo }));
    });
    this.#emit();
  }

  /** What the log has for the character that is open and that is not written down yet, or null when it follows no log.
   * isRead: the log goes on, also when nothing in it changes the character. */
  #logNews(): { character: Character; who: string; readTo: number; questPoints: number; changes: BuildChange[]; what: string; isRead: boolean } | null {
    const character = this.#active();
    const loaded = this.#loaded;
    if (!character?.logbook || loaded?.id !== character.id || this.#setupStep(loaded) !== "done") return null;
    const { who, readTo: before } = character.logbook;
    const { level, act, questPoints, readTo } = progressOf(this.#logbook.events, who, before, Date.now() - this.#logbook.settleMs);
    const { info } = loaded;
    const changes: BuildChange[] = [];
    const parts: string[] = [];
    if (level !== null && level > info.level) {
      changes.push({ level });
      parts.push(`naik ke level ${level}`);
    }
    if (act !== null && act > info.act) {
      changes.push({ act });
      parts.push(act === 7 ? "masuk endgame" : `masuk Act ${act}`);
    }
    const what = `${parts.join(" dan ")}, dari game`;
    return { character, who, readTo, questPoints, changes, what: `${what[0].toUpperCase()}${what.slice(1)}`, isRead: readTo !== before };
  }

  /** Passives by name, for what the player took without the advice of the app. */
  async findPassives(query: string): Promise<FindAnswer> {
    try {
      return { ok: true, ...(await this.#forCharacter(() => this.#service.findPassives(String(query).slice(0, 100)))) };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** What the player can change by hand. */
  async describeBuild(): Promise<PartsAnswer> {
    try {
      return { ok: true, parts: await this.#forCharacter(() => this.#service.describeBuild()) };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** Skill gems by name, or supports for the skill at `group`. */
  async findGems(query: string, group?: number): Promise<GemsAnswer> {
    try {
      return { ok: true, ...(await this.#forCharacter(() => this.#service.findGems(String(query).slice(0, 100), group))) };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  async setFocus(focus: Focus): Promise<void> {
    await this.#save(() => void (this.#active() && (this.#active()!.focus = focus)));
    this.#emit();
    // Another focus can make an item lose that did not before, so that its quality and runes matter now.
    this.#evaluateShelf((evaluation) => "result" in evaluation && !evaluation.matched && needsMatched(this.#judge(evaluation)));
  }

  async setLeague(league: string): Promise<void> {
    await this.#save((state) => {
      const character = this.#active();
      if (character) character.league = league.trim();
      state.resources[league.trim()] ??= { currency: {}, items: [] };
    });
    this.#emit();
  }

  /** How many of a currency, an essence or a rune the player has. null: it goes from the list. Only this
   * one, because the screen may not know yet what was changed just before. */
  setCount(league: string, name: string, count: number | null): Promise<Answer> {
    return this.#answer(async () => {
      if (count !== null && !(Number.isInteger(count) && count >= 0)) throw new AppError("bad_resources", "counts must be whole numbers from 0");
      await this.#save((state) => {
        const { currency, items } = (state.resources[league] ??= { currency: {}, items: [] });
        const known = items.find((item) => item.name === name);
        if (isCurrency(name)) {
          if (count === null) delete currency[name];
          else currency[name] = count;
        } else if (count === null) state.resources[league].items = items.filter((item) => item !== known);
        else if (known) known.count = count;
        else items.push({ name, count });
      });
      this.#emit();
    });
  }

  // ---- Items -------------------------------------------------------------------

  /** later: lets the requests of the player go first. */
  async check(text: string, { later = false } = {}): Promise<CheckAnswer> {
    try {
      const evaluation = await this.#explain(text, await this.#evaluate(text, later), later);
      return { ok: true, verdict: this.#judge(evaluation), result: evaluation.result };
    } catch (error) {
      this.#noticeUnknown(error, text);
      return { ok: false, message: messageFor(error) };
    }
  }

  /** The verdict at once, for while `check` works it out in full. null: that is not sure to be right, or the character is changing. */
  async glance(text: string): Promise<CheckAnswer | null> {
    try {
      const loaded = this.#mustCheck(text);
      const compared = await this.#compareQuick(text, false);
      const evaluation = compared && (await this.#explain(text, compared, false));
      if (!evaluation || this.#loaded !== loaded) return null;
      return { ok: true, verdict: this.#judge(evaluation), result: evaluation.result };
    } catch (error) {
      // What has to do with the item itself is final. The rest may work the next time.
      const isAboutItem = error instanceof AppError && ["unknown_base", "not_an_item", "unidentified", "no_build", "no_skill", "no_pob"].includes(error.code);
      if (!isAboutItem) return null;
      this.#noticeUnknown(error, text);
      return { ok: false, message: messageFor(error) };
    }
  }

  /** Gear that this PoB does not know says that the game is newer. */
  #noticeUnknown(error: unknown, text: string): void {
    if (error instanceof AppError && error.code === "unknown_base" && isGear(text)) this.#hasUnknown = true;
  }

  /** Everything that is on the gear. */
  gearDetails(): Promise<GearDetail[]> {
    return this.#service.gearDetails();
  }

  /** Looks in the data of PoB. */
  searchData(query: DataQuery): Promise<DataAnswer> {
    return this.#service.searchData(query);
  }

  /** Puts an item on the shelf, or a new version of it in the place of the old one. */
  shelve(text: string, replaceId?: string): Promise<Answer> {
    return this.#answer(async () => {
      const evaluation = await this.#evaluate(text, false, true);
      const characterId = this.#loaded!.id;
      const old = this.#store.state.shelf.find((item) => item.id === replaceId);
      const id = old?.id ?? randomUUID();
      this.#evaluations.set(id, evaluation);
      await this.#save((state) => {
        this.#done = this.#done.filter((done) => done.itemId !== `shelf:${id}`);
        if (old) Object.assign(old, { text, addedAt: Date.now() });
        else state.shelf.push({ id, characterId, text, addedAt: Date.now() });
      });
      this.#emit();
    });
  }

  async discard(id: string): Promise<void> {
    this.#evaluations.delete(id);
    this.#done = this.#done.filter((done) => done.itemId !== `shelf:${id}`);
    await this.#save((state) => void (state.shelf = state.shelf.filter((item) => item.id !== id)));
    this.#emit();
  }

  // ---- Crafting ----------------------------------------------------------------

  /** Takes what the step costs from the resources. */
  markDone(suggestionId: string): Promise<Answer> {
    return this.#answer(async () => {
      const suggestion = this.#view.craft.suggestions.find(({ id }) => id === suggestionId);
      if (!suggestion) throw new AppError("old_suggestion", suggestionId);
      const { itemId, resource, uses } = suggestion;
      const done: Done = { itemId, resource, uses, league: this.#active()?.league ?? "" };
      this.#done.push(done);
      await this.#spend(done, uses);
    });
  }

  /** Gives back what the last step has cost. */
  async undoDone(): Promise<void> {
    const done = this.#done.pop();
    if (done) await this.#spend(done, -done.uses);
  }

  setCraftOptions(options: Partial<CraftChoices>): Promise<Answer> {
    return this.#answer(async () => {
      const { share, allowRiskyWorn, gamePatch } = options;
      const isGood = (share === undefined || SHARES.includes(share)) && (allowRiskyWorn === undefined || typeof allowRiskyWorn === "boolean")
        && (gamePatch === undefined || gamePatch === null || isPatch(gamePatch));
      if (!isGood) throw new AppError("bad_craft_options", JSON.stringify(options));
      await this.#save((state) => void (state.craft = { ...CRAFT_CHOICES, ...state.craft, ...options }));
      this.#emit();
    });
  }

  /** Uses the rules of this file from now on, if they are not older than those in use. */
  importRules(json: string): Promise<Answer> {
    return this.#answer(async () => {
      const rules = parseRules(json);
      if (newestRules(this.#rules, rules) !== rules) throw new AppError("old_rules", rules.checked);
      this.#rules = rules;
      await this.#write(() => this.#store.saveRules(json));
      this.#emit();
    });
  }

  // ---- Buying ------------------------------------------------------------------

  /** What to search for on the trade site for this slot. */
  async planTrade(choices: TradeChoices): Promise<TradeAnswer> {
    try {
      const { plan, league, cannotOpen } = await this.#planTrade(choices);
      if ("reason" in plan) return { ok: true, plan, league, cannotOpen };
      const { query: _query, ...shown } = plan;
      return { ok: true, plan: shown, league, cannotOpen };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** The address of that search, for the player's browser. Not for the page. */
  async tradeLink(choices: TradeChoices, budget: TradeBudget | null): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
    try {
      if (budget && !(Object.hasOwn(TRADE_CURRENCIES, budget.currency) && Number.isSafeInteger(budget.amount) && budget.amount > 0))
        throw new AppError("bad_budget", JSON.stringify(budget));
      const { plan, league, cannotOpen } = await this.#planTrade(choices);
      if ("reason" in plan) return { ok: false, message: plan.reason };
      if (cannotOpen) return { ok: false, message: cannotOpen };
      return { ok: true, url: tradeUrl(league, plan.query, budget) };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  async #planTrade(choices: TradeChoices): Promise<{ plan: TradeSearch; league: string; cannotOpen: string | null }> {
    const { slot, target, needsSpeed } = choices;
    if (!TRADE_TARGETS.includes(target)) throw new AppError("bad_params", JSON.stringify(choices));
    return this.#forCharacter(async (loaded, { focus, league }) => {
      const { info } = loaded;
      const cannotOpen = info.realm !== null && info.realm !== "PoE2" ? "Karakter ini bukan dari PoE2 di PC, jadi pencariannya tidak bisa dibuka."
        : !league ? "Nama league-mu belum diketahui. Impor lagi karaktermu dari akunmu di PoB, atau isi nama league-nya di Resource." : null;
      const key = JSON.stringify([slot, target, needsSpeed, focus]);
      if (this.#trade?.info !== info || this.#trade.key !== key) {
        const tradeSlot = await this.#service.tradeSlot(slot);
        const plan = await followPlan(planTrade(tradeSlot, tradeSlot.worn, info, { focus, target, needsSpeed }), (trials) => this.#service.tryCrafts(trials, { later: false }));
        this.#checkSame(loaded);
        this.#trade = { info, key, plan };
      }
      return { plan: this.#trade.plan, league, cannotOpen };
    });
  }

  /** Does something with the character that is loaded, and once more with the next one when that comes in between. */
  async #forCharacter<T>(work: (loaded: Loaded, character: Character) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const loaded = this.#loaded;
      const character = this.#active();
      if (!this.#engineFor) throw new AppError("no_pob", "there is no engine");
      if (!loaded || !character) throw new AppError("no_build", "no character is loaded");
      if (this.#setupStep(loaded) !== "done") throw new AppError("no_skill", "the skill is not confirmed");
      try {
        return await work(loaded, character);
      } catch (error) {
        if (!(error instanceof AppError && error.code === "superseded") || attempt === 3) throw error;
      }
      await this.#changes;
    }
  }

  #checkSame(loaded: Loaded): void {
    if (this.#loaded !== loaded) throw new AppError("superseded", "the character has changed");
  }

  // ---- Levelling up ------------------------------------------------------------

  /** Which passives and support gems to take next. tier: up to which support gems, or null for what the character uses already. */
  async planLevelUp(tier: number | null = null): Promise<LevelUpAnswer> {
    try {
      if (tier !== null && !(SUPPORT_TIERS as readonly number[]).includes(tier)) throw new AppError("bad_params", String(tier));
      return await this.#forCharacter(async (loaded, { focus }) => {
        const { info } = loaded;
        const key = JSON.stringify([tier, focus]);
        if (this.#levelUp?.info !== info || this.#levelUp.key !== key) {
          const plan = await followPlan(planLevelUp(await this.#service.levelUp(), focus, tier), (trials) => this.#service.tryLevelUp(trials));
          this.#checkSame(loaded);
          this.#levelUp = { info, key, plan };
        }
        return { ok: true, plan: this.#levelUp.plan };
      });
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** What the next act will be like for the character. */
  async outlook(): Promise<OutlookAnswer> {
    try {
      return await this.#forCharacter(async (loaded) => {
        const { info } = loaded;
        if (this.#outlook?.info !== info) {
          const outlook = await this.#service.outlook();
          this.#checkSame(loaded);
          this.#outlook = { info, answer: { ok: true, outlook } };
        }
        return this.#outlook.answer;
      });
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** Which gear helps the most to survive. What the player asks for goes first, so this can take a while. */
  async toughSlots(): Promise<ToughSlotsAnswer> {
    try {
      return { ok: true, slots: await this.#forCharacter(async () => (await this.#advisor.hints("durability")).slice(0, thresholds.outlook.slots)) };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** What is on the card of the character. What each piece of gear does is worked out bit by bit, so the screen asks again. */
  async card(): Promise<CardAnswer> {
    try {
      return await this.#forCharacter(async (loaded): Promise<CardAnswer> => {
        const { info } = loaded;
        if (this.#carding?.info !== info) this.#carding = { info, maker: new Carding(this.#service, info) };
        const answer = await this.#carding.maker.advance();
        this.#checkSame(loaded);
        return { ok: true, ...answer };
      });
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  // ---- The passive tree and the plan ---------------------------------------------

  async passiveTree(): Promise<TreeAnswer> {
    try {
      return { ok: true, tree: await this.#forCharacter(({ info }) => this.#planner.tree(info)) };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** What is worth taking around the character, and with points also the directions for that many. */
  async exploreTree(points: number | null): Promise<ExploreAnswer> {
    try {
      if (points !== null && !(PLAN_POINTS as readonly number[]).includes(points)) throw new AppError("bad_params", String(points));
      return await this.#forCharacter(async ({ info }): Promise<ExploreAnswer> => {
        const { worth, start } = await this.#planner.around(info);
        const routes = points === null ? null : await this.#planner.routes(info, points);
        return { ok: true, worth, start: start && { dps: start.dps.value, ehp: start.ehp }, routes };
      });
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  async tryPassive(id: number): Promise<PassiveAnswer> {
    try {
      return { ok: true, passive: await this.#forCharacter(({ info }, { plan }) => this.#planner.tryPassive(info, id, new Set(plan?.steps.flatMap(({ nodes }) => nodes)))) };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** Looks a little further for a better place for the points that the character has: until it is done, the screen asks again. Without that
   * it stops. again: goes on from the best that was found. */
  async rearrange(direction: Direction, again: boolean): Promise<RearrangeAnswer> {
    try {
      if (!DIRECTIONS.includes(direction)) throw new AppError("bad_params", String(direction));
      return { ok: true, search: await this.#forCharacter(({ info }) => this.#planner.rearrange(info, direction, again === true, (xml) => this.#inspect(xml))) };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** What the character will be like at the next levels with the gear of now. Until there is a result the screen asks again. */
  async forecast(direction: Direction): Promise<ForecastAnswer> {
    try {
      if (!DIRECTIONS.includes(direction)) throw new AppError("bad_params", String(direction));
      return { ok: true, ...(await this.#forCharacter(({ info }) => this.#planner.forecast(info, direction))) };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** Goes this way for the next points, and judges items for it too. null: no plan any more. */
  choosePlan(direction: Direction | null, points: number): Promise<Answer> {
    return this.#answer(async () => {
      if (direction === null) {
        await this.#save(() => void delete this.#active()?.plan);
        return this.#emit();
      }
      if (!DIRECTIONS.includes(direction) || !(PLAN_POINTS as readonly number[]).includes(points)) throw new AppError("bad_params", `${direction} ${points}`);
      const plan = await this.#forCharacter(async ({ info }, character) => {
        const { start } = await this.#planner.around(info);
        const route = (await this.#planner.routes(info, points)).find((one) => one.direction === direction);
        if (!route || !start) throw new AppError("no_route", `no route for ${direction}`);
        return { character, plan: { direction, points, had: info.passives, start: { dps: start.dps.value, ehp: start.ehp }, steps: route.steps, basis: basisOf(character, info) } };
      });
      await this.#save(() => void (plan.character.plan = plan.plan));
      await this.setFocus(FOCUS_OF[direction]);
    });
  }

  /** After a change of the character: the plan stays while the player follows it, and otherwise its rest is worked out again. */
  #adjustPlan(character: Character, loaded: Loaded): void {
    const { plan } = character;
    if (!plan || this.#setupStep(loaded) !== "done") return;
    if (follow(plan, loaded.info.passives).isFollowing && plan.basis === basisOf(character, loaded.info)) return;
    // When this fails, the character has changed again, which starts it anew, or the engine stopped: then it is tried at the next change.
    const work: Promise<void> = this.#replan(character, loaded, plan).catch(() => {}).then(() => {
      if (this.#replanning !== work) return;
      this.#replanning = null;
      this.#emit();
    });
    this.#replanning = work;
  }

  /** The same direction, for the points that are left. Without any left the plan is over. */
  async #replan(character: Character, loaded: Loaded, plan: BuildPlan): Promise<void> {
    const { info } = loaded;
    const points = plan.had.length + plan.points - info.passives.length;
    let next: BuildPlan | undefined;
    if (points > 0) {
      const [tree, around] = [await this.#planner.tree(info), await this.#planner.around(info)];
      const route = await followPlan(planOne(tree, around, plan.direction, points), (trials) => this.#service.tryLevelUp(trials, { later: true }));
      if (route && around.start) next = { ...plan, points, had: info.passives, start: { dps: around.start.dps.value, ehp: around.start.ehp }, steps: route.steps, basis: basisOf(character, info) };
    }
    if (this.#loaded !== loaded || character.plan !== plan) return;
    await this.#save(() => {
      if (next) character.plan = next;
      else delete character.plan;
    });
  }

  #planView({ plan }: Character, { passives }: BuildInfo): PlanView | null {
    if (!plan) return null;
    const { direction, points, start } = plan;
    const [now, count] = [new Set(passives), (steps: { nodes: number[] }[]) => steps.reduce((sum, { nodes }) => sum + nodes.length, 0)];
    const steps = plan.steps.map((step) => ({ ...step, nodes: step.nodes.filter((id) => !now.has(id)) })).map((step) => ({ ...step, isDone: step.nodes.length === 0 }));
    const { dps, ehp } = plan.steps.at(-1) ?? start;
    return { direction, points, start, steps, taken: count(plan.steps) - count(steps), end: { dps, ehp }, isUpdating: this.#replanning !== null };
  }

  #tradeView(loaded: Loaded | null, resources: Resources): TradeView {
    const { share } = this.#craftChoices();
    const { hint, isBusy } = this.#advisor.result;
    const slots = (loaded?.info.slots ?? []).map((slot) => {
      const worn = loaded!.info.gear.find((item) => item.slot === slot);
      return { slot, worn: worn?.name ?? null, rarity: worn?.rarity ?? "" };
    });
    return {
      slots, share,
      suggestedSlot: slots.find(({ slot }) => slot === hint?.slot)?.slot ?? (isBusy ? null : (slots[0]?.slot ?? null)),
      hasMovementSpeed: loaded?.info.hasMovementSpeed ?? false,
      budgets: (Object.keys(TRADE_CURRENCIES) as TradeCurrency[]).flatMap((currency) => {
        const owned = resources.currency[TRADE_CURRENCIES[currency]] ?? 0;
        return owned > 0 ? [{ currency, owned, amount: Math.max(1, Math.floor((owned * share) / 100)) }] : [];
      }),
    };
  }

  // ---- Claude ------------------------------------------------------------------

  /** Lets the Claude app on this computer read what is here, or no longer. */
  setClaudeAccess(isAllowed: boolean): Promise<Answer> {
    return this.#answer(async () => {
      await this.#save((state) => void (state.claude = { isAllowed: isAllowed === true }));
      await this.#switchClaude();
      this.#emit();
      if (this.#claudeProblem) throw new AppError("refused", this.#claudeProblem);
    });
  }

  // ---- Inside ------------------------------------------------------------------

  /** Makes the pipe to Claude like the player wants it. */
  #switchClaude(): Promise<void> {
    this.#claudeWork = this.#claudeWork.then(async () => {
      this.#claudeProblem = null;
      if (!this.#isClosed && this.#store.state.claude?.isAllowed)
        await this.#claude.start().catch(() => (this.#claudeProblem = "Claude belum bisa membaca aplikasi ini, karena folder datanya tidak bisa ditulis. Kosongkan ruang di disk, lalu matikan dan nyalakan lagi izinnya."));
      else {
        await this.#claude.stop();
        await ClaudeServer.clean(this.#options.dataDir).catch(() => {});
      }
    });
    return this.#claudeWork;
  }

  async #spend({ league, resource }: Done, amount: number): Promise<void> {
    await this.#save((state) => {
      if (state.resources[league]) state.resources[league] = spend(state.resources[league], resource, amount);
    });
    this.#emit();
  }

  #craftChoices(): CraftChoices & { gamePatch: string } {
    const choices = { ...CRAFT_CHOICES, ...this.#store.state.craft };
    return { ...choices, gamePatch: choices.gamePatch ?? this.#rules.patch };
  }

  /** What the advice is for, or null when there is nothing to give advice about. */
  #craftInput(): CraftInput {
    const { state } = this.#store;
    const character = this.#active();
    const loaded = this.#loaded;
    if (!character || loaded?.id !== character.id || this.#setupStep(loaded) !== "done") return null;
    const { share, allowRiskyWorn, gamePatch } = this.#craftChoices();
    return {
      build: loaded.info,
      shelf: state.shelf.filter((item) => item.characterId === loaded.id).map(({ id, text }) => ({ id, text })),
      skip: this.#done.map((done) => done.itemId),
      resources: state.resources[character.league] ?? { currency: {}, items: [] },
      rules: this.#rules,
      options: { focus: character.focus, share, allowRiskyWorn, isOutdated: isOutdated(this.#rules, gamePatch) },
    };
  }

  #craftView(resources: Resources): CraftView {
    const { isBusy, ...result } = this.#advisor.result;
    const owned = listOwned(resources);
    const choices = this.#craftChoices();
    const done = this.#done.at(-1);
    return {
      status: owned.length === 0 ? "empty" : isBusy ? "busy" : "ready",
      owned: Object.fromEntries(owned.map(({ name, count }) => [name, count])),
      ...result,
      notAdvised: notAdvised(resources, this.#rules),
      done: done ? {
        what: `${done.uses} ${done.resource} dikurangi dari catatanmu.${done.uses > 1 ? " Kalau yang terpakai lebih sedikit, ubah jumlahnya di atas." : ""}`,
        next: done.itemId.startsWith("shelf:")
          ? "Sekarang salin lagi item itu dari game, lalu pakai Ganti versi di Rak, supaya dinilai ulang."
          : "Sekarang impor lagi karaktermu di PoB lalu Save, supaya saran berikutnya memakai gear yang baru.",
      } : null,
      rules: {
        patch: this.#rules.patch, checked: this.#rules.checked, isOutdated: isOutdated(this.#rules, choices.gamePatch),
        sources: this.#rules.rules.map(({ resource, text, source }) => ({ resource, text, url: source })),
      },
      ...choices,
    };
  }

  #active(): Character | null {
    return this.#store.state.characters.find((c) => c.id === this.#store.state.activeId) ?? null;
  }

  /** Changes what the app keeps. */
  #save(change: (state: State) => void): Promise<void> {
    return this.#write(() => this.#store.update(change));
  }

  /** When the disk is full the app goes on with what it has in memory, and tells the player. */
  async #write(work: () => Promise<void>): Promise<void> {
    try {
      await work();
      this.#notices.delete("disk");
    } catch {
      this.#notices.set("disk", "Perubahan terakhir tidak bisa disimpan, mungkin karena disk penuh. Kosongkan ruang di disk sebelum menutup aplikasi ini.");
    }
  }

  async #answer(work: () => Promise<void>): Promise<Answer> {
    try {
      await work();
      return { ok: true };
    } catch (error) {
      return { ok: false, message: messageFor(error) };
    }
  }

  /** Runs after the changes that were asked for before, and shows the result. */
  #change(work: () => Promise<void>): Promise<void> {
    const done = this.#changes.then(async () => {
      if (this.#isClosed) return;
      try {
        await work();
      } catch (error) {
        if (!this.#isClosed) throw error;
      } finally {
        this.#setBusy(null);
      }
    });
    this.#changes = done.catch(() => {});
    return done;
  }

  /** Finds PoB and starts the engine if this is another PoB than before. Returns whether it did. */
  async #findEngine(): Promise<boolean> {
    const { appData, programDir, bundled, copiesDir, host, script, reference } = this.#options;
    const found = await findPob({ chosen: this.#store.state.pobDir, appData, programDir });
    this.#installed = found.kind === "ok" ? found.dir : null;
    const own = bundled && (await readPobVersion(bundled));
    if (!this.#installed && !own) {
      this.#pob = found;
      return false;
    }
    const installed = found.kind === "ok" ? `${found.dir}|${found.version}` : "";
    // While an older version is in use, the installed one gets another chance every time.
    if (this.#engineFor?.installed === installed && !this.#notices.has("pob")) return false;

    this.#pob = found.kind === "ok" ? found : { kind: "ok", dir: bundled!, version: own!, isBundled: true };
    this.#setBusy("Menyalakan mesin hitung…");
    try {
      const choice = await chooseEngine({
        bundled, installed: this.#installed, copiesDir, host, script, reference,
        onNew: () => this.#setBusy("Menyiapkan hitungan dari PoB, sekitar 10 detik. Ini hanya sekali untuk setiap versi PoB."),
      });
      const isSame = this.#engineFor?.dir === choice.dir && (choice.fallback !== null || choice.isBundled);
      if (!isSame) await this.#service.open(choice.dir);
      this.#engineFor = { installed, pobDir: this.#installed ?? choice.dir, dir: choice.dir };
      if (choice.isBundled) this.#pob = { kind: "ok", dir: choice.dir, version: choice.version, isBundled: true };
      if (choice.fallback)
        this.#notices.set("pob", `PoB ${choice.fallback.failedVersion} belum bisa dipakai aplikasi ini, jadi hitungannya masih memakai PoB ${choice.version}. Datanya mungkin lama.`);
      else this.#notices.delete("pob");
      this.#craftNames = await this.#service.craftNames();
      if (choice.isCopy || choice.isBundled) this.#notices.delete("copy");
      else this.#notices.set("copy", "Salinan PoB tidak bisa dibuat, mungkin karena disk penuh. Aplikasi tetap jalan, tapi tutup dulu aplikasi ini sebelum memperbarui PoB.");
      this.#cleaningUp = removeOldCopies(choice, copiesDir).catch(() => {}); // Then they go next time.
      return !isSame;
    } catch (error) {
      this.#engineFor = null;
      this.#notices.set("pob", messageFor(error instanceof AppError ? error : new AppError("pob_failed", String(error))));
      return false;
    }
  }

  /** isOwn: made in this app, against an enemy of its own level. */
  async #add(name: string, source: Character["source"], xml: string, savedAt: number, signature?: string, isOwn = false): Promise<void> {
    await this.#change(async () => {
      if (!this.#engineFor) throw new AppError("no_pob", "there is no engine");
      const character: Character = { id: randomUUID(), name, source, skill: null, fileSkill: null, focus: "seimbang", league: "", ...(isOwn ? { enemy: "monster" } : {}) };
      const previous = this.#active();
      this.#stopWatching();
      try {
        await this.#load(character, xml, savedAt, {}, isOwn);
      } catch (error) {
        // The engine still has the previous character.
        if (previous) this.#watch(previous, "");
        throw error;
      }
      await this.#save((state) => {
        character.league ||= previous?.league ?? ""; // When the build does not say it.
        state.characters.push(character);
        state.activeId = character.id;
      });
      this.#watch(character, signature ?? "");
    });
  }

  async #activate(id: string): Promise<void> {
    await this.#save((state) => void (state.activeId = id));
    await this.#change(async () => {
      if (this.#loaded?.id !== id) await this.#loadActive();
    });
  }

  /** Loads the active character from its file, or else from the last version that the app has read. */
  async #loadActive(): Promise<void> {
    this.#stopWatching();
    this.#loaded = null;
    this.#notices.delete("build");
    this.#notices.delete("numbers");
    const character = this.#active();
    if (!character || !this.#engineFor) return;

    const { source, editedAt } = character;
    const file = source.kind === "file" ? await readBuild(source.path).catch(() => null) : null;
    // What the player changed here counts until PoB saves something newer.
    if (file && file.savedAt > (editedAt ?? -Infinity)) {
      try {
        await this.#loadImport(character, file.xml, file.savedAt);
        this.#watch(character, file.signature);
        return;
      } catch {
        // The version that the app kept is used below.
      }
    }
    const [last] = await this.#store.history(character.id);
    const savedAt = editedAt ?? (source.kind === "code" ? source.savedAt : (last?.savedAt ?? 0));
    const xml = await this.#store.loadXml(character.id);
    if (xml) await this.#load(character, xml, savedAt).catch(() => {});
    if (source.kind === "file" && !editedAt) this.#reportOldData(file ? "unreadable" : "missing");
    this.#watch(character, file?.signature ?? "missing");
  }

  #watch(character: Character, signature: string): void {
    if (character.source.kind !== "file") return;
    const isActive = () => this.#store.state.activeId === character.id;
    this.#stopWatching = watchBuild(character.source.path, signature, {
      onChange: ({ xml, savedAt }) => void this.#change(async () => {
        if (!isActive()) return;
        // PoB updates itself when the player opens it, which is just before saving.
        await this.#findEngine();
        try {
          await this.#loadImport(character, xml, savedAt);
          this.#notices.delete("build");
        } catch {
          this.#reportOldData("unreadable");
        }
      }).catch(() => {}),
      onMissing: () => void this.#change(async () => {
        if (isActive()) this.#reportOldData("missing");
      }),
    }, this.#options.watch);
  }

  #reportOldData(problem: "missing" | "unreadable"): void {
    const kept = this.#loaded ? `Yang tampil masih data ${formatDate(this.#loaded.savedAt)}.` : "";
    this.#notices.set("build", problem === "missing"
      ? `File build ini tidak ditemukan. ${kept} Simpan lagi karaktermu di PoB dengan nama yang sama, atau pilih build lain.`
      : `File build ini belum bisa dibaca. ${kept} Buka karaktermu di PoB, lalu klik Save lagi.`);
  }

  /** Opens the build in the engine. When that fails, the engine and the app keep the previous one. */
  /** The character as PoB saved it now. It takes the place of what the player changed here. */
  async #loadImport(character: Character, xml: string, savedAt: number): Promise<void> {
    const wasEdited = character.editedAt !== undefined;
    // PoB guesses the act, and what the log said before is replaced too. Not for a version that the app has seen: there the
    // player may have taken a note back.
    const [last] = await this.#store.history(character.id);
    if (character.logbook && savedAt > (last?.savedAt ?? 0)) character.logbook = { ...character.logbook, readTo: 0 };
    await this.#load(character, xml, savedAt, { editedAt: undefined });
    this.#notices.delete("replaced");
    if (!wasEdited) return;
    this.#undo = [];
    this.#notices.set("replaced", `Karaktermu sekarang memakai impor dari PoB, ${formatDate(savedAt)}. Yang kamu catat di aplikasi sebelum itu tidak dipakai lagi.`);
    await this.#write(() => this.#store.saveUndo(character.id, []));
    await this.#save(() => {});
  }

  /** choice: what the player has just chosen. isOwn: the app made this version itself, so that a main skill in the file
   * that differs is no choice of the player. */
  async #load(
    character: Character, xml: string, savedAt: number, choice: Partial<Pick<Character, "skill" | "fileSkill" | "enemy" | "editedAt">> = {}, isOwn = false,
  ): Promise<void> {
    const { skill, enemy } = { ...character, ...choice };
    this.#setBusy("Membaca karakter…");
    if (this.#engineFor) await completeTrees(xml, this.#engineFor.pobDir, this.#engineFor.dir).catch(() => {}); // PoB then refuses the build.
    const undo = this.#loaded?.id === character.id ? this.#undo : await this.#store.loadUndo(character.id);
    this.#isLoading = true;
    const info = await this.#service.load(xml, skill ?? undefined, enemy === "pob" ? undefined : enemy).finally(() => (this.#isLoading = false));
    // Not before the numbers are there: until then the old ones are on the screen, and advice would still be worked out from them.
    Object.assign(character, choice);
    if (isOwn) {
      character.fileSkill = info.fileSkill;
      if (!character.skill || !info.skillFound) character.skill = info.fileSkill;
    }
    this.#undo = undo;
    // When the player takes the main skill out, the file already says which one takes its place.
    const question = askForSkill(character, isOwn ? { ...info, skillFound: true } : info);
    // The new build has the gear that the player changed. What they did to the shelf is still to come.
    if (this.#loaded?.id !== character.id) this.#done = [];
    else if (this.#loaded.xml !== xml) this.#done = this.#done.filter((done) => done.itemId.startsWith("shelf:"));
    // From here on the engine has this build, so the app has to judge with it, whatever happens to the disk.
    const history = this.#loaded?.id === character.id ? this.#loaded.history : []; // The new version is added below.
    const loaded: Loaded = { id: character.id, xml, info, savedAt, history, question };
    this.#loaded = loaded;
    await this.#write(async () => {
      await this.#store.saveXml(character.id, xml);
      // Not before the player has confirmed the skill: the DPS could be of a wrong guess.
      if (question !== "first" && question !== "missing")
        await this.#store.addSnapshot(character.id, {
          savedAt, level: info.level, skill: skillLabel(info), dps: info.dps, stats: info.stats,
          gear: info.gear.map(({ slot, name, runes }) => ({ slot, name, runes })), passivePoints: info.passivePoints, gems: info.gems,
          ...(character.enemy && character.enemy !== "pob" ? { enemy: character.enemy } : {}),
        });
    });
    loaded.history = await this.#store.history(character.id);
    if (!character.league && info.league) await this.#adoptLeague(character, info.league);

    const names = info.mismatches.map((m) => m.stat);
    if (names.length > 0)
      this.#notices.set("numbers", `Hitungan aplikasi berbeda dari yang disimpan PoB: ${names.slice(0, 3).join(", ")}${names.length > 3 ? `, dan ${names.length - 3} lainnya` : ""}. Buka karaktermu di PoB, lalu simpan lagi.`);
    else this.#notices.delete("numbers");

    this.#evaluations.clear();
    this.#evaluateShelf(() => true);
    this.#adjustPlan(character, loaded);
    this.#followLog();
  }

  /** The build says in which league the character is. What the player wrote down before without a league goes along. */
  #adoptLeague(character: Character, league: string): Promise<void> {
    return this.#save((state) => {
      character.league = league;
      const [unnamed, named] = [state.resources[""], state.resources[league]];
      const isEmpty = (resources?: Resources) => !resources || (Object.keys(resources.currency).length === 0 && resources.items.length === 0);
      if (isEmpty(unnamed) || !isEmpty(named)) return;
      state.resources[league] = unnamed;
      delete state.resources[""];
      this.#done = this.#done.map((done) => (done.league === "" ? { ...done, league } : done));
    });
  }

  /** Compares the item, and once more with the quality and runes of the worn one when that can matter. */
  /** The character to check this item with, or an error that says why that is not possible. */
  #mustCheck(text: string): Loaded {
    const loaded = this.#loaded;
    if (!this.#engineFor) throw new AppError("no_pob", "there is no engine");
    if (!loaded) throw new AppError("no_build", "no character is loaded");
    if (loaded.question === "first" || loaded.question === "missing") throw new AppError("no_skill", "the skill is not confirmed");
    if (!looksLikeItem(text)) throw new AppError("not_an_item", "the text is not an item");
    if (isUnidentified(text)) throw new AppError("unidentified", "the item has no mods yet");
    return loaded;
  }

  /** isQuick: with the fast calculator where that is sure to be right. For the shelf, which would keep the engine busy for seconds. */
  async #evaluate(text: string, later: boolean, isQuick = false): Promise<Extract<Evaluation, { result: unknown }>> {
    for (let attempt = 0; ; attempt++) {
      const loaded = this.#mustCheck(text);
      try {
        const quick = isQuick ? await this.#compareQuick(text, later) : null;
        if (quick && this.#loaded === loaded) return quick;
        const result = await this.#service.compare(text, { later });
        const matched = needsMatched(this.#judge({ result })) ? await this.#service.compare(text, { later, matchWorn: true }) : undefined;
        if (this.#loaded === loaded) return { result, matched };
      } catch (error) {
        if (!(error instanceof AppError && error.code === "superseded") || attempt >= 2) throw error;
      }
      // The character changed meanwhile: wait for the new one and start again.
      await this.#changes;
    }
  }

  /** null: the fast calculator is not sure to be right for this item. */
  async #compareQuick(text: string, later: boolean): Promise<{ result: CompareResult; matched?: CompareResult } | null> {
    const result = await this.#service.compareQuick(text, { later });
    if (!result) return null;
    if (!needsMatched(this.#judge({ result }))) return { result };
    const matched = await this.#service.compareQuick(text, { later, matchWorn: true });
    return matched && { result, matched };
  }

  /** Adds which line does what in the best slot. The verdict is still right without that. */
  async #explain(text: string, evaluation: Exclude<Evaluation, { note: string }>, later: boolean): Promise<Exclude<Evaluation, { note: string }>> {
    const slot = bestSlot(this.#judge(evaluation));
    const lines = slot && (await this.#service.explain(text, slot, { later }).catch(() => null));
    return slot && lines ? { ...evaluation, explained: { slot, lines } } : evaluation;
  }

  #judge({ result, matched, explained }: Exclude<Evaluation, { note: string }>): ItemVerdict {
    const { info } = this.#loaded!;
    return judgeItem(result, { focus: this.#active()?.focus ?? "seimbang", level: info.level, skillName: info.mainSkill, matched, explained });
  }

  /** Calculates in the background the items on the shelf that are new or for which `isDue` holds. */
  #evaluateShelf(isDue: (evaluation: Evaluation) => boolean): void {
    const run = ++this.#shelfRun;
    const isCurrent = () => run === this.#shelfRun && !this.#isClosed;
    const previous = this.#shelfWork;
    this.#shelfWork = (async () => {
      await Promise.all([previous, this.#changes]);
      const characterId = this.#loaded?.id;
      for (const { id, text } of this.#store.state.shelf.filter((item) => item.characterId === characterId)) {
        if (!isCurrent()) return;
        const known = this.#evaluations.get(id);
        if (known && !isDue(known)) continue;
        const evaluation = await this.#evaluate(text, true, true).catch((error) => ({ note: messageFor(error) }));
        if (!isCurrent()) return;
        // Not for an item that the player has changed or removed meanwhile.
        if (this.#store.state.shelf.some((item) => item.id === id && item.text === text)) this.#evaluations.set(id, evaluation);
        this.#emit();
      }
    })();
  }

  #setBusy(text: string | null): void {
    this.#busy = text;
    this.#emit();
  }

  #emit(): void {
    if (this.#isClosed) return;
    if (!this.#isLoading) this.#advisor.update(this.#craftInput());
    this.#view = this.#buildView();
    for (const listener of this.#listeners) listener(this.#view);
  }

  #buildView(): View {
    const { state } = this.#store;
    const character = this.#active();
    const loaded = this.#loaded && this.#loaded.id === character?.id ? this.#loaded : null;
    const league = character?.league ?? "";
    const resources = state.resources[league] ?? { currency: {}, items: [] };
    return {
      isReady: this.#isReady,
      setup: this.#setupStep(loaded),
      pob: this.#pob,
      hasPob: this.#installed !== null,
      notices: [...this.#notices.values()],
      busy: this.#busy,
      builds: this.#builds,
      characters: state.characters.map(({ id, name }) => ({ id, name })),
      activeName: character?.name ?? null,
      character: character && loaded && {
        id: character.id, name: character.name, savedAt: loaded.savedAt, info: loaded.info, skill: character.skill, skillLabel: skillLabel(loaded.info),
        weakestHit: weakestHit(loaded.info), enemy: character.enemy ?? "pob",
        isEnemyTooHard: !character.enemy && loaded.info.enemy.level - loaded.info.level >= thresholds.enemy.tooHard, focus: character.focus, league, history: loaded.history, skillQuestion: loaded.question,
        isEdited: character.editedAt !== undefined, undo: this.#undo.at(-1)?.what ?? null,
        plan: this.#planView(character, loaded.info), logbook: this.#logbookView(character, loaded.info),
      },
      shelf: loaded ? state.shelf.filter((item) => item.characterId === loaded.id).map((item) => this.#shelfView(item)) : [],
      leagues: Object.keys(state.resources).filter(Boolean).sort(),
      resources,
      craft: this.#craftView(resources),
      trade: this.#tradeView(loaded, resources),
      claude: { isAllowed: state.claude?.isAllowed ?? false, lastRead: this.#claudeRead, problem: this.#claudeProblem },
      craftNames: this.#craftNames,
    };
  }

  #logbookView({ id, logbook }: Character, { level, spentPoints }: BuildInfo): LogbookView | null {
    if (!logbook) return null;
    const quests = this.#questPoints?.characterId === id ? this.#questPoints.points : null;
    return {
      who: logbook.who, sparePoints: quests === null ? 0 : Math.max(0, level - 1 + quests - spentPoints),
      problem: this.#logbook.isMissing ? "Log game tidak ditemukan lagi, jadi level dan Act belum bisa dicatat sendiri." : null,
    };
  }

  #setupStep(loaded: Loaded | null): SetupStep {
    if (this.#pob.kind !== "ok" || !this.#engineFor) return "pob";
    if (!loaded) return this.#builds.length > 0 ? "character" : "build";
    return loaded.question === "first" || loaded.question === "missing" ? "skill" : "done";
  }

  #shelfView({ id, text }: { id: string; text: string }): ShelfView {
    const evaluation = this.#evaluations.get(id);
    if (!evaluation || "note" in evaluation)
      return { id, itemName: itemName(text), rarity: "", text, verdict: null, note: evaluation?.note ?? null, canDiscard: false };
    const verdict = this.#judge(evaluation);
    return { id, itemName: verdict.itemName, rarity: verdict.rarity, text, verdict, note: null, canDiscard: verdict.slots[0]?.verdict === "LEWATI" };
  }
}

const isCurrency = (name: string): name is (typeof CURRENCIES)[number] => (CURRENCIES as readonly string[]).includes(name);

/** The rules that the player imported before, or null when that file is gone or broken. */
function readRules(json: string | null): CraftRules | null {
  try {
    return json === null ? null : parseRules(json);
  } catch {
    return null;
  }
}

/** What the numbers of a plan depend on, apart from the level and the passives: those change while the player follows it. */
const basisOf = ({ skill, enemy }: Character, { className, ascendClassName, act, gear, gems }: BuildInfo) =>
  JSON.stringify([skill, enemy ?? "pob", className, ascendClassName, act, gear.map(({ slot, name, runes }) => [slot, name, runes]), gems]);

const superseded = () => new AppError("superseded", "the character has changed meanwhile");

const describeClass = ({ className, ascendClassName, level }: BuildInfo) => `${ascendClassName === "None" ? className : ascendClassName} level ${level}`;

function describeImport(from: string, now: Inspected | null, then: Inspected): ImportPreview {
  const number = (name: string, read: (info: BuildInfo) => number | null) => ({ name, now: now && read(now.info), then: read(then.info) });
  return {
    id: randomUUID(), from, title: describeClass(then.info), skill: skillLabel(then.info),
    numbers: [number(then.info.dps.kind === "full" ? "Full DPS" : "DPS", ({ dps }) => dps.value), number("Life", ({ stats }) => stats.Life), number("Energy Shield", ({ stats }) => stats.EnergyShield)],
    changes: now && compareBuilds(now, then), isSameClass: now?.info.className === then.info.className,
    versions: then.versions, version: then.version,
  };
}

const isSameSkill = (a: SkillChoice | null, b: SkillChoice | null) => JSON.stringify(a) === JSON.stringify(b);

function askForSkill(character: Character, info: BuildInfo): SkillQuestion | null {
  // Nothing to choose from: the app then judges without DPS.
  if (info.skills.length === 0) return null;
  if (!character.skill) return "first";
  if (!info.skillFound) return "missing";
  return JSON.stringify(info.fileSkill) === JSON.stringify(character.fileSkill) ? null : "changed-in-pob";
}

function skillLabel(info: BuildInfo): string | null {
  if (info.dps.kind !== "full") return info.mainSkill;
  return `Full DPS (${info.skills.filter((skill) => skill.inFullDps).map((skill) => skill.name).join(", ")})`;
}

function weakestHit({ stats }: BuildInfo) {
  const hit = (type: (typeof HITS)[number]) => Math.min(stats[`${type}MaximumHitTaken`], INFINITE);
  return HITS.reduce((weakest, type) => (hit(type) < hit(weakest) ? type : weakest));
}
