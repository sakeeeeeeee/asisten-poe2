import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import type { Assistant } from "../app/assistant.ts";
import { bundledRules } from "../app/core/craft-rules.ts";
import type { Answer, Resources } from "../app/core/types.ts";
import { useKomputer } from "./assistant-helpers.ts";
import { kuat, pakai } from "./fixtures/builds.ts";
import { helmSoketKosong, ringImpor } from "./fixtures/items.ts";

// What the player chooses for the suggestions, the rules they import, and an app that has nothing to go on yet.

const { komputerBaru, buka, siap } = useKomputer();

const denganRare = pakai(kuat, "Ring 2", ringImpor);
const isi = (app: Assistant, currency: Resources["currency"], items: Resources["items"] = []) => app.setResources("", { currency, items });
const berhasil = (answer: Answer) => assert.ok(answer.ok, JSON.stringify(answer));

test("patch game lebih baru dari aturan: langkah berisiko hilang, dan labelnya muncul", async () => {
  const { app } = await siap(denganRare);
  await isi(app, { Chaos: 2, Exalted: 1 });
  berhasil(await app.setCraftOptions({ allowRiskyWorn: true, share: 50 }));
  await app.idle();
  const kinds = () => app.view.craft.suggestions.map((s) => s.kind);
  assert.deepEqual([app.view.craft.gamePatch, app.view.craft.rules.isOutdated, app.view.craft.share], [bundledRules.patch, false, 50]);
  assert.ok(app.view.craft.suggestions.length > 0);
  berhasil(await app.setCraftOptions({ gamePatch: "1.0.2" }));
  assert.equal(app.view.craft.rules.isOutdated, true);
  await app.idle();
  assert.ok(!kinds().includes("risky") && kinds().includes("random"));
  for (const salah of [{ gamePatch: "terbaru" }, { share: 33 as never }, { allowRiskyWorn: "ya" as never }]) assert.equal((await app.setCraftOptions(salah)).ok, false);
  assert.deepEqual([app.view.craft.gamePatch, app.view.craft.share], ["1.0.2", 50]);
});

test("aturan impor: rusak dan lebih tua ditolak, lebih baru dipakai dan bertahan", async () => {
  const { k, app } = await siap(kuat);
  const file = (ubah: object) => JSON.stringify({ ...bundledRules, ...ubah });
  const pesan = async (json: string) => { const a = await app.importRules(json); assert.ok(!a.ok); return a.message; };
  assert.match(await pesan("rusak"), /File ini tidak bisa dipakai.*Aturan yang lama tetap dipakai/);
  assert.match(await pesan(file({ patch: "x" })), /patch/);
  assert.match(await pesan(file({ checked: "2020-01-01" })), /lebih lama.*tidak dimasukkan/);
  assert.equal(app.view.craft.rules.checked, bundledRules.checked);
  berhasil(await app.importRules(file({ patch: "1.0.2", checked: "2030-01-01" })));
  assert.deepEqual([app.view.craft.rules.patch, app.view.craft.rules.checked, app.view.craft.gamePatch], ["1.0.2", "2030-01-01", "1.0.2"]);
  await app.setCraftOptions({ share: 10 });
  await app.close();
  const lagi = await buka(k);
  await lagi.ready;
  assert.deepEqual([lagi.view.craft.rules.patch, lagi.view.craft.share], ["1.0.2", 10]);
  await lagi.close();
  await writeFile(join(k.dataDir, "craft-rules.json"), "{rusak");
  const lain = await buka(k);
  await lain.ready;
  assert.equal(lain.view.craft.rules.patch, bundledRules.patch);
});

test("data Tahap 1 tanpa pilihan craft tetap terbuka", async () => {
  const { k, app } = await siap(kuat);
  await app.close();
  const path = join(k.dataDir, "state.json");
  const { craft: _craft, ...lama } = JSON.parse(await readFile(path, "utf8"));
  await writeFile(path, JSON.stringify(lama));
  const lagi = await buka(k);
  await lagi.ready;
  const { share, allowRiskyWorn, gamePatch } = lagi.view.craft;
  assert.deepEqual([share, allowRiskyWorn, gamePatch, lagi.view.notices], [25, false, bundledRules.patch, []]);
});

test("tanpa PoB atau skill utama tidak ada saran dan tidak ada error", async () => {
  const kosong = await buka(await komputerBaru());
  await kosong.ready;
  await isi(kosong, { Exalted: 3 });
  await kosong.idle();
  assert.deepEqual([kosong.view.craft.suggestions, kosong.view.craft.problem, kosong.view.craft.hint], [[], null, null]);

  const k = await komputerBaru();
  await k.pasangPob();
  await k.simpan("monk", denganRare);
  const app = await buka(k);
  await app.ready;
  await app.addCharacter(k.buildPath("monk"));
  await isi(app, { Exalted: 3 });
  await app.idle();
  assert.deepEqual([app.view.setup, app.view.craft.suggestions, app.view.craft.problem], ["skill", [], null]);
});

test("helm dengan soket kosong mendapat saran rune", async () => {
  const { app } = await siap(pakai(kuat, "Helmet", helmSoketKosong));
  await isi(app, { Vaal: 2 }, [{ name: "Desert Rune", count: 2 }]);
  await app.idle();
  const s = app.view.craft.suggestions.find((s) => s.itemId === "worn:Helmet")!;
  assert.deepEqual([s.kind, s.facts.now, s.facts.cost], ["certain", "Soketnya kosong", "1 dari 2 Desert Rune"]);
  assert.match(s.facts.result, /Fire Resistance −?\d+% → −?\d+%/);
  assert.match(app.view.craft.notAdvised!, /^Vaal Orb, karena/);
});
