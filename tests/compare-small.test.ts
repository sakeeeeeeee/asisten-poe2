import assert from "node:assert/strict";
import { test } from "node:test";
import type { CompareResult } from "../app/core/types.ts";
import { judgeItem, weigh } from "../app/core/verdict.ts";
import { useEngine } from "./compare-helpers.ts";
import { kuat, pakai } from "./fixtures/builds.ts";
import { charm, flask, flaskBagus, jewel, ringFire30 } from "./fixtures/items.ts";

// Jewels, flasks and charms, which are not gear like the rest.

const { load, compare, call } = useEngine();
const nilai = (result: CompareResult, level = 60) => judgeItem(result, { focus: "seimbang", level, skillName: "Ice Strike" });
/** The build with one jewel socket taken. */
async function bersoket(): Promise<{ xml: string; node: number }> {
  await load(kuat);
  return call("allocateSocket");
}
const jewelBagus = jewel.replace("12% increased Fire Damage", "15% increased Cold Damage\n10% increased Attack Damage");

test("jewel tanpa soket di passive tree", async () => {
  await load(kuat);
  const r = await compare(jewel);
  assert.deepEqual([r.slots, r.itemType], [[], "Jewel"]);
  assert.equal(nilai(r).noSlot, "Passive tree-mu belum punya Jewel Socket yang diambil. Menurut data PoB, jewel ini belum bisa dipasang.");
});

test("jewel dinilai di soket yang sudah diambil, sama dengan memasangnya di PoB", async () => {
  const { xml, node } = await bersoket();
  const { stats } = await load(xml);
  const r = await compare(jewelBagus);
  assert.deepEqual(r.slots.map((s) => [s.slot, s.replaces]), [["Jewel Socket 1", null]]);
  assert.deepEqual(r.slots[0].before, stats);
  const sesudah = await load(await call<string>("wear", { slot: `Jewel ${node}`, text: jewelBagus }));
  assert.deepEqual(r.slots[0].after, sesudah.stats);
  const v = nilai(r).slots[0];
  assert.ok(v.dpsChange! > 5 && v.verdict === "PAKAI", JSON.stringify(v));
  await load(xml);
  assert.deepEqual((await compare(ringFire30)).slots.map((s) => s.slot).sort(), ["Ring 1", "Ring 2"]);
});

test("banyak soket: hanya tiga yang terbaik, dan yang paling baik tidak terlewat", async () => {
  await load(kuat);
  let xml = kuat;
  const nodes: number[] = [];
  for (let i = 0; i < 5; i++) {
    await load(xml);
    const soket = await call<{ xml: string; node: number }>("allocateSocket");
    nodes.push(soket.node);
    // Something in some of them, so that they are not all the same.
    await load(soket.xml);
    xml = i < 3 ? await call<string>("wear", { slot: `Jewel ${soket.node}`, text: jewel.replace("12% increased Fire", `${10 + 4 * i}% increased Cold`) }) : soket.xml;
  }
  const { stats: before, dps } = await load(xml);
  const r = await compare(jewelBagus);
  assert.deepEqual([r.slots.length, r.skippedSockets], [3, 2]);
  const semua: number[] = [];
  for (const node of nodes) {
    await load(xml);
    const sesudah = await load(await call<string>("wear", { slot: `Jewel ${node}`, text: jewelBagus }));
    semua.push(weigh({ before, after: sesudah.stats, dps: { before: dps, after: sesudah.dps } }, "seimbang").score);
  }
  const [terbaik] = nilai(r).slots;
  assert.equal(terbaik.score, Math.max(...semua), JSON.stringify(semua));
  assert.match(terbaik.notes.join(), /2 Jewel Socket lain hasilnya lebih rendah\./);
});

test("flask: jumlah, kecepatan, dan berapa kali bisa dipakai", async () => {
  await load(pakai(kuat, "Flask 1", flask));
  const r = await compare(flaskBagus);
  assert.deepEqual(r.slots, []);
  const { kind, now, then } = r.flask!;
  assert.equal(kind, "Life");
  assert.deepEqual([now!.amount, now!.uses], [50, 6]);
  assert.ok(then.amount > 100 && then.uses >= 6, JSON.stringify(then));
  assert.deepEqual(then.others, ["Grants 20% of Life Recovery to Minions"]);
  const v = nilai(r).slots[0];
  assert.deepEqual([v.verdict, v.slot, v.replaces], ["PAKAI", "Life Flask", "Lesser Life Flask"]);
  assert.match(v.reasons.join("; "), /Life yang dipulihkan 50 → \d+/);
  assert.match(v.notes.join("; "), /Tidak masuk nilai: Grants 20% of Life Recovery to Minions/);
  // The other way around.
  await load(pakai(kuat, "Flask 1", flaskBagus));
  assert.equal(nilai(await compare(flask)).slots[0].verdict, "LEWATI");
  // The same one.
  await load(pakai(kuat, "Flask 1", flask));
  const sama = nilai(await compare(flask)).slots[0];
  assert.deepEqual([sama.verdict, sama.score], ["TERGANTUNG", 0]);
});

test("flask: slot kosong, level kurang, dan mana flask", async () => {
  await load(pakai(kuat, "Flask 1", null));
  assert.deepEqual([nilai(await compare(flask)).slots[0]].map((v) => [v.verdict, v.replaces]), [["PAKAI", null]]);
  assert.equal(nilai(await compare(flaskBagus), 8).slots[0].verdict, "SIMPAN");
  const mana = flask.replace("Life Flasks", "Mana Flasks").replace("Lesser Life Flask", "Lesser Mana Flask").replace("Recovers 50 Life", "Recovers 50 Mana");
  const r = await compare(mana);
  assert.equal(r.flask!.kind, "Mana");
  assert.equal(nilai(r).slots[0].slot, "Mana Flask");
});

test("charm: hanya dibandingkan dengan charm sejenis", async () => {
  await load(pakai(kuat, "Charm 1", charm));
  const lebihLama = charm.replace("Rarity: Normal", "Rarity: Magic").replace("15% increased Duration", "40% increased Duration");
  const r = await compare(lebihLama);
  assert.equal(r.charm!.worn.length, 1);
  const v = nilai(r).slots[0];
  assert.equal(v.replaces, r.charm!.worn[0].name);
  assert.ok(["PAKAI", "TERGANTUNG"].includes(v.verdict) && v.score > 0, JSON.stringify([v, r.charm]));
  const lain = nilai(await compare(charm.replace("Thawing Charm", "Antidote Charm"))).slots[0];
  assert.equal(lain.verdict, "TERGANTUNG");
  assert.match(lain.reasons.join("; "), /Beda jenis dengan charm-mu/);
});

test("charm: masih ada tempat kosong", async () => {
  await load(pakai(kuat, "Charm 1", null));
  const r = await compare(charm);
  const v = nilai(r).slots[0];
  assert.deepEqual([r.charm!.worn, v.verdict, v.replaces], [[], r.charm!.limit > 0 ? "PAKAI" : "TERGANTUNG", null]);
});
