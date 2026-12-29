import assert from "node:assert/strict";
import { test } from "node:test";
import { giftOf, iconOf, makeCard, pickLines, shortLine } from "../app/core/card.ts";
import { type BuildInfo, type BuildParts, type EmptySlot, type GearDetail, INFINITE } from "../app/core/types.ts";

// What is written on the card of the character.

const baris = (...texts: string[]) => texts.map((text) => ({ text, kind: "explicit" as const, isRead: true }));

test("stat ditulis lebih pendek tanpa mengubah artinya", () => {
  for (const [asli, pendek] of [
    ["Adds 3 to 5 Cold Damage", "3–5 Cold Damage"],
    ["Adds 1 to 3 Physical Damage to Attacks", "1–3 Physical Damage"],
    ["Adds 1 to 10 Lightning damage to Attacks", "1–10 Lightning damage"],
    ["+46 to maximum Life", "+46 Life"],
    ["+17 to Dexterity", "+17 Dexterity"],
    ["+14% to Fire Resistance", "+14% Fire Resistance"],
    ["+11% to Critical Damage Bonus", "+11% Critical Damage Bonus"],
    ["+3 to Level of all Melee Skills", "+3 Level of all Melee Skills"],
    ["30% increased maximum Energy Shield", "30% increased Energy Shield"],
    ["23% increased Physical Damage", "23% increased Physical Damage"],
    ["Gain 40% of Damage as Extra Fire Damage", "Gain 40% of Damage as Extra Fire Damage"],
    ["15% increased maximum Life", "15% increased Life"],
    ["Bow Attacks fire an additional Arrow", "Bow Attacks fire an additional Arrow"],
  ]) assert.equal(shortLine(asli), pendek);
});

test("yang paling menentukan lebih dulu, dan yang tidak bekerja tidak ikut", () => {
  const lines = [...baris("5% increased Light Radius", "+17 to Dexterity", "+46 to maximum Life", "Adds 3 to 5 Cold Damage", "+3 to Level of all Melee Skills", "30% increased Movement Speed"), { text: "30% increased Freeze Buildup", kind: "bonded" as const, isRead: true }];
  assert.deepEqual(pickLines(lines), ["+3 Level of all Melee Skills", "3–5 Cold Damage", "30% increased Movement Speed", "+46 Life", "+17 Dexterity"]);
  assert.deepEqual(pickLines(baris("+22 to Accuracy Rating", "Adds 1 to 10 Lightning damage to Attacks"))[0], "1–10 Lightning damage");
  assert.deepEqual(pickLines([]), []);
});

test("sumbangan: yang lebih besar dari DPS dan max hit, dibanding slot kosong", () => {
  const hits = [500, 600, 600, 600, 400];
  const tanpa = (dps: number | null, kali: number): EmptySlot => ({ slot: "Helmet", dps, hits: hits.map((h) => h * kali) });
  assert.deepEqual(giftOf(121, hits, tanpa(100, 1)), { kind: "dps", percent: 21 });
  assert.deepEqual(giftOf(121, hits, tanpa(110, 0.8)), { kind: "hit", percent: 25 });
  assert.deepEqual(giftOf(121, hits, tanpa(0, 0.5)), { kind: "source" });
  assert.deepEqual(giftOf(121, hits, tanpa(null, 1)), { kind: "source" });
  // Worse for one and nothing for the other: nothing to boast about.
  assert.equal(giftOf(121, hits, tanpa(140, 1)), null);
  assert.equal(giftOf(121, hits, tanpa(120.9, 0.999)), null);
  // PoB has no number for the skill.
  assert.deepEqual(giftOf(null, hits, tanpa(null, 0.5)), { kind: "hit", percent: 100 });
});

test("max hit yang tak terbatas tidak menelan yang lain", () => {
  const hits = [500, 500, 500, 500, INFINITE];
  assert.deepEqual(giftOf(100, hits, { slot: "Belt", dps: 100, hits: [400, 400, 400, 400, INFINITE] }), { kind: "hit", percent: 25 });
  assert.deepEqual(giftOf(100, hits, { slot: "Belt", dps: 100, hits: [400, 400, 400, 400, 300] }), { kind: "hit", percent: 25 });
});

test("setiap jenis gear punya gambar", () => {
  for (const [type, slot, base, icon] of [
    ["Quarterstaff", "Weapon 1", "", "quarterstaff"], ["Two Hand Mace", "Weapon 1", "", "maul"], ["One Hand Mace", "Weapon 1", "", "mace"], ["Crest Shield", "Weapon 2", "", "shield"], ["Targe", "Weapon 2", "", "shield"],
    ["Buckler", "Weapon 2", "", "buckler"], ["Ring", "Ring 1", "Iron Ring", "ring"], ["Ring", "Ring 2", "Lazuli Ring", "ring-gem"], ["Two Hand Axe", "Weapon 1", "", "axe"], ["Claw", "Weapon 1", "", "dagger"],
    ["Yang Baru", "Weapon 1", "", "sword"], ["Yang Baru", "Weapon 2", "", "shield"], ["Transcendent Limb", "Gloves", "", "gloves"], ["Body Armour", "Body Armour", "", "body-armour"],
  ]) assert.equal(iconOf(type, slot, base), icon, type);
});

const gear = (slot: string, name: string, base: string, type: string, isUsed = true): GearDetail => ({ slot, isUsed, name, base, type, rarity: "RARE", quality: 0, itemLevel: 1, isLocked: false, sockets: [], lines: baris("+46 to maximum Life") });
const info = {
  className: "Monk", ascendClassName: "None", level: 19, mainSkill: "Ice Strike", gems: ["Crescendo I"], dps: { kind: "skill", value: 176.5 }, enemy: { kind: "None", level: 19, resist: 0 }, spentPoints: 22,
  resistCaps: { Fire: 75, Cold: 75, Lightning: 75, Chaos: 75 },
  stats: { Life: 466, EnergyShield: 63, FireResist: 11, ColdResist: 9, LightningResist: 7, ChaosResist: -20, PhysicalMaximumHitTaken: 500, FireMaximumHitTaken: 500, ColdMaximumHitTaken: 500, LightningMaximumHitTaken: 500, ChaosMaximumHitTaken: 500 },
} as unknown as BuildInfo;
const parts = { skills: [{ group: 1, name: "Ice Strike", level: 5, maxLevel: 20, isMain: true, supports: [] }] } as unknown as BuildParts;
const tanpa = (slot: string): EmptySlot => ({ slot, dps: 100, hits: [500, 500, 500, 500, 500] });

test("kartunya: siapa, skill, daya tahan, dan gear yang dihitung dalam urutan tetap", () => {
  const list = [gear("Ring 1", "Vile Loop, Iron Ring", "Iron Ring", "Ring"), gear("Weapon 1 Swap", "Lama, Bow", "Bow", "Bow", false), gear("Helmet", "Azure Hood of the Fox", "Hood", "Helmet"), gear("Weapon 1", "Dread Song, Gothic Quarterstaff", "Gothic Quarterstaff", "Quarterstaff")];
  const card = makeCard(info, list, parts, [tanpa("Weapon 1"), tanpa("Helmet"), tanpa("Ring 1")]);
  assert.deepEqual([card.who, card.level, card.skill, card.gemLevel, card.supports, card.dps, card.enemy, card.points], ["Monk", 19, "Ice Strike", 5, ["Crescendo I"], 176.5, "monster level 19", 22]);
  assert.deepEqual(card.gear.map(({ slot, name, base }) => [slot, name, base]), [["Weapon 1", "Dread Song", "Gothic Quarterstaff"], ["Helmet", "Azure Hood of the Fox", null], ["Ring 1", "Vile Loop", "Iron Ring"]]);
  assert.deepEqual(card.resists[3], { type: "Chaos", value: -20, cap: 75, hit: 500 });
  assert.deepEqual(card.gear[0].gift, { kind: "dps", percent: 76.5 });
  assert.equal(makeCard({ ...info, ascendClassName: "Invoker", enemy: { kind: "Pinnacle", level: 84, resist: 50 } }, [], parts, []).who, "Invoker");
  assert.equal(makeCard({ ...info, enemy: { kind: "Pinnacle", level: 84, resist: 50 } }, [], parts, []).enemy, "Pinnacle boss level 84");
});

test("karakter tanpa skill dan tanpa gear", () => {
  const card = makeCard({ ...info, mainSkill: null, gems: [], dps: { kind: "skill", value: null } } as BuildInfo, [], { skills: [] } as unknown as BuildParts, []);
  assert.deepEqual([card.skill, card.gemLevel, card.dps, card.gear], [null, null, null, []]);
});
