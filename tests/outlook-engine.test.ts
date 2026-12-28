import assert from "node:assert/strict";
import { test } from "node:test";
import type { BuildInfo, Outlook } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { denganMod, kuat } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";

// How many hits the character survives now and in the next act, as PoB calculates it.

const { call } = useEngine();
const diAct = (act: number, level = 20, xml = kuat) =>
  xml.replace(/level="60"/, `level="${level}"`).replace(/<ConfigSet\b[^>]*>/, (tag) => `${tag}<Input name="resistancePenalty" number="${-10 * (act - 1)}"/>`);
const muat = (xml: string, enemy?: string) => call<BuildInfo>("loadBuild", { xml, enemy });
const lihat = async (xml: string, enemy?: string) => (await muat(xml, enemy), call<Outlook | null>("outlook"));

test("tiga keadaan: sekarang, akhir act ini, dan awal act berikutnya", async () => {
  const { act, next, stages } = (await lihat(diAct(2)))!;
  assert.deepEqual([act, next, stages.map(({ id, act, level }) => [id, act, level])], [2, 3, [["now", 2, 20], ["end", 2, 31], ["next", 3, 33]]]);
  const [now, end, awal] = stages;
  assert.ok(now.hits > end.hits && end.hits > awal.hits, stages.map(({ hits }) => hits).join());
  assert.deepEqual(end.resists, now.resists);
  for (const type of ["Fire", "Cold", "Lightning"] as const) assert.equal(awal.resists[type], now.resists[type] - 10, type);
  assert.equal(awal.resists.Chaos, now.resists.Chaos);
});

test("angkanya sama dengan build yang benar-benar ada di act itu", async () => {
  // The same character, once seen from Act 2 and once when it is in Act 3, against a boss of the same level.
  const dariJauh = (await lihat(diAct(2, 33)))!.stages.at(-1)!;
  const disana = (await lihat(diAct(3, 33)))!.stages[0];
  assert.deepEqual({ ...dariJauh, id: "now" }, disana);
  const { stats, act } = await muat(diAct(3, 33), "boss");
  assert.deepEqual([act, dariJauh.resists], [3, { Fire: stats.FireResist, Cold: stats.ColdResist, Lightning: stats.LightningResist, Chaos: stats.ChaosResist }]);
});

test("level yang sudah lewat, act terakhir, dan endgame", async () => {
  const tinggi = (await lihat(diAct(2, 40)))!;
  assert.deepEqual(tinggi.stages.map(({ id, level }) => [id, level]), [["now", 40], ["next", 33]]);
  assert.ok(tinggi.stages[1].hits > tinggi.stages[0].hits, "boss level 33 lebih ringan dari boss level 40");
  const enam = (await lihat(diAct(6, 60)))!;
  assert.deepEqual([enam.next, enam.stages.at(-1)!.level], [7, 65]);
  assert.equal(await lihat(diAct(7)), null);
});

test("lebih tahan berarti lebih banyak pukulan, dan musuh pilihan pemain tidak berpengaruh", async () => {
  const semula = (await lihat(diAct(2)))!;
  const kuatLagi = (await lihat(denganMod(diAct(2), "+500 to maximum Life")))!;
  semula.stages.forEach(({ hits }, i) => assert.ok(kuatLagi.stages[i].hits > hits * 1.1));
  for (const enemy of ["monster", "boss"]) assert.deepEqual(await lihat(diAct(2), enemy), semula, enemy);
  const diisi = diAct(2).replace(/<ConfigSet\b[^>]*>/, (tag) => `${tag}<Input name="enemyLevel" number="70"/><Input name="enemyFireDamage" number="9999"/>`);
  assert.deepEqual(await lihat(diisi), semula, "isi Config untuk musuh lain");
});

test("build yang terbuka tetap sama sesudahnya", async () => {
  const semula = await muat(diAct(2), "monster");
  const banding = await call<object>("compareItem", { text: ringFire30 });
  await call("outlook");
  assert.deepEqual(await call("compareItem", { text: ringFire30 }), banding);
  assert.deepEqual(await muat(diAct(2), "monster"), semula);
});
