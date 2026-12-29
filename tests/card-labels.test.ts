import assert from "node:assert/strict";
import { test } from "node:test";
import { type Box, placeLabels } from "../app/core/card-labels.ts";

// Where the names of the passives go on the card.

const kena = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const kotak: Box = { x: 100, y: 50, width: 480, height: 400 };

test("satu nama ditulis dekat titiknya, dan tidak di atas garisnya", () => {
  const garis = Array.from({ length: 30 }, (_, i) => ({ x: 200 + i * 5, y: 250 }));
  const [satu] = placeLabels([{ x: 270, y: 250, width: 160 }], garis, kotak, []);
  assert.ok(satu && garis.every(({ x, y }) => !kena(satu, { x, y, width: 1, height: 1 })), JSON.stringify(satu));
  assert.ok(Math.hypot(satu.x + 80 - 270, satu.y + 16 - 250) < 90);
});

test("nama tidak pernah bertumpuk atau keluar, juga saat terlalu banyak", () => {
  let seed = 7;
  const acak = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const titik = Array.from({ length: 40 }, () => ({ x: 100 + acak() * 480, y: 50 + acak() * 400, width: 120 + acak() * 160 }));
  const judul: Box = { x: 100, y: 50, width: 190, height: 50 };
  const hasil = placeLabels(titik, titik, kotak, [judul]);
  assert.equal(hasil.length, titik.length);
  const ada = hasil.filter((one) => one !== null);
  assert.ok(ada.length >= 4 && ada.length < 40, String(ada.length));
  for (const [i, a] of ada.entries()) {
    assert.ok(a.x >= kotak.x && a.x + a.width <= kotak.x + kotak.width && a.y >= kotak.y && a.y + a.height <= kotak.y + kotak.height, JSON.stringify(a));
    assert.ok(!kena(a, judul) && ada.slice(i + 1).every((b) => !kena(a, b)), `${JSON.stringify(a)}`);
  }
});

test("nama yang lebih lebar dari tempatnya tidak ditulis", () => {
  assert.deepEqual(placeLabels([{ x: 300, y: 200, width: 900 }], [], kotak, []), [null]);
});
