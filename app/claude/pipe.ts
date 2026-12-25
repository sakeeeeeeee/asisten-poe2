// How a question from the Claude app gets here. While the player allows it, this app listens on a
// named pipe with a random name, and puts that name and a key in its data folder. Whoever can read
// that folder can ask. One question for each connection: a line of JSON there, and one back.
//
// The extension uses `ask`, so this file may not need anything else of the app.
import { randomUUID, timingSafeEqual } from "node:crypto";
import { readFile, rm, writeFile } from "node:fs/promises";
import { connect, createServer, type Server, type Socket } from "node:net";
import { join } from "node:path";
import type { Reply } from "./tools.ts";

/** Goes up when the app and an older extension no longer understand each other. */
export const PIPE_VERSION = 1;
const MAX_REQUEST = 64_000;
const TIMEOUT = 30_000;

export type KeyFile = { version: number; pipe: string; key: string };

/** For the player, passed on by Claude. */
export const MESSAGES = {
  closed: "Asisten PoE2 belum bisa dibaca. Buka aplikasinya, lalu nyalakan izinnya di Tanya Claude.",
  oldExtension: "Ekstensi Asisten PoE2 di Claude sudah lama. Pasang lagi dari layar Tanya Claude.",
  slow: "Asisten PoE2 masih menghitung. Coba lagi sebentar lagi.",
  failed: "Asisten PoE2 gagal menjawab. Coba lagi, atau tutup lalu buka lagi aplikasinya.",
};
const refuse = (message: keyof typeof MESSAGES): Reply => ({ ok: false, pesan: MESSAGES[message] });
const keyPath = (dataDir: string) => join(dataDir, "claude.json");

type Options = {
  dataDir: string;
  reader: { answer(tool: string, args: unknown): Promise<Reply> };
  /** Called for every question that was answered. */
  onRead: (tool: string) => void;
  timeoutMs?: number;
};

export class ClaudeServer {
  readonly #options: Options;
  #server: Server | null = null;
  #key = "";
  readonly #sockets = new Set<Socket>();

  constructor(options: Options) {
    this.#options = options;
  }

  /** Removes what an app that was stopped halfway has left behind. */
  static clean(dataDir: string): Promise<void> {
    return rm(keyPath(dataDir), { force: true });
  }

  /** Fails when the data folder cannot be written. */
  async start(): Promise<void> {
    if (this.#server) return;
    const pipe = `\\\\.\\pipe\\asisten-poe2-${randomUUID()}`;
    this.#key = randomUUID();
    const server = createServer((socket) => this.#serve(socket));
    this.#server = server;
    try {
      await new Promise<void>((done, fail) => server.once("error", fail).listen(pipe, done));
      server.on("error", () => {});
      await writeFile(keyPath(this.#options.dataDir), JSON.stringify({ version: PIPE_VERSION, pipe, key: this.#key } satisfies KeyFile));
    } catch (error) {
      await this.stop();
      throw error;
    }
  }

  async stop(): Promise<void> {
    const server = this.#server;
    if (!server) return;
    this.#server = null;
    await ClaudeServer.clean(this.#options.dataDir).catch(() => {});
    for (const socket of this.#sockets) socket.destroy();
    await new Promise<void>((done) => server.close(() => done()));
  }

  #serve(socket: Socket): void {
    this.#sockets.add(socket);
    let text = "";
    let isAnswered = false;
    const answer = (reply: Reply) => {
      isAnswered = true;
      socket.end(`${JSON.stringify(reply)}\n`);
    };
    socket.setEncoding("utf8");
    socket.setTimeout(this.#options.timeoutMs ?? TIMEOUT, () => !isAnswered && answer(refuse("slow")));
    socket.on("error", () => {}); // The other side is gone.
    socket.on("close", () => this.#sockets.delete(socket));
    socket.on("data", (part: string) => {
      if (isAnswered || text.includes("\n")) return;
      text += part;
      if (text.length > MAX_REQUEST) answer(refuse("closed"));
      else if (text.includes("\n")) void this.#answer(text.slice(0, text.indexOf("\n"))).then((reply) => !isAnswered && answer(reply));
    });
  }

  async #answer(line: string): Promise<Reply> {
    let request: any;
    try {
      request = JSON.parse(line);
    } catch {
      return refuse("closed");
    }
    if (typeof request?.key !== "string" || !isSame(request.key, this.#key)) return refuse("closed");
    if (request.version !== PIPE_VERSION) return refuse("oldExtension");
    try {
      const reply = await this.#options.reader.answer(String(request.tool), request.args);
      if (reply.ok) this.#options.onRead(request.tool);
      return reply;
    } catch {
      return refuse("failed");
    }
  }
}

const isSame = (a: string, b: string) => a.length === b.length && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Asks the app that is open. Never fails: when there is none, the answer says so. */
export async function ask(dataDir: string, tool: string, args: unknown): Promise<Reply> {
  let file: Partial<KeyFile> | null;
  try {
    file = JSON.parse(await readFile(keyPath(dataDir), "utf8"));
  } catch {
    return refuse("closed");
  }
  if (typeof file?.pipe !== "string" || typeof file.key !== "string") return refuse("closed");
  if (file.version !== PIPE_VERSION) return refuse("oldExtension");
  const { pipe, key } = file;
  return new Promise((done) => {
    let text = "";
    const socket = connect(pipe, () => socket.write(`${JSON.stringify({ version: PIPE_VERSION, key, tool, args })}\n`));
    socket.setEncoding("utf8");
    // The app answers sooner than this, also when it is slow.
    socket.setTimeout(TIMEOUT + 5000, () => socket.destroy());
    socket.on("data", (part: string) => (text += part));
    socket.on("error", () => {});
    socket.on("close", () => {
      try {
        done(JSON.parse(text));
      } catch {
        done(refuse("closed"));
      }
    });
  });
}
