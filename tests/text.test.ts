import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync } from "node:zlib";
import { formatNumber, percent } from "../app/core/numbers.ts";
import { decodeBuildCode } from "../app/core/build-code.ts";
import { isGear, itemLines, looksLikeItem } from "../app/core/item-text.ts";
import { reference } from "./fixtures/builds.ts";
import { belumBisaDipakai, flask, ringAdvanced, ringFire30 } from "./fixtures/items.ts";

test("teks item dikenali", () => {
  for (const text of [ringFire30, ringFire30.replaceAll("\n", "\r\n"), `\n${ringFire30}`, flask, belumBisaDipakai(ringFire30)])
    assert.ok(looksLikeItem(text));
  for (const text of ["", "halo", "Item Class: Rings", `catatan rahasia\n${ringFire30}`, "Rarity: Rare\nCinder Coil"])
    assert.ok(!looksLikeItem(text), text);
});

test("kode build dibuka", () => {
  const code = deflateSync(reference).toString("base64").replaceAll("+", "-").replaceAll("/", "_");
  assert.equal(decodeBuildCode(code), reference);
  assert.equal(decodeBuildCode(`  ${code.slice(0, 80)}\r\n${code.slice(80)}\n`), reference);
  const bukanBuild = deflateSync("<halo/>").toString("base64");
  for (const salah of ["", "halo dunia", "https://pobb.in/abc", code.slice(0, 200), bukanBuild])
    assert.throws(() => decodeBuildCode(salah), { code: "not_a_build_code" }, salah.slice(0, 20));
});

test("angka ditulis dengan cara Indonesia", () => {
  assert.deepEqual([5.21, -0.64, 0, -0.04, 100].map(percent), ["+5,2%", "−0,6%", "0,0%", "0,0%", "+100,0%"]);
  assert.deepEqual([52.492, 1234.5, 0, 3.44, 1e308].map(formatNumber), ["52", "1.235", "0", "3,4", "tak terbatas"]);
});

test("efek item dibaca tanpa keterangan mod dan rentang angkanya", () => {
  assert.deepEqual(itemLines(ringFire30), ["Adds 1 to 4 Physical Damage to Attacks", "+30% to Fire Resistance"]);
  assert.deepEqual(itemLines(ringAdvanced), itemLines(ringFire30));
  const lengkap = `Item Class: Quarterstaves
Rarity: Unique
Tongkat Lama
Long Quarterstaff
--------
Physical Damage: 11-24 (augmented)
--------
Requires: Level 5, 9 Dex
--------
Sockets: S 
--------
Item Level: 7
--------
{ Implicit Modifier — Attack }
16% increased Melee Strike Range with this weapon
--------
{ Prefix Modifier "Heavy" (Tier: 8) — Damage, Physical, Attack }
42(40-49)% increased Physical Damage
{ Suffix Modifier "of Skill" (Tier: 8) — Attack, Speed }
Adds 2(1-2) to 4(3-5) Fire Damage
(Fire Damage is Elemental)
--------
Kata orang tua dulu
begitulah ceritanya
`;
  assert.deepEqual(itemLines(lengkap), ["16% increased Melee Strike Range with this weapon", "42% increased Physical Damage", "Adds 2 to 4 Fire Damage"]);
  // Without the descriptions only the story of a unique item has no number in it.
  assert.deepEqual(itemLines(lengkap.replace(/^\{.*\n/gm, "")), itemLines(lengkap));
  assert.deepEqual(itemLines("bukan item"), []);
});

test("gear dibedakan dari currency, gem, dan waystone", () => {
  for (const kelas of ["Rings", "Quarterstaves", "Staves", "Crossbows", "Tower Shields", "Two Hand Maces", "Life Flasks", "Charms", "Jewels"]) assert.ok(isGear(`Item Class: ${kelas}\r\nRarity: Rare\r\nX`), kelas);
  for (const kelas of ["Stackable Currency", "Skill Gems", "Waystones", "Augment", "Omen"]) assert.ok(!isGear(`Item Class: ${kelas}\nRarity: Normal\nX`), kelas);
});
