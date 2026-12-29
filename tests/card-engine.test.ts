import assert from "node:assert/strict";
import { test } from "node:test";
import type { BuildInfo, EmptySlot, GearDetail, SkillChoice } from "../app/core/types.ts";
import { CARD_HITS } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { dukung, kuat, pakai } from "./fixtures/builds.ts";
import { chaosWand, ringFire30 } from "./fixtures/items.ts";

// What the character would be without one piece of gear, for the card.

const { call, compare } = useEngine();
const ice: SkillChoice = { kind: "skill", name: "Ice Strike", nth: 1 };
const load = (xml: string, skill: SkillChoice | undefined = ice, enemy = "monster") => call<BuildInfo>("loadBuild", { xml, skill, enemy });
const kosong = (...slots: string[]) => call<EmptySlot[]>("emptySlots", { slots });
const monk = dukung(kuat, "Ice Strike", "Rapid Attacks I");

test("sama dengan melepas gear itu sungguhan, satu demi satu, dan karakter yang terbuka tidak berubah", async () => {
  const info = await load(monk);
  const nilai = await compare(ringFire30);
  const dipakai = info.gear.map(({ slot }) => slot).filter((slot) => info.slots.includes(slot));
  assert.ok(dipakai.length >= 3, dipakai.join());
  const semua = await kosong(...dipakai);
  assert.deepEqual(semua.map(({ slot }) => slot), dipakai);
  assert.deepEqual(await compare(ringFire30), nilai);
  for (const satu of semua) {
    await load(monk);
    const tanpa = await load(await call<string>("editBuild", { changes: [{ takeOff: satu.slot }] }));
    assert.deepEqual(satu.hits, CARD_HITS.map((type) => tanpa.stats[`${type}MaximumHitTaken`]), satu.slot);
    assert.ok(Math.abs((satu.dps ?? 0) - (tanpa.dps.value ?? 0)) < 1e-6 * (info.dps.value ?? 1), `${satu.slot}: ${satu.dps} dan ${tanpa.dps.value}`);
  }
});

test("tanpa senjatanya skill tidak bisa dipakai, dan skill dari item hilang bersama itemnya", async () => {
  await load(monk);
  assert.equal((await kosong("Weapon 1"))[0].dps, 0);
  const wand = pakai(monk, "Weapon 1", chaosWand(5));
  const { skills } = await load(wand);
  const milikWand = skills.find(({ name }) => name === "Chaos Bolt");
  assert.ok(milikWand, skills.map(({ name }) => name).join());
  const info = await load(wand, { kind: "skill", name: milikWand.name, nth: milikWand.nth });
  assert.ok(info.dps.value);
  assert.equal((await kosong("Weapon 1"))[0].dps, null);
});

test("musuhnya yang dipilih pemain, dan slot yang kosong atau tidak ada ditolak", async () => {
  const { gear } = await load(monk, ice, "boss");
  const { slot } = gear.find((one) => !one.slot.startsWith("Weapon"))!;
  const [boss] = await kosong(slot);
  await load(monk, ice, "monster");
  const [monster] = await kosong(slot);
  assert.ok(boss.dps! < monster.dps! && boss.dps! > 0, `${boss.dps} dan ${monster.dps}`);
  await assert.rejects(kosong("Hidung"), /no such slot/);
  await load(await call<string>("editBuild", { changes: [{ takeOff: "Weapon 1" }] }));
  await assert.rejects(kosong("Weapon 1"), /nothing is worn/);
});

test("setiap gear menyebut jenisnya", async () => {
  await load(monk);
  const gear = await call<GearDetail[]>("gearDetails");
  const senjata = gear.find(({ slot }) => slot === "Weapon 1")!;
  assert.equal(senjata.type, "Quarterstaff");
});
