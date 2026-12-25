import assert from "node:assert/strict";
import { test } from "node:test";
import { useEngine } from "./compare-helpers.ts";
import { pakai, reference, referensi, swapped } from "./fixtures/builds.ts";
import {
  amulet, belumBisaDipakai, flask, greathammer, helmDenganRune, helmQuality10, helmSoketKosong,
  helmTanpaQuality, jewel, quarterstaff, ringBaseNgawur, ringDenganBarisNgawur, ringFire30,
} from "./fixtures/items.ts";

const { call, load, compare, cocokkan } = useEngine();

test("tanpa build tidak ada yang dibandingkan", async () => {
  await assert.rejects(compare(ringFire30), { code: "no_build" });
  await load(reference);
  await compare(ringFire30);
  // A build that is refused must not leave the previous character behind.
  for (const xml of ["bukan build", reference.replace('treeVersion="1_0"', 'treeVersion="9_9"')]) {
    await assert.rejects(load(xml), { code: "bad_build" });
    await assert.rejects(compare(ringFire30), { code: "no_build" });
  }
});

test("angka acuan untuk tes pemain masih sama dengan mesin", async () => {
  // If this fails after an update of PoB, make reference.xml and reference.json again.
  assert.equal(referensi.pobVersion, (await call<{ pobVersion: string }>("hello")).pobVersion);
  await load(reference);
  const { slots } = await compare(referensi.item);
  assert.deepEqual(Object.keys(referensi.after).sort(), slots.map((s) => s.slot).sort());
  for (const { slot, after } of slots) {
    const expected = referensi.after[slot];
    assert.deepEqual(Object.keys(expected).sort(), Object.keys(after).sort());
    for (const [stat, value] of Object.entries(after)) {
      const saved = expected[stat as keyof typeof expected];
      assert.ok(Math.abs(value - saved) <= 1e-9 * Math.abs(value), `${stat}, ${slot}: ${value}, saved ${saved}`);
    }
  }
});

test("ring dicoba di kedua slot", async () => {
  await load(reference);
  const r = await compare(ringFire30);
  assert.equal(r.itemName, "Cinder Coil, Iron Ring");
  assert.deepEqual(
    r.slots.map((s) => [s.slot, s.replaces]).sort(),
    [["Ring 1", "Ember Loop, Ruby Ring"], ["Ring 2", "Frost Band, Sapphire Ring"]],
  );
  assert.deepEqual(r.unread, []);
});

test("hasil sama dengan benar-benar memakai item", async () => {
  const { stats } = await load(reference);
  const s = (await compare(ringFire30)).slots.find((s) => s.slot === "Ring 1")!;
  assert.deepEqual(s.before, stats);
  // Ember Loop had 25% fire and 24% lightning resistance.
  assert.equal(s.after.FireResist - s.before.FireResist, 5);
  assert.equal(s.after.LightningResist - s.before.LightningResist, -24);
  // reference-ring-swapped.xml: the example build with Ring 1 replaced by make-fixture.lua
  assert.deepEqual(s.after, (await load(swapped)).stats);

  await cocokkan(reference, ringFire30);
  await cocokkan(reference, helmQuality10);
});

test("slot yang masih kosong", async () => {
  const r = await cocokkan(reference, amulet);
  assert.deepEqual(r.slots.map((s) => [s.slot, s.replaces]), [["Amulet", null]]);
  assert.ok(r.slots[0].after.Life > r.slots[0].before.Life);

  // Without a weapon this build has no DPS at all.
  const [senjata] = (await cocokkan(pakai(reference, "Weapon 1", null), quarterstaff)).slots;
  assert.equal(senjata.replaces, null);
  assert.equal(senjata.before.FullDPS, 0);
  assert.ok(senjata.after.FullDPS > 0);
});

test("quality dibiarkan apa adanya", async () => {
  await load(reference);
  const tanpa = await compare(helmTanpaQuality);
  const sepuluh = await compare(helmQuality10);
  assert.equal(tanpa.quality, 0);
  assert.equal(sepuluh.quality, 10);
  assert.ok(sepuluh.slots[0].after.EnergyShield > tanpa.slots[0].after.EnergyShield);
});

test("rune dari item lama tidak disalin", async () => {
  const [kosong] = (await cocokkan(pakai(reference, "Helmet", helmDenganRune), helmSoketKosong)).slots;
  assert.equal(kosong.after.FireResist - kosong.before.FireResist, -14);
  const [isi] = (await cocokkan(pakai(reference, "Helmet", helmSoketKosong), helmDenganRune)).slots;
  assert.equal(isi.after.FireResist - isi.before.FireResist, 14);
});

test("teks Windows sama hasilnya", async () => {
  await load(reference);
  assert.deepEqual(await compare(ringFire30.replaceAll("\n", "\r\n")), await compare(ringFire30));
});

test("stat yang tidak terbaca dilaporkan", async () => {
  await load(reference);
  const r = await compare(ringDenganBarisNgawur);
  assert.deepEqual(r.unread, ["Grants a Tiny Hat to nearby Goats"]);
  assert.deepEqual(r.slots, (await compare(ringFire30)).slots);
  // The part that PoB does understand does not count either, so the whole line is reported.
  const setengah = "+50 to maximum Life for nearby Goats";
  const s = await compare(ringFire30 + setengah);
  assert.deepEqual(s.unread, [setengah]);
  assert.deepEqual(s.slots, r.slots);
});

test("bukan item dan base tak dikenal", async () => {
  await load(reference);
  for (const text of ["halo dunia", "", "Item Class: Rings", "jual murah\nRuby Ring"])
    await assert.rejects(compare(text), { code: "not_an_item" }, JSON.stringify(text));
  await assert.rejects(compare(ringBaseNgawur), { code: "unknown_base", message: /Cinder Coil/ });
  await assert.rejects(call("compareItem"), { code: "bad_request" });
  assert.equal((await compare(ringFire30)).slots.length, 2);
});

test("item di luar slot gear tidak punya slot", async () => {
  await load(reference);
  assert.deepEqual((await compare(flask)).slots, []);
  assert.deepEqual((await compare(jewel)).slots, []);
});

test("cek item di bawah 3 detik", async () => {
  await load(reference);
  const t = performance.now();
  await compare(ringFire30);
  assert.ok(performance.now() - t < 3000);
});

test("item yang belum bisa dipakai karakter tetap terbaca", async () => {
  await load(reference);
  for (const item of [ringFire30, amulet, greathammer]) {
    const biasa = await compare(item);
    const belum = belumBisaDipakai(item);
    assert.match(belum, /^Item Class: .*\nRarity: .*\nYou cannot use this item\. .*\n--------\n/);
    assert.deepEqual(await compare(belum), biasa);
    assert.deepEqual(await compare(belum.replaceAll("\n", "\r\n")), biasa);
  }
  await assert.rejects(compare(belumBisaDipakai(ringBaseNgawur)), { code: "unknown_base", message: /Cinder Coil/ });
});

test("build yang tidak bisa dipulihkan tidak dipakai lagi", async () => {
  await load(reference);
  await call("breakPob", { times: 2 });
  await assert.rejects(compare(ringFire30), { code: "internal" });
  await assert.rejects(compare(ringFire30), { code: "no_build" });
  await load(reference);
  assert.equal((await compare(ringFire30)).slots.length, 2);
});
