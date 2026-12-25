import assert from "node:assert/strict";
import { copyFile, lstat, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { choosePob, completeTrees, removeOldCopies } from "../app/engine/guard.ts";
import { reference, referensi } from "./fixtures/builds.ts";
import { BRIDGE, POB_DIR, POBHOST } from "./paths.ts";

let root: string;
before(async () => (root = await mkdtemp(join(tmpdir(), "penjaga é "))));
after(() => rm(root, { recursive: true, force: true }));

const options = (dataDir: string, installed = POB_DIR) => ({
  installed, copiesDir: join(root, dataDir, "pob"), host: POBHOST, script: BRIDGE,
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

test("PoB baru disalin dan diuji; yang rusak memakai salinan sebelumnya", async () => {
  const opsi = options("a");
  // A copy that was cut off must not stay, or be taken for a good one.
  await mkdir(join(opsi.copiesDir, "0.28.1.baru"), { recursive: true });
  await writeFile(join(opsi.copiesDir, "0.28.1.baru", "sisa.txt"), "");
  const salinan = join(opsi.copiesDir, "0.28.1");
  const baru = { dir: salinan, version: "0.28.1", fallback: null, isCopy: true };
  assert.deepEqual(await choosePob(opsi), baru);
  const isi = await readdir(salinan);
  assert.ok(isi.includes("Launch.lua") && !isi.includes("sisa.txt"));
  assert.deepEqual((await readdir(join(salinan, "TreeData"))).filter((name) => /^0_/.test(name)), []);
  assert.deepEqual(await readdir(opsi.copiesDir), ["0.28.1"]);

  // It passed before, so it is not started again: with this host that would fail.
  assert.deepEqual(await choosePob({ ...opsi, host: "tidak-ada.exe" }), baru);

  const pilihan = await choosePob({ ...opsi, installed: await pobRusak("pob 0.29") });
  assert.deepEqual(pilihan, { ...baru, fallback: { failedVersion: "0.29.0" } });
  assert.deepEqual(await readdir(opsi.copiesDir), ["0.28.1"]);

  await mkdir(join(opsi.copiesDir, "0.27.0"));
  await removeOldCopies(pilihan, opsi.copiesDir);
  assert.deepEqual(await readdir(opsi.copiesDir), ["0.28.1"]);
});

test("folder PoB yang berupa tautan disalin isinya", async () => {
  // Players move folders to another drive like this.
  const opsi = options("c", join(root, "tautan"));
  await symlink(POB_DIR, opsi.installed, "junction");
  const { dir } = await choosePob(opsi);
  assert.ok(!(await lstat(dir)).isSymbolicLink());
  assert.ok((await readdir(dir)).includes("Launch.lua"));
});

test("tanpa ruang untuk salinan, PoB yang terpasang dipakai langsung", async () => {
  await writeFile(join(root, "bukan folder"), "");
  const pilihan = await choosePob({ ...options("d"), copiesDir: join(root, "bukan folder", "pob") });
  assert.deepEqual(pilihan, { dir: POB_DIR, version: "0.28.1", fallback: null, isCopy: false });
});

test("passive tree versi lama disalin saat dibutuhkan build", async () => {
  const [installed, dir] = [join(root, "e", "terpasang"), join(root, "e", "salinan")];
  for (const tree of ["0_4", "0_5", "1_0"]) await mkdir(join(installed, "TreeData", tree), { recursive: true });
  await writeFile(join(installed, "TreeData", "0_4", "tree.lua"), "pohon");
  await mkdir(join(dir, "TreeData", "1_0"), { recursive: true });
  await completeTrees('<Spec treeVersion="0_4"/><Spec treeVersion="1_0"/><Spec treeVersion="9_9"/><Spec treeVersion="../x"/>', installed, dir);
  assert.deepEqual((await readdir(join(dir, "TreeData"))).sort(), ["0_4", "1_0"]);
  assert.equal(await readFile(join(dir, "TreeData", "0_4", "tree.lua"), "utf8"), "pohon");
});

test("tanpa salinan, PoB yang rusak dilaporkan", async () => {
  const opsi = options("b", await pobRusak("pob rusak"));
  await assert.rejects(choosePob(opsi), { code: "pob_failed", message: /0\.29\.0[^]*rusak/ });
  assert.deepEqual(await readdir(opsi.copiesDir), []);
});
