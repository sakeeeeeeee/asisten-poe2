import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { findBuilds, findPob, readBuild, watchBuild } from "../app/data/pob-files.ts";
import { reference } from "./fixtures/builds.ts";

let root: string;
let count = 0;
before(async () => (root = await mkdtemp(join(tmpdir(), "Rumah José "))));
after(() => rm(root, { recursive: true, force: true }));

const folderBaru = async () => {
  const dir = join(root, String(++count));
  await mkdir(dir);
  return dir;
};
async function tulis(dir: string, files: Record<string, string>) {
  for (const [name, text] of Object.entries(files)) {
    await mkdir(dirname(join(dir, name)), { recursive: true });
    await writeFile(join(dir, name), text);
  }
  return dir;
}

const POB = {
  "Launch.lua": "", "lua51.dll": "", "zlib1.dll": "", "Path of Building-PoE2.exe": "",
  "manifest.xml": '<PoBVersion>\n\t<Version branch="master" number="0.28.1" platform="win32"/>\n</PoBVersion>',
};
const tanpa = (name: keyof typeof POB) => Object.fromEntries(Object.entries(POB).filter(([key]) => key !== name));
const TERPASANG = "Path of Building Community (PoE2)";

async function cari(files: Record<string, string> | null, chosen: string | null = null) {
  const appData = await folderBaru();
  if (files) await tulis(join(appData, TERPASANG), files);
  return { status: await findPob({ chosen, appData, programDir: await folderBaru() }), appData };
}

test("PoB yang terpasang ditemukan dengan versinya", async () => {
  const { status, appData } = await cari(POB);
  assert.deepEqual(status, { kind: "ok", dir: join(appData, TERPASANG), version: "0.28.1", isBundled: false });
});

test("folder pilihan pemain didahulukan, dan dilewati kalau sudah tidak ada", async () => {
  const chosen = await tulis(await folderBaru(), POB);
  assert.deepEqual((await cari(POB, chosen)).status, { kind: "ok", dir: chosen, version: "0.28.1", isBundled: false });
  const { status, appData } = await cari(POB, join(root, "sudah dihapus"));
  assert.deepEqual(status, { kind: "ok", dir: join(appData, TERPASANG), version: "0.28.1", isBundled: false });
});

test("PoB portable di folder aplikasi", async () => {
  const programDir = await tulis(await folderBaru(), POB);
  assert.equal((await findPob({ chosen: null, appData: await folderBaru(), programDir })).kind, "ok");
});

test("PoB yang belum bisa dipakai disebut sebabnya", async () => {
  assert.equal((await cari(null)).status.kind, "missing");
  assert.equal((await cari({ ...POB, "first.run": "" })).status.kind, "never-opened");
  // A new installation gets the last files when it is opened for the first time.
  assert.equal((await cari({ ...tanpa("zlib1.dll"), "first.run": "" })).status.kind, "never-opened");
  assert.equal((await cari(tanpa("lua51.dll"))).status.kind, "incomplete");
  assert.equal((await cari(tanpa("Path of Building-PoE2.exe"))).status.kind, "not-poe2");
});

const USER = "Path of Building (PoE2)";
const settings = (buildPath: string) =>
  `<?xml version="1.0"?>\n<PathOfBuilding2>\n<Accounts lastToken="rahasia" lastRefreshToken="rahasia2"/>\n<Misc betaTest="false" buildPath="${buildPath}" x="1"/>\n</PathOfBuilding2>`;

test("build dicari di Documents, di samping PoB portable, dan di folder pilihan", async () => {
  const [documents, pobDir, pilihan] = [await folderBaru(), await folderBaru(), await folderBaru()];
  await tulis(documents, { [`${USER}/Builds/satu.xml`]: reference, [`${USER}/Settings.xml`]: settings(pilihan.replaceAll("&", "&amp;") + "/") });
  await tulis(pobDir, { "Builds/dua.xml": reference });
  await tulis(pilihan, { "tiga.xml": reference.replace('level="60"', 'level="18"') });
  const { builds, unreadable } = await findBuilds({ pobDir, documents });
  assert.deepEqual(builds.map((b) => [b.name, b.className, b.level]).sort(), [["dua", "Monk", 60], ["satu", "Monk", 60], ["tiga", "Monk", 18]]);
  assert.deepEqual(unreadable, []);
});

test("subfolder dibaca sampai dua tingkat, file rusak dipisahkan, file lain diabaikan", async () => {
  const documents = await tulis(await folderBaru(), Object.fromEntries(Object.entries({
    "Monk é/satu dua.xml": reference, "a/b/dalam.xml": reference, "a/b/c/terlalu dalam.xml": reference,
    "rusak.xml": "<halo", "catatan.txt": "x",
  }).map(([name, text]) => [`${USER}/Builds/${name}`, text])));
  const { builds, unreadable } = await findBuilds({ pobDir: await folderBaru(), documents });
  assert.deepEqual(builds.map((b) => b.name).sort(), ["Monk é/satu dua", "a/b/dalam"].sort());
  assert.deepEqual(unreadable, ["rusak"]);
  assert.ok(builds.every((b) => Date.now() - b.savedAt < 60_000));
});

test("tanpa folder build hasilnya kosong", async () => {
  assert.deepEqual(await findBuilds({ pobDir: await folderBaru(), documents: await folderBaru() }), { builds: [], unreadable: [] });
});

test("token login di Settings.xml tidak pernah keluar", async () => {
  const documents = await tulis(await folderBaru(), { [`${USER}/Settings.xml`]: settings("Z:/tidak ada") });
  const keluar: string[] = [JSON.stringify(await findBuilds({ pobDir: await folderBaru(), documents }))];
  await tulis(documents, { [`${USER}/Settings.xml`]: "<PathOfBuilding2><Accounts lastToken=\"rahasia\"" });
  keluar.push(JSON.stringify(await findBuilds({ pobDir: await folderBaru(), documents })));
  assert.ok(keluar.every((text) => !text.includes("rahasia")));
});

/** Watches a build file with short waits, and records what happens. */
async function pantau(path: string) {
  const { signature } = await readBuild(path);
  const events: string[] = [];
  const stop = watchBuild(path, signature, {
    onChange: ({ xml }) => events.push(xml.length === reference.length ? "utuh" : `${xml.length} huruf`),
    onMissing: () => events.push("hilang"),
  }, { intervalMs: 40, stableMs: 200 });
  const tunggu = async (jumlah: number) => {
    for (let i = 0; events.length < jumlah && i < 100; i++) await jeda(50);
    await jeda(500); // nothing more may come
    return events;
  };
  return { stop, tunggu };
}
const jeda = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("file build yang ditulis bertahap dibaca sekali, utuh", async (t) => {
  const path = join(await tulis(await folderBaru(), { "a.xml": "<PathOfBuilding2></PathOfBuilding2>" }), "a.xml");
  const { stop, tunggu } = await pantau(path);
  t.after(stop);
  await writeFile(path, reference.slice(0, 5000));
  await jeda(400); // longer than the wait for a quiet file, but the end is missing
  await writeFile(path, reference);
  assert.deepEqual(await tunggu(1), ["utuh"]);
});

test("file build yang tetap rusak akhirnya dilaporkan apa adanya", async (t) => {
  const path = join(await tulis(await folderBaru(), { "a.xml": reference }), "a.xml");
  const { stop, tunggu } = await pantau(path);
  t.after(stop);
  await writeFile(path, "<rusak");
  assert.deepEqual(await tunggu(1), ["6 huruf"]);
});

test("file build yang dihapus lalu disimpan lagi", async (t) => {
  const path = join(await tulis(await folderBaru(), { "a.xml": reference }), "a.xml");
  const { stop, tunggu } = await pantau(path);
  t.after(stop);
  await unlink(path);
  assert.deepEqual(await tunggu(1), ["hilang"]);
  await writeFile(path, reference);
  assert.deepEqual(await tunggu(2), ["hilang", "utuh"]);
});

test("perubahan sebelum pemantauan dimulai tidak terlewat", async (t) => {
  const path = join(await tulis(await folderBaru(), { "a.xml": "<PathOfBuilding2></PathOfBuilding2>" }), "a.xml");
  const lama = await readBuild(path);
  await writeFile(path, reference);
  let jumlah = 0;
  const stop = watchBuild(path, lama.signature, { onChange: () => jumlah++, onMissing: () => {} }, { intervalMs: 40, stableMs: 100 });
  t.after(stop);
  await jeda(800);
  assert.equal(jumlah, 1);
});
