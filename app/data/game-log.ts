// Finds the log that the game writes, and reads what is new in it. Only reads: the log is never changed or copied.
import { open, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { type LogEvent, readLogLine } from "../core/game-log.ts";

const LOG = join("Path of Exile 2", "logs", "Client.txt");

/** chosen: the file that the player pointed at. With more than one, the game that was played last. */
export async function findGameLog({ chosen, programFiles }: { chosen: string | null; programFiles: string[] }): Promise<string | null> {
  const isFile = (path: string) => stat(path).then((info) => info.isFile(), () => false);
  if (chosen && (await isFile(chosen))) return chosen;
  const steams = programFiles.map((folder) => join(folder, "Steam"));
  // Steam can keep its games in other folders too.
  const lists = await Promise.all(steams.map((steam) => readFile(join(steam, "steamapps", "libraryfolders.vdf"), "utf8").catch(() => "")));
  const others = lists.flatMap((list) => [...list.matchAll(/"path"\s+"((?:[^"\\]|\\.)*)"/g)].map(([, path]) => path.replaceAll("\\\\", "\\")));
  const paths = [
    ...[...steams, ...others].map((library) => join(library, "steamapps", "common", LOG)),
    ...programFiles.map((folder) => join(folder, "Grinding Gear Games", LOG)),
  ];
  const found = await Promise.all([...new Set(paths)].map((path) => stat(path).then((info) => (info.isFile() ? [{ path, at: info.mtimeMs }] : []), () => [])));
  return found.flat().sort((a, b) => b.at - a.at)[0]?.path ?? null;
}

/** The end of a log of years is enough. */
const MOST_BYTES = 64_000_000;
const PIECE = 1_000_000;
const LINE_END = 10;

export class LogFile {
  readonly path: string;
  /** Everything in the log that the app knows, the oldest first. */
  events: LogEvent[] = [];
  /** When the game last wrote to it. */
  writtenAt: number | null = null;
  /** Up to where whole lines were read. */
  #offset = 0;

  constructor(path: string) {
    this.path = path;
  }

  /** Reads what the game wrote since the last time. Returns whether that says anything. */
  async read(): Promise<boolean> {
    const { size, mtimeMs } = await stat(this.path);
    this.writtenAt = mtimeMs;
    const isOther = size < this.#offset;
    if (isOther) [this.events, this.#offset] = [[], 0];
    if (size === this.#offset) return isOther;
    const file = await open(this.path, "r");
    const count = this.events.length;
    try {
      let isWhole = true;
      if (size - this.#offset > MOST_BYTES) [this.#offset, isWhole] = [size - MOST_BYTES, false];
      const piece = Buffer.alloc(Math.min(PIECE, size - this.#offset));
      let rest = Buffer.alloc(0);
      for (let at = this.#offset; at < size;) {
        const { bytesRead } = await file.read(piece, 0, Math.min(piece.length, size - at), at);
        if (bytesRead === 0) break;
        at += bytesRead;
        const bytes = Buffer.concat([rest, piece.subarray(0, bytesRead)]);
        // A line that is not finished waits, and so does a letter that is cut in two.
        const end = bytes.lastIndexOf(LINE_END) + 1;
        rest = bytes.subarray(end);
        this.#offset += end;
        const lines = bytes.toString("utf8", 0, end).split("\n");
        for (const line of isWhole ? lines : lines.slice(1)) {
          const event = readLogLine(line.trimEnd());
          if (event) this.events.push(event);
        }
        if (end > 0) isWhole = true;
      }
    } finally {
      await file.close();
    }
    return isOther || this.events.length > count;
  }
}
