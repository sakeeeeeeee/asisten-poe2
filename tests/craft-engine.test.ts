import assert from "node:assert/strict";
import { test } from "node:test";
import type { BaseTarget, Change, CraftTarget, EssenceMod, PoolEntry, TrialNumbers, TrialResult } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { denganMod, gantiSkill, kuat, pakai, reference } from "./fixtures/builds.ts";
import {
  body, helmQuality10DenganRune, kalandrasTouch, helmSoketKosong, helmTanpaQuality, ringAdvanced, ringFire30, ringImpor,
} from "./fixtures/items.ts";

// What the engine can say about changing an item: where it has room, what could appear there, and
// what the character would be like then.

const { call, load, compare } = useEngine();

const RING = "worn:Ring 2";
const denganRing = pakai(kuat, "Ring 2", ringImpor);

const targets = (shelf: { id: string; text: string }[] = []) => call<CraftTarget[]>("craftTargets", { shelf });
const pool = (target: string) => call<PoolEntry[]>("craftPool", { target });
const cari = (list: CraftTarget[], id: string) => list.find((t) => t.id === id)!;
const coba = async (target: string, change: Change, exact = false): Promise<TrialNumbers> => {
  const [r] = await call<TrialResult[]>("tryCrafts", { trials: [{ target, change }], exact });
  assert.ok(!("error" in r), JSON.stringify(r));
  return r;
};
/** The numbers that the app shows, without rounding noise. Without Full DPS, which the fast calculator
 * leaves out when it does not count. */
const angka = ({ after }: { after: object }) =>
  Object.fromEntries(Object.entries(after).filter(([k]) => k !== "FullDPS").map(([k, v]) => [k, Number((v as number).toPrecision(9))]));

/** The ring as the text of an item, without what PoB keeps for crafting. */
const teksRing = (ubah: (lines: string[]) => string[] = (l) => l) =>
  ubah(ringImpor.trim().split("\n").filter((l) => !/^(Crafted|Prefix|Suffix):/.test(l))).join("\n");

test("tempat kosong dibaca dari build impor dan dari teks advanced", async () => {
  await load(denganRing);
  const t = await targets([{ id: "a", text: ringAdvanced }, { id: "b", text: ringFire30 }, { id: "c", text: "bukan item" }]);
  const ring = cari(t, RING);
  assert.deepEqual([ring.open, ring.rarity, ring.isLocked, ring.sockets], [{ Prefix: 1, Suffix: 1 }, "RARE", false, []]);
  assert.deepEqual(ring.mods.map((m) => [m.side, m.group]), [
    ["Prefix", "LightningDamage"], ["Prefix", "IncreasedMana"], ["Suffix", "FireResistance"], ["Suffix", "LifeRegeneration"],
  ]);
  assert.match(ring.mods[2].text, /^\+7% to Fire Resistance$/);
  assert.deepEqual(cari(t, "shelf:a:Ring 1").open, { Prefix: 3, Suffix: 2 });
  assert.equal(cari(t, "shelf:b:Ring 2").open, null); // plain text: no guessing
  assert.deepEqual(t.filter((x) => x.id.startsWith("shelf:")).map((x) => x.id), ["shelf:a:Ring 1", "shelf:a:Ring 2", "shelf:b:Ring 1", "shelf:b:Ring 2"]);
  assert.deepEqual(t.filter((x) => x.id.startsWith("worn:")).map((x) => x.slot), ["Weapon 1", "Helmet", "Body Armour", "Ring 1", "Ring 2", "Belt"]);
});

test("item normal, magic, dan yang terkunci", async () => {
  await load(denganRing);
  const magic = ringAdvanced.replace("Rarity: Rare\nCinder Coil\nIron Ring", "Rarity: Magic\nIron Ring of the Furnace");
  const normal = "Item Class: Rings\nRarity: Normal\nIron Ring\n--------\nItem Level: 41\n--------\nAdds 1 to 4 Physical Damage to Attacks (implicit)\n";
  const t = await targets([{ id: "m", text: magic }, { id: "n", text: normal }, { id: "k", text: `${ringAdvanced}--------\nCorrupted\n` }]);
  const [m, n, k] = ["m", "n", "k"].map((id) => cari(t, `shelf:${id}:Ring 1`));
  assert.deepEqual([m.rarity, m.open, m.mods.length, m.hasRanges], ["MAGIC", { Prefix: 3, Suffix: 2 }, 1, true]);
  assert.deepEqual([n.rarity, n.open, n.mods.length], ["NORMAL", { Prefix: 3, Suffix: 3 }, 0]);
  assert.equal(k.isLocked, true);
  assert.equal(n.hasRanges, false);
  // A unique ring: its modifiers cannot be exchanged, and whether they can be rolled is only known with ranges.
  const unique = (await targets([{ id: "u", text: kalandrasTouch }])).find((x) => x.id === "shelf:u:Ring 1")!;
  assert.deepEqual([unique.rarity, unique.open, unique.mods], ["UNIQUE", { Prefix: 0, Suffix: 0 }, []]);
});

test("stat yang mungkin: sisinya kosong, item level cukup, kelompoknya belum ada", async () => {
  await load(denganRing);
  const p = await pool(RING);
  const kelompok = p.map((e) => e.group);
  assert.ok(kelompok.includes("Strength") && kelompok.includes("IncreasedLife"));
  assert.equal(new Set(kelompok).size, kelompok.length);
  for (const ada of ["FireResistance", "IncreasedMana", "LifeRegeneration", "LightningDamage"]) assert.ok(!kelompok.includes(ada), ada);
  // Strength2, up to +12, needs item level 11, and this ring has 8.
  const strength = p.find((e) => e.group === "Strength")!;
  assert.deepEqual([strength.side, strength.low.text, strength.high.text], ["Suffix", "+5 to Strength", "+8 to Strength"]);
  assert.ok(p.length > 10);
});

test("hasil percobaan sama dengan menempel item jadinya", async () => {
  await load(denganRing);
  const life = (await pool(RING)).find((e) => e.group === "IncreasedLife")!;
  const kasus: [string, Change, (lines: string[]) => string[]][] = [
    ["tidak diubah", {}, (l) => l],
    ["ditulis ulang oleh PoB, tanpa perubahan", { remove: [] }, (l) => l],
    ["tambah", { add: [{ modId: life.high.modId, roll: 1 }] }, (l) => [...l, life.high.text]],
    ["hapus", { remove: [2] }, (l) => l.filter((x) => !x.includes("Fire Resistance"))],
    ["hapus lalu tambah", { remove: [0], add: [{ modId: life.low.modId, roll: 0 }] }, (l) => [...l.filter((x) => !x.includes("Lightning")), life.low.text]],
  ];
  for (const [nama, change, ubah] of kasus) {
    const jadi = (await compare(teksRing(ubah))).slots.find((s) => s.slot === "Ring 2")!;
    assert.deepEqual(angka(await coba(RING, change)), angka(jadi), `cepat, ${nama}`);
    assert.deepEqual(angka(await coba(RING, change, true)), angka(jadi), `pasti, ${nama}`);
  }
});

test("semua angka ke batas bawah dan atas", async () => {
  await load(denganRing);
  const fire = async (roll: 0 | 1) => { const r = await coba(RING, { reroll: roll }); return r.after.FireResist - r.before.FireResist; };
  assert.deepEqual([await fire(0), await fire(1)], [-1, 3]); // 7 of (6-10)
});

test("item magic jadi rare dan tetap punya efek lamanya", async () => {
  const magic = ringImpor.replace("Rarity: RARE\nMind Whorl\nIron Ring", "Rarity: MAGIC\nBuzzing Iron Ring of the Salamander")
    .replace(/^Prefix: \{range:0.5\}IncreasedMana1\nPrefix: None\n/m, "").replace(/^Suffix: \{range:0.5\}LifeRegeneration1\nSuffix: None\n/m, "")
    .replace(/^.*(maximum Mana|Life Regeneration).*\n/gm, "");
  await load(pakai(kuat, "Ring 2", magic));
  const ring = cari(await targets(), RING);
  assert.deepEqual([ring.rarity, ring.open], ["MAGIC", { Prefix: 2, Suffix: 2 }]);
  assert.deepEqual(angka(await coba(RING, { toRare: true })), angka({ after: (await coba(RING, {})).before }));
  const essence = (await call<Record<string, EssenceMod>>("craftEssences", { target: RING }))["Lesser Essence of the Body"];
  assert.deepEqual([essence.side, essence.low, essence.high], ["Prefix", "+20 to maximum Life", "+29 to maximum Life"]);
  const r = await coba(RING, { toRare: true, add: [{ modId: essence.modId, roll: 0 }] });
  assert.ok(r.after.Life > r.before.Life);
  assert.deepEqual(angka(await coba(RING, { toRare: true, add: [{ modId: essence.modId, roll: 0 }] }, true)), angka(r));
});

test("essence dikenali untuk senjata dan shield dengan nama jenis yang lain", async () => {
  await load(kuat); // wears a quarterstaff, which the list of essences calls a warstaff
  await targets([{ id: "h", text: helmTanpaQuality }]);
  const essences = async (target: string) => call<Record<string, EssenceMod>>("craftEssences", { target });
  assert.match((await essences("worn:Weapon 1"))["Lesser Essence of Abrasion"].high, /^Adds \d+ to \d+ Physical Damage$/);
  assert.equal((await essences("shelf:h:Helmet"))["Lesser Essence of the Body"].high, "+39 to maximum Life");
});

test("rune: soket kosong diisi, soket terisi diganti", async () => {
  await load(pakai(kuat, "Helmet", helmQuality10DenganRune));
  assert.deepEqual(cari(await targets(), "worn:Helmet").sockets, ["Desert Rune"]);
  const runes = await call<string[]>("craftRunes", { target: "worn:Helmet" });
  assert.ok(runes.includes("Lesser Glacial Rune") && !runes.includes("None"));
  const ganti = await coba("worn:Helmet", { rune: { socket: 0, name: "Lesser Glacial Rune" } });
  assert.deepEqual([ganti.after.FireResist - ganti.before.FireResist, ganti.after.ColdResist - ganti.before.ColdResist], [-14, 10]);
  assert.deepEqual(angka(await coba("worn:Helmet", { rune: { socket: 0, name: "Lesser Glacial Rune" } }, true)), angka(ganti));

  await load(pakai(kuat, "Helmet", helmSoketKosong));
  assert.deepEqual(cari(await targets(), "worn:Helmet").sockets, [null]);
  const isi = await coba("worn:Helmet", { rune: { socket: 0, name: "Desert Rune" } });
  assert.equal(isi.after.FireResist - isi.before.FireResist, 14);
});

test("rune yang jatahnya sudah terpakai di gear lain tidak ditawarkan", async () => {
  // PoB writes the runes of an item like this. Guatelitzi's Thesis and Kurgal's Gaze share one place for each character.
  const helm = (rune: string) => `Rarity: RARE\nTest Helm\nOak Mask\nSockets: S\nRune: ${rune}\nImplicits: 0\n+41 to maximum Life\n`;
  const armour = "Rarity: RARE\nTest Body\nAscetic Garb\nSockets: S S\nRune: None\nRune: None\nImplicits: 0\n+41 to maximum Life\n";
  const runes = async (rune: string, target: string) => {
    await load(pakai(pakai(kuat, "Helmet", helm(rune)), "Body Armour", armour));
    await targets([{ id: "h", text: helmSoketKosong }]);
    return call<string[]>("craftRunes", { target });
  };
  assert.ok((await runes("None", "worn:Body Armour")).includes("Citaqualotl's Thesis"));
  const terpakai = await runes("Kurgal's Gaze", "worn:Body Armour");
  assert.deepEqual([terpakai.includes("Citaqualotl's Thesis"), terpakai.includes("Desert Rune")], [false, true]);
  // The helmet on the shelf comes in the place of the one with that rune.
  assert.ok((await runes("Kurgal's Gaze", "shelf:h:Helmet")).includes("Kurgal's Gaze"));
});

test("rune yang butuh level di atas karakter dilaporkan", async () => {
  await load(pakai(kuat.replace('level="60"', 'level="48"'), "Helmet", helmSoketKosong));
  for (const exact of [false, true]) {
    assert.deepEqual((await coba("worn:Helmet", { rune: { socket: 0, name: "Desert Rune" } }, exact)).unmet, []);
    const [level] = (await coba("worn:Helmet", { rune: { socket: 0, name: "Perfect Body Rune" } }, exact)).unmet;
    assert.deepEqual([level.what, level.needs, level.has], ["level", 50, 48]);
  }
});

test("soket bisa dicoba kosong, dan baris yang tidak dibaca PoB disebut", async () => {
  await load(pakai(kuat, "Helmet", helmQuality10DenganRune));
  const helm = cari(await targets([{ id: "r", text: ringFire30.replace("+30%", "Kentut Naga\n+30%") }]), "worn:Helmet");
  assert.deepEqual(helm.unread, []);
  const kosong = await coba("worn:Helmet", { rune: { socket: 0, name: "None" } });
  assert.equal(kosong.after.FireResist - kosong.before.FireResist, -14);
  assert.deepEqual(cari(await targets([{ id: "r", text: ringFire30.replace("+30%", "Kentut Naga\n+30%") }]), "shelf:r:Ring 1").unread, ["Kentut Naga"]);
});

test("item di Rak dicoba di tempat gear yang dipakai", async () => {
  await load(denganRing);
  await targets([{ id: "a", text: ringAdvanced }]);
  const biasa = (await compare(ringAdvanced)).slots.find((s) => s.slot === "Ring 2")!;
  assert.deepEqual(angka(await coba("shelf:a:Ring 2", {})), angka(biasa));
});

test("syarat yang belum terpenuhi ikut dilaporkan", async () => {
  await load(reference.replace('level="60"', 'level="18"'));
  await targets([{ id: "b", text: body }]);
  for (const exact of [false, true])
    assert.deepEqual((await coba("shelf:b:Body Armour", {}, exact)).unmet.map((u) => u.what), ["level", "Dex", "Int"]);
});

test("satu percobaan yang gagal tidak menggagalkan yang lain", async () => {
  await load(denganRing);
  await targets();
  const r = await call<TrialResult[]>("tryCrafts", { trials: [
    { target: RING, change: { add: [{ modId: "TidakAda1", roll: 1 }] } }, { target: "worn:Topi", change: {} }, { target: RING, change: {} },
  ] });
  assert.deepEqual(r.map((x) => "error" in x), [true, true, false]);
});

test("40 percobaan di bawah 1,5 detik, dan build tidak berubah", async () => {
  await load(denganRing);
  const awal = await call<string>("save");
  await targets();
  const mods = (await pool(RING)).flatMap((e) => [e.low, e.high]).slice(0, 40);
  const t = performance.now();
  await call("tryCrafts", { trials: mods.map(({ modId }) => ({ target: RING, change: { add: [{ modId, roll: 1 }] } })) });
  assert.ok(performance.now() - t < 1500, `${performance.now() - t} ms`);
  await coba(RING, { remove: [0] }, true);
  assert.equal(await call("save"), awal);
});

test("max hit tak terbatas dan DPS kosong", async () => {
  await load(denganMod(gantiSkill(denganRing, "Herald of Ice"), "Chaos Inoculation"));
  await targets();
  for (const exact of [false, true]) {
    const r = await coba(RING, { remove: [2] }, exact);
    assert.deepEqual([r.after.ChaosMaximumHitTaken, r.dps.before.value, r.dps.after.value], [1e308, null, null]);
  }
});

test("Full DPS dan minion", async () => {
  await load(gantiSkill(denganRing, "Skeletal Sniper"));
  await targets();
  const minion = await coba(RING, {});
  assert.equal(minion.dps.after.kind, "minion");
  assert.equal(minion.dps.after.value, minion.dps.before.value);
  await call("loadBuild", { xml: denganRing, skill: { kind: "full" } });
  await targets();
  const [cepat, pasti] = [await coba(RING, { remove: [0] }), await coba(RING, { remove: [0] }, true)];
  assert.equal(cepat.dps.after.kind, "full");
  assert.ok(Math.abs(cepat.dps.after.value! / pasti.dps.after.value! - 1) < 1e-6);
  assert.ok(cepat.dps.after.value! < cepat.dps.before.value!);
});

test("dasar yang ditawarkan bisa dipakai karakter, dan sesuai slotnya", async () => {
  await load(denganRing); // level 60 with a quarterstaff
  const bases = await call<BaseTarget[]>("craftBases");
  const slots = [...new Set(bases.map((b) => b.slot))].sort();
  assert.deepEqual(slots, ["Amulet", "Belt", "Body Armour", "Boots", "Gloves", "Helmet", "Ring 1", "Ring 2", "Weapon 1"]);
  assert.ok(bases.length > 30 && bases.length < 300, String(bases.length));
  assert.equal(bases.filter((b) => /^Runeforged/.test(b.base)).length, 0);
  const r = await call<TrialResult[]>("tryCrafts", { trials: bases.map((b) => ({ target: b.id, change: {} })) });
  for (const [i, result] of r.entries()) {
    assert.ok(!("error" in result), `${bases[i].base}: ${JSON.stringify(result)}`);
    assert.deepEqual(result.unmet.filter((u) => u.what === "level"), [], bases[i].base);
  }
  // Ice Strike needs a quarterstaff, so no other weapon is offered.
  const staves = bases.filter((b) => b.slot === "Weapon 1");
  assert.ok(staves.length > 2);
  for (const b of staves) assert.match(b.base, /staff|Quarterstaff|Pole|Stake/i);
  // The numbers are those of the item without modifiers.
  const ring = bases.find((b) => b.slot === "Ring 2" && b.base === "Iron Ring")!;
  const polos = (await compare("Rarity: NORMAL\nIron Ring\nImplicits: 1\nAdds 1 to 4 Physical Damage to Attacks\n")).slots.find((s) => s.slot === "Ring 2")!;
  assert.deepEqual(angka(await coba(ring.id, {})), angka(polos));
  const p = await pool(ring.id);
  assert.ok(p.find((e) => e.group === "IncreasedLife") && p.some((e) => e.side === "Suffix"));
});

test("dasar untuk level rendah tidak melebihi level karakter", async () => {
  await load(reference.replace('level="60"', 'level="12"'));
  const bases = await call<BaseTarget[]>("craftBases");
  const r = await call<TrialResult[]>("tryCrafts", { trials: bases.filter((b) => b.slot === "Helmet").map((b) => ({ target: b.id, change: {} })) });
  assert.ok(r.length > 0 && r.every((x) => !("error" in x) && !x.unmet.some((u) => u.what === "level")));
});

test("tanpa build, dan target dari build sebelumnya, ditolak", async () => {
  await load(denganRing);
  await targets([{ id: "a", text: helmTanpaQuality }]);
  await load(kuat);
  const [r] = await call<TrialResult[]>("tryCrafts", { trials: [{ target: "shelf:a:Helmet", change: {} }] });
  assert.ok("error" in r);
});
