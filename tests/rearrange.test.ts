import assert from "node:assert/strict";
import { test } from "node:test";
import { newSearch, pickOptions, searchTrees } from "../app/core/rearrange.ts";
import { AppError } from "../app/core/errors.ts";
import type { BuildChange, Direction, Inspected, LevelUpNumbers, LevelUpTrial, PassiveTree, Rearrangement, Stats, TreeNode } from "../app/core/types.ts";

import type { EngineService } from "../app/engine/service.ts";
import { Rearranging } from "../app/rearranging.ts";

// Finding a better place for the points that the character has: on small trees, where every possibility can be tried.

type Efek = { dps?: number; tahan?: number; dex?: number };
type Kecil = { tree: PassiveTree; efek: Map<number, Efek> };
const HITS = ["Physical", "Fire", "Cold", "Lightning", "Chaos"];
const stats = (x: number) => Object.fromEntries(HITS.map((t) => [`${t}MaximumHitTaken`, x])) as Stats;

/** links: from the later one to the earlier one. 1 is where the class starts. */
function pohon(nodes: (Partial<TreeNode> & { id: number; links: number[]; efek?: Efek })[], taken: (number | { id: number; set: number })[]): Kecil {
  return {
    efek: new Map(nodes.map(({ id, efek }) => [id, efek ?? {}])),
    tree: {
      className: "Monk", ascendancy: "None", start: 1, ascendancyStart: null, lines: [],
      taken: taken.map((one) => (typeof one === "number" ? { id: one, set: 0 } : one)),
      nodes: [{ id: 1, x: 0, y: 0, kind: "ClassStart", name: "Monk", stats: [], links: [] }, ...nodes.map(({ efek, ...node }): TreeNode => ({
        x: node.id, y: 0, kind: "Normal", name: `n${node.id}`, stats: efek ? [`dps ${efek.dps ?? 0} tahan ${efek.tahan ?? 0}${efek.dex ? ` +${efek.dex} to Dexterity` : ""}`] : [], ...node,
      }))],
    },
  };
}
/** Damage adds up, like most of it does in the game. butuh: how much Dexterity the gear needs. */
function hitung({ tree, efek }: Kecil, ids: Iterable<number>): { dps: number; tahan: number; dex: number } {
  const jumlah = { dps: 100, tahan: 1000, dex: 0 };
  for (const id of ids) {
    const e = efek.get(id) ?? {};
    jumlah.dps += e.dps ?? 0, jumlah.tahan += 10 * (e.tahan ?? 0), jumlah.dex += e.dex ?? 0;
  }
  return jumlah;
}
function jawab(kecil: Kecil, { butuh = 0, tanpaDps = false } = {}) {
  const punya = kecil.tree.taken.map(({ id }) => id);
  const awal = hitung(kecil, punya);
  return (trials: LevelUpTrial[]) => trials.map(({ nodes = [], without = [] }): LevelUpNumbers | { error: string } => {
    if (nodes.length + without.length === 0 || nodes.some((id) => punya.includes(id)) || without.some((id) => !punya.includes(id))) return { error: "no such passive" };
    const kini = hitung(kecil, [...punya.filter((id) => !without.includes(id)), ...nodes]);
    const dps = (value: number) => ({ kind: "skill", value: tanpaDps ? null : value });
    return {
      before: stats(awal.tahan), after: stats(kini.tahan), dps: { before: dps(awal.dps), after: dps(kini.dps) }, ehp: { before: awal.tahan, after: kini.tahan },
      unmet: kini.dex < butuh ? [{ what: "Dex", needs: butuh, has: kini.dex, item: "Bow" }] : [], mana: null, skillBlocked: null, resistCaps: {},
    } as unknown as LevelUpNumbers;
  });
}
/** The same numbers every time. */
function acak(benih: number): () => number {
  return () => ((benih = (benih * 16807) % 2147483647) - 1) / 2147483646;
}
function cari(kecil: Kecil, direction: Direction, opsi: { butuh?: number; tanpaDps?: boolean; benih?: number } = {}): { pilihan: Rearrangement[]; tried: number } {
  const search = newSearch();
  const tanya = jawab(kecil, opsi);
  const langkah = searchTrees(kecil.tree, direction, search, acak(opsi.benih ?? 1));
  let next = langkah.next();
  while (!next.done) next = langkah.next(tanya(next.value));
  assert.equal(search.part, 1);
  const pilihan = pickOptions(kecil.tree, search);
  // Going on never finds less.
  const lagi = searchTrees(kecil.tree, direction, search, acak(99));
  for (let next = lagi.next(); !next.done; ) next = lagi.next(tanya(next.value));
  assert.ok((pickOptions(kecil.tree, search).at(-1)?.end.dps ?? 0) >= (pilihan.at(-1)?.end.dps ?? 0));
  return { pilihan, tried: search.tried };
}

/** Whether all of these hang together from the start on. */
function utuh({ tree }: Kecil, ids: Set<number>): boolean {
  const sampai = new Set([1]);
  for (const id of sampai) for (const n of tree.nodes) {
    const tetangga = n.id === id ? n.links : n.links.includes(id) ? [n.id] : [];
    for (const lain of tetangga) if (ids.has(lain)) sampai.add(lain);
  }
  return [...ids].every((id) => sampai.has(id));
}
/** What the player would do in the game: one point back at a time, then one point taken at a time. */
function kerjakan(kecil: Kecil, { drop, take }: Rearrangement): Set<number> {
  const punya = new Set(kecil.tree.taken.map(({ id }) => id));
  for (const id of drop) {
    assert.ok(punya.delete(id), `punya ${id}`);
    assert.ok(utuh(kecil, punya), `melepas ${id} memutus yang lain`);
  }
  for (const id of take) {
    assert.ok(!punya.has(id));
    punya.add(id);
    assert.ok(utuh(kecil, punya), `${id} belum tersambung`);
  }
  assert.equal(punya.size, kecil.tree.taken.length, "poinnya tetap");
  return punya;
}

/** start - 2 - 3(weak) and start - 4 - 5(strong): the points have to go to the other side. */
const DUA_SISI = () => pohon([
  { id: 2, links: [1], efek: { dps: 1 } }, { id: 3, links: [2], kind: "Notable", efek: { dps: 5 } },
  { id: 4, links: [1], efek: { dps: 2 } }, { id: 5, links: [4], kind: "Notable", efek: { dps: 40 } },
], [2, 3]);

test("poin pindah ke tempat yang lebih baik, dan urutannya bisa dikerjakan di game", () => {
  const kecil = DUA_SISI();
  const { pilihan } = cari(kecil, "sakit");
  assert.deepEqual(pilihan.map(({ drop, take }) => [drop, take]), [[[3, 2], [4, 5]]]);
  assert.deepEqual(pilihan[0].end, { dps: 142, ehp: 1000 });
  assert.deepEqual(kerjakan(kecil, pilihan[0]), new Set([4, 5]));
});

test("tidak ada yang turun: yang lebih sakit tapi lebih rapuh tidak diusulkan", () => {
  const rapuh = pohon([{ id: 2, links: [1], efek: { tahan: 5 } }, { id: 3, links: [1], efek: { dps: 50 } }], [2]);
  for (const direction of ["sakit", "dua", "tahan"] as const) assert.deepEqual(cari(rapuh, direction).pilihan, [], direction);
  const dua = pohon([{ id: 2, links: [1], efek: { tahan: 5 } }, { id: 3, links: [1], efek: { dps: 1 } }, { id: 4, links: [1], efek: { dps: 20, tahan: 6 } }], [2, 3]);
  assert.deepEqual(cari(dua, "tahan").pilihan.map(({ drop, take }) => [drop, take]), [[[3], [4]]]);
});

test("syarat attribute untuk gear tetap terpenuhi", () => {
  const kecil = pohon([
    { id: 2, links: [1], isAttribute: true, efek: { dex: 10 } }, { id: 3, links: [1], isAttribute: true, efek: { dex: 10 } }, { id: 4, links: [1], efek: { dps: 1 } },
    { id: 5, links: [1], efek: { dps: 30 } }, { id: 6, links: [1], efek: { dps: 20 } }, { id: 7, links: [1], efek: { dps: 10 } },
  ], [2, 3, 4]);
  const bebas = cari(kecil, "sakit").pilihan.at(-1)!;
  assert.equal(bebas.drop.length, 3);
  const { drop, take } = cari(kecil, "sakit", { butuh: 10 }).pilihan.at(-1)!;
  assert.deepEqual([drop.length, new Set(take), drop.includes(4)], [2, new Set([5, 6]), true]);
});

test("keystone, soket, poin weapon set, dan yang tersambung lewat jewel tidak dipindah", () => {
  const kecil = pohon([
    { id: 2, links: [1], efek: { dps: 1 } }, { id: 3, links: [2], kind: "Keystone", efek: { dps: 1 } }, { id: 4, links: [1], efek: { dps: 1 } }, { id: 5, links: [4], kind: "Socket" },
    { id: 6, links: [1], efek: { dps: 1 } }, { id: 7, links: [6], efek: { dps: 1 } }, { id: 8, links: [1] }, { id: 9, links: [8], efek: { dps: 1 } },
    { id: 10, links: [1], efek: { dps: 1 } }, { id: 11, links: [1], efek: { dps: 9 } }, { id: 12, links: [1], kind: "Keystone", efek: { dps: 500 } }, { id: 13, links: [1], isClosed: true, efek: { dps: 500 } },
  ], [2, 3, 4, 5, 6, { id: 7, set: 1 }, 9, 10]);
  assert.deepEqual(cari(kecil, "sakit").pilihan.map(({ drop, take }) => [drop, take]), [[[10], [11]]]);
});

test("beberapa pilihan: makin banyak poin yang pindah, makin besar hasilnya", () => {
  const nodes = [2, 3, 4, 5, 6, 7, 8, 9].map((id) => ({ id, links: [1], efek: { dps: 1 } }));
  const baru = [30, 14, 8, 5, 4, 3, 2.5, 2].map((dps, i) => ({ id: 20 + i, links: [1], efek: { dps } }));
  const kecil = pohon([...nodes, ...baru], nodes.map(({ id }) => id));
  const { pilihan } = cari(kecil, "sakit");
  assert.ok(pilihan.length >= 2 && pilihan.length <= 3);
  assert.deepEqual(pilihan.map(({ take }) => take.length), pilihan.map(({ take }) => take.length).toSorted((a, b) => a - b));
  assert.ok(pilihan.every(({ end }, i) => i === 0 || end.dps! > pilihan[i - 1].end.dps!));
  assert.ok(pilihan[0].take.includes(20) && pilihan[0].take.length <= 3, JSON.stringify(pilihan[0]));
});

test("tanpa passive, tanpa yang lebih baik, dan tanpa angka DPS", () => {
  assert.deepEqual(cari(pohon([{ id: 2, links: [1], efek: { dps: 9 } }], []), "sakit"), { pilihan: [], tried: 0 });
  assert.deepEqual(cari(pohon([{ id: 2, links: [1], efek: { dps: 9 } }, { id: 3, links: [1], efek: { dps: 1 } }], [2]), "sakit").pilihan, []);
  const tahan = pohon([{ id: 2, links: [1], efek: { tahan: 1 } }, { id: 3, links: [1], efek: { tahan: 9 } }], [2]);
  assert.deepEqual(cari(tahan, "sakit", { tanpaDps: true }).pilihan.map(({ take, end }) => [take, end.dps]), [[[3], null]], "lalu ketahanan yang dicari");
});

test("pilihan yang ditolak PoB atau tidak menepati janjinya tidak ditampilkan, dan yang lain tetap", async () => {
  const lama = [2, 3, 4, 5, 6, 7, 8, 9].map((id) => ({ id, links: [1], efek: { dps: 1 } }));
  const baru = [30, 14, 8, 5, 4, 3, 2.5, 2].map((dps, i) => ({ id: 20 + i, links: [1], efek: { dps } }));
  const kecil = pohon([...lama, ...baru], lama.map(({ id }) => id));
  const semua = cari(kecil, "sakit").pilihan;
  const jalankan = async (tolak: (change: BuildChange) => boolean, sungguhan: number) => {
    const mesin = {
      tryLevelUp: async (trials: LevelUpTrial[]) => jawab(kecil)(trials),
      editBuild: async ([lepas, ambil]: BuildChange[]) => {
        if (tolak(lepas)) throw new AppError("bad_change", "another passive goes with it");
        return JSON.stringify(ambil.takeAll);
      },
    } as unknown as EngineService;
    const buka = async (xml: string) => {
      const dps = hitung(kecil, [...kecil.tree.taken.map(({ id }) => id).slice(JSON.parse(xml).length), ...JSON.parse(xml)]).dps * sungguhan;
      return { info: { dps: { kind: "skill", value: dps } } } as Inspected;
    };
    const pencari = new Rearranging(mesin, kecil.tree, "sakit", buka, acak(1));
    for (;;) {
      const { isDone, options } = await pencari.advance(false);
      if (isDone) return options.map(({ drop }) => drop.length);
    }
  };
  const poin = semua.map(({ drop }) => drop.length);
  assert.ok(poin.length >= 2);
  assert.deepEqual(await jalankan(() => false, 1), poin);
  assert.deepEqual(await jalankan(({ refundAll }) => refundAll!.length === poin.at(-1), 1), poin.slice(0, -1));
  assert.deepEqual(await jalankan(() => false, 0.9), []);
});

test("sama bagusnya dengan mencoba semua kemungkinan", () => {
  for (let benih = 1; benih <= 12; benih++) {
    const r = acak(benih * 977);
    // A tree with some loops: most effects are small, and some nodes are only on the way.
    const nodes = Array.from({ length: 15 }, (_, i) => {
      const id = i + 2;
      const links = [1 + Math.floor(r() * Math.min(id - 1, 9))];
      if (r() < 0.35 && id > 4) links.push(2 + Math.floor(r() * (id - 3)));
      const efek = r() < 0.3 ? undefined : { dps: Math.round(r() * 20), tahan: Math.round(r() * 8) };
      return { id, links: [...new Set(links)].filter((l) => l < id), efek };
    });
    const punya: number[] = [];
    for (const { id, links } of nodes) if (punya.length < 5 && links.some((l) => l === 1 || punya.includes(l))) punya.push(id);
    const kecil = pohon(nodes, punya);
    const awal = hitung(kecil, punya);
    let terbaik = awal.dps;
    const ids = nodes.map(({ id }) => id);
    for (let bit = 0; bit < 1 << ids.length; bit++) {
      const pilih = ids.filter((_, i) => bit & (1 << i));
      if (pilih.length !== punya.length) continue;
      const hasil = hitung(kecil, pilih);
      const tetap = new Set(pilih.filter((id) => punya.includes(id)));
      if (hasil.dps > terbaik && hasil.tahan >= awal.tahan && utuh(kecil, new Set(pilih)) && utuh(kecil, tetap)) terbaik = hasil.dps;
    }
    const { pilihan, tried } = cari(kecil, "sakit", { benih });
    for (const satu of pilihan) assert.deepEqual(hitung(kecil, kerjakan(kecil, satu)).dps, satu.end.dps);
    const dapat = pilihan.at(-1)?.end.dps ?? awal.dps;
    // A gain of less than one percent is not worth the gold.
    assert.ok(dapat === terbaik || terbaik / awal.dps < 1.011, `benih ${benih}: ${dapat}, padahal bisa ${terbaik} (${tried} percobaan)`);
  }
});
