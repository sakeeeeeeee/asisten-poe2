import assert from "node:assert/strict";
import { test } from "node:test";
import type { Assistant } from "../app/assistant.ts";
import type { Card } from "../app/core/types.ts";
import { useKomputer } from "./assistant-helpers.ts";
import { dukung, kuat } from "./fixtures/builds.ts";

// The card of the character, in parts.

const { siap } = useKomputer();
const monk = dukung(kuat, "Ice Strike", "Rapid Attacks I");
async function sampaiSelesai(app: Assistant): Promise<{ card: Card; langkah: number[]; total: number }> {
  const langkah: number[] = [];
  for (;;) {
    const answer = await app.card();
    assert.ok(answer.ok, JSON.stringify(answer));
    langkah.push(answer.done);
    if (answer.done === answer.total) return { card: answer.card, langkah, total: answer.total };
    // Everything else is there from the beginning.
    assert.ok(answer.card.gear.length >= 3 && answer.card.dps && answer.card.gear.filter(({ gift }) => gift).length <= answer.done);
  }
}

test("kartunya dari karakter yang terbuka, sedikit demi sedikit, lalu diingat", async () => {
  const { app } = await siap(monk);
  const { info } = app.view.character!;
  const { card, langkah, total } = await sampaiSelesai(app);
  assert.ok(langkah.every((n, i) => i === 0 || n > langkah[i - 1]) && langkah.at(-1) === total, `${langkah.join()} dari ${total}`);
  assert.deepEqual([card.skill, card.dps, card.life, card.level], ["Ice Strike", info.dps.value, info.stats.Life, info.level]);
  assert.ok(card.supports.includes("Rapid Attacks I") && card.gemLevel! > 0);
  assert.deepEqual(card.gear[0].gift, { kind: "source" });
  assert.ok(langkah.length > 2 && langkah[0] === 1, langkah.join());
  assert.ok(card.gear.length >= 3 && card.gear.every(({ lines }) => lines.length > 0));
  assert.deepEqual(app.view.character!.info, info);
  const t = performance.now();
  assert.deepEqual((await sampaiSelesai(app)).card, card);
  assert.ok(performance.now() - t < 50, "diingat");
});

test("karakter yang berubah mendapat kartu baru, juga saat yang lama masih dihitung", async () => {
  const { app } = await siap(monk);
  const lama = app.card();
  await app.edit([{ level: info(app).level - 1 }], "Level turun");
  await lama;
  const { card } = await sampaiSelesai(app);
  assert.equal(card.level, info(app).level);
  const { slot } = info(app).gear.find((one) => !one.slot.startsWith("Weapon"))!;
  await app.edit([{ takeOff: slot }], "Dilepas");
  assert.ok(!(await sampaiSelesai(app)).card.gear.some((one) => one.slot === slot));
});
const info = (app: Assistant) => app.view.character!.info;
