import assert from "node:assert/strict";
import { test } from "node:test";
import type { Assistant } from "../app/assistant.ts";
import type { Direction, TreeSearch } from "../app/core/types.ts";
import { useKomputer } from "./assistant-helpers.ts";
import { dukung, kuat } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";

// Moving the points of the character around, with PoB's real tree.

const { siap } = useKomputer();
const build = dukung(kuat, "Ice Strike", "Rapid Attacks I");

async function lanjut(app: Assistant, direction: Direction, again = false): Promise<TreeSearch> {
  const answer = await app.rearrange(direction, again);
  assert.ok(answer.ok, JSON.stringify(answer));
  return answer.search;
}
async function sampaiSelesai(app: Assistant, direction: Direction): Promise<TreeSearch> {
  for (;;) {
    const search = await lanjut(app, direction);
    if (search.isDone) return search;
    assert.deepEqual(search.options, []);
  }
}
/** Points that went to the wrong side: the way that survives the most, for a character that wants damage. */
async function salahArah(app: Assistant): Promise<void> {
  const answer = await app.exploreTree(20);
  assert.ok(answer.ok);
  const nodes = answer.routes!.find(({ direction }) => direction === "tahan")!.steps.flatMap(({ nodes }) => nodes);
  assert.deepEqual(await app.edit([{ takeAll: nodes, attribute: "Dex" }], "Passive"), { ok: true });
  await app.idle();
}
const punya = (app: Assistant) => app.view.character!.info;

test("mencari sepotong demi sepotong, dicatat sekaligus sesuai janjinya, dan bisa dibatalkan", async () => {
  const { app } = await siap(build);
  await salahArah(app);
  const awal = punya(app);
  const t = performance.now();
  const pertama = await lanjut(app, "sakit");
  assert.ok(performance.now() - t < 2500 && !pertama.isDone && pertama.tried > 0 && pertama.trying.length > 0, JSON.stringify(pertama).slice(0, 300));
  // An item that the player copies in the middle of it does not wait for the end.
  const t2 = performance.now();
  const [cek] = await Promise.all([app.glance(ringFire30), lanjut(app, "sakit")]);
  assert.ok(cek?.ok);
  assert.ok(performance.now() - t2 < 2500);

  const { options, start, tried } = await sampaiSelesai(app, "sakit");
  assert.ok(options.length >= 1 && options.length <= 3 && tried > 100, JSON.stringify(options));
  assert.ok(Math.abs(start!.dps! - awal.dps.value!) < 0.01);
  const { drop, take, end } = options.at(-1)!;
  assert.ok(end.dps! > start!.dps! * 1.05, `${start!.dps} ke ${end.dps}`);
  assert.deepEqual([drop.length, take.length], [take.length, drop.length]);
  assert.ok(drop.every((id) => awal.passives.includes(id)) && take.every((id) => !awal.passives.includes(id)));
  // The answer stays, without working it out again.
  const t3 = performance.now();
  assert.deepEqual((await lanjut(app, "sakit")).options, options);
  assert.ok(performance.now() - t3 < 50);

  assert.deepEqual(await app.edit([{ refundAll: drop }, { takeAll: take, attribute: "Dex" }], `Memindah ${drop.length} poin`), { ok: true });
  const kini = punya(app);
  assert.equal(kini.passives.length, awal.passives.length);
  assert.ok(kini.dps.value! >= end.dps! * 0.999, `janjinya ${end.dps}, jadinya ${kini.dps.value}`);
  assert.equal(app.view.character!.undo, `Memindah ${drop.length} poin`);
  await app.undo();
  assert.deepEqual(new Set(punya(app).passives), new Set(awal.passives));
});

test("lanjut mencari tidak pernah lebih buruk, dan karakter yang berubah mulai dari awal", async () => {
  const { app } = await siap(build);
  await salahArah(app);
  const satu = (await sampaiSelesai(app, "dua")).options.at(-1)!;
  assert.equal((await lanjut(app, "dua", true)).isDone, false);
  const dua = (await sampaiSelesai(app, "dua")).options.at(-1)!;
  assert.ok(dua.end.dps! * dua.end.ehp >= satu.end.dps! * satu.end.ehp * 0.99);
  await app.edit([{ level: 61 }], "Level 61");
  const baru = await lanjut(app, "dua");
  assert.deepEqual([baru.isDone, baru.options], [false, []]);
});

test("belum ada passive, dan permintaan yang salah", async () => {
  const { app } = await siap(build);
  const { isDone, options, tried } = await sampaiSelesai(app, "tahan");
  assert.deepEqual([isDone, options, tried], [true, [], 0]);
  assert.equal((await app.rearrange("kambing" as Direction, false)).ok, false);
});
