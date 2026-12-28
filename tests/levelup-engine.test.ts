import assert from "node:assert/strict";
import { test } from "node:test";
import type { LevelUp, LevelUpNumbers, LevelUpTrial } from "../app/core/types.ts";
import { useEngine } from "./compare-helpers.ts";
import { dukung, gantiSkill, kuat, reference, ubahSkill } from "./fixtures/builds.ts";

// What the engine knows about passives and support gems that come next.

const { call, load } = useEngine();
const daftar = () => call<LevelUp>("levelUp");
const coba = (...trials: LevelUpTrial[]) => call<(LevelUpNumbers | { error: string })[]>("tryLevelUp", { trials });

/** A build that has already gone some way into the tree: the example build has only just started. */
async function berpohon(): Promise<string> {
  let xml = kuat;
  for (let i = 0; i < 3; i++) {
    await load(xml);
    const { passives } = await daftar();
    xml = await call<string>("allocate", { id: passives.toSorted((a, b) => b.points - a.points || a.id - b.id)[0].id });
  }
  return xml;
}

test("passive yang dekat: jaraknya, jalurnya, dan efeknya", async () => {
  await load(await berpohon());
  const { passives } = await daftar();
  assert.ok(passives.length > 10, String(passives.length));
  for (const p of passives) {
    assert.ok(p.points >= 1 && p.points <= 5 && p.path.length === p.points, JSON.stringify(p));
    assert.ok(p.kind === "Notable" || p.points === 1, p.name);
    assert.equal(p.path.at(-1), p.name); // from the tree to the passive
    assert.ok(p.stats.length > 0 && p.stats.every((line) => !/^[a-z]/.test(line)), JSON.stringify(p.stats));
    assert.ok(p.uncounted.every((line) => p.stats.includes(line)));
  }
  assert.equal(new Set(passives.map((p) => p.id)).size, passives.length);
  assert.ok(!passives.some((p) => p.name === "Uhtred's Boon"), "hadiah quest tidak memakai poin");
});

test("angka passive sama dengan mengambilnya di PoB", async () => {
  const xml = await berpohon();
  const { stats } = await load(xml);
  const { passives } = await daftar();
  // PoB fills in Strength for the passives that let the player choose an attribute; the app counts nothing there.
  const pilihan = [1, 2, 3, 4, 5].flatMap((n) => passives.filter((p) => p.points === n && !p.hasAttributes).slice(0, 2));
  assert.ok(pilihan.length >= 4, String(pilihan.length));
  const hasil = await coba(...pilihan.map((p) => ({ passive: p.id })));
  for (const [i, p] of pilihan.entries()) {
    const r = hasil[i];
    assert.ok("after" in r, JSON.stringify(r));
    assert.deepEqual({ ...r.before, FullDPS: 0 }, { ...stats, FullDPS: 0 });
    await load(xml);
    const sesudah = await load(await call<string>("allocate", { id: p.id }));
    for (const [nama, nilai] of Object.entries(sesudah.stats)) if (nama !== "FullDPS") assert.ok(Math.abs(r.after[nama as "Life"] - nilai) <= Math.abs(nilai) * 1e-6 + 1e-6, `${p.name}, ${nama}: ${r.after[nama as "Life"]} dan ${nilai}`);
  }
  await load(xml);
  assert.deepEqual((await daftar()).passives.length, passives.length, "build tidak berubah");
});

test("support gem yang cocok, dan angkanya sama dengan memasangnya di PoB", async () => {
  await load(kuat);
  const { skill } = await daftar();
  assert.equal(skill!.name, "Ice Strike");
  const cocok = skill!.supports;
  assert.ok(cocok.length > 50, String(cocok.length));
  assert.ok(cocok.every((s) => s.tier >= 1 && s.tier <= 5 && s.name && s.text));
  const pilih = cocok.find((s) => s.name === "Rapid Attacks I" || s.name === "Elemental Armament I")!;
  const [r] = await coba({ add: pilih.id });
  assert.ok("after" in r, JSON.stringify(r));
  const sesudah = await load(dukung(kuat, "Ice Strike", pilih.name));
  assert.ok(Math.abs(r.after.CombinedDPS / sesudah.stats.CombinedDPS - 1) < 1e-6, `${r.after.CombinedDPS} dan ${sesudah.stats.CombinedDPS}`);
  assert.ok(r.mana!.after > 0);
});

test("melepas dan mengganti support", async () => {
  await load(dukung(kuat, "Ice Strike", "Rapid Attacks I"));
  const { skill } = await daftar();
  const { index } = skill!.gems.find((g) => g.name === "Rapid Attacks I")!;
  assert.ok(!skill!.supports.some((s) => s.name === "Rapid Attacks I"), "yang sudah terpasang tidak ditawarkan");
  const [lepas, tetap] = await coba({ remove: index }, {});
  assert.ok("after" in lepas && "after" in tetap);
  const tanpa = await load(kuat);
  assert.ok(Math.abs(lepas.after.CombinedDPS / tanpa.stats.CombinedDPS - 1) < 1e-6);
  assert.deepEqual({ ...tetap.after, FullDPS: 0 }, { ...tetap.before, FullDPS: 0 });
  const semula = await load(dukung(kuat, "Ice Strike", "Rapid Attacks I"));
  assert.deepEqual({ ...lepas.before, FullDPS: 0 }, { ...semula.stats, FullDPS: 0 });
});

const iceStrike = (level: number, karakter = 60) => ubahSkill(kuat, "Ice Strike", (group) => group.replace('level="13"', `level="${level}"`)).replace('level="60"', `level="${karakter}"`);

test("level skill gem utama: yang sudah bisa dipakai, dan yang berikutnya", async () => {
  const gem = async (xml: string) => (await load(xml), (await daftar()).skill!.gem);
  assert.deepEqual(await gem(iceStrike(13)), { name: "Ice Strike", isSpirit: false, level: 13, levels: [14], next: { level: 15, needs: 64 } });
  // At the level of the owner's Monk.
  const rendah = await gem(iceStrike(3, 18));
  assert.deepEqual([rendah!.levels, rendah!.next], [[4, 5, 6], { level: 7, needs: 22 }]);
  const penuh = await gem(iceStrike(20, 95));
  assert.deepEqual([penuh!.levels, penuh!.next], [[], null]); // An Uncut Skill Gem goes up to 20.
  assert.equal((await gem(gantiSkill(kuat, "Herald of Ice")))!.isSpirit, true);
});

test("skill dari senjata tidak punya gem untuk dinaikkan", async () => {
  await call("loadBuild", { xml: kuat, skill: { kind: "skill", name: "Quarterstaff Strike", nth: 1 } });
  const { skill } = await daftar();
  assert.deepEqual([skill!.name, skill!.gem], ["Quarterstaff Strike", null]);
  assert.ok("error" in (await coba({ gemLevel: 15 }))[0]);
});

test("angka level gem sama dengan menaikkannya di PoB", async () => {
  const semula = await load(dukung(iceStrike(12), "Ice Strike", "Rapid Attacks I"));
  const hasil = await coba({ gemLevel: 13 }, { gemLevel: 14 }, {}, { gemLevel: 12 }, { gemLevel: 21 }, { gemLevel: 13.5 });
  assert.deepEqual(hasil.map((r) => "error" in r), [false, false, false, true, true, true]);
  for (const [i, level] of [13, 14].entries()) {
    const r = hasil[i];
    assert.ok("after" in r);
    const sesudah = await load(dukung(iceStrike(level), "Ice Strike", "Rapid Attacks I"));
    for (const [nama, nilai] of Object.entries(sesudah.stats)) if (nama !== "FullDPS") assert.ok(Math.abs(r.after[nama as "Life"] - nilai) <= Math.abs(nilai) * 1e-6 + 1e-6, `level ${level}, ${nama}: ${r.after[nama as "Life"]} dan ${nilai}`);
    assert.ok(r.after.CombinedDPS > r.before.CombinedDPS && r.mana!.after > r.mana!.before);
  }
  const tetap = hasil[2];
  assert.ok("after" in tetap);
  assert.deepEqual({ ...tetap.after, FullDPS: 0 }, { ...semula.stats, FullDPS: 0 }, "build tidak berubah");
});

test("yang tidak dikenal hanya menggagalkan percobaannya sendiri", async () => {
  await load(kuat);
  const { passives } = await daftar();
  const hasil = await coba({ passive: 1 }, { add: "x" }, { remove: 99 }, { passive: passives[0].id });
  assert.deepEqual(hasil.map((r) => "error" in r), [true, true, true, false]);
});

test("spell, dan skill dari build contoh", async () => {
  await load(gantiSkill(kuat, "Spark"));
  const { skill } = await daftar();
  assert.equal(skill!.name, "Spark");
  assert.ok(skill!.supports.length > 20 && !skill!.supports.some((s) => s.name === "Rapid Attacks I"));
  await load(reference);
  assert.ok((await daftar()).passives.length > 0);
});

test("melepas dan mengambil sekaligus: angkanya sama dengan build yang susunannya begitu", async () => {
  const xml = await berpohon();
  await load(xml);
  const { refunds, passives } = await daftar();
  const lepas = refunds.find(({ nodes }) => nodes.length === 1)!.nodes.map(({ id }) => id);
  await load(await call<string>("editBuild", { changes: [{ refundAll: lepas }] }));
  // One small passive next to what stays.
  const ambil = passives.filter((p) => p.points === 1 && !p.hasAttributes && !lepas.includes(p.id)).map(({ id }) => id);
  const kini = (await daftar()).passives.filter((p) => p.points === 1).map(({ id }) => id).filter((id) => ambil.includes(id));
  const efek = await coba(...kini.map((id) => ({ nodes: [id] })));
  const id = kini[efek.findIndex((r) => "after" in r && r.after.CombinedDPS !== r.before.CombinedDPS)];
  assert.ok(id, "ada yang mengubah DPS");
  const { stats } = await load(await call<string>("editBuild", { changes: [{ takeAll: [id] }] }));
  await load(xml);
  const [r, hanyaLepas, ...salah] = await coba({ nodes: [id], without: lepas }, { without: lepas }, { without: [id] }, { nodes: lepas }, { without: [] }, { without: [1] });
  assert.ok("after" in r && "after" in hanyaLepas, JSON.stringify([r, hanyaLepas]));
  for (const nama of ["Life", "CombinedDPS", "FireMaximumHitTaken"] as const) assert.ok(Math.abs(r.after[nama] - stats[nama]) <= Math.abs(stats[nama]) * 1e-6 + 1e-6, `${nama}: ${r.after[nama]} dan ${stats[nama]}`);
  assert.notDeepEqual(hanyaLepas.after, r.after);
  assert.ok(salah.every((s) => "error" in s), JSON.stringify(salah));
});

test("poin yang dikembalikan: angkanya sama dengan mengembalikannya di PoB", async () => {
  const xml = await berpohon();
  await load(xml);
  const { refunds } = await daftar();
  assert.ok(refunds.length >= 3 && refunds.every(({ nodes }) => nodes.length >= 1 && nodes.length <= 5), String(refunds.length));
  const pilihan = refunds.slice(0, 4);
  const hasil = await coba(...pilihan.map(({ id }) => ({ refund: id })));
  for (const [i, { id, nodes }] of pilihan.entries()) {
    const r = hasil[i];
    assert.ok("after" in r, JSON.stringify(r));
    const semula = await load(xml);
    const sesudah = await load(await call<string>("refund", { id }));
    assert.equal(semula.passivePoints - sesudah.passivePoints, nodes.length);
    for (const nama of ["Life", "CombinedDPS", "FireMaximumHitTaken"] as const)
      assert.ok(Math.abs(r.after[nama] - sesudah.stats[nama]) <= Math.abs(sesudah.stats[nama]) * 1e-6 + 1e-6, `${nodes[0].name}, ${nama}: ${r.after[nama]} dan ${sesudah.stats[nama]}`);
  }
});
