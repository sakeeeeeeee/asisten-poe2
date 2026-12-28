import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { encodeBuildCode } from "../app/core/build-code.ts";
import type { LevelUpPlan, View } from "../app/core/types.ts";
import { Assistant } from "../app/assistant.ts";
import { sampai, useKomputer } from "./assistant-helpers.ts";
import { denganMod, dukung, kuat } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";

// The player tells the app what changed in the game, instead of importing the character again.

const { komputerBaru, buka, siap } = useKomputer();
const build = dukung(kuat, "Ice Strike", "Rapid Attacks I");
const karakter = (app: Assistant) => app.view.character!;
const angka = (app: Assistant) => [karakter(app).info.level, karakter(app).info.passivePoints, Math.round(karakter(app).info.dps.value! * 100)];
async function rencana(app: Assistant): Promise<LevelUpPlan> {
  const answer = await app.planLevelUp();
  assert.ok(answer.ok, JSON.stringify(answer));
  return answer.plan;
}

test("perubahan dicatat di aplikasi, sama dengan janjinya, dan file PoB tidak disentuh", async () => {
  const { k, app } = await siap(build);
  assert.deepEqual([karakter(app).isEdited, karakter(app).undo], [false, null]);
  const semula = karakter(app).info;
  const { passives, support, gem } = await rencana(app);
  const p = passives.find((x) => !x.hasAttributes) ?? passives[0];
  const dipilih = p.hasAttributes ? { attribute: "Dex" as const } : {};
  assert.deepEqual(await app.edit([{ take: p.id, ...dipilih }], `Passive ${p.name} diambil`), { ok: true });
  assert.equal(karakter(app).info.passivePoints, semula.passivePoints + p.points);
  if (!p.hasAttributes) assert.ok(Math.abs((karakter(app).info.dps.value! / semula.dps.value! - 1) * 100 - p.dpsChange!) < 0.06);
  assert.deepEqual([karakter(app).isEdited, karakter(app).undo], [true, `Passive ${p.name} diambil`]);

  const sebelum = karakter(app).info.dps.value!;
  const [s] = support!.additions;
  assert.deepEqual(await app.edit([{ addSupport: s.id }], "Support"), { ok: true });
  assert.ok(karakter(app).info.gems.includes(s.name) && karakter(app).info.dps.value! > sebelum);
  assert.deepEqual(await app.edit([{ gemLevel: gem!.levels[0].level }], "Gem"), { ok: true });
  assert.deepEqual(await app.edit([{ level: 61 }], "Level 61"), { ok: true });
  assert.equal(karakter(app).info.level, 61);
  // The history says what changed, and there is no question about the main skill.
  assert.equal(karakter(app).history.length, 5);
  assert.deepEqual([karakter(app).skillQuestion, app.view.notices, app.view.setup], [null, [], "done"]);
  assert.equal(await readFile(k.buildPath("monk"), "utf8"), build);

  // Also after the app was closed, although the file of PoB is still there.
  const akhir = angka(app);
  await app.close();
  const lagi = await buka(k);
  await lagi.ready;
  assert.deepEqual([angka(lagi), karakter(lagi).undo, karakter(lagi).isEdited, lagi.view.notices], [akhir, "Level 61", true, []]);
});

test("batalkan, langkah demi langkah, juga setelah aplikasi ditutup", async () => {
  const { k, app } = await siap(build);
  const semula = angka(app);
  const savedAt = karakter(app).savedAt;
  await app.shelve(ringFire30);
  await app.idle();
  const { id, itemName: nama } = app.view.shelf[0];
  assert.deepEqual(await app.edit([{ wear: ringFire30, place: "Ring 1" }], "Ring dipakai", id), { ok: true });
  assert.equal(app.view.shelf.length, 0, "item yang dipakai keluar dari Rak");
  assert.equal(karakter(app).info.gear.find((g) => g.slot === "Ring 1")!.name, nama);
  const denganRing = angka(app);
  await app.edit([{ level: 61 }], "Level 61");
  await app.close();

  const lagi = await buka(k);
  await lagi.ready;
  assert.deepEqual(await lagi.undo(), { ok: true });
  assert.deepEqual([angka(lagi), karakter(lagi).undo, karakter(lagi).history.length], [denganRing, "Ring dipakai", 2]);
  assert.deepEqual(await lagi.undo(), { ok: true });
  assert.deepEqual([angka(lagi), karakter(lagi).undo, karakter(lagi).isEdited, karakter(lagi).savedAt], [semula, null, false, savedAt]);
  assert.deepEqual([lagi.view.shelf.map((x) => x.id), karakter(lagi).history.length], [[id], 1]);
  assert.deepEqual(await lagi.undo(), { ok: false, message: "Tidak ada perubahan yang bisa dibatalkan." });
});

test("paling banyak sepuluh ke belakang", async () => {
  const { app } = await siap(build);
  for (let level = 61; level <= 72; level++) await app.edit([{ level }], `Level ${level}`);
  let banyak = 0;
  while ((await app.undo()).ok) banyak++;
  assert.deepEqual([banyak, karakter(app).info.level], [10, 62]);
});

test("impor baru dari PoB menggantikan yang dicatat di aplikasi, dan pemain diberi tahu", async () => {
  const { k, app } = await siap(build);
  await app.edit([{ level: 61 }], "Level 61");
  await k.simpan("monk", denganMod(build, "+7 to maximum Life"));
  await sampai(app, (v: View) => v.character!.info.level === 60 && !v.busy);
  assert.deepEqual([karakter(app).isEdited, karakter(app).undo], [false, null]);
  assert.match(app.view.notices.join(), /memakai impor dari PoB, .*Yang kamu catat di aplikasi sebelum itu tidak dipakai lagi/);
  // The next change is about this version, so the message has done its work.
  await app.edit([{ level: 62 }], "Level 62");
  assert.deepEqual(app.view.notices, []);
  await app.close();

  // Saved in PoB while the app was closed.
  await k.simpan("monk", denganMod(build, "+9 to maximum Life"));
  const lagi = await buka(k);
  await lagi.ready;
  assert.deepEqual([karakter(lagi).info.level, karakter(lagi).isEdited], [60, false]);
  assert.match(lagi.view.notices.join(), /impor dari PoB/);
});

test("yang tidak bisa dicatat tidak mengubah apa-apa", async () => {
  const { app } = await siap(build);
  const semula = angka(app);
  for (const salah of [[{ take: 1 }], [{ level: 61 }, { gemLevel: 40 }], [{ wear: ringFire30, place: "Helmet" }]]) {
    const answer = await app.edit(salah, "salah");
    assert.ok(!answer.ok && /tidak bisa dicatat/.test(answer.message), JSON.stringify(answer));
  }
  assert.deepEqual([angka(app), karakter(app).undo, karakter(app).history.length], [semula, null, 1]);
  assert.ok((await app.check(ringFire30)).ok);
  const kosong = await buka(await komputerBaru());
  await kosong.ready;
  assert.equal((await kosong.edit([{ level: 2 }], "x")).ok, false);
});

test("karakter dari kode build juga bisa diubah", async () => {
  const k = await komputerBaru();
  await k.pasangPob();
  const app = await buka(k);
  await app.ready;
  const ringkasan = await app.previewImport(encodeBuildCode(build));
  assert.ok(ringkasan.ok);
  await app.applyImport(ringkasan.preview.id, "Monk");
  await app.confirmSkill({ kind: "skill", name: "Ice Strike", nth: 1 });
  await app.edit([{ level: 61 }], "Level 61");
  await app.close();
  const lagi = await buka(k);
  await lagi.ready;
  assert.deepEqual([karakter(lagi).info.level, lagi.view.notices], [61, []]);
});

test("passive dicari menurut nama atau efeknya", async () => {
  const { app } = await siap(build);
  const { passives: dekat } = await rencana(app);
  const cari = async (kata: string) => {
    const answer = await app.findPassives(kata);
    assert.ok(answer.ok, JSON.stringify(answer));
    return answer;
  };
  const { passives, more } = await cari(dekat[0].name.toUpperCase());
  assert.deepEqual([passives[0].id, passives[0].name, passives[0].points, passives[0].isTaken], [dekat[0].id, dekat[0].name, dekat[0].points, false]);
  assert.ok(more >= 0);
  const banyak = await cari("attack damage");
  assert.ok(banyak.passives.length === 12 && banyak.more > 0);
  assert.deepEqual((await cari("  ")).passives, []);
  assert.deepEqual((await cari("kambing")).passives, []);
  // What the character has can be given back.
  await app.edit([{ take: dekat[0].id, attribute: "Str" }], "x");
  const [punya] = (await cari(dekat[0].name)).passives;
  assert.deepEqual([punya.isTaken, punya.points], [true, 1]);
  assert.deepEqual(await app.edit([{ refund: punya.id }], "y"), { ok: true });
});
