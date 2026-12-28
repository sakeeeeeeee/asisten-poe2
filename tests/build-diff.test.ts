import assert from "node:assert/strict";
import { test } from "node:test";
import { compareBuilds } from "../app/core/build-diff.ts";
import type { BuildInfo, BuildParts, Inspected } from "../app/core/types.ts";

// What the player reads before another build takes the place of the character.

const quest = (name: string, isTaken: boolean, option: number | null = null) => ({ id: 1, name, stats: [], isTaken, options: [{ name: "Api", stats: [] }, { name: "Es", stats: [] }], option });
const skill = (name: string, level = 5, supports: string[] = [], isMain = false) => ({ group: 1, name, level, maxLevel: 20, isMain, supports: supports.map((name, index) => ({ index, name })) });
type Isi = { level?: number; act?: number; className?: string; ascendancy?: string; mainSkill?: string } & Partial<Pick<Inspected, "items" | "passives" | "config">> & Partial<Pick<BuildParts, "skills" | "quests">>;
function build({ level = 19, act = 2, className = "Monk", ascendancy = "None", mainSkill = "Ice Strike", items = [], passives = [], config = [], skills = [skill("Ice Strike", 5, [], true)], quests = [] }: Isi = {}): Inspected {
  const info = { level, act, className, ascendClassName: ascendancy, mainSkill, dps: { kind: "skill", value: 1 }, skills: [] } as unknown as BuildInfo;
  return { info, parts: { ascendancy, ascendancies: [], slots: [], skills, quests, taken: [] }, items, passives, config, versions: 1, version: null };
}
const beda = (then: Isi, now: Isi = {}) => compareBuilds(build(now), build(then));
const item = (slot: string, name: string, ...lines: string[]) => ({ slot, label: slot, name, lines, level: 0 });
const passive = (id: number, name: string, isBig = false, set = 0) => ({ id, name, isBig, set });

test("build yang sama tidak punya perubahan", () => {
  const isi: Isi = { items: [item("Ring 1", "Doom Loop", "+30 Fire")], passives: [passive(1, "A", true)], config: ["x=1"], quests: [quest("Hati", true)] };
  assert.deepEqual(beda(isi, isi), []);
  assert.deepEqual(beda({ passives: [passive(2, "B"), passive(1, "A")], config: ["b", "a"] }, { passives: [passive(1, "A"), passive(2, "B")], config: ["a", "b"] }), [], "urutannya tidak penting");
});

test("level, act, class, dan ascendancy", () => {
  assert.deepEqual(beda({ level: 25, act: 3 }), ["Level 19 → 25", "Sampai di: Act 2 → Act 3"]);
  assert.deepEqual(beda({ act: 7 }), ["Sampai di: Act 2 → Endgame"]);
  assert.deepEqual(beda({ className: "Witch" }), ["Class: Monk → Witch"]);
  assert.deepEqual(beda({ ascendancy: "Invoker" }), ["Ascendancy: belum ada → Invoker"]);
  assert.deepEqual(beda({}, { ascendancy: "Invoker" }), ["Ascendancy: Invoker → belum ada"]);
});

test("passive: yang bernama besar disebut, yang kecil dihitung", () => {
  const now = [passive(1, "Akar"), passive(2, "Tangan Cepat", true), passive(3, "Attack Damage")];
  assert.deepEqual(beda({ passives: [...now, passive(4, "Attack Speed"), passive(5, "Tenfold Attacks", true)] }, { passives: now }), ["Passive diambil: 2 (Tenfold Attacks)"]);
  assert.deepEqual(beda({ passives: [now[0]] }, { passives: now }), ["Passive dilepas: 2 (Tangan Cepat)"]);
  assert.deepEqual(beda({ passives: [now[0], now[1], passive(6, "Life")] }, { passives: now }), ["Passive diambil: 1", "Passive dilepas: 1"]);
  // The same place in the tree, with another attribute, or for one weapon set only.
  assert.deepEqual(beda({ passives: [passive(1, "Dexterity")] }, { passives: [passive(1, "Strength")] }), ["Passive diambil: 1", "Passive dilepas: 1"]);
  assert.deepEqual(beda({ passives: [passive(2, "Tangan Cepat", true, 1)] }, { passives: [now[1]] }), ["Passive diambil: 1 (Tangan Cepat)", "Passive dilepas: 1 (Tangan Cepat)"]);
  const banyak = Array.from({ length: 9 }, (_, i) => passive(10 + i, `N${i}`, true));
  assert.deepEqual(beda({ passives: banyak }), ["Passive diambil: 9 (N0, N1, N2, N3, N4, N5, dan 3 lainnya)"]);
});

test("item: diganti, dipasang, dilepas, atau hanya efeknya yang berubah", () => {
  const now = [item("Ring 1", "Doom Loop", "+30 Fire"), item("Helmet", "Iron Hood"), item("Belt", "Tali", "+10 Life")];
  assert.deepEqual(
    beda({ items: [item("Ring 1", "Doom Loop", "+30 Fire", "+5 Cold"), item("Belt", "Tali Baru"), item("Boots", "Sepatu")] }, { items: now }),
    ["Ring 1: efek Doom Loop berubah", "Helmet: Iron Hood dilepas", "Belt: Tali → Tali Baru", "Boots: Sepatu"],
  );
});

test("skill gem dan support-nya", () => {
  const now = [skill("Ice Strike", 5, ["A", "B"], true), skill("Spark", 3), skill("Tempest Bell", 4)];
  assert.deepEqual(
    beda({ skills: [skill("Ice Strike", 6, ["B", "C"], true), skill("Tempest Bell", 4), skill("Herald of Ice", 2, ["D"])] }, { skills: now }),
    ["Ice Strike level 5 → 6", "Support Ice Strike: + C, − A", "Skill dilepas: Spark", "Skill baru: Herald of Ice level 2 (D)"],
  );
  // The attack of a weapon and the skill of an item come and go with the gear, and have the level of the character.
  const bawaan = (name: string, level: number, supports: string[] = []) => ({ ...skill(name, level, supports), maxLevel: null });
  assert.deepEqual(beda({ skills: [now[0], bawaan("Quarterstaff Strike", 15)] }, { skills: [now[0], bawaan("Quarterstaff Strike", 14)] }), []);
  assert.deepEqual(beda({ skills: [now[0], bawaan("Bow Shot", 14)] }, { skills: [now[0], bawaan("Quarterstaff Strike", 14)] }), []);
  assert.deepEqual(beda({ skills: [now[0], bawaan("Bow Shot", 14, ["A"])] }, { skills: [now[0], bawaan("Bow Shot", 14)] }), ["Support Bow Shot: + A"]);
  // Twice the same skill: each counts once.
  assert.deepEqual(beda({ skills: [skill("Spark", 3), skill("Spark", 3)] }, { skills: [skill("Spark", 3)] }), ["Skill baru: Spark level 3"]);
  assert.deepEqual(beda({ mainSkill: "Spark" }), ["Skill yang dihitung: Ice Strike → Spark"]);
});

test("hadiah quest dan pengaturan PoB", () => {
  assert.deepEqual(beda({ quests: [quest("Hati", true, 1), quest("Kepala", false)] }, { quests: [quest("Hati", false), quest("Kepala", true)] }), ["Hadiah quest: + Hati (Api), − Kepala"]);
  assert.deepEqual(beda({ quests: [quest("Hati", true, 2)] }, { quests: [quest("Hati", true, 1)] }), ["Hadiah quest: + Hati (Es), − Hati (Api)"]);
  assert.deepEqual(beda({ config: ["conditionX=true"] }), ["Pengaturan di tab Config PoB berbeda"]);
});
