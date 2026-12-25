import assert from "node:assert/strict";
import { test } from "node:test";
import { bundledRules } from "../app/core/craft-rules.ts";
import { AppError } from "../app/core/errors.ts";
import type { CraftTarget, Resources, Stats, Trial, TrialNumbers, TrialResult } from "../app/core/types.ts";
import { CraftAdvisor, type CraftInput } from "../app/crafts.ts";

// When and how much is calculated, with a make-believe engine. What is worth a suggestion is in craft.test.ts.

const HITS = ["Physical", "Fire", "Cold", "Lightning", "Chaos"];
const nilai = (score: number): TrialNumbers => {
  const stats = (n: number) => ({ Life: 1, ...Object.fromEntries(HITS.map((t) => [`${t}MaximumHitTaken`, 1000 + 10 * n])) }) as Stats;
  const dps = { value: null, kind: "skill" } as const;
  const caps = { Fire: 75, Cold: 75, Lightning: 75, Chaos: 75 };
  return { before: stats(0), after: stats(score), dps: { before: dps, after: dps }, resistCaps: { before: caps, after: caps }, unmet: [], skillBlocked: null, weapon: null };
};
const target = (slot: string): CraftTarget =>
  ({ id: `worn:${slot}`, slot, itemName: `Item ${slot}`, rarity: "RARE", isLocked: false, sockets: [null], open: { Prefix: 1, Suffix: 0 }, mods: [], hasRanges: false, unread: [] });

/** An engine in which a rune is worth this much in each slot. */
class MesinTiruan {
  readonly slots: Record<string, { cepat: number; pasti: number }>;
  calls: string[] = [];
  trials = 0;
  biggest = 0;
  longest = 0;
  /** How long one trial takes, like a character with a lot to calculate. */
  msPerTrial = 0;
  fail: (method: string, trials?: Trial[]) => void = () => {};
  constructor(slots: MesinTiruan["slots"]) { this.slots = slots; }
  async #answer<T>(method: string, value: T): Promise<T> {
    this.calls.push(method);
    this.fail(method);
    await new Promise((done) => setTimeout(done, 1));
    return value;
  }
  craftTargets = () => this.#answer("craftTargets", Object.keys(this.slots).map(target));
  craftPool = () => this.#answer("craftPool", Array.from({ length: 60 }, (_, i) => ({ group: `g${i}`, side: "Prefix" as const, low: { modId: "a", text: "+1 to X" }, high: { modId: "b", text: "+2 to X" } })));
  craftEssences = () => this.#answer("craftEssences", {});
  craftRunes = () => this.#answer("craftRunes", ["Desert Rune"]);
  craftBases = () => this.#answer("craftBases", [{ id: "base:Belt:Sash", slot: "Belt", base: "Sash" }]);
  tryCrafts = async (trials: Trial[], { exact = false } = {}): Promise<TrialResult[]> => {
    this.fail("tryCrafts", trials);
    this.trials += trials.length;
    this.biggest = Math.max(this.biggest, trials.length);
    this.longest = Math.max(this.longest, trials.length * this.msPerTrial);
    await new Promise((done) => setTimeout(done, trials.length * this.msPerTrial));
    return this.#answer(exact ? "exact" : "tryCrafts", trials.map(({ target }) => {
      const slot = this.slots[target.slice(5)];
      return nilai(slot ? slot[exact ? "pasti" : "cepat"] : 5);
    }));
  };
}

const punya = (currency: Resources["currency"], count = 0): Resources => ({ currency, items: [{ name: "Desert Rune", count }] });
const masukan = (ubah: Partial<NonNullable<CraftInput>> = {}): NonNullable<CraftInput> =>
  ({ build: KARAKTER, shelf: [], skip: [], resources: punya({}, 9), rules: bundledRules, options: { focus: "seimbang", share: 25, allowRiskyWorn: false, isOutdated: false }, ...ubah });
const KARAKTER = {};
const mulai = (slots: MesinTiruan["slots"]) => {
  const mesin = new MesinTiruan(slots);
  let berubah = 0;
  const advisor = new CraftAdvisor(mesin, () => berubah++, 20);
  return { mesin, advisor, berubah: () => berubah };
};
const nama = (advisor: CraftAdvisor) => advisor.result.suggestions.map((s) => [s.itemName, s.score.low]);

test("saran yang gagal di hitungan pasti diganti kandidat berikutnya", async () => {
  const { advisor } = mulai({ A: { cepat: 9, pasti: 0 }, B: { cepat: 8, pasti: 7.5 }, C: { cepat: 3, pasti: 3 }, D: { cepat: 2, pasti: 2 }, E: { cepat: 1.5, pasti: 1.5 } });
  advisor.update(masukan());
  assert.equal(advisor.result.isBusy, true);
  await advisor.idle();
  assert.deepEqual([nama(advisor), advisor.result.isBusy], [[["Item B", 7.5], ["Item C", 3], ["Item D", 2]], false]);
});

test("mengetik berkali-kali hanya menghitung sekali, dan jumlah lain tidak mengulang percobaan", async () => {
  const { mesin, advisor } = mulai({ A: { cepat: 2, pasti: 2 } });
  for (const count of [1, 12, 123]) advisor.update(masukan({ resources: punya({}, count) }));
  await advisor.idle();
  assert.equal(mesin.calls.filter((c) => c === "craftTargets").length, 1);
  const { trials } = mesin;
  advisor.update(masukan({ resources: punya({}, 123) })); // nothing has changed
  assert.equal(advisor.result.isBusy, false);
  advisor.update(masukan({ resources: punya({}, 4) }));
  assert.deepEqual([advisor.result.isBusy, nama(advisor).length], [true, 1]); // what is known stays on the screen
  await advisor.idle();
  assert.equal(mesin.trials, trials);
  assert.equal(advisor.result.suggestions[0].facts.cost, "1 dari 4 Desert Rune");
});

test("kalau tiap percobaan lama, permintaannya dibuat lebih kecil supaya cek pemain tidak menunggu", async () => {
  const { mesin, advisor } = mulai({ A: { cepat: 2, pasti: 2 } });
  mesin.msPerTrial = 25;
  advisor.update(masukan({ resources: punya({ Exalted: 3 }) }));
  await advisor.idle();
  assert.ok(mesin.trials > 120 && mesin.longest <= 500, `${mesin.trials} ${mesin.longest} ms`);
});

test("satu permintaan ke mesin paling banyak 40 percobaan", async () => {
  const { mesin, advisor } = mulai({ A: { cepat: 2, pasti: 2 } });
  advisor.update(masukan({ resources: punya({ Exalted: 3 }) }));
  await advisor.idle();
  assert.equal(advisor.result.suggestions[0].resource, "Exalted Orb");
  assert.ok(mesin.trials > 120 && mesin.biggest <= 40, `${mesin.trials} ${mesin.biggest}`);
});

test("karakter lain: saran lama langsung hilang, dan hitungan lama tidak pernah dipakai", async () => {
  const { mesin, advisor } = mulai({ A: { cepat: 2, pasti: 2 } });
  advisor.update(masukan());
  await advisor.idle();
  const baru = {};
  advisor.update(masukan({ build: baru }));
  assert.deepEqual([nama(advisor), advisor.result.hint, advisor.result.isBusy], [[], null, true]);
  await new Promise((done) => setTimeout(done, 25)); // in the middle of the work
  mesin.slots.A = { cepat: 4, pasti: 4 };
  advisor.update(masukan({ build: {} }));
  await advisor.idle();
  assert.deepEqual(nama(advisor), [["Item A", 4]]);
  advisor.update(null);
  assert.deepEqual([nama(advisor), advisor.result.isBusy], [[], false]);
  await advisor.idle();
});

test("Rak yang panjang dipotong, dan itu dilaporkan", async () => {
  const { mesin, advisor } = mulai({ A: { cepat: 2, pasti: 2 } });
  const rak = (jumlah: number) => Array.from({ length: jumlah }, (_, i) => ({ id: `r${i}`, text: "x" }));
  mesin.craftTargets = async () => [target("A"), ...jumlahRak.map(({ id }) => ({ ...target("A"), id: `shelf:${id}:A` }))];
  let jumlahRak = rak(12);
  advisor.update(masukan({ shelf: jumlahRak }));
  await advisor.idle();
  assert.equal(advisor.result.isShelfCut, false);
  jumlahRak = rak(13);
  advisor.update(masukan({ shelf: jumlahRak }));
  await advisor.idle();
  assert.equal(advisor.result.isShelfCut, true);
});

test("item yang baru dikerjakan tidak disarankan lagi", async () => {
  const { advisor } = mulai({ A: { cepat: 3, pasti: 3 }, B: { cepat: 2, pasti: 2 } });
  advisor.update(masukan());
  await advisor.idle();
  advisor.update(masukan({ skip: ["worn:A"] }));
  assert.deepEqual(nama(advisor), [["Item B", 2]]); // at once
  await advisor.idle();
  assert.deepEqual(nama(advisor), [["Item B", 2]]);
});

test("saran yang resource-nya tidak cukup lagi langsung hilang", async () => {
  const { advisor } = mulai({ A: { cepat: 3, pasti: 3 } });
  advisor.update(masukan({ resources: punya({ Exalted: 3 }) }));
  await advisor.idle();
  assert.equal(advisor.result.suggestions.length, 1);
  advisor.update(masukan({ resources: punya({ Exalted: 1 }) }));
  assert.equal(advisor.result.suggestions.length, 1);
  advisor.update(masukan({ resources: punya({ Exalted: 0 }) }));
  assert.deepEqual(nama(advisor), []);
  await advisor.idle();
});

test("hitungan yang dibatalkan karena build dimuat ulang diulang", async () => {
  const { mesin, advisor } = mulai({ A: { cepat: 2, pasti: 2 } });
  mesin.fail = () => { throw new AppError("superseded", "x"); };
  advisor.update(masukan());
  await advisor.idle();
  assert.deepEqual([nama(advisor), advisor.result.isBusy], [[], true]);
  mesin.fail = () => {};
  advisor.update(masukan()); // the same: loading had failed, so the old build stayed
  await advisor.idle();
  assert.deepEqual([nama(advisor).length, advisor.result.isBusy], [1, false]);
});

test("satu item yang membuat mesin berhenti tidak menghilangkan saran lain", async () => {
  const { mesin, advisor } = mulai({ A: { cepat: 9, pasti: 9 }, B: { cepat: 2, pasti: 2 } });
  mesin.fail = (_, trials) => { if (trials?.some((t) => t.target === "worn:A")) throw new AppError("engine_stopped", "x"); };
  advisor.update(masukan());
  await advisor.idle();
  assert.deepEqual([nama(advisor), advisor.result.problem], [[["Item B", 2]], null]);
  mesin.fail = () => { throw new AppError("engine_stopped", "x"); };
  advisor.update(masukan({ build: {} }));
  await advisor.idle();
  assert.deepEqual([nama(advisor), advisor.result.isBusy], [[], false]);
  assert.match(advisor.result.problem!, /Mesin hitung berhenti/);
});
