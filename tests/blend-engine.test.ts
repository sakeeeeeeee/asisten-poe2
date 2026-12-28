import assert from "node:assert/strict";
import { test } from "node:test";
import { type Blend, type BuildChange, type BuildInfo, type LevelUp, type Part, PARTS, type SkillChoice } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { denganMod, dukung, kuat, pakai, tambahSkill } from "./fixtures/builds.ts";
import { amulet, body, bow, charm, chaosWand, flask, helmDenganRune, jewel, quarterstaff, ringFire30, ringImpor } from "./fixtures/items.ts";

// A character with some parts of another build, calculated by PoB.

const { call, compare } = useEngine();
const load = (xml: string, skill?: SkillChoice, enemy?: "monster") => call<BuildInfo>("loadBuild", { xml, skill, enemy });
const ice: SkillChoice = { kind: "skill", name: "Ice Strike", nth: 1 };
const aku = dukung(kuat, "Ice Strike", "Rapid Attacks I");
type Campur = (Blend & { error?: undefined }) | { error: string };
async function campur(xml: string, mixes: Part[][], { skill = ice, enemy = "monster" as "monster" | undefined, punyaku = aku, skillku = ice } = {}): Promise<Campur[]> {
  await load(punyaku, skillku, enemy);
  return call<Campur[]>("blendBuilds", { xml, skill, mixes });
}
const ubah = (...changes: BuildChange[]) => call<string>("editBuild", { changes });
const sama = (hasil: Campur, info: BuildInfo, ehp: number, apa: string) => {
  assert.ok(!("error" in hasil) || hasil.error === undefined, `${apa}: ${JSON.stringify(hasil)}`);
  const { dps, ehp: dapat } = hasil as Blend;
  assert.ok(Math.abs((dps ?? 0) - (info.dps.value ?? 0)) <= 1e-6 * (info.dps.value ?? 0) + 1e-6, `${apa}: DPS ${dps} dan ${info.dps.value}`);
  assert.ok(Math.abs(dapat - ehp) <= 1e-6 * ehp + 1e-6, `${apa}: EHP ${dapat} dan ${ehp}`);
};
/** What PoB says about a build by itself. */
async function sendiri(xml: string, skill = ice, enemy: "monster" | undefined = "monster"): Promise<{ info: BuildInfo; ehp: number }> {
  const info = await load(xml, skill, enemy);
  const [satu] = await call<Campur[]>("blendBuilds", { xml, skill, mixes: [[]] });
  assert.ok("ehp" in satu);
  assert.equal(satu.dps, info.dps.value);
  return { info, ehp: satu.ehp };
}
/** Someone further: other gear, more passives with a jewel, other supports, a higher level, and a tick in the Config tab. */
async function orangLain(): Promise<string> {
  await load(aku);
  const { passives } = await call<LevelUp>("levelUp");
  const [jauh] = passives.toSorted((a, b) => b.points - a.points || a.id - b.id);
  const xml = await ubah(
    { level: 72 }, { take: jauh.id, attribute: "Dex" }, { wear: quarterstaff, place: "Weapon 1" }, { wear: helmDenganRune, place: "Helmet" }, { wear: body, place: "Body Armour" },
    { wear: ringFire30, place: "Ring 1" }, { wear: amulet, place: "Amulet" }, { wear: flask, place: "Life Flask" }, { wear: charm, place: "Charm" },
  );
  return tambahSkill(dukung(xml, "Ice Strike", "Concentrated Area"), "Tempest Bell").replace(/(<ConfigSet [^>]*>)/, '$1<Input name="conditionEnemyShocked" boolean="true"/>');
}

test("tanpa bagian dia tetap karakterku, dan dengan semua bagiannya persis dia", async () => {
  const dia = await orangLain();
  for (const enemy of ["monster", undefined] as const) {
    const [a, b] = [await sendiri(aku, ice, enemy), await sendiri(dia, ice, enemy)];
    assert.ok(b.info.dps.value !== a.info.dps.value && b.ehp !== a.ehp, "keduanya memang berbeda");
    const [kosong, semua] = await campur(dia, [[], [...PARTS]], { enemy });
    sama(kosong, a.info, a.ehp, `kosong, ${enemy}`);
    sama(semua, b.info, b.ehp, `semua, ${enemy}`);
  }
});

test("satu bagian sama dengan memasangnya sendiri", async () => {
  const dia = await orangLain();
  await load(aku);
  const dengan: [Part, string][] = [
    ["weapon", await ubah({ wear: quarterstaff, place: "Weapon 1" })], ["helmet", await ubah({ wear: helmDenganRune, place: "Helmet" })],
    ["rings", await ubah({ wear: ringFire30, place: "Ring 1" })], ["level", await ubah({ level: 72 })],
  ];
  const hasil = await campur(dia, dengan.map(([part]) => [part]));
  for (const [i, [part, xml]] of dengan.entries()) {
    const { info, ehp } = await sendiri(xml);
    sama(hasil[i], info, ehp, part);
  }
  const [gems, config] = await campur(dia, [["gems"], ["config"]]);
  const { info } = await sendiri(aku);
  assert.ok((gems as Blend).dps !== info.dps.value && (config as Blend).dps! > info.dps.value!, JSON.stringify([gems, config, info.dps]));
});

test("yang terbuka tetap karakter pemain, juga setelah campuran yang gagal", async () => {
  await load(aku, ice);
  const nilai = await compare(ringFire30);
  await call("blendBuilds", { xml: await orangLain().then(async (xml) => (await load(aku, ice), xml)), skill: ice, mixes: [["weapon"], ["tree"]] });
  assert.deepEqual(await compare(ringFire30), nilai);
  await assert.rejects(call("blendBuilds", { xml: "<PathOfBuilding2><rusak></PathOfBuilding2>", skill: ice, mixes: [[]] }));
  assert.deepEqual(await compare(ringFire30), nilai);
});

test("skill lain, weapon yang tidak cocok, dan skill yang dibawa item", async () => {
  // A bow does nothing for Ice Strike.
  const pemanah = await load(aku).then(() => ubah({ wear: bow, place: "Weapon 1" }));
  const [busur] = await campur(pemanah, [["weapon"]]);
  assert.ok(!("error" in busur) && !(busur as Blend).dps, JSON.stringify(busur));
  // The skill of the other build comes with the gems, or with the item that gives it.
  const spark: SkillChoice = { kind: "skill", name: "Spark", nth: 1 };
  const dia = tambahSkill(aku, "Spark");
  const [gem, tanpa] = await campur(dia, [["gems"], ["weapon"]], { skill: spark });
  const { info, ehp } = await sendiri(dia, spark);
  assert.equal(info.mainSkill, "Spark");
  sama(gem, info, ehp, "Spark");
  sama(tanpa, (await sendiri(aku)).info, (await sendiri(aku)).ehp, "tetap Ice Strike");
  const penyihir = pakai(aku, "Weapon 1", chaosWand(5));
  const infoWand = await load(penyihir);
  const milikWand = infoWand.skills.find(({ name }) => name === "Chaos Bolt");
  if (milikWand) {
    const skill: SkillChoice = { kind: "skill", name: milikWand.name, nth: milikWand.nth };
    const [keduanya] = await campur(penyihir, [["weapon", "gems"]], { skill });
    const wand = await sendiri(penyihir, skill);
    sama(keduanya, wand.info, wand.ehp, "Chaos Bolt dari wand");
  }
});

test("jewel di passive tree ikut dengan pohonnya", async () => {
  await load(aku);
  const pohon = await call<{ nodes: { id: number; kind: string }[]; taken: { id: number }[] }>("passiveTree");
  const { passives } = await call<{ passives: { id: number; kind: string; points: number }[] }>("findPassives", { query: "jewel socket" });
  const soket = passives.find(({ kind }) => kind === "Socket") ?? null;
  assert.ok(soket, `tidak ada soket di antara ${pohon.nodes.length} passive`);
  const xml = await ubah({ take: soket.id, attribute: "Dex" }).then(async (xml) => (await load(xml), ubah({ wear: jewel, place: "Jewel Socket 1" })));
  const { info, ehp } = await sendiri(xml);
  const [hasil, tanpa] = await campur(xml, [["tree"], ["rings", "helmet", "weapon"]]);
  sama(hasil, info, ehp, "pohon dengan jewel");
  const { info: semula, ehp: awal } = await sendiri(aku);
  sama(tanpa, semula, awal, "tanpa pohonnya");
});

test("build tinjauan menyebut level yang dibutuhkan itemnya", async () => {
  await load(aku);
  const { items } = await call<{ items: { slot: string; level: number }[] }>("inspectBuild", { xml: denganMod(pakai(aku, "Ring 2", ringImpor), "+1 to maximum Life") });
  assert.ok(items.length > 5 && items.every(({ level }) => Number.isInteger(level) && level >= 0));
  assert.ok(items.some(({ level }) => level > 0));
});
