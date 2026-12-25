import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { ask, ClaudeServer, type KeyFile, MESSAGES, PIPE_VERSION } from "../app/claude/pipe.ts";
import type { Reply } from "../app/claude/tools.ts";
import { useKomputer } from "./assistant-helpers.ts";
import { kuat } from "./fixtures/builds.ts";

// The way from the Claude app to this app: a named pipe, only when the player allows it.

const { siap, buka } = useKomputer();
const TIDAK_TERBACA: Reply = { ok: false, pesan: MESSAGES.closed };

let root: string;
let dataDir: string;
let count = 0;
before(async () => (root = await mkdtemp(join(tmpdir(), "pipa é "))));
beforeEach(async () => { dataDir = join(root, String(++count)); await (await import("node:fs/promises")).mkdir(dataDir); });
after(() => rm(root, { recursive: true, force: true }));

const menyala: ClaudeServer[] = [];
afterEach(() => Promise.all(menyala.splice(0).map((s) => s.stop())));
/** A server with a make-believe reader. */
const nyalakan = async (answer: (tool: string, args: unknown) => Promise<Reply>, timeoutMs?: number) => {
  const dibaca: string[] = [];
  const server = new ClaudeServer({ dataDir, reader: { answer }, onRead: (tool) => dibaca.push(tool), timeoutMs });
  menyala.push(server);
  await server.start();
  return { server, dibaca };
};
const gema = async (tool: string, args: unknown): Promise<Reply> => ({ ok: true, aturan: "", sumber: { pob: "", aturanCurrency: "" }, belumDihitung: [], isi: { tool, args } });
const kunci = async (): Promise<KeyFile> => JSON.parse(await readFile(join(dataDir, "claude.json"), "utf8"));
/** Sends this text as it is, and returns what comes back. */
const mentah = (pipe: string, teks: string) => new Promise<string>((selesai) => {
  let jawaban = "";
  const socket = connect(pipe, () => socket.write(teks));
  socket.setEncoding("utf8").on("data", (d) => (jawaban += d)).on("close", () => selesai(jawaban)).on("error", () => {});
});

test("pertanyaan sampai ke aplikasi dan jawabannya kembali, juga yang panjang", async () => {
  const { dibaca } = await nyalakan(gema);
  const teks = "é\n".repeat(9000);
  assert.deepEqual(await ask(dataDir, "cek_item", { teks }), await gema("cek_item", { teks }));
  assert.deepEqual(dibaca, ["cek_item"]);
});

test("sepuluh permintaan sekaligus terjawab semua", async () => {
  await nyalakan(async (tool, args) => { await new Promise((ok) => setTimeout(ok, 20)); return gema(tool, args); });
  const jawaban = await Promise.all(Array.from({ length: 10 }, (_, i) => ask(dataDir, "rak", { i })));
  assert.deepEqual(jawaban.map((j) => j.ok && (j.isi as any).args.i), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("kunci salah, JSON rusak, dan permintaan yang terlalu besar ditolak tanpa menghentikan pipa", async () => {
  const { dibaca } = await nyalakan(gema);
  const { pipe, key } = await kunci();
  const minta = (ubah: object) => `${JSON.stringify({ version: PIPE_VERSION, key, tool: "rak", args: {}, ...ubah })}\n`;
  for (const teks of [minta({ key: "x" }), minta({ key: key.replace(/^./, "z") }), minta({ key: 5 }), "{rusak\n", "null\n", "[]\n", minta({ args: "x".repeat(65_000) })])
    assert.deepEqual(JSON.parse(await mentah(pipe, teks)), TIDAK_TERBACA, teks.slice(0, 60));
  await mentah(pipe, "x".repeat(200_000)); // never ends the line
  assert.deepEqual(dibaca, []);
  assert.equal((await ask(dataDir, "rak", {})).ok, true);
});

test("file kunci tertinggal, rusak, atau tidak ada: pesan untuk membuka aplikasinya", async () => {
  assert.deepEqual(await ask(dataDir, "rak", {}), TIDAK_TERBACA);
  await writeFile(join(dataDir, "claude.json"), JSON.stringify({ version: PIPE_VERSION, pipe: "\\\\.\\pipe\\asisten-poe2-sudah-mati", key: "x" }));
  assert.deepEqual(await ask(dataDir, "rak", {}), TIDAK_TERBACA);
  for (const rusak of ["{rusak", "null", "{}"]) {
    await writeFile(join(dataDir, "claude.json"), rusak);
    assert.equal((await ask(dataDir, "rak", {})).ok, false);
  }
});

test("versi berbeda: pesan untuk memasang ulang", async () => {
  await nyalakan(gema);
  const file = await kunci();
  assert.deepEqual(JSON.parse(await mentah(file.pipe, `${JSON.stringify({ version: 0, key: file.key, tool: "rak", args: {} })}\n`)), { ok: false, pesan: MESSAGES.oldExtension });
  await writeFile(join(dataDir, "claude.json"), JSON.stringify({ ...file, version: PIPE_VERSION + 1 }));
  assert.deepEqual(await ask(dataDir, "rak", {}), { ok: false, pesan: MESSAGES.oldExtension });
});

test("jawaban yang terlalu lama atau gagal diganti pesan", async () => {
  const { server } = await nyalakan(() => new Promise(() => {}), 100);
  assert.deepEqual(await ask(dataDir, "rak", {}), { ok: false, pesan: MESSAGES.slow });
  await server.stop();
  await nyalakan(() => Promise.reject(new Error("rusak")));
  assert.equal((await ask(dataDir, "rak", {})).ok, false);
});

test("dimatikan saat menjawab: ask selesai dengan pesan, dan file kuncinya hilang", async () => {
  const { server } = await nyalakan(() => new Promise(() => {}));
  const jawaban = ask(dataDir, "rak", {});
  await new Promise((ok) => setTimeout(ok, 100));
  await server.stop();
  assert.deepEqual(await jawaban, TIDAK_TERBACA);
  assert.equal(existsSync(join(dataDir, "claude.json")), false);
});

test("izin mati secara bawaan; menyalakan dan mematikannya langsung berlaku", async () => {
  const { k, app } = await siap(kuat);
  const file = join(k.dataDir, "claude.json");
  assert.deepEqual([app.view.claude, existsSync(file)], [{ isAllowed: false, lastRead: null, problem: null }, false]);
  assert.deepEqual(await ask(k.dataDir, "karakter", {}), TIDAK_TERBACA);

  assert.deepEqual(await app.setClaudeAccess(true), { ok: true });
  const jawaban = await ask(k.dataDir, "karakter", {});
  assert.ok(jawaban.ok);
  assert.equal((jawaban.isi as any).level, 60);
  assert.equal(app.view.claude.lastRead!.tool, "Karakter dan gear");
  assert.ok(Math.abs(app.view.claude.lastRead!.at - Date.now()) < 10_000);
  const lama = await readFile(file, "utf8");

  await app.setClaudeAccess(false);
  assert.deepEqual([app.view.claude.isAllowed, existsSync(file)], [false, false]);
  assert.deepEqual(await ask(k.dataDir, "karakter", {}), TIDAK_TERBACA);
  await app.setClaudeAccess(true);
  assert.notEqual(await readFile(file, "utf8"), lama); // another pipe and another key
  await app.setClaudeAccess(true); // twice does no harm
  assert.ok((await ask(k.dataDir, "karakter", {})).ok);
});

test("izin bertahan setelah aplikasi dibuka lagi, dan data lama tetap terbuka", async () => {
  const { k, app } = await siap(kuat);
  const file = join(k.dataDir, "claude.json");
  await app.setClaudeAccess(true);
  await app.close();
  assert.equal(existsSync(file), false);
  assert.deepEqual(await ask(k.dataDir, "karakter", {}), TIDAK_TERBACA);

  const lagi = await buka(k);
  // Asked while the app is still starting: the answer waits for the character.
  let jawaban: Reply = TIDAK_TERBACA;
  while (!jawaban.ok && jawaban.pesan === MESSAGES.closed) jawaban = await ask(k.dataDir, "karakter", {});
  assert.ok(jawaban.ok, JSON.stringify(jawaban));
  assert.equal(lagi.view.claude.isAllowed, true);
  await lagi.close();

  const path = join(k.dataDir, "state.json");
  const { claude: _claude, ...lama } = JSON.parse(await readFile(path, "utf8"));
  await writeFile(path, JSON.stringify(lama));
  await writeFile(file, "sisa aplikasi yang berhenti mendadak");
  const baru = await buka(k);
  await baru.ready;
  assert.deepEqual([baru.view.claude.isAllowed, existsSync(file), baru.view.notices], [false, false, []]);
});
