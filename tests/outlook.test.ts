import assert from "node:assert/strict";
import { test } from "node:test";
import { judgeOutlook, nameAct } from "../app/core/outlook.ts";
import { INFINITE, type Outlook } from "../app/core/types.ts";
import { useKomputer } from "./assistant-helpers.ts";
import { kuat } from "./fixtures/builds.ts";

const resists = { Fire: 0, Cold: 0, Lightning: 0, Chaos: 0 };
const pukulan = (now: number, next: number, act = 2): Outlook => ({
  act, next: act + 1, stages: [{ id: "now", act, level: 19, hits: now, resists }, { id: "next", act: act + 1, level: 33, hits: next, resists }],
});

test("satu pukulan yang mematikan, lebih rapuh, dan siap", () => {
  const mati = judgeOutlook(pukulan(1.4, 0.9), 19);
  assert.equal(mati.kind, "deadly");
  assert.match(mati.text, /^Belum\. Di awal Act 3 satu pukulan boss biasa bisa langsung membunuhmu\./);
  const rapuh = judgeOutlook(pukulan(3.24, 1.3), 19);
  assert.equal(rapuh.kind, "weaker");
  assert.match(rapuh.text, /^Belum setahan sekarang\. Sekarang kamu bisa menahan 3,2 pukulan boss biasa selevelmu, di awal Act 3 tinggal 1,3\. Supaya sama, ketahananmu perlu sekitar 2,5 kali lipat\./);
  const siap = judgeOutlook(pukulan(3.2, 2.9), 19);
  assert.equal(siap.kind, "ready");
  assert.match(siap.text, /^Siap\. Di awal Act 3 kamu bisa menahan 2,9 pukulan boss biasa, hampir sama dengan sekarang\./);
  assert.match(judgeOutlook(pukulan(3.2, 5), 40).text, /lebih banyak dari sekarang/);
  assert.equal(judgeOutlook(pukulan(INFINITE, INFINITE), 19).kind, "ready");
});

test("batasnya memakai angka yang dilihat pemain", () => {
  // 0.96 is shown as 1.0.
  assert.equal(judgeOutlook(pukulan(1, 0.96), 19).kind, "ready");
  assert.equal(judgeOutlook(pukulan(1, 0.94), 19).kind, "deadly");
  assert.equal(judgeOutlook(pukulan(2.5, 2), 19).kind, "ready");
  assert.equal(judgeOutlook(pukulan(2.6, 2), 19).kind, "weaker");
});

test("level yang masih kurang disebut, dan yang sudah cukup tidak", () => {
  assert.match(judgeOutlook(pukulan(3, 1.5), 19).text, /Area pertamanya level 33 dan kamu level 19, jadi masih ada 14 level untuk memperkuat karaktermu\.$/);
  assert.doesNotMatch(judgeOutlook(pukulan(3, 1.5), 33).text, /masih ada/);
  assert.equal(nameAct(3), "Act 3");
  assert.equal(nameAct(7), "endgame");
  assert.match(judgeOutlook(pukulan(3, 1.5, 6), 60).text, /di awal endgame tinggal 1,5/);
});

const { siap } = useKomputer();

test("aplikasi memberi tiga slot yang paling menolong, sekali hitung untuk setiap karakter", async () => {
  const { app } = await siap(kuat);
  assert.deepEqual(await app.outlook(), { ok: true, outlook: null }, "endgame");
  assert.deepEqual(await app.edit([{ level: 40 }, { act: 2 }], "Mulai"), { ok: true });
  const answer = await app.outlook();
  assert.ok(answer.ok && answer.outlook);
  assert.equal(answer.outlook.next, 3);
  const tahan = await app.toughSlots();
  assert.ok(tahan.ok && tahan.slots.length >= 1 && tahan.slots.length <= 3);
  const nilai = tahan.slots.map(({ scoreWithStat }) => scoreWithStat);
  assert.deepEqual(nilai, [...nilai].sort((a, b) => b - a));
  assert.equal(new Set(tahan.slots.map(({ slot }) => slot)).size, tahan.slots.length);
  const t = performance.now();
  assert.deepEqual(await app.outlook(), answer);
  assert.ok(performance.now() - t < 50);

  // The player goes on while it is worked out: what comes after the change is about the new act.
  await app.edit([{ act: 3 }], "Pindah");
  await Promise.all([app.outlook(), app.edit([{ act: 4 }], "Pindah lagi")]);
  const baru = await app.outlook();
  assert.ok(baru.ok && baru.outlook?.act === 4, JSON.stringify(baru).slice(0, 200));
  assert.equal(app.view.character!.focus, "seimbang", "fokus pemain tetap");
});
