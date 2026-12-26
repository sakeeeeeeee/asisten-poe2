import assert from "node:assert/strict";
import { test } from "node:test";
import { useEngine } from "./compare-helpers.ts";
import { denganMod, gantiSkill, kuat, pakai, reference } from "./fixtures/builds.ts";
import {
  body, bow, bowAdvanced, charm, flask, greathammer, helmQuality10, helmQuality10DenganRune, helmSoketKosong, helmTanpaQuality, jewel,
  kalandrasTouch, mace, ringAdvanced, ringDenganBarisNgawur, ringFire30, shield,
} from "./fixtures/items.ts";

// What the engine says about an item besides its numbers: why it cannot be used, what comes off
// with it, and what is missing compared with the item that is worn.

const { load, compare, compareWith } = useEngine();

const RAVEN_VEIL = "Raven Veil, Oak Mask";
const STORM_PILLAR = "Storm Pillar, Barbarous Quarterstaff";

test("jenis dan rarity item dilaporkan", async () => {
  await load(kuat);
  const jenis = async (item: string) => (await compare(item)).itemType;
  assert.deepEqual([await jenis(ringFire30), await jenis(jewel), await jenis(flask), await jenis(charm)], ["Ring", "Jewel", "Flask", "Charm"]);
  assert.equal((await compare(ringFire30)).rarity, "RARE");
});

test("syarat yang kurang dilaporkan dengan angkanya", async () => {
  const [s] = (await compareWith(reference.replace('level="60"', 'level="18"'), body)).slots;
  const item = "Test Subject, Ascetic Garb";
  assert.deepEqual(s.unmet, [
    { what: "level", needs: 45, has: 18, item },
    { what: "Dex", needs: 41, has: 33, item },
    { what: "Int", needs: 41, has: 28, item },
  ]);
  assert.deepEqual((await compareWith(kuat, body)).slots[0].unmet, []);
});

/** Two runes in a body armour. The game writes only their sum, and what the item needs with them. */
const berRune = (level: string, jumlah: number) => `Item Class: Body Armours
Rarity: Rare
Test Subject
Bone Raiment
--------
Energy Shield: 79 (augmented)
${level}--------
Sockets: S S 
--------
Item Level: 21
--------
${jumlah}% increased Armour, Evasion and Energy Shield (rune)
Bonded: +40 to maximum Life (rune)
--------
+21 to maximum Life
`;

test("syarat level dengan dua rune: yang tertulis di item yang berlaku", async () => {
  await load(kuat.replace('level="60"', 'level="18"'));
  const butuh = async (text: string, options = {}) => (await compare(text, options)).slots[0].unmet.find((u) => u.what === "level")?.needs ?? null;
  // 32% is two Iron Runes (level 15), or a Lesser one and a Greater one (level 30).
  assert.equal(await butuh(berRune("--------\nRequires: Level 16, 28 Int\n", 32)), null);
  assert.equal(await butuh(berRune("--------\nRequires: Level 16, 28 Int\n", 32), { isMatched: true }), null);
  assert.equal(await butuh(berRune("--------\nRequires: Level 30, 28 Int\n", 32)), 30);
  // 36% is two Greater Iron Runes, or one of level 15 and a Perfect one.
  assert.equal(await butuh(berRune("--------\nRequires: Level 30, 28 Int\n", 36)), 30);
  // The numbers of the item stay the same, whatever runes they are.
  const es = async (text: string) => (await compare(text)).slots[0].after.EnergyShield;
  assert.equal(await es(berRune("--------\nRequires: Level 16, 28 Int\n", 32)), await es(berRune("--------\nRequires: Level 30, 28 Int\n", 32)));
  // Without that line, for example in a text that somebody typed, there is only the guess of PoB.
  assert.equal(await butuh(berRune("", 28)), null);
});

test("gear lain yang jadi tidak memenuhi syarat ikut dilaporkan", async () => {
  // Frost Band, in Ring 2, gives 17 of the 38 Intelligence. The body armour needs 41, so it was
  // already short of it, and this ring is not to blame for that.
  const { slots } = await compareWith(denganMod(reference, "+10 to Intelligence"), ringFire30);
  assert.deepEqual(slots.find((s) => s.slot === "Ring 1")!.unmet, []);
  assert.deepEqual(slots.find((s) => s.slot === "Ring 2")!.unmet, [
    { what: "Int", needs: 27, has: 21, item: STORM_PILLAR },
    { what: "Int", needs: 36, has: 21, item: RAVEN_VEIL },
  ]);
});

test("syarat atribut yang diabaikan karakter tidak dilaporkan", async () => {
  const bebas = denganMod(reference, "Ignore Attribute Requirements");
  assert.deepEqual((await compareWith(bebas, body)).slots[0].unmet, []);
});

test("senjata yang tidak cocok dengan skill", async () => {
  const [s] = (await compareWith(kuat, bow)).slots;
  assert.match(s.skillBlocked!, /not usable/);
  assert.equal(s.dps.after.value, 0);
  assert.equal((await compare(ringFire30)).slots[0].skillBlocked, null);
});

test("item yang ikut lepas disebut", async () => {
  const maceShield = pakai(pakai(gantiSkill(kuat, "Boneshatter"), "Weapon 1", mace), "Weapon 2", shield);
  assert.deepEqual((await compareWith(maceShield, greathammer)).slots[0].alsoRemoves, ["Test Subject, Splintered Tower Shield"]);
  assert.deepEqual((await compare(ringFire30)).slots.map((s) => s.alsoRemoves), [[], []]);
});

test("weapon set yang dipakai skill utama disebut", async () => {
  const duaSet = pakai(pakai(gantiSkill(kuat, "Boneshatter"), "Weapon 1", mace), "Weapon 1 Swap", mace);
  assert.deepEqual((await compareWith(duaSet, bow)).slots[0].weaponSet, { before: 1, after: 2 });
  assert.deepEqual((await compare(ringFire30)).slots[0].weaponSet, { before: 1, after: 1 });
});

test("efek item lama yang tidak terbaca dilaporkan", async () => {
  const { unread, slots } = await compareWith(pakai(kuat, "Ring 1", ringDenganBarisNgawur), ringFire30);
  assert.deepEqual(unread, []);
  assert.deepEqual(slots.map((s) => [s.slot, s.unreadOld]), [["Ring 1", ["Grants a Tiny Hat to nearby Goats"]], ["Ring 2", []]]);
});

test("DPS dan batas resist ikut di setiap slot", async () => {
  const { dps, resistCaps } = await load(kuat);
  const [s] = (await compare(ringFire30 + "+2% to maximum Fire Resistance\n")).slots;
  assert.deepEqual(s.dps.before, dps);
  assert.equal(s.dps.after.value, s.after.CombinedDPS);
  assert.deepEqual(s.resistCaps, { before: resistCaps, after: { ...resistCaps, Fire: 77 } });

  const minion = await load(gantiSkill(kuat, "Skeletal Sniper"));
  assert.deepEqual((await compare(ringFire30)).slots[0].dps.before, minion.dps);
});

test("matchWorn menyamakan quality dan rune, dan hanya kalau diminta", async () => {
  const lama = pakai(kuat, "Helmet", helmQuality10DenganRune);
  const [biasa] = (await compareWith(lama, helmSoketKosong)).slots;
  const [setara] = (await compare(helmSoketKosong, { matchWorn: true })).slots;
  assert.equal(biasa.added, null);
  assert.deepEqual(setara.added, { quality: 10, runes: ["Desert Rune"] });
  assert.equal(setara.after.FireResist - biasa.after.FireResist, 14);
  // As good as the same helmet that has both.
  assert.deepEqual(setara.after, setara.before);
});

test("matchWorn tidak menambah soket dan tidak mengubah yang sudah setara", async () => {
  const lama = pakai(kuat, "Helmet", helmQuality10DenganRune);
  const [tanpaSoket] = (await compareWith(lama, helmTanpaQuality, { matchWorn: true })).slots;
  assert.deepEqual(tanpaSoket.added, { quality: 10, runes: [] });
  assert.deepEqual(tanpaSoket.after, (await compare(helmQuality10)).slots[0].after);

  assert.equal((await compare(helmQuality10, { matchWorn: true })).slots[0].added, null);
  assert.equal((await compare(ringFire30, { matchWorn: true })).slots[0].added, null);
  // Corrupted items can no longer be changed.
  assert.equal((await compare(`${helmSoketKosong}--------\nCorrupted\n`, { matchWorn: true })).slots[0].added, null);
});

test("Kalandra's Touch meniru ring di tangan lain", async () => {
  const { unread, slots } = await compareWith(kuat, kalandrasTouch);
  assert.deepEqual(unread, []);
  // Ember Loop has 25% fire and 24% lightning resistance, Frost Band 26% cold and 22% fire.
  const selisih = (slot: string) => {
    const { before, after } = slots.find((s) => s.slot === slot)!;
    return [after.FireResist - before.FireResist, after.ColdResist - before.ColdResist, after.LightningResist - before.LightningResist];
  };
  assert.deepEqual([selisih("Ring 1"), selisih("Ring 2")], [[-3, 26, -24], [3, -26, 24]]);
});

test("efek yang tidak terbaca ditulis dengan angka item itu, bukan rentangnya", async () => {
  await load(kuat);
  assert.deepEqual((await compare(bowAdvanced)).unread, ["Projectile Attacks have 26% chance to Chain"]);
});

test("teks Advanced Mod Descriptions sama hasilnya", async () => {
  await load(kuat);
  assert.deepEqual(await compare(ringAdvanced), await compare(ringFire30));
});
