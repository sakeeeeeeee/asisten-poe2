import assert from "node:assert/strict";
import { appendFile, mkdir, mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { actOf, listPlayers, type LogEvent, progressOf, readLogLine } from "../app/core/game-log.ts";
import { findGameLog, LogFile } from "../app/data/game-log.ts";
import { log, waktu } from "./fixtures/logs.ts";
import { POB_DIR } from "./paths.ts";

const baca = (text: string) => text.split(/\r?\n/).flatMap((line) => readLogLine(line) ?? []);

test("naik level, area, dan poin quest terbaca; sisanya tidak", () => {
  const isi = baca(log([
    ["10:00:00", "login"], ["10:00:05", "area", "G1_town", 15], ["10:10:00", "level", "Budi_ñ", "Monk", 7],
    ["10:11:00", "points", 2], ["10:11:00", "raw", ": You have received 2 Weapon Set Passive Skill Points."],
    ["10:12:00", "raw", ": Trade accepted."], ["10:13:00", "raw", ": AFK mode is now ON. Autoreply \"This player is AFK.\""], ["10:14:00", "slain", "Budi_ñ"],
  ]));
  assert.deepEqual(isi, [
    { at: waktu("10:00:00"), kind: "login" },
    { at: waktu("10:00:05"), kind: "area", area: "G1_town" },
    { at: waktu("10:10:00"), kind: "level", who: "Budi_ñ", className: "Monk", level: 7 },
    { at: waktu("10:11:00"), kind: "points", points: 2 },
    { at: waktu("10:14:00"), kind: "slain", who: "Budi_ñ" },
  ]);
});

test("chat yang meniru baris game diabaikan", () => {
  for (const text of [
    "#Budi: : Budi (Monk) is now level 90", "Budi: : Budi (Monk) is now level 90", "@From Budi: Budi (Monk) is now level 90", "$Budi: You have received 9 Passive Skill Points.",
    "%Budi: Generating level 80 area \"MapCrypt\" with seed 1", "&<TAG> Budi: Budi has been slain.", ": Budi (Monk) is now level 900", ": Budi (Monk) is now level 9 lol",
  ]) assert.deepEqual(baca(log([["10:00:00", "raw", text]])), [], text);
  assert.deepEqual(baca("bukan baris log\n2026/12/28 rusak\n\n"), []);
});

test("setiap area di data PoB memberi act yang benar, dan yang di luar campaign tidak", async () => {
  const lua = await readFile(join(POB_DIR, "Data/WorldAreas.lua"), "utf8");
  const areas = [...lua.matchAll(/worldAreas\["(\w+)"\] = \{(.*?)\n\}/gs)].map(([, id, isi]) => ({ id, act: Number(/\bact = (\d+)/.exec(isi)![1]) }));
  assert.ok(areas.length > 400);
  const dikenal = new Map<number, number>();
  for (const { id, act } of areas) {
    const hasil = actOf(id);
    if (hasil === null) {
      assert.doesNotMatch(id, /^G\d/, id);
      continue;
    }
    assert.equal(hasil, act === 10 ? 7 : act, id);
    dikenal.set(hasil, (dikenal.get(hasil) ?? 0) + 1);
  }
  assert.deepEqual([...dikenal.keys()].sort(), [1, 2, 3, 4, 5, 6, 7]);
  for (const id of ["Conquerors_Prison", "HideoutCave", "Sanctum_1", "Abyss_Hub", "MapHideoutShoreline_Claimable"]) assert.equal(actOf(id), null, id);
});

const satu = baca(log([
  ["10:00:00", "login"], ["10:00:05", "area", "G1_1", 1], ["10:05:00", "level", "Budi", "Monk", 2], ["10:30:00", "points", 2],
  ["11:00:00", "login"], ["11:00:05", "area", "G2_1", 16], ["11:20:00", "level", "Budi", "Monk", 3],
  ["12:00:00", "login"], ["12:00:05", "area", "G3_1", 33], ["12:01:00", "area", "G1_town", 15], ["12:02:00", "points", 1],
]));

test("kemajuan satu karakter: level terakhir, act tertinggi, dan semua poin quest", () => {
  assert.deepEqual(progressOf(satu, "Budi", 0), { level: 3, act: 3, questPoints: 3, readTo: waktu("12:02:00") });
  // What was read before counts for the points only.
  assert.deepEqual(progressOf(satu, "Budi", waktu("11:20:00")), { level: null, act: 3, questPoints: 3, readTo: waktu("12:02:00") });
  assert.deepEqual(progressOf(satu, "Budi", waktu("12:02:00")), { level: null, act: null, questPoints: 3, readTo: waktu("12:02:00") });
  assert.deepEqual(progressOf([], "Budi", 5), { level: null, act: null, questPoints: 0, readTo: 5 });
});

test("yang baru saja ditulis menunggu, supaya baris di detik yang sama tidak terlewat", () => {
  assert.deepEqual(progressOf(satu, "Budi", 0, waktu("11:00:10")), { level: 2, act: 2, questPoints: 2, readTo: waktu("11:00:05") });
});

test("act dan poin dari karakter lain tidak ikut, dan sesi tanpa nama tidak dipakai kalau ada dua karakter", () => {
  const dua = baca(log([
    ["10:00:00", "login"], ["10:00:05", "area", "G1_1", 1], ["10:05:00", "level", "Budi", "Monk", 2],
    ["11:00:00", "login"], ["11:00:05", "area", "MapCrypt", 70], ["11:10:00", "level", "Siti", "Witch", 80], ["11:11:00", "points", 2],
    ["12:00:00", "login"], ["12:00:05", "area", "G4_1", 53],
    ["13:00:00", "login"], ["13:00:05", "area", "G2_1", 16],
  ]));
  assert.deepEqual(progressOf(dua, "Budi", 0), { level: 2, act: 1, questPoints: 0, readTo: waktu("10:05:00") });
  // As soon as the name shows up in that session, what came before in it counts too.
  const lanjut = [...dua, ...baca(log([["13:20:00", "level", "Budi", "Monk", 3]]))];
  assert.deepEqual(progressOf(lanjut, "Budi", waktu("10:05:00")), { level: 3, act: 2, questPoints: 0, readTo: waktu("13:20:00") });
  // Someone else in the party.
  const party = baca(log([["10:00:00", "login"], ["10:00:05", "area", "G2_1", 16], ["10:05:00", "level", "Siti", "Witch", 40], ["10:06:00", "level", "Budi", "Monk", 17]]));
  assert.deepEqual(progressOf(party, "Budi", 0), { level: 17, act: 2, questPoints: 0, readTo: waktu("10:06:00") });
});

test("nama yang dipakai lagi untuk karakter baru dihitung dari awal", () => {
  const lagi = [...satu, ...baca(log([["14:00:00", "login"], ["14:01:00", "area", "G1_1", 1], ["14:05:00", "level", "Budi", "Witch", 2]]))];
  assert.deepEqual(progressOf(lagi, "Budi", 0), { level: 2, act: 1, questPoints: 0, readTo: waktu("14:05:00") });
});

test("nama yang paling mungkin ada di depan", () => {
  const events = baca(log([
    ["10:00:00", "level", "Lama", "Monk", 40], ["10:01:00", "level", "Budi", "Monk", 18], ["10:02:00", "level", "Budi", "Monk", 19], ["10:03:00", "level", "Siti", "Witch", 80], ["10:04:00", "level", "Siti", "Witch", 81], ["10:05:00", "level", "Siti", "Witch", 82],
  ]));
  const daftar = listPlayers(events, ["Monk", "None"], 18);
  assert.deepEqual(daftar.map(({ who }) => who), ["Budi", "Lama", "Siti"]);
  assert.deepEqual(daftar[0], { who: "Budi", className: "Monk", level: 19, at: waktu("10:02:00") });
});

// ---- The file ----

let folder: string;
before(async () => (folder = await mkdtemp(join(tmpdir(), "log é "))));
after(() => rm(folder, { recursive: true, force: true, maxRetries: 5 }));
const tulis = async (path: string, text: string, jam = 0) => {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
  if (jam) await utimes(path, jam, jam);
  return path;
};

test("log dicari di pilihan pemain, Steam, folder Steam lain, dan versi tanpa Steam", async () => {
  const [pf, lain] = [join(folder, "Program Files (x86)"), join(folder, "Disk D")];
  const cari = (chosen: string | null = null) => findGameLog({ chosen, programFiles: [pf, join(folder, "tidak ada")] });
  assert.equal(await cari(), null);
  const tanpaSteam = await tulis(join(pf, "Grinding Gear Games/Path of Exile 2/logs/Client.txt"), "", 1000);
  assert.equal(await cari(), tanpaSteam);
  const steam = await tulis(join(pf, "Steam/steamapps/common/Path of Exile 2/logs/Client.txt"), "", 2000);
  assert.equal(await cari(), steam);
  await tulis(join(pf, "Steam/steamapps/libraryfolders.vdf"), `"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"${lain.replaceAll("\\", "\\\\")}"\n\t}\n}\n`);
  const diD = await tulis(join(lain, "steamapps/common/Path of Exile 2/logs/Client.txt"), "", 3000);
  assert.equal(await cari(), diD);
  const pilihan = await tulis(join(folder, "Pilihanku/Client.txt"), "", 500);
  assert.equal(await cari(pilihan), pilihan);
  assert.equal(await cari(join(folder, "hilang/Client.txt")), diD);
});

const jenis = (events: LogEvent[]) => events.map((e) => (e.kind === "level" ? e.level : e.kind));

test("hanya yang baru yang dibaca, baris yang belum selesai ditunggu, dan log yang diganti dibaca dari awal", async () => {
  const path = await tulis(join(folder, "tumbuh/Client.txt"), log([["10:00:00", "level", "Budi", "Monk", 2]]));
  const file = new LogFile(path);
  assert.equal(await file.read(), true);
  assert.deepEqual(jenis(file.events), [2]);
  assert.equal(await file.read(), false, "tidak ada yang baru");

  const baris = log([["10:10:00", "level", "Budi_ñ", "Monk", 3]]);
  const potong = Buffer.from(baris);
  const tengah = potong.indexOf("ñ") + 1; // In the middle of a letter of two bytes.
  await appendFile(path, potong.subarray(0, tengah));
  await file.read();
  assert.deepEqual(jenis(file.events), [2]);
  await appendFile(path, potong.subarray(tengah));
  assert.equal(await file.read(), true);
  assert.deepEqual(file.events.at(-1), { at: waktu("10:10:00"), kind: "level", who: "Budi_ñ", className: "Monk", level: 3 });

  await writeFile(path, log([["12:00:00", "level", "Budi", "Monk", 9]]));
  await file.read();
  assert.deepEqual(jenis(file.events), [9]);
  await rm(path);
  await assert.rejects(file.read());
});

test("log yang sangat besar dibaca dari belakang, dan tetap cepat", async () => {
  const isi = log([["10:00:00", "raw", "#Orang: apa saja yang ditulis orang di chat, cukup panjang supaya seperti sungguhan"]]);
  const path = await tulis(join(folder, "besar/Client.txt"), log([["09:00:00", "level", "Budi", "Monk", 2]]) + isi.repeat(Math.ceil(70_000_000 / isi.length)) + log([["11:00:00", "level", "Budi", "Monk", 50]]));
  const t = performance.now();
  const file = new LogFile(path);
  await file.read();
  assert.deepEqual(jenis(file.events), [50]);
  assert.ok(performance.now() - t < 3000, `${performance.now() - t} ms`);
});
