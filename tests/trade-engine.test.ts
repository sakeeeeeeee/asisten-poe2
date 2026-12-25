import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import type { TradeSlot } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { gantiSkill, kuat, pakai } from "./fixtures/builds.ts";
import { ringImpor, shield, wand } from "./fixtures/items.ts";
import { POB_DIR } from "./paths.ts";

// What the engine knows about the trade site: the numbers of its stats and the names of its categories.

const { call, load } = useEngine();
const slot = (name: string) => call<TradeSlot>("tradeSlot", { slot: name });
const cari = (s: TradeSlot, text: RegExp) => s.stats.find((x) => text.test(x.text))!;
const daftarSitus = readFileSync(join(POB_DIR, "Data/TradeSiteStats.lua"), "utf8");
const situs = new Set([...daftarSitus.matchAll(/\["id"\] = "(explicit\.stat_\d+)"/g)].map((m) => m[1]));

test("league dan realm dibaca dari build, null kalau tidak ada", async () => {
  const impor = kuat.replace(/<Import[^>]*\/>/, "").replace("</PathOfBuilding2>", '<Import lastRealm="PoE2" lastLeague="Conquerors of Wraeclast"/></PathOfBuilding2>');
  const a = await load(impor);
  assert.deepEqual([a.realm, a.league], ["PoE2", "Conquerors of Wraeclast"]);
  const b = await load(impor.replace(/<Import[^>]*\/>/, ""));
  assert.deepEqual([b.realm, b.league], [null, null]);
  assert.deepEqual(b.slots.toSorted(), ["Amulet", "Belt", "Body Armour", "Boots", "Gloves", "Helmet", "Ring 1", "Ring 2", "Weapon 1"]);
});

test("stat ring punya nomor trade yang dikenal situsnya", async () => {
  await load(kuat);
  const ring = await slot("Ring 1");
  assert.deepEqual([ring.category, ring.hasNeeds, ring.weaponDps], ["accessory.ring", false, null]);
  assert.equal(cari(ring, /^\+\d+ to maximum Life$/).tradeId, "explicit.stat_3299347043");
  assert.ok(ring.stats.length > 20 && ring.bases.length > 5);
  for (const stat of ring.stats) assert.ok(situs.has(stat.tradeId), stat.text);
  assert.equal(new Set(ring.stats.map((s) => s.tradeId)).size, ring.stats.length);
  assert.deepEqual(ring.totals, {
    Str: "pseudo.pseudo_total_strength", Dex: "pseudo.pseudo_total_dexterity", Int: "pseudo.pseudo_total_intelligence",
    Fire: "pseudo.pseudo_total_fire_resistance", Cold: "pseudo.pseudo_total_cold_resistance", Lightning: "pseudo.pseudo_total_lightning_resistance",
  });
  for (const id of Object.values(ring.totals)) assert.ok(daftarSitus.includes(`"${id}"`), id);
  assert.deepEqual(Object.keys((await slot("Weapon 1")).totals).sort(), ["Dex", "Int"]); // a quarterstaff has no resistances
});

test("angka 'Adds 5 to 9' adalah rata-ratanya, dan stat gabungan dilewati", async () => {
  await load(kuat);
  const ring = await slot("Ring 1");
  const [, dari, sampai] = /^Adds (\d+) to (\d+) Fire damage to Attacks$/.exec(cari(ring, /Fire damage to Attacks/).text)!;
  assert.equal(cari(ring, /Fire damage to Attacks/).amount, (Number(dari) + Number(sampai)) / 2);
  assert.equal(cari(ring, /maximum Life$/).amount, Number(/\d+/.exec(cari(ring, /maximum Life$/).text)![0]));
  assert.deepEqual(ring.stats.filter((s) => s.text.includes(" / ")), []);
});

test("tiap stat juga punya angka yang kira-kira separuhnya", async () => {
  await load(kuat);
  const { stats } = await slot("Ring 1");
  const { amount, half } = cari({ stats } as TradeSlot, /Cold Resistance$/);
  assert.ok(half && half.amount > amount * 0.35 && half.amount < amount * 0.65, JSON.stringify([amount, half]));
  assert.ok(stats.every((s) => s.half === null || (s.half.amount > 0 && s.half.amount < s.amount)));
});

test("kategori tiap slot", async () => {
  await load(kuat);
  for (const [nama, category, hasNeeds] of [["Weapon 1", "weapon.warstaff", true], ["Body Armour", "armour.chest", true], ["Helmet", "armour.helmet", true], ["Boots", "armour.boots", true], ["Belt", "accessory.belt", false], ["Amulet", "accessory.amulet", false], ["Gloves", "armour.gloves", true]] as const) {
    const s = await slot(nama); // kuat wears no gloves and no amulet
    assert.deepEqual([s.category, s.hasNeeds], [category, hasNeeds], nama);
  }
  await load(pakai(pakai(gantiSkill(kuat, "Spark"), "Weapon 1", wand), "Weapon 2", shield));
  assert.deepEqual([(await slot("Weapon 1")).category, (await slot("Weapon 2")).category], ["weapon.wand", "armour.towershield"]);
});

test("DPS senjata sekarang, hanya kalau skill utamanya menyerang dengannya", async () => {
  await load(kuat);
  const { weaponDps } = await slot("Weapon 1");
  assert.ok(weaponDps! > 20 && weaponDps! < 500, String(weaponDps));
  assert.equal((await slot("Boots")).weaponDps, null);
  await load(gantiSkill(kuat, "Spark")); // a spell: the quarterstaff only gives its stats
  assert.equal((await slot("Weapon 1")).weaponDps, null);
  await load(pakai(gantiSkill(kuat, "Spark"), "Weapon 1", wand));
  assert.equal((await slot("Weapon 1")).weaponDps, null);
});

test("movement speed hanya untuk boots", async () => {
  await load(pakai(kuat, "Ring 2", ringImpor));
  assert.deepEqual([(await slot("Boots")).movementSpeed, (await slot("Ring 2")).movementSpeed], ["explicit.stat_2250533757", null]);
});

test("slot yang tidak dikenal ditolak", async () => {
  await load(kuat);
  for (const nama of ["Topi", "Weapon 2", "", 5]) await assert.rejects(call("tradeSlot", { slot: nama }), { code: "bad_slot" }, String(nama));
});
