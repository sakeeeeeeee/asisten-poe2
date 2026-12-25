import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const fromRoot = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

export const POBHOST = fromRoot(".dev/bin/pobhost");
export const POB_DIR = fromRoot(".dev/pob-installed");
export const BRIDGE = fromRoot("engine/lua/bridge.lua");

/** Numbers under PoB's own names. What PoB does not calculate is 0, and infinite is 1e308. */
export type Stats = Record<
  | "Life" | "EnergyShield" | "FireResist" | "ColdResist" | "LightningResist" | "ChaosResist"
  | "PhysicalMaximumHitTaken" | "FireMaximumHitTaken" | "ColdMaximumHitTaken"
  | "LightningMaximumHitTaken" | "ChaosMaximumHitTaken" | "CombinedDPS" | "FullDPS",
  number
>;

export type BuildInfo = {
  className: string;
  ascendClassName: string;
  level: number;
  mainSkill: string | null;
  stats: Stats;
  mismatches: { stat: string; saved: number; current: number }[];
};

export type CompareResult = {
  itemName: string;
  quality: number;
  /** One entry for every slot the item fits, with the build's numbers now and with the item in that slot. */
  slots: { slot: string; replaces: string | null; before: Stats; after: Stats }[];
  /** The stat lines that PoB does not fully understand. PoB leaves these out of the numbers. */
  unread: string[];
};

/** An error reply from the engine, or `engine_stopped` when the process is gone. */
export class EngineError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "EngineError";
    this.code = code;
  }
}

type Reply =
  | { id: number | null; ok: true; result: unknown }
  | { id: number | null; ok: false; error: { code: string; message: string } };

type Pending = { resolve: (result: any) => void; reject: (error: Error) => void };

export class PobEngine {
  #process: ChildProcessWithoutNullStreams;
  #closed: Promise<void>;
  #pending = new Map<number, Pending>();
  #nextId = 1;
  #stopped: EngineError | undefined;

  /** Resolves once PoB has started. Rejects with what the engine printed if it could not. */
  static async start(pobDir: string, script = BRIDGE): Promise<PobEngine> {
    const engine = new PobEngine(pobDir, script);
    await engine.call("hello");
    return engine;
  }

  private constructor(pobDir: string, script: string) {
    this.#process = spawn(POBHOST, [pobDir, script]);

    // PoB logs to stderr. Keep the tail for the error message, never print it.
    let log = "";
    this.#process.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      log = (log + chunk).slice(-4000);
    });
    // Writing to a process that is gone fails here; "close" reports the cause.
    this.#process.stdin.on("error", () => {});
    this.#process.on("error", (error) => this.#fail(error.message));
    this.#closed = new Promise((resolve) => {
      this.#process.on("close", (code, signal) => {
        this.#fail(`pobhost exited with ${signal ?? `code ${code}`}\n${log}`);
        resolve();
      });
    });
    createInterface({ input: this.#process.stdout }).on("line", (line) => this.#receive(line));
  }

  call<T>(method: string, params: object = {}): Promise<T> {
    if (this.#stopped) return Promise.reject(this.#stopped);
    const id = this.#nextId++;
    return new Promise<T>((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#process.stdin.write(JSON.stringify({ id, method, params }) + "\n");
    });
  }

  async stop(): Promise<void> {
    this.#process.stdin.end();
    await this.#closed;
  }

  #receive(line: string) {
    const reply: Reply = JSON.parse(line);
    const pending = this.#pending.get(reply.id ?? -1);
    if (!pending) throw new Error(`reply without a request: ${line}`);
    this.#pending.delete(reply.id!);
    if (reply.ok) pending.resolve(reply.result);
    else pending.reject(new EngineError(reply.error.code, reply.error.message));
  }

  #fail(message: string) {
    this.#stopped ??= new EngineError("engine_stopped", message);
    for (const { reject } of this.#pending.values()) reject(this.#stopped);
    this.#pending.clear();
  }
}
