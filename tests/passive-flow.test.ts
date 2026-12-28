import assert from "node:assert/strict";
import { test } from "node:test";
import type { Curve } from "../app/ui/passives/draw.ts";
import { makeFlow, pointOn } from "../app/ui/passives/flow.ts";

// The light that runs through the passive tree.

const titik = (id: number, x: number, y: number) => ({ id, x, y }) as Curve["p"];
const [A, B, C, D, E] = [titik(1, 0, 0), titik(2, 100, 0), titik(3, 100, 50), titik(4, 0, 90), titik(5, 500, 500)];
const lurus = (p: Curve["p"], q: Curve["p"]) => ({ a: p.id, b: q.id, p, q, from: 0, to: 0, isBack: false }) as Curve;
const dekat = (a: number[], b: number[]) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-6, `${a} dan ${b}`));

test("cahaya menjauh dari titik awal, juga di garis yang ditulis terbalik", () => {
  const { strands: flow, reach, length } = makeFlow([lurus(A, B), lurus(C, B), lurus(D, E)], [1], new Set([2, 3]));
  assert.deepEqual([[...reach], length], [[[1, 0], [2, 100], [3, 150]], 150]);
  assert.deepEqual(flow.map(({ isForward, from, length }) => [isForward, from, length]), [[true, 0, 100], [false, 100, 50]]);
  dekat(pointOn(flow[0], 25), [25, 0]);
  dekat(pointOn(flow[1], 0), [100, 0]);
  dekat(pointOn(flow[1], 50), [100, 50]);
});

test("yang tidak tersambung ke titik awal tidak ikut, dan lingkaran memakai jalan terpendek", () => {
  assert.deepEqual(makeFlow([lurus(D, E)], [1], new Set([4, 5])).strands, []);
  const { strands: flow } = makeFlow([lurus(A, B), lurus(B, C), lurus(C, D), lurus(D, A)], [1], new Set([2, 3, 4]));
  assert.equal(flow.length, 4);
  const [, bc, cd, da] = flow;
  assert.deepEqual([bc.from, cd.from, cd.isForward, da.from, da.isForward], [100, 90, false, 0, false]);
});

test("di garis melengkung cahayanya mengikuti lingkarannya", () => {
  const p = titik(6, 100, 0), q = titik(7, 0, 100);
  const [busur] = makeFlow([{ a: 6, b: 7, p, q, cx: 0, cy: 0, r: 100, from: 0, to: Math.PI / 2, isBack: false } as Curve], [6], new Set([7])).strands;
  dekat([busur.length], [50 * Math.PI]);
  dekat(pointOn(busur, busur.length / 2), [100 * Math.SQRT1_2, 100 * Math.SQRT1_2]);
});

test("jalur baru diukur dari yang sudah dimiliki, jadi cahayanya mulai dari sana", () => {
  // 1 and 2 are taken. Between them nothing has to light up.
  const { strands, reach, length } = makeFlow([lurus(A, B), lurus(B, C), lurus(C, D)], [1, 2], new Set([3, 4]));
  assert.deepEqual(strands.map(({ curve, from }) => [curve.a, curve.b, from]), [[2, 3, 0], [3, 4, 50]]);
  assert.equal(reach.get(3), 50);
  assert.ok(Math.abs(length - 50 - Math.hypot(100, 40)) < 1e-9);
  assert.equal(makeFlow([lurus(A, B)], [1, 2], new Set()).length, 0);
});
