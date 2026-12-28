import assert from "node:assert/strict";
import { test } from "node:test";
import type { Assistant } from "../app/assistant.ts";
import { encodeBuildCode } from "../app/core/build-code.ts";
import type { Dissection, ImportPreview } from "../app/core/types.ts";
import { useKomputer } from "./assistant-helpers.ts";
import { denganMod, dukung, kuat, pakai } from "./fixtures/builds.ts";
import { quarterstaff, ringFire30 } from "./fixtures/items.ts";

// Taking a build apart that the player has read, next to their own character.

const { siap } = useKomputer();
const aku = dukung(kuat, "Ice Strike", "Rapid Attacks I");
const dia = denganMod(pakai(pakai(dukung(aku, "Ice Strike", "Concentrated Area"), "Ring 1", ringFire30), "Weapon 1", quarterstaff), "+150 to maximum Life")
  .replace(/(<ConfigSet [^>]*>)/, '$1<Input name="conditionEnemyShocked" boolean="true"/>');

async function baca(app: Assistant, xml: string): Promise<ImportPreview> {
  const answer = await app.previewImport(encodeBuildCode(xml));
  assert.ok(answer.ok, JSON.stringify(answer));
  return answer.preview;
}
async function bedah(app: Assistant, id: string): Promise<{ hasil: Dissection; langkah: number[] }> {
  const langkah: number[] = [];
  for (;;) {
    const answer = await app.dissect(id);
    assert.ok(answer.ok, JSON.stringify(answer));
    langkah.push(answer.done);
    assert.ok(answer.done <= answer.total);
    if (answer.result) return { hasil: answer.result, langkah };
  }
}

test("dari mana bedanya, sepotong demi sepotong, dan karakternya tidak berubah", async () => {
  const { app } = await siap(aku);
  const sebelum = app.view.character!;
  const { id, numbers } = await baca(app, dia);
  const { hasil, langkah } = await bedah(app, id);
  assert.ok(langkah.length > 2 && langkah.every((n, i) => i === 0 || n > langkah[i - 1]), langkah.join());
  assert.deepEqual(hasil.parts.map(({ id }) => id), ["weapon", "gems", "rings", "config"]);
  // The same numbers as in the summary above it.
  const [mine, theirs] = [sebelum.info.dps.value!, numbers.find(({ name }) => /DPS/.test(name))!.then!];
  assert.ok(Math.abs(hasil.mine.dps! - mine) < 1e-6 * mine && Math.abs(hasil.theirs.dps! - theirs) < 1e-6 * theirs, JSON.stringify([hasil.mine, mine, hasil.theirs, theirs]));
  const jumlah = hasil.parts.reduce((sum, { dps }) => sum + dps!.share!, 0) + hasil.rest.dps!;
  assert.ok(Math.abs(jumlah - 100) < 1e-6);
  assert.ok(hasil.parts.find(({ id }) => id === "config")!.dps!.times > 1, "shock dari Config terlihat");
  assert.deepEqual(app.view.character!.info, sebelum.info);
  // What was found stays, and the build can still be taken over.
  const t = performance.now();
  assert.deepEqual((await bedah(app, id)).hasil, hasil);
  assert.ok(performance.now() - t < 50);
  assert.deepEqual(await app.applyImport(id, null), { ok: true });
});

test("build lain yang dibaca, atau karakter yang berubah, mengakhirinya", async () => {
  const { app } = await siap(aku);
  const { id } = await baca(app, dia);
  assert.ok((await app.dissect(id)).ok);
  await app.edit([{ level: 61 }], "Level 61");
  const answer = await app.dissect(id);
  assert.ok(!answer.ok && answer.message.length > 10);
  const lama = await baca(app, dia);
  await baca(app, aku);
  assert.equal((await app.dissect(lama.id)).ok, false);
  assert.equal((await app.dissect("kambing")).ok, false);
});

test("skill pemain tidak ada di build itu: skill build itu yang dihitung", async () => {
  const { app } = await siap(aku);
  const spark = kuat.replace(/nameSpec="Ice Strike"/g, 'nameSpec="Spark"').replace(/gemId="[^"]*IceStrike[^"]*"/g, "").replace(/skillId="[^"]*IceStrike[^"]*"/g, "").replace(/variantId="[^"]*IceStrike[^"]*"/g, "");
  const { id, skill } = await baca(app, spark);
  if (skill === "Ice Strike") return assert.fail("contohnya masih Ice Strike");
  const { hasil } = await bedah(app, id);
  assert.deepEqual(hasil.skill, { mine: "Ice Strike", theirs: skill });
  assert.ok(hasil.parts.some(({ id }) => id === "skill") && !hasil.parts.some(({ id }) => id === "gems" || id === "weapon"), JSON.stringify(hasil.parts.map(({ id }) => id)));
});
