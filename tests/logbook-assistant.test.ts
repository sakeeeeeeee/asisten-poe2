import assert from "node:assert/strict";
import { appendFile, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { Assistant } from "../app/assistant.ts";
import type { CharacterView } from "../app/core/types.ts";
import { type Komputer, sampai, useKomputer } from "./assistant-helpers.ts";
import { kuat } from "./fixtures/builds.ts";
import { log } from "./fixtures/logs.ts";

// Levels and acts that the app writes down by itself, from a made-up log of the game.

const { komputerBaru, buka } = useKomputer();
const programFiles = (k: Komputer) => join(k.root, "Program Files (x86)");
const logDi = (k: Komputer) => join(programFiles(k), "Steam/steamapps/common/Path of Exile 2/logs/Client.txt");
const logs = (k: Komputer) => ({ logs: { programFiles: [programFiles(k)], intervalMs: 30, settleMs: 0 } });
const karakter = (app: Assistant): CharacterView => app.view.character!;
const keadaan = (app: Assistant) => [karakter(app).info.level, karakter(app).info.act, karakter(app).undo];

async function tulis(k: Komputer, text: string) {
  await mkdir(dirname(logDi(k)), { recursive: true });
  await appendFile(logDi(k), text);
}

/** A Monk of level 20 in Act 1, and a log in which Budi got that far. */
async function siap(): Promise<{ k: Komputer; app: Assistant }> {
  const k = await komputerBaru();
  await k.pasangPob();
  await k.simpan("monk", kuat);
  const app = await buka(k, logs(k));
  await app.ready;
  await app.addCharacter(k.buildPath("monk"));
  await app.confirmSkill({ kind: "skill", name: "Ice Strike", nth: 1 });
  assert.deepEqual(await app.edit([{ level: 20 }, { act: 1 }], "Mulai"), { ok: true });
  await tulis(k, log([["10:00:00", "login"], ["10:00:05", "area", "G1_1", 1], ["10:10:00", "level", "Budi", "Monk", 20]]));
  return { k, app };
}
const ikuti = async (app: Assistant, who = "Budi") => {
  const answer = await app.findPlayers();
  assert.ok(answer.ok, JSON.stringify(answer));
  assert.deepEqual(await app.setLogbook(who), { ok: true });
};
const jeda = (ms = 200) => new Promise((resolve) => setTimeout(resolve, ms));

test("log baru dibaca setelah diminta, dan nama yang cocok ditawarkan", async () => {
  const { k, app } = await siap();
  await tulis(k, log([["10:20:00", "level", "Budi", "Monk", 21]]));
  await jeda();
  assert.deepEqual(keadaan(app), [20, 1, "Mulai"]);
  assert.equal(karakter(app).logbook, null);
  await tulis(k, log([["10:30:00", "level", "Siti", "Witch", 80]]));
  const answer = await app.findPlayers();
  assert.ok(answer.ok);
  assert.deepEqual(answer.players.map(({ who, className, level }) => [who, className, level]), [["Budi", "Monk", 21], ["Siti", "Witch", 80]]);
  await jeda();
  assert.equal(karakter(app).info.level, 20, "belum dipilih");
  assert.match(JSON.stringify(await app.setLogbook("Orang Lain")), /"ok":false/);
});

test("yang terlewat langsung dicatat, lalu naik level dan act baru dicatat sendiri dan bisa dibatalkan", async () => {
  const { k, app } = await siap();
  await tulis(k, log([["10:20:00", "level", "Budi", "Monk", 21]]));
  await ikuti(app);
  assert.deepEqual(keadaan(app), [21, 1, "Naik ke level 21, dari game"]);
  const sebelum = karakter(app).info.stats.FireResist;

  await tulis(k, log([["11:00:00", "area", "G2_1", 16]]));
  await sampai(app, ({ character }) => character!.info.act === 2);
  assert.deepEqual(keadaan(app), [21, 2, "Masuk Act 2, dari game"]);
  assert.equal(karakter(app).info.stats.FireResist, sebelum - 10);
  await tulis(k, log([["11:30:00", "area", "MapCrypt", 65], ["11:31:00", "area", "G1_town", 15], ["11:32:00", "level", "Budi", "Monk", 22], ["11:33:00", "level", "Budi", "Monk", 23]]));
  await sampai(app, ({ character }) => character!.info.level === 23);
  assert.deepEqual(keadaan(app), [23, 7, "Naik ke level 23 dan masuk endgame, dari game"]);

  // Taken back, it stays taken back, also after the app was closed.
  assert.deepEqual(await app.undo(), { ok: true });
  await jeda(300);
  assert.deepEqual(keadaan(app), [21, 2, "Masuk Act 2, dari game"]);
  await app.close();
  const lagi = await buka(k, logs(k));
  await lagi.ready;
  await lagi.idle();
  await jeda(300);
  assert.deepEqual(keadaan(lagi), [21, 2, "Masuk Act 2, dari game"]);
  await tulis(k, log([["12:00:00", "level", "Budi", "Monk", 24]]));
  await sampai(lagi, ({ character }) => character!.info.level === 24);
});

test("yang terjadi selama aplikasi tertutup dicatat saat dibuka, dan log-nya tidak berubah", async () => {
  const { k, app } = await siap();
  await ikuti(app);
  await app.close();
  await tulis(k, log([["13:00:00", "login"], ["13:00:05", "area", "G2_1", 16], ["13:10:00", "level", "Budi", "Monk", 21]]));
  const [isi, { mtimeMs }] = [await readFile(logDi(k), "utf8"), await stat(logDi(k))];
  const lagi = await buka(k, logs(k));
  await lagi.ready;
  await sampai(lagi, ({ character }) => character?.info.level === 21);
  assert.deepEqual(keadaan(lagi), [21, 2, "Naik ke level 21 dan masuk Act 2, dari game"]);
  assert.equal(await readFile(logDi(k), "utf8"), isi);
  assert.equal((await stat(logDi(k))).mtimeMs, mtimeMs);
});

test("level dan act tidak pernah diturunkan, dan karakter lain tidak ikut", async () => {
  const { k, app } = await siap();
  await app.edit([{ level: 30 }, { act: 3 }], "Lebih jauh");
  await ikuti(app);
  await tulis(k, log([["11:00:00", "level", "Budi", "Monk", 21], ["11:01:00", "area", "G2_1", 16], ["11:02:00", "level", "Siti", "Witch", 70]]));
  await jeda(300);
  assert.deepEqual(keadaan(app), [30, 3, "Lebih jauh"]);
});

test("poin passive yang belum dicatat dihitung dari level dan quest", async () => {
  const { k, app } = await siap();
  const { spentPoints, level } = karakter(app).info;
  assert.equal(spentPoints, karakter(app).info.passivePoints, "tanpa passive di weapon set");
  // As many points as the character has used.
  await tulis(k, log([["10:20:00", "points", 9], ["10:21:00", "points", 90 - level + 1]]));
  await ikuti(app);
  assert.equal(karakter(app).logbook!.sparePoints, Math.max(0, level - 1 + 9 + 91 - level - spentPoints));
  const awal = karakter(app).logbook!.sparePoints;
  assert.ok(awal > 0);
  await tulis(k, log([["10:30:00", "points", 2], ["10:40:00", "level", "Budi", "Monk", 21]]));
  await sampai(app, ({ character }) => character!.info.level === 21 && character!.logbook!.sparePoints === awal + 3);
});

test("log yang tidak ada, kosong, dipilih sendiri, dan hilang dikatakan", async () => {
  const { k, app } = await siap();
  await rm(logDi(k));
  assert.match(JSON.stringify(await app.findPlayers()), /Log Path of Exile 2 tidak ditemukan/);
  const lain = join(k.root, "Game lain/Client.txt");
  await mkdir(dirname(lain), { recursive: true });
  await writeFile(lain, log([["10:00:00", "login"]]));
  await app.setGameLog(lain);
  assert.match(JSON.stringify(await app.findPlayers()), /Belum ada baris naik level/);
  await appendFile(lain, log([["10:10:00", "level", "Budi", "Monk", 25]]));
  await ikuti(app);
  assert.equal(karakter(app).info.level, 25);
  assert.equal(karakter(app).logbook!.problem, null);
  await rm(lain);
  await sampai(app, ({ character }) => character!.logbook!.problem !== null);
  assert.match(karakter(app).logbook!.problem!, /tidak ditemukan/);
  await writeFile(lain, log([["11:00:00", "level", "Budi", "Monk", 26]]));
  await sampai(app, ({ character }) => character!.info.level === 26 && character!.logbook!.problem === null);

  // Turned off, nothing is read any more.
  assert.deepEqual(await app.setLogbook(null), { ok: true });
  assert.equal(karakter(app).logbook, null);
  await appendFile(lain, log([["12:00:00", "level", "Budi", "Monk", 27]]));
  await jeda();
  assert.equal(karakter(app).info.level, 26);
});

test("level yang baru dicatat pemain tidak diturunkan oleh baris log yang lebih lama", async () => {
  const { k, app } = await siap();
  await ikuti(app);
  // The log says 21 while the player's own change is still being worked out.
  await tulis(k, log([["11:00:00", "level", "Budi", "Monk", 21]]));
  const sendiri = app.edit([{ level: 30 }], "Level 20 jadi 30");
  await jeda(150);
  assert.deepEqual(await sendiri, { ok: true });
  await app.idle();
  await jeda(300);
  assert.deepEqual(keadaan(app), [30, 1, "Level 20 jadi 30"]);
});

test("impor baru dari PoB dilengkapi lagi dengan act dari log", async () => {
  const { k, app } = await siap();
  await ikuti(app);
  await tulis(k, log([["11:00:00", "area", "G3_1", 33]]));
  await sampai(app, ({ character }) => character!.info.act === 3);
  // PoB guesses the act from the number of passives, and is one behind.
  await jeda(1100);
  await k.simpan("monk", kuat.replace('level="60"', 'level="22"').replace(/<ConfigSet\b[^>]*>/, (tag) => `${tag}<Input name="resistancePenalty" number="-10"/>`));
  await sampai(app, ({ character }) => character!.info.level === 22 && character!.info.act === 3);
  assert.equal(karakter(app).undo, "Masuk Act 3, dari game");
});
