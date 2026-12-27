import assert from "node:assert/strict";
import { test } from "node:test";
import type { BuildInfo, CompareResult, LevelUpAnswer } from "../app/core/types.ts";
import { sampai, useKomputer } from "./assistant-helpers.ts";
import { useEngine } from "./compare-helpers.ts";
import { denganMod, kuat, tambahSkill } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";

// Against whom the numbers are. PoB starts with the hardest boss of the end of the game, whatever the level.

const { call } = useEngine();
const { siap } = useKomputer();
const muat = (enemy?: string, xml = kuat) => call<BuildInfo>("loadBuild", { xml, enemy });
const rendah = kuat.replace('level="60"', 'level="18"');

test("tanpa pilihan, musuhnya seperti di PoB", async () => {
  const info = await muat();
  assert.deepEqual(info.enemy, { kind: "Pinnacle", level: 82, resist: 50 });
  assert.deepEqual(info.fileEnemy, info.enemy);
});

test("monster dan boss seleveI karakter", async () => {
  const pob = await muat(undefined, rendah);
  const monster = await muat("monster", rendah);
  assert.deepEqual([monster.enemy, monster.fileEnemy], [{ kind: "None", level: 18, resist: 0 }, pob.enemy]);
  assert.ok(monster.dps.value! > pob.dps.value!, `${monster.dps.value} dan ${pob.dps.value}`);
  assert.equal(monster.stats.Life, pob.stats.Life);
  assert.deepEqual(monster.mismatches, pob.mismatches);
  const boss = await muat("boss", rendah);
  assert.deepEqual(boss.enemy, { kind: "Boss", level: 18, resist: 30 });
  assert.ok(boss.dps.value! < monster.dps.value!);
  // What the player filled in about the enemy in PoB belongs to that enemy.
  const diisi = rendah.replace(/<ConfigSet\b[^>]*>/, (tag) => `${tag}<Input name="enemyLevel" number="70"/><Input name="enemyFireResist" number="60"/>`);
  assert.deepEqual((await muat("monster", diisi)).stats, monster.stats);
  await assert.rejects(muat("naga"), { code: "bad_request" });
});

test("angka seperti di panel Skills game: tanpa armour dan resist musuh, siapa pun musuhnya", async () => {
  const polos = rendah.replace(/<ConfigSet\b[^>]*>/, (tag) => `${tag}${["Armour", "FireResist", "ColdResist", "LightningResist", "ChaosResist"].map((name) => `<Input name="enemy${name}" number="0"/>`).join("")}`);
  const harap = (await muat(undefined, polos)).dps.value!;
  for (const enemy of [undefined, "monster", "boss"]) {
    const info = await muat(enemy, rendah);
    // The DPS of the app also has the damage over time in it: here an Ignite of 0.01.
    assert.ok(Math.abs(info.panelDps! / harap - 1) < 1e-4, `${enemy}: ${info.panelDps} dan ${harap}`);
    assert.ok(info.panelDps! > info.dps.value!);
  }
  // It is not known what the game shows when attacks can miss, nor for several skills together.
  const meleset = await muat("monster", denganMod(rendah, "90% less Accuracy Rating"));
  assert.ok(meleset.dps.value! > 0);
  assert.equal(meleset.panelDps, null);
  // Asking for it changes nothing else.
  assert.deepEqual((await muat("monster", rendah)).stats, (await muat("monster", rendah)).stats);
});

test("musuhnya tetap sama setelah mesin membuka build itu lagi", async () => {
  const { stats } = await muat("monster", rendah);
  await call("skillDps"); // opens the build again
  const r = await call<CompareResult>("compareItem", { text: ringFire30 });
  assert.deepEqual(r.slots[0].before, stats);
  assert.deepEqual((await call<CompareResult>("compareItem", { text: ringFire30 })).slots[0].before, stats);
});

test("aplikasi menawarkan musuh yang cocok, dan mengingat pilihannya", async () => {
  const { k, app } = await siap(rendah);
  const semula = app.view.character!;
  assert.deepEqual([semula.enemy, semula.isEnemyTooHard], ["pob", true]);
  await app.setEnemy("monster");
  const c = app.view.character!;
  assert.deepEqual([c.enemy, c.isEnemyTooHard, c.info.enemy.level], ["monster", false, 18]);
  assert.ok(c.info.dps.value! > semula.info.dps.value!);
  assert.equal(c.history[0].enemy, "monster");
  // Also for the next version of the character.
  await k.simpan("monk", denganMod(rendah, "+7 to maximum Life"));
  await sampai(app, (v) => v.character!.history.length > 1 && !v.busy);
  assert.equal(app.view.character!.info.enemy.kind, "None");
  // Staying with PoB is a choice too, and then it does not ask again.
  await app.setEnemy("pob");
  assert.deepEqual([app.view.character!.enemy, app.view.character!.isEnemyTooHard, app.view.character!.info.enemy.kind], ["pob", false, "Pinnacle"]);
  assert.equal((await app.setEnemy("naga" as never)).ok, false);
  assert.equal(app.view.character!.enemy, "pob");
});

test("selama musuhnya diganti, pilihan baru tidak bercampur dengan angka lama", async () => {
  const { app } = await siap(rendah);
  const lama = await app.planLevelUp();
  const tercampur: string[] = [];
  let pertama: Promise<LevelUpAnswer> | undefined; // like the screen, which asks as soon as it sees the new enemy
  app.onChange(({ character }) => {
    const { enemy, info } = character!;
    if ((enemy === "monster") !== (info.enemy.kind === "None")) tercampur.push(`${enemy}, ${info.enemy.kind}`);
    if (enemy === "monster") pertama ??= app.planLevelUp();
  });
  await app.setEnemy("monster");
  assert.deepEqual(tercampur, []);
  const saran = await pertama!;
  assert.deepEqual(saran, await app.planLevelUp());
  assert.notDeepEqual(saran, lama);
});

test("selama skill-nya diganti juga tidak", async () => {
  const { app } = await siap(tambahSkill(rendah, "Spark"));
  const tercampur: string[] = [];
  app.onChange(({ character }) => {
    const { skill, skillLabel } = character!;
    if (skill?.kind !== "skill" || skill.name !== skillLabel) tercampur.push(`${JSON.stringify(skill)}, ${skillLabel}`);
  });
  assert.deepEqual(await app.confirmSkill({ kind: "skill", name: "Spark", nth: 1 }), { ok: true });
  assert.deepEqual([tercampur, app.view.character!.skillLabel], [[], "Spark"]);
});

test("karakter di akhir game tidak ditawari", async () => {
  const { app } = await siap(kuat.replace('level="60"', 'level="80"'));
  assert.equal(app.view.character!.isEnemyTooHard, false);
});
