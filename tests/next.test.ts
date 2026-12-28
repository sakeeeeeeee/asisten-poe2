import assert from "node:assert/strict";
import { test } from "node:test";
import { describeChange } from "../app/core/history.ts";
import { nextSteps } from "../app/core/next.ts";
import type { LevelUpPlan, Snapshot, Stats, View } from "../app/core/types.ts";

// What the screen Karakterku says first: what to do next, and what changed between two versions.

const worth = (score: number) => ({ score, durability: 0, dpsChange: score * 2 });
const rak = (itemName: string, verdict: string, score: number, slot = "Ring 1") =>
  ({ id: itemName, itemName, rarity: "RARE", canDiscard: false, note: null, verdict: { itemName, rarity: "RARE", noSlot: null, slots: [{ slot, verdict, score, replaces: "Ring Lama", reasons: [], changes: [], notes: [], keepUntilLevel: null, durability: 0, dpsChange: null, lostOnScore: false }] } });
const view = (shelf: object[] = [], suggestions: object[] = [], hint: object | null = null) => ({ shelf, craft: { suggestions, hint, status: "ready" } }) as unknown as View;
const PLAN: LevelUpPlan = {
  refunds: [], gem: null,
  tried: 5, onePoint: null,
  passives: [{ id: 1, name: "Finesse", kind: "Notable", points: 3, path: ["a", "b", "Finesse"], hasAttributes: false, stats: [], uncounted: [], perPoint: 2, ...worth(6) }],
  support: {
    skill: "Ice Strike", tier: 1, gems: [{ name: "Lama I", worth: 2 }], additions: [],
    swaps: [{ id: "Baru I", remove: 2, name: "Baru I", tier: 1, text: "", replaces: "Lama I", mana: null, ...worth(9) }],
  },
};
const craft = { id: "c", title: ["Pasang rune di ", " (Helmet)"], itemName: "Topi", kind: "certain", score: { low: 2, high: 4 } };
const petunjuk = { slot: "Ring 2", worn: "Ring Lama", base: "Iron Ring", score: 1, scoreWithStat: 5, stats: ["+20 to maximum Life"], uncounted: null };

test("paling banyak tiga, yang paling menaikkan nilai dulu", () => {
  const steps = nextSteps(view([rak("Cincin Bagus", "PAKAI", 12), rak("Cincin Lumayan", "PAKAI", 4), rak("Jelek", "LEWATI", -9)], [craft], petunjuk), PLAN);
  assert.deepEqual(steps.map((s) => [s.tab, s.title, s.score]), [
    ["shelf", "Pakai Cincin Bagus di Ring 1", 12],
    ["levelup", "Ganti support Lama I dengan Baru I di Ice Strike", 9],
    ["levelup", "Ambil Finesse di passive tree, 3 poin", 6],
  ]);
});

test("menaikkan level skill gem ikut disarankan, kalau atributnya cukup", () => {
  const level = (n: number, unmet: object[] = []) => ({ level: n, mana: null, unmet, ...worth(n) });
  const gem = (levels: object[]) => ({ ...PLAN, gem: { name: "Ice Strike", isSpirit: false, level: 5, next: null, usable: 2, levels } }) as LevelUpPlan;
  const kurang = { what: "Dex", needs: 60, has: 48, item: "Ice Strike" };
  assert.deepEqual(nextSteps(view(), gem([level(8, [kurang]), level(7)])).map((s) => [s.tab, s.title, s.score]), [
    ["levelup", "Ganti support Lama I dengan Baru I di Ice Strike", 9], ["levelup", "Naikkan Ice Strike ke level 7", 7], ["levelup", "Ambil Finesse di passive tree, 3 poin", 6],
  ]);
  assert.ok(!nextSteps(view(), gem([level(8, [kurang])])).some((s) => s.title.includes("ke level")));
});

test("setiap langkah punya label, jarak, dan cara mendapatkannya", () => {
  const gem = { name: "Ice Strike", isSpirit: false, level: 5, next: null, usable: 2, levels: [{ level: 7, mana: null, unmet: [], ...worth(7) }] };
  const label = (steps: ReturnType<typeof nextSteps>) => steps.map(({ plate, points, detail }) => [plate.name, plate.kind, plate.rarity ?? null, points, detail]);
  assert.deepEqual(label(nextSteps(view([rak("Cincin Bagus", "PAKAI", 12)]), { ...PLAN, gem } as LevelUpPlan)), [
    ["Cincin Bagus", "item", "RARE", null, "Dari Rak, untuk Ring 1"],
    ["Baru I", "gem", null, null, "Support Ice Strike, menggantikan Lama I"],
    ["Ice Strike level 7", "gem", null, null, "Butuh Uncut Skill Gem level 7"],
  ]);
  assert.deepEqual(label(nextSteps(view([], [{ ...craft, rarity: "MAGIC" }], petunjuk), { ...PLAN, support: null })), [
    ["Finesse", "passive", null, 3, "3 poin passive, lewat a dan b"],
    ["Topi", "item", "MAGIC", null, "Pasang rune di item ini (Helmet)"],
    ["Iron Ring", "item", null, null, "Untuk Ring 2, dengan +20 to maximum Life"],
  ]);
  const dekat = (path: string[]) => nextSteps(view(), { ...PLAN, support: null, passives: [{ ...PLAN.passives[0], path, points: path.length }] })[0].detail;
  assert.equal(dekat(["Finesse"]), "1 poin passive");
  assert.equal(dekat(["Attack Damage", "Attack Damage", "Attribute", "Finesse"]), "4 poin passive, lewat Attack Damage dan Attribute");
});

test("flask dan charm punya nilainya sendiri, jadi tidak diurutkan bersama yang lain", () => {
  const flask = rak("Flask Besar", "PAKAI", 100, "Life Flask");
  Object.assign(flask.verdict.slots[0], { isOwnScale: true });
  const steps = nextSteps(view([flask, rak("Cincin", "PAKAI", 4)], [], petunjuk), null);
  assert.deepEqual(steps.map((s) => [s.title, s.score, s.note]), [
    ["Pakai Cincin di Ring 1", 4, null], ["Pakai Flask Besar di Life Flask", null, "lebih baik dari yang sekarang"], ["Cari Ring 2 dengan +20 to maximum Life", null, "sambil grinding"],
  ]);
  Object.assign(flask.verdict.slots[0], { replaces: null });
  assert.equal(nextSteps(view([flask]), null)[0].note, "slotnya masih kosong");
});

test("craft dan petunjuk grinding mengisi yang kosong", () => {
  const steps = nextSteps(view([], [craft], petunjuk), null);
  assert.deepEqual(steps.map((s) => [s.tab, s.title, s.score]), [["resources", "Pasang rune di Topi (Helmet)", 2], ["resources", "Cari Ring 2 dengan +20 to maximum Life", null]]);
  assert.deepEqual(nextSteps(view(), null), []);
  // An item that only fits later, or that the player has to judge, is not something to do now.
  assert.deepEqual(nextSteps(view([rak("Nanti", "SIMPAN", 20), rak("Mungkin", "TERGANTUNG", 2)]), null), []);
});

const versi = (lain: Partial<Snapshot> = {}): Snapshot => ({
  savedAt: 1, level: 17, skill: "Ice Strike", dps: { value: 50, kind: "skill" }, stats: { Life: 400 } as Stats,
  gear: [{ slot: "Ring 1", name: "Ring A" }, { slot: "Weapon 1", name: "Tongkat" }], ...lain,
});

test("perubahan di antara dua versi", () => {
  const baru = versi({
    level: 18, passivePoints: 21, gems: ["Cold Attunement", "Rage I"],
    gear: [{ slot: "Ring 1", name: "Ring B" }, { slot: "Weapon 1", name: "Tongkat", runes: ["Glacial Rune"] }, { slot: "Belt", name: "Sabuk" }],
  });
  const lama = versi({ passivePoints: 19, gems: ["Cold Attunement", "Crescendo I"], gear: [{ slot: "Ring 1", name: "Ring A" }, { slot: "Weapon 1", name: "Tongkat", runes: [] }] });
  assert.deepEqual(describeChange(baru, lama), [
    "Level 17 → 18", "Passive +2 poin", "Ring 1: Ring A → Ring B", "Belt: Sabuk", "Rune di Weapon 1: + Glacial Rune", "Support: + Rage I, − Crescendo I",
  ]);
});

test("versi lama tanpa rincian tidak dikira berubah", () => {
  const baru = versi({ passivePoints: 21, gems: ["Rage I"], gear: [{ slot: "Ring 1", name: "Ring A", runes: ["X"] }, { slot: "Weapon 1", name: "Tongkat" }] });
  assert.deepEqual(describeChange(baru, versi()), []);
  assert.deepEqual(describeChange(versi({ skill: "Spark", gems: ["A"], enemy: "monster" }), versi({ gems: ["B"] })), ["Skill yang dihitung: Ice Strike → Spark", "Musuhnya berbeda: seperti di PoB → monster biasa"]);
  assert.deepEqual(describeChange(versi({ gear: [] }), versi()), ["Ring 1: Ring A dilepas", "Weapon 1: Tongkat dilepas"]);
});
