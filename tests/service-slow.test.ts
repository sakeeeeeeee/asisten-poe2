import assert from "node:assert/strict";
import { test } from "node:test";
import { EngineService } from "../app/engine/service.ts";
import { reference } from "./fixtures/builds.ts";
import { amulet, ringFire30 } from "./fixtures/items.ts";
import { fixture, POB_DIR, POBHOST } from "./paths.ts";

// The tests that have to wait for a time limit.

const ITEM_MACET = `${ringFire30}Hangs the Engine\n`;

test("mesin macet dimulai ulang", async (t) => {
  const events: string[] = [];
  const service = new EngineService({ host: POBHOST, script: fixture("hang-probe.lua"), timeoutMs: 4000, log: (e) => events.push(e) });
  t.after(() => service.close());
  await service.open(POB_DIR);
  await service.load(reference);
  const normal = await service.compare(ringFire30);
  await assert.rejects(service.compare(ITEM_MACET), { code: "engine_stopped" });
  assert.ok(events.includes("timeout"));
  assert.deepEqual(await service.compare(ringFire30), normal);
});

test("memori dibersihkan sekali saat menganggur", async (t) => {
  const log: string[] = [];
  const cepat = new EngineService({ host: POBHOST, script: fixture("hang-probe.lua"), idleMs: 100, log: (e) => log.push(e) });
  t.after(() => cepat.close());
  await cepat.open(POB_DIR);
  assert.deepEqual(log, ["start"]); // once: every start takes the player two seconds
  await cepat.load(reference);
  await Promise.all([cepat.compare(ringFire30), cepat.compare(amulet)]);
  assert.ok(!log.includes("collect"));
  await new Promise((resolve) => setTimeout(resolve, 1500));
  assert.equal(log.filter((e) => e === "collect").length, 1);
  await cepat.close();
  await assert.rejects(cepat.compare(ringFire30), { code: "closed" });
});
