import assert from "node:assert/strict";
import { test } from "node:test";
import type { BuildInfo, Explained, SlotResult } from "../app/core/types.ts";
import { CARD_HITS } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { dukung, kuat, pakai } from "./fixtures/builds.ts";
import { chaosWand, quarterstaff } from "./fixtures/items.ts";

// Which line of the old and of the new item does what, one line at a time.

const { call, load, compare } = useEngine();
const jelaskan = (text: string, slot: string) => call<Explained | null>("explainItem", { text, slot });
const monk = dukung(kuat, "Ice Strike", "Rapid Attacks I");
const helm = (...efek: string[]) => `Item Class: Helmets
Rarity: Rare
Grim Veil
Hooded Mask
--------
Evasion Rating: 46
Energy Shield: 19
--------
Requires: Level 16, 15 Dex, 15 Int
--------
Item Level: 20
--------
${efek.join("\n")}
`;
const BARIS = ["+46 to maximum Life", "25% reduced Damage", "+20% to Fire Resistance"];
const pukulan = (slot: SlotResult["after"]) => CARD_HITS.map((type) => slot[`${type}MaximumHitTaken`]);
const dekat = (a: number | null, b: number | null, apa: string) => assert.ok(Math.abs((a ?? 0) - (b ?? 0)) <= 1e-6 * Math.abs(b ?? 0) + 1e-6, `${apa}: ${a} dan ${b}`);

test("setiap baris item baru sama dengan item yang sungguh tidak punya baris itu", async () => {
  await load(monk);
  const semula = await compare(helm(...BARIS));
  const hasil = (await jelaskan(helm(...BARIS), "Helmet"))!;
  assert.deepEqual(hasil.now.map(({ text }) => text), BARIS);
  for (const [i, baris] of hasil.now.entries()) {
    const [tanpa] = (await compare(helm(...BARIS.filter((_, k) => k !== i)))).slots;
    dekat(baris.dps, tanpa.dps.after.value, `DPS tanpa ${baris.text}`);
    baris.hits.forEach((hit, k) => dekat(hit, pukulan(tanpa.after)[k], `${CARD_HITS[k]} tanpa ${baris.text}`));
  }
  assert.deepEqual(await compare(helm(...BARIS)), semula, "build dan itemnya tidak berubah");
});

test("setiap baris item lama juga, dan item lama tetap utuh sesudahnya", async () => {
  await load(pakai(monk, "Helmet", helm(...BARIS)));
  const polos = helm("+5 to Dexterity");
  const semula = await compare(polos);
  const hasil = (await jelaskan(polos, "Helmet"))!;
  assert.deepEqual(hasil.old.map(({ text }) => text), BARIS);
  for (const [i, baris] of hasil.old.entries()) {
    const [tanpa] = (await compare(helm(...BARIS.filter((_, k) => k !== i)))).slots;
    dekat(baris.dps, tanpa.dps.after.value, `DPS tanpa ${baris.text}`);
  }
  assert.ok(hasil.old[1].dps! > semula.slots[0].dps.before.value! * 1.05, "tanpa 25% reduced Damage DPS-nya naik");
  assert.deepEqual(await compare(polos), semula);
});

test("yang tidak pasti benar tidak dijelaskan: senjata jenis lain, dan item yang memberi skill", async () => {
  await load(monk);
  assert.equal(await jelaskan(chaosWand(5), "Weapon 1"), null);
  const t = performance.now();
  const senjata = (await jelaskan(quarterstaff, "Weapon 1"))!;
  assert.ok(senjata.now.length > 0 && senjata.old.length > 0);
  assert.ok(performance.now() - t < 1500, `${performance.now() - t} ms`);
  console.log("lamanya", Math.round(performance.now() - t), "ms untuk", senjata.now.length + senjata.old.length, "baris");
});

test("slot kosong hanya punya item baru, dan slot yang salah ditolak", async () => {
  await load(await call<string>("editBuild", { changes: [{ takeOff: "Helmet" }] }).catch(async () => (await load(monk), call<string>("editBuild", { changes: [{ takeOff: "Helmet" }] }))));
  const hasil = (await jelaskan(helm(...BARIS), "Helmet"))!;
  assert.deepEqual([hasil.old.length, hasil.now.length], [0, 3]);
  await assert.rejects(jelaskan(helm(...BARIS), "Hidung"), /no such slot|does not fit/);
  const info: BuildInfo = await load(monk);
  assert.ok(info.dps.value);
});
