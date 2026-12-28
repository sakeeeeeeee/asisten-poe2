import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeBuildCode } from "../app/core/build-code.ts";
import type { BuildChange, CraftTarget, Inspected, LevelUp } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { denganMod, dukung, kuat, reference, swapped, tambahSkill } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";

// Another build is looked at without leaving the one that is open, and the open one is written for the planner in the game.

const { call, load, compare } = useEngine();
const tinjau = (xml: string, options: object = {}) => call<Inspected>("inspectBuild", { xml, ...options });
const ubah = (...changes: BuildChange[]) => call<string>("editBuild", { changes });

test("build lain ditinjau tanpa mengganti yang terbuka", async () => {
  const semula = await load(kuat);
  const shelf = [{ id: "a", text: ringFire30 }];
  const target = await call<CraftTarget[]>("craftTargets", { shelf });
  const nilai = await compare(ringFire30);

  const lain = await tinjau(swapped);
  assert.equal(lain.info.gear.find((g) => g.slot === "Ring 1")!.name, (await tinjau(swapped)).info.gear.find((g) => g.slot === "Ring 1")!.name);
  assert.notEqual(lain.info.stats.FireResist, semula.stats.FireResist);
  assert.deepEqual(await compare(ringFire30), nilai, "yang terbuka masih build semula");
  // The engine still knows what the advice for crafting is about.
  assert.deepEqual(await call("craftPool", { target: target.find((t) => t.id.startsWith("shelf:") || t.id.includes("a"))!.id }).then(() => "ada", (e) => e.message), "ada");
});

test("build yang rusak ditolak, dan yang terbuka tetap ada", async () => {
  await load(kuat);
  const nilai = await compare(ringFire30);
  await assert.rejects(tinjau("<PathOfBuilding2><rusak></PathOfBuilding2>"));
  assert.deepEqual(await compare(ringFire30), nilai);
});

test("tanpa build yang terbuka juga bisa", async () => {
  const { info } = await tinjau(reference);
  assert.deepEqual([info.className, info.level, info.mainSkill], ["Monk", 60, "Ice Strike"]);
});

test("isi yang ditinjau: item dengan efeknya, passive, dan pengaturannya", async () => {
  const { info, parts, items, passives, config } = await tinjau(kuat);
  assert.equal(parts.skills.find((s) => s.isMain)!.name, "Ice Strike");
  const senjata = items.find((i) => i.slot === "Weapon 1")!;
  assert.equal(senjata.name, info.gear.find((g) => g.slot === "Weapon 1")!.name);
  assert.ok(senjata.lines.length > 0 && senjata.lines.every((line) => typeof line === "string"));
  assert.ok(config.length > 0);
  assert.notDeepEqual((await tinjau(denganMod(kuat, "+7 to maximum Life"))).config, config);

  await load(kuat);
  const { passives: dekat } = await call<LevelUp>("levelUp");
  const p = dekat.find((x) => x.kind === "Notable")!;
  const lebih = await tinjau(await ubah({ take: p.id, attribute: "Dex" }));
  const baru = lebih.passives.filter((x) => !passives.some((y) => y.id === x.id));
  assert.equal(baru.length, p.points);
  assert.deepEqual(baru.find((x) => x.id === p.id), { id: p.id, name: p.name, isBig: true, set: 0 });
});

test("skill utama dan musuh pemain ikut dipakai", async () => {
  const xml = tambahSkill(kuat, "Spark");
  const spark = await tinjau(xml, { skill: { kind: "skill", name: "Spark", nth: 1 }, enemy: "monster" });
  assert.deepEqual([spark.info.mainSkill, spark.info.skillFound, spark.info.enemy.kind, spark.info.enemy.level], ["Spark", true, "None", 60]);
  assert.equal((await tinjau(kuat, { skill: { kind: "skill", name: "Spark", nth: 1 } })).info.skillFound, false);
});

test("kode dari aplikasi dibaca kotak impor PoB sendiri", async () => {
  await load(reference);
  assert.deepEqual(await call("readCodeInPob", { code: encodeBuildCode(dukung(kuat, "Ice Strike", "Rapid Attacks I")) }), { isValid: true, xml: dukung(kuat, "Ice Strike", "Rapid Attacks I") });
});

type Planner = { name: string; ascendancy?: string; passives: { id: string }[]; skills: { id: string; support_skills?: unknown[] }[]; inventory_slots: { inventory_id: string; additional_text?: string }[] };

test("berkas untuk build planner di game", async () => {
  await load(dukung(kuat, "Ice Strike", "Rapid Attacks I"));
  const { passives: dekat } = await call<LevelUp>("levelUp");
  const p = dekat.find((x) => !x.hasAttributes)!;
  const xml = await ubah({ take: p.id }, { ascendancy: "Invoker" });
  const { passives } = await tinjau(xml);
  await load(xml);
  const build = JSON.parse((await call<{ text: string }>("plannerFile", { name: "Biksu é" })).text) as Planner;
  assert.equal(build.name, "Biksu é");
  assert.ok(build.ascendancy);
  assert.ok(build.passives.length >= passives.length && build.passives.every(({ id }) => typeof id === "string" && id));
  const ice = build.skills.find(({ id }) => id.includes("IceStrike"))!;
  assert.equal(ice.support_skills!.length, 1);
  assert.ok(build.inventory_slots.some(({ inventory_id }) => inventory_id === "Weapon1"));
  // PoB reads its own file back to the same passives.
  assert.equal(await call("readPlanner", { text: JSON.stringify(build) }), build.passives.length);
});

test("berkas untuk game dari karakter yang masih kosong tetap berisi daftar", async () => {
  await load(await call<string>("newBuild", { className: "Monk", level: 1, act: 1 }));
  const { text } = await call<{ text: string }>("plannerFile", { name: "Baru" });
  assert.match(text, /"passives": ?\[/);
  assert.match(text, /"skills": ?\[/);
});
