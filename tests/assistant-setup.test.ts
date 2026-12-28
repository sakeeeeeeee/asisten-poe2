import assert from "node:assert/strict";
import { cp, mkdir, open, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { encodeBuildCode } from "../app/core/build-code.ts";
import type { CheckAnswer } from "../app/core/types.ts";
import { sampai, useKomputer } from "./assistant-helpers.ts";
import { kuat, reference, tambahSkill } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";
import { POB_DIR } from "./paths.ts";

const { komputerBaru, buka, siap } = useKomputer();
const ICE_STRIKE = { kind: "skill", name: "Ice Strike", nth: 1 } as const;

function berhasil(answer: CheckAnswer) {
  assert.ok(answer.ok, JSON.stringify(answer));
  return answer;
}

test("panduan maju langkah demi langkah", async () => {
  const k = await komputerBaru();
  const app = await buka(k);
  await app.ready;
  assert.deepEqual([app.view.setup, app.view.pob.kind], ["pob", "missing"]);

  await k.pasangPob();
  await app.rescan();
  assert.deepEqual([app.view.setup, app.view.pob.kind], ["build", "ok"]);

  await k.simpan("strongest", reference);
  await app.rescan();
  assert.equal(app.view.setup, "character");
  assert.deepEqual(app.view.builds.map((b) => [b.name, b.className, b.level]), [["strongest", "Monk", 60]]);

  assert.deepEqual(await app.addCharacter(k.buildPath("strongest")), { ok: true });
  assert.equal(app.view.setup, "skill");
  assert.equal(app.view.character!.skillQuestion, "first");
  assert.deepEqual(await app.check(ringFire30), { ok: false, message: "Pilih dulu skill utamamu di Karakterku." });
  const daftar = await app.skillDps();
  assert.ok(daftar.find((s) => s.name === "Ice Strike")!.dps.value! > 0);

  assert.deepEqual(await app.confirmSkill(ICE_STRIKE), { ok: true });
  assert.equal(app.view.setup, "done");
  assert.deepEqual([app.view.character!.name, app.view.character!.skillLabel], ["strongest", "Ice Strike"]);
  assert.equal(app.view.character!.history.length, 1);
  await app.close();

  // Next week: everything is still there, without questions.
  const lagi = await buka(k);
  await lagi.ready;
  assert.deepEqual([lagi.view.setup, lagi.view.character!.name, lagi.view.character!.history.length], ["done", "strongest", 1]);
  berhasil(await lagi.check(ringFire30));
});

test("dengan mesin yang disertakan, PoB tidak perlu dipasang", async () => {
  const k = await komputerBaru();
  k.bundled = POB_DIR;
  const app = await buka(k);
  await app.ready;
  assert.deepEqual([app.view.setup, app.view.pob, app.view.hasPob], ["build", { kind: "ok", dir: POB_DIR, version: "0.28.1", isBundled: true }, false]);
  // Copies that an older version of the app made are gone.
  await app.idle();
  assert.deepEqual(await readdir(join(k.dataDir, "pob")), []);

  // A build in the usual folder is found without PoB, for example from another computer.
  await k.simpan("monk", kuat);
  await app.rescan();
  assert.deepEqual([app.view.setup, app.view.builds.map((b) => b.name)], ["character", ["monk"]]);
  await app.addCharacter(k.buildPath("monk"));
  await app.confirmSkill(ICE_STRIKE);
  berhasil(await app.check(ringFire30));
  assert.deepEqual(app.view.notices, []);

  // PoB is installed later, and removed again.
  await k.pasangPob();
  await app.rescan();
  assert.deepEqual([app.view.hasPob, app.view.pob.kind === "ok" && app.view.pob.isBundled], [true, true]);
  await rm(k.pobDir);
  await app.rescan();
  assert.deepEqual([app.view.hasPob, app.view.setup], [false, "done"]);
  berhasil(await app.check(ringFire30));
});

test("kode build ditempel sebagai cadangan", async () => {
  const k = await komputerBaru();
  await k.pasangPob();
  const app = await buka(k);
  await app.ready;
  const ringkasan = await app.previewImport(encodeBuildCode(reference));
  assert.ok(ringkasan.ok);
  assert.deepEqual(await app.applyImport(ringkasan.preview.id, "Monk"), { ok: true });
  await app.confirmSkill(ICE_STRIKE);
  assert.ok(Date.now() - app.view.character!.savedAt < 60_000);
  await app.close();
  const lagi = await buka(k);
  await lagi.ready;
  assert.deepEqual([lagi.view.setup, lagi.view.character!.info.level], ["done", 60]);
});

test("file yang bukan build tidak jadi karakter", async () => {
  const k = await komputerBaru();
  await k.pasangPob();
  await k.simpan("rusak", reference.replace('treeVersion="1_0"', 'treeVersion="9_9"'));
  const app = await buka(k);
  await app.ready;
  const answer = await app.addCharacter(k.buildPath("rusak"));
  assert.ok(!answer.ok && /PoB tidak bisa membuka build ini/.test(answer.message));
  assert.deepEqual([app.view.characters, app.view.setup], [[], "character"]);
});

test("beberapa karakter, satu yang aktif", async () => {
  const { k, app } = await siap(kuat);
  await k.simpan("kedua", tambahSkill(reference, "Spark").replace('level="60"', 'level="61"'));
  await app.shelve(ringFire30);
  await app.addCharacter(k.buildPath("kedua"));
  await app.confirmSkill({ kind: "skill", name: "Spark", nth: 1 });
  assert.deepEqual([app.view.characters.length, app.view.character!.info.level, app.view.shelf.length], [2, 61, 0]);
  assert.equal(app.view.character!.skillLabel, "Spark");

  // The same file is the same character.
  await app.addCharacter(k.buildPath("monk"));
  assert.deepEqual([app.view.characters.length, app.view.character!.name, app.view.character!.skillLabel, app.view.shelf.length], [2, "monk", "Ice Strike", 1]);

  await app.removeCharacter(app.view.character!.id);
  assert.deepEqual([app.view.characters.length, app.view.character!.name], [1, "kedua"]);
  assert.equal(await readFile(k.buildPath("monk"), "utf8"), kuat);
});

test("mesin tidak mengunci file PoB, supaya PoB bisa memperbarui diri", async () => {
  const k = await komputerBaru();
  await cp(POB_DIR, k.pobDir, { recursive: true });
  await rm(join(k.dataDir, "pob", "0.28.1")); // the app makes its own copy
  await k.simpan("monk", kuat);
  const app = await buka(k);
  await sampai(app, (v) => /hanya sekali/.test(v.busy ?? ""));
  await app.ready;
  await app.addCharacter(k.buildPath("monk"));
  await app.confirmSkill(ICE_STRIKE);
  berhasil(await app.check(ringFire30));
  // PoB's updater opens every file like this, and tries for ever when it cannot.
  for (const name of ["lua51.dll", "lua-utf8.dll", "zlib1.dll", "Launch.lua"]) await (await open(join(k.pobDir, name), "r+")).close();
  assert.deepEqual(app.view.notices, []);
});

test("salinan PoB yang tidak bisa dibuat diberitahukan, aplikasi tetap jalan", async () => {
  const k = await komputerBaru();
  await k.pasangPob();
  await k.simpan("monk", kuat);
  // A file where the folder for the copies has to come.
  await rm(join(k.dataDir, "pob"), { recursive: true });
  await writeFile(join(k.dataDir, "pob"), "");
  const app = await buka(k);
  await app.ready;
  await app.addCharacter(k.buildPath("monk"));
  await app.confirmSkill(ICE_STRIKE);
  assert.match(app.view.notices.join(), /Salinan PoB tidak bisa dibuat.*tutup dulu aplikasi ini sebelum memperbarui PoB/i);
  berhasil(await app.check(ringFire30));
});

test("data dari aplikasi yang lebih baru: berhenti sebelum mengubah apa pun", async () => {
  const { k, app } = await siap(kuat);
  await app.close();
  const path = join(k.dataDir, "state.json");
  await writeFile(path, JSON.stringify({ ...JSON.parse(await readFile(path, "utf8")), schema: 2 }));
  await assert.rejects(buka(k), { code: "newer_state" });
});

test("PoB baru yang dipasang pemain dipakai saat aplikasi dibuka lagi, dan gear yang tidak dikenal memberi tahu game-nya lebih baru", async () => {
  const k = await komputerBaru();
  k.bundled = POB_DIR;
  const app = await buka(k);
  await app.ready;
  assert.deepEqual(await app.createCharacter({ name: "Baru", className: "Monk", level: 5, act: 1 }), { ok: true });
  assert.deepEqual([app.view.pob.kind === "ok" && app.view.pob.version, app.health.data.hasUnknown], ["0.28.1", false]);
  const { ok } = await app.check("Item Class: Stackable Currency\nRarity: Currency\nOrb of Masa Depan\n--------\nStack Size: 1/20\n");
  assert.deepEqual([ok, app.health.data.hasUnknown], [false, false]);
  const baru = await app.check("Item Class: Boots\nRarity: Normal\nSepatu Masa Depan\n--------\nItem Level: 80\n");
  assert.ok(!baru.ok && /pasang Path of Building PoE2 yang terbaru/.test(baru.message));
  assert.equal(app.health.data.hasUnknown, true);
  await app.close();

  // A release of later: the same program with another number, in the folder where PoB installs itself.
  await mkdir(k.pobDir, { recursive: true });
  for (const entry of await readdir(POB_DIR, { withFileTypes: true })) {
    const [from, to] = [join(POB_DIR, entry.name), join(k.pobDir, entry.name)];
    if (entry.name === "manifest.xml") await writeFile(to, (await readFile(from, "utf8")).replace(/number="0\.28\.1"/, 'number="0.29.0"'));
    else if (entry.isDirectory()) await symlink(from, to, "junction");
    else await cp(from, to);
  }
  const lagi = await buka(k);
  await lagi.ready;
  assert.deepEqual(lagi.view.pob.kind === "ok" && [lagi.view.pob.version, lagi.view.pob.isBundled], ["0.29.0", false]);
  assert.equal(lagi.view.character!.name, "Baru");
  assert.ok((await lagi.check(ringFire30)).ok || lagi.view.setup !== "done");
  assert.equal(lagi.health.data.hasUnknown, false);
});
