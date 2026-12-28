import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname } from "node:path";
import { test } from "node:test";
import { type Copied, CopyWatcher, type GameState } from "../app/engine/copies.ts";
import { BRIDGE, fixture, POB_DIR, POBHOST } from "./paths.ts";

// Notices that the player copied something in the game, without opening the clipboard.

const LUA = dirname(BRIDGE);
type Jendela = { title: string; process: number; class?: string } | null;
const game = { title: "Path of Exile 2", process: 7 };
const browser = { title: "Path of Exile 2 - Trade - Edge", process: 8 };

/** What every look says, for [number, front, owner] at every look. The first one is how it is at the start. */
function lihat(...looks: [number, Jendela, Jendela][]): string {
  const run = spawnSync(POBHOST, [POB_DIR, fixture("copies-probe.lua"), LUA, JSON.stringify(looks.map(([number, front, owner]) => ({ number, front, owner })))], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.trim();
}

test("satu salinan di game terlihat satu kali, setelah nomornya diam", () => {
  assert.equal(lihat([5, game, null], [5, game, null], [6, game, game], [8, game, game], [8, game, game], [8, game, game]), "- - - game -");
  // Some programs, maybe also the game, do not say who they are.
  assert.equal(lihat([5, game, null], [6, game, null], [6, game, null]), "- game");
});

test("salinan di program lain, atau dari program lain saat game di depan, bukan dari game", () => {
  assert.equal(lihat([5, browser, null], [6, browser, browser], [6, browser, browser]), "- other");
  assert.equal(lihat([5, game, null], [6, game, browser], [6, game, browser]), "- other");
  assert.equal(lihat([5, null, null], [6, null, null], [6, null, null]), "- other");
  // Within one look of each other: rather nothing than reading what is not of the game.
  assert.equal(lihat([5, game, null], [6, browser, browser], [7, game, game], [7, game, game]), "- - other");
});

test("jendela game dengan judul yang sedikit beda tetap dikenali, PoE pertama tidak", () => {
  const beda = { title: "Path of Exile 2 (DirectX 12)", class: "POEWindowClass", process: 7 };
  assert.equal(lihat([5, beda, null], [6, beda, beda], [6, beda, beda]), "- game");
  const pertama = { title: "Path of Exile", class: "POEWindowClass", process: 7 };
  assert.equal(lihat([5, pertama, null], [6, pertama, pertama], [6, pertama, pertama]), "- other");
});

test("pindah jendela tepat setelah Ctrl+C tetap dihitung dari game", () => {
  assert.equal(lihat([5, game, null], [6, game, game], [6, browser, game]), "- game");
});

test("yang sudah ada sebelum dinyalakan dan saat layar terkunci tidak dihitung", () => {
  assert.equal(lihat([5, game, game], [5, game, game], [0, null, null], [0, null, null], [5, game, game], [5, game, game]), "- - - - -");
  assert.equal(lihat([0, game, null], [0, game, null], [2, game, game], [2, game, game]), "- - game");
});

const nyalakan = (script: string) => {
  const salinan: Copied[] = [];
  const game: GameState[] = [];
  let berhenti: (pesan: string) => void;
  const mati = new Promise<string>((resolve) => (berhenti = resolve));
  const watcher = CopyWatcher.start({ host: POBHOST, pobDir: POB_DIR, script, onCopy: (from) => salinan.push(from), onGame: (state) => game.push(state), onStop: (message) => berhenti(message) });
  return { watcher, salinan, game, mati };
};

test("pengamat yang asli menyala dan berhenti kalau diminta", { skip: process.platform !== "win32" }, async () => {
  const { watcher, mati } = nyalakan(`${LUA}/watch.lua`);
  await watcher.ready;
  await new Promise((resolve) => setTimeout(resolve, 200));
  const t = performance.now();
  await watcher.stop();
  assert.ok(performance.now() - t < 1000, `${performance.now() - t} ms`);
  assert.equal(await Promise.race([mati, new Promise((resolve) => setTimeout(resolve, 100, "diam"))]), "diam", "berhenti karena diminta bukan masalah");
});

test("pengamat yang berhenti sendiri dilaporkan sekali", async () => {
  const { watcher, mati } = nyalakan(fixture("tidak-ada.lua"));
  assert.match(await mati, /tidak-ada\.lua/);
  await watcher.stop();
});

test("baris dari pengamat menjadi salinan dengan letak game-nya", async () => {
  const { watcher, salinan, game } = nyalakan(fixture("watch-probe.lua"));
  await watcher.ready;
  while (salinan.length < 3) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(salinan, [{ x: 960, y: 540 }, null, { x: -300, y: 20 }]);
  assert.deepEqual(game, ["open", "front", "closed"]);
  await watcher.stop();
});
