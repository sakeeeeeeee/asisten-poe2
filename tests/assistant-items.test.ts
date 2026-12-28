import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import type { CheckAnswer } from "../app/core/types.ts";
import { clipboardItem } from "../app/core/item-text.ts";
import { hashFiles, sampai, useKomputer } from "./assistant-helpers.ts";
import { kuat, pakai, reference, referensi, ubahPlayerStat } from "./fixtures/builds.ts";
import { bow, flask, flaskBagus, helmQuality10DenganRune, helmSoketKosong, helmTanpaQuality, jewel, mace, quarterstaff, ringBaseNgawur, ringFire30 } from "./fixtures/items.ts";
import { POB_DIR } from "./paths.ts";

const { siap } = useKomputer();

function berhasil(answer: CheckAnswer) {
  assert.ok(answer.ok, JSON.stringify(answer));
  return answer;
}

test("cek ring di build contoh memberi hasil per slot", async () => {
  const { app } = await siap(reference);
  const { verdict, result } = berhasil(await app.check(ringFire30));
  assert.equal(verdict.slots.length, 2);
  for (const { slot, after } of result.slots) {
    const expected = referensi.after[slot];
    assert.equal(after.FireResist, expected.FireResist);
    assert.ok(Math.abs(after.CombinedDPS - expected.CombinedDPS) < 1e-6);
  }

  // Another focus gives other scores.
  const seimbang = verdict.slots.map((s) => s.score);
  await app.setFocus("sakit");
  assert.equal(app.view.character!.focus, "sakit");
  assert.notDeepEqual(berhasil(await app.check(ringFire30)).verdict.slots.map((s) => s.score), seimbang);
});

test("item yang kalah karena belum diberi quality dan rune jadi TERGANTUNG", async () => {
  const lama = helmQuality10DenganRune.replace("+41 to maximum Life", "+101 to maximum Life");
  const baru = helmSoketKosong.replace("+41 to maximum Life", "+101 to maximum Life").replace("+30 to maximum Energy", "+1 to maximum Energy");
  const { app } = await siap(pakai(kuat, "Helmet", lama));
  await app.setFocus("tahan");
  const [slot] = berhasil(await app.check(baru)).verdict.slots;
  assert.ok(slot.score < -3, `nilai ${slot.score}`);
  assert.equal(slot.verdict, "TERGANTUNG");
  assert.match(slot.notes.join(), /Kalau diberi quality 10% dan Desert Rune seperti item lamamu, nilainya −?\+?\d+,\d%\./);
});

test("pesan yang bisa dimengerti untuk yang tidak bisa dicek", async () => {
  const { app } = await siap(kuat);
  const pesan = async (text: string) => {
    const answer = await app.check(text);
    assert.ok(!answer.ok);
    return answer.message;
  };
  assert.match(await pesan("halo dunia"), /^Teks ini bukan item\. .*Ctrl\+C/);
  assert.match(await pesan(ringBaseNgawur), /^PoB belum mengenal jenis item ini\. Yang bisa dicek: senjata/);
  const exalted = "Item Class: Stackable Currency\nRarity: Currency\nExalted Orb\n--------\nStack Size: 3/20\n";
  assert.match(await pesan(exalted), /Yang bisa dicek: senjata/);
  // Without its mods the numbers would be of another item.
  const belumDikenal = ringFire30.replace("Cinder Coil\n", "").replace("+30% to Fire Resistance", "Unidentified");
  assert.match(await pesan(belumDikenal), /belum diidentifikasi/);
  assert.match(await pesan(belumDikenal.replaceAll("\n", "\r\n")), /belum diidentifikasi/);
  assert.equal(berhasil(await app.check(jewel)).verdict.noSlot, "Passive tree-mu belum punya Jewel Socket yang diambil. Menurut data PoB, jewel ini belum bisa dipasang.");
  assert.equal(berhasil(await app.check(bow)).verdict.slots[0].reasons[0], "Ice Strike tidak bisa dipakai dengan item ini");
});

test("angka mesin yang beda dari angka tersimpan diberitahukan", async () => {
  const { app } = await siap(ubahPlayerStat(reference, "Life", 1.05));
  assert.match(app.view.notices.join(), /berbeda dari yang disimpan PoB: Life\b/);
  const { app: cocok } = await siap(reference);
  assert.deepEqual(cocok.view.notices, []);
});

test("resource disimpan per league", async () => {
  const { app } = await siap(kuat);
  assert.deepEqual(app.view.resources, { currency: {}, items: [] });
  assert.ok(app.view.craftNames.runes.includes("Desert Rune"));
  assert.ok(app.view.craftNames.essences.includes("Lesser Essence of the Body"));

  await app.setLeague("Standard");
  // All at once: none may undo another.
  const jawaban = await Promise.all([["Exalted", 3], ["Desert Rune", 2], ["Vaal", 1], ["Desert Rune", 4], ["Lesser Body Rune", 0]].map(([nama, n]) => app.setCount("Standard", nama as string, n as number)));
  assert.ok(jawaban.every((j) => j.ok));
  assert.deepEqual(app.view.resources, { currency: { Exalted: 3, Vaal: 1 }, items: [{ name: "Desert Rune", count: 4 }, { name: "Lesser Body Rune", count: 0 }] });
  await Promise.all([app.setCount("Standard", "Vaal", null), app.setCount("Standard", "Lesser Body Rune", null), app.setCount("Standard", "tidak ada", null)]);
  assert.deepEqual(app.view.resources, { currency: { Exalted: 3 }, items: [{ name: "Desert Rune", count: 4 }] });
  const exalted = () => app.view.resources.currency.Exalted;
  await app.setLeague("Hardcore");
  assert.equal(exalted(), undefined);
  await app.setLeague("Standard");
  assert.equal(exalted(), 3);
  assert.deepEqual(app.view.leagues, ["Hardcore", "Standard"]);
  for (const Exalted of [-1, 1.5, Number.NaN, "3" as unknown as number])
    assert.equal((await app.setCount("Standard", "Exalted", Exalted)).ok, false);
  assert.equal(exalted(), 3);
});

test("isi clipboard yang bukan item tidak tersimpan di mana pun", async () => {
  assert.equal(clipboardItem("password-rahasia-123", null), null);
  assert.equal(clipboardItem(ringFire30, null), ringFire30);
  assert.equal(clipboardItem(ringFire30, ringFire30), null);

  const { k, app } = await siap(kuat);
  await app.check("password-rahasia-123");
  await app.shelve("password-rahasia-123");
  assert.equal(app.view.shelf.length, 0);
  for (const path of Object.keys(await hashFiles(k.dataDir)))
    assert.ok(!(await readFile(path, "utf8")).includes("password-rahasia-123"), path);
});

test("tidak ada file PoB dan build yang berubah", async () => {
  const pob = await hashFiles(POB_DIR);
  const { k, app } = await siap(kuat);
  const builds = await hashFiles(k.documents);
  berhasil(await app.check(ringFire30));
  await app.shelve(ringFire30);
  await app.idle();
  await app.close();
  assert.deepEqual(await hashFiles(k.documents), builds);
  assert.deepEqual(await hashFiles(POB_DIR), pob);
});

test("jewel dan flask bisa disimpan di Rak, dan dinilai lagi saat karakternya berubah", async () => {
  const { k, app } = await siap(pakai(kuat, "Flask 1", flask));
  berhasil(await app.check(flaskBagus));
  assert.ok((await app.shelve(flaskBagus)).ok && (await app.shelve(jewel)).ok);
  await app.idle();
  const verdicts = () => app.view.shelf.map((item) => item.verdict?.slots[0]?.verdict ?? item.verdict?.noSlot);
  assert.equal(verdicts()[0], "PAKAI");
  assert.match(verdicts()[1]!, /Jewel Socket/);
  await k.simpan("monk", pakai(kuat, "Flask 1", flaskBagus));
  await sampai(app, (v) => v.shelf[0].verdict?.slots[0]?.verdict === "TERGANTUNG" && !v.busy);
  assert.ok(app.view.craft.status !== "busy" || (await app.idle(), true));
  assert.equal(app.view.craft.problem, null);
});

test("putusan seketika sama dengan putusan penuh, juga untuk item yang belum diberi quality dan rune", async () => {
  const { app } = await siap(kuat);
  for (const item of [ringFire30, flask, helmTanpaQuality, quarterstaff]) {
    const segera = await app.glance(item);
    if (segera) assert.deepEqual(segera, await app.check(item));
  }
  assert.ok(await app.glance(ringFire30), "ring biasa dijawab seketika");
  assert.deepEqual(await app.glance(ringBaseNgawur), await app.check(ringBaseNgawur));
  assert.equal(await app.glance(mace), null, "senjata jenis lain");
  // While the character changes there is nothing to compare with.
  const [segera] = await Promise.all([app.glance(ringFire30), app.edit([{ level: 61 }], "Naik")]);
  assert.ok(segera === null || segera.ok);
});
