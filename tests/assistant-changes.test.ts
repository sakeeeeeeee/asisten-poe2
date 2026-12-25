import assert from "node:assert/strict";
import { copyFile, cp, mkdir, readFile, rename, rm, rmdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { sampai, useKomputer } from "./assistant-helpers.ts";
import { denganMod, kuat, pakai, pilihSkill, tambahSkill } from "./fixtures/builds.ts";
import { amulet, greathammer, helmQuality10, helmTanpaQuality, ringBaseNgawur, ringFire30 } from "./fixtures/items.ts";
import { POB_DIR } from "./paths.ts";

// What happens in the app while it is open: the player saves the character again, PoB updates
// itself, and the shelf follows.

const { buka, siap } = useKomputer();
const nama = (view: { shelf: { itemName: string }[] }) => view.shelf.map((s) => s.itemName);

test("build berubah: tampilan, riwayat, dan rak ikut baru", async () => {
  const { k, app } = await siap(kuat);
  await app.shelve(ringFire30);
  await app.idle();
  const lama = app.view;
  assert.equal(lama.shelf[0].verdict!.slots.length, 2);

  await k.simpan("monk", pakai(kuat, "Ring 1", ringFire30).replace('level="60"', 'level="61"'));
  await sampai(app, (v) => v.character!.info.level === 61);
  await app.idle();
  assert.deepEqual(app.view.character!.history.map((h) => h.level), [61, 60]);
  assert.ok(app.view.character!.savedAt > lama.character!.savedAt);
  assert.notDeepEqual(app.view.shelf[0].verdict, lama.shelf[0].verdict);
  // The character now wears this very ring.
  assert.equal(app.view.shelf[0].verdict!.slots.find((s) => s.slot === "Ring 1")!.score, 0);
});

test("build rusak atau hilang: data lama tetap tampil dengan pemberitahuan", async () => {
  const { k, app } = await siap(kuat);
  const { info } = app.view.character!;
  await k.simpan("monk", "<rusak");
  await sampai(app, (v) => /belum bisa dibaca/.test(v.notices.join()));
  assert.deepEqual(app.view.character!.info, info);
  await app.rescan(); // "Periksa ulang" does not lose the old data either
  assert.match(app.view.notices.join(), /belum bisa dibaca/);
  assert.deepEqual(app.view.character!.info, info);
  assert.ok((await app.check(ringFire30)).ok);

  await k.simpan("monk", kuat);
  await sampai(app, (v) => v.notices.length === 0);

  await unlink(k.buildPath("monk"));
  await sampai(app, (v) => /tidak ditemukan/.test(v.notices.join()));
  assert.ok((await app.check(ringFire30)).ok);
});

test("disk penuh: yang tampil tetap benar, dan pemain diberi tahu", async () => {
  const { k, app } = await siap(kuat);
  // Nothing can be written where these are in the way.
  const penghalang = [join(k.dataDir, "state.json.baru"), join(k.dataDir, "builds"), join(k.dataDir, "history")];
  await mkdir(penghalang[0]);
  for (const path of penghalang.slice(1)) {
    await rename(path, `${path} asli`);
    await writeFile(path, "");
  }
  await k.simpan("monk", pakai(kuat, "Ring 1", ringFire30).replace('level="60"', 'level="61"'));
  await sampai(app, (v) => v.character!.info.level === 61);
  await app.setFocus("tahan");
  assert.match(app.view.notices.join(), /tidak bisa disimpan.*disk penuh/);
  assert.equal(app.view.character!.focus, "tahan");
  const answer = await app.check(ringFire30);
  assert.ok(answer.ok);
  assert.equal(answer.verdict.slots.find((s) => s.slot === "Ring 1")!.score, 0); // judged with the new build
  assert.deepEqual(await app.confirmSkill({ kind: "skill", name: "Ice Strike", nth: 1 }), { ok: true });
  assert.equal(app.view.character!.info.level, 61);

  await rmdir(penghalang[0]);
  for (const path of penghalang.slice(1)) {
    await unlink(path);
    await rename(`${path} asli`, path);
  }
  await app.setFocus("seimbang");
  assert.deepEqual(app.view.notices, []);
});

test("skill pilihan hilang setelah impor: aplikasi bertanya", async () => {
  const { k, app } = await siap(tambahSkill(kuat, "Spark"));
  await app.confirmSkill({ kind: "skill", name: "Spark", nth: 1 });
  await k.simpan("monk", kuat);
  await sampai(app, (v) => v.character!.skillQuestion === "missing");
  assert.equal(app.view.setup, "skill");
  const answer = await app.check(ringFire30);
  assert.ok(!answer.ok && /Pilih dulu skill utamamu/.test(answer.message));
  await app.confirmSkill({ kind: "skill", name: "Ice Strike", nth: 1 });
  assert.deepEqual([app.view.setup, app.view.character!.skillLabel], ["done", "Ice Strike"]);
  assert.ok((await app.check(ringFire30)).ok);
});

test("skill utama diganti di PoB: aplikasi bertanya dan sementara itu memakai pilihan lama", async () => {
  const dua = tambahSkill(kuat, "Spark");
  const { k, app } = await siap(dua);
  assert.equal(app.view.character!.skillQuestion, null);
  await k.simpan("monk", pilihSkill(dua, "Spark", false));
  await sampai(app, (v) => v.character!.skillQuestion === "changed-in-pob");
  assert.deepEqual([app.view.setup, app.view.character!.skillLabel], ["done", "Ice Strike"]);
  assert.deepEqual(app.view.character!.info.fileSkill, { kind: "skill", name: "Spark", nth: 1 });
  assert.ok((await app.check(ringFire30)).ok);

  // Keeping the old choice is an answer too, and it lasts.
  await app.confirmSkill({ kind: "skill", name: "Ice Strike", nth: 1 });
  assert.equal(app.view.character!.skillQuestion, null);
  await app.rescan();
  assert.equal(app.view.character!.skillQuestion, null);
});

test("PoB diperbarui saat aplikasi terbuka", async () => {
  const { k, app } = await siap(kuat);
  const ganti = async (version: string, isBroken: boolean) => {
    await rm(k.pobDir, { recursive: true, force: true });
    if (isBroken) {
      await mkdir(k.pobDir);
      for (const name of ["lua51.dll", "zlib1.dll", "Path of Building-PoE2.exe"]) await copyFile(join(POB_DIR, name), join(k.pobDir, name));
      await writeFile(join(k.pobDir, "Launch.lua"), 'error("rusak")');
    } else {
      await cp(POB_DIR, k.pobDir, { recursive: true });
    }
    const manifest = await readFile(join(POB_DIR, "manifest.xml"), "utf8");
    await writeFile(join(k.pobDir, "manifest.xml"), manifest.replace(/(<Version\b[^>]*number=")[^"]+/, `$1${version}`));
  };

  // The new version does not work: the copy of the old one does, and the player is told.
  await ganti("0.29.0", true);
  await k.simpan("monk", kuat.replace('level="60"', 'level="61"'));
  await sampai(app, (v) => v.character!.info.level === 61);
  assert.match(app.view.notices.join(), /PoB 0\.29\.0 .*0\.28\.1/);
  assert.ok((await app.check(ringFire30)).ok);

  // The next version works again.
  await ganti("0.29.1", false);
  await k.simpan("monk", kuat.replace('level="60"', 'level="62"'));
  await sampai(app, (v) => v.character!.info.level === 62, 60_000); // it copies all of PoB first
  assert.deepEqual([app.view.notices, app.view.pob.kind === "ok" && app.view.pob.version], [[], "0.29.1"]);
  assert.ok((await app.check(ringFire30)).ok);
});

test("rak: item yang rusak tidak menghentikan yang lain, dan rak bertahan", async () => {
  const { k, app } = await siap(kuat);
  assert.deepEqual(await app.shelve(ringFire30), { ok: true });
  const ditolak = await app.shelve(ringBaseNgawur);
  assert.ok(!ditolak.ok && /belum mengenal/.test(ditolak.message));
  await app.shelve(amulet);
  await app.idle();
  assert.deepEqual(nama(app.view), ["Cinder Coil, Iron Ring", "Hale Crimson Amulet"]);
  assert.ok(app.view.shelf.every((s) => s.verdict && s.note === null));
  await app.close();

  // As if a new PoB no longer knows the first item.
  const path = join(k.dataDir, "state.json");
  const state = JSON.parse(await readFile(path, "utf8"));
  state.shelf[0].text = ringBaseNgawur;
  await writeFile(path, JSON.stringify(state));
  const lagi = await buka(k);
  await lagi.ready;
  await lagi.idle();
  const [rusak, utuh] = lagi.view.shelf;
  assert.deepEqual([rusak.itemName, rusak.verdict, rusak.canDiscard], ["Cinder Coil, Goat Ring", null, false]);
  assert.match(rusak.note!, /belum mengenal/);
  assert.ok(utuh.verdict);
});

test("ganti versi item di rak, lalu hapus", async () => {
  const { app } = await siap(kuat);
  await app.shelve(helmTanpaQuality);
  await app.shelve(ringFire30);
  await app.idle();
  const [{ id, verdict }] = app.view.shelf;
  await app.shelve(helmQuality10, id);
  await app.idle();
  assert.deepEqual(app.view.shelf.map((s) => s.id === id), [true, false]);
  assert.notDeepEqual(app.view.shelf[0].verdict, verdict);
  await app.discard(id);
  assert.deepEqual(nama(app.view), ["Cinder Coil, Iron Ring"]);
});

test("boleh dibuang hanya tanda", async () => {
  const { k, app } = await siap(denganMod(kuat, "+1 to maximum Life"));
  await app.shelve(greathammer); // Ice Strike cannot use it
  await app.shelve(helmTanpaQuality.replace("Level 45", "Level 90").replace("+41 to maximum Life", "+400 to maximum Life"));
  await app.idle();
  assert.deepEqual(app.view.shelf.map((s) => [s.verdict!.slots[0].verdict, s.canDiscard]), [["LEWATI", true], ["SIMPAN", false]]);
  await k.simpan("monk", kuat);
  await sampai(app, (v) => v.character!.history.length === 2);
  await app.idle();
  assert.equal(app.view.shelf.length, 2);
});
