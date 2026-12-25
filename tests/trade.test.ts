import assert from "node:assert/strict";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { planTrade, type TradeOptions, type TradeSearch, tradeUrl } from "../app/core/trade.ts";
import type { BuildInfo, CraftTarget, NoTradePlan, Side, Stats, TradePlan, TradeSlot, TradeStat, Trial, TrialNumbers, TrialResult, Unmet } from "../app/core/types.ts";

// What to search for on the trade site, with a make-believe engine in which every base and stat is
// worth a number of percent.

const HITS = ["Physical", "Fire", "Cold", "Lightning", "Chaos"];
/** fire: the resistance before and after. */
const nilai = (score: number, unmet: Unmet[] = [], fire = [75, 75]): TrialNumbers => {
  const stats = (n: number, i = 0) => ({ Life: 1, FireResist: fire[i], ColdResist: 40, LightningResist: 40, ...Object.fromEntries(HITS.map((t) => [`${t}MaximumHitTaken`, 1000 * (1 + n / 100)])) }) as Stats;
  const dps = { value: null, kind: "skill" } as const;
  const caps = { Fire: 75, Cold: 75, Lightning: 75, Chaos: 75 };
  return { before: stats(0), after: stats(score, 1), dps: { before: dps, after: dps }, resistCaps: { before: caps, after: caps }, unmet, skillBlocked: null, weapon: null };
};
const stat = (id: string, amount: number, text = `+${amount} to ${id}`, side: Side = "Prefix"): TradeStat => ({ modId: id, tradeId: `explicit.stat_${id}`, side, text, amount, half: null });
const INFO = { level: 18 } as BuildInfo;
const PILIHAN: TradeOptions = { focus: "seimbang", target: 5, needsSpeed: false };
const ring = (ubah: Partial<TradeSlot> = {}): TradeSlot => ({
  slot: "Ring 1", worn: null, category: "accessory.ring", hasNeeds: false, bases: ["Two-Stone Ring", "Dusk Ring"].map((base) => ({ id: `base:Ring 1:${base}`, slot: "Ring 1", base })),
  stats: [stat("cold", 8.5), stat("life", 39), stat("fire", 15, "+15% to Fire Resistance", "Suffix"), stat("rarity", 9)], weapon: null, limits: { Str: 33, Dex: 48, Int: 36 },
  totals: { Str: "pseudo.str", Dex: "pseudo.dex", Fire: "pseudo.fire" }, movementSpeed: null, ...ubah,
});
const lama = (ubah: Partial<CraftTarget> = {}): CraftTarget => ({
  id: "worn:Ring 1", slot: "Ring 1", itemName: "Ring Lama", rarity: "MAGIC", isLocked: false, sockets: [], open: { Prefix: 0, Suffix: 0 }, mods: [], hasRanges: true, unread: [], ...ubah,
});
const buka = (url: string) => JSON.parse(gunzipSync(Buffer.from(url.split("/").at(-1)!.replaceAll("-", "+").replaceAll("_", "/"), "base64")).toString("utf8"));
/** bases and stats: what each is worth. */
type Mesin = { bases?: Record<string, number | { score: number; unmet?: Unmet[]; fire?: number[] } | { error: string }>; stats?: Record<string, number>; hilang?: number[] };
const BIASA: Mesin = { bases: { "Two-Stone Ring": 1.1, "Dusk Ring": -1.7 }, stats: { cold: 8.8, life: 4.2, fire: 1.8, rarity: 0 } };
function rencana(slot: TradeSlot, worn: CraftTarget | null = lama(), mesin: Mesin = BIASA, pilihan: Partial<TradeOptions> = {}) {
  const coba = (trials: Trial[]): TrialResult[] => trials.map(({ target, change }) => {
    if (target.startsWith("worn:")) return nilai(-(mesin.hilang?.[change.remove?.[0] ?? -1] ?? 0));
    const dasar = mesin.bases![target.split(":")[2]];
    if (typeof dasar !== "number" && "error" in dasar) return dasar;
    const { score, unmet, fire } = typeof dasar === "number" ? { score: dasar } : dasar;
    return nilai(score + (change.add ?? []).reduce((n, { modId }) => n + mesin.stats![modId], 0), unmet, fire);
  });
  const langkah = planTrade(slot, worn, INFO, { ...PILIHAN, ...pilihan });
  let next = langkah.next();
  while (!next.done) next = langkah.next(coba(next.value));
  return next.value;
}
const jadi = (...args: Parameters<typeof rencana>) => { const r = rencana(...args); assert.ok("query" in r, JSON.stringify(r)); return r as TradePlan & { query: any }; };
const tidak = (...args: Parameters<typeof rencana>) => { const r = rencana(...args); assert.ok("reason" in r, JSON.stringify(r)); return (r as NoTradePlan).reason; };

test("perhiasan: jumlah berbobot, dengan batas dari item dasar yang paling jelek", () => {
  const r = jadi(ring());
  assert.deepEqual(r.query.stats, [{ type: "weight", value: { min: 6.7 }, filters: [ // 5 - -1.7
    { id: "explicit.stat_cold", value: { weight: 1.035 } }, { id: "explicit.stat_life", value: { weight: 0.108 } }, { id: "explicit.stat_fire", value: { weight: 0.12 } },
  ] }]);
  assert.deepEqual(r.wanted, [{ text: "+8.5 to cold", gain: 8.8 }, { text: "+39 to life", gain: 4.2 }, { text: "+15% to Fire Resistance", gain: 1.8 }]);
  assert.deepEqual([r.slot, r.worn, r.weapon, r.level, r.required, r.warnings], ["Ring 1", "Ring Lama", null, 18, [], []]);
  assert.deepEqual([r.query.status, r.query.filters.type_filters.filters], [{ option: "securable" }, { category: { option: "accessory.ring" }, rarity: { option: "nonunique" } }]);
});

test("bobotnya memakai yang paling hati-hati dari dua angka", () => {
  // Resistances add more and more, and stop adding at the cap. A lower roll must not count for too much.
  const separuh = (s: TradeStat): TradeStat => ({ ...s, half: { modId: `${s.modId}/2`, roll: 1, amount: s.amount / 2 } });
  const stats = [separuh(stat("cold", 40)), separuh(stat("fire", 40)), separuh(stat("life", 40))];
  const r = jadi(ring({ stats }), lama(), { ...BIASA, stats: { cold: 12, "cold/2": 3, fire: 8, "fire/2": 8, life: 4, "life/2": 0 } });
  assert.deepEqual(r.wanted.map((w) => w.gain), [12, 8, 4]);
  assert.deepEqual(r.query.stats[0].filters.map((f: any) => f.value.weight), [0.15, 0.2, 0.001]);
});

test("paling banyak dua belas stat, yang paling berpengaruh", () => {
  const stats = Array.from({ length: 15 }, (_, i) => stat(`s${i}`, 10));
  const r = jadi(ring({ stats }), lama(), { ...BIASA, stats: Object.fromEntries(stats.map((s, i) => [s.modId, i + 1])) });
  assert.deepEqual([r.wanted.length, r.wanted[0].gain, r.wanted[11].gain], [12, 15, 4]);
});

test("syarat: perhiasan hanya level, armour juga atribut", () => {
  assert.deepEqual(jadi(ring()).query.filters.req_filters.filters, { lvl: { max: 18 } });
  assert.deepEqual(jadi(ring({ category: "armour.chest", hasNeeds: true })).query.filters.req_filters.filters, { lvl: { max: 18 }, str: { max: 33 }, dex: { max: 48 }, int: { max: 36 } });
});

// Attack weapons: the value is a line through what each kind of weapon damage adds.
const senjata = (tambah: { fisik: number; elemen: number }, ubah: Partial<TradeOptions> = {}, tanpaFisik = ""): TradeSearch => {
  const stats = [stat("pct", 100, "100% increased Physical Damage"), stat("fisik", 10, "Adds 8 to 12 Physical Damage"), stat("api", 20, "Adds 16 to 24 Fire Damage"), stat("es", 20, "Adds 16 to 24 Cold Damage"), stat("cepat", 20, "20% increased Attack Speed", "Suffix"), stat("life", 39)];
  const slot = ring({ slot: "Weapon 1", category: "weapon.warstaff", hasNeeds: true, weapon: { physical: 50, elemental: 5.25 }, stats });
  const langkah = planTrade(slot, lama(), INFO, { ...PILIHAN, ...ubah });
  let next = langkah.next();
  while (!next.done) next = langkah.next(next.value.map(({ target, change }): TrialResult => {
    if (target.startsWith("worn:")) return nilai(0);
    const punya = (id: string) => (change.add ?? []).some((m) => m.modId === id);
    const cepat = punya("cepat") ? 1.2 : 1; // also for the elemental damage that a base has of its own
    const weapon = {
      physical: (20 + (punya("fisik") ? 10 : 0)) * (punya("pct") ? 2 : 1) * cepat,
      elemental: ((target.includes("Dusk") ? 5 : 0) + (punya("api") ? 20 : 0) + (punya("es") ? 20 : 0)) * cepat,
    };
    return { ...nilai(-50 + weapon.physical * (tanpaFisik && target.includes(tanpaFisik) ? 0 : tambah.fisik) + weapon.elemental * tambah.elemen - (target.includes("Dusk") ? 5 : 0)), weapon };
  }));
  return next.value;
};
const saringan = (r: TradeSearch) => ("query" in r ? (r.query.filters.equipment_filters as object) : r.reason);

test("senjata serangan: jenis DPS yang paling menaikkan nilai, bukan jumlah berbobot", () => {
  // The value has to go from -55 on the worst base to +5. The site counts physical damage at 20% quality.
  const fisik = senjata({ fisik: 1, elemen: 0.4 });
  assert.deepEqual(saringan(fisik), { filters: { pdps: { min: 72 } } });
  assert.ok("query" in fisik);
  assert.deepEqual([fisik.weapon, fisik.wanted, fisik.query.stats], [{ kind: "physical", least: 72, now: 50 }, [], []]);
  const elemen = senjata({ fisik: 1, elemen: 1.5 });
  assert.deepEqual(saringan(elemen), { filters: { edps: { min: 40 } } });
  const sama = senjata({ fisik: 1, elemen: 0.9 });
  assert.deepEqual([saringan(sama), "weapon" in sama && sama.weapon], [{ filters: { dps: { min: 72 } } }, { kind: "total", least: 72, now: 55.3 }]);
  assert.deepEqual(saringan(senjata({ fisik: 1, elemen: 0.4 }, { target: 3 })), { filters: { pdps: { min: 69.6 } } });
});

test("senjata yang sudah sangat bagus, atau yang tidak bisa menaikkan nilai", () => {
  assert.match(String(saringan(senjata({ fisik: 0.5, elemen: 0.2 }))), /sudah sangat bagus/); // 120 needed, 60 possible
  assert.match(String(saringan(senjata({ fisik: 0, elemen: 0 }))), /sudah sangat bagus/);
  // One odd base with which the skill does not use this damage: the others still count.
  assert.deepEqual(saringan(senjata({ fisik: 1, elemen: 0.4 }, {}, "Dusk")), { filters: { pdps: { min: 66 } } });
  assert.equal(jadi(ring({ category: "weapon.wand" })).query.filters.equipment_filters, undefined);
});

const strKurang = (n: number): Unmet => ({ what: "Str", needs: 25, has: 25 - n, item: "Support Gems" });
test("atribut yang hilang bersama gear lama jadi syarat wajib", () => {
  const mesin: Mesin = { ...BIASA, bases: { "Two-Stone Ring": { score: 1.1, unmet: [strKurang(3)] }, "Dusk Ring": { score: -1.7, unmet: [strKurang(5)] } } };
  const r = rencana(ring(), lama(), mesin) as TradePlan & { query: any };
  // The site adds up all lines of an item, also those of its base, so the base that lacks the most counts.
  assert.deepEqual(r.required, ["Strength minimal +5, karena support gem-mu memakai Strength dari Ring Lama"]);
  assert.deepEqual(r.query.stats.at(-1), { type: "and", filters: [{ id: "pseudo.str", value: { min: 5 } }] });
  assert.match(tidak(ring({ totals: {} }), lama(), mesin), /Strength minimal \+5.*tidak bisa muncul/);
  // One base gives enough Strength of its own: others still have to.
  const cukup = { ...BIASA, bases: { "Two-Stone Ring": 1.1, "Dusk Ring": { score: -1.7, unmet: [strKurang(4)] } } };
  assert.match(jadi(ring(), lama(), cukup).required.join(), /Strength minimal \+4/);
});

test("resistance yang sudah penuh berkat gear lama harus tetap penuh", () => {
  const mesin: Mesin = { ...BIASA, bases: { "Two-Stone Ring": { score: 1.1, fire: [75, 61] }, "Dusk Ring": { score: -1.7, fire: [80, 57.5] } } };
  const r = jadi(ring(), lama(), mesin);
  assert.deepEqual(r.required, ["Fire Resistance minimal +18%, karena Ring Lama yang menjaganya di batas 75%"]);
  assert.deepEqual(r.query.stats.at(-1), { type: "and", filters: [{ id: "pseudo.fire", value: { min: 18 } }] });
  // Not full before, or still full after.
  for (const fire of [[74, 40], [90, 75]]) assert.deepEqual(jadi(ring(), lama(), { ...BIASA, bases: { "Two-Stone Ring": { score: 1, fire }, "Dusk Ring": 1 } }).required, []);
  // A slot that cannot have it: only a warning.
  const tanpa = jadi(ring({ totals: {} }), lama(), mesin);
  assert.deepEqual([tanpa.required, tanpa.warnings], [[], ["Tanpa Ring Lama, Fire Resistance-mu turun ke bawah batas 75%, dan gear di slot ini tidak bisa menggantinya"]]);
});

test("boots dengan Movement Speed", () => {
  const boots = ring({ slot: "Boots", category: "armour.boots", movementSpeed: "explicit.stat_speed" });
  const r = jadi(boots, lama(), BIASA, { needsSpeed: true });
  assert.deepEqual([r.query.stats.at(-1), r.required], [{ type: "and", filters: [{ id: "explicit.stat_speed", value: { min: 10 } }] }, ["Movement Speed minimal 10%"]]);
  assert.equal(jadi(boots).query.stats.length, 1);
  assert.equal(jadi(ring(), lama(), BIASA, { needsSpeed: true }).query.stats.length, 1); // a ring cannot have it
});

test("peringatan tentang gear yang diganti", () => {
  assert.match(jadi(ring(), lama({ rarity: "UNIQUE" })).warnings.join(), /^Ring Lama itu unique.*Baca efeknya dulu/);
  assert.match(jadi(ring(), lama({ unread: ["Kentut Naga"] })).warnings.join(), /PoB belum membaca sebagian efek Ring Lama: Kentut Naga/);
  const mods = [{ text: "+9 to maximum Life", side: "Prefix" as const, group: "a", isFixed: false }, { text: "1.5 Life Regeneration per second", side: "Suffix" as const, group: "b", isFixed: false }];
  assert.deepEqual(jadi(ring(), lama({ mods }), { ...BIASA, hilang: [4, 0] }).warnings, ["Tidak masuk nilai di Ring Lama: 1.5 Life Regeneration per second"]);
  assert.deepEqual(jadi(ring(), null).worn, null);
});

test("tidak ada pencarian kalau hasilnya pasti kosong", () => {
  const bagus = { bases: { "Two-Stone Ring": -20, "Dusk Ring": -25 }, stats: BIASA.stats };
  assert.equal(tidak(ring(), lama(), bagus), "Hampir tidak ada gabungan stat yang mencapai +5% di slot ini, jadi gear-mu sudah sangat bagus. Coba target yang lebih rendah atau slot lain.");
  // Three prefixes at most: 3 x 8 from -20 is not enough, with two suffixes it is.
  const stats = [1, 2, 3, 4, 5].map((n) => stat(`p${n}`, 1)); const suffix = [1, 2].map((n) => stat(`s${n}`, 1, "+1 to x", "Suffix"));
  const mesin = { bases: { "Two-Stone Ring": -20, "Dusk Ring": -20 }, stats: Object.fromEntries([...stats, ...suffix].map((s) => [s.modId, 8])) };
  assert.match(tidak(ring({ stats }), lama(), mesin), /sudah sangat bagus/);
  assert.ok(jadi(ring({ stats: [...stats, ...suffix] }), lama(), mesin));
  const berat = (base: string) => ({ score: 1, unmet: [{ what: "Str" as const, needs: 60, has: 33, item: base }] });
  assert.match(tidak(ring(), lama(), { bases: { "Two-Stone Ring": berat("Two-Stone Ring"), "Dusk Ring": { error: "x" } } }), /belum ada item dasar/i);
  assert.match(tidak(ring({ bases: [] })), /belum ada item dasar/i);
  assert.equal(tidak(ring(), null, bagus), "Hampir tidak ada gabungan stat yang mencapai +5% di slot ini. Coba target yang lebih rendah atau slot lain.");
});

test("item dasar yang tidak bisa dipakai tidak ikut menentukan batasnya", () => {
  const r = jadi(ring(), lama(), { ...BIASA, bases: { "Two-Stone Ring": 1.1, "Dusk Ring": { score: -9, unmet: [{ what: "Int", needs: 60, has: 36, item: "Dusk Ring" }] } } });
  assert.equal(r.query.stats[0].value.min, 3.9);
});

test("batas belanja hanya kalau ada", () => {
  const { query } = jadi(ring());
  assert.equal(buka(tradeUrl("X", query, null)).filters.trade_filters, undefined);
  const { trade_filters, ...lain } = buka(tradeUrl("X", query, { currency: "divine", amount: 2 })).filters;
  assert.deepEqual(lain, query.filters);
  assert.deepEqual(trade_filters, { filters: { price: { option: "divine", max: 2 } } });
});

test("tautannya memuat seluruh pencarian, dan hanya menuju situs trade", () => {
  const { query } = jadi(ring());
  const url = tradeUrl("Conquerors of Wraeclast", query, null);
  assert.ok(url.startsWith("https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast/"));
  assert.deepEqual(buka(url), query);
  for (const league of ["../../jahat", "a?b=c", "a#b", "a/b", "@x"]) {
    const alamat = new URL(tradeUrl(league, query, null));
    assert.deepEqual([alamat.origin, alamat.search, alamat.hash, alamat.pathname.split("/").length], ["https://www.pathofexile.com", "", "", 6], league);
  }
  assert.throws(() => tradeUrl("..", query, null));
  assert.throws(() => tradeUrl(" ", query, null));
});
