import assert from "node:assert/strict";
import { test } from "node:test";
import type { Assistant } from "../app/assistant.ts";
import { useKomputer } from "./assistant-helpers.ts";
import { kuat } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";

// "I wear this now", from inside the game.

const { siap } = useKomputer();
const dipakai = (app: Assistant, slot: string) => app.view.character!.info.gear.find((item) => item.slot === slot)?.name;

test("item yang dipasang jadi gear, keluar dari Rak, dan semuanya kembali kalau dibatalkan", async () => {
  const { app } = await siap(kuat);
  const lama = dipakai(app, "Ring 1");
  assert.ok((await app.shelve(ringFire30)).ok);
  assert.equal(app.view.shelf.length, 1);
  assert.deepEqual(await app.wear(ringFire30, "Ring 1"), { ok: true });
  assert.deepEqual([dipakai(app, "Ring 1"), app.view.shelf.length, app.view.character!.undo], ["Cinder Coil, Iron Ring", 0, "Cinder Coil, Iron Ring dipakai di Ring 1"]);
  assert.deepEqual(await app.unwear(), { ok: true });
  assert.deepEqual([dipakai(app, "Ring 1"), app.view.shelf.length], [lama, 1]);
});

test("pembatalan tidak membuang perubahan yang lebih baru, dan slot yang salah tidak mengubah apa pun", async () => {
  const { app } = await siap(kuat);
  const belum = await app.unwear();
  assert.ok(!belum.ok && /Sejak itu ada perubahan lain/.test(belum.message));
  assert.ok((await app.wear(ringFire30, "Ring 1")).ok);
  assert.ok((await app.edit([{ level: 61 }], "Level 61")).ok);
  const telat = await app.unwear();
  assert.ok(!telat.ok && /Sejak itu ada perubahan lain/.test(telat.message));
  assert.deepEqual([app.view.character!.info.level, dipakai(app, "Ring 1")], [61, "Cinder Coil, Iron Ring"]);

  const { info } = app.view.character!;
  assert.equal((await app.wear(ringFire30, "Helmet")).ok, false);
  assert.deepEqual(app.view.character!.info, info);
});
