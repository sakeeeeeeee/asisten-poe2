import assert from "node:assert/strict";
import { test } from "node:test";
import type { BuildInfo, FilterGear } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { kuat, pakai, reference } from "./fixtures/builds.ts";

const { call } = useEngine();
const lihat = async (xml: string) => (await call<BuildInfo>("loadBuild", { xml }), call<FilterGear>("lootFilter"));
const level = (n: number) => kuat.replace('level="60"', `level="${n}"`);

test("kelas yang dipakai karakter, dan sisanya", async () => {
  const { gear, others } = await lihat(kuat);
  const kelas = gear.map(({ className }) => className);
  for (const wajib of ["Quarterstaves", "Body Armours", "Helmets", "Gloves", "Boots", "Rings", "Amulets", "Belts"]) assert.ok(kelas.includes(wajib), `${wajib} tidak ada di ${kelas}`);
  for (const lain of ["Bows", "Two Hand Maces", "Wands", "Tower Shields", "Staves"]) assert.ok(others.includes(lain), lain);
  assert.equal(new Set([...kelas, ...others]).size, kelas.length + others.length, "tidak ada yang dobel");
  assert.deepEqual(gear.find(({ className }) => className === "Rings")!.slots, ["Ring 1", "Ring 2"]);
});

test("jenis defence menurut attribute, dengan batas yang masuk akal", async () => {
  const { gear } = await lihat(kuat);
  const boots = gear.find(({ className }) => className === "Boots")!;
  assert.ok(boots.kinds.length >= 1);
  for (const { armour, evasion, energyShield, least, better } of boots.kinds) {
    assert.ok(armour || evasion || energyShield);
    assert.ok(least.value > 0);
    assert.ok({ BaseArmour: armour, BaseEvasion: evasion, BaseEnergyShield: energyShield }[least.stat], "batasnya dari defence yang ada");
    if (better !== null) assert.ok(better >= 0);
  }
  // Without defences there is nothing to tell apart.
  assert.deepEqual(gear.find(({ className }) => className === "Rings")!.kinds, []);
  const [rendah, tinggi] = [await lihat(level(12)), await lihat(level(60))];
  const batas = (data: FilterGear) => Math.max(...data.gear.find(({ className }) => className === "Boots")!.kinds.map(({ least }) => least.value));
  assert.ok(batas(rendah) < batas(tinggi));
});

test("base senjata dan flask yang lebih baik dari yang dipakai, sampai sedikit di atas level", async () => {
  const { gear, flasks } = await lihat(level(20));
  const tongkat = gear.find(({ className }) => className === "Quarterstaves")!;
  assert.ok(Array.isArray(tongkat.better));
  for (const nama of tongkat.better) assert.match(nama, /^[A-Z][A-Za-z' -]+$/);
  assert.deepEqual(flasks.map(({ className }) => className), ["Life Flasks", "Mana Flasks"]);
  for (const { better } of flasks) for (const nama of better) assert.match(nama, /^[A-Z][a-z]+ (Life|Mana) Flask$/);
  const lain = await lihat(level(1));
  assert.notDeepEqual(lain.flasks, flasks);
});

test("karakter baru tanpa apa-apa dan build contoh tetap memberi data", async () => {
  const kosong = await call<string>("newBuild", { className: "Witch", level: 5, act: 1 });
  const data = await lihat(kosong);
  assert.ok(data.gear.some(({ className }) => className === "Body Armours"));
  assert.ok(!data.gear.some(({ className }) => /Weapon/.test(className)));
  assert.equal(data.level, 5);
  assert.ok((await lihat(reference)).gear.length > 5);
});

test("senjata di weapon set kedua ikut dihitung dipakai", async () => {
  const { gear, others } = await lihat(pakai(kuat, "Weapon 1 Swap", "Rarity: NORMAL\nCrude Bow\nItem Level: 10\nImplicits: 0\n"));
  assert.ok(gear.some(({ className }) => className === "Bows"), others.join());
  assert.ok(gear.some(({ className }) => className === "Quarterstaves"));
  assert.ok(!others.includes("Bows"));
});

test("armour yang tidak ada jenisnya yang bisa dipakai dibedakan dari gear tanpa defence", async () => {
  const { gear } = await lihat(kuat);
  const punya = (nama: string) => gear.find(({ className }) => className === nama)!.hasDefences;
  assert.deepEqual([punya("Boots"), punya("Rings"), punya("Quarterstaves")], [true, false, false]);
  // Of level 90 without any gear for the attributes.
  const lemah = await lihat((await call<string>("newBuild", { className: "Witch", level: 90, act: 6 })));
  const boots = lemah.gear.find(({ className }) => className === "Boots")!;
  assert.deepEqual([boots.hasDefences, boots.kinds], [true, []]);
});
