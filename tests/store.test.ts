import assert from "node:assert/strict";
import { appendFile, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import type { Character, Snapshot } from "../app/core/types.ts";
import { Store } from "../app/data/store.ts";

let root: string;
let dir: string;
let count = 0;
before(async () => (root = await mkdtemp(join(tmpdir(), "simpanan é "))));
beforeEach(() => (dir = join(root, String(++count), "Asisten PoE2")));
after(() => rm(root, { recursive: true, force: true }));

const monk: Character = {
  id: "monk-1", name: "strongest", source: { kind: "file", path: "C:/Builds/strongest.xml" },
  skill: { kind: "skill", name: "Ice Strike", nth: 1 }, fileSkill: null, focus: "seimbang", league: "",
};
const snapshot = (savedAt: number): Snapshot => ({
  savedAt, level: 18, skill: "Ice Strike", dps: { value: 52, kind: "skill" }, stats: {} as Snapshot["stats"], gear: [],
});

test("data tetap ada setelah dibuka lagi", async () => {
  const s = await Store.open(dir);
  assert.deepEqual([s.state.characters, s.notice], [[], null]);
  await s.update((state) => {
    state.characters.push(monk);
    state.activeId = monk.id;
    state.resources["Standard"] = { currency: { Exalted: 3 }, items: [{ name: "Desert Rune", count: 2 }] };
  });
  const lagi = await Store.open(dir);
  assert.deepEqual(lagi.state, s.state);
  assert.equal(lagi.notice, null);
});

test("aturan currency yang diimpor tetap ada, di luar state.json", async () => {
  const s = await Store.open(dir);
  assert.equal(await s.loadRules(), null);
  await s.saveRules('{"patch":"1.0.2"}');
  assert.equal(await (await Store.open(dir)).loadRules(), '{"patch":"1.0.2"}');
});

test("state.json rusak: cadangan dipakai dan file rusak disimpan", async () => {
  const s = await Store.open(dir);
  await s.update((state) => void state.characters.push(monk));
  await s.update((state) => void (state.activeId = monk.id));
  for (const rusak of ["{rusak", "null", '{"schema":1}']) {
    await writeFile(join(dir, "state.json"), rusak);
    const lagi = await Store.open(dir);
    assert.deepEqual(lagi.state.characters, [monk], rusak);
    assert.match(lagi.notice!, /cadangan/);
    await lagi.update(() => {});
  }
  assert.equal((await readdir(dir)).filter((name) => name.startsWith("state.rusak-")).length, 3);
});

test("state.json dan cadangannya rusak: mulai kosong, tidak ada yang dihapus", async () => {
  const s = await Store.open(dir);
  await s.update((state) => void state.characters.push(monk));
  await writeFile(join(dir, "state.json"), "{rusak");
  await writeFile(join(dir, "state.bak.json"), "{rusak juga");
  const lagi = await Store.open(dir);
  assert.deepEqual(lagi.state.characters, []);
  assert.match(lagi.notice!, /tidak bisa dibaca/);
  assert.equal((await readdir(dir)).filter((name) => name.startsWith("state.rusak-")).length, 2);
});

test("penulisan yang terputus di antara dua langkah tidak menghilangkan data", async () => {
  const s = await Store.open(dir);
  await s.update((state) => void state.characters.push(monk));
  await rename(join(dir, "state.json"), join(dir, "state.bak.json"));
  const lagi = await Store.open(dir);
  assert.deepEqual([lagi.state.characters.length, lagi.notice], [1, null]);
});

test("banyak perubahan sekaligus tidak saling menimpa", async () => {
  const s = await Store.open(dir);
  await Promise.all(Array.from({ length: 20 }, (_, i) =>
    s.update((state) => void state.shelf.push({ id: String(i), characterId: "monk-1", text: "x", addedAt: i }))));
  assert.equal((await Store.open(dir)).state.shelf.length, 20);
});

test("riwayat terbaru dulu, versi yang sama tidak dicatat dua kali", async () => {
  const s = await Store.open(dir);
  for (const savedAt of [100, 200, 200, 300]) await s.addSnapshot("monk-1", snapshot(savedAt));
  assert.deepEqual((await s.history("monk-1")).map((h) => h.savedAt), [300, 200, 100]);
  assert.deepEqual(await s.history("lain"), []);
});

test("skill lain untuk versi yang sama menggantikan catatannya", async () => {
  const s = await Store.open(dir);
  await s.addSnapshot("monk-1", snapshot(100));
  await s.addSnapshot("monk-1", snapshot(200));
  await s.addSnapshot("monk-1", { ...snapshot(200), skill: "Spark" });
  assert.deepEqual((await s.history("monk-1")).map((h) => [h.savedAt, h.skill]), [[200, "Spark"], [100, "Ice Strike"]]);
});

test("baris riwayat yang terpotong dilewati, sisanya terbaca", async () => {
  const s = await Store.open(dir);
  await s.addSnapshot("monk-1", snapshot(100));
  await appendFile(join(dir, "history", "monk-1.jsonl"), '\n{"savedAt":150,"lev'); // the app was stopped while writing
  await s.addSnapshot("monk-1", snapshot(200));
  assert.deepEqual((await s.history("monk-1")).map((h) => h.savedAt), [200, 100]);
});

test("build terakhir disimpan per karakter", async () => {
  const s = await Store.open(dir);
  assert.equal(await s.loadXml("monk-1"), null);
  await s.saveXml("monk-1", "<PathOfBuilding2/>");
  assert.equal(await (await Store.open(dir)).loadXml("monk-1"), "<PathOfBuilding2/>");
});

test("data dari aplikasi yang lebih baru tidak ditimpa", async () => {
  const s = await Store.open(dir);
  await s.update(() => {});
  const baru = JSON.stringify({ ...s.state, schema: 2 });
  await writeFile(join(dir, "state.json"), baru);
  await assert.rejects(Store.open(dir), { code: "newer_state" });
  assert.equal(await readFile(join(dir, "state.json"), "utf8"), baru);
});
