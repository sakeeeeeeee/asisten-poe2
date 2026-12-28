import assert from "node:assert/strict";
import { test } from "node:test";
import { type FilterWishes, writeFilter } from "../app/core/loot-filter.ts";
import type { FilterGear } from "../app/core/types.ts";

// Reads the filter back like the game does, by the rules at https://www.pathofexile.com/item-filter/about (29 Dec 2026).

type Barang = {
  Class: string; BaseType: string; Rarity?: "Normal" | "Magic" | "Rare" | "Unique"; GemLevel?: number; BaseArmour?: number; BaseEvasion?: number; BaseEnergyShield?: number;
};
type Blok = { jenis: string; syarat: [string, string][]; gaya: Map<string, string[]> };

const WARNA = ["Red", "Green", "Blue", "Brown", "White", "Yellow", "Cyan", "Grey", "Orange", "Pink", "Purple"];
const BENTUK = ["Circle", "Diamond", "Hexagon", "Square", "Star", "Triangle", "Cross", "Moon", "Raindrop", "Kite", "Pentagon", "UpsideDownHouse"];
const antara = (min: number, max: number) => (value: string | undefined) => /^\d+$/.test(value ?? "") && Number(value) >= min && Number(value) <= max;
const warna = (args: string[]) => args.length >= 3 && args.length <= 4 && args.every(antara(0, 255));
const GAYA: Record<string, (args: string[]) => boolean> = {
  SetFontSize: ([size, ...rest]) => antara(1, 45)(size) && rest.length === 0,
  SetTextColor: warna, SetBorderColor: warna, SetBackgroundColor: warna,
  PlayAlertSound: ([id, volume]) => antara(1, 16)(id) && antara(0, 300)(volume),
  PlayEffect: ([colour, temp]) => WARNA.includes(colour) && (temp === undefined || temp === "Temp"),
  MinimapIcon: ([size, colour, shape]) => antara(0, 2)(size) && WARNA.includes(colour) && BENTUK.includes(shape),
};
/** The classes in a PoE2 filter that many players use, 29 Dec 2026. */
const KELAS = ["Body Armours", "Bows", "Crossbows", "Quarterstaves", "Staves", "Talismans", "Traps", "Two Hand Maces", "Two Hand Swords", "Boots", "Bucklers", "Crest Shields", "Daggers", "Foci", "Gloves",
  "Helmets", "One Hand Maces", "One Hand Swords", "Sceptres", "Spears", "Targes", "Tower Shields", "Wands", "Amulets", "Belts", "Quivers", "Rings", "Charms", "Life Flasks", "Mana Flasks", "Augment", "Jewels",
  "Skill Gems", "Support Gems", "Waystones", "Stackable Currency", "Omen"];
const SYARAT = ["Class", "BaseType", "Rarity", "GemLevel", "BaseArmour", "BaseEvasion", "BaseEnergyShield"];
const nama = (args: string) => [...args.matchAll(/"([^"]+)"/g)].map(([, name]) => name);

function baca(filter: string): Blok[] {
  assert.match(filter, /^[\x20-\x7e\r\n\t]*$/, "hanya ASCII");
  assert.doesNotMatch(filter.replaceAll("\r\n", ""), /[\r\n]/, "akhir baris Windows");
  const blok: Blok[] = [];
  for (const line of filter.split("\r\n")) {
    const text = line.replace(/#.*$/, "").trim();
    if (!text) continue;
    const [, kata, args] = /^(\S+)\s*(.*)$/.exec(text)!;
    if (kata === "Show" || kata === "Hide") blok.push({ jenis: kata, syarat: [], gaya: new Map() });
    else if (SYARAT.includes(kata)) {
      if (kata === "Class") for (const name of nama(args)) assert.ok(KELAS.includes(name), `kelas ${name}`);
      if (kata === "Class") assert.match(args, /^== "/);
      if (kata === "BaseType") assert.ok(nama(args).length > 0);
      if (kata === "Rarity") assert.ok(args.split(" ").every((r) => ["Normal", "Magic", "Rare", "Unique"].includes(r)), args);
      if (/^(Base(Armour|Evasion|Energy)|GemLevel)/.test(kata)) assert.match(args, /^(>=? )?\d+$/);
      blok.at(-1)!.syarat.push([kata, args]);
    } else {
      assert.ok(GAYA[kata]?.(args.split(" ")), `baris tidak dikenal: ${text}`);
      assert.ok(!blok.at(-1)!.gaya.has(kata), `${kata} dua kali`);
      blok.at(-1)!.gaya.set(kata, args.split(" "));
    }
  }
  return blok;
}
const cocok = (barang: Barang, [kata, args]: [string, string]): boolean => {
  if (kata === "Class") return nama(args).includes(barang.Class);
  if (kata === "BaseType") return nama(args).some((name) => (args.startsWith("==") ? barang.BaseType === name : barang.BaseType.includes(name)));
  if (kata === "Rarity") return args.split(" ").includes(barang.Rarity ?? "Normal");
  const [, operator = "", angka] = /^(>=?)? ?(\d+)$/.exec(args)!;
  const ada = (barang as any)[kata] ?? 0;
  return operator === ">=" ? ada >= +angka : operator === ">" ? ada > +angka : ada === +angka;
};
/** What the game does with the item: the first block that fits. null: as without a filter. */
const lihat = (blok: Blok[], barang: Barang) => blok.find(({ syarat }) => syarat.every((s) => cocok(barang, s))) ?? null;
const ukuran = (blok: Blok[], barang: Barang) => Number(lihat(blok, barang)?.gaya.get("SetFontSize")?.[0] ?? 32);

const gear: FilterGear = {
  level: 19,
  gear: [
    { className: "Quarterstaves", slots: ["Weapon 1"], hasDefences: false, kinds: [], better: ["Crescent Quarterstaff", "Crackling Quarterstaff"] },
    { className: "Boots", slots: ["Boots"], hasDefences: true, better: [], kinds: [
      { armour: false, evasion: true, energyShield: false, least: { stat: "BaseEvasion", value: 40 }, better: null },
      { armour: false, evasion: true, energyShield: true, least: { stat: "BaseEvasion", value: 15 }, better: 22 },
    ] },
    { className: "Rings", slots: ["Ring 1", "Ring 2"], hasDefences: false, kinds: [], better: [] },
    { className: "Belts", slots: ["Belt"], hasDefences: false, kinds: [], better: [] },
    { className: "Gloves", slots: ["Gloves"], hasDefences: true, kinds: [], better: [] },
  ],
  others: ["Bows", "Wands", "Two Hand Maces"],
  flasks: [{ className: "Life Flasks", better: ["Giant Life Flask"] }, { className: "Mana Flasks", better: [] }],
};
const wishes: FilterWishes = { slots: ["Ring 1", "Boots"], gem: { base: "Uncut Skill Gem", level: 6 }, title: "Monk level 19" };
const blok = baca(writeFilter(gear, wishes));

test("tidak ada yang disembunyikan, dan setiap baris menurut aturan resmi", () => {
  assert.ok(blok.length > 10);
  assert.ok(blok.every(({ jenis }) => jenis === "Show"));
  assert.match(writeFilter(gear, wishes), /^#.*Asisten PoE2/);
});

test("yang dicari paling menonjol, yang tidak cocok paling redup", () => {
  const cincin = { Class: "Rings", BaseType: "Iron Ring" };
  const sabuk = { Class: "Belts", BaseType: "Rawhide Belt" };
  const busur = { Class: "Bows", BaseType: "Shortbow" };
  const dicari = ukuran(blok, { ...cincin, Rarity: "Rare" });
  const berguna = ukuran(blok, { ...sabuk, Rarity: "Rare" });
  assert.ok(dicari > berguna && berguna > 32, `${dicari} ${berguna}`);
  assert.ok(lihat(blok, { ...cincin, Rarity: "Rare" })!.gaya.has("PlayAlertSound"));
  assert.ok(ukuran(blok, { ...cincin, Rarity: "Magic" }) >= 32);
  for (const Rarity of ["Normal", "Magic", "Rare"] as const) assert.ok(ukuran(blok, { ...busur, Rarity }) < 32, Rarity);
  assert.ok(ukuran(blok, { ...busur, Rarity: "Rare" }) > ukuran(blok, { ...busur, Rarity: "Normal" }));
  assert.ok(ukuran(blok, { ...busur, Rarity: "Unique" }) >= 40, "unique selalu menonjol");
});

test("armour dibedakan dari defence-nya", () => {
  const boots = (more: Partial<Barang>): Barang => ({ Class: "Boots", BaseType: "Apa Saja", Rarity: "Rare", ...more });
  const dicari = ukuran(blok, boots({ BaseEvasion: 58 }));
  assert.ok(dicari >= 42);
  assert.equal(ukuran(blok, boots({ BaseEvasion: 20, BaseEnergyShield: 9 })), dicari, "jenis campuran");
  assert.ok(ukuran(blok, boots({ BaseEvasion: 20 })) < 32, "base-nya terlalu tua");
  assert.ok(ukuran(blok, boots({ BaseArmour: 80 })) < 32, "tidak bisa dipakai");
  // A better base than the one in use, for crafting.
  assert.ok(ukuran(blok, boots({ Rarity: "Normal", BaseEvasion: 30, BaseEnergyShield: 9 })) > 32);
  assert.ok(ukuran(blok, boots({ Rarity: "Normal", BaseEvasion: 22, BaseEnergyShield: 9 })) < 32, "sama dengan yang dipakai");
});

test("base senjata dan flask yang lebih baik, gem, dan currency", () => {
  const tongkat = (BaseType: string, Rarity: Barang["Rarity"] = "Normal") => ukuran(blok, { Class: "Quarterstaves", BaseType, Rarity });
  assert.ok(tongkat("Crackling Quarterstaff") > 32);
  assert.ok(tongkat("Wrapped Quarterstaff") < 32);
  assert.ok(ukuran(blok, { Class: "Life Flasks", BaseType: "Giant Life Flask" }) > 32);
  assert.ok(ukuran(blok, { Class: "Mana Flasks", BaseType: "Lesser Mana Flask" }) <= 32);
  const gem = (BaseType: string, GemLevel: number) => ukuran(blok, { Class: "Skill Gems", BaseType, GemLevel });
  assert.ok(gem("Uncut Skill Gem", 6) > gem("Uncut Skill Gem", 3));
  assert.ok(gem("Uncut Support Gem", 1) > 32);
  const uang = (BaseType: string) => ukuran(blok, { Class: "Stackable Currency", BaseType });
  assert.ok(uang("Divine Orb") > uang("Orb of Transmutation"));
  assert.equal(uang("Greater Exalted Orb"), uang("Divine Orb"));
  assert.ok(uang("Essence of Flames") > 32 && uang("Apa Saja yang Baru") > 32);
  assert.ok(ukuran(blok, { Class: "Augment", BaseType: "Desert Rune" }) > 32);
  assert.equal(lihat(blok, { Class: "Waystones", BaseType: "Waystone" }), null, "yang tidak diatur tampil seperti biasa");
});

test("karakter tanpa senjata, flask, atau petunjuk tetap memberi filter yang sah", () => {
  const kosong = baca(writeFilter({ level: 1, gear: [], others: [], flasks: [] }, { slots: [], gem: null, title: "Witch level 1" }));
  assert.ok(kosong.length >= 5);
  for (const { syarat } of [...kosong, ...blok]) assert.ok(syarat.length > 0, "blok tanpa syarat cocok dengan semuanya");
  // A name with other letters stays out of the file.
  baca(writeFilter(gear, { ...wishes, title: "Bücher \"é\" #1\nHide" }));
});

test("armour yang tidak satu jenis pun bisa dipakai tidak ditonjolkan, juga kalau slotnya dicari", () => {
  for (const isi of [blok, baca(writeFilter(gear, { ...wishes, slots: ["Gloves"] }))])
    for (const Rarity of ["Magic", "Rare"] as const) assert.ok(ukuran(isi, { Class: "Gloves", BaseType: "Apa Saja", Rarity, BaseArmour: 90 }) < 32, Rarity);
});
