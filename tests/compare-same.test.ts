import assert from "node:assert/strict";
import { test } from "node:test";
import { useEngine } from "./compare-helpers.ts";
import { dukung, gantiSkill, matikan, pakai, pilihSkill, reference, terpakai, ubahSkill } from "./fixtures/builds.ts";
import { chaosWand, mace, purityOfFire, shield } from "./fixtures/items.ts";

const { load, compare, wear } = useEngine();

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
