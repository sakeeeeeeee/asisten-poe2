import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { type BuildInfo, POB_DIR, PobEngine } from "./engine-client.ts";
import { gantiPlayerStat, reference, ubahPlayerStat } from "./fixtures/builds.ts";

let engine: PobEngine;

before(async () => {
  engine = await PobEngine.start(POB_DIR);
});
after(() => engine?.stop());

const load = (xml: string, from = engine) => from.call<BuildInfo>("loadBuild", { xml });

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
  const probe = fileURLToPath(new URL("fixtures/crash-probe.lua", import.meta.url));
  const broken = await PobEngine.start(POB_DIR, probe);
  t.after(() => broken.stop());
  await assert.rejects(load(reference, broken), { code: "internal", message: /rusak di dalam PoB/ });
  assert.deepEqual(await load(reference, broken), await load(reference));
});
