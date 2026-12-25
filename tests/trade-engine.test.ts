import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { planTrade } from "../app/core/trade.ts";
import { weigh } from "../app/core/verdict.ts";
import type { TradeSlot, TrialNumbers, TrialResult } from "../app/core/types.ts";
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
  assert.deepEqual([ring.category, ring.hasNeeds, ring.weapon], ["accessory.ring", false, null]);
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
  const { weapon } = await slot("Weapon 1");
  assert.ok(weapon!.physical > 20 && weapon!.physical < 500, JSON.stringify(weapon));
  assert.equal((await slot("Boots")).weapon, null);
  await load(gantiSkill(kuat, "Spark")); // a spell: the quarterstaff only gives its stats
  assert.equal((await slot("Weapon 1")).weapon, null);
  await load(pakai(gantiSkill(kuat, "Spark"), "Weapon 1", wand));
  assert.equal((await slot("Weapon 1")).weapon, null);
});

test("percobaan senjata memberi DPS senjatanya", async () => {
  await load(kuat);
  const { bases, stats } = await slot("Weapon 1");
  const mod = (text: RegExp) => ({ modId: stats.find((s) => text.test(s.text))!.modId, roll: 1 });
  const [polos, fisik, api] = await call<TrialNumbers[]>("tryCrafts", { trials: [[], [mod(/^Adds .* Physical Damage$/)], [mod(/^Adds .* Fire Damage$/)]].map((add) => ({ target: bases[0].id, change: { toRare: true, add } })) });
  assert.ok(polos.weapon!.physical > 0 && polos.weapon!.elemental === 0, JSON.stringify(polos.weapon));
  assert.ok(fisik.weapon!.physical > polos.weapon!.physical && fisik.weapon!.elemental === 0);
  assert.ok(api.weapon!.physical === polos.weapon!.physical && api.weapon!.elemental > 0);
  const [ring] = await call<TrialNumbers[]>("tryCrafts", { trials: [{ target: (await slot("Ring 1")).bases[0].id, change: {} }] });
  assert.equal(ring.weapon, null);
});

test("senjata yang memenuhi DPS minimalnya memang menaikkan nilai", async () => {
  const info = await load(kuat);
  const s = await slot("Weapon 1");
  const steps = planTrade(s, s.worn, info, { focus: "seimbang", target: 5, needsSpeed: false });
  let next = steps.next();
  while (!next.done) next = steps.next(await call<TrialResult[]>("tryCrafts", { trials: next.value }));
  assert.ok("weapon" in next.value && next.value.weapon, JSON.stringify(next.value));
  const { kind, least } = next.value.weapon;
  // Every weapon with up to three of the modifiers for its damage, on every base.
  const mods = s.stats.filter((x) => /^(Adds .* (Physical|Fire|Cold|Lightning) Damage|\d+% increased (Physical Damage|Attack Speed))$/i.test(x.text));
  const isi = mods.flatMap((a, i) => mods.slice(i + 1).flatMap((b, j) => mods.slice(i + j + 2).map((c) => [a, b, c])));
  const trials = s.bases.flatMap(({ id }) => isi.map((add) => ({ target: id, change: { toRare: true, add: add.map(({ modId }) => ({ modId, roll: 1 })) } })));
  const hasil = (await call<TrialResult[]>("tryCrafts", { trials })).filter((r): r is TrialNumbers => "before" in r);
  // The site shows it with 20% quality.
  const diSitus = ({ weapon }: TrialNumbers) => (kind === "elemental" ? 0 : weapon!.physical * 1.2) + (kind === "physical" ? 0 : weapon!.elemental);
  const lolos = hasil.filter((r) => diSitus(r) >= least);
  assert.ok(lolos.length >= 5 && lolos.length < hasil.length, `${lolos.length} dari ${hasil.length}, ${kind} ${least}`);
  for (const r of lolos) assert.ok(weigh(r, "seimbang").score >= 3, JSON.stringify([kind, least, r.weapon, weigh(r, "seimbang")]));
});

test("batas atribut dan item dasar dihitung tanpa gear yang diganti", async () => {
  const { attributes } = await load(kuat);
  const kuatRing = ringImpor.replace(/^.*to maximum Mana$/m, "{prefix}{range:0.5}+(60-60) to Strength");
  await load(pakai(kuat, "Ring 2", kuatRing));
  const ring = await slot("Ring 2");
  const helm = await slot("Helmet");
  assert.ok(helm.limits.Str - ring.limits.Str >= 60, JSON.stringify([attributes, helm.limits, ring.limits]));
});

test("movement speed hanya untuk boots", async () => {
  await load(pakai(kuat, "Ring 2", ringImpor));
  assert.deepEqual([(await slot("Boots")).movementSpeed, (await slot("Ring 2")).movementSpeed], ["explicit.stat_2250533757", null]);
});

test("slot yang tidak dikenal ditolak", async () => {
  await load(kuat);
  for (const nama of ["Topi", "Weapon 2", "", 5]) await assert.rejects(call("tradeSlot", { slot: nama }), { code: "bad_slot" }, String(nama));
});
