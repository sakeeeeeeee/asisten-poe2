import assert from "node:assert/strict";
import { test } from "node:test";
import { judgeFuture, killTime, neededDps, pickLevels, pointsAt } from "../app/core/future.ts";
import type { FutureStop, Unmet } from "../app/core/types.ts";

// Until which level the gear of now is good enough.

const stop = (level: number, dps: number | null, life: number, hits = 3, unmet: Unmet[] = []): FutureStop => ({ level, act: 2, dps, life, hits, gemLevel: 5, unmet });
const kurang = (what: "Int" | "Dex", needs: number, has: number, item = "Ice Strike"): Unmet => ({ what, needs, has, item });

test("level yang dilihat: sampai akhir campaign, atau dua puluh level ke depan", () => {
  const muda = pickLevels(19);
  assert.deepEqual([muda[0], muda.at(-1)], [19, 65]);
  assert.ok(muda.length <= 15 && muda.every((one, i) => i === 0 || one > muda[i - 1]), muda.join());
  assert.deepEqual([pickLevels(60)[0], pickLevels(60).at(-1)], [60, 80]);
  assert.deepEqual(pickLevels(98), [98, 99, 100]);
  assert.deepEqual(pickLevels(100), []);
  assert.deepEqual([pickLevels(1).at(-1), pickLevels(1).length <= 15], [65, true]);
});

test("satu passive untuk setiap level, sampai jalannya habis", () => {
  const nodes = [11, 12, 13];
  assert.deepEqual([19, 20, 22, 40].map((level) => pointsAt(level, 19, nodes)), [0, 1, 3, 3]);
});

test("waktu membunuh, dan DPS yang dibutuhkan supaya tetap secepat sekarang", () => {
  const now = stop(19, 200, 300);
  assert.equal(killTime(now), 1.5);
  assert.equal(neededDps(stop(30, 250, 900), now), 600);
  assert.equal(neededDps(now, now), 200);
  assert.deepEqual([killTime(stop(19, null, 300)), killTime(stop(19, 0, 300)), neededDps(stop(30, 5, 9), stop(19, null, 300))], [null, null, null]);
});

test("kapan gear mulai ketinggalan, kapan satu pukulan membunuh, dan apa yang kurang", () => {
  const stops = [stop(19, 100, 100, 3.2), stop(25, 100, 140, 2), stop(31, 100, 160, 1.1), stop(40, 100, 400, 0.9, [kurang("Int", 46, 41)]), stop(65, 100, 900, 0.5, [kurang("Int", 62, 41), kurang("Dex", 80, 50)])];
  const { slower, atEnd, deadly, lacking } = judgeFuture(stops);
  assert.deepEqual([slower, atEnd, deadly, lacking], [{ level: 31, times: 1.6 }, 9, { level: 40, isNow: false }, { level: 40, what: "Int", needs: 46, has: 41, item: "Ice Strike" }]);
});

test("yang masih cukup, yang sudah gawat sekarang, dan yang tidak punya angka", () => {
  assert.deepEqual(judgeFuture([stop(60, 100, 100), stop(80, 400, 500)]), { slower: null, atEnd: 1.25, deadly: null, lacking: null });
  assert.deepEqual(judgeFuture([stop(60, 100, 100, 0.8), stop(80, 400, 400, 0.5)]).deadly, { level: 60, isNow: true });
  const { slower, atEnd } = judgeFuture([stop(60, null, 100), stop(80, null, 500)]);
  assert.deepEqual([slower, atEnd], [null, null]);
  // "1,0" on the screen is still one whole hit.
  assert.equal(judgeFuture([stop(60, 1, 1, 3), stop(70, 1, 1, 0.96)]).deadly, null);
  // What was lacking already is not news.
  assert.equal(judgeFuture([stop(60, 1, 1, 3, [kurang("Int", 50, 40)]), stop(70, 1, 1, 3, [kurang("Int", 60, 40)])]).lacking, null);
});
