import assert from "node:assert/strict";
import { test } from "node:test";
import type { Assistant } from "../app/assistant.ts";
import { nextSteps } from "../app/core/next.ts";
import type { PlanView, Route } from "../app/core/types.ts";
import { useKomputer } from "./assistant-helpers.ts";
import { dukung, kuat, reference } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";

// Choosing a direction, and what happens to it while the character changes.

const { komputerBaru, buka, siap } = useKomputer();
const build = dukung(kuat, "Ice Strike", "Rapid Attacks I");
async function arah(app: Assistant, points = 10): Promise<Route[]> {
  const answer = await app.exploreTree(points);
  assert.ok(answer.ok, JSON.stringify(answer));
  return answer.routes!;
}
const rencana = (app: Assistant): PlanView => {
  assert.ok(app.view.character!.plan);
  return app.view.character!.plan;
};
const isi = (plan: PlanView) => plan.steps.map(({ name, isDone }) => `${isDone ? "✓ " : ""}${name}`);
const ambil = (app: Assistant, nodes: number[]) => app.edit([{ takeAll: nodes, attribute: "Dex" }], "Passive");
/** Also what is worked out after the change. */
const tenang = async (app: Assistant) => {
  await app.idle();
  assert.equal(rencana(app).isUpdating, false);
};

test("pohon dan arah untuk karakter yang aktif, sekali saja dihitung", async () => {
  const { app } = await siap(build);
  const pohon = await app.passiveTree();
  assert.ok(pohon.ok && pohon.tree.nodes.length > 4000);
  const hanyaNilai = await app.exploreTree(null);
  assert.ok(hanyaNilai.ok && hanyaNilai.routes === null && hanyaNilai.worth.length > 5);
  const routes = await arah(app);
  assert.ok(routes.length >= 2 && routes.every(({ steps }) => steps.flatMap(({ nodes }) => nodes).length <= 10));
  assert.deepEqual(new Set(routes.map(({ direction }) => direction)).size, routes.length);
  const t = performance.now();
  assert.deepEqual(await arah(app), routes);
  assert.ok(performance.now() - t < 50);
  for (const salah of [0, 15, 1.5, "20"]) assert.equal((await app.exploreTree(salah as number)).ok, false);
  assert.equal(app.view.character!.plan, null);
});

test("arah dipilih, diikuti langkah demi langkah, dan tetap ada setelah aplikasi ditutup", async () => {
  const { k, app } = await siap(build);
  const [route] = (await arah(app)).filter(({ direction }) => direction === "sakit");
  assert.deepEqual(await app.choosePlan("sakit", 10), { ok: true });
  assert.deepEqual([rencana(app).direction, rencana(app).points, rencana(app).taken, isi(rencana(app))], ["sakit", 10, 0, route.steps.map(({ name }) => name)]);
  assert.equal(app.view.character!.focus, "sakit", "item ikut dinilai untuk arah itu");
  assert.equal(nextSteps(app.view, null).find(({ plate }) => plate.kind === "passive")!.plate.name, route.steps[0].name);

  // A level later the player has one point of the way.
  const [pertama, kedua] = route.steps;
  await app.edit([{ level: 61 }], "Level 61");
  await ambil(app, pertama.nodes.slice(0, 1));
  await tenang(app);
  assert.deepEqual([rencana(app).taken, isi(rencana(app))[0], rencana(app).steps[0].nodes], pertama.nodes.length > 1 ? [1, pertama.name, pertama.nodes.slice(1)] : [1, `✓ ${pertama.name}`, []]);
  await ambil(app, rencana(app).steps[0].nodes);
  await tenang(app);
  assert.deepEqual(isi(rencana(app)).slice(0, 2), [`✓ ${pertama.name}`, kedua.name]);
  assert.ok(Math.abs(app.view.character!.info.dps.value! - pertama.dps!) / pertama.dps! < 0.08, "sesuai janjinya, selain levelnya");
  assert.equal(nextSteps(app.view, null).find(({ plate }) => plate.kind === "passive")!.plate.name, kedua.name);
  const sebelum = rencana(app);
  await app.close();

  const lagi = await buka(k);
  await lagi.ready;
  assert.deepEqual(rencana(lagi), sebelum);
  await lagi.undo();
  await lagi.idle();
  assert.equal(isi(rencana(lagi))[0], pertama.name, "langkahnya belum selesai lagi");
  assert.deepEqual(await lagi.choosePlan(null, 10), { ok: true });
  assert.equal(lagi.view.character!.plan, null);
});

test("passive di luar jalur, atau gear yang berganti, membuat sisanya dihitung ulang", async () => {
  const { app } = await siap(build);
  const answer = await app.exploreTree(10);
  assert.ok(answer.ok);
  await app.choosePlan("sakit", 10);
  const dalam = new Set(rencana(app).steps.flatMap(({ nodes }) => nodes));
  const lain = answer.worth.map(({ id }) => id).find((id) => !dalam.has(id))!;
  const percobaan = await app.tryPassive(lain);
  assert.ok(percobaan.ok && percobaan.passive.nodes.length > 0);
  await ambil(app, percobaan.passive.nodes);
  await tenang(app);
  const sisa = 10 - percobaan.passive.nodes.length;
  assert.ok(rencana(app).steps.flatMap(({ nodes }) => nodes).length <= sisa);
  assert.deepEqual([rencana(app).direction, rencana(app).points, rencana(app).taken], ["sakit", sisa, 0]);
  assert.ok(!rencana(app).steps.some(({ nodes }) => nodes.some((id) => app.view.character!.info.passives.includes(id))));

  const lama = rencana(app).start;
  await app.edit([{ wear: ringFire30, place: "Ring 1" }], "Ring");
  await tenang(app);
  assert.notDeepEqual(rencana(app).start, lama, "angkanya untuk gear yang baru");
});

test("jatah yang habis di luar jalur mengakhiri rencananya", async () => {
  const { app } = await siap(build);
  const lain = (await arah(app, 40)).find(({ direction }) => direction === "tahan")!.steps.flatMap(({ nodes }) => nodes);
  await app.choosePlan("sakit", 10);
  await ambil(app, lain.slice(0, 12));
  await app.idle();
  assert.equal(app.view.character!.plan, null);
});

test("satu passive yang diklik: jarak, pengaruh, dan yang ikut kembali", async () => {
  const { app } = await siap(build);
  const pohon = await app.passiveTree();
  assert.ok(pohon.ok);
  const answer = await app.exploreTree(null);
  assert.ok(answer.ok);
  const dekat = answer.worth[0];
  const satu = await app.tryPassive(dekat.id);
  assert.ok(satu.ok);
  assert.deepEqual([satu.passive.isTaken, satu.passive.nodes.length, satu.passive.dps, satu.passive.toughness], [false, dekat.points, dekat.dps, dekat.toughness]);
  await ambil(app, satu.passive.nodes);
  const punya = await app.tryPassive(satu.passive.nodes[0]);
  assert.ok(punya.ok);
  assert.deepEqual([punya.passive.isTaken, punya.passive.nodes.length], [true, dekat.points], "tanpa yang pertama, sisanya terlepas");
  assert.equal((await app.tryPassive(1)).ok, false);
  const lain = pohon.tree.nodes.find((n) => n.ascendancy === "Invoker" && n.kind === "Notable")!;
  const jauh = await app.tryPassive(lain.id);
  assert.ok(jauh.ok && jauh.passive.nodes.length === 0, "belum bisa diambil");
});

test("tanpa skill, tanpa karakter, dan karakter yang berganti saat menghitung", async () => {
  const kosong = await buka(await komputerBaru());
  await kosong.ready;
  assert.deepEqual([(await kosong.passiveTree()).ok, (await kosong.exploreTree(10)).ok, (await kosong.choosePlan("sakit", 10)).ok], [false, false, false]);
  const { k, app } = await siap(build);
  assert.deepEqual(await app.createCharacter({ name: "Baru", className: "Witch", level: 5, act: 1 }), { ok: true });
  const witch = await app.exploreTree(10);
  assert.ok(witch.ok && witch.routes!.every(({ direction, end }) => direction === "tahan" || end.dps !== null), JSON.stringify(witch).slice(0, 300));
  await k.simpan("lain", reference);
  const lama = app.exploreTree(40);
  await app.activate(app.view.characters[0].id);
  await lama;
  assert.ok((await app.exploreTree(10)).ok);
  assert.equal((await app.choosePlan("apa" as "sakit", 10)).ok, false);
});

test("rencana disimpan untuk build planner di game", async () => {
  const { app } = await siap(build);
  assert.equal((await app.exportBuild("plan")).ok, false, "belum ada rencana");
  await app.choosePlan("sakit", 10);
  const answer = await app.exportBuild("plan");
  assert.ok(answer.ok, JSON.stringify(answer));
  assert.equal(answer.fileName, "monk rencana level 60.build");
  const isi = JSON.parse(answer.text) as { name: string; passives: { id: string; additional_text?: string }[] };
  // The start of the class is in the file too.
  assert.equal(isi.passives.filter(({ additional_text }) => additional_text?.startsWith("Langkah ")).length, rencana(app).steps.flatMap(({ nodes }) => nodes).length);
  assert.ok(isi.passives.some(({ additional_text }) => additional_text === `Langkah 1: ${rencana(app).steps[0].name}`));
  assert.deepEqual(app.view.character!.info.passives, [], "karakternya tidak berubah");
});
