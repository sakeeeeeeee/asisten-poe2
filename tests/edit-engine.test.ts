import assert from "node:assert/strict";
import { test } from "node:test";
import type { BuildChange, BuildInfo, LevelUp, LevelUpNumbers, LevelUpTrial, Stats } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { denganMod, dukung, kuat, pakai, reference, tambahSkill } from "./fixtures/builds.ts";
import { bow, charm, flask, helmDenganRune, jewel, mace, ringFire30, shield } from "./fixtures/items.ts";

// Changes that the player made in the game, brought into the build without PoB's window.

const { call, load, compare, wear } = useEngine();
const ubah = (...changes: BuildChange[]) => call<string>("editBuild", { changes });
const daftar = () => call<LevelUp>("levelUp");
const coba = async (trial: LevelUpTrial) => {
  const [r] = await call<(LevelUpNumbers | { error: string })[]>("tryLevelUp", { trials: [trial] });
  assert.ok("after" in r, JSON.stringify(r));
  return r.after;
};
function sama(kini: Stats, harap: Stats, apa: string) {
  for (const [nama, nilai] of Object.entries(harap)) if (nama !== "FullDPS") assert.ok(Math.abs(kini[nama as "Life"] - nilai) <= Math.abs(nilai) * 1e-6 + 1e-6, `${apa}, ${nama}: ${kini[nama as "Life"]} dan ${nilai}`);
}
const lengkap = dukung(kuat, "Ice Strike", "Rapid Attacks I");

test("beberapa passive dikembalikan lalu dipindah, dan yang masih menopang passive lain ditolak", async () => {
  await load(lengkap);
  const { passives } = await daftar();
  const jauh = passives.find((p) => p.points >= 3)!;
  const xml = await ubah({ take: jauh.id, attribute: "Dex" });
  const ada = await load(xml);
  const awal = new Set((await load(lengkap)).passives);
  const jalur = ada.passives.filter((id) => !awal.has(id));
  assert.equal(jalur.length, jauh.points);
  await load(xml);
  // PoB gives back what is only connected through it as well, and nobody asked for that.
  const tengah = jalur.filter((id) => id !== jauh.id);
  await assert.rejects(ubah({ refundAll: tengah }), /goes with it|cannot be given back/);
  await assert.rejects(ubah({ refundAll: [] }), /no passives/);
  await assert.rejects(ubah({ refundAll: [jauh.id, jauh.id] }), /cannot be given back/);
  const lain = passives.find((p) => p.points === 1 && !p.hasAttributes && !jalur.includes(p.id))!;
  const pindah = await load(await ubah({ refundAll: [jauh.id] }, { takeAll: [lain.id] }));
  assert.deepEqual(new Set(pindah.passives), new Set([...awal, ...tengah, lain.id]));
});

test("naik level", async () => {
  const semula = await load(lengkap);
  const xml = await ubah({ level: 61 });
  const baru = await load(xml);
  assert.deepEqual([semula.level, baru.level], [60, 61]);
  sama(baru.stats, (await load(lengkap.replace('level="60"', 'level="61"'))).stats, "level 61");
  assert.ok(baru.stats.Life > semula.stats.Life);
  assert.deepEqual(baru.mismatches, []);
});

test("act menentukan hukuman resist, dan PoB menebaknya dari jumlah passive", async () => {
  const semula = await load(lengkap);
  assert.equal(semula.act, 7); // the end of the game, because the file does not say it
  const dua = await load(await ubah({ act: 2 }));
  assert.deepEqual([dua.act, dua.stats.FireResist - semula.stats.FireResist, dua.stats.ChaosResist - semula.stats.ChaosResist], [2, 50, 0]);
  assert.equal(dua.actGuess, semula.actGuess);
  assert.ok(semula.actGuess >= 1 && semula.actGuess <= 7);
  assert.equal((await load(await ubah({ act: 7 }))).stats.FireResist, semula.stats.FireResist);
});

test("passive yang diambil dan dikembalikan: sama dengan janjinya", async () => {
  const semula = await load(lengkap);
  const { passives } = await daftar();
  const p = passives.find((x) => !x.hasAttributes && x.points === 1)!;
  const janji = await coba({ passive: p.id });
  const xml = await ubah({ take: p.id });
  const baru = await load(xml);
  sama(baru.stats, janji, p.name);
  assert.equal(baru.passivePoints, semula.passivePoints + 1);
  sama((await load(await ubah({ refund: p.id }))).stats, semula.stats, "dikembalikan");
});

test("passive dengan Attribute di jalurnya: atribut yang dipilih yang masuk", async () => {
  await load(lengkap);
  const p = (await daftar()).passives.find((x) => x.hasAttributes)!;
  const banyak = p.path.filter((name) => /Attribute|^(Strength|Dexterity|Intelligence)$/.test(name)).length;
  assert.ok(banyak >= 1, JSON.stringify(p.path));
  await assert.rejects(ubah({ take: p.id }), { code: "bad_change" });
  const hasil: Record<string, BuildInfo> = {};
  for (const attribute of ["Str", "Dex", "Int"] as const) {
    await load(lengkap);
    hasil[attribute] = await load(await ubah({ take: p.id, attribute }));
  }
  assert.equal(hasil.Str.attributes.Str - hasil.Dex.attributes.Str, 5 * banyak);
  assert.equal(hasil.Dex.attributes.Dex - hasil.Int.attributes.Dex, 5 * banyak);
  assert.equal(hasil.Int.attributes.Int - hasil.Str.attributes.Int, 5 * banyak);
});

test("gear yang dipakai: sama dengan memakainya di PoB, dan yang lama hilang dari berkasnya", async () => {
  const banyakItem = (xml: string) => xml.match(/<Item\b/g)!.length;
  for (const [item, slot] of [[ringFire30, "Ring 1"], [ringFire30, "Ring 2"], [helmDenganRune, "Helmet"]] as const) {
    await load(lengkap);
    const janji = (await compare(item)).slots.find((s) => s.slot === slot)!;
    const xml = await ubah({ wear: item, place: slot });
    sama((await load(xml)).stats, janji.after, slot);
    sama((await load(await wear(lengkap, slot, item))).stats, janji.after, `${slot} di PoB`);
    assert.equal(banyakItem(xml), banyakItem(await (await load(lengkap), ubah({ level: 60 }))), "item lama ikut tersimpan");
  }
});

test("senjata dua tangan melepas shield, dan slot bisa dikosongkan", async () => {
  const xml = pakai(pakai(lengkap, "Weapon 1", mace), "Weapon 2", shield);
  await load(xml);
  const gear = async (x: string) => (await load(x)).gear.map((g) => g.slot);
  assert.ok((await gear(xml)).includes("Weapon 2"));
  await load(xml);
  assert.ok(!(await gear(await ubah({ wear: bow, place: "Weapon 1" }))).includes("Weapon 2"));
  await load(xml);
  assert.ok(!(await gear(await ubah({ takeOff: "Weapon 2" }))).includes("Weapon 2"));
});

test("jewel, flask, dan charm masuk ke tempatnya", async () => {
  await load(lengkap);
  const { xml } = await call<{ xml: string }>("allocateSocket");
  await load(xml);
  const janji = (await compare(jewel)).slots[0];
  assert.equal(janji.slot, "Jewel Socket 1");
  sama((await load(await ubah({ wear: jewel, place: "Jewel Socket 1" }))).stats, janji.after, "jewel");
  await load(lengkap);
  const { flask: sebelum } = await compare(flask);
  const jenis = `${sebelum!.kind} Flask`;
  await load(await ubah({ wear: flask, place: jenis }));
  assert.equal((await compare(flask)).flask!.now!.name, sebelum!.then.name);
  const belt = denganMod(lengkap, "+1 Charm Slot");
  await load(belt);
  if ((await compare(charm)).charm!.limit > 0) {
    await load(await ubah({ wear: charm, place: "Charm" }));
    assert.equal((await compare(charm)).charm!.worn.length, 1);
  }
});

test("support dan level gem: sama dengan janjinya", async () => {
  await load(lengkap);
  const { skill } = await daftar();
  const baru = skill!.supports.find((s) => s.name === "Elemental Armament I")!;
  const lama = skill!.gems.find((g) => g.name === "Rapid Attacks I")!.index;
  for (const [perubahan, trial] of [
    [{ addSupport: baru.id }, { add: baru.id }], [{ addSupport: baru.id, removeSupport: lama }, { add: baru.id, remove: lama }],
    [{ removeSupport: lama }, { remove: lama }], [{ gemLevel: 14 }, { gemLevel: 14 }],
  ] as [BuildChange, LevelUpTrial][]) {
    await load(lengkap);
    const janji = await coba(trial);
    const info = await load(await ubah(perubahan));
    sama(info.stats, janji, JSON.stringify(perubahan));
    if (perubahan.addSupport) assert.ok(info.gems.includes("Elemental Armament I"));
  }
});

test("perubahannya untuk skill yang dipilih pemain, dan pilihan di berkasnya tetap", async () => {
  const dua = tambahSkill(lengkap, "Spark");
  await call("loadBuild", { xml: dua, skill: { kind: "skill", name: "Spark", nth: 1 } });
  const xml = await ubah({ gemLevel: 10 });
  const info = await load(xml);
  assert.equal(info.mainSkill, "Ice Strike");
  assert.match(xml, /level="10"[^>]*nameSpec="Spark"|nameSpec="Spark"[^>]*level="10"/);
});

test("beberapa sekaligus, atau tidak sama sekali", async () => {
  const semula = await load(lengkap);
  const { passives } = await daftar();
  const p = passives.find((x) => !x.hasAttributes)!;
  const baru = await load(await ubah({ level: 62 }, { take: p.id }, { wear: ringFire30, place: "Ring 1" }));
  assert.deepEqual([baru.level, baru.passivePoints], [62, semula.passivePoints + p.points]);
  await load(lengkap);
  for (const salah of [
    { level: 0 }, { level: 101 }, { level: 2.5 }, { act: 0 }, { act: 8 }, { take: 1 }, { refund: p.id }, { wear: ringFire30, place: "Helmet" }, { wear: ringFire30, place: "Kaki" },
    { takeOff: "Kaki" }, { addSupport: "x" }, { removeSupport: 99 }, { removeSupport: 1 }, { gemLevel: 21 }, {},
  ] as BuildChange[]) {
    await assert.rejects(ubah({ level: 63 }, salah), { code: "bad_change" }, JSON.stringify(salah));
  }
  sama((await compare(ringFire30)).slots[0].before, semula.stats, "build tidak berubah");
  await assert.rejects(ubah({ wear: "bukan item", place: "Ring 1" }), { code: "not_an_item" });
});

test("build contoh yang disimpan PoB sendiri tetap utuh setelah diubah bolak-balik", async () => {
  const semula = await load(reference);
  const xml = await ubah({ level: 61 });
  await load(xml);
  const kembali = await load(await ubah({ level: 60 }));
  sama(kembali.stats, semula.stats, "bolak-balik");
  assert.deepEqual([kembali.gear, kembali.gems, kembali.skills, kembali.className], [semula.gear, semula.gems, semula.skills, semula.className]);
});
