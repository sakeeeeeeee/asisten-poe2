import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";

/** The title of the window of the game. Other programs for the game find it by this too. */
const GAME_WINDOW = "Path of Exile 2";

/** Something was copied in the game, with the middle of its window, or null: in another program. */
export type Copied = { x: number; y: number } | null;
/** Whether the game is there: not at all, behind other windows, or in front of them. */
export type GameState = "closed" | "open" | "front";

type Options = {
  host: string;
  pobDir: string;
  /** engine/lua/watch.lua. */
  script: string;
  onCopy: (from: Copied) => void;
  onGame?: (state: GameState) => void;
  /** It stopped without being asked to. */
  onStop: (message: string) => void;
};

/** Tells when something was copied. What it is stays on the clipboard. */
export class CopyWatcher {
  #process: ChildProcessWithoutNullStreams;
  #isWanted = true;
  #closed: Promise<void>;
  /** Resolves when it watches, or when it is gone. */
  readonly ready: Promise<void>;

  static start(options: Options): CopyWatcher {
    return new CopyWatcher(options);
  }

  private constructor({ host, pobDir, script, onCopy, onGame, onStop }: Options) {
    this.#process = spawn(host, [pobDir, script, GAME_WINDOW], { windowsHide: true });
    let log = "";
    this.#process.stderr.setEncoding("utf8").on("data", (chunk: string) => (log = (log + chunk).slice(-2000)));
    this.#process.stdin.on("error", () => {});
    this.#process.on("error", (error) => (log += error.message));
    this.#closed = new Promise((resolve) => {
      this.#process.on("close", (code, signal) => {
        if (this.#isWanted) onStop(`${signal ?? `code ${code}`} ${log}`.trim());
        this.#isWanted = false;
        resolve();
      });
    });
    const isReady = new Promise<void>((resolve) => {
      createInterface({ input: this.#process.stdout }).on("line", (line) => {
        if (line === "ready") resolve();
        const [, x, y] = /^game (-?\d+) (-?\d+)$/.exec(line) ?? [];
        // After it was stopped, nothing more is read.
        if (this.#isWanted && (x || line === "other")) onCopy(x ? { x: Number(x), y: Number(y) } : null);
        if (this.#isWanted && (line === "closed" || line === "open" || line === "front")) onGame?.(line);
      });
    });
    this.ready = Promise.race([isReady, this.#closed]);
  }

  async stop(): Promise<void> {
    this.#isWanted = false;
    this.#process.stdin.end();
    const timer = setTimeout(() => this.#process.kill("SIGKILL"), 1000);
    await this.#closed;
    clearTimeout(timer);
  }
}
