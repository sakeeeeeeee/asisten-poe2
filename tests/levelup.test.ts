import assert from "node:assert/strict";
import { test } from "node:test";
import { planLevelUp } from "../app/core/levelup.ts";
import type { LevelUp, LevelUpNumbers, LevelUpTrial, Passive, Stats, Support, Unmet } from "../app/core/types.ts";

// Which passives and support gems to advise, with a make-believe engine.

const HITS = ["Physical", "Fire", "Cold", "Lightning", "Chaos"];
const nilai = (score: number, lain: Partial<LevelUpNumbers> = {}): LevelUpNumbers => {
  const stats = (n: number) => ({ Life: 1, ...Object.fromEntries(HITS.map((t) => [`${t}MaximumHitTaken`, 1000 * (1 + n / 100)])) }) as Stats;
  const dps = { value: null, kind: "skill" } as const;
  const caps = { Fire: 75, Cold: 75, Lightning: 75, Chaos: 75 };
  return { before: stats(0), after: stats(score), dps: { before: dps, after: dps }, resistCaps: { before: caps, after: caps }, unmet: [], skillBlocked: null, mana: { before: 10, after: 12 }, ehp: { before: 1000, after: 1000 }, ...lain };
};
const passive = (id: number, points: number, lain: Partial<Passive> = {}): Passive =>
  ({ id, name: `P${id}`, kind: "Notable", points, path: Array.from({ length: points }, (_, i) => `j${i}`), hasAttributes: false, stats: ["10% x"], uncounted: [], ...lain });
const support = (name: string, tier = 1, family = name.replace(/ I+$/, "")): Support => ({ id: name, name, tier, family, text: `Supports ${name}` });
type Mesin = (trial: LevelUpTrial) => LevelUpNumbers | { error: string };
function rencana(data: LevelUp, mesin: Mesin, tier?: number) {
  const langkah = planLevelUp(data, "seimbang", tier ?? null);
  let next = langkah.next();
  while (!next.done) next = langkah.next(next.value.map(mesin));
  return next.value;
}
const KOSONG: LevelUp = { passives: [], refunds: [], skill: null };

test("passive diurutkan menurut nilai per poin, paling banyak lima", () => {
  const passives = [passive(1, 1), passive(2, 2), passive(3, 5), passive(4, 3), passive(5, 1), passive(6, 4), passive(7, 2), passive(8, 1, { kind: "Normal" })];
  const skor: Record<number, number> = { 1: 1, 2: 6, 3: 10, 4: 0, 5: -2, 6: 4, 7: 5, 8: 2 };
  const r = rencana({ ...KOSONG, passives }, ({ passive }) => nilai(skor[passive!]));
  assert.deepEqual(r.passives.map((p) => [p.name, p.score, p.perPoint]), [["P2", 6, 3], ["P7", 5, 2.5], ["P3", 10, 2], ["P1", 1, 1], ["P6", 4, 1]]);
  assert.deepEqual([r.onePoint!.name, r.onePoint!.kind, r.tried], ["P8", "Normal", 8]);
  assert.equal(r.passives[0].id, 2); // for the button that says that the player took it
});

test("passive yang gagal dihitung dilewati, dan tanpa passive tidak ada saran", () => {
  const r = rencana({ ...KOSONG, passives: [passive(1, 1), passive(2, 1)] }, ({ passive }) => (passive === 1 ? { error: "x" } : nilai(0)));
  assert.deepEqual([r.passives, r.onePoint, r.support], [[], null, null]);
});

const SKILL: NonNullable<LevelUp["skill"]> = {
  name: "Ice Strike", tier: 1,
  gems: [{ index: 2, name: "Lama I", tier: 1, family: "Lama" }, { index: 3, name: "Kuat I", tier: 1, family: "Kuat" }],
  gem: null,
  supports: [support("Baru I"), support("Biasa I"), support("Lama II", 2), support("Mahal I"), support("Tinggi I", 3)],
};
const TAMBAH: Record<string, number> = { "Baru I": 12, "Biasa I": 4, "Lama II": 9, "Mahal I": 20, "Tinggi I": 50 };
const BUTUH: Unmet = { what: "Dex", needs: 30, has: 25, item: "Support Gems" };
const mesinGem: Mesin = ({ remove, add }) => {
  const lepas = remove === 2 ? -3 : remove === 3 ? -15 : 0;
  if (add === "Mahal I") return nilai(20 + lepas, { unmet: [BUTUH] });
  return nilai((add ? TAMBAH[add] : 0) + lepas);
};

test("support: nilai yang terpasang, pengganti yang paling lemah, dan tambahan untuk soket kosong", () => {
  const { support: s } = rencana({ passives: [], refunds: [], skill: SKILL }, mesinGem);
  assert.deepEqual([s!.skill, s!.tier, s!.gems], ["Ice Strike", 1, [{ name: "Lama I", worth: 3 }, { name: "Kuat I", worth: 15 }]]);
  // Not what the character lacks the attributes for, and not a higher tier than it uses.
  assert.deepEqual(s!.swaps.map((a) => [a.name, a.replaces, a.score]), [["Baru I", "Lama I", 9], ["Biasa I", "Lama I", 1]]);
  assert.deepEqual([s!.swaps[0].id, s!.swaps[0].remove, s!.additions[0].remove], ["Baru I", 2, null]);
  assert.deepEqual(s!.additions.map((a) => [a.name, a.replaces, a.score]), [["Baru I", null, 12], ["Biasa I", null, 4]]);
  assert.deepEqual([s!.additions[0].mana, s!.additions[0].text], [{ before: 10, after: 12 }, "Supports Baru I"]);
});

test("support: tier lebih tinggi, dan versi lebih tinggi mengganti versi lamanya", () => {
  const { support: s } = rencana({ passives: [], refunds: [], skill: { ...SKILL, gems: [...SKILL.gems].reverse() } }, mesinGem, 2);
  assert.equal(s!.tier, 2);
  assert.ok(s!.swaps.some((a) => a.name === "Lama II" && a.replaces === "Lama I" && a.score === 6));
  // It cannot be next to its own older version.
  assert.ok(!s!.additions.some((a) => a.name === "Lama II"));
});

test("support: gem yang tidak terlihat di hitungan tidak disarankan untuk dilepas", () => {
  // What PoB does not count could still be the best gem that the player has.
  const mesin: Mesin = (trial) => mesinGem(trial.remove === 4 ? { add: trial.add } : trial);
  const diam = { index: 4, name: "Diam I", tier: 1, family: "Diam" };
  const { support: s } = rencana({ passives: [], refunds: [], skill: { ...SKILL, gems: [diam, ...SKILL.gems] } }, mesin);
  assert.deepEqual(s!.gems[0], { name: "Diam I", worth: 0 });
  assert.deepEqual(s!.swaps.map((a) => [a.name, a.replaces, a.score]), [["Baru I", "Lama I", 9], ["Biasa I", "Lama I", 1]]);
  const { support: hanyaDiam } = rencana({ passives: [], refunds: [], skill: { ...SKILL, gems: [diam] } }, mesin);
  assert.deepEqual([hanyaDiam!.swaps, hanyaDiam!.additions.map((a) => a.name)], [[], ["Baru I", "Biasa I"]]);
});

test("support: skill tanpa support hanya mendapat tambahan", () => {
  const { support: s } = rencana({ passives: [], refunds: [], skill: { ...SKILL, gems: [] } }, mesinGem);
  assert.deepEqual([s!.gems, s!.swaps, s!.additions.map((a) => a.name)], [[], [], ["Baru I", "Biasa I"]]);
});

test("level skill gem: yang paling berguna dulu, dan yang berikutnya", () => {
  const gem = { name: "Ice Strike", isSpirit: false, level: 2, levels: [3, 4, 5, 6], next: { level: 7, needs: 22 } };
  const mesin: Mesin = ({ gemLevel }) => (gemLevel ? nilai(gemLevel, gemLevel === 6 ? { unmet: [BUTUH] } : {}) : nilai(0));
  const data = { ...KOSONG, skill: { ...SKILL, gems: [], supports: [], gem } };
  const r = rencana(data, mesin);
  // Not all of them: nobody looks for an uncut gem of a low level when a higher one can be used.
  assert.deepEqual(r.gem!.levels.map((l) => [l.level, l.score, l.unmet.length]), [[6, 6, 1], [5, 5, 0], [4, 4, 0]]);
  assert.deepEqual([r.gem!.name, r.gem!.level, r.gem!.isSpirit, r.gem!.usable, r.gem!.next], ["Ice Strike", 2, false, 4, { level: 7, needs: 22 }]);
  assert.deepEqual(r.gem!.levels[1].mana, { before: 10, after: 12 });
  // What hardly changes anything is no advice, and a trial that fails is left out.
  assert.deepEqual(rencana(data, ({ gemLevel }) => (gemLevel === 6 ? { error: "x" } : nilai(0.5))).gem!.levels, []);
  assert.deepEqual(rencana({ ...data, skill: { ...data.skill, gem: { ...gem, levels: [] } } }, mesin).gem!.usable, 0);
  assert.equal(rencana({ ...KOSONG, skill: SKILL }, mesinGem).gem, null);
  assert.equal(rencana(KOSONG, mesin).gem, null);
});

test("poin yang bisa dipindah: yang gunanya jauh di bawah passive berikutnya, tanpa tumpang tindih", () => {
  const node = (id: number) => ({ id, name: `N${id}`, stats: [`stat ${id}`] });
  const refunds = [{ id: 1, nodes: [node(1)] }, { id: 2, nodes: [node(2), node(1)] }, { id: 3, nodes: [node(3)] }, { id: 4, nodes: [node(4)] }, { id: 5, nodes: [node(5)] }];
  const hilang: Record<number, number> = { 1: 0, 2: 0, 3: 5, 4: 0.4, 5: 0 };
  const mesin: Mesin = ({ passive, refund }) => (passive ? nilai(8) : nilai(-hilang[refund!], refund === 5 ? { unmet: [BUTUH] } : {}));
  const r = rencana({ ...KOSONG, passives: [passive(9, 2)], refunds }, mesin); // 4 per point
  assert.deepEqual(r.refunds, [{ id: 2, names: ["N2", "N1"], stats: ["stat 2", "stat 1"], lost: 0 }, { id: 4, names: ["N4"], stats: ["stat 4"], lost: 0.4 }]);
  // Nothing better to spend the points on.
  assert.deepEqual(rencana({ ...KOSONG, refunds }, mesin).refunds, []);
});
