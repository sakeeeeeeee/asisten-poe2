// Catatan otomatis: keeps up with the log of the game while a character follows it.
import type { LogEvent } from "./core/game-log.ts";
import { LogFile } from "./data/game-log.ts";

type Options = {
  find: () => Promise<string | null>;
  /** There may be something to write down, or the log is gone or back. */
  onNews: () => void;
  intervalMs?: number;
  /** For how long something in the log waits, because more can come in the same second. */
  settleMs?: number;
};

export class Logbook {
  readonly settleMs: number;
  #options: Options;
  #file: LogFile | null = null;
  #timer: NodeJS.Timeout | undefined;
  #isOn = false;
  #reading: Promise<unknown> = Promise.resolve();
  /** The log could not be found or read. */
  isMissing = false;

  constructor(options: Options) {
    this.#options = options;
    this.settleMs = options.settleMs ?? 2000;
  }

  get events(): LogEvent[] {
    return this.#file?.events ?? [];
  }

  get writtenAt(): number | null {
    return this.#file?.writtenAt ?? null;
  }

  /** Reads the log now. Returns whether there is one. */
  async open(): Promise<boolean> {
    await this.#read();
    return !this.isMissing;
  }

  /** Another file may be the right one now. */
  forget(): void {
    this.#file = null;
  }

  start(): void {
    if (this.#isOn) return;
    this.#isOn = true;
    void this.#loop(0);
  }

  stop(): void {
    this.#isOn = false;
    clearTimeout(this.#timer);
  }

  /** waiting: how often there still has to be a look at what is known, for what had to settle. */
  async #loop(waiting: number): Promise<void> {
    const wasMissing = this.isMissing;
    const isNew = await this.#read();
    if (!this.#isOn) return;
    if (isNew) waiting = 2;
    if (waiting > 0 || wasMissing !== this.isMissing) this.#options.onNews();
    const { intervalMs = 2000 } = this.#options;
    this.#timer = setTimeout(() => void this.#loop(Math.max(0, waiting - 1)), intervalMs);
  }

  /** One at a time, or the same lines would be read twice. Returns whether there is something new. */
  #read(): Promise<boolean> {
    const reading = this.#reading.then(() => this.#readNow());
    this.#reading = reading;
    return reading;
  }

  async #readNow(): Promise<boolean> {
    try {
      if (!this.#file) {
        const path = await this.#options.find();
        if (!path) throw new Error("no log");
        this.#file = new LogFile(path);
      }
      const isNew = await this.#file.read();
      this.isMissing = false;
      return isNew;
    } catch {
      this.#file = null;
      this.isMissing = true;
      return false;
    }
  }
}
