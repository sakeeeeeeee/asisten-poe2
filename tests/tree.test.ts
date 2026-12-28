import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, cropFor, invert, type Light, NAME_PLACE, project, throughCorners } from "../app/ui/tree.ts";

// The opening: where the name is on the stone, and how far the light may go.

test("dari bidang nama ke gambar dan kembali lagi", () => {
  const ke = throughCorners(NAME_PLACE);
  const sudut = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
  sudut.forEach(([u, v], i) => project(ke, u, v).forEach((n, j) => assert.ok(Math.abs(n - NAME_PLACE[i][j]) < 1e-9, `sudut ${i}`)));
  const balik = invert(ke);
  for (const [u, v] of [[0.1, 0.2], [0.5, 0.5], [0.93, 0.71]]) {
    const [x, y] = project(balik, ...project(ke, u, v));
    assert.ok(Math.abs(x - u) < 1e-9 && Math.abs(y - v) < 1e-9, `${x}, ${y}`);
  }
});

test("gambar memenuhi jendela tanpa berubah bentuk", () => {
  for (const [lebar, tinggi] of [[480, 760], [1280, 800], [2560, 1080]]) {
    const [x, y, w, h] = cropFor(lebar, tinggi);
    assert.ok(x >= 0 && y >= 0 && x + w <= 1 + 1e-9 && y + h <= 1 + 1e-9, `${lebar} x ${tinggi}`);
    assert.ok(Math.abs((w * 1.6) / h - lebar / tinggi) < 1e-9, `${lebar} x ${tinggi}`);
    assert.ok(Math.abs(x + w / 2 - 0.5) < 1e-9 && Math.abs(y + h / 2 - 0.5) < 1e-9, "di tengah");
  }
});

test("cahaya menunggu di depan tahap yang belum selesai, dan tidak pernah mundur", () => {
  const cahaya: Light = { tree: -0.06, name: -0.05 };
  const jalan = (tahap: 0 | 1 | 2, detik: number, langkah = 1 / 60) => {
    for (let t = 0; t < detik; t += langkah) {
      const sebelum = cahaya.tree;
      advance(cahaya, tahap, langkah);
      assert.ok(cahaya.tree >= sebelum);
    }
    return cahaya.tree;
  };
  assert.ok(jalan(0, 60) < 0.5, "mesin belum siap");
  assert.ok(cahaya.name < 0);
  assert.ok(jalan(1, 60) < 0.78, "karakter belum siap");
  assert.ok(cahaya.name < 0, "namanya belum menyala");
  jalan(2, 0.4);
  assert.ok(cahaya.name > 0.9, `namanya menyala: ${cahaya.name}`);
  // Pictures that come late, or not at all for a while, make no difference.
  const lambat: Light = { tree: -0.06, name: -0.05 };
  advance(lambat, 0, 30);
  assert.ok(lambat.tree < 0.5);
});
