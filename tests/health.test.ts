import assert from "node:assert/strict";
import { test } from "node:test";
import { type Health, listChecks, writeReport } from "../app/core/health.ts";
import type { PobStatus } from "../app/core/types.ts";

const pob: PobStatus = { kind: "ok", dir: "C:\\Users\\Rahasia\\pob", version: "0.28.1", isBundled: true };
const mati: Health = {
  data: { hasUnknown: false },
  quick: { isOn: false, problem: null, game: null, copiedAt: null, shownAt: null }, log: { isOn: false, problem: null, writtenAt: null, notedAt: null }, claude: { isAllowed: false, problem: null, readAt: null },
};
const keadaan = (health: Health, dari: PobStatus = pob) => Object.fromEntries(listChecks(dari, health).map(({ name, state }) => [name, state]));
const jam = new Date(2026, 11, 29, 20, 15).getTime();

test("yang mati disebut mati, dengan cara menyalakannya", () => {
  assert.deepEqual(keadaan(mati), { "Mesin hitung": "ok", "Data game": "ok", "Putusan kilat": "off", "Catat otomatis": "off", "Tanya Claude": "off" });
  assert.equal(keadaan(mati, { kind: "missing" })["Mesin hitung"], "problem");
});

test("menyala tapi belum terbukti: menunggu, dan berubah satu per satu", () => {
  const nyala = { ...mati, quick: { ...mati.quick, isOn: true, game: "closed" as const }, log: { ...mati.log, isOn: true } };
  assert.deepEqual(keadaan(nyala), { "Mesin hitung": "ok", "Data game": "ok", "Game dikenali": "waiting", "Ctrl+C di game": "waiting", "Kotak putusan": "waiting", "Log game": "waiting", "Catat otomatis": "waiting", "Tanya Claude": "off" });
  const main = { ...nyala, quick: { ...nyala.quick, game: "front" as const }, log: { ...nyala.log, writtenAt: jam } };
  assert.deepEqual([keadaan(main)["Game dikenali"], keadaan(main)["Ctrl+C di game"], keadaan(main)["Log game"]], ["ok", "waiting", "ok"]);
  const jalan = { ...main, quick: { ...main.quick, copiedAt: jam, shownAt: jam }, log: { ...main.log, notedAt: jam } };
  assert.ok(Object.entries(keadaan(jalan)).every(([name, state]) => state === "ok" || name === "Tanya Claude"));
  assert.match(listChecks(pob, jalan).find(({ name }) => name === "Ctrl+C di game")!.text, /29 Des 2026, 20\.15/);
  // Afterwards the game is closed.
  assert.equal(keadaan({ ...jalan, quick: { ...jalan.quick, game: "closed" } })["Game dikenali"], "ok");
});

test("gear yang belum dikenal berarti game-nya mungkin lebih baru", () => {
  const data = listChecks(pob, { ...mati, data: { hasUnknown: true } }).find(({ name }) => name === "Data game")!;
  assert.equal(data.state, "problem");
  assert.match(data.text, /belum dikenal PoB 0\.28\.1.*Pasang PoB PoE2 yang terbaru/);
});

test("masalah menggantikan rinciannya, dan laporan tidak memuat folder", () => {
  const rusak: Health = { ...mati, quick: { ...mati.quick, isOn: true, problem: "Putusan kilat berhenti sendiri." }, log: { ...mati.log, isOn: true, problem: "Log game tidak ditemukan lagi." } };
  const checks = listChecks(pob, rusak);
  assert.deepEqual(checks.filter(({ state }) => state === "problem").map(({ name }) => name), ["Putusan kilat", "Catat otomatis"]);
  const laporan = writeReport(checks, "0.16.0", "Windows 10.0.26300");
  assert.match(laporan, /^Asisten PoE2 0\.16\.0, Windows 10\.0\.26300\n\[Jalan\] Mesin hitung/);
  assert.match(laporan, /\[Bermasalah\] Catat otomatis: Log game tidak ditemukan lagi\./);
  assert.doesNotMatch(laporan, /Users|Rahasia/);
});
