import assert from "node:assert/strict";
import { test } from "node:test";
import type { BuildChange, BuildInfo, BuildParts, FoundGem, FoundPassive, StartOptions, Stats } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { dukung, kuat, reference, terpakai } from "./fixtures/builds.ts";

// A character made without PoB: from its class and level to the numbers that PoB gives the same character.

const { call, load } = useEngine();
const ubah = (...changes: BuildChange[]) => call<string>("editBuild", { changes });
const bagian = () => call<BuildParts>("describeBuild");
const gem = async (query: string, group?: number) => (await call<{ gems: FoundGem[] }>("findGems", { query, group })).gems;
const baru = (className = "Monk", level = 60, act = 7) => call<string>("newBuild", { className, level, act });

test("pilihan untuk karakter baru", async () => {
  const { classes, actLevels } = await call<StartOptions>("startOptions");
  assert.deepEqual(classes.find((c) => c.name === "Monk")!.ascendancies, ["Martial Artist", "Invoker", "Acolyte of Chayula"]);
  assert.ok(classes.length >= 8 && classes.every((c) => c.ascendancies.length > 0 && !c.ascendancies.includes("None")));
  assert.deepEqual(actLevels, [1, 16, 33, 46, 54, 61, 65]);
});

test("karakter baru: class, level, dan act", async () => {
  const info = await load(await baru("Witch", 20, 2));
  assert.deepEqual([info.className, info.level, info.act, info.passivePoints, info.gear, info.ascendClassName], ["Witch", 20, 2, 0, [], "None"]);
  assert.equal(info.stats.FireResist, -10);
  assert.ok(info.stats.Life > 100);
  for (const salah of [["Penyihir", 1, 1], ["Monk", 0, 1], ["Monk", 1, 9]] as [string, number, number][]) await assert.rejects(baru(...salah), { code: "bad_change" });
  const slots = (await bagian()).slots.map((s) => s.label);
  assert.deepEqual(slots.filter((s) => /^Weapon/.test(s)), ["Weapon 1", "Weapon 1 Swap", "Weapon 2", "Weapon 2 Swap"]);
  assert.ok(["Helmet", "Ring 2", "Belt", "Life Flask", "Mana Flask"].every((s) => slots.includes(s)) && !slots.some((s) => /Set 3|Arm |Leg /.test(s)), slots.join());
  // The character that was open is still there.
  await load(kuat);
  await baru();
  assert.equal((await call<BuildParts>("describeBuild")).skills[0].name, "Ice Strike");
});

test("skill pertama jadi skill utama, support dan level untuk skill mana pun", async () => {
  await load(await baru());
  const [spark] = await gem("spark");
  assert.equal(spark.name, "Spark");
  assert.ok(spark.level > 10 && spark.level < 20 && spark.maxLevel === 20 && spark.text.length > 10);
  let info = await load(await ubah({ addSkill: spark.id, gemLevel: 12 }));
  assert.equal(info.mainSkill, "Spark");
  const [ice] = await gem("ice strike");
  await load(await ubah({ addSkill: ice.id, gemLevel: 13 }));
  const { skills } = await bagian();
  assert.deepEqual(skills.map((s) => [s.group, s.name, s.level, s.maxLevel, s.isMain, s.supports]), [[1, "Spark", 12, 20, true, []], [2, "Ice Strike", 13, 20, false, []]]);
  // Supports are only offered for the skill that they work with.
  assert.equal((await gem("rapid attacks", 1)).length, 0);
  const [rapid] = await gem("rapid attacks", 2);
  await load(await ubah({ addSupport: rapid.id, group: 2 }, { gemLevel: 14, group: 2 }));
  const sesudah = (await bagian()).skills;
  assert.deepEqual([sesudah[1].level, sesudah[1].supports.map((s) => s.name), sesudah[0].supports], [14, [rapid.name], []]);
  info = await load(await ubah({ removeSkill: 1 }));
  assert.deepEqual([info.mainSkill, (await bagian()).skills.length], ["Ice Strike", 1]);
  await assert.rejects(ubah({ removeSkill: 5 }), { code: "bad_change" });
  await assert.rejects(ubah({ addSkill: rapid.id }), { code: "bad_change" });
});

test("hadiah quest, dengan pilihan kalau ada", async () => {
  const semula = await load(await baru("Monk", 20, 2));
  const { quests } = await bagian();
  const winter = quests.find((q) => q.name === "Head of the Winter Wolf")!;
  assert.deepEqual([winter.stats, winter.isTaken, winter.options], [["+10% to Cold Resistance"], false, []]);
  const tattoo = quests.find((q) => q.name === "Tattoo of Ngamahu")!;
  assert.deepEqual(tattoo.options.map((o) => o.stats), [["+5 to Strength"], ["+5% to Fire Resistance"]]);
  const info = await load(await ubah({ take: winter.id }, { take: tattoo.id, option: 2 }));
  assert.deepEqual([info.stats.ColdResist - semula.stats.ColdResist, info.stats.FireResist - semula.stats.FireResist], [10, 5]);
  assert.equal(info.passivePoints, 0, "hadiah quest tidak memakai poin");
  const punya = (await bagian()).quests.filter((q) => q.isTaken);
  assert.deepEqual(punya.map((q) => [q.name, q.option]), [["Head of the Winter Wolf", null], ["Tattoo of Ngamahu", 2]]);
  assert.equal((await load(await ubah({ refund: winter.id }, { refund: tattoo.id }))).stats.ColdResist, semula.stats.ColdResist);
  await load(await baru());
  await assert.rejects(ubah({ take: tattoo.id }), { code: "bad_change" });
});

test("ascendancy dan passive-nya", async () => {
  await load(await baru("Monk", 40, 3));
  const cari = async (query: string) => (await call<{ passives: FoundPassive[] }>("findPassives", { query })).passives;
  const info = await load(await ubah({ ascendancy: "Invoker" }));
  assert.equal(info.ascendClassName, "Invoker");
  const milik = (await cari("e")).filter((p) => p.isAscendancy);
  const [satu] = milik.length ? milik : (await cari("increased")).filter((p) => p.isAscendancy);
  assert.ok(satu, "passive ascendancy bisa dicari");
  const sesudah = await load(await ubah({ take: satu.id }));
  assert.equal(sesudah.passivePoints, 0, "poin ascendancy dihitung sendiri");
  assert.equal((await load(await ubah({ ascendancy: "None" }))).ascendClassName, "None");
  await assert.rejects(ubah({ ascendancy: "Deadeye" }), { code: "bad_change" });
});

test("build contoh yang disusun ulang dari nol: angkanya sama", async () => {
  const contoh = dukung(reference, "Ice Strike", "Rapid Attacks I");
  const asli = await load(contoh);
  const passives = await call<{ passives: FoundPassive[] }>("findPassives", { query: "e" });
  const diambil = [...contoh.matchAll(/ nodes="([^"]*)"/g)].flatMap(([, list]) => list.split(",").map(Number)).filter(Boolean);
  assert.ok(passives && terpakai(contoh).length >= 6);
  await load(await baru("Monk", asli.level, asli.act));
  let xml = await ubah(...terpakai(contoh).map(({ slot, text }) => ({ wear: text, place: slot })));
  await load(xml);
  const [ice] = await gem("ice strike");
  xml = await ubah({ addSkill: ice.id, gemLevel: 13 });
  await load(xml);
  const { skills } = await bagian();
  const { group } = skills.find((s) => s.name === "Ice Strike")!;
  const [rapid] = await gem("rapid attacks i", group);
  xml = await ubah({ addSupport: rapid.id, group });
  let info = await load(xml);
  // The passives of the file that are not the start of the class.
  for (const id of diambil) {
    const berhasil = await ubah({ take: id, attribute: "Str" }).catch(() => null);
    if (berhasil) info = await load(berhasil);
  }
  assert.deepEqual([info.passivePoints, info.mainSkill, info.gear.map((g) => [g.slot, g.name])], [asli.passivePoints, asli.mainSkill, asli.gear.map((g) => [g.slot, g.name])]);
  const beda = Object.entries(asli.stats as Stats).filter(([nama, nilai]) => nama !== "FullDPS" && Math.abs(info.stats[nama as "Life"] - nilai) > Math.abs(nilai) * 1e-6 + 1e-6);
  assert.deepEqual(beda.map(([nama, nilai]) => `${nama}: ${info.stats[nama as "Life"]} dan ${nilai}`), []);
});
