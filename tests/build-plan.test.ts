import assert from "node:assert/strict";
import { test } from "node:test";
import { distinctRoutes, follow, measureAround, planRoutes } from "../app/core/build-plan.ts";
import type { LevelUpNumbers, LevelUpTrial, PassiveTree, Route, Stats, TreeNode } from "../app/core/types.ts";

// Which way through the tree suits the character: worked out on a small tree with made-up effects.

type Efek = { dps?: number; tahan?: number };
/** start - a1 - A(notable) ... Each branch is a chain; the last of each is a notable. */
function pohon(cabang: Record<string, Efek[]>, taken: number[] = []): { tree: PassiveTree; efek: Map<number, Efek>; id: (nama: string) => number } {
  const nodes: TreeNode[] = [{ id: 1, x: 0, y: 0, kind: "ClassStart", name: "Monk", stats: [], links: [] }];
  const efek = new Map<number, Efek>();
  let id = 1;
  for (const [nama, isi] of Object.entries(cabang)) {
    let dari = 1;
    isi.forEach((e, i) => {
      const akhir = i === isi.length - 1;
      nodes.push({ id: ++id, x: id, y: 0, kind: akhir ? (nama.startsWith("K") ? "Keystone" : "Notable") : "Normal", name: akhir ? nama : `kecil ${nama}`, stats: [`efek ${id}`], links: [dari] });
      efek.set(id, e);
      dari = id;
    });
  }
  return {
    tree: { className: "Monk", ascendancy: "None", start: 1, ascendancyStart: null, nodes, lines: [], taken: taken.map((id) => ({ id, set: 0 })) },
    efek, id: (nama) => nodes.find((n) => n.name === nama)!.id,
  };
}
const stats = (x: number) => Object.fromEntries(["Physical", "Fire", "Cold", "Lightning", "Chaos"].map((t) => [`${t}MaximumHitTaken`, x])) as Stats;
/** Damage adds up, like most of it does in the game. */
function jawab(efek: Map<number, Efek>, dasar: { dps: number | null; tahan: number }, hitung?: { n: number }) {
  return (trials: LevelUpTrial[]) => trials.map(({ nodes }): LevelUpNumbers => {
    if (hitung) hitung.n++;
    const jumlah = (apa: keyof Efek) => nodes!.reduce((s, id) => s + (efek.get(id)?.[apa] ?? 0), 0);
    const dps = dasar.dps === null ? null : dasar.dps * (1 + jumlah("dps") / 100), tahan = dasar.tahan * (1 + jumlah("tahan") / 100);
    return {
      before: stats(dasar.tahan), after: stats(tahan), dps: { before: { kind: "skill", value: dasar.dps }, after: { kind: "skill", value: dps } },
      ehp: { before: dasar.tahan, after: tahan }, unmet: [], mana: null, skillBlocked: null, resistCaps: {} as never,
    } as unknown as LevelUpNumbers;
  });
}
function jalankan<R>(langkah: Generator<LevelUpTrial[], R, (LevelUpNumbers | { error: string })[]>, jawab: (t: LevelUpTrial[]) => (LevelUpNumbers | { error: string })[]): R {
  let next = langkah.next();
  while (!next.done) next = langkah.next(jawab(next.value));
  return next.value;
}
function rencanakan(cabang: Record<string, Efek[]>, points: number, { dps = 100, taken = [], hitung }: { dps?: number | null; taken?: number[]; hitung?: { n: number } } = {}) {
  const p = pohon(cabang, taken);
  const tanya = jawab(p.efek, { dps, tahan: 1000 }, hitung);
  const around = jalankan(measureAround(p.tree), tanya);
  return { ...p, around, plan: jalankan(planRoutes(p.tree, around, points), tanya) };
}
const jalur = (routes: Route[]) => Object.fromEntries(routes.map(({ direction, steps }) => [direction, steps.map(({ name }) => name)]));

const TIGA = { Sakit: [{}, { dps: 40 }], Campur: [{}, { dps: 25, tahan: 25 }], Tahan: [{}, { tahan: 40 }] };

test("tiga arah yang berbeda, dengan angka di setiap langkahnya", () => {
  const { plan, id } = rencanakan(TIGA, 2);
  assert.deepEqual(jalur(plan), { sakit: ["Sakit"], dua: ["Campur"], tahan: ["Tahan"] });
  assert.deepEqual(plan[0].steps[0].nodes, [id("Sakit") - 1, id("Sakit")]);
  assert.deepEqual([plan[0].steps[0].dps, plan[0].steps[0].ehp, plan[0].end], [140, 1000, { dps: 140, ehp: 1000 }]);
});

test("jatah poin dipakai untuk yang paling berguna per poin, dan tidak pernah lebih", () => {
  const cabang = { Dekat: [{ dps: 20 }], Jauh: [{}, {}, {}, { dps: 50 }], Murah: [{}, { dps: 24 }] };
  const { plan } = rencanakan(cabang, 3);
  assert.deepEqual(jalur(plan), { sakit: ["Dekat", "Murah"] });
  const poin = (n: number) => rencanakan(cabang, n).plan.map(({ steps }) => steps.flatMap((s) => s.nodes).length);
  assert.deepEqual([poin(1), poin(2), poin(7), poin(40)], [[1], [1], [7], [7]]);
});

test("passive kecil yang sama digabung menjadi satu langkah", () => {
  const { plan, id } = rencanakan({ Rantai: [{ dps: 10 }, { dps: 10 }, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, { dps: 1 }] }, 2);
  assert.deepEqual(plan[0].steps.map(({ name, nodes }) => [name, nodes.length]), [["kecil Rantai", 2]]);
  assert.equal(plan[0].steps[0].id, id("Rantai") - 11);
});

test("keystone tidak disarankan dan tidak dilewati", () => {
  const { tree, efek, id } = pohon({ Keras: [{ dps: 90 }], Biasa: [{ dps: 5 }] });
  tree.nodes.push({ id: 99, x: 0, y: 0, kind: "Notable", name: "Di balik", stats: [], links: [id("Keras")] });
  efek.set(99, { dps: 200 });
  const tanya = jawab(efek, { dps: 100, tahan: 1000 });
  const around = jalankan(measureAround(tree), tanya);
  assert.deepEqual(jalur(jalankan(planRoutes(tree, around, 10), tanya)), { sakit: ["Biasa"] });
});

test("arah yang sama atau kalah di semua hal tidak ditawarkan", () => {
  const arah = (direction: Route["direction"], dps: number | null, ehp: number, nodes: number[]): Route => ({ direction, end: { dps, ehp }, steps: [{ id: nodes.at(-1)!, name: "x", kind: "Notable", nodes, stats: [], dps, ehp, score: 1 }] });
  const nama = (...routes: Route[]) => distinctRoutes(routes).map(({ direction }) => direction);
  assert.deepEqual(nama(arah("sakit", 400, 700, [1]), arah("dua", 300, 900, [2]), arah("tahan", 200, 1100, [3])), ["sakit", "dua", "tahan"]);
  assert.deepEqual(nama(arah("sakit", 400, 700, [1, 2]), arah("dua", 400, 700, [2, 1]), arah("tahan", 200, 1100, [3])), ["sakit", "tahan"]);
  assert.deepEqual(nama(arah("sakit", 400, 900, [1]), arah("dua", 300, 900, [2]), arah("tahan", 200, 1100, [3])), ["sakit", "tahan"]);
  assert.deepEqual(nama(arah("tahan", null, 1100, [3])), ["tahan"]);
  assert.deepEqual(nama({ ...arah("sakit", 1, 1, [1]), steps: [] }), []);
});

test("tanpa angka DPS hanya ketahanan yang bisa direncanakan", () => {
  const { plan, around } = rencanakan(TIGA, 4, { dps: null });
  assert.deepEqual(plan.map(({ direction, end }) => [direction, end.dps]), [["tahan", null]]);
  assert.ok(around.worth.every(({ dps }) => dps === null));
});

test("nilai di sekitar karakter: hanya notable yang berpengaruh", () => {
  const { around, id } = rencanakan({ ...TIGA, Nihil: [{}] }, 2);
  assert.deepEqual(around.worth.map(({ id, points, dps, toughness }) => [id, points, dps, toughness]).sort(), [[id("Campur"), 2, 25, 25], [id("Sakit"), 2, 40, 0], [id("Tahan"), 2, 0, 40]].sort());
});

test("yang sudah pasti kalah tidak dicoba ulang di setiap langkah", () => {
  const cabang = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`N${i}`, [{}, { dps: 60 - i }]]));
  const hitung = { n: 0 };
  const { plan } = rencanakan(cabang, 20, { hitung });
  assert.deepEqual(plan[0].steps.map(({ name }) => name), Array.from({ length: 10 }, (_, i) => `N${i}`));
  assert.ok(hitung.n < 120 + 3 * 10 * 40, `${hitung.n} percobaan`);
});

test("percobaan yang gagal dilewati", () => {
  const { tree, efek, id } = pohon({ Rusak: [{ dps: 90 }], Biasa: [{ dps: 5 }] });
  const asli = jawab(efek, { dps: 100, tahan: 1000 });
  const tanya = (trials: LevelUpTrial[]) => trials.map((t) => (t.nodes!.includes(id("Rusak")) ? { error: "x" } : asli([t])[0]));
  const around = jalankan(measureAround(tree), tanya);
  assert.deepEqual(jalur(jalankan(planRoutes(tree, around, 5), tanya)), { sakit: ["Biasa"] });
  const { tree: kosong } = pohon({});
  const sekitar = jalankan(measureAround(kosong), tanya);
  assert.deepEqual([sekitar.worth, jalankan(planRoutes(kosong, sekitar, 10), tanya)], [[], []]);
});

test("rencana tetap berlaku selama pemain mengikutinya", () => {
  const steps = [{ nodes: [10, 11] }, { nodes: [12] }] as Route["steps"];
  const plan = { had: [1, 2], steps };
  assert.deepEqual(follow(plan, [1, 2]), { isFollowing: true, done: 0, left: steps });
  assert.deepEqual(follow(plan, [2, 1, 10]), { isFollowing: true, done: 0, left: [{ nodes: [11] }, { nodes: [12] }] });
  assert.deepEqual(follow(plan, [1, 2, 10, 11]), { isFollowing: true, done: 1, left: [{ nodes: [12] }] });
  assert.deepEqual(follow(plan, [1, 2, 10, 11, 12]), { isFollowing: true, done: 2, left: [] });
  assert.equal(follow(plan, [1, 2, 77]).isFollowing, false, "passive lain");
  assert.equal(follow(plan, [1]).isFollowing, false, "ada yang dikembalikan");
});
