import assert from "node:assert/strict";
import { test } from "node:test";
import type { Answer, CraftView, Resources, View } from "../app/core/types.ts";
import type { Assistant } from "../app/assistant.ts";
import { sampai, useKomputer } from "./assistant-helpers.ts";
import { kuat, pakai } from "./fixtures/builds.ts";
import { ringAdvanced, ringFire30, ringImpor } from "./fixtures/items.ts";

// The suggestions, from filling in resources to doing a step, with the real engine.

const { siap } = useKomputer();

const ringMagic = ringImpor.replace("Rarity: RARE\nMind Whorl\nIron Ring", "Rarity: MAGIC\nBuzzing Iron Ring of the Salamander")
  .replace("Prefix: {range:0.5}IncreasedMana1\nPrefix: None\n", "").replace("Suffix: {range:0.5}LifeRegeneration1\nSuffix: None\n", "")
  .replace(/^.*(maximum Mana|Life Regeneration).*\n/gm, "");
const denganMagic = pakai(kuat, "Ring 2", ringMagic);
const denganRare = pakai(kuat, "Ring 2", ringImpor);
const ESSENCE = "Lesser Essence of Grounding";

const isi = (app: Assistant, currency: Resources["currency"], items: Resources["items"] = []) => app.setResources("", { currency, items });
const berhasil = (answer: Answer) => assert.ok(answer.ok, JSON.stringify(answer));
const saran = (view: View | CraftView, itemId = "worn:Ring 2") => ("craft" in view ? view.craft : view).suggestions.find((s) => s.itemId === itemId);

test("mengisi resource memunculkan saran dengan angka yang benar-benar dipakai", async () => {
  const { app } = await siap(denganMagic);
  assert.deepEqual([app.view.craft.status, app.view.craft.suggestions], ["empty", []]);
  assert.ok(app.view.craft.hint, "petunjuk grinding tidak butuh resource");
  berhasil(await isi(app, {}, [{ name: ESSENCE, count: 1 }]));
  assert.equal(app.view.craft.status, "busy");
  await app.idle();
  const s = saran(app.view)!;
  assert.deepEqual([app.view.craft.status, s.kind, s.resource, s.uses, s.owned], ["ready", "certain", ESSENCE, 1, 1]);

  // The same as pasting the ring that comes out.
  const [, dari, sampai] = /\+\((\d+)–(\d+)\)% to Lightning Resistance/.exec(s.facts.result)!;
  const jadi = (resist: string) => `Item Class: Rings
Rarity: Rare
Jadi
Iron Ring
--------
Item Level: 8
--------
Adds 1 to 4 Physical Damage to Attacks (implicit)
--------
Adds 1 to 10 Lightning damage to Attacks
+7% to Fire Resistance
+${resist}% to Lightning Resistance
`;
  for (const [resist, score] of [[dari, s.score.low], [sampai, s.score.high]] as const) {
    const answer = await app.check(jadi(resist));
    assert.ok(answer.ok);
    assert.equal(answer.verdict.slots.find((slot) => slot.slot === "Ring 2")!.score, score, `${resist}%`);
  }
});

test("cek item pemain tidak menunggu saran", async () => {
  const { app } = await siap(denganRare);
  await isi(app, { Exalted: 9, Chaos: 9, Annulment: 9, Divine: 9 });
  await app.setCraftOptions({ allowRiskyWorn: true });
  await sampai(app, (v) => v.craft.status === "busy");
  await new Promise((done) => setTimeout(done, 500));
  const t = performance.now();
  assert.ok((await app.check(ringFire30)).ok);
  assert.ok(performance.now() - t < 3000, `${performance.now() - t} ms`);
  assert.equal(app.view.craft.status, "busy");
});

test("karakter berubah: saran untuk gear lama tidak pernah tampil", async () => {
  const { k, app } = await siap(denganMagic);
  await isi(app, { Regal: 1 }, [{ name: ESSENCE, count: 1 }]);
  await app.idle();
  assert.ok(saran(app.view));
  const lama = app.view.character!.savedAt;
  const salah: string[] = [];
  app.onChange((view) => { if (view.character!.savedAt !== lama && saran(view)) salah.push(view.craft.status); });
  await k.simpan("monk", kuat); // now without a second ring
  await sampai(app, (v) => v.character!.savedAt !== lama);
  await app.idle();
  assert.deepEqual([salah, app.view.craft.status], [[], "ready"]);
});

test("sudah kulakukan mengurangi resource, batalkan mengembalikannya", async () => {
  const { k, app } = await siap(denganRare);
  await isi(app, { Exalted: 3 });
  await app.idle();
  const s = saran(app.view)!;
  assert.deepEqual([s.kind, s.uses], ["random", 1]);
  berhasil(await app.markDone(s.id));
  assert.equal(app.view.resources.currency.Exalted, 2);
  assert.equal(app.view.craft.done!.what, "1 Exalted Orb dikurangi dari catatanmu.");
  assert.match(app.view.craft.done!.next, /impor lagi karaktermu di PoB lalu Save/);
  assert.equal(saran(app.view), undefined); // the app does not know the new ring yet
  await app.idle();
  assert.equal(saran(app.view), undefined);

  await app.undoDone();
  assert.deepEqual([app.view.resources.currency.Exalted, app.view.craft.done], [3, null]);
  await app.idle();
  assert.ok(saran(app.view));

  // Until the player has saved the character again.
  await app.markDone(s.id);
  const lama = app.view.character!.savedAt;
  await k.simpan("monk", `${denganRare}\n`);
  await sampai(app, (v) => v.character!.savedAt !== lama);
  await app.idle();
  assert.deepEqual([app.view.craft.done, app.view.resources.currency.Exalted, saran(app.view) !== undefined], [null, 2, true]);
  assert.deepEqual(await app.markDone("tidak ada"), { ok: false, message: "Saran itu sudah berubah. Lihat lagi langkah yang tampil sekarang." });
});

test("item di Rak: saran dihapus saat item diganti atau dibuang", async () => {
  const { app } = await siap(pakai(kuat, "Ring 2", ringFire30)); // plain text, so there is nothing to do with the worn one
  berhasil(await app.shelve(ringAdvanced));
  const [{ id }] = app.view.shelf;
  await isi(app, { Exalted: 40 });
  await app.idle();
  const s = saran(app.view, `shelf:${id}`)!;
  assert.equal(app.view.craft.isShelfCut, false);
  assert.match(s.facts.now, /^Di Rak, nilainya .* dibanding .*\. Masih ada 3 tempat prefix dan 2 tempat suffix kosong$/);
  await app.markDone(s.id);
  assert.match(app.view.craft.done!.next, /salin lagi item itu dari game/);
  assert.match(app.view.craft.done!.what, /^\d Exalted Orb dikurangi dari catatanmu\. Kalau yang terpakai lebih sedikit, ubah jumlahnya di atas\.$/);
  await app.shelve(ringAdvanced.replace("Item Level: 41", "Item Level: 42"), id);
  assert.equal(app.view.craft.done, null);
  await app.idle();
  assert.ok(saran(app.view, `shelf:${id}`));
  await app.discard(id);
  assert.equal(saran(app.view, `shelf:${id}`), undefined);
});
