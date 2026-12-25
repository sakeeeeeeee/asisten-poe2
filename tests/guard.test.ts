import assert from "node:assert/strict";
import { copyFile, lstat, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { backUpPob, choosePob } from "../app/engine/guard.ts";
import { reference, referensi } from "./fixtures/builds.ts";
import { BRIDGE, POB_DIR, POBHOST } from "./paths.ts";

let root: string;
before(async () => (root = await mkdtemp(join(tmpdir(), "penjaga é "))));
after(() => rm(root, { recursive: true, force: true }));

const options = (dataDir: string, installed = POB_DIR) => ({
  installed, backupDir: join(root, dataDir, "pob-cadangan"), host: POBHOST, script: BRIDGE,
  reference: { xml: reference, item: referensi.item },
});

/** A PoB that says it is version 0.29.0 and breaks when it starts. */
async function pobRusak(name: string): Promise<string> {
  const dir = join(root, name);
  await mkdir(dir, { recursive: true });
  if (process.platform === "win32")
    for (const dll of ["lua51.dll", "zlib1.dll"]) await copyFile(join(POB_DIR, dll), join(dir, dll));
  await writeFile(join(dir, "manifest.xml"), '<PoBVersion><Version number="0.29.0" platform="win32" branch="master" /></PoBVersion>');
  await writeFile(join(dir, "Launch.lua"), 'error("rusak")');
  return dir;
}

test("PoB baru diuji, disalin, lalu dipakai; yang rusak memakai salinan itu", async () => {
  const opsi = options("a");
  // A copy that was cut off must not stay, or be taken for a good one.
  await mkdir(`${opsi.backupDir}.baru`, { recursive: true });
  await writeFile(join(`${opsi.backupDir}.baru`, "sisa.txt"), "");
  const baru = await choosePob(opsi);
  assert.deepEqual(baru, { dir: POB_DIR, version: "0.28.1", fallback: null });
  await backUpPob(baru, opsi.backupDir);

  const isi = await readdir(opsi.backupDir);
  assert.ok(isi.includes("Launch.lua") && !isi.includes("sisa.txt"));
  assert.deepEqual((await readdir(join(opsi.backupDir, "TreeData"))).filter((name) => /^0_/.test(name)), []);
  assert.deepEqual((await readdir(join(opsi.backupDir, ".."))).sort(), ["pob-cadangan", "pob-lulus.json"]);

  // It passed before, so it is not started again: with this host that would fail.
  assert.deepEqual(await choosePob({ ...opsi, host: "tidak-ada.exe" }), { dir: POB_DIR, version: "0.28.1", fallback: null });

  const rusak = await pobRusak("pob 0.29");
  const pilihan = await choosePob({ ...opsi, installed: rusak });
  assert.deepEqual(pilihan, { dir: opsi.backupDir, version: "0.28.1", fallback: { failedVersion: "0.29.0" } });
  // The copy that works stays as it was.
  await backUpPob(pilihan, opsi.backupDir);
  assert.match(await readFile(join(opsi.backupDir, "manifest.xml"), "utf8"), /number="0\.28\.1"/);
});

test("folder PoB yang berupa tautan disalin isinya", async () => {
  // Players move folders to another drive like this.
  const opsi = options("c", join(root, "tautan"));
  await symlink(POB_DIR, opsi.installed, "junction");
  await backUpPob({ dir: opsi.installed, version: "0.28.1", fallback: null }, opsi.backupDir);
  assert.ok(!(await lstat(opsi.backupDir)).isSymbolicLink());
  assert.ok((await readdir(opsi.backupDir)).includes("Launch.lua"));
  assert.deepEqual((await readdir(join(opsi.backupDir, "TreeData"))).filter((name) => /^0_/.test(name)), []);
});

test("tanpa salinan, PoB yang rusak dilaporkan", async () => {
  await assert.rejects(choosePob(options("b", await pobRusak("pob rusak"))), { code: "pob_failed", message: /0\.29\.0[^]*rusak/ });
});
