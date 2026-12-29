import assert from "node:assert/strict";
import { test } from "node:test";
import type { BuildInfo, FutureStop, LevelUp, Outlook, SkillChoice } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { dukung, kuat, pakai, reference, tambahSkill } from "./fixtures/builds.ts";
import { chaosWand, ringFire30 } from "./fixtures/items.ts";

// The character at later levels, calculated by PoB.

const { call, compare } = useEngine();
const ice: SkillChoice = { kind: "skill", name: "Ice Strike", nth: 1 };
const load = (xml: string, skill: SkillChoice = ice) => call<BuildInfo>("loadBuild", { xml, skill, enemy: "monster" });
const nanti = (...stops: { level: number; nodes: number[]; isNow?: boolean }[]) => call<FutureStop[]>("future", { stops });
const muda = dukung(kuat, "Ice Strike", "Rapid Attacks I").replace('level="60"', 'level="30"').replace(/(<Gem [^>]*)level="\d+"([^>]*nameSpec="Ice Strike")/, '$1level="5"$2');
const dekat = (a: number, b: number, apa: string) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.abs(b) + 1e-6, `${apa}: ${a} dan ${b}`);

test("level pertama adalah karakter sekarang, dan yang berikutnya sama dengan mengubahnya sendiri", async () => {
  const sekarang = await load(muda);
  const outlook = await call<Outlook | null>("outlook");
  const { passives } = await call<LevelUp>("levelUp");
  const satu = passives.find((p) => p.points === 1 && !p.hasAttributes)!;
  const stops = await nanti({ level: 30, nodes: [], isNow: true }, { level: 34, nodes: [satu.id] }, { level: 65, nodes: [] });
  assert.deepEqual(stops.map(({ level }) => level), [30, 34, 65]);
  dekat(stops[0].dps!, sekarang.dps.value!, "DPS sekarang");
  if (outlook) dekat(stops[0].hits, outlook.stages[0].hits, "pukulan boss sekarang");
  const gem = stops[1].gemLevel!;
  assert.ok(gem > stops[0].gemLevel! && stops[2].gemLevel! > gem, `gem ${stops.map((s) => s.gemLevel).join()}`);
  const xml = await call<string>("editBuild", { changes: [{ level: 34 }, { takeAll: [satu.id] }, { gemLevel: gem }, { act: stops[1].act }] });
  dekat(stops[1].dps!, (await load(xml)).dps.value!, "DPS di level 34");
  assert.ok(stops[2].life > stops[1].life && stops[1].life > stops[0].life && stops[2].hits < stops[0].hits);
  assert.equal(stops[2].act, 7, "level 65 sudah endgame");
});

test("life monsternya dari tabel PoB, dan karakter yang terbuka tidak berubah", async () => {
  await load(muda);
  const nilai = await compare(ringFire30);
  const [a, b] = await nanti({ level: 33, nodes: [] }, { level: 50, nodes: [] });
  assert.deepEqual([a.life, b.life], [731, 2556]);
  assert.deepEqual(await compare(ringFire30), nilai);
});

test("skill dari item tidak punya gem yang bisa dinaikkan, dan skill tanpa angka DPS", async () => {
  const wand = pakai(muda, "Weapon 1", chaosWand(5));
  const { skills } = await load(wand);
  const milikWand = skills.find(({ name }) => name === "Chaos Bolt");
  if (milikWand) {
    await load(wand, { kind: "skill", name: milikWand.name, nth: milikWand.nth });
    assert.ok((await nanti({ level: 40, nodes: [] }))[0].gemLevel === null);
  }
  await load(tambahSkill(muda, "Tempest Bell"), { kind: "skill", name: "Tempest Bell", nth: 1 });
  const [satu] = await nanti({ level: 40, nodes: [] });
  assert.equal(satu.dps, null);
  assert.ok(satu.hits > 0);
});

test("attribute yang kurang untuk gem yang dinaikkan disebut", async () => {
  // Without the many attributes of the example that is made for the other tests.
  await load(reference.replace('level="60"', 'level="30"').replace(/<PlayerStat [^>]*>/g, ""));
  const stops = await nanti({ level: 30, nodes: [], isNow: true }, { level: 90, nodes: [] });
  assert.ok(stops.every(({ unmet }) => Array.isArray(unmet)));
  assert.ok(stops[1].unmet.some(({ item, needs, has }) => item === "Ice Strike" && needs > has), JSON.stringify(stops[1].unmet));
});
