import assert from "node:assert/strict";
import { test } from "node:test";
import { useKomputer } from "./assistant-helpers.ts";
import { ringFire30 } from "./fixtures/items.ts";
import { reference } from "./fixtures/builds.ts";
import { terpakai } from "./fixtures/builds.ts";
import { POB_DIR } from "./paths.ts";

// From an app that was just installed, on a computer without PoB, to advice.

const { komputerBaru, buka, siap } = useKomputer();

test("karakter dibuat di aplikasi, tanpa PoB sama sekali", async () => {
  const k = await komputerBaru();
  k.bundled = POB_DIR;
  const app = await buka(k);
  await app.ready;
  assert.equal(app.view.setup, "build");
  const start = await app.startOptions();
  assert.ok(start.ok && start.options.classes.some(({ name }) => name === "Monk"));
  assert.deepEqual(await app.createCharacter({ name: " Biksu ", className: "Monk", level: 18, act: 2 }), { ok: true });
  const c = () => app.view.character!;
  assert.deepEqual([app.view.setup, c().name, c().info.level, c().info.act, c().skill, c().enemy, c().isEnemyTooHard], ["done", "Biksu", 18, 2, null, "monster", false]);

  // Gear before there is any skill, judged like any other item.
  const ring = await app.check(ringFire30);
  assert.ok(ring.ok, JSON.stringify(ring));
  const senjata = terpakai(reference).find(({ slot }) => slot === "Weapon 1")!;
  assert.deepEqual(await app.edit([{ wear: senjata.text, place: "Weapon 1" }], "Senjata"), { ok: true });
  assert.equal(app.view.setup, "done", "serangan bawaan senjata tidak membuat panduan awal muncul lagi");

  const { gems } = await app.findGems("ice strike") as { ok: true; gems: { id: string; name: string }[] };
  assert.deepEqual(await app.edit([{ addSkill: gems[0].id, gemLevel: 5 }], "Ice Strike"), { ok: true });
  assert.deepEqual([c().skill, c().skillLabel, c().skillQuestion, app.view.setup], [{ kind: "skill", name: "Ice Strike", nth: 1 }, "Ice Strike", null, "done"]);
  assert.ok(c().info.dps.value! > 0);
  // A second skill does not take over.
  const spark = await app.findGems("spark") as { ok: true; gems: { id: string }[] };
  await app.edit([{ addSkill: spark.gems[0].id, gemLevel: 5 }], "Spark");
  assert.equal(c().skillLabel, "Ice Strike");

  const plan = await app.planLevelUp();
  assert.ok(plan.ok && plan.plan.passives.length > 0 && plan.plan.support!.additions.length > 0 && plan.plan.gem!.level === 5);
  const parts = await app.describeBuild();
  assert.ok(parts.ok && parts.parts.skills.length === 3 && parts.parts.slots.find((s) => s.slot === "Weapon 1")!.name);
  // Without the main skill another one takes its place.
  const { group } = parts.parts.skills.find((s) => s.name === "Ice Strike")!;
  assert.deepEqual(await app.edit([{ removeSkill: group }], "x"), { ok: true });
  assert.deepEqual([c().skillLabel, app.view.setup], ["Spark", "done"]);
  await app.undo();
  assert.equal(c().skillLabel, "Ice Strike");
  await app.close();

  const lagi = await buka(k);
  await lagi.ready;
  assert.deepEqual([lagi.view.setup, lagi.view.character!.name, lagi.view.character!.skillLabel, lagi.view.notices], ["done", "Biksu", "Ice Strike", []]);
});

test("karakter baru di samping yang sudah ada", async () => {
  const { app } = await siap(reference);
  assert.deepEqual(await app.createCharacter({ name: "", className: "Witch", level: 1, act: 1 }), { ok: true });
  assert.deepEqual([app.view.characters.map((c) => c.name), app.view.character!.info.className], [["monk", "Witch"], "Witch"]);
  const salah = await app.createCharacter({ name: "x", className: "Penyihir", level: 1, act: 1 });
  assert.ok(!salah.ok);
  assert.equal(app.view.characters.length, 2);
  await app.activate(app.view.characters[0].id);
  assert.equal(app.view.character!.skillLabel, "Ice Strike");
});
