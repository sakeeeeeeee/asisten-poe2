// Keeps what the player entered and the history of the characters, in one folder on this computer.
//   state.json, state.bak.json   everything the player entered, and the version before
//   history/<character>.jsonl    one line for every saved version of the character
//   builds/<character>.xml       the last build that could be read, or that the player made here
//   builds/<character>.batal.json   the versions before the last changes, to undo them
//   craft-rules.json             newer rules for currency, when the player imported them
import { appendFile, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { AppError } from "../core/errors.ts";
import type { Snapshot, State, UndoStep } from "../core/types.ts";

const SCHEMA = 1;

const emptyState = (): State =>
  ({ schema: SCHEMA, pobDir: null, activeId: null, characters: [], shelf: [], resources: {} });

export class Store {
  readonly state: State;
  /** What the player should know about reading the data, or null. */
  readonly notice: string | null;
  readonly #dir: string;
  #writing: Promise<void> = Promise.resolve();

  static async open(dir: string): Promise<Store> {
    for (const folder of ["history", "builds"]) await mkdir(join(dir, folder), { recursive: true });

    const current = await readState(dir, "state.json");
    if (current.state) return new Store(dir, current.state, null);
    const backup = await readState(dir, "state.bak.json");
    const notice = !current.isBroken && !backup.isBroken ? null
      : backup.state ? "Data aplikasi rusak, jadi dipakai cadangan dari perubahan sebelumnya. Periksa Rak dan Resource-mu."
      : "Data aplikasi tidak bisa dibaca, jadi mulai dari kosong. File lamanya tetap disimpan di folder data.";
    return new Store(dir, backup.state ?? emptyState(), notice);
  }

  private constructor(dir: string, state: State, notice: string | null) {
    this.#dir = dir;
    this.state = state;
    this.notice = notice;
  }

  /** Changes the state and writes it. Resolves when it is on the disk. */
  update(change: (state: State) => void): Promise<void> {
    change(this.state);
    const text = JSON.stringify(this.state, null, 2);
    // After an earlier write that failed the next one still has to run.
    this.#writing = this.#writing.catch(() => {}).then(async () => {
      const path = (name: string) => join(this.#dir, name);
      await writeFile(path("state.json.baru"), text, { flush: true });
      await rename(path("state.json"), path("state.bak.json")).catch(() => {}); // The first time there is none.
      await rename(path("state.json.baru"), path("state.json"));
    });
    return this.#writing;
  }

  async addSnapshot(characterId: string, snapshot: Snapshot): Promise<void> {
    const [last] = await this.history(characterId);
    if (JSON.stringify(last) === JSON.stringify(snapshot)) return;
    // The line break comes first: the line before may have been cut off.
    await appendFile(this.#historyFile(characterId), `\n${JSON.stringify(snapshot)}`);
  }

  /** The last version first. Of notes about the same version, for example with another skill, the last counts. */
  async history(characterId: string): Promise<Snapshot[]> {
    const text = await readFile(this.#historyFile(characterId), "utf8").catch(() => "");
    const versions = new Map(text.split("\n").flatMap((line) => parse<Snapshot>(line) ?? []).map((s) => [s.savedAt, s]));
    return [...versions.values()].sort((a, b) => b.savedAt - a.savedAt);
  }

  /** Forgets a version that the player has undone. */
  async removeSnapshot(characterId: string, savedAt: number): Promise<void> {
    const left = (await this.history(characterId)).filter((snapshot) => snapshot.savedAt !== savedAt);
    const path = this.#historyFile(characterId);
    await writeFile(`${path}.baru`, left.reverse().map((snapshot) => `\n${JSON.stringify(snapshot)}`).join(""));
    await rename(`${path}.baru`, path);
  }

  async saveXml(characterId: string, xml: string): Promise<void> {
    await writeFile(join(this.#dir, "builds", `${characterId}.xml`), xml);
  }

  /** The last change at the end. */
  async loadUndo(characterId: string): Promise<UndoStep[]> {
    const steps = parse<UndoStep[]>(await readFile(this.#undoFile(characterId), "utf8").catch(() => ""));
    return Array.isArray(steps) ? steps : [];
  }

  async saveUndo(characterId: string, steps: UndoStep[]): Promise<void> {
    const path = this.#undoFile(characterId);
    if (steps.length === 0) return rm(path, { force: true });
    await writeFile(`${path}.baru`, JSON.stringify(steps));
    await rename(`${path}.baru`, path);
  }

  /** After the player has removed a character. */
  async forget(characterId: string): Promise<void> {
    await Promise.all([this.#historyFile(characterId), join(this.#dir, "builds", `${characterId}.xml`), this.#undoFile(characterId)].map((path) => rm(path, { force: true })));
  }

  loadXml(characterId: string): Promise<string | null> {
    return readFile(join(this.#dir, "builds", `${characterId}.xml`), "utf8").catch(() => null);
  }

  /** The rules for currency that the player imported. */
  loadRules(): Promise<string | null> {
    return readFile(join(this.#dir, "craft-rules.json"), "utf8").catch(() => null);
  }

  async saveRules(json: string): Promise<void> {
    await writeFile(join(this.#dir, "craft-rules.json"), json);
  }

  #undoFile(characterId: string): string {
    return join(this.#dir, "builds", `${characterId}.batal.json`);
  }

  #historyFile(characterId: string): string {
    return join(this.#dir, "history", `${characterId}.jsonl`);
  }
}

function parse<T>(text: string): T | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Puts a file that cannot be read aside, so that the next write does not destroy it. */
async function readState(dir: string, name: string): Promise<{ state: State | null; isBroken: boolean }> {
  const text = await readFile(join(dir, name), "utf8").catch(() => null);
  if (text === null) return { state: null, isBroken: false };
  const state = parse<State>(text);
  if (state && state.schema > SCHEMA) throw new AppError("newer_state", `${name} has schema ${state.schema}`);
  if (state && Array.isArray(state.characters) && Array.isArray(state.shelf) && state.resources) return { state, isBroken: false };
  for (let n = 1; ; n++) {
    const aside = join(dir, `state.rusak-${n}.json`);
    if (await readFile(aside).then(() => true, () => false)) continue;
    await rename(join(dir, name), aside);
    return { state: null, isBroken: true };
  }
}
