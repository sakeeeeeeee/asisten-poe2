import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { BuildInfo, CompareResult, SkillChoice, SkillDps } from "../app/core/types.ts";
import type { PobEngine } from "../app/engine/client.ts";
import { fixture, POB_DIR, startEngine } from "./paths.ts";
import { gantiPlayerStat, gantiSkill, pakai, reference, tambahSkill, ubahPlayerStat } from "./fixtures/builds.ts";
import { bow, ringFire30 } from "./fixtures/items.ts";

let engine: PobEngine;

before(async () => {
  engine = await startEngine();
});
after(() => engine?.stop());

const load = (xml: string, from = engine) => from.call<BuildInfo>("loadBuild", { xml });
const loadWith = (xml: string, skill: SkillChoice) => engine.call<BuildInfo>("loadBuild", { xml, skill });

test("angka sama dengan yang disimpan PoB", async () => {
  const b = await load(reference);
  assert.equal(b.className, "Monk");
  assert.equal(b.ascendClassName, "None");
  assert.equal(b.level, 60);
  assert.equal(b.mainSkill, "Ice Strike");
  assert.ok(b.stats.Life > 0 && b.stats.CombinedDPS > 0);
  assert.deepEqual(b.mismatches, []);
});

test("angka tersimpan yang diubah ketahuan", async () => {
  const { stats, mismatches } = await load(ubahPlayerStat(reference, "Life", 1.05));
  assert.deepEqual(mismatches, [{ stat: "Life", saved: stats.Life * 1.05, current: stats.Life }]);
});

test("setiap angka di file ikut dicocokkan", async () => {
  const saved = [...reference.matchAll(/<PlayerStat stat="([^"]+)" value="([^"]+)"/g)];
  const changed = saved.reduce((xml, [, stat]) => gantiPlayerStat(xml, stat, () => "-12345"), reference);
  assert.deepEqual(
    (await load(changed)).mismatches.sort((a, b) => (a.stat < b.stat ? -1 : 1)),
    saved
      .map(([, stat, value]) => ({ stat, saved: -12345, current: Number(value) }))
      .sort((a, b) => (a.stat < b.stat ? -1 : 1)),
  );
});

test("hanya selisih pembulatan yang diterima", async () => {
  assert.deepEqual((await load(ubahPlayerStat(reference, "FullDPS", 1.00009))).mismatches, []);
  assert.equal((await load(ubahPlayerStat(reference, "FullDPS", 1.00011))).mismatches.length, 1);
  assert.equal((await load(ubahPlayerStat(reference, "FullDPS", 0.99989))).mismatches.length, 1);
});

test("max hit yang tak terbatas tetap berupa angka dan tetap dicocokkan", async () => {
  const kebalChaos = reference.replace(/<CustomModifierBlock [^>]*>/, "$&Chaos Inoculation");
  const chaos = (b: BuildInfo) => b.mismatches.filter((m) => m.stat === "ChaosMaximumHitTaken");

  const b = await load(kebalChaos);
  assert.equal(b.stats.ChaosMaximumHitTaken, 1e308);
  assert.deepEqual(chaos(b).map((m) => m.current), [1e308]);
  // PoB writes infinity as "inf".
  assert.deepEqual(chaos(await load(gantiPlayerStat(kebalChaos, "ChaosMaximumHitTaken", () => "inf"))), []);
});

test("build tanpa skill tidak punya mainSkill", async () => {
  const b = await load('<PathOfBuilding2><Build level="5" targetVersion="0_1"/></PathOfBuilding2>');
  assert.equal(b.mainSkill, null);
});

test("ganti gear pada karakter yang sama dihitung ulang", async () => {
  // Spark is triggered by the hits of Ice Strike, so its DPS follows the speed of the weapon.
  const spark = `<Skill enabled="true" mainActiveSkill="2">
    <Gem enabled="true" level="13" quality="0" nameSpec="Cast on Critical"/>
    <Gem enabled="true" level="13" quality="0" nameSpec="Spark"/>
  </Skill>`;
  const lambat = reference
    .replace('mainSocketGroup="1"', 'mainSocketGroup="3"')
    .replace("</SkillSet>", `${spark}</SkillSet>`);
  const cepat = lambat.replace("15% increased Attack Speed", "90% increased Attack Speed");

  const sebelum = await load(lambat);
  const sesudah = await load(cepat);
  assert.equal(sebelum.mainSkill, "Spark");
  assert.ok(sesudah.stats.CombinedDPS > sebelum.stats.CombinedDPS * 1.5);
});

test("XML rusak ditolak dan mesin tetap hidup", async () => {
  for (const xml of ["", "<halo/>", "<PathOfBuilding2><Notes/></PathOfBuilding2>", reference.slice(0, 500)])
    await assert.rejects(load(xml), { code: "bad_build" });
  await assert.rejects(engine.call("loadBuild"), { code: "bad_request" });
  assert.equal((await load(reference)).level, 60);
});

test("build yang ditolak PoB tidak membekas di build berikutnya", async () => {
  const before = await load(reference);
  for (const xml of [
    reference.replace(' id="SkillSelect"', ""),
    reference.replace('treeVersion="1_0"', 'treeVersion="9_9"'),
    reference.replace('targetVersion="0_1"', 'targetVersion="0_0"'),
  ]) {
    await assert.rejects(load(xml), { code: "bad_build" });
    assert.deepEqual(await load(reference), before);
  }
});

test("error di dalam PoB dibalas internal dan mesin tetap hidup", async (t) => {
  const broken = await startEngine(POB_DIR, fixture("crash-probe.lua"));
  t.after(() => broken.stop());
  await assert.rejects(load(reference, broken), { code: "internal", message: /rusak di dalam PoB/ });
  assert.deepEqual(await load(reference, broken), await load(reference));
});

test("gear, batas resist, dan atribut ikut dilaporkan", async () => {
  const b = await load(reference);
  assert.deepEqual(b.resistCaps, { Fire: 75, Cold: 75, Lightning: 75, Chaos: 75 });
  assert.deepEqual(b.gear.map((g) => g.slot), ["Weapon 1", "Helmet", "Body Armour", "Ring 1", "Ring 2", "Belt"]);
  assert.deepEqual(b.gear[3], { slot: "Ring 1", name: "Ember Loop, Ruby Ring", rarity: "RARE", runes: [], unread: [] });
  assert.ok(b.attributes.Dex > 0 && b.attributes.Str > 0 && b.attributes.Int > 0);

  const maksFire = reference.replace(/<CustomModifierBlock [^>]*>/, "$&+3% to maximum Fire Resistance");
  assert.equal((await load(maksFire)).resistCaps.Fire, 78);
});

test("skill bisa diganti tanpa mengubah angka tersimpan", async () => {
  const denganSpark = tambahSkill(reference, "Spark");
  const b = await loadWith(denganSpark, { kind: "skill", name: "Spark", nth: 1 });
  assert.deepEqual([b.mainSkill, b.skillFound], ["Spark", true]);
  // The numbers in the file are for Ice Strike, so they are compared before the skill changes.
  assert.deepEqual(b.mismatches, (await load(denganSpark)).mismatches);
  assert.ok(!b.mismatches.some((m) => m.stat.includes("DPS")));
  assert.deepEqual(b.fileSkill, { kind: "skill", name: "Ice Strike", nth: 1 });
  assert.notEqual(b.stats.CombinedDPS, (await load(reference)).stats.CombinedDPS);
});

test("skill yang tidak ada dilaporkan, bukan diganti diam-diam", async () => {
  const b = await loadWith(reference, { kind: "skill", name: "Fireball", nth: 1 });
  assert.deepEqual([b.skillFound, b.mainSkill], [false, "Ice Strike"]);
  assert.equal((await loadWith(reference, { kind: "skill", name: "Ice Strike", nth: 2 })).skillFound, false);
});

test("dua skill bernama sama dibedakan", async () => {
  const lemah = tambahSkill(reference, "Ice Strike", { level: 1 });
  const b = await loadWith(lemah, { kind: "skill", name: "Ice Strike", nth: 2 });
  assert.ok(b.skillFound);
  assert.deepEqual(b.skills.filter((s) => s.name === "Ice Strike").map((s) => s.nth), [1, 2]);
  assert.ok(b.dps.value! < (await load(lemah)).dps.value!);
});

test("skill tanpa DPS dan skill minion", async () => {
  assert.deepEqual((await load(gantiSkill(reference, "Herald of Ice"))).dps, { value: null, kind: "skill" });
  const m = await load(gantiSkill(reference, "Skeletal Sniper"));
  assert.equal(m.dps.kind, "minion");
  assert.ok(m.dps.value! > 0);
});

test("skill yang tidak bisa dipakai punya DPS 0, bukan tidak ada", async () => {
  assert.deepEqual((await load(pakai(reference, "Weapon 1", bow))).dps, { value: 0, kind: "skill" });
});

test("Full DPS dipakai kalau dua skill dicentang", async () => {
  const satu = await load(reference);
  assert.deepEqual([satu.dps.kind, satu.skills.filter((s) => s.inFullDps).length], ["skill", 1]);

  const dua = await load(tambahSkill(reference, "Spark", { inFullDps: true }));
  assert.deepEqual(dua.dps, { value: dua.stats.FullDPS, kind: "full" });
  assert.deepEqual(dua.fileSkill, { kind: "full" });
  assert.ok(dua.dps.value! > satu.dps.value!);

  // The player may also choose it with one skill, but not without any.
  assert.equal((await loadWith(reference, { kind: "full" })).dps.kind, "full");
  const tanpa = await loadWith(reference.replaceAll('includeInFullDPS="true"', 'includeInFullDPS="false"'), { kind: "full" });
  assert.deepEqual([tanpa.skillFound, tanpa.dps.kind], [false, "skill"]);
});

test("DPS setiap skill bisa diminta tanpa mengubah build", async () => {
  const b = await loadWith(tambahSkill(reference, "Spark"), { kind: "skill", name: "Ice Strike", nth: 1 });
  const daftar = await engine.call<SkillDps[]>("skillDps");
  assert.deepEqual(daftar.map((s) => [s.name, s.nth]), b.skills.map((s) => [s.name, s.nth]));
  assert.equal(daftar.find((s) => s.name === "Ice Strike")!.dps.value, b.dps.value);
  assert.ok(daftar.find((s) => s.name === "Spark")!.dps.value! > 0);
  const { slots } = await engine.call<CompareResult>("compareItem", { text: ringFire30 });
  assert.deepEqual(slots[0].before, b.stats);
});

test("cek item memakai skill yang dipilih, juga setelah build dimuat ulang", async () => {
  const spark = await loadWith(tambahSkill(reference, "Spark"), { kind: "skill", name: "Spark", nth: 1 });
  assert.equal(spark.mainSkill, "Spark");
  const { slots } = await engine.call<CompareResult>("compareItem", { text: ringFire30 });
  assert.equal(slots.length, 2);
  for (const { before } of slots) assert.deepEqual(before, spark.stats);
  const lagi = await engine.call<CompareResult>("compareItem", { text: ringFire30 });
  assert.deepEqual(lagi.slots, slots);
});

test("permintaan skill yang salah bentuk ditolak", async () => {
  for (const skill of ["Spark", { kind: "skill" }, { kind: "apa" }])
    await assert.rejects(engine.call("loadBuild", { xml: reference, skill }), { code: "bad_request" });
});
