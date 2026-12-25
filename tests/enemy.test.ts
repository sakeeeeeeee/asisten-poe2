import assert from "node:assert/strict";
import { test } from "node:test";
import type { BuildInfo, CompareResult } from "../app/core/types.ts";
import { sampai, useKomputer } from "./assistant-helpers.ts";
import { useEngine } from "./compare-helpers.ts";
import { denganMod, kuat } from "./fixtures/builds.ts";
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
  const diisi = rendah.replace(/<Config\b[^>]*>/, (tag) => `${tag}<Input name="enemyLevel" number="70"/><Input name="enemyFireResist" number="60"/>`);
  assert.deepEqual((await muat("monster", diisi)).stats, monster.stats);
  await assert.rejects(muat("naga"), { code: "bad_request" });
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

test("karakter di akhir game tidak ditawari", async () => {
  const { app } = await siap(kuat.replace('level="60"', 'level="80"'));
  assert.equal(app.view.character!.isEnemyTooHard, false);
});
