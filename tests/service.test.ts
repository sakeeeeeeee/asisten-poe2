import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { EngineService } from "../app/engine/service.ts";
import { pakai, reference, swapped } from "./fixtures/builds.ts";
import { amulet, ringAdvanced, ringFire30, ringImpor } from "./fixtures/items.ts";
import { fixture, POB_DIR, POBHOST } from "./paths.ts";

const ITEM_MAUT = `${ringFire30}Kills the Engine\n`;

let service: EngineService;
let events: string[] = [];

before(async () => {
  service = new EngineService({
    host: POBHOST, script: fixture("hang-probe.lua"), idleMs: 60_000, log: (event) => events.push(event),
  });
  const { pobVersion } = await service.open(POB_DIR);
  assert.equal(pobVersion, "0.28.1");
});
beforeEach(() => (events = []));
after(() => service.close());

test("cek pemain didahulukan dari antrean rak", async () => {
  await service.load(reference);
  const selesai: string[] = [];
  const rak = [1, 2, 3, 4].map((n) => service.compare(amulet, { later: true }).then(() => selesai.push(`rak ${n}`)));
  await Promise.all([...rak, service.compare(ringFire30).then(() => selesai.push("pemain"))]);
  assert.deepEqual(selesai, ["rak 1", "pemain", "rak 2", "rak 3", "rak 4"]);
});

test("hitungan pemain yang berpotong-potong tidak disela pekerjaan latar", async () => {
  await service.load(reference);
  const selesai: string[] = [];
  const latar = [1, 2, 3].map((n) => service.compare(amulet, { later: true }).then(() => selesai.push(`latar ${n}`)));
  for (const n of [1, 2, 3]) {
    await service.compare(ringFire30);
    selesai.push(`potongan ${n}`);
  }
  await Promise.all(latar);
  assert.deepEqual(selesai, ["latar 1", "potongan 1", "potongan 2", "potongan 3", "latar 2", "latar 3"]);
});

test("item yang mematikan mesin ditolak, yang lain tetap jalan dengan build yang sama", async () => {
  await service.load(reference);
  const normal = await service.compare(ringFire30);
  await assert.rejects(service.compare(ITEM_MAUT), { code: "engine_stopped" });
  assert.deepEqual(events.filter((e) => e === "start").length, 1); // tried once more in a new engine
  assert.deepEqual(await service.compare(ringFire30), normal);
});

test("jawaban untuk build lama tidak dipakai setelah build baru dimuat", async () => {
  await service.load(reference);
  const lama = [service.compare(ringFire30), service.compare(amulet, { later: true })].map((p) => p.catch((e) => e.code));
  const { stats } = await service.load(swapped);
  assert.deepEqual(await Promise.all(lama), ["superseded", "superseded"]);
  assert.deepEqual((await service.compare(amulet)).slots[0].before, stats);
});

test("build yang rusak tidak menggantikan build yang dipakai", async () => {
  const { stats } = await service.load(reference);
  await assert.rejects(service.load("rusak"), { code: "bad_build" });
  assert.deepEqual((await service.compare(ringFire30)).slots[0].before, stats);
});

test("pilihan skill bertahan setelah mesin dimulai ulang", async () => {
  const quarterstaffStrike = { kind: "skill", name: "Quarterstaff Strike", nth: 1 } as const;
  const { stats } = await service.load(reference, quarterstaffStrike);
  await assert.rejects(service.compare(ITEM_MAUT), { code: "engine_stopped" });
  assert.deepEqual((await service.compare(ringFire30)).slots[0].before, stats);
});

test("percobaan craft menunggu pemain, dan batal kalau build berganti", async () => {
  await service.load(pakai(reference, "Ring 2", ringImpor));
  const ring = { target: "worn:Ring 2", change: { remove: [0] } };
  const selesai: string[] = [];
  const craft = [1, 2].map((n) => service.tryCrafts([ring]).then(() => selesai.push(`craft ${n}`)));
  await Promise.all([...craft, service.compare(ringFire30).then(() => selesai.push("pemain"))]);
  assert.deepEqual(selesai, ["craft 1", "pemain", "craft 2"]);

  const lama = [
    service.tryCrafts([ring]), service.craftTargets([]), service.craftPool("worn:Ring 2"),
    service.craftEssences("worn:Ring 2"), service.craftRunes("worn:Ring 2"), service.craftBases(),
  ].map((p) => p.then(() => "selesai", (e) => e.code));
  await service.load(swapped);
  assert.deepEqual(await Promise.all(lama), Array(6).fill("superseded"));
});

test("item rak yang dicoba tetap dikenal setelah mesin dimulai ulang", async () => {
  await service.load(reference);
  await service.craftTargets([{ id: "a", text: ringAdvanced }]);
  const coba = () => service.tryCrafts([{ target: "shelf:a:Ring 1", change: { remove: [0] } }], { exact: true });
  const normal = await coba();
  assert.ok(!("error" in normal[0]));
  await assert.rejects(service.compare(ITEM_MAUT), { code: "engine_stopped" });
  assert.deepEqual(await coba(), normal);
  await service.load(reference); // the new build starts without them
  assert.ok("error" in (await coba())[0]);
});

test("error biasa dari mesin tidak menyalakan ulang apa pun", async () => {
  await service.load(pakai(reference, "Ring 1", null));
  await assert.rejects(service.compare("halo"), { code: "not_an_item" });
  assert.deepEqual(events, []);
});

test("ditutup saat mesin sedang dinyalakan: tidak ada mesin yang tertinggal", async () => {
  const lain = new EngineService({ host: POBHOST, script: fixture("hang-probe.lua") });
  const membuka = assert.rejects(lain.open(POB_DIR), { code: "closed" });
  await new Promise((done) => setTimeout(done, 100));
  await lain.close();
  await membuka;
});
