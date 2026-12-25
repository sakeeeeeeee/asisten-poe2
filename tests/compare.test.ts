import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { type BuildInfo, type CompareResult, POB_DIR, PobEngine } from "./engine-client.ts";
import {
  dukung, gantiSkill, matikan, pakai, pilihSkill, reference, referensi, swapped, terpakai, ubahSkill,
} from "./fixtures/builds.ts";
import {
  amulet, belumBisaDipakai, bow, chaosWand, flask, greathammer, helmDenganRune, helmQuality10, helmSoketKosong,
  helmTanpaQuality, jewel, mace, purityOfFire, quarterstaff, quiver, ringBaseNgawur, ringDenganBarisNgawur,
  ringFire30, sceptre, shield, wand,
} from "./fixtures/items.ts";

let engine: PobEngine;

before(async () => {
  // The real bridge, with "wear" and "save" to do what a player does in PoB's own window.
  engine = await PobEngine.start(POB_DIR, fileURLToPath(new URL("fixtures/build-probe.lua", import.meta.url)));
});
after(() => engine?.stop());

const load = (xml: string) => engine.call<BuildInfo>("loadBuild", { xml });
const compare = (text: string) => engine.call<CompareResult>("compareItem", { text });
const slotNames = (r: CompareResult) => r.slots.map((s) => s.slot).sort();

/** The build file that PoB saves after putting the item on. */
async function wear(xml: string, slot: string, item: string): Promise<string> {
  await load(xml);
  return engine.call<string>("wear", { slot, text: item });
}

/** Compares the item and checks every slot against putting it on in PoB, saving, and loading that file. */
async function cocokkan(xml: string, item: string): Promise<CompareResult> {
  const { stats } = await load(xml);
  const r = await compare(item);
  for (const { slot, before, after } of r.slots) {
    assert.deepEqual(before, stats, `before, ${slot}`);
    assert.deepEqual(after, (await load(await wear(xml, slot, item))).stats, `after, ${slot}`);
  }
  return r;
}

test("tanpa build tidak ada yang dibandingkan", async () => {
  await assert.rejects(compare(ringFire30), { code: "no_build" });
  await load(reference);
  await compare(ringFire30);
  // A build that is refused must not leave the previous character behind.
  for (const xml of ["bukan build", reference.replace('treeVersion="1_0"', 'treeVersion="9_9"')]) {
    await assert.rejects(load(xml), { code: "bad_build" });
    await assert.rejects(compare(ringFire30), { code: "no_build" });
  }
});

test("angka acuan untuk tes pemain masih sama dengan mesin", async () => {
  // If this fails after an update of PoB, make reference.xml and reference.json again.
  assert.equal(referensi.pobVersion, (await engine.call<{ pobVersion: string }>("hello")).pobVersion);
  await load(reference);
  const { slots } = await compare(referensi.item);
  assert.deepEqual(Object.keys(referensi.after).sort(), slots.map((s) => s.slot).sort());
  for (const { slot, after } of slots) {
    const expected = referensi.after[slot];
    assert.deepEqual(Object.keys(expected).sort(), Object.keys(after).sort());
    for (const [stat, value] of Object.entries(after)) {
      const saved = expected[stat as keyof typeof expected];
      assert.ok(Math.abs(value - saved) <= 1e-9 * Math.abs(value), `${stat}, ${slot}: ${value}, saved ${saved}`);
    }
  }
});

test("ring dicoba di kedua slot", async () => {
  await load(reference);
  const r = await compare(ringFire30);
  assert.equal(r.itemName, "Cinder Coil, Iron Ring");
  assert.deepEqual(
    r.slots.map((s) => [s.slot, s.replaces]).sort(),
    [["Ring 1", "Ember Loop, Ruby Ring"], ["Ring 2", "Frost Band, Sapphire Ring"]],
  );
  assert.deepEqual(r.unread, []);
});

test("hasil sama dengan benar-benar memakai item", async () => {
  const { stats } = await load(reference);
  const s = (await compare(ringFire30)).slots.find((s) => s.slot === "Ring 1")!;
  assert.deepEqual(s.before, stats);
  // Ember Loop had 25% fire and 24% lightning resistance.
  assert.equal(s.after.FireResist - s.before.FireResist, 5);
  assert.equal(s.after.LightningResist - s.before.LightningResist, -24);
  // reference-ring-swapped.xml: the example build with Ring 1 replaced by make-fixture.lua
  assert.deepEqual(s.after, (await load(swapped)).stats);

  await cocokkan(reference, ringFire30);
  await cocokkan(reference, helmQuality10);
});

test("slot yang masih kosong", async () => {
  const r = await cocokkan(reference, amulet);
  assert.deepEqual(r.slots.map((s) => [s.slot, s.replaces]), [["Amulet", null]]);
  assert.ok(r.slots[0].after.Life > r.slots[0].before.Life);

  // Without a weapon this build has no DPS at all.
  const [senjata] = (await cocokkan(pakai(reference, "Weapon 1", null), quarterstaff)).slots;
  assert.equal(senjata.replaces, null);
  assert.equal(senjata.before.FullDPS, 0);
  assert.ok(senjata.after.FullDPS > 0);
});

test("quality dibiarkan apa adanya", async () => {
  await load(reference);
  const tanpa = await compare(helmTanpaQuality);
  const sepuluh = await compare(helmQuality10);
  assert.equal(tanpa.quality, 0);
  assert.equal(sepuluh.quality, 10);
  assert.ok(sepuluh.slots[0].after.EnergyShield > tanpa.slots[0].after.EnergyShield);
});

test("rune dari item lama tidak disalin", async () => {
  const [kosong] = (await cocokkan(pakai(reference, "Helmet", helmDenganRune), helmSoketKosong)).slots;
  assert.equal(kosong.after.FireResist - kosong.before.FireResist, -14);
  const [isi] = (await cocokkan(pakai(reference, "Helmet", helmSoketKosong), helmDenganRune)).slots;
  assert.equal(isi.after.FireResist - isi.before.FireResist, 14);
});

test("teks Windows sama hasilnya", async () => {
  await load(reference);
  assert.deepEqual(await compare(ringFire30.replaceAll("\n", "\r\n")), await compare(ringFire30));
});

test("stat yang tidak terbaca dilaporkan", async () => {
  await load(reference);
  const r = await compare(ringDenganBarisNgawur);
  assert.deepEqual(r.unread, ["Grants a Tiny Hat to nearby Goats"]);
  assert.deepEqual(r.slots, (await compare(ringFire30)).slots);
  // The part that PoB does understand does not count either, so the whole line is reported.
  const setengah = "+50 to maximum Life for nearby Goats";
  const s = await compare(ringFire30 + setengah);
  assert.deepEqual(s.unread, [setengah]);
  assert.deepEqual(s.slots, r.slots);
});

test("bukan item dan base tak dikenal", async () => {
  await load(reference);
  for (const text of ["halo dunia", "", "Item Class: Rings", "jual murah\nRuby Ring"])
    await assert.rejects(compare(text), { code: "not_an_item" }, JSON.stringify(text));
  await assert.rejects(compare(ringBaseNgawur), { code: "unknown_base", message: /Cinder Coil/ });
  await assert.rejects(engine.call("compareItem"), { code: "bad_request" });
  assert.equal((await compare(ringFire30)).slots.length, 2);
});

test("item di luar slot gear tidak punya slot", async () => {
  await load(reference);
  assert.deepEqual((await compare(flask)).slots, []);
  assert.deepEqual((await compare(jewel)).slots, []);
});

test("cek item di bawah 3 detik", async () => {
  await load(reference);
  const t = performance.now();
  await compare(ringFire30);
  assert.ok(performance.now() - t < 3000);
});

test("senjata dua tangan mengosongkan tangan kedua", async () => {
  // The example build wears a quarterstaff, so nothing fits next to it.
  assert.deepEqual((await cocokkan(reference, greathammer)).slots.map((s) => s.slot), ["Weapon 1"]);
  assert.deepEqual((await compare(shield)).slots, []);

  const maceShield = pakai(pakai(gantiSkill(reference, "Boneshatter"), "Weapon 1", mace), "Weapon 2", shield);
  const [s, ...rest] = (await cocokkan(maceShield, greathammer)).slots;
  assert.deepEqual([s.slot, s.replaces, rest.length], ["Weapon 1", "Test Subject, Wooden Club", 0]);
  assert.equal(s.after.FireResist - s.before.FireResist, -20); // the shield is gone too
  assert.ok(s.before.CombinedDPS > 0 && s.after.CombinedDPS > s.before.CombinedDPS);
});

test("senjata satu tangan dan off-hand dicoba di slot yang diizinkan PoB", async () => {
  const maceOnly = pakai(gantiSkill(reference, "Boneshatter"), "Weapon 1", mace);
  assert.deepEqual(slotNames(await cocokkan(maceOnly, shield)), ["Weapon 2"]);
  assert.deepEqual(slotNames(await cocokkan(maceOnly, mace)), ["Weapon 1", "Weapon 2"]);
  assert.deepEqual((await compare(quiver)).slots, []);
});

test("off-hand yang tidak cocok dengan senjata baru ikut dilepas", async () => {
  const bowQuiver = pakai(pakai(gantiSkill(reference, "Boneshatter"), "Weapon 1", bow), "Weapon 2", quiver);
  const [tanpaQuiver] = (await cocokkan(bowQuiver, mace)).slots;
  assert.equal(tanpaQuiver.after.Life - tanpaQuiver.before.Life, -52 + 24 * 2);

  const duaMace = pakai(pakai(reference, "Weapon 1", mace), "Weapon 2", mace);
  assert.deepEqual(slotNames(await cocokkan(duaMace, wand)), ["Weapon 1"]);

  const maceShield = pakai(pakai(reference, "Weapon 1", mace), "Weapon 2", shield);
  const [denganShield] = (await cocokkan(maceShield, sceptre)).slots;
  assert.equal(denganShield.after.FireResist, denganShield.before.FireResist);
});

test("weapon set yang dipakai skill utama yang dibandingkan", async () => {
  // Set 1 is the one open on PoB's Items tab, but only set 2 has a weapon for Ice Strike.
  const setKedua = pakai(pakai(reference, "Weapon 1", null), "Weapon 1 Swap", quarterstaff);
  const cepat = quarterstaff + "20% increased Attack Speed\n";
  const [s, ...rest] = (await cocokkan(setKedua, cepat)).slots;
  assert.deepEqual([s.slot, s.replaces, rest.length], ["Weapon 1 Swap", "Test Subject, Barbarous Quarterstaff", 0]);
  assert.ok(s.after.FullDPS > s.before.FullDPS && s.before.FullDPS > 0);
});

test("skill utama pindah ke weapon set lain kalau senjata barunya tidak cocok", async () => {
  const duaSet = pakai(pakai(gantiSkill(reference, "Boneshatter"), "Weapon 1", mace), "Weapon 1 Swap", mace);
  for (const item of [bow, quarterstaff, wand]) {
    const [s, ...rest] = (await cocokkan(duaSet, item)).slots;
    assert.deepEqual([s.slot, rest.length], ["Weapon 1", 0]);
    assert.ok(s.after.CombinedDPS > 0);
  }
});

test("aura dari sceptre ikut dihitung", async () => {
  const maceOnly = pakai(reference, "Weapon 1", mace);
  const dipasang = (await cocokkan(maceOnly, purityOfFire)).slots;
  assert.deepEqual(dipasang.map((s) => s.slot), ["Weapon 1", "Weapon 2"]);
  for (const { before, after } of dipasang) assert.ok(after.FireResist > before.FireResist + 20);

  const denganAura = await wear(maceOnly, "Weapon 2", purityOfFire);
  const [dilepas] = (await cocokkan(denganAura, shield)).slots;
  // The aura goes, and the shield has 20% fire resistance of its own.
  const aura = dipasang[1].after.FireResist - dipasang[1].before.FireResist;
  assert.equal(dilepas.after.FireResist - dilepas.before.FireResist, 20 - aura);

  // The same aura on another sceptre stays.
  const [, ditukar] = (await cocokkan(denganAura, purityOfFire)).slots;
  assert.deepEqual(ditukar.after, ditukar.before);

  // An aura that the player has turned off in PoB stays off with another sceptre.
  await load(matikan(denganAura, "Purity of Fire"));
  const [, tetapMati] = (await compare(purityOfFire)).slots;
  assert.equal(tetapMati.before.FireResist, dipasang[1].before.FireResist);
  assert.deepEqual(tetapMati.after, tetapMati.before);
});

test("serangan bawaan senjata mengikuti jenis senjata baru", async () => {
  const seranganBawaan = pilihSkill(reference, "Quarterstaff Strike", false);
  for (const item of [mace, greathammer]) {
    const [{ before, after }] = (await cocokkan(seranganBawaan, item)).slots;
    assert.ok(before.CombinedDPS > 0 && after.CombinedDPS > 0);
  }
});

test("skill utama dari senjata tetap terpilih kalau senjata baru memberi skill yang sama", async () => {
  // With a skill after it in the list, another one would take its place if PoB only kept the position.
  const spark = '<Skill enabled="true" includeInFullDPS="false"><Gem enabled="true" level="13" quality="0" nameSpec="Spark"/></Skill>';
  const pakaiWand = async (level: number) =>
    (await wear(reference, "Weapon 1", chaosWand(level))).replace("</SkillSet>", `${spark}</SkillSet>`);
  const lama = await pakaiWand(3);
  const baru = await pakaiWand(14);
  for (const [fullDps, support] of [[true], [false], [true, "Controlled Destruction"]] as [boolean, string?][]) {
    const pilih = (xml: string) => {
      const chosen = pilihSkill(xml, "Chaos Bolt", fullDps);
      return support ? dukung(chosen, "Chaos Bolt", support) : chosen;
    };
    const { mainSkill, stats } = await load(pilih(lama));
    assert.equal(mainSkill, "Chaos Bolt");
    const [{ before, after }] = (await compare(chaosWand(14))).slots;
    assert.deepEqual(before, stats);
    // The player with the new wand and the same choices.
    assert.deepEqual(after, (await load(pilih(baru))).stats);
    assert.ok(after.CombinedDPS > before.CombinedDPS * 1.2);
    assert.equal(after.FullDPS, fullDps ? after.CombinedDPS : 0);
  }

  // A wand without the skill: PoB chooses another main skill.
  const [{ after }] = (await cocokkan(pilihSkill(lama, "Chaos Bolt", true), wand)).slots;
  assert.equal(after.FullDPS, 0);
});

test("centang Full DPS ikut pindah walau bukan skill utama", async () => {
  const pilih = (xml: string) =>
    pilihSkill(xml, "Chaos Bolt", true).replace(/mainSocketGroup="\d+"/, 'mainSocketGroup="1"');
  await load(pilih(await wear(reference, "Weapon 1", chaosWand(3))));
  const [{ before, after }] = (await compare(chaosWand(14))).slots;
  assert.ok(before.FullDPS > 0 && after.FullDPS > before.FullDPS * 1.2);
  assert.deepEqual(after, (await load(pilih(await wear(reference, "Weapon 1", chaosWand(14))))).stats);
});

test("menempel item yang sudah dipakai tidak mengubah apa pun", async () => {
  const boneshatter = pakai(gantiSkill(reference, "Boneshatter"), "Weapon 1", mace);
  const aura = await wear(boneshatter, "Weapon 2", purityOfFire);
  const auraGanda = await wear(boneshatter, "Weapon 2", purityOfFire.replace(/Grants Skill: .*\n/, "$&$&"));
  const chaosBolt = pilihSkill(await wear(reference, "Weapon 1", chaosWand(14)), "Chaos Bolt", true);
  const builds = {
    "build contoh, senjata dua tangan": reference,
    "mace dan shield": pakai(boneshatter, "Weapon 2", shield),
    "aura dengan support": dukung(aura, "Purity of Fire", "Precision I"),
    "aura yang dimatikan": matikan(aura, "Purity of Fire"),
    "aura yang diberikan dua kali": dukung(auraGanda, "Purity of Fire", "Precision I"),
    "dua grup untuk satu aura": ubahSkill(dukung(aura, "Purity of Fire", "Precision I"), "Purity of Fire", (group) => group + group),
    "skill utama dari senjata": dukung(chaosBolt, "Chaos Bolt", "Controlled Destruction"),
  };
  // The supports matter, so a lost one would show.
  assert.notDeepEqual((await load(builds["aura dengan support"])).stats, (await load(aura)).stats);
  assert.notDeepEqual((await load(builds["skill utama dari senjata"])).stats, (await load(chaosBolt)).stats);

  for (const [name, xml] of Object.entries(builds)) {
    const worn = terpakai(xml).filter(({ slot }) => xml === reference || slot.startsWith("Weapon"));
    assert.equal(worn.length, xml === reference ? 6 : name === "skill utama dari senjata" ? 1 : 2);
    await load(xml);
    for (const { slot, text } of worn) {
      const s = (await compare(text)).slots.find((s) => s.slot === slot)!;
      assert.deepEqual(s.after, s.before, `${name}, ${slot}`);
    }
  }
});

test("item yang belum bisa dipakai karakter tetap terbaca", async () => {
  await load(reference);
  for (const item of [ringFire30, amulet, greathammer]) {
    const biasa = await compare(item);
    const belum = belumBisaDipakai(item);
    assert.match(belum, /^Item Class: .*\nRarity: .*\nYou cannot use this item\. .*\n--------\n/);
    assert.deepEqual(await compare(belum), biasa);
    assert.deepEqual(await compare(belum.replaceAll("\n", "\r\n")), biasa);
  }
  await assert.rejects(compare(belumBisaDipakai(ringBaseNgawur)), { code: "unknown_base", message: /Cinder Coil/ });
});

test("membandingkan tidak mengubah build", async () => {
  await load(pakai(pakai(gantiSkill(reference, "Boneshatter"), "Weapon 1", mace), "Weapon 2", shield));
  const awal = await engine.call<string>("save");
  const compareAll = async () => {
    const results: CompareResult[] = [];
    for (const text of [ringFire30, amulet, greathammer, mace, sceptre, wand, shield, helmQuality10])
      results.push(await compare(text));
    return results;
  };

  const pertama = await compareAll();
  assert.deepEqual(await compareAll(), pertama);
  assert.equal(await engine.call("save"), awal);

  // Not even when PoB breaks halfway.
  await engine.call("breakPob", { times: 1 });
  await assert.rejects(compare(greathammer), { code: "internal", message: /rusak di dalam PoB/ });
  assert.equal(await engine.call("save"), awal);
  assert.deepEqual(await compareAll(), pertama);
});

test("build yang tidak bisa dipulihkan tidak dipakai lagi", async () => {
  await load(reference);
  await engine.call("breakPob", { times: 2 });
  await assert.rejects(compare(ringFire30), { code: "internal" });
  await assert.rejects(compare(ringFire30), { code: "no_build" });
  await load(reference);
  assert.equal((await compare(ringFire30)).slots.length, 2);
});
