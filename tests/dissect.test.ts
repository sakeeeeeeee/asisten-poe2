import assert from "node:assert/strict";
import { test } from "node:test";
import { listParts, planMixes, weighParts } from "../app/core/dissect.ts";
import { type Blend, type BuildInfo, type BuildParts, type Dissection, type DissectPart, type Inspected, PARTS, type Part } from "../app/core/types.ts";

// Which parts make another build stronger, and how much of it each has. The numbers of the mixes are made up here.

const skill = (name: string, level: number, supports: string[] = [], maxLevel: number | null = 20) => ({ group: 1, name, level, maxLevel, isMain: true, supports: supports.map((name, i) => ({ index: i + 1, name })) });
const item = (slot: string, name: string, level = 1, ...lines: string[]) => ({ slot, label: slot, name, lines, level });
const passive = (id: number, name: string, isBig = false) => ({ id, name, isBig, set: 0 });
type Isi = { level?: number; act?: number; ascendancy?: string; mainSkill?: string | null } & Partial<Pick<Inspected, "items" | "passives" | "config">> & Partial<Pick<BuildParts, "skills">>;
function build({ level = 19, act = 2, ascendancy = "None", mainSkill = "Ice Strike", items = [], passives = [], config = [], skills = [skill("Ice Strike", 5)] }: Isi = {}): Inspected {
  const info = { level, act, className: "Monk", ascendClassName: ascendancy, mainSkill, dps: { kind: "skill", value: 1 }, skills: [] } as unknown as BuildInfo;
  return { info, parts: { ascendancy, ascendancies: [], slots: [], skills, quests: [], taken: [] }, items, passives, config, versions: 1, version: null };
}
const bagian = (now: Isi, then: Isi) => listParts(build(now), build(then));

test("hanya bagian yang berbeda, dengan isinya", () => {
  const sama: Isi = { items: [item("Ring 1", "Doom Loop", 1, "+30 Fire")], passives: [passive(1, "Akar")], config: ["x=1"] };
  assert.deepEqual(bagian(sama, sama), []);
  const parts = bagian(
    { ...sama, items: [item("Weapon 1", "Tongkat"), item("Ring 1", "Doom Loop", 1, "+30 Fire"), item("Helmet", "Topi")] },
    {
      level: 72, act: 7, ascendancy: "Invoker", config: ["x=1", "conditionEnemyShocked=true"], skills: [skill("Ice Strike", 18, ["Brutality", "Rage"])],
      items: [item("Weapon 1", "Hate Branch, Gelid Staff", 65), item("Ring 1", "Doom Loop", 1, "+30 Fire"), item("Helmet", "Topi", 1, "Quality: 20"), item("Jewel 7", "Batu", 40), item("Charm 1", "Jimat"), item("Flask 2", "Botol")],
      passives: [passive(1, "Akar"), passive(2, "Tenfold Attacks", true), passive(3, "Kecil")],
    },
  );
  assert.deepEqual(parts.map(({ id }) => id), ["weapon", "gems", "tree", "helmet", "flasks", "config", "level"]);
  const satu = (id: string) => parts.find((part) => part.id === id)!;
  assert.deepEqual([satu("weapon").mine, satu("weapon").theirs, satu("weapon").level], [["Tongkat"], ["Hate Branch (Gelid Staff)"], 65]);
  assert.deepEqual([satu("gems").mine, satu("gems").theirs], [["Ice Strike level 5"], ["Ice Strike level 18", "Brutality", "Rage"]]);
  assert.deepEqual([satu("tree").mine, satu("tree").theirs, satu("tree").level], [["1 poin"], ["3 poin, Invoker", "1 jewel", "Tenfold Attacks"], 40]);
  assert.deepEqual(satu("flasks").theirs, ["Jimat", "Botol"]);
  assert.deepEqual([satu("config").mine, satu("config").theirs], [["Sampai di Act 2"], ["Sampai di Endgame", "Enemy Shocked"]]);
  assert.deepEqual([satu("level").mine, satu("level").theirs], [["Level 19"], ["Level 72"]]);
});

test("skill utama yang lain: weapon dan gem menjadi satu bagian", () => {
  const parts = bagian({ items: [item("Weapon 1", "Tongkat")] }, { mainSkill: "Spark", skills: [skill("Spark", 9)], items: [item("Weapon 1", "Wand", 30)] });
  assert.deepEqual(parts.map(({ id, parts, theirs, level }) => [id, parts, theirs, level]), [["skill", ["gems", "weapon"], ["Spark level 9", "Wand"], 30]]);
  assert.deepEqual(planMixes(parts), [["gems", "weapon"], PARTS.filter((part) => part !== "gems" && part !== "weapon")]);
});

/** PoB in small: every part multiplies, and some pairs make each other stronger. */
function hitung(now: Isi, then: Isi, dia: Partial<Record<Part, number>>, { pasangan = 1, dasar = 100, mati }: { pasangan?: number; dasar?: number | null; mati?: Part } = {}): { parts: DissectPart[]; hasil: Dissection } {
  const parts = bagian(now, then);
  const campur = (mix: Part[]): Blend => {
    const kali = mix.reduce((all, part) => all * (dia[part] ?? 1), 1) * (mix.includes("weapon") && mix.includes("gems") ? pasangan : 1);
    const isMati = mati && mix.includes(mati) && mix.length < PARTS.length;
    return { dps: dasar === null ? null : isMati ? 0 : dasar * kali, ehp: 1000 * (dia.body && mix.includes("body") ? 2 : 1) };
  };
  return { parts, hasil: weighParts(parts, planMixes(parts).map(campur), build(now), build(then), { mine: campur([]), theirs: campur([...PARTS]) }) };
}
const DIA: Isi = { level: 72, items: [item("Weapon 1", "Gelid Staff", 65), item("Body Armour", "Jubah")], skills: [skill("Ice Strike", 18)] };
const dekat = (a: number | null | undefined, b: number, apa: string) => assert.ok(a != null && Math.abs(a - b) < 1e-9, `${apa}: ${a} dan ${b}`);

test("porsinya berjumlah seratus persen, dan sama kalau bagiannya berdiri sendiri", () => {
  const { hasil } = hitung({}, DIA, { weapon: 4, gems: 2, body: 1.0001, level: 1 });
  const satu = (id: string) => hasil.parts.find((part) => part.id === id)!;
  dekat(satu("weapon").dps?.times, 4, "weapon");
  dekat(satu("gems").dps?.share! * 2, satu("weapon").dps?.share!, "empat kali lipat adalah dua kali dari dua kali lipat");
  dekat(satu("weapon").dps?.alone, 400, "kalau hanya weapon-nya");
  dekat(hasil.rest.dps, 0, "tanpa sisa");
  dekat(satu("body").ehp?.share, 100, "ketahanan dari body armour");
  assert.deepEqual([hasil.mine, hasil.myLevel, hasil.skill], [{ dps: 100, ehp: 1000 }, 19, { mine: "Ice Strike", theirs: "Ice Strike" }]);
});

test("yang saling menguatkan dibagi dua, dan yang melemahkan dikatakan", () => {
  const { hasil } = hitung({}, DIA, { weapon: 2, gems: 2, level: 0.8 }, { pasangan: 1.5 });
  const satu = (id: string) => hasil.parts.find((part) => part.id === id)!;
  dekat(satu("weapon").dps?.times, 2 * Math.sqrt(1.5), "weapon mendapat separuh dari pasangannya");
  dekat(satu("weapon").dps?.alone, 200, "sendirian tidak mendapat apa-apa darinya");
  assert.ok(satu("level").dps!.share! > 0 && satu("level").dps!.times < 1);
  dekat(hasil.parts.reduce((sum, { dps }) => sum + (dps?.share ?? 0), 0), 100, "jumlahnya");
  dekat(hasil.rest.dps, 0, "pasangannya sudah terbagi");
});

test("dua build yang masing-masing unggul di bagian lain", () => {
  const { hasil } = hitung({}, DIA, { weapon: 0.5, gems: 2 });
  assert.deepEqual(hasil.parts.filter(({ dps }) => dps!.share! > 1).map(({ id, dps }) => [id, Math.round(dps!.times * 100) / 100, Math.round(dps!.share!)]), [["weapon", 0.5, 50], ["gems", 2, 50]]);
  assert.equal(hasil.mine.dps, hasil.theirs.dps);
});

test("yang tidak jalan sendirian memakai separuh yang lain, dan tanpa angka tidak ada porsi", () => {
  const { hasil } = hitung({}, DIA, { weapon: 4, gems: 2 }, { mati: "weapon" });
  const weapon = hasil.parts.find(({ id }) => id === "weapon")!;
  assert.equal(weapon.dps?.alone, 0, "skill-nya tidak jalan dengan weapon itu");
  const { hasil: kosong } = hitung({}, DIA, { weapon: 4 }, { dasar: null });
  assert.ok(kosong.parts.every(({ dps, ehp }) => dps === null && ehp !== null));
  assert.equal(kosong.rest.dps, null);
  const { hasil: serupa } = hitung({}, DIA, { weapon: 1.01 });
  assert.ok(serupa.parts.every(({ dps }) => dps!.share === null));
});

test("campuran yang gagal di PoB tidak menggagalkan yang lain", () => {
  const parts = bagian({}, DIA);
  const answers = planMixes(parts).map((_, i) => (i < 2 ? { error: "rusak" } : { dps: 150, ehp: 1000 }));
  const { parts: hasil } = weighParts(parts, answers, build(), build(DIA), { mine: { dps: 100, ehp: 1000 }, theirs: { dps: 300, ehp: 1000 } });
  assert.equal(hasil[0].dps, null);
  assert.ok(hasil[1].dps!.times > 1);
});
