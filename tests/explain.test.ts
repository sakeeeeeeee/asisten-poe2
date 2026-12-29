import assert from "node:assert/strict";
import { test } from "node:test";
import { findCause, warnMana } from "../app/core/explain.ts";
import type { Explained, SlotResult, Stats } from "../app/core/types.ts";
import { INFINITE } from "../app/core/types.ts";

// The one line on the old or the new item that a verdict is about.

const stats = (hits: number[]): Stats => ({ PhysicalMaximumHitTaken: hits[0], FireMaximumHitTaken: hits[1], ColdMaximumHitTaken: hits[2], LightningMaximumHitTaken: hits[3], ChaosMaximumHitTaken: hits[4] }) as Stats;
const rata = (hit: number) => [hit, hit, hit, hit, hit];
const slot = (dps: [number | null, number | null], hits: [number[], number[]], more: Partial<SlotResult> = {}): SlotResult =>
  ({ slot: "Helmet", replaces: "Old Hat, Hooded Mask", before: stats(hits[0]), after: stats(hits[1]), dps: { before: { value: dps[0], kind: "skill" }, after: { value: dps[1], kind: "skill" } }, mana: { before: 200, after: 200 }, ...more }) as SlotResult;
const baris = (text: string, dps: number | null, hit: number) => ({ text, dps, hits: rata(hit) });
const kosong: Explained = { old: [], now: [] };

test("efek buruk di item lama yang hilang", () => {
  const satu = slot([177, 208], [rata(500), rata(456)]);
  const lines: Explained = { old: [baris("+46 to maximum Life", 177, 456), baris("25% reduced Damage", 208, 500)], now: [] };
  assert.equal(findCause(satu, lines, "seimbang"), "DPS naik terutama karena 25% reduced Damage di Old Hat ikut hilang.");
  // For someone who wants to survive, the other side of it matters more.
  assert.equal(findCause(satu, lines, "tahan"), "Ketahanan turun terutama karena +46 to maximum Life di Old Hat ikut hilang.");
});

test("efek di item baru, yang baik dan yang buruk", () => {
  assert.equal(findCause(slot([100, 130], [rata(500), rata(500)]), { old: [], now: [baris("40% increased Physical Damage", 104, 500), baris("+5 to Dexterity", 129, 500)] }, "seimbang"), "DPS naik terutama karena 40% increased Physical Damage di item ini.");
  assert.equal(findCause(slot([100, 75], [rata(500), rata(500)]), { old: [], now: [baris("25% reduced Damage", 100, 500)] }, "seimbang"), "DPS turun terutama karena 25% reduced Damage di item ini.");
  assert.equal(findCause(slot([100, 100], [rata(500), rata(600)]), { old: [], now: [baris("+90 to maximum Life", 100, 510)] }, "seimbang"), "Ketahanan naik terutama karena +90 to maximum Life di item ini.");
});

test("tanpa satu penyebab yang jelas tidak ada yang ditulis", () => {
  // Three lines that each do a third, a base that does everything, a change that nobody notices, and nothing known.
  const tigaan = { old: [], now: ["A", "B", "C"].map((text) => baris(text, 120, 500)) };
  assert.equal(findCause(slot([100, 130], [rata(500), rata(500)]), tigaan, "seimbang"), null);
  assert.equal(findCause(slot([100, 130], [rata(500), rata(500)]), { old: [], now: [baris("+5 to Dexterity", 129, 500)] }, "seimbang"), null);
  assert.equal(findCause(slot([100, 102], [rata(500), rata(500)]), { old: [], now: [baris("2% increased Damage", 100, 500)] }, "seimbang"), null);
  assert.equal(findCause(slot([100, 130], [rata(500), rata(500)]), kosong, "seimbang"), null);
  // What works against the change is never its cause.
  assert.equal(findCause(slot([100, 130], [rata(500), rata(500)]), { old: [], now: [baris("25% reduced Damage", 170, 500)] }, "seimbang"), null);
});

test("tanpa angka DPS yang dilihat ketahanannya, dan yang tak terbatas tidak merusak hitungan", () => {
  const satu = slot([null, null], [[500, 500, 500, 500, INFINITE], [600, 600, 600, 600, INFINITE]]);
  assert.equal(findCause(satu, { old: [], now: [{ text: "+90 to maximum Life", dps: null, hits: [500, 500, 500, 500, INFINITE] }] }, "sakit"), "Ketahanan naik terutama karena +90 to maximum Life di item ini.");
  // From nothing to something is not a percentage.
  assert.equal(findCause(slot([0, 100], [rata(500), rata(500)]), { old: [], now: [baris("Adds 1 to 2 Damage", 0, 500)] }, "sakit"), null);
});

test("mana yang turun banyak disebut, karena tidak masuk nilai", () => {
  const mana = (before: number, after: number) => warnMana(slot([1, 1], [rata(1), rata(1)], { mana: { before, after } }));
  assert.equal(mana(210, 162), "Mana turun 210 → 162 (−22,9%). Itu tidak masuk nilai.");
  assert.equal(mana(210, 190), null);
  assert.equal(mana(210, 300), null);
  assert.equal(mana(0, 0), null);
});
