import assert from "node:assert/strict";
import { test } from "node:test";
import type { CompareResult } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { dukung, gantiSkill, kuat, pakai, reference, terpakai } from "./fixtures/builds.ts";
import * as items from "./fixtures/items.ts";

// The verdict at once comes from PoB's fast calculator. Whenever it answers, it has to say exactly what really wearing the item says.

const { load, compare, call } = useEngine();
const cepat = (text: string, matchWorn = false) => call<CompareResult | null>("compareItem", { text, quick: true, matchWorn });
const teks = Object.entries(items).filter((entry): entry is [string, string] => typeof entry[1] === "string" && /^Item Class/.test(entry[1]));

/** How many of these items were answered, after checking each of them against the full calculation. */
async function cocok(nama: string, xml: string, daftar: [string, string][]): Promise<string[]> {
  await load(xml);
  const dijawab: string[] = [];
  for (const [item, text] of daftar) {
    const penuh = await compare(text).catch((error) => ({ galat: error.code as string }));
    const segera = await cepat(text).catch((error) => ({ galat: error.code as string }));
    if (segera === null) continue;
    assert.deepEqual(segera, penuh, `${item} di ${nama}`);
    dijawab.push(item);
    if (!("galat" in penuh)) {
      const disamakan = await cepat(text, true);
      if (disamakan) assert.deepEqual(disamakan, await compare(text, { matchWorn: true }), `${item} di ${nama}, disamakan`);
    }
  }
  return dijawab;
}

test("sama persis dengan hitungan penuh untuk semua item contoh", async () => {
  assert.ok(teks.length >= 10);
  const dijawab = await cocok("build contoh", kuat, teks);
  for (const wajib of ["ringFire30", "ringAdvanced", "flaskBagus", "quarterstaff"]) assert.ok(dijawab.includes(wajib), `${wajib} tidak dijawab: ${dijawab}`);
  assert.ok(dijawab.length >= teks.length * 0.6, `${dijawab.length} dari ${teks.length}`);
});

test("juga dengan skill lain, shield, dan gear yang memberi aura", async () => {
  const boneshatter = pakai(pakai(gantiSkill(kuat, "Boneshatter"), "Weapon 1", items.mace), "Weapon 2", items.shield);
  await cocok("mace dan shield", boneshatter, teks);
  const aura = dukung(pakai(gantiSkill(kuat, "Boneshatter"), "Weapon 1", items.mace), "Boneshatter", "Precision I");
  await cocok("mace saja", aura, teks);
});

test("gear yang dipakai sendiri tidak mengubah apa-apa, dan build tetap sama sesudahnya", async () => {
  await load(reference);
  const semula = await compare(items.ringFire30);
  for (const { slot, text } of terpakai(reference)) {
    const hasil = await cepat(text);
    if (hasil) assert.deepEqual(hasil.slots.find((one) => one.slot === slot)!.after, hasil.slots.find((one) => one.slot === slot)!.before, slot);
  }
  assert.deepEqual(await compare(items.ringFire30), semula);
});

test("item yang bisa mengubah lebih dari angkanya tidak dijawab cepat", async () => {
  await load(kuat);
  // A weapon of another kind takes other gear off, and one that grants a skill brings a group of gems.
  for (const nama of ["mace", "bow", "purityOfFire"] as const) assert.equal(await cepat(items[nama]), null, nama);
});

test("jauh lebih cepat", async () => {
  await load(kuat);
  await cepat(items.ringFire30);
  const t = performance.now();
  for (let i = 0; i < 10; i++) await cepat(items.ringFire30);
  assert.ok((performance.now() - t) / 10 < 120, `${(performance.now() - t) / 10} ms`);
});
