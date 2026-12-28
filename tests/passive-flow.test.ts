import assert from "node:assert/strict";
import { test } from "node:test";
import type { Curve } from "../app/ui/passives/draw.ts";
import { lightsOn, makeFlow, pointOn } from "../app/ui/passives/flow.ts";

// The light that runs through the passive tree.

const titik = (id: number, x: number, y: number) => ({ id, x, y }) as Curve["p"];
const [A, B, C, D, E] = [titik(1, 0, 0), titik(2, 100, 0), titik(3, 100, 50), titik(4, 0, 90), titik(5, 500, 500)];
const lurus = (p: Curve["p"], q: Curve["p"]) => ({ a: p.id, b: q.id, p, q, from: 0, to: 0, isBack: false }) as Curve;
const dekat = (a: number[], b: number[]) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-6, `${a} dan ${b}`));

test("cahaya menjauh dari titik awal, juga di garis yang ditulis terbalik", () => {
  const flow = makeFlow([lurus(A, B), lurus(C, B), lurus(D, E)], [1], new Set([2, 3]));
  assert.deepEqual(flow.map(({ isForward, from, length }) => [isForward, from, length]), [[true, 0, 100], [false, 100, 50]]);
  dekat(pointOn(flow[0], 25), [25, 0]);
  dekat(pointOn(flow[1], 0), [100, 0]);
  dekat(pointOn(flow[1], 50), [100, 50]);
});

test("yang tidak tersambung ke titik awal tidak ikut, dan lingkaran memakai jalan terpendek", () => {
  assert.deepEqual(makeFlow([lurus(D, E)], [1], new Set([4, 5])), []);
  const flow = makeFlow([lurus(A, B), lurus(B, C), lurus(C, D), lurus(D, A)], [1], new Set([2, 3, 4]));
  assert.equal(flow.length, 4);
  const [, bc, cd, da] = flow;
  assert.deepEqual([bc.from, cd.from, cd.isForward, da.from, da.isForward], [100, 90, false, 0, false]);
});

test("di garis melengkung cahayanya mengikuti lingkarannya", () => {
  const p = titik(6, 100, 0), q = titik(7, 0, 100);
  const [busur] = makeFlow([{ a: 6, b: 7, p, q, cx: 0, cy: 0, r: 100, from: 0, to: Math.PI / 2, isBack: false } as Curve], [6], new Set([7]));
  dekat([busur.length], [50 * Math.PI]);
  dekat(pointOn(busur, busur.length / 2), [100 * Math.SQRT1_2, 100 * Math.SQRT1_2]);
});

test("cahaya berpindah mulus dari satu garis ke garis berikutnya", () => {
  const [ab, bc] = makeFlow([lurus(A, B), lurus(B, C)], [1], new Set([2, 3]));
  assert.deepEqual([lightsOn(ab, 99, 1000), lightsOn(bc, 99, 1000)], [[99], []]);
  assert.deepEqual([lightsOn(ab, 101, 1000), lightsOn(bc, 101, 1000)], [[], [1]]);
  assert.deepEqual(lightsOn(ab, 70, 40), [30, 70]);
  // The first light has not come this far yet, but one that left a round earlier has.
  assert.deepEqual(lightsOn(bc, 10, 40), [30]);
});
