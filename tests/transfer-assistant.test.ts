import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { decodeBuildCode, encodeBuildCode } from "../app/core/build-code.ts";
import type { Assistant } from "../app/assistant.ts";
import type { ImportPreview } from "../app/core/types.ts";
import { useKomputer } from "./assistant-helpers.ts";
import { denganMod, dukung, gantiSkill, kuat, reference } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";
import { POB_DIR } from "./paths.ts";

// Builds in and out without the window of PoB.

const { komputerBaru, buka, siap } = useKomputer();
const karakter = (app: Assistant) => app.view.character!;
async function tinjau(app: Assistant, text: string, file?: string): Promise<ImportPreview> {
  const answer = await app.previewImport(text, file);
  assert.ok(answer.ok, JSON.stringify(answer));
  return answer.preview;
}
const ditolak = async (app: Assistant, text: string, pesan: RegExp) => {
  const answer = await app.previewImport(text);
  assert.ok(!answer.ok);
  assert.match(answer.message, pesan);
};
const naik = kuat.replace('level="60"', 'level="61"');

test("impor pertama, dari kode, di aplikasi yang baru dipasang", async () => {
  const k = await komputerBaru();
  k.bundled = POB_DIR;
  const app = await buka(k);
  await app.ready;
  await ditolak(app, "bukan kode", /bukan build PoE2/);
  const preview = await tinjau(app, encodeBuildCode(reference));
  assert.deepEqual([preview.from, preview.title, preview.changes, preview.isSameClass, preview.versions], ["kode", "Monk level 60", null, false, 1]);
  assert.deepEqual(preview.numbers.map(({ name, now }) => [name, now]), [["DPS", null], ["Life", null], ["Energy Shield", null]]);
  assert.ok(preview.numbers[1].then! > 0);
  assert.equal(app.view.characters.length, 0, "meninjau belum menambah apa pun");

  assert.deepEqual(await app.applyImport(preview.id, "  "), { ok: true });
  assert.deepEqual([app.view.setup, karakter(app).name], ["skill", "Monk level 60"]);
  await app.confirmSkill({ kind: "skill", name: "Ice Strike", nth: 1 });
  assert.equal(app.view.setup, "done");
  assert.equal((await app.applyImport(preview.id, "Lagi")).ok, false, "satu ringkasan untuk satu impor");
});

test("memperbarui karakter: perubahannya dilihat dulu, dan bisa dibatalkan", async () => {
  const { k, app } = await siap(kuat);
  await app.shelve(ringFire30);
  await app.edit([{ wear: ringFire30, place: "Ring 1" }], "Ring");
  const semula = karakter(app).info;
  const preview = await tinjau(app, dukung(naik, "Ice Strike", "Rapid Attacks I"), "monk baru.xml");
  assert.deepEqual([preview.from, preview.isSameClass], ["berkas monk baru.xml", true]);
  const [level, ring, support] = preview.changes!;
  assert.equal(level, "Level 60 → 61");
  assert.match(ring, /^Ring 1: /);
  assert.equal(support, "Support Ice Strike: + Rapid Attacks I");
  assert.equal(preview.changes!.length, 3);
  const dps = preview.numbers.find(({ name }) => name === "DPS")!;
  assert.equal(dps.now, semula.dps.value);
  assert.ok(dps.then! > 0);
  assert.deepEqual(karakter(app).info, semula, "meninjau tidak mengubah apa pun");

  assert.deepEqual(await app.applyImport(preview.id, null), { ok: true });
  assert.equal(app.view.characters.length, 1);
  assert.deepEqual([karakter(app).info.level, karakter(app).info.dps.value, karakter(app).undo, karakter(app).isEdited], [61, dps.then, "Impor dari berkas monk baru.xml", true]);
  assert.equal(app.view.shelf.length, 1, "Rak tidak ikut berubah");
  assert.equal(await readFile(k.buildPath("monk"), "utf8"), kuat, "file PoB tidak disentuh");

  assert.deepEqual(await app.undo(), { ok: true });
  assert.deepEqual([karakter(app).info.level, karakter(app).info.gear, karakter(app).undo], [60, semula.gear, "Ring"]);
});

test("build yang sama tidak punya perubahan", async () => {
  const { app } = await siap(kuat);
  assert.deepEqual((await tinjau(app, encodeBuildCode(kuat))).changes, []);
  // Also after the app itself has written the build.
  await app.edit([{ level: 61 }], "Level 61");
  const { text } = await app.exportBuild("code") as { ok: true; text: string };
  assert.deepEqual((await tinjau(app, text)).changes, []);
});

test("skill utama yang tidak ada di build baru ditanyakan, dan batalkan mengembalikannya", async () => {
  const { app } = await siap(kuat);
  const preview = await tinjau(app, gantiSkill(kuat, "Spark"));
  assert.ok(preview.changes!.includes("Skill yang dihitung: Ice Strike → Spark"));
  await app.applyImport(preview.id, null);
  assert.deepEqual([app.view.setup, karakter(app).skillQuestion], ["skill", "missing"]);
  await app.confirmSkill({ kind: "skill", name: "Spark", nth: 1 });
  assert.equal(karakter(app).skillLabel, "Spark");
  assert.deepEqual(await app.undo(), { ok: true });
  assert.deepEqual([karakter(app).skillLabel, karakter(app).skillQuestion, app.view.setup], ["Ice Strike", null, "done"]);
});

test("karakter yang berubah setelah ringkasannya dibaca tidak tertimpa", async () => {
  const { app } = await siap(kuat);
  const preview = await tinjau(app, naik);
  await app.edit([{ wear: ringFire30, place: "Ring 1" }], "Ring");
  const answer = await app.applyImport(preview.id, null);
  assert.ok(!answer.ok && /baru saja berubah/.test(answer.message));
  assert.equal(karakter(app).undo, "Ring");
  // As a new character it does not take anything away.
  assert.deepEqual(await app.applyImport(preview.id, "Baru"), { ok: true });
  assert.deepEqual(app.view.characters.map(({ name }) => name), ["monk", "Baru"]);
});

test("class lain, build rusak, dan passive tree patch lama", async () => {
  const { app } = await siap(kuat);
  const { xml } = { xml: kuat.replace('className="Monk"', 'className="Witch"') };
  assert.ok((await app.previewImport(xml)).ok);
  await ditolak(app, "<PathOfBuilding2><Build/></PathOfBuilding2>", /tidak bisa dibuka mesin hitung/);
  await ditolak(app, kuat.replaceAll('treeVersion="1_0"', 'treeVersion="0_3"'), /patch lama/);
  assert.equal(karakter(app).info.level, 60);
  assert.ok((await app.check(ringFire30)).ok, "mesinnya masih punya karakter pemain");
});

test("link dibaca dari situsnya, dan kegagalannya dijelaskan", async () => {
  const minta: string[] = [];
  let jawab = () => new Response(encodeBuildCode(naik));
  const { app } = await siap(kuat, { fetch: (async (url: string) => (minta.push(url), jawab())) as unknown as typeof fetch });
  const preview = await tinjau(app, "https://pobb.in/AbC123");
  assert.deepEqual([preview.from, preview.changes], ["link pobb.in", ["Level 60 → 61"]]);
  assert.deepEqual(minta, ["https://pobb.in/AbC123/raw"]);
  jawab = () => new Response("", { status: 404 });
  await ditolak(app, "https://poe2db.tw/pob/x", /Tidak ada build di link itu/);
  jawab = () => { throw new TypeError("fetch failed"); };
  await ditolak(app, "https://pobb.in/x", /Periksa internetmu/);
  await ditolak(app, "https://maxroll.gg/poe2/pob/x", /salin kode PoB-nya/);
  assert.equal(minta.length, 3, "situs lain tidak dibuka");
  // A file is never taken for a link.
  assert.equal((await app.previewImport("https://pobb.in/x", "x.txt")).ok, false);
  assert.equal(minta.length, 3);
});

test("ekspor sesuai catatan di aplikasi", async () => {
  const { app } = await siap(denganMod(kuat, "+3 to maximum Life"));
  await app.edit([{ level: 61 }], "Level 61");
  const ekspor = async (kind: "code" | "pob" | "game") => {
    const answer = await app.exportBuild(kind);
    assert.ok(answer.ok, JSON.stringify(answer));
    return answer;
  };
  const [kode, pob, game] = [await ekspor("code"), await ekspor("pob"), await ekspor("game")];
  assert.equal(decodeBuildCode(kode.text), pob.text);
  assert.match(pob.text, /<PathOfBuilding2>[^]*level="61"/);
  assert.deepEqual([pob.fileName, game.fileName], ["monk level 61.xml", "monk level 61.build"]);
  assert.equal(JSON.parse(game.text).name, "monk");
  assert.equal((await app.exportBuild("apa" as "pob")).ok, false);

  const kosong = await buka(await komputerBaru());
  await kosong.ready;
  assert.equal((await kosong.exportBuild("code")).ok, false);
});

test("nama karakter menjadi nama berkas yang boleh di Windows", async () => {
  const { app } = await siap(kuat);
  const { id } = await tinjau(app, reference);
  await app.applyImport(id, 'a/b\\c:d*?"<>|. ');
  await app.confirmSkill({ kind: "skill", name: "Ice Strike", nth: 1 });
  const answer = await app.exportBuild("pob");
  assert.ok(answer.ok);
  assert.equal(answer.fileName, "a b c d level 60.xml");
});
