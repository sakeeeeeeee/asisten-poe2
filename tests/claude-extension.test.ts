import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { MESSAGES } from "../app/claude/pipe.ts";
import { INSTRUCTIONS, TOOLS } from "../app/claude/tools.ts";
import { useKomputer } from "./assistant-helpers.ts";
import { kuat } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";

// The extension as the Claude app gets it: the file of the build, extracted, and the official client.

const FILE = fileURLToPath(new URL("../app/dist/claude/asisten-poe2.mcpb", import.meta.url));
const { siap } = useKomputer();

let folder: string;
before(async () => {
  folder = await mkdtemp(join(tmpdir(), "ekstensi é "));
  execFileSync(join(process.env.SystemRoot!, "System32", "tar.exe"), ["-xf", FILE, "-C", folder]);
});
after(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

const clients: Client[] = [];
afterEach(() => Promise.all(clients.splice(0).map((c) => c.close())));
const sambungkan = async (dataDir: string) => {
  const client = new Client({ name: "uji", version: "1" });
  clients.push(client);
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(folder, "server/index.mjs"), `--data-dir=${dataDir}`], stderr: "inherit" }));
  return client;
};
const panggil = async (client: Client, name: string, args: Record<string, unknown> = {}) => {
  const { content, isError } = await client.callTool({ name, arguments: args });
  const [isi] = content as { type: string; text: string }[];
  assert.equal(isi.type, "text");
  return { teks: isi.text, isError: isError ?? false };
};

test("enam alat, semuanya ditandai hanya membaca, dengan petunjuknya", async () => {
  const client = await sambungkan(folder);
  assert.equal(client.getInstructions(), INSTRUCTIONS);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => [t.name, t.title, t.description]), TOOLS.map((t) => [t.name, t.title, t.description]));
  for (const { annotations } of tools)
    assert.deepEqual(annotations, { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
  const cari = tools.find((t) => t.name === "cari_data")!.inputSchema as any;
  assert.deepEqual([Object.keys(cari.properties), cari.required], [["kata", "jenis", "untuk"], ["kata"]]);
});

test("aplikasi tertutup dulu, lalu dibuka: alat tetap terdaftar dan permintaan berikutnya berhasil", async () => {
  const { k, app } = await siap(kuat);
  const client = await sambungkan(k.dataDir);
  assert.deepEqual(await panggil(client, "karakter"), { teks: MESSAGES.closed, isError: true });
  await app.setClaudeAccess(true);
  await app.setEnemy("monster"); // before that there is no advice for levelling up
  const contoh: Record<string, Record<string, unknown>> = { cek_item: { teks: ringFire30 }, cari_data: { kata: "Mageblood" }, riwayat: { jumlah: 1 } };
  for (const { name } of TOOLS) {
    const { teks, isError } = await panggil(client, name, contoh[name]);
    const jawaban = JSON.parse(teks);
    assert.deepEqual([isError, Object.keys(jawaban)], [false, ["aturan", "sumber", "belumDihitung", "isi"]], name);
  }
  assert.equal(JSON.parse((await panggil(client, "karakter")).teks).isi.level, 60);
  await app.close();
  assert.deepEqual(await panggil(client, "rak"), { teks: MESSAGES.closed, isError: true });
});

test("masukan salah ditolak dengan keterangan", async () => {
  const client = await sambungkan(folder);
  for (const [name, args] of [["cek_item", {}], ["cari_data", { kata: "life", jenis: "harga" }], ["riwayat", { jumlah: 99 }]] as const) {
    const { teks, isError } = await panggil(client, name, args);
    assert.ok(isError && /teks|jenis|jumlah/.test(teks), teks);
  }
});

test("klien lama dan baru sama-sama dilayani, dan stdout hanya berisi pesan protokol", async () => {
  for (const versi of ["2024-11-05", "2025-06-18", "2025-11-25"]) {
    const p = spawn(process.execPath, [join(folder, "server/index.mjs"), `--data-dir=${folder}`], { stdio: ["pipe", "pipe", "inherit"] });
    let keluar = "";
    p.stdout.setEncoding("utf8").on("data", (d) => (keluar += d));
    const kirim = (pesan: object) => p.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...pesan })}\n`);
    kirim({ id: 1, method: "initialize", params: { protocolVersion: versi, capabilities: {}, clientInfo: { name: "uji", version: "1" } } });
    kirim({ method: "notifications/initialized" });
    kirim({ id: 2, method: "tools/call", params: { name: "karakter", arguments: {} } });
    while (keluar.split("\n").length < 3) await new Promise((ok) => setTimeout(ok, 20));
    p.stdin.end(); // The Claude app is closed.
    await new Promise((ok) => p.once("exit", ok));
    const [a, b, sisa] = keluar.split("\n");
    assert.deepEqual([JSON.parse(a).result.protocolVersion, JSON.parse(b).result.isError, sisa], [versi, true, ""]);
  }
});

test("alat resmi menerima berkasnya, dan isinya hanya yang perlu", async () => {
  const files = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => f.name).sort();
  assert.deepEqual(files, ["LICENSES.txt", "index.mjs", "manifest.json"]);
  const cli = fileURLToPath(new URL("../node_modules/@anthropic-ai/mcpb/dist/cli/cli.js", import.meta.url));
  assert.match(execFileSync(process.execPath, [cli, "validate", join(folder, "manifest.json")], { encoding: "utf8" }), /passes/);
  const manifest = JSON.parse(await readFile(join(folder, "manifest.json"), "utf8"));
  const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  assert.deepEqual([manifest.version, manifest.compatibility.platforms, manifest.tools.map((t: any) => t.name)], [version, ["win32"], TOOLS.map((t) => t.name)]);
  const licenses = await readFile(join(folder, "LICENSES.txt"), "utf8");
  for (const name of ["@modelcontextprotocol/server", "zod"]) assert.ok(licenses.includes(name), name);
});

test("ekstensi tidak memakai modul internet", async () => {
  const bundel = await readFile(join(folder, "server/index.mjs"), "utf8");
  const modul = [...bundel.matchAll(/(?:from|import|require\()\s*["']((?:node:)?[a-z_/]+)["']/g)].map((m) => m[1].replace("node:", ""));
  assert.deepEqual([...new Set(modul)].filter((m) => ["http", "https", "http2", "tls", "dns", "dgram", "child_process"].includes(m)), []);
  assert.ok(modul.length > 0);
});
