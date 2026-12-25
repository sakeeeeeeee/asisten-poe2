import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { AppError } from "../core/errors.ts";

/** An error reply from the engine, or `engine_stopped` when the process is gone. */
export class EngineError extends AppError {}

type Reply =
  | { id: number | null; ok: true; result: unknown }
  | { id: number | null; ok: false; error: { code: string; message: string } };

type Pending = { resolve: (result: any) => void; reject: (error: Error) => void };

/** In milliseconds. */
const STOP_TIMEOUT = 2000;

export class PobEngine {
  #process: ChildProcessWithoutNullStreams;
  /** Resolves when the process is gone, for whatever reason. */
  readonly closed: Promise<void>;
  #pending = new Map<number, Pending>();
  #nextId = 1;
  #stopped: EngineError | undefined;

  /** Resolves once PoB has started. Rejects with what the engine printed if it could not. */
  static async start(options: { host: string; pobDir: string; script: string; timeoutMs?: number }): Promise<PobEngine> {
    const engine = new PobEngine(options.host, options.pobDir, options.script);
    await engine.call("hello", {}, options.timeoutMs);
    return engine;
  }

  private constructor(host: string, pobDir: string, script: string) {
    this.#process = spawn(host, [pobDir, script], { windowsHide: true });

    // PoB logs to stderr. Keep the tail for the error message, never print it.
    let log = "";
    this.#process.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      log = (log + chunk).slice(-4000);
    });
    // Writing to a process that is gone fails here; "close" reports the cause.
    this.#process.stdin.on("error", () => {});
    this.#process.on("error", (error) => this.#fail(error.message));
    this.closed = new Promise((resolve) => {
      this.#process.on("close", (code, signal) => {
        this.#fail(`pobhost exited with ${signal ?? `code ${code}`}\n${log}`);
        resolve();
      });
    });
    createInterface({ input: this.#process.stdout }).on("line", (line) => this.#receive(line));
  }

  /** An engine that does not answer within timeoutMs is killed, because Lua cannot be interrupted. */
  call<T>(method: string, params: object = {}, timeoutMs?: number): Promise<T> {
    if (this.#stopped) return Promise.reject(this.#stopped);
    const id = this.#nextId++;
    const reply = new Promise<T>((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#process.stdin.write(JSON.stringify({ id, method, params }) + "\n");
    });
    if (timeoutMs === undefined) return reply;
    const timer = setTimeout(() => {
      this.#fail(`no answer to ${method} within ${timeoutMs} ms`);
      this.kill();
    }, timeoutMs);
    return reply.finally(() => clearTimeout(timer));
  }

  /** Lets the engine finish what it was asked, but not for longer than STOP_TIMEOUT. */
  async stop(): Promise<void> {
    this.#process.stdin.end();
    const timer = setTimeout(() => this.kill(), STOP_TIMEOUT);
    await this.closed;
    clearTimeout(timer);
  }

  kill(): void {
    this.#process.kill("SIGKILL");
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
