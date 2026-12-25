import assert from "node:assert/strict";
import { test } from "node:test";
import { slotNames, useEngine } from "./compare-helpers.ts";
import { dukung, gantiSkill, matikan, pakai, pilihSkill, reference } from "./fixtures/builds.ts";
import {
  bow, chaosWand, greathammer, mace, purityOfFire, quarterstaff, quiver, sceptre, shield, wand,
} from "./fixtures/items.ts";

const { load, compare, wear, cocokkan } = useEngine();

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
