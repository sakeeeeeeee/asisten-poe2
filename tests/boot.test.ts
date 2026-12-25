import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { access, copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { deflateSync, gunzipSync, gzipSync, inflateSync } from "node:zlib";
import type { PobEngine } from "../app/engine/client.ts";
import { BRIDGE, fixture, POB_DIR, POBHOST, startEngine } from "./paths.ts";

type Hello = { pobVersion: string; treeVersion: string };

let engine: PobEngine;
let hashSebelumStart: string;

before(async () => {
  hashSebelumStart = await hashTree(POB_DIR);
  engine = await startEngine();
});
after(() => engine?.stop());

test("folder PoB disusun seperti hasil instalasi", async () => {
  // With this file PoB looks for its settings in the user's folder, and not next to the program.
  await access(join(POB_DIR, "installed.cfg"));
});

test("hello melaporkan versi PoB", async () => {
  const r = await engine.call<Hello>("hello");
  assert.equal(r.pobVersion, "0.28.1");
  assert.equal(r.treeVersion, "1_0");
});

test("metode tak dikenal tidak mematikan mesin", async () => {
  await assert.rejects(engine.call("ngawur"), { code: "unknown_method" });
  assert.ok(await engine.call("hello"));
});

test("baris yang bukan permintaan dibalas bad_request", () => {
  const lines = [
    "bukan json",
    "[]",
    '{"id":7}',
    '{"id":8,"method":"hello","params":3}',
    '{"id":9,"method":"hello"}',
  ];
  const replies = runScript(BRIDGE, [], lines.join("\n")).trimEnd().split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(
    replies.map((reply) => [reply.id, reply.ok ? "ok" : reply.error.code]),
    [[null, "bad_request"], [null, "bad_request"], [7, "bad_request"], [8, "bad_request"], [9, "ok"]],
  );
});

test("JSON yang bersarang terlalu dalam dibalas bad_request", () => {
  const lines = ["[".repeat(200_000), '{"id":2,"method":"hello"}'];
  const replies = runScript(BRIDGE, [], lines.join("\n")).trimEnd().split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(replies.map((reply) => [reply.id, reply.ok || reply.error.code]), [[null, "bad_request"], [2, true]]);
});

test("memori bisa dibersihkan", async () => {
  const { memoryKB } = await engine.call<{ memoryKB: number }>("collect");
  assert.ok(memoryKB > 1000);
});

test("stop tidak menunggu mesin yang macet", async () => {
  const macet = await startEngine(POB_DIR, fixture("hang-probe.lua"));
  macet.call("hang").catch(() => {});
  const t = performance.now();
  await macet.stop();
  assert.ok(performance.now() - t < 4000);
});

test("PoB yang gagal menyala melaporkan pesannya", async (t) => {
  const brokenPob = await mkdtemp(join(tmpdir(), "pob-rusak-"));
  t.after(() => rm(brokenPob, { recursive: true }));
  await copyLua(brokenPob);
  await writeFile(
    join(brokenPob, "Launch.lua"),
    'SetMainObject({ OnInit = function(self) self.promptMsg = "^1Error:\\n^0data hilang" end })',
  );
  await assert.rejects(startEngine(brokenPob), {
    code: "engine_stopped",
    message: /exited with code 1\n[^]*Error:\r?\ndata hilang/,
  });
});

test("PoB yang belum pernah dibuka ditolak sebelum Launch.lua jalan", async (t) => {
  const newPob = await mkdtemp(join(tmpdir(), "pob-baru-"));
  t.after(() => rm(newPob, { recursive: true }));
  await copyLua(newPob);
  await writeFile(join(newPob, "first.run"), "");
  await writeFile(join(newPob, "Launch.lua"), 'error("Launch.lua dijalankan")');
  await assert.rejects(startEngine(newPob), {
    code: "engine_stopped",
    message: /exited with code 1\n[^]*never opened/,
  });
});

test("host memberi lokasi dan isi folder", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "Rumah José "));
  t.after(() => rm(home, { recursive: true }));
  await mkdir(join(home, "Builds"));
  await writeFile(join(home, "Monk é.xml"), "");

  // Relative paths count from the folder the program was started in, not from the PoB folder.
  const testsDir = dirname(fileURLToPath(import.meta.url));
  const run = spawnSync(
    POBHOST,
    [relative(testsDir, POB_DIR), "fixtures/host-probe.lua", home, "argumen kedua"],
    { encoding: "utf8", cwd: testsDir, env: { ...process.env, HOME: home } },
  );
  assert.equal(run.status, 0, run.error?.message ?? run.stderr);
  const { entries, ...rest } = JSON.parse(run.stdout);
  // Windows knows these folders itself, and Documents can be in OneDrive.
  const folders = process.platform === "win32"
    ? { documents: rest.documents, appdata: process.env.APPDATA, home: process.env.USERPROFILE }
    : { documents: join(home, "Documents"), appdata: join(home, ".config"), home };
  assert.ok(isAbsolute(rest.documents));
  assert.deepEqual(rest, {
    pobDir: POB_DIR,
    startDir: testsDir,
    scriptDir: join(testsDir, "fixtures"),
    ...folders,
    clockRuns: true,
    missing: "string",
    extra: "argumen kedua",
    inPobFolder: true,
  });
  assert.deepEqual(
    entries.sort((a: { name: string }, b: { name: string }) => (a.name < b.name ? -1 : 1)),
    [{ name: "Builds", isDir: true }, { name: "Monk é.xml", isDir: false }],
  );
});

test("Inflate dan Deflate cocok dengan zlib", () => {
  const text = "Path of Building ".repeat(20_000);
  const probe = runProbe("zlib-probe.lua", [
    deflateSync(text).toString("base64"),
    gzipSync(text).toString("base64"),
  ]);
  assert.ok(probe.inflatedZlib === text);
  assert.ok(probe.inflatedGzip === text);
  assert.ok(inflateSync(Buffer.from(probe.deflated, "base64")).toString() === text);
  assert.ok(gunzipSync(Buffer.from(probe.gzipped, "base64")).toString() === text);
  assert.equal(probe.inflatedTruncated, null);
  assert.equal(probe.inflatedGarbage, null);
});

test("folder PoB tidak berubah", async () => {
  // The probe tries to write from inside a started PoB, so this fails without the read-only guards.
  const attempts = runProbe("write-probe.lua");
  assert.deepEqual(Object.entries(attempts).filter(([, answer]) => answer !== "read-only"), []);
  assert.equal(await hashTree(POB_DIR), hashSebelumStart);
});

/** On Windows the engine takes Lua and zlib from the PoB folder, so a made-up PoB needs them too. */
async function copyLua(pobDir: string) {
  if (process.platform !== "win32") return;
  for (const name of ["lua51.dll", "zlib1.dll"]) await copyFile(join(POB_DIR, name), join(pobDir, name));
}

function runProbe(name: string, args: string[] = []) {
  return JSON.parse(runScript(fileURLToPath(new URL(`fixtures/${name}`, import.meta.url)), args));
}

function runScript(script: string, args: string[] = [], input = "") {
  const run = spawnSync(POBHOST, [POB_DIR, script, ...args], { encoding: "utf8", input, maxBuffer: 1 << 26 });
  assert.equal(run.status, 0, run.error?.message ?? run.stderr);
  return run.stdout;
}

/** SHA-256 of every relative path and the contents of every file. */
async function hashTree(dir: string) {
  const hash = createHash("sha256");
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const paths = entries.map((entry) => ({ path: join(entry.parentPath, entry.name), isFile: entry.isFile() }));
  for (const { path, isFile } of paths.sort((a, b) => (a.path < b.path ? -1 : 1))) {
    hash.update(`${path.slice(dir.length)}\0`);
    if (isFile) hash.update(createHash("sha256").update(await readFile(path)).digest());
  }
  return hash.digest("hex");
}
