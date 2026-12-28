import assert from "node:assert/strict";
import { appendFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { kuat } from "./fixtures/builds.ts";
import { log } from "./fixtures/logs.ts";
import { kolom, masalah, pilihTab, teks, useJendela } from "./window-helpers.ts";

const { komputerBaru, buka } = useJendela();

/** The app of a player with a Monk of level 60, and a log of the game with these lines. */
async function siap(baris: Parameters<typeof log>[0]) {
  const k = await komputerBaru();
  await k.pasangPob();
  await k.simpan("monk", kuat);
  const programFiles = join(k.root, "Program Files (x86)");
  const berkas = join(programFiles, "Grinding Gear Games/Path of Exile 2/logs/Client.txt");
  const tulis = async (isi: typeof baris) => {
    await mkdir(dirname(berkas), { recursive: true });
    await appendFile(berkas, log(isi));
  };
  if (baris.length > 0) await tulis(baris);
  const jendela = await buka(k, [`--program-files=${programFiles}`]);
  await jendela.page.getByRole("button", { name: /monk/ }).click();
  await jendela.page.getByRole("button", { name: "Pakai Ice Strike" }).click();
  await jendela.page.getByRole("heading", { name: "monk" }).waitFor();
  return { ...jendela, tulis };
}

test("pemain memilih namanya, lalu level, act, dan poinnya mengikuti game", async () => {
  const { page, tulis } = await siap([
    ["10:00:00", "login"], ["10:01:00", "raw", "#Orang Asing: rahasia-di-chat"], ["10:05:00", "level", "Siti", "Witch", 80], ["10:06:00", "level", "Budi", "Monk", 61],
  ]);
  await kolom(page).getByRole("button", { name: "Catat otomatis dari game" }).click();
  const panel = page.getByRole("region", { name: "Catat otomatis dari game" });
  assert.match(await panel.innerText(), /juga memuat chat; barisnya dilewati/);
  assert.equal(await page.getByText("Monk level 60").count() > 0, true);
  await panel.getByRole("button", { name: "Cari namaku di log" }).click();
  const daftar = panel.getByRole("group", { name: "Yang mana kamu di game?" }).getByRole("button");
  await daftar.first().waitFor();
  assert.match(await daftar.first().innerText(), /Budi\s+Monk level 61/);
  assert.equal(await daftar.count(), 2);
  assert.doesNotMatch(await page.content(), /rahasia-di-chat|Orang Asing/);
  await daftar.first().click();
  await kolom(page).getByText("Monk level 61").waitFor();
  assert.match(await teks(page), /Terakhir dicatat: Naik ke level 61, dari game/);
  assert.match(await kolom(page).innerText(), /Level dan Act dicatat dari game\./);
  assert.match(await panel.innerText(), /Yang diikuti: Budi/);
  await panel.getByRole("button", { name: "Tutup" }).click();

  // Without another click, while another screen is open.
  await pilihTab(page, "Rak");
  await tulis([["11:00:00", "level", "Budi", "Monk", 62], ["11:01:00", "points", 80]]);
  await kolom(page).getByText("Monk level 62").waitFor();
  await pilihTab(page, "Karakterku");
  const poin = page.getByText(/\d+ poin passive belum dicatat di sini/);
  await poin.waitFor();
  await page.getByRole("button", { name: "Buka passive tree" }).click();
  await page.getByRole("heading", { level: 1, name: "Naik level" }).waitFor();
  assert.equal(await poin.isVisible(), true);
  assert.equal(await page.getByRole("button", { name: "Buka passive tree" }).count(), 0);

  await page.getByRole("button", { name: "Batalkan" }).click();
  await kolom(page).getByText("Monk level 61").waitFor();
  await kolom(page).getByRole("button", { name: "Atur" }).click();
  await panel.getByRole("button", { name: "Berhenti mencatat otomatis" }).click();
  await panel.getByRole("button", { name: "Cari namaku di log" }).waitFor();
  assert.equal(await poin.count(), 0);
});

test("log yang tidak ditemukan bisa dipilih sendiri, juga di jendela sempit", async () => {
  const { app, page, k } = await siap([]);
  await page.setViewportSize({ width: 480, height: 800 });
  await kolom(page).getByRole("button", { name: "Rincian karakter" }).click();
  await kolom(page).getByRole("button", { name: "Catat otomatis dari game" }).click();
  const panel = page.getByRole("region", { name: "Catat otomatis dari game" });
  await panel.getByRole("button", { name: "Cari namaku di log" }).click();
  await panel.getByText(/Log Path of Exile 2 tidak ditemukan/).waitFor();
  assert.deepEqual(await masalah(page), []);

  const lain = join(k.root, "Game di tempat lain", "Client.txt");
  await mkdir(dirname(lain), { recursive: true });
  await appendFile(lain, log([["10:06:00", "level", "Siti", "Witch", 80]]));
  await app.evaluate(({ dialog }, path) => void (dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [path] })) as any), lain);
  await panel.getByRole("button", { name: "Pilih sendiri berkasnya" }).click();
  await panel.getByText(/Tidak ada Monk di log ini/).waitFor();
  assert.deepEqual(await masalah(page), []);
  await panel.getByRole("button", { name: "Batal" }).click();
  assert.equal(await panel.count(), 0);
});
