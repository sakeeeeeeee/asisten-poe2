import assert from "node:assert/strict";
import { test } from "node:test";
import type { CompareResult } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { gantiSkill, pakai, reference } from "./fixtures/builds.ts";
import { amulet, greathammer, helmQuality10, mace, ringFire30, sceptre, shield, wand } from "./fixtures/items.ts";

const { call, load, compare } = useEngine();

test("membandingkan tidak mengubah build", async () => {
  await load(pakai(pakai(gantiSkill(reference, "Boneshatter"), "Weapon 1", mace), "Weapon 2", shield));
  const awal = await call<string>("save");
  const compareAll = async () => {
    const results: CompareResult[] = [];
    for (const text of [ringFire30, amulet, greathammer, mace, sceptre, wand, shield, helmQuality10])
      results.push(await compare(text));
    return results;
  };

  const pertama = await compareAll();
  assert.deepEqual(await compareAll(), pertama);
  assert.equal(await call("save"), awal);

  // Not even when PoB breaks halfway.
  await call("breakPob", { times: 1 });
  await assert.rejects(compare(greathammer), { code: "internal", message: /rusak di dalam PoB/ });
  assert.equal(await call("save"), awal);
  assert.deepEqual(await compareAll(), pertama);
});
