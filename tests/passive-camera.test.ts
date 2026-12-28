import assert from "node:assert/strict";
import { test } from "node:test";
import { type Camera, clampCamera, fit, nearest, toScreen, toTree, zoomAt } from "../app/ui/passives/camera.ts";
import { colourOf } from "../app/ui/passives/colours.ts";

// Moving around in the passive tree.

const size = { width: 800, height: 600 };
const dekat = (a: number[], b: number[]) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-6, `${a} dan ${b}`));

test("dari pohon ke layar dan kembali", () => {
  const camera: Camera = { x: 1000, y: -500, zoom: 0.2 };
  dekat(toScreen(camera, size, 1000, -500), [400, 300]);
  dekat(toScreen(camera, size, 1500, -500), [500, 300]);
  dekat(toTree(camera, size, ...toScreen(camera, size, 123, 456)), [123, 456]);
});

test("zoom menahan titik di bawah kursor", () => {
  const camera: Camera = { x: 1000, y: -500, zoom: 0.1 };
  const titik = toTree(camera, size, 650, 90);
  const lebihDekat = zoomAt(camera, size, 650, 90, 2);
  assert.equal(lebihDekat.zoom, 0.2);
  dekat(toScreen(lebihDekat, size, ...titik), [650, 90]);
});

test("zoom dan geser ada batasnya", () => {
  const box = { left: -10_000, top: -10_000, right: 10_000, bottom: 10_000 };
  const semua = fit(box, size, 20);
  assert.equal(semua.zoom, 560 / 20_000);
  dekat([semua.x, semua.y], [0, 0]);
  assert.equal(clampCamera({ x: 0, y: 0, zoom: 0.0001 }, size, box).zoom, semua.zoom, "tidak lebih jauh dari seluruh pohon");
  assert.equal(clampCamera({ x: 0, y: 0, zoom: 9 }, size, box).zoom, 0.6);
  const { x, y } = clampCamera({ x: 99_999, y: -99_999, zoom: 0.1 }, size, box);
  assert.deepEqual([x, y], [10_000, -10_000]);
});

test("yang dekat kelihatan utuh, tapi tidak terlalu besar", () => {
  const satu = fit({ left: 100, top: 100, right: 100, bottom: 100 }, size, 60);
  assert.ok(satu.zoom <= 0.3);
  dekat([satu.x, satu.y], [100, 100]);
});

test("di bawah tombol dan kotak cari ada tempat kosong", () => {
  const camera = fit({ left: 0, top: 0, right: 4000, bottom: 4000 }, size, { side: 50, top: 60, bottom: 100 });
  const [, atas] = toScreen(camera, size, 0, 0), [, bawah] = toScreen(camera, size, 4000, 4000);
  dekat([atas, bawah], [60, 500]);
});

test("titik terdekat dari kursor, yang besar lebih mudah kena", () => {
  const nodes = [{ id: 1, x: 0, y: 0, kind: "Normal" }, { id: 2, x: 100, y: 0, kind: "Notable" }, { id: 3, x: 5000, y: 0, kind: "Normal" }] as const;
  const pada = (x: number, y: number, zoom = 0.2) => nearest(nodes, x, y, zoom)?.id ?? null;
  assert.equal(pada(5, 5), 1);
  assert.equal(pada(110, 10), 2);
  assert.equal(pada(2500, 0), null);
  // Far away a finger or a mouse still has some room.
  assert.equal(pada(5000 + 250, 0, 0.03), 3);
});

test("warna menurut jenis efeknya", () => {
  const nama = (...stats: string[]) => colourOf(stats).name;
  assert.equal(nama("15% increased Cold Damage"), "cold");
  assert.equal(nama("Gain 5% of Damage as Extra Lightning Damage"), "lightning");
  assert.equal(nama("20% increased Critical Hit Chance"), "crit");
  assert.equal(nama("24% increased Evasion Rating"), "evasion");
  assert.equal(nama("10% increased Attack Damage"), "attack");
  assert.equal(nama("+5 to any Attribute"), "other");
  assert.equal(nama(), "other");
});
