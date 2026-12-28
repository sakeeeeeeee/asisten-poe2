import assert from "node:assert/strict";
import { test } from "node:test";
import { bundledRules } from "../app/core/craft-rules.ts";
import {
  type Advice, bestBases, type CraftItem, type CraftOptions, choose, confirm, listCandidates, listUnreadable, notAdvised, pickItems, rankHints, spend, uncountedMods,
} from "../app/core/craft.ts";
import type { CraftTarget, PoolEntry, Resources, Side, Stats, Suggestion, Trial, TrialNumbers, TrialResult } from "../app/core/types.ts";

// The rules for crafting, with a make-believe engine: every modifier, rune and loss is worth a number
// of percent, and those add up.

const HITS = ["Physical", "Fire", "Cold", "Lightning", "Chaos"];
const stats = (score: number): Stats => ({
  Life: 400, EnergyShield: 0, FireResist: 0, ColdResist: 0, LightningResist: 0, ChaosResist: 0, CombinedDPS: 0, FullDPS: 0,
  ...Object.fromEntries(HITS.map((type) => [`${type}MaximumHitTaken`, 1000 * (1 + score / 100)])),
}) as Stats;
const dps = { value: null, kind: "skill" } as const;
const caps = { Fire: 75, Cold: 75, Lightning: 75, Chaos: 75 };
const nilai = (score: number, lain: Partial<TrialNumbers> = {}): TrialNumbers => ({
  before: stats(0), after: stats(score), dps: { before: dps, after: dps }, resistCaps: { before: caps, after: caps }, unmet: [], skillBlocked: null, weapon: null, ...lain,
});
const levelKurang = { unmet: [{ what: "level" as const, needs: 45, has: 31, item: "x" }] };

type Efek = number | { nilai: number; lain: Partial<TrialNumbers> };
type Mesin = {
  /** The value of an item as it is now. */
  dasar?: Record<string, number>;
  /** What each of its modifiers is worth, by target. */
  mods?: Record<string, number[]>;
  /** By modId, or by the name of a rune. */
  efek: Record<string, Efek>;
  /** By target: with the lowest and with the highest values. */
  reroll?: Record<string, [number, number]>;
};
const mesin = ({ dasar = {}, mods = {}, efek, reroll = {} }: Mesin) => (trials: Trial[]): TrialResult[] => trials.map(({ target, change }) => {
  if (change.reroll !== undefined) return nilai(reroll[target][change.reroll]);
  if (change.rune?.name === "None") return nilai((dasar[target] ?? 0) - (efek["soket lama"] as number ?? 1));
  const kena = [...(change.add ?? []).map((a) => efek[a.modId]), ...(change.rune ? [efek[change.rune.name]] : [])];
  if (kena.includes(undefined as never)) return { error: "tidak cocok" };
  const [jumlah, lain] = kena.reduce<[number, object]>(([n, l], e) => (typeof e === "number" ? [n + e, l] : [n + e.nilai, { ...l, ...e.lain }]), [0, {}]);
  return nilai((dasar[target] ?? 0) + jumlah - (change.remove ?? []).reduce((n, i) => n + mods[target][i], 0), lain);
});

const mod = (text: string, side: Side, group: string, isFixed = false) => ({ text, side, group, isFixed });
const item = (ubah: Partial<CraftTarget> & Partial<Omit<CraftItem, "target">> = {}): CraftItem => {
  const { base = 0, worn = "Gear Lama", runes = [], essences = {}, ...target } = ubah;
  return {
    base, worn, runes, essences,
    target: { id: "worn:Ring 1", slot: "Ring 1", itemName: "Loath Coil", rarity: "RARE", isLocked: false, sockets: [], open: { Prefix: 0, Suffix: 0 }, mods: [], hasRanges: true, unread: [], ...target },
  };
};
const boots = item({ id: "worn:Boots", slot: "Boots", itemName: "Bramble Sole", sockets: ["Lesser Storm Rune"], runes: ["Lesser Body Rune", "Lesser Storm Rune"] });
const ringMagic = item({
  rarity: "MAGIC", itemName: "Glinting Ring", open: { Prefix: 2, Suffix: 2 }, mods: [mod("+5 to maximum Mana", "Prefix", "IncreasedMana"), mod("+6% to Fire Resistance", "Suffix", "FireResistance")],
  essences: { "Lesser Essence of the Body": { modId: "Life", group: "IncreasedLife", side: "Prefix", low: "+20 to maximum Life", high: "+29 to maximum Life" } },
});
const enamEfek = [mod("+30 to maximum Life", "Prefix", "IncreasedLife"), mod("+9 to maximum Mana", "Prefix", "IncreasedMana"), mod("Adds 1 to 3 Fire damage", "Prefix", "FireDamage"),
  mod("+20% to Fire Resistance", "Suffix", "FireResistance"), mod("+5 to Strength", "Suffix", "Strength"), mod("5% increased Rarity", "Suffix", "Rarity")];
const rak = item({ id: "shelf:a:Weapon 1", slot: "Weapon 1", itemName: "Doom Pole", mods: enamEfek, base: -4, worn: "Loath Spire" });
const DARI_RAK: Mesin = { dasar: { "shelf:a:Weapon 1": -4 }, mods: { "shelf:a:Weapon 1": [10, 0, 1, 3, 0, 0] }, efek: {} };

/** A kind of modifier; its modIds are the group with 0 and 1 behind it. */
const jenis = (group: string, side: Side = "Prefix", low = "+1 to X", high = "+9 to X"): PoolEntry =>
  ({ group, side, low: { modId: `${group}0`, text: low }, high: { modId: `${group}1`, text: high } });
const enamJenis = ["A", "B", "C", "D", "E", "F"].map((g) => jenis(g));
const EFEK_ENAM = { A0: 11.9, A1: 16.2, B0: 4.9, B1: 15.2, C0: 8.5, C1: 13, D0: 3.2, D1: 11.6, E0: 2.5, E1: 7.9, F0: 0.8, F1: 3.2 };

const PILIHAN: CraftOptions = { focus: "seimbang", share: 25, allowRiskyWorn: false, isOutdated: false };
const punya = (currency: Resources["currency"], ...items: [string, number][]): Resources => ({ currency, items: items.map(([name, count]) => ({ name, count })) });

/** Every step that is useful, with this engine and these possible modifiers. */
function nilaiSemua(items: CraftItem[], resources: Resources, engine: Mesin, pool: PoolEntry[] = [], options: Partial<CraftOptions> = {}): Advice[] {
  const coba = mesin(engine);
  return listCandidates(items, resources, bundledRules, { ...PILIHAN, ...options }).flatMap((candidate) => {
    const langkah = candidate.evaluate(pool);
    let next = langkah.next();
    while (!next.done) next = langkah.next(coba(next.value));
    if (next.value) periksaTeks(next.value.suggestion);
    return next.value ?? [];
  });
}
const saran = (...args: Parameters<typeof nilaiSemua>): Suggestion[] => choose(nilaiSemua(...args)).map((a) => a.suggestion);
const satu = (...args: Parameters<typeof nilaiSemua>): Suggestion => { const s = saran(...args); assert.equal(s.length, 1); return s[0]; };

/** No text for the player has a broken number, and none pretends to know the odds. */
function periksaTeks(s: Suggestion): void {
  for (const teks of [...s.title, s.subtitle, ...Object.values(s.facts), ...s.outcomes.map((o) => o.text)]) {
    assert.doesNotMatch(teks, /NaN|Infinity|undefined|null|1e\+?308|\[object/);
    assert.doesNotMatch(teks, /peluang|kemungkinan besar|biasanya/i);
  }
}

test("rune: mengganti isi soket, dengan lima keterangan", () => {
  const s = satu([boots], punya({}, ["Lesser Body Rune", 1]), { efek: { "Lesser Body Rune": 2.3 } });
  assert.deepEqual([s.kind, s.score, s.uses, s.outcomes], ["certain", { low: 2.3, high: 2.3 }, 1, []]);
  assert.deepEqual(s.title, ["Pasang Lesser Body Rune di ", " (Boots)"]);
  assert.equal(s.subtitle, "Hasilnya pasti");
  assert.deepEqual({ ...s.facts, result: "" }, {
    now: "Soketnya berisi Lesser Storm Rune", result: "", cost: "1 dari 1 Lesser Body Rune", risk: "Lesser Storm Rune yang lama hilang", stop: "Cukup sekali",
  });
  assert.match(s.facts.result, /max hit/);
});

test("rune lama yang efeknya tidak masuk nilai disebut", () => {
  const s = satu([boots], punya({}, ["Lesser Body Rune", 1]), { efek: { "Lesser Body Rune": 2.3, "soket lama": 0 } });
  assert.equal(s.facts.risk, "Lesser Storm Rune yang lama hilang. Efeknya tidak masuk nilai, jadi cek dulu apa gunanya buatmu");
});

test("rune: soket kosong didahulukan, dan rune yang sama tidak diganti dirinya sendiri", () => {
  const dua = item({ ...boots.target, sockets: ["Lesser Storm Rune", null], runes: ["Lesser Body Rune"] });
  const s = satu([dua], punya({}, ["Lesser Body Rune", 2]), { efek: { "Lesser Body Rune": 2 } });
  assert.deepEqual([s.facts.now, s.facts.risk], ["Soket ke-2 kosong", "Tidak ada efek yang hilang, tapi isi soket tidak bisa diambil lagi"]);
  assert.deepEqual(saran([boots], punya({}, ["Lesser Storm Rune", 1]), { efek: { "Lesser Storm Rune": 5 } }), []);
});

test("rune yang sama di dua item: hanya yang paling baik", () => {
  const armour = item({ id: "worn:Body Armour", slot: "Body Armour", itemName: "Pain Shelter", sockets: [null], runes: ["Lesser Body Rune"] });
  const engine: Mesin = { dasar: { "worn:Body Armour": -0.4 }, efek: { "Lesser Body Rune": 2.3 } };
  assert.equal(satu([armour, boots], punya({}, ["Lesser Body Rune", 1]), engine).itemName, "Bramble Sole");
  assert.equal(saran([armour, boots], punya({}, ["Lesser Body Rune", 2]), engine).length, 2);
});

test("rune yang membuat item tidak bisa dipakai tidak disarankan", () => {
  assert.deepEqual(saran([boots], punya({}, ["Lesser Body Rune", 1]), { efek: { "Lesser Body Rune": { nilai: 5, lain: levelKurang } } }), []);
  assert.deepEqual(saran([boots], punya({}, ["Lesser Body Rune", 1]), { efek: {} }), []); // the engine refused
  const mati = { dps: { before: { value: 100, kind: "skill" as const }, after: { value: 0, kind: "skill" as const } }, skillBlocked: "x" };
  assert.deepEqual(saran([boots], punya({}, ["Lesser Body Rune", 1]), { efek: { "Lesser Body Rune": { nilai: 50, lain: mati } } }), []);
});

test("essence ke item magic: stat pasti, angkanya dalam rentang", () => {
  const lifeRing: Mesin = { efek: { Life: 2 } };
  const s = satu([ringMagic], punya({}, ["Lesser Essence of the Body", 1]), lifeRing);
  assert.deepEqual([s.kind, s.subtitle, s.facts.now], ["certain", "Stat-nya pasti, angkanya dalam rentang", "Item magic dengan 2 efek"]);
  assert.deepEqual([s.facts.result, s.facts.risk], ["Jadi rare, efek lama tetap, ditambah +(20–29) to maximum Life", "Tidak ada efek yang hilang"]);
  assert.deepEqual(s.title, ["Pakai Lesser Essence of the Body ke ", " (Ring 1)"]);
});

test("essence tidak disarankan ke item rare, kelompok yang sudah ada, atau sisi yang penuh", () => {
  const resources = punya({}, ["Lesser Essence of the Body", 1]);
  const engine: Mesin = { efek: { Life: 5 } };
  const { target, essences } = ringMagic;
  const ubah = (t: Partial<CraftTarget>) => [item({ ...target, essences, ...t })];
  assert.equal(saran([ringMagic], resources, engine).length, 1);
  assert.deepEqual(saran(ubah({ rarity: "RARE" }), resources, engine), []);
  assert.deepEqual(saran(ubah({ mods: [mod("+9 to maximum Life", "Prefix", "IncreasedLife")] }), resources, engine), []);
  assert.deepEqual(saran(ubah({ open: { Prefix: 0, Suffix: 2 } }), resources, engine), []);
  assert.deepEqual(saran(ubah({ open: null }), resources, engine), []);
});

test("Exalted: berapa jenis stat yang berguna, tanpa peluang", () => {
  const senjata = item({ id: "worn:Weapon 1", slot: "Weapon 1", itemName: "Loath Spire", open: { Prefix: 1, Suffix: 0 } });
  const s = satu([senjata], punya({ Exalted: 3 }), { efek: EFEK_ENAM }, enamJenis);
  assert.deepEqual([s.kind, s.uses, s.score, s.subtitle], ["random", 1, { low: 0.8, high: 16.2 }, "Hasilnya acak"]);
  assert.deepEqual(s.facts, {
    now: "Masih ada 1 tempat prefix kosong",
    result: "Bertambah 1 dari 6 jenis stat. 5 di antaranya menaikkan nilai minimal 1%",
    cost: "1 dari 3 Exalted Orb",
    risk: "Stat-nya bisa yang kurang berguna. Efek lama tidak hilang",
    stop: "Setelah 1 Exalted Orb, karena tempatnya penuh",
  });
  assert.deepEqual(s.outcomes.map((o) => [o.low, o.high]), [[11.9, 16.2], [4.9, 15.2], [8.5, 13], [3.2, 11.6], [2.5, 7.9], [0.8, 3.2]]);
  assert.equal(s.outcomes[0].text, "+(1–9) to X");
});

test("Exalted: jumlah yang dipakai menurut tempat kosong dan batas belanja", () => {
  const tiga = [item({ open: { Prefix: 1, Suffix: 2 } })];
  const pakai = (Exalted: number, share: CraftOptions["share"] = 25) => {
    const s = satu(tiga, punya({ Exalted }), { efek: EFEK_ENAM }, enamJenis, { share });
    return [s.uses, s.facts.stop, s.facts.now];
  };
  const now = "Masih ada 1 tempat prefix dan 2 tempat suffix kosong";
  assert.deepEqual(pakai(3), [1, "Setelah 1 Exalted Orb, karena batas belanjamu 25%", now]);
  assert.deepEqual(pakai(8), [2, "Setelah 2 Exalted Orb, karena batas belanjamu 25%", now]);
  assert.deepEqual(pakai(40), [3, "Setelah 3 Exalted Orb, karena tempatnya penuh", now]);
  assert.deepEqual(pakai(3, 100), [3, "Setelah 3 Exalted Orb, karena tempatnya penuh", now]);
});

test("yang acak tidak disarankan kalau tidak ada satu pun yang pasti menaikkan nilai", () => {
  const resources = punya({ Exalted: 3, Regal: 1 });
  assert.deepEqual(saran([item({ open: { Prefix: 1, Suffix: 1 } })], resources, { efek: { A0: 0.9, A1: 30 } }, [jenis("A")]), []);
  assert.deepEqual(saran([item({ open: { Prefix: 1, Suffix: 1 } })], resources, { efek: {} }, []), []); // nothing can appear
  assert.deepEqual(saran([item({ mods: enamEfek })], resources, { efek: EFEK_ENAM }, enamJenis), []); // six modifiers
});

test("Regal hanya ke magic, dan Exalted hanya ke rare", () => {
  const s = satu([ringMagic], punya({ Regal: 2, Exalted: 9 }), { efek: EFEK_ENAM }, enamJenis);
  assert.deepEqual([s.resource, s.kind, s.uses, s.facts.stop, s.facts.risk], ["Regal Orb", "random", 1, "Cukup sekali", "Stat-nya bisa yang kurang berguna. Efek lama tidak hilang"]);
  assert.match(s.facts.result, /^Jadi rare, efek lama tetap\. Bertambah 1 dari 6 jenis stat/);
});

test("Chaos ke item di Rak: rentang dari kehilangan terburuk sampai hasil terbaik", () => {
  const pool = [jenis("ColdResistance", "Suffix"), jenis("Attack", "Prefix"), jenis("IncreasedLife", "Prefix")];
  const efek = { ColdResistance0: 5.5, ColdResistance1: 9, Attack0: 2, Attack1: 13, IncreasedLife0: 1, IncreasedLife1: 20 };
  const s = satu([rak], punya({ Chaos: 6 }), { ...DARI_RAK, efek }, pool);
  // Best: the mana goes (0) and Attack comes (+13), from -4. Life can only come when life itself goes: -4 -10 +20.
  assert.deepEqual([s.kind, s.subtitle, s.uses, s.score], ["risky", "Bisa merusak item ini", 1, { low: -14, high: 9 }]);
  assert.deepEqual(s.title, ["Pakai Chaos Orb ke ", " di Rak"]);
  assert.deepEqual(s.facts, {
    now: "Di Rak, nilainya −4,0% dibanding Loath Spire",
    result: "1 efek acak hilang, lalu masuk 1 dari 3 jenis stat. 1 di antaranya menaikkan nilai minimal 1%, kalau yang hilang efek yang paling tidak berguna",
    cost: "1 dari 6 Chaos Orb. Batas belanjamu 1 (25%)",
    risk: "+30 to maximum Life bisa hilang, dan tidak bisa dikembalikan. Yang tidak masuk nilai juga bisa hilang: +9 to maximum Mana, +5 to Strength, 5% increased Rarity",
    stop: "Kalau nilainya sudah +3% atau lebih, atau setelah 1 Chaos Orb",
  });
  assert.deepEqual(s.outcomes.map((o) => [o.low, o.high]), [[-2, 9], [-13, 6], [1.5, 5]]);
});

test("langkah berisiko untuk gear yang dipakai hanya kalau diminta, dan tidak pernah dengan aturan lama", () => {
  const dipakai = item({ mods: enamEfek });
  const engine: Mesin = { mods: { "worn:Ring 1": [10, 0, 1, 3, 0, 0] }, efek: { Attack0: 4, Attack1: 13 } };
  const coba = (items: CraftItem[], e: Mesin, options: Partial<CraftOptions>) => saran(items, punya({ Chaos: 6 }), e, [jenis("Attack")], options).length;
  assert.deepEqual([coba([dipakai], engine, {}), coba([dipakai], engine, { allowRiskyWorn: true })], [0, 1]);
  const diRak = { ...DARI_RAK, efek: { Attack0: 6, Attack1: 16 } };
  assert.deepEqual([coba([rak], diRak, {}), coba([rak], diRak, { isOutdated: true })], [1, 0]);
  assert.equal(coba([dipakai], engine, { allowRiskyWorn: true, isOutdated: true }), 0);
});

test("langkah berisiko tidak disarankan kalau bisa turun lebih banyak daripada naiknya", () => {
  const engine: Mesin = { mods: { "worn:Ring 1": [30, 0, 1, 3, 0, 0] }, efek: { Attack0: 4, Attack1: 13 } };
  assert.deepEqual(saran([item({ mods: enamEfek })], punya({ Chaos: 1 }), engine, [jenis("Attack")], { allowRiskyWorn: true }), []);
});

test("efek fractured tidak pernah dianggap bisa hilang", () => {
  const mods = enamEfek.map((m, i) => ({ ...m, isFixed: i === 0 }));
  const s = satu([item({ ...rak, ...rak.target, mods })], punya({ Chaos: 6 }), { ...DARI_RAK, efek: { Attack0: 6, Attack1: 13 } }, [jenis("Attack")]);
  assert.deepEqual([s.score.low, s.facts.risk], [-7, "+20% to Fire Resistance bisa hilang, dan tidak bisa dikembalikan. Yang tidak masuk nilai juga bisa hilang: +9 to maximum Mana, +5 to Strength, 5% increased Rarity"]);
  assert.deepEqual(saran([item({ ...rak, ...rak.target, mods: mods.map((m) => ({ ...m, isFixed: true })) })], punya({ Chaos: 6, Annulment: 3, Divine: 4 }), DARI_RAK, [jenis("Attack")]), []);
});

test("Perfect Essence: satu efek hilang, stat-nya pasti", () => {
  const essences = { "Perfect Essence of Haste": { modId: "Haste", group: "AttackSpeed", side: "Suffix" as const, low: "15% increased Attack Speed", high: "20% increased Attack Speed" } };
  const mods = enamEfek.slice(0, 4);
  const lima = item({ ...rak, ...rak.target, mods, open: { Prefix: 0, Suffix: 2 }, essences });
  const s = satu([lima], punya({}, ["Perfect Essence of Haste", 1]), { ...DARI_RAK, efek: { Haste: 15 } });
  assert.deepEqual([s.kind, s.score, s.facts.result], ["risky", { low: 1, high: 11 }, "1 efek acak hilang, lalu ditambah (15–20)% increased Attack Speed"]);
  const penuh = item({ ...rak, ...rak.target, essences });
  assert.deepEqual(saran([penuh], punya({}, ["Perfect Essence of Haste", 1]), { ...DARI_RAK, efek: { Haste: 15 } }), []);
});

test("Annulment dan Divine", () => {
  const buruk: Mesin = { ...DARI_RAK, mods: { "shelf:a:Weapon 1": [1, 0, -9, 1, 0, 0] } };
  const annul = satu([rak], punya({ Annulment: 1 }), buruk);
  assert.deepEqual([annul.kind, annul.score, annul.facts.result], ["risky", { low: -5, high: 5 }, "1 dari 6 efek hilang. 1 di antaranya menaikkan nilai minimal 1% kalau hilang"]);
  assert.equal(annul.outcomes[0].text, "Hilang: Adds 1 to 3 Fire damage");

  const divine = (range: [number, number]) => saran([rak], punya({ Divine: 4 }), { ...DARI_RAK, reroll: { "shelf:a:Weapon 1": range } });
  const [d] = divine([-9, 6]);
  assert.deepEqual([d.kind, d.score, d.uses, d.facts.result], ["risky", { low: -9, high: 6 }, 1, "Angka semua efeknya diacak lagi di dalam rentangnya"]);
  assert.deepEqual(d.facts.risk, "Angkanya bisa lebih rendah dari sekarang, dan tidak bisa dikembalikan");
  assert.deepEqual(divine([-19, 6]), []); // it is already near its best
  assert.deepEqual(saran([item({ ...rak, ...rak.target, hasRanges: false })], punya({ Divine: 4 }), { ...DARI_RAK, reroll: { "shelf:a:Weapon 1": [-9, 6] } }), []);
});

test("Alchemy: item normal acak, item magic berisiko, hasil terbaiknya empat stat bersama", () => {
  const pool = [jenis("A"), jenis("B"), jenis("C"), jenis("D"), jenis("E", "Suffix")];
  const efek = { A0: 6, A1: 9, B0: 1, B1: 8, C0: 1, C1: 7, D0: 1, D1: 6, E0: 1, E1: 5 };
  const kosong = item({ id: "shelf:n:Boots", slot: "Boots", itemName: "Rawhide Boots", rarity: "NORMAL", open: { Prefix: 3, Suffix: 3 }, base: -4 });
  const s = satu([kosong], punya({ Alchemy: 2 }), { dasar: { "shelf:n:Boots": -4 }, efek }, pool);
  // Three prefixes at most: A, B and C, and then E.
  assert.deepEqual([s.kind, s.score, s.facts.stop], ["random", { low: -4, high: 25 }, "Cukup sekali"]);
  assert.equal(s.facts.result, "Jadi rare dengan 4 dari 5 jenis stat. 1 di antaranya sudah cukup untuk menaikkan nilai minimal 1%");

  const magic = item({ ...ringMagic.target, id: "shelf:m:Ring 1" });
  const m = satu([magic], punya({ Alchemy: 2 }), { mods: { "shelf:m:Ring 1": [0, 1] }, efek }, pool);
  assert.deepEqual([m.kind, m.facts.risk], ["risky", "Efek lamanya hilang: +5 to maximum Mana, +6% to Fire Resistance"]);
});

test("item yang terkunci, dan yang tempat kosongnya tidak terbaca", () => {
  const resources = punya({ Exalted: 9, Chaos: 9, Divine: 9 }, ["Lesser Body Rune", 1]);
  const engine: Mesin = { efek: { ...EFEK_ENAM, "Lesser Body Rune": 2.3 }, reroll: { "worn:Boots": [0, 50] } };
  assert.deepEqual(saran([item({ ...boots.target, runes: boots.runes, isLocked: true, open: { Prefix: 1, Suffix: 1 } })], resources, engine, enamJenis, { allowRiskyWorn: true }), []);
  const s = nilaiSemua([item({ ...boots.target, runes: boots.runes, open: null })], resources, engine, enamJenis, { allowRiskyWorn: true });
  assert.deepEqual(s.map((a) => a.suggestion.resource), ["Lesser Body Rune"]);
});

test("stat yang tidak dihitung PoB ditulis begitu, bukan disebut tidak berguna", () => {
  const s = satu([item({ open: { Prefix: 1, Suffix: 1 } })], punya({ Exalted: 1 }), { efek: { A0: 2, A1: 4, R0: 0, R1: 0 } }, [jenis("A"), jenis("R")]);
  assert.deepEqual(s.outcomes.map((o) => o.isCounted), [true, false]);
  assert.equal(s.facts.result, "Bertambah 1 dari 2 jenis stat. 1 di antaranya menaikkan nilai minimal 1%, dan 1 tidak masuk nilai");
});

test("stat yang membuat syarat level terlalu tinggi disebut di risiko", () => {
  const s = satu([item({ open: { Prefix: 1, Suffix: 0 } })], punya({ Exalted: 1 }), { efek: { A0: 2, A1: 4, B0: 3, B1: { nilai: 40, lain: levelKurang } } }, [jenis("A"), jenis("B")]);
  assert.deepEqual([s.score, s.outcomes.map((o) => o.blocked)], [{ low: 2, high: 4 }, [null, "butuh level 45"]]);
  assert.equal(s.facts.risk, "Stat-nya bisa yang kurang berguna. Efek lama tidak hilang. 1 jenis stat bisa membuat item ini belum bisa kamu pakai");
});

test("item di Rak hanya disarankan kalau hasilnya mengalahkan gear yang dipakai", () => {
  const diRak = item({ ...rak, ...rak.target, mods: [], open: { Prefix: 1, Suffix: 0 }, base: -20 });
  const coba = (A0: number) => saran([diRak], punya({ Exalted: 1 }), { dasar: { "shelf:a:Weapon 1": -20 }, efek: { A0, A1: 40 } }, [jenis("A")]);
  assert.deepEqual([coba(15).length, coba(21).length], [0, 1]);
  assert.deepEqual(coba(21)[0].facts.now, "Di Rak, nilainya −20,0% dibanding Loath Spire. Masih ada 1 tempat prefix kosong");
});

test("baris yang tidak dibaca PoB disebut untuk item di Rak", () => {
  const diRak = item({ ...rak, ...rak.target, mods: [], open: { Prefix: 1, Suffix: 0 }, unread: ["Kentut Naga"] });
  const s = satu([diRak], punya({ Exalted: 1 }), { ...DARI_RAK, efek: { A0: 6, A1: 9 } }, [jenis("A")]);
  assert.match(s.facts.now, /\. PoB belum membaca: Kentut Naga$/);
});

test("urutan: pasti, acak, berisiko; satu per item dan per slot; paling banyak tiga", () => {
  const advice = (id: string, kind: Suggestion["kind"], slot: string, order: number[], resource = id): Advice =>
    ({ slot, order, limit: 1, suggestion: { id, itemId: slot, kind, resource, uses: 1 } as Suggestion, proof: [] });
  const ids = (list: Advice[]) => choose(list).map((a) => a.suggestion.id);
  assert.deepEqual(ids([advice("risky", "risky", "Belt", [1, 30]), advice("acak", "random", "Boots", [0.5, 16]), advice("pasti", "certain", "Ring 1", [1.2])]), ["pasti", "acak", "risky"]);
  assert.deepEqual(ids([advice("a", "certain", "Belt", [2]), advice("b", "certain", "Belt", [3]), advice("c", "certain", "Boots", [1]), advice("d", "certain", "Ring 1", [1.5]), advice("e", "random", "Ring 2", [1, 9])]), ["b", "d", "c"]);
  assert.deepEqual(ids([advice("x", "random", "Belt", [0.4, 90]), advice("y", "random", "Boots", [0.8, 5])]), ["y", "x"]); // more kinds that help
  assert.deepEqual(ids([advice("p", "random", "Belt", [1, 9], "Exalted Orb"), advice("q", "random", "Boots", [1, 8], "Exalted Orb")]), ["p"]); // not more than there is to spend
});

test("item Rak dinilai di slot terbaiknya, dan yang belum bisa dipakai dilewati", () => {
  const ring = (id: string, slot: string) => item({ id: `shelf:${id}:${slot}`, slot, itemName: `Ring ${id}` }).target;
  const worn = [item({ slot: "Ring 1", id: "worn:Ring 1", itemName: "Lama 1" }).target, item({ slot: "Ring 2", id: "worn:Ring 2", itemName: "Lama 2" }).target];
  const targets = [...worn, ring("a", "Ring 1"), ring("a", "Ring 2"), ring("b", "Ring 1"), ring("c", "Ring 1")];
  const results = [nilai(-3), nilai(2), nilai(5, levelKurang), { error: "x" }];
  assert.deepEqual(pickItems(targets, results, "seimbang").map((i) => [i.target.id, i.base, i.worn]), [
    ["worn:Ring 1", 0, "Lama 1"], ["worn:Ring 2", 0, "Lama 2"], ["shelf:a:Ring 2", 2, "Lama 2"],
  ]);
  const banyak = Array.from({ length: 30 }, (_, i) => ring(`x${i}`, "Ring 1"));
  const terpilih = pickItems([...worn, ...banyak], banyak.map((_, i) => nilai(i - 20)), "seimbang").slice(2);
  assert.deepEqual([terpilih.length, terpilih[0].base], [12, 9]);
});

test("Vaal tidak pernah jadi saran, dengan alasannya", () => {
  assert.deepEqual(listCandidates([rak, boots, ringMagic], punya({ Vaal: 5 }), bundledRules, { ...PILIHAN, allowRiskyWorn: true }), []);
  assert.equal(notAdvised(punya({ Vaal: 5 }), bundledRules), "Vaal Orb, karena hasilnya tidak bisa dihitung dan item tidak bisa diubah lagi");
  assert.equal(notAdvised(punya({ Chaos: 5, Vaal: 0 }), bundledRules), null);
});

test("resource dikurangi dan dikembalikan", () => {
  const awal = punya({ Exalted: 3 }, ["Desert Rune", 1]);
  assert.deepEqual(spend(awal, "Exalted Orb", 2), punya({ Exalted: 1 }, ["Desert Rune", 1]));
  assert.deepEqual(spend(awal, "Desert Rune", 1), punya({ Exalted: 3 }, ["Desert Rune", 0]));
  assert.deepEqual(spend(spend(awal, "Exalted Orb", 2), "Exalted Orb", -2), awal);
  assert.deepEqual(spend(awal, "Exalted Orb", 9), punya({ Exalted: 0 }, ["Desert Rune", 1])); // the player changed the number meanwhile
  assert.deepEqual(awal, punya({ Exalted: 3 }, ["Desert Rune", 1]));
});

test("item yang tempat kosongnya tidak terbaca disebut kalau ada gunanya", () => {
  const shelf = (slot: string) => item({ id: `shelf:a:${slot}`, slot, open: null, itemName: "Cinder Coil" });
  const targets = [item({ open: null, itemName: "Ring Lama" }), shelf("Ring 1"), shelf("Ring 2"), item({ open: null, isLocked: true, itemName: "Terkunci" }), item()].map((i) => i.target);
  assert.deepEqual(listUnreadable(targets, punya({ Exalted: 1 }), bundledRules), { worn: ["Ring Lama"], shelf: ["Cinder Coil"] });
  assert.deepEqual(listUnreadable(targets, punya({ Exalted: 0, Vaal: 3 }, ["Desert Rune", 1]), bundledRules), { worn: [], shelf: [] }); // a rune does not need it
});

test("resource kosong tidak menghasilkan apa pun", () => {
  for (const resources of [punya({}), punya({ Exalted: 0, Regal: 0 }, ["Lesser Body Rune", 0])])
    assert.deepEqual(listCandidates([rak, boots, ringMagic], resources, bundledRules, PILIHAN), []);
});

test("hitungan pasti: sama berarti dipakai, berbeda berarti dihitung ulang", () => {
  const senjata = item({ open: { Prefix: 1, Suffix: 0 } });
  const [candidate] = listCandidates([senjata], punya({ Exalted: 3 }), bundledRules, PILIHAN);
  const [advice] = nilaiSemua([senjata], punya({ Exalted: 3 }), { efek: EFEK_ENAM }, enamJenis);
  const pastikan = (efek: Mesin["efek"]) => {
    let diminta = 0;
    const g = confirm(candidate, advice, enamJenis);
    let next = g.next();
    while (!next.done) { diminta += next.value.length; next = g.next(mesin({ efek })(next.value)); }
    return { diminta, saran: next.value };
  };
  const sama = pastikan(EFEK_ENAM);
  assert.deepEqual([sama.saran, sama.diminta], [advice, 3]); // the lowest, the highest and the surest
  const beda = pastikan({ ...EFEK_ENAM, A0: 1.5, A1: 14 });
  assert.deepEqual([beda.saran!.suggestion.score.high, beda.diminta], [15.2, 16]); // 3, and then all 13
  assert.equal(pastikan(Object.fromEntries(Object.keys(EFEK_ENAM).map((k) => [k, 0.1]))).saran, null);
});

const dasar = (base: string, slot: string) => ({ id: `base:${slot}:${base}`, slot, base });

test("petunjuk grinding: dasar terbaik tiap slot, yang bisa dipakai", () => {
  const bases = [dasar("Robe", "Body Armour"), dasar("Plate", "Body Armour"), dasar("Vest", "Body Armour"), dasar("Hood", "Helmet"), dasar("Band", "Ring 1")];
  const results = [nilai(1), nilai(9, levelKurang), nilai(3.3), nilai(-20), { error: "x" }];
  assert.deepEqual(bestBases(bases, results, [], "seimbang"), [{ base: bases[2], score: 3.3 }, { base: bases[3], score: -20 }]);
  // What a unique does is often not in the numbers, and neither is a line that PoB does not read.
  const unique = item({ slot: "Body Armour", rarity: "UNIQUE" }).target;
  const takTerbaca = item({ slot: "Helmet", unread: ["Kentut Naga"] }).target;
  assert.deepEqual(bestBases(bases, results, [unique], "seimbang").map((b) => b.base.base), ["Hood"]);
  assert.deepEqual(bestBases(bases, results, [unique, takTerbaca], "seimbang"), []);
  const banyak = Array.from({ length: 9 }, (_, i) => dasar("X", `Slot ${i}`));
  assert.deepEqual(bestBases(banyak, banyak.map((_, i) => nilai(i)), [], "seimbang").map((b) => b.score), [8, 7, 6, 5]);
});

test("petunjuk grinding: slot dengan perbaikan terbesar, dengan tiga stat", () => {
  const pool = [
    jenis("Life", "Prefix", "+20 to maximum Life", "+45 to maximum Life"), jenis("Fire", "Suffix", "+6% to Fire Resistance", "+20% to Fire Resistance"),
    jenis("ES", "Prefix", "15% increased Energy Shield", "40% increased Energy Shield"), jenis("Att", "Prefix", "Adds 1 to 2 Fire damage to Attacks", "Adds 5 to 9 Fire damage to Attacks"),
    jenis("Hybrid", "Prefix", "+5 to maximum Life / +5 to maximum Mana", "+9 to maximum Life / +9.5 to maximum Mana"),
  ];
  const label = (text: string) => rankHints([{ base: dasar("X", "Belt"), score: 0, worn: null, pool: [jenis("A", "Prefix", text, text)], results: [nilai(9)] }], "seimbang")[0].stats[0];
  assert.equal(label("5% of Damage is taken from Mana before Life"), "Damage is taken from Mana before Life");
  assert.equal(label("+3 to Level of all Fire Spell Skills"), "Level of all Fire Spell Skills");

  const armour = { base: dasar("Bone Raiment", "Body Armour"), score: 3.3, worn: "Pain Shelter", pool, results: [nilai(8), nilai(4), nilai(6), nilai(3.3), nilai(5)] };
  const helm = { base: dasar("Hood", "Helmet"), score: 2, worn: null, pool: [pool[0], pool[3], pool[4]], results: [nilai(3), nilai(6), nilai(5)] };
  const [terbaik, ...lain] = rankHints([helm, armour], "seimbang");
  assert.deepEqual(lain.map(({ slot, scoreWithStat }) => [slot, scoreWithStat]), [["Helmet", 6]]);
  assert.deepEqual(terbaik, {
    slot: "Body Armour", worn: "Pain Shelter", base: "Bone Raiment", score: 3.3, scoreWithStat: 8, stats: ["maximum Life", "increased Energy Shield", "maximum Life dan maximum Mana"],
  });
  assert.deepEqual(rankHints([helm], "seimbang")[0].stats, ["Adds Fire damage to Attacks", "maximum Life dan maximum Mana", "maximum Life"]);
  // Only what helps is mentioned.
  assert.deepEqual(rankHints([{ ...armour, results: [nilai(8), nilai(3.3), nilai(1), { error: "x" }, nilai(9, levelKurang)] }], "seimbang")[0].stats, ["maximum Life"]);
});

test("petunjuk untuk ketahanan tidak menyarankan damage, seberapa pun kecilnya DPS sekarang", () => {
  const dps = { before: { kind: "skill" as const, value: 4 }, after: { kind: "skill" as const, value: 12 } };
  const pool = [jenis("Kilat", "Prefix", "Adds 1 to 9 Lightning damage to Attacks", "Adds 1 to 9 Lightning damage to Attacks"), jenis("Life", "Prefix", "+20 to maximum Life", "+45 to maximum Life")];
  const slot = { base: dasar("Iron Ring", "Ring 1"), score: 0, worn: null, pool, results: [{ ...nilai(0), dps }, nilai(6)] };
  assert.match(rankHints([slot], "tahan")[0].stats[0], /Lightning damage/, "dengan fokus, DPS ikut dihitung");
  assert.deepEqual(rankHints([slot], "durability")[0].stats, ["maximum Life"]);
});

test("petunjuk grinding: menyebut efek lama yang tidak masuk nilai", () => {
  const boots = item({ mods: [mod("+30 to maximum Life", "Prefix", "IncreasedLife"), mod("20% increased Movement Speed", "Prefix", "MovementVelocity")] }).target;
  assert.deepEqual(uncountedMods(boots, [nilai(0), nilai(-5), nilai(0)]), ["20% increased Movement Speed"]);
  assert.deepEqual(uncountedMods(boots, [nilai(0), { error: "x" }, nilai(-1)]), []);
  assert.equal(uncountedMods(item({ open: null }).target, []), null); // not known
});

test("petunjuk grinding: tidak ada kalau dasar terbaik dengan satu stat pun belum menang", () => {
  const slot = { base: dasar("Hood", "Helmet"), score: -20, worn: "Rare Lama", pool: [jenis("A")], results: [nilai(0.9)] };
  assert.deepEqual(rankHints([slot], "seimbang"), []);
  assert.equal(rankHints([{ ...slot, results: [nilai(1)] }], "seimbang")[0].scoreWithStat, 1);
  assert.deepEqual(rankHints([], "seimbang"), []);
});
