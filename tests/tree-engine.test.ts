import assert from "node:assert/strict";
import { test } from "node:test";
import type { BuildChange, FoundPassive, LevelUp, LevelUpNumbers, LevelUpTrial, PassiveTree } from "../app/core/types.ts";
import { makeGraph, pathTo, reach } from "../app/core/passive-tree.ts";
import { useEngine } from "./compare-helpers.ts";
import { dukung, kuat } from "./fixtures/builds.ts";

// The whole tree, and the ways in it: what the app finds itself has to be what PoB would take.

const { call, load } = useEngine();
const pohon = () => call<PassiveTree>("passiveTree");
const ubah = (...changes: BuildChange[]) => call<string>("editBuild", { changes });
const coba = (...trials: LevelUpTrial[]) => call<(LevelUpNumbers | { error: string })[]>("tryLevelUp", { trials });
const angka = (r: LevelUpNumbers | { error: string }) => {
  assert.ok("after" in r, JSON.stringify(r));
  return r;
};
const build = dukung(kuat, "Ice Strike", "Rapid Attacks I");
/** A character with some passives, because the example has none. */
async function denganPassive(): Promise<string> {
  await load(build);
  const { passives } = await call<LevelUp>("levelUp");
  const notable = passives.filter((p) => p.kind === "Notable").slice(0, 2);
  return ubah(...notable.map(({ id }) => ({ take: id, attribute: "Dex" as const })));
}

test("isi pohon: titik, garis, dan ascendancy class ini saja", async () => {
  await load(build);
  const { className, start, nodes, lines, taken } = await pohon();
  assert.equal(className, "Monk");
  const jumlah = (kind: string) => nodes.filter((n) => n.kind === kind).length;
  assert.ok(jumlah("Normal") > 3000 && jumlah("Notable") > 900 && jumlah("Keystone") > 20 && jumlah("Socket") > 20, JSON.stringify(["Normal", "Notable", "Keystone", "Socket"].map(jumlah)));
  const id = new Map(nodes.map((n) => [n.id, n]));
  assert.equal(id.size, nodes.length);
  assert.equal(id.get(start)!.kind, "ClassStart");
  assert.deepEqual([...new Set(nodes.flatMap((n) => n.ascendancy ?? []))].sort(), ["Acolyte of Chayula", "Invoker", "Martial Artist"]);
  assert.ok(lines.length > 4000 && lines.every(({ a, b }) => id.has(a) && id.has(b)));
  assert.ok(lines.filter((l) => l.r).length > 1000);
  // A curve really goes through both of its ends.
  for (const { a, b, cx, cy, r } of lines) if (r) for (const n of [id.get(a)!, id.get(b)!]) assert.ok(Math.abs(Math.hypot(n.x - cx!, n.y - cy!) - r) < 4, `${n.name}`);
  assert.ok(nodes.some((n) => n.name === "Concussive Attack" && n.stats.includes("25% increased Attack Damage")));
  assert.deepEqual(taken, []);
  assert.ok(JSON.stringify(await pohon()).length < 2_500_000);
});

test("jarak dan jalur sama dengan PoB, di seluruh pohon", async () => {
  await load(await denganPassive());
  const tree = await pohon();
  assert.ok(tree.taken.length >= 4);
  const graph = makeGraph(tree);
  const sekitar = reach(graph, tree.taken.map(({ id }) => id), 200);
  const pob = await call<Record<string, number>>("pathDistances");
  const beda = tree.nodes.filter((n) => !n.ascendancy && n.kind !== "ClassStart").filter((n) => (sekitar.get(n.id)?.points ?? 0) !== (pob[n.id] ?? 0)).map((n) => `${n.name} ${n.id}: ${sekitar.get(n.id)?.points} dan ${pob[n.id]}`);
  assert.deepEqual(beda.slice(0, 10), [], `${beda.length} berbeda`);
  assert.ok(sekitar.size > 3500);
  for (const [id, { points, path }] of sekitar) assert.ok(path.length === points && path.at(-1) === id);
});

test("jalur dari aplikasi bisa diambil sekaligus, dan nilainya sama dengan percobaannya", async () => {
  const xml = await denganPassive();
  const semula = await load(xml);
  const tree = await pohon();
  assert.deepEqual([...semula.passives].sort(), tree.taken.map(({ id }) => id).sort());
  const graph = makeGraph(tree);
  const punya = tree.taken.map(({ id }) => id);
  const jauh = [...reach(graph, punya, 9)].filter(([id, { points }]) => points >= 6 && graph.nodes.get(id)!.kind === "Notable").slice(0, 3);
  assert.equal(jauh.length, 3);
  for (const [id, { path }] of jauh) {
    const janji = angka((await coba({ nodes: path }))[0]);
    assert.ok(janji.ehp.before > 0 && janji.ehp.after >= janji.ehp.before);
    const baru = await load(await ubah({ takeAll: path, attribute: "Str" }));
    assert.equal(baru.passivePoints, semula.passivePoints + path.length);
    assert.ok(path.every((one) => baru.passives.includes(one)));
    // The attribute that was chosen is not in the trial, and Strength gives nothing to this character but life.
    if (!path.some((one) => graph.nodes.get(one)!.isAttribute)) assert.ok(Math.abs(baru.stats.CombinedDPS - janji.after.CombinedDPS) < 0.01, graph.nodes.get(id)!.name);
    await load(xml);
  }
});

test("percobaan apa saja di pohon, dan yang tidak ada ditolak sendiri", async () => {
  await load(build);
  const tree = await pohon();
  const graph = makeGraph(tree);
  const keystone = tree.nodes.find((n) => n.kind === "Keystone")!;
  const jalan = pathTo(graph, [], keystone.id)!;
  assert.ok(jalan.length > 5);
  const [satu, salah, kosong] = await coba({ nodes: jalan }, { nodes: [1] }, { nodes: [] });
  angka(satu);
  assert.ok("error" in salah && "error" in kosong);
});

test("ascendancy: hanya yang dipilih yang bisa dijangkau", async () => {
  await load(await ubah({ ascendancy: "Invoker" }));
  const tree = await pohon();
  assert.equal(tree.ascendancy, "Invoker");
  const graph = makeGraph(tree);
  const cari = async (kata: string) => (await call<{ passives: FoundPassive[] }>("findPassives", { query: kata })).passives[0];
  const guntur = tree.nodes.find((n) => n.ascendancy === "Invoker" && n.kind === "Notable" && n.name.startsWith("I am the Thunder"))!;
  const jalan = pathTo(graph, tree.taken.map(({ id }) => id), guntur.id)!;
  assert.equal(jalan.length, (await cari("i am the thunder")).points);
  assert.ok(angka((await coba({ nodes: jalan }))[0]).dps.after.value! > 0);
  const lain = tree.nodes.find((n) => n.ascendancy === "Martial Artist" && n.kind === "Notable")!;
  assert.equal(pathTo(graph, tree.taken.map(({ id }) => id), lain.id), null);
});
