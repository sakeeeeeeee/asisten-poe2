import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { CompareResult, Dps, Focus, SlotResult, Stats, Unmet } from "../app/core/types.ts";
import { judgeItem, needsMatched } from "../app/core/verdict.ts";

// Level 18 Monk, like the player's own.
const STATS: Stats = {
  Life: 434, EnergyShield: 63, FireResist: 11, ColdResist: 9, LightningResist: 7, ChaosResist: 0,
  PhysicalMaximumHitTaken: 500, FireMaximumHitTaken: 540, ColdMaximumHitTaken: 500, LightningMaximumHitTaken: 500,
  ChaosMaximumHitTaken: 500, CombinedDPS: 52.492, FullDPS: 0,
};
const CAPS = { Fire: 75, Cold: 75, Lightning: 75, Chaos: 75 };
const HITS = ["Physical", "Fire", "Cold", "Lightning", "Chaos"].map((type) => `${type}MaximumHitTaken` as keyof Stats);
const TAK_TERBATAS = 1e308;

type Changes = Partial<Omit<SlotResult, "before" | "after" | "dps">> & {
  before?: Partial<Stats>;
  after?: Partial<Stats>;
  dps?: [before: number | null, after: number | null];
  kind?: Dps["kind"];
};

/** A slot in which nothing changes, except what is given. `after` starts from `before`. */
function slot({ before, after, dps = [100, 100], kind = "skill", ...rest }: Changes = {}): SlotResult {
  const old = { ...STATS, ...before };
  return {
    slot: "Ring 1", replaces: "Ring Lama", alsoRemoves: [], before: old, after: { ...old, ...after },
    dps: { before: { value: dps[0], kind }, after: { value: dps[1], kind } },
    resistCaps: { before: CAPS, after: CAPS }, unreadOld: [], unmet: [], skillBlocked: null,
    weaponSet: { before: 1, after: 1 }, mana: { before: 200, after: 200 }, added: null, ...rest,
  };
}

/** Every maximum hit goes up by this percentage, so the durability does too. */
const lebihTahan = (percent: number) =>
  Object.fromEntries(HITS.map((hit) => [hit, STATS[hit] * (1 + percent / 100)])) as Partial<Stats>;

const item = (slots: SlotResult[], rest: Partial<CompareResult> = {}): CompareResult =>
  ({ itemName: "Item Baru", itemType: "Ring", rarity: "RARE", quality: 0, unread: [], slots, skippedSockets: 0, flask: null, charm: null, ...rest });

type Extra = { focus?: Focus; matched?: CompareResult; item?: Partial<CompareResult>; skillName?: string | null };
const judge = (slots: SlotResult[], { focus = "seimbang", matched, item: rest, skillName = "Ice Strike" }: Extra = {}) =>
  judgeItem(item(slots, rest), { focus, level: 18, skillName, matched });
const judgeOne = (changes: Changes, extra?: Extra) => judge([slot(changes)], extra).slots[0];

const butuhLevel = (needs: number): Unmet => ({ what: "level", needs, has: 18, item: "Item Baru" });
const butuhInt: Unmet = { what: "Int", needs: 41, has: 36, item: "Item Baru" };

describe("nilai", () => {
  test("ring yang dihitung mesin untuk Monk pemain", () => {
    const satu = judgeOne({ after: { FireResist: 41, FireMaximumHitTaken: 802 }, dps: [52.492, 52.871] });
    assert.deepEqual([satu.verdict, satu.score, satu.durability, satu.dpsChange], ["PAKAI", 5.2, 9.7, 0.7]);
    assert.deepEqual(satu.reasons, [
      "Fire Resistance 11% → 41%",
      "Ketahanan rata-rata +9,7% (max hit fire 540 → 802)",
      "DPS Ice Strike hampir sama, 52 → 53",
    ]);
    const dua = judgeOne({ after: { FireResist: 34, FireMaximumHitTaken: 720 }, dps: [52.492, 48.323] });
    assert.deepEqual([dua.verdict, dua.score], ["TERGANTUNG", -0.6]);
    assert.ok(dua.reasons.includes("DPS Ice Strike 52 → 48 (−7,9%)"));
  });

  test("batas dibandingkan setelah dibulatkan", () => {
    const dengan = (score: number) => judgeOne({ dps: [1000, 1000 * (1 + (2 * score) / 100)] });
    assert.deepEqual([dengan(2.96).score, dengan(2.96).verdict], [3, "PAKAI"]);
    assert.deepEqual([dengan(2.94).score, dengan(2.94).verdict], [2.9, "TERGANTUNG"]);
    assert.deepEqual([dengan(-3.04).score, dengan(-3.04).verdict], [-3, "TERGANTUNG"]);
    assert.deepEqual([dengan(-3.06).score, dengan(-3.06).verdict], [-3.1, "LEWATI"]);
  });

  test("fokus mengubah bobot", () => {
    const score = (focus: Focus) => judgeOne({ after: lebihTahan(8), dps: [100, 96] }, { focus }).score;
    assert.deepEqual([score("tahan"), score("seimbang"), score("sakit")], [5, 2, -1]);
  });

  test("skill tanpa angka DPS tidak ikut dinilai", () => {
    const s = judgeOne({ after: lebihTahan(4), dps: [null, null] });
    assert.deepEqual([s.verdict, s.score, s.dpsChange], ["PAKAI", 4, null]);
    assert.deepEqual(s.notes, ["DPS tidak ikut dinilai: PoB tidak punya angkanya untuk Ice Strike."]);
  });

  test("DPS yang muncul atau hilang", () => {
    assert.equal(judgeOne({ dps: [null, 40] }).dpsChange, 100);
    assert.equal(judgeOne({ dps: [0, 40] }).dpsChange, 100);
    assert.equal(judgeOne({ dps: [40, null] }).dpsChange, -100);
  });

  test("max hit yang tak terbatas", () => {
    const chaos = (before: number, after: number) =>
      judgeOne({ before: { ChaosMaximumHitTaken: before }, after: { ChaosMaximumHitTaken: after } });
    assert.equal(chaos(TAK_TERBATAS, TAK_TERBATAS).durability, 0);
    assert.equal(chaos(500, TAK_TERBATAS).durability, 20);
    assert.equal(chaos(TAK_TERBATAS, 500).durability, -20);
    for (const s of [chaos(500, TAK_TERBATAS), chaos(TAK_TERBATAS, 500)]) {
      const text = JSON.stringify(s);
      assert.doesNotMatch(text, /NaN|Infinity|∞|e\+?308|\d{20}/);
      assert.match(text, /tak terbatas/);
    }
  });

  test("Full DPS disebut dengan namanya", () => {
    assert.match(judgeOne({ dps: [100, 120], kind: "full" }).reasons[0], /^Full DPS 100 → 120 \(\+20,0%\)$/);
  });
});

describe("yang menghalangi", () => {
  test("skill tidak bisa dipakai", () => {
    const s = judgeOne({ skillBlocked: "Main Hand weapon is not usable with this skill", after: lebihTahan(100), dps: [100, 0] });
    assert.equal(s.verdict, "LEWATI");
    assert.equal(s.reasons[0], "Ice Strike tidak bisa dipakai dengan item ini");
    assert.equal(s.lostOnScore, false);
  });

  test("skill yang memang sudah tidak bisa dipakai tidak disalahkan ke item", () => {
    const s = judgeOne({ skillBlocked: "No usable weapon equipped", after: lebihTahan(4), dps: [0, 0] });
    assert.deepEqual([s.verdict, s.dpsChange], ["PAKAI", null]);
    assert.deepEqual(s.notes, ["DPS tidak ikut dinilai: Ice Strike belum bisa dipakai dengan gear sekarang."]);
  });

  test("atribut kurang", () => {
    const s = judgeOne({ unmet: [butuhLevel(24), butuhInt], after: lebihTahan(50) });
    assert.deepEqual([s.verdict, s.keepUntilLevel], ["LEWATI", null]);
    assert.ok(s.reasons.includes("Butuh 41 Intelligence, kamu punya 36"));
    assert.ok(s.reasons.includes("Butuh level 24, kamu level 18"));
  });

  test("gear lain jadi kekurangan atribut", () => {
    const s = judgeOne({ unmet: [{ what: "Dex", needs: 36, has: 21, item: "Raven Veil, Oak Mask" }], after: lebihTahan(50) });
    assert.equal(s.verdict, "LEWATI");
    assert.equal(s.reasons[0], "Raven Veil, Oak Mask jadi tidak bisa dipakai: butuh 36 Dexterity, tinggal 21");
  });

  test("hanya level yang kurang", () => {
    const s = judgeOne({ unmet: [butuhLevel(24)], after: lebihTahan(10) });
    assert.deepEqual([s.verdict, s.keepUntilLevel], ["SIMPAN", 24]);
    assert.deepEqual(s.reasons.slice(0, 2), ["Hanya level yang kurang: butuh level 24, kamu level 18", "Kalau sudah bisa dipakai: PAKAI"]);
    assert.equal(judgeOne({ unmet: [butuhLevel(24)], after: lebihTahan(-20) }).verdict, "LEWATI");
  });

  test("resist elemental yang turun di bawah batas", () => {
    const fire = (before: number, after: number) => judgeOne({ before: { FireResist: before }, after: { ...lebihTahan(20), FireResist: after } });
    assert.equal(fire(75, 70).verdict, "TERGANTUNG");
    assert.equal(fire(75, 70).reasons[0], "Fire Resistance turun di bawah batas, 75% → 70%");
    assert.equal(fire(75, -3).reasons[0], "Fire Resistance turun di bawah batas, 75% → −3%");
    assert.equal(fire(40, 30).verdict, "PAKAI");
    const chaos = judgeOne({ before: { ChaosResist: 75 }, after: { ...lebihTahan(20), ChaosResist: 60 } });
    assert.equal(chaos.verdict, "PAKAI");
    // A higher maximum is not a loss.
    const batasNaik = judgeOne({
      before: { FireResist: 75 }, after: lebihTahan(20), resistCaps: { before: CAPS, after: { ...CAPS, Fire: 78 } },
    });
    assert.equal(batasNaik.verdict, "PAKAI");
  });

  test("efek yang tidak terbaca", () => {
    const baru = judgeOne({ after: lebihTahan(20) }, { item: { unread: ["Topi untuk Kambing"] } });
    assert.deepEqual([baru.verdict, baru.notes], ["TERGANTUNG", ["belum dihitung: Topi untuk Kambing"]]);
    const lama = judgeOne({ after: lebihTahan(20), unreadOld: ["Topi untuk Domba"] });
    assert.deepEqual([lama.verdict, lama.notes], ["TERGANTUNG", ["belum dihitung di item lama: Topi untuk Domba"]]);
    const kalah = judgeOne({ after: lebihTahan(-20) }, { item: { unread: ["Topi untuk Kambing"] } });
    assert.deepEqual([kalah.verdict, kalah.notes.length], ["LEWATI", 1]);
  });
});

describe("rune dan quality", () => {
  const kalah = slot({ after: lebihTahan(-10) });
  const setara = item([slot({ after: lebihTahan(2), added: { quality: 10, runes: ["Desert Rune"] } })]);

  test("kalah hanya karena belum diberi rune atau quality", () => {
    assert.ok(needsMatched(judge([kalah])));
    const s = judge([kalah], { matched: setara }).slots[0];
    assert.deepEqual([s.verdict, s.score], ["TERGANTUNG", -5]);
    assert.deepEqual(s.notes, ["Kalau diberi quality 10% dan Desert Rune seperti item lamamu, nilainya +1,0%."]);
  });

  test("tetap kalah walau disamakan", () => {
    const tetap = item([slot({ after: lebihTahan(-8), added: { quality: 10, runes: [] } })]);
    assert.deepEqual([judge([kalah], { matched: tetap }).slots[0].verdict, judge([kalah], { matched: tetap }).slots[0].notes], ["LEWATI", []]);
    const tanpaTambahan = item([slot({ after: lebihTahan(2) })]);
    assert.equal(judge([kalah], { matched: tanpaTambahan }).slots[0].verdict, "LEWATI");
  });

  test("hitungan kedua hanya diminta kalau ada gunanya", () => {
    assert.equal(needsMatched(judge([slot({ after: lebihTahan(20) })])), false);
    assert.equal(needsMatched(judge([slot({ after: lebihTahan(20), unmet: [butuhInt] })])), false);
    assert.equal(needsMatched(judge([])), false);
  });
});

describe("beberapa slot dan tulisan", () => {
  test("slot terbaik di depan", () => {
    const { slots } = judge([
      slot({ slot: "Ring 1", unmet: [butuhInt] }),
      slot({ slot: "Ring 2", after: lebihTahan(-2) }),
      slot({ slot: "Ring 3", after: lebihTahan(1) }),
    ]);
    assert.deepEqual(slots.map((s) => s.slot), ["Ring 3", "Ring 2", "Ring 1"]);
  });

  test("alasan paling banyak tiga, perubahan terbesar dulu", () => {
    const s = judgeOne({
      after: { ...lebihTahan(-10), FireResist: 50, ColdResist: 1, LightningResist: 9, Life: 500 }, dps: [100, 85],
    });
    assert.deepEqual(s.reasons, ["Fire Resistance 11% → 50%", "Life 434 → 500", "DPS Ice Strike 100 → 85 (−15,0%)"]);
    assert.deepEqual(s.changes, ["Fire +39%", "Life +66", "DPS −15,0%"]);
  });

  test("perubahan singkat untuk rak", () => {
    assert.deepEqual(judgeOne({ after: { LightningResist: 27, Life: 427 } }).changes, ["Lightning +20%", "Life −7"]);
  });

  test("tidak ada yang berubah", () => {
    const s = judgeOne({});
    assert.deepEqual([s.verdict, s.score, s.reasons, s.changes], ["TERGANTUNG", 0, ["Tidak ada angka yang berubah"], []]);
  });

  test("yang ikut berubah selain angka", () => {
    const s = judgeOne({ alsoRemoves: ["Tower Shield"], weaponSet: { before: 1, after: 2 } });
    assert.deepEqual(s.notes, [
      "Ikut dilepas: Tower Shield.",
      "Dengan item ini Ice Strike memakai weapon set 2, jadi DPS-nya dari senjata di set itu.",
    ]);
  });

  test("item yang tidak punya slot", () => {
    assert.match(judge([], { item: { itemType: "Jewel" } }).noSlot!, /belum punya Jewel Socket yang diambil/);
    assert.equal(judge([], { item: { itemType: "Quiver" } }).noSlot, "Item ini tidak bisa dipasang dengan senjata yang kamu pakai sekarang.");
    assert.equal(judge([slot()]).noSlot, null);
  });
});
