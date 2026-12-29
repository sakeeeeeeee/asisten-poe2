import assert from "node:assert/strict";
import { test } from "node:test";
import type { Assistant } from "../app/assistant.ts";
import type { Direction, Forecast } from "../app/core/types.ts";
import { useKomputer } from "./assistant-helpers.ts";
import { dukung, kuat } from "./fixtures/builds.ts";

// The next levels of the character, in parts.

const { siap } = useKomputer();
const muda = dukung(kuat, "Ice Strike", "Rapid Attacks I").replace('level="60"', 'level="30"');
async function sampaiSelesai(app: Assistant, direction: Direction): Promise<{ hasil: Forecast; langkah: number[] }> {
  const langkah: number[] = [];
  for (;;) {
    const answer = await app.forecast(direction);
    assert.ok(answer.ok, JSON.stringify(answer));
    langkah.push(answer.done);
    if (answer.result) return { hasil: answer.result, langkah };
  }
}

test("sampai level 65, satu passive per level di arah yang dipilih, tanpa mengubah karakter", async () => {
  const { app } = await siap(muda);
  await app.setEnemy("monster");
  const { info, plan } = app.view.character!;
  const { hasil, langkah } = await sampaiSelesai(app, "sakit");
  assert.ok(langkah.length > 3 && langkah.every((n, i) => i === 0 || n > langkah[i - 1]), langkah.join());
  assert.deepEqual([hasil.stops[0].level, hasil.stops.at(-1)!.level, hasil.gem], [30, 65, "Ice Strike"]);
  assert.ok(hasil.nodes.length > 0 && hasil.nodes.length <= 35 && new Set(hasil.nodes).size === hasil.nodes.length);
  assert.ok(hasil.nodes.every((id) => !info.passives.includes(id)));
  assert.ok(Math.abs(hasil.stops[0].dps! - info.dps.value!) < 1e-6 * info.dps.value!, `${hasil.stops[0].dps} dan ${info.dps.value}`);
  assert.deepEqual([app.view.character!.info, app.view.character!.plan], [info, plan]);
  const t = performance.now();
  assert.deepEqual((await sampaiSelesai(app, "sakit")).hasil, hasil);
  assert.ok(performance.now() - t < 50, "diingat");
});

test("karakter yang berubah mulai lagi, level 100 tidak punya kelanjutan, dan arah yang salah ditolak", async () => {
  const { app } = await siap(muda);
  await sampaiSelesai(app, "dua");
  // The character changes while the engine is still busy with the old one.
  const lama = app.forecast("sakit");
  await app.edit([{ level: 31 }], "Level 31");
  await lama;
  const answer = await app.forecast("dua");
  assert.ok(answer.ok && answer.result === null && answer.done <= 1);
  const baru = await sampaiSelesai(app, "sakit");
  assert.deepEqual([baru.hasil.stops[0].level, app.view.character!.info.level], [31, 31]);
  await app.edit([{ level: 100 }], "Level 100");
  const { hasil } = await sampaiSelesai(app, "dua");
  assert.deepEqual([hasil.stops, hasil.nodes], [[], []]);
  assert.equal((await app.forecast("kambing" as Direction)).ok, false);
});
