import assert from "node:assert/strict";
import { test } from "node:test";
import { useKomputer } from "./assistant-helpers.ts";
import { dukung, kuat, pakai } from "./fixtures/builds.ts";
import { chaosWand, ringFire30 } from "./fixtures/items.ts";

// The reason behind a verdict, as the player gets it.

const { siap } = useKomputer();
const helm = (nama: string, ...efek: string[]) => `Item Class: Helmets
Rarity: ${efek.length > 0 ? "Rare" : "Normal"}
${nama}Hooded Mask
--------
Evasion Rating: 46
Energy Shield: 19
--------
Requires: Level 16, 15 Dex, 15 Int
--------
Item Level: 20
${efek.length > 0 ? `--------\n${efek.join("\n")}\n` : ""}`;
const lama = helm("Grim Veil\n", "+46 to maximum Life", "+300 to maximum Mana", "25% reduced Damage");

test("mask kosong lebih baik karena efek buruk di item lama, dan mana yang hilang disebut", async () => {
  const { app } = await siap(pakai(dukung(kuat, "Ice Strike", "Rapid Attacks I"), "Helmet", lama));
  const segera = await app.glance(helm(""));
  assert.ok(segera?.ok, JSON.stringify(segera));
  const [satu] = segera.verdict.slots;
  assert.equal(satu.remarks.length, 2, satu.remarks.join(" | "));
  assert.equal(satu.remarks[0], "DPS naik terutama karena 25% reduced Damage di Grim Veil ikut hilang.");
  assert.match(satu.remarks[1], /^Mana turun [\d.]+ → [\d.]+ \(−[\d,]+%\)\. Itu tidak masuk nilai\.$/);
  // The same box would otherwise start its clock again.
  const penuh = await app.check(helm(""));
  assert.ok(penuh.ok);
  assert.deepEqual(penuh.verdict, segera.verdict);
});

test("item yang tidak bisa dipakai tidak diberi alasan, dan yang tidak pasti tetap diputuskan", async () => {
  const { app } = await siap(dukung(kuat, "Ice Strike", "Rapid Attacks I"));
  const wand = await app.check(chaosWand(5));
  assert.ok(wand.ok);
  assert.deepEqual(wand.verdict.slots.flatMap(({ remarks }) => remarks), []);
  const ring = await app.check(ringFire30);
  assert.ok(ring.ok);
  // Only the best of both slots is explained.
  assert.ok(ring.verdict.slots.slice(1).every(({ remarks }) => remarks.length === 0));
});
