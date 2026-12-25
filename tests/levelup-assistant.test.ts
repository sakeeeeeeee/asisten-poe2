import assert from "node:assert/strict";
import { test } from "node:test";
import type { LevelUpAnswer, LevelUpPlan } from "../app/core/types.ts";
import { useKomputer } from "./assistant-helpers.ts";
import { dukung, kuat, reference } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";

// What to take when the character levels up, with the real engine.

const { komputerBaru, buka, siap } = useKomputer();
function rencana(answer: LevelUpAnswer): LevelUpPlan {
  assert.ok(answer.ok, JSON.stringify(answer));
  return answer.plan;
}

test("passive dan support untuk karakter yang aktif", async () => {
  const { app } = await siap(dukung(kuat, "Ice Strike", "Rapid Attacks I"));
  const p = rencana(await app.planLevelUp());
  assert.ok(p.tried > 0 && p.passives.every((x, i) => x.perPoint >= 0.2 && (i === 0 || x.perPoint <= p.passives[i - 1].perPoint)));
  assert.equal(p.support!.skill, "Ice Strike");
  const terpasang = p.support!.gems.find((g) => g.name === "Rapid Attacks I")!;
  assert.ok(terpasang.worth! > 0, JSON.stringify(p.support!.gems));
  assert.ok(p.support!.additions.length > 0 && p.support!.additions.every((s) => s.tier <= p.support!.tier && s.score >= 1));
  // The same question again needs no calculations.
  const t = performance.now();
  assert.deepEqual(rencana(await app.planLevelUp()), p);
  assert.ok(performance.now() - t < 50);
  assert.equal(rencana(await app.planLevelUp(3)).support!.tier, 3);
});

test("fokus pemain ikut menentukan", async () => {
  const { app } = await siap(kuat);
  const seimbang = rencana(await app.planLevelUp());
  await app.setFocus("sakit");
  const sakit = rencana(await app.planLevelUp());
  const satu = seimbang.support!.additions.find((s) => sakit.support!.additions.some((x) => x.name === s.name))!;
  assert.ok(sakit.support!.additions.find((s) => s.name === satu.name)!.score > satu.score);
});

test("cek item pemain tidak menunggu lama", async () => {
  const { app } = await siap(kuat);
  const menghitung = app.planLevelUp(5);
  await new Promise((done) => setTimeout(done, 200));
  const t = performance.now();
  assert.ok((await app.check(ringFire30)).ok);
  assert.ok(performance.now() - t < 3000, `${performance.now() - t} ms`);
  rencana(await menghitung);
});

test("tier yang salah, belum ada karakter, dan karakter yang berganti", async () => {
  const k = await komputerBaru();
  await k.pasangPob();
  const kosong = await buka(k);
  await kosong.ready;
  assert.equal((await kosong.planLevelUp()).ok, false);
  const { k: laptop, app } = await siap(kuat);
  for (const tier of [0, 6, 1.5, "2"]) assert.equal((await app.planLevelUp(tier as number)).ok, false);
  await laptop.simpan("lain", reference);
  const lama = app.planLevelUp();
  await app.addCharacter(laptop.buildPath("lain"));
  const answer = await lama;
  if (!answer.ok) assert.match(answer.message, /skill/i); // The new one still has to confirm the skill.
});
