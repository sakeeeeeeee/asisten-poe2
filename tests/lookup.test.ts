import assert from "node:assert/strict";
import { test } from "node:test";
import type { DataAnswer, DataQuery, GearDetail } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { kuat, pakai } from "./fixtures/builds.ts";
import { helmQuality10DenganRune, kalandrasTouch, ringFire30, ringImpor } from "./fixtures/items.ts";

// What Claude can look up: the gear with everything on it, and what is in PoB's data.

const { call, load } = useEngine();
const cari = (query: DataQuery) => call<DataAnswer>("searchData", query);
const ditolak = (query: object, alasan: RegExp) => assert.rejects(call("searchData", query), (e: any) => e.code === "bad_query" && alasan.test(e.message));

test("rincian gear memuat efek, rune, dan yang tidak dibaca PoB", async () => {
  await load(pakai(pakai(kuat, "Helmet", helmQuality10DenganRune.replace("+30 to", "Kentut Naga\n+30 to")), "Ring 2", ringImpor));
  const gear = await call<GearDetail[]>("gearDetails");
  const helm = gear.find((g) => g.slot === "Helmet")!;
  assert.deepEqual([helm.base, helm.rarity, helm.quality, helm.sockets, helm.isLocked, helm.isUsed], ["Oak Mask", "RARE", 10, ["Desert Rune"], false, true]);
  const baris = (teks: RegExp) => helm.lines.filter((l) => l.kind !== "bonded").find((l) => teks.test(l.text));
  assert.deepEqual(baris(/Fire Resistance/), { text: "+14% to Fire Resistance", kind: "rune", isRead: true });
  assert.deepEqual(baris(/maximum Life/), { text: "+41 to maximum Life", kind: "explicit", isRead: true });
  assert.equal(baris(/Kentut Naga/)!.isRead, false);
  assert.deepEqual(helm.lines.filter((l) => l.kind === "bonded").map((l) => l.text), ["+20 to maximum Life", "+20 to maximum Mana"]);
  const ring = gear.find((g) => g.slot === "Ring 2")!;
  // The rolled values, not the ranges that PoB keeps.
  assert.deepEqual([ring.itemLevel, ring.lines.map((l) => l.text)], [8, [
    "Adds 1 to 4 Physical Damage to Attacks", "Adds 1 to 10 Lightning damage to Attacks", "+12 to maximum Mana", "+7% to Fire Resistance", "1.5 Life Regeneration per second",
  ]]);
});

test("gear unique dan terkunci", async () => {
  await load(pakai(pakai(kuat, "Ring 1", kalandrasTouch), "Ring 2", `${ringFire30}--------\nCorrupted\n`));
  const gear = await call<GearDetail[]>("gearDetails");
  assert.equal(gear.find((g) => g.slot === "Ring 1")!.rarity, "UNIQUE");
  assert.equal(gear.find((g) => g.slot === "Ring 2")!.isLocked, true);
});

test("stat dicari menurut kata dan jenis item, dari level terendah", async () => {
  const r = await cari({ text: "movement speed", kind: "stat", itemType: "Boots" });
  assert.deepEqual(r.entries.slice(0, 2).map((e) => [e.level, e.detail, e.lines[0]]), [[1, "Prefix", "10% increased Movement Speed"], [16, "Prefix", "15% increased Movement Speed"]]);
  assert.ok(r.entries.every((e) => e.itemTypes.includes("Boots")));
  assert.deepEqual([r.total, r.perKind], [r.entries.length, { stat: r.total }]);
  assert.equal((await cari({ text: "movement speed", kind: "stat", itemType: "Ring" })).total, 0);
});

test("kata boleh terbalik, dan huruf besar kecil tidak berpengaruh", async () => {
  assert.deepEqual(await cari({ text: "  SPEED   movement ", kind: "stat", itemType: "Boots" }), await cari({ text: "movement speed", kind: "stat", itemType: "Boots" }));
});

test("unique, base, rune, essence, dan gem ditemukan dengan namanya", async () => {
  const satu = async (text: string) => (await cari({ text })).entries[0];
  const [mageblood, base, rune, essence, gem] = [await satu("Mageblood"), await satu("gothic quarterstaff"), await satu("Lesser Glacial Rune"), await satu("Lesser Essence of the Body"), await satu("Ice Strike")];
  assert.deepEqual([mageblood.kind, mageblood.detail, mageblood.isChoice], ["unique", "Utility Belt", true]);
  assert.ok(mageblood.lines.includes("Has (1-2) Charm Slot") && !mageblood.lines.includes("Has (1-3) Charm Slot")); // only how it is now
  assert.ok(mageblood.lines.includes("Legacy of Gold"));
  assert.deepEqual([base.kind, base.name, base.detail, base.level], ["base", "Gothic Quarterstaff", "Quarterstaff", 11]);
  assert.equal(rune.kind, "rune");
  assert.ok(rune.lines.includes("weapon: Adds 3 to 5 Cold Damage") && rune.lines.includes("armour: +10% to Cold Resistance"));
  assert.equal(essence.kind, "essence");
  assert.ok(essence.lines.includes("Ring: +(20-29) to maximum Life"));
  assert.deepEqual([gem.kind, gem.detail], ["gem", "Attack: Melee, Strike, AoE, Cold"]);
  assert.match(gem.lines[0], /^Perform a fast icy Strike/);
});

test("nama yang sama persis didahulukan", async () => {
  assert.deepEqual((await cari({ text: "Desert Rune" })).entries[0].name, "Desert Rune"); // before "Greater Desert Rune"
});

test("tanda seperti % dan ( bukan pola pencarian", async () => {
  for (const text of ["10% (", "+(20-29)", "[", "%d", "50%"]) assert.ok((await cari({ text })).total >= 0);
  assert.ok((await cari({ text: "+(20-29)", kind: "stat" })).total > 0);
});

test("hasil dipotong 20, dan jumlah aslinya disebut", async () => {
  const r = await cari({ text: "damage" });
  assert.equal(r.entries.length, 20);
  assert.ok(r.total > 200 && Object.values(r.perKind).reduce((a, b) => a + b) === r.total, JSON.stringify(r.perKind));
});

test("yang tidak ada memberi 0, dan pertanyaan yang salah ditolak dengan alasan", async () => {
  assert.deepEqual(await cari({ text: "topi kambing" }), { total: 0, perKind: {}, entries: [] });
  await ditolak({ text: "life", itemType: "Topi" }, /Boots.*Ring/);
  await ditolak({ text: "life", kind: "harga" }, /stat.*unique/);
  for (const text of ["", "   ", 5, undefined]) await ditolak({ text }, /text/);
});

test("mencari di semua jenis selesai di bawah 0,2 detik, dan tidak butuh build", async () => {
  await cari({ text: "life" }); // the first time PoB's uniques are read
  for (const query of [{ text: "life" }, { text: "increased damage" }, { text: "resistance", itemType: "Body Armour" }]) {
    const t = performance.now();
    await cari(query);
    assert.ok(performance.now() - t < 200, `${query.text} ${performance.now() - t} ms`);
  }
});
