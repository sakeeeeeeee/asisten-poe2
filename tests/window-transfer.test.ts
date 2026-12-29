import assert from "node:assert/strict";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import type { Page } from "playwright-core";
import { decodeBuildCode, encodeBuildCode } from "../app/core/build-code.ts";
import { dukung, gantiSkill, kuat, reference } from "./fixtures/builds.ts";
import { type Jendela, kolom, masalah, pilihTab, teks, useJendela } from "./window-helpers.ts";

// Impor & ekspor, on the screens.

const { komputerBaru, buka, siap } = useJendela();
const naik = kuat.replace('level="60"', 'level="61"');
const ringkasan = (page: Page) => page.getByRole("region", { name: "Ringkasan build" });
const baca = async (page: Page, text: string) => {
  await page.getByLabel("Kode atau link build").fill(text);
  await page.getByRole("button", { name: "Baca build" }).click();
};
/** The player chooses this file, or closes the window for it with null. Returns what the window was asked to show. */
const pilihBerkas = ({ app }: Jendela, path: string | null) => app.evaluate(({ dialog }, path) => {
  const g = globalThis as any;
  g.ditanya = [];
  dialog.showOpenDialog = (async (_window: unknown, options: unknown) => (g.ditanya.push(options), { canceled: !path, filePaths: path ? [path] : [] })) as any;
  dialog.showSaveDialog = (async (_window: unknown, options: unknown) => (g.ditanya.push(options), { canceled: !path, filePath: path ?? "" })) as any;
}, path);
const ditanya = ({ app }: Jendela) => app.evaluate(() => (globalThis as any).ditanya as { defaultPath?: string }[]);

test("kode ditinjau, diterapkan, lalu dibatalkan", async () => {
  const { page } = await siap(kuat);
  await page.keyboard.press("Control+9");
  await page.getByRole("heading", { name: "Impor & ekspor", level: 1 }).waitFor();
  await baca(page, "bukan kode");
  await page.getByRole("alert").getByText(/Ini bukan build PoE2/).waitFor();

  await baca(page, encodeBuildCode(dukung(naik, "Ice Strike", "Rapid Attacks I")));
  await ringkasan(page).getByRole("heading", { name: "Monk level 61" }).waitFor();
  assert.equal(await page.getByRole("alert").count(), 0);
  const isi = await ringkasan(page).innerText();
  assert.match(isi, /Level 60 → 61/);
  assert.match(isi, /Support Ice Strike: \+ Rapid Attacks I/);
  assert.match(await kolom(page).innerText(), /Monk level 60/, "belum ada yang berubah");
  for (const [width, height] of [[480, 600], [1100, 800]]) {
    await page.setViewportSize({ width, height });
    assert.deepEqual(await masalah(page), [], `${width} px`);
  }
  await page.getByRole("button", { name: "Perbarui monk" }).click();
  await page.getByText("Terakhir dicatat: Impor dari kode").waitFor();
  assert.match(await kolom(page).innerText(), /Monk level 61/);
  assert.equal(await ringkasan(page).count(), 0);
  assert.equal(await page.getByLabel("Kode atau link build").inputValue(), "");
  await page.getByRole("button", { name: "Batalkan" }).click();
  await kolom(page).getByText("Monk level 60").waitFor();
});

test("class lain, build yang sama, dan batal", async () => {
  const { page } = await siap(kuat);
  await pilihTab(page, "Impor & ekspor");
  await baca(page, encodeBuildCode(kuat));
  await ringkasan(page).getByText("Isinya sama dengan monk sekarang.").waitFor();
  assert.equal(await page.getByRole("radio", { name: /Perbarui monk/ }).isDisabled(), true);
  await page.getByRole("button", { name: "Batal", exact: true }).click();
  assert.equal(await ringkasan(page).count(), 0);

  await baca(page, gantiSkill(naik, "Spark"));
  await page.getByLabel("Buat karakter baru").check();
  await page.getByLabel("Nama karakter").fill("Kedua");
  await ringkasan(page).getByRole("button", { name: "Buat karakter baru" }).click();
  // The new character still needs its main skill.
  await page.getByRole("button", { name: "Pakai Spark" }).click();
  await kolom(page).getByRole("heading", { name: "Kedua" }).waitFor();
  await page.getByRole("heading", { name: "Berikutnya" }).waitFor();
});

test("berkas build dipilih, dan yang rusak dijelaskan", async () => {
  const jendela = await siap(kuat);
  const { page, k } = jendela;
  const path = join(k.root, "tetangga.xml");
  await writeFile(path, naik);
  await pilihTab(page, "Impor & ekspor");
  await pilihBerkas(jendela, null);
  await page.getByRole("button", { name: "Pilih berkas…" }).click();
  assert.equal(await ringkasan(page).count(), 0);
  await pilihBerkas(jendela, path);
  await page.getByRole("button", { name: "Pilih berkas…" }).click();
  await ringkasan(page).getByText("dari berkas tetangga.xml").waitFor();
  await pilihBerkas(jendela, join(k.root, "tidak ada.xml"));
  await page.getByRole("button", { name: "Pilih berkas…" }).click();
  await page.getByRole("alert").getByText(/Berkas itu tidak bisa dibaca/).waitFor();
});

test("ekspor: kode ke clipboard, berkas ke tempat yang dipilih, dan tidak ada yang tertimpa", async () => {
  const jendela = await siap(kuat);
  const { app, page, k } = jendela;
  await app.evaluate(({ clipboard }) => void (clipboard.writeText = (async (text: string) => void ((globalThis as any).disalin = text)) as any));
  await pilihTab(page, "Impor & ekspor");
  await page.getByRole("button", { name: "Salin kode" }).click();
  await page.getByText("Kode tersalin.").waitFor();
  assert.equal(decodeBuildCode(await app.evaluate(() => (globalThis as any).disalin)), kuat);

  const tujuan = join(k.root, "ekspor.xml");
  await pilihBerkas(jendela, tujuan);
  await page.getByRole("button", { name: "Simpan berkas PoB…" }).click();
  await page.getByText(`Tersimpan: ${tujuan}`).waitFor();
  assert.equal(await readFile(tujuan, "utf8"), kuat);
  assert.equal((await ditanya(jendela))[0].defaultPath, join(k.documents, "monk level 60.xml"));

  // The player answers yes to Windows, but a build that is there already stays.
  await pilihBerkas(jendela, k.buildPath("monk"));
  await writeFile(k.buildPath("lain"), reference);
  await pilihBerkas(jendela, k.buildPath("lain"));
  await page.getByRole("button", { name: "Simpan berkas PoB…" }).click();
  await page.getByRole("alert").getByText(/tidak pernah menimpa/).waitFor();
  assert.equal(await readFile(k.buildPath("lain"), "utf8"), reference);

  // For the game: the window opens where the game looks, with a name that is still free.
  const planner = join(k.documents, "My Games", "Path of Exile 2", "BuildPlanner");
  await mkdir(planner, { recursive: true });
  await writeFile(join(planner, "monk level 60.build"), "{}");
  await pilihBerkas(jendela, null);
  assert.match(await teks(page), /Di game, tekan P, lalu pilih namanya di kiri atas/);
  await page.getByRole("button", { name: "Simpan berkas .build…" }).click();
  while ((await ditanya(jendela)).length === 0) await page.waitForTimeout(50);
  assert.equal((await ditanya(jendela))[0].defaultPath, join(planner, "monk level 60 (2).build"));
  assert.deepEqual(await readdir(planner), ["monk level 60.build"], "tidak ada yang ditulis tanpa pilihan pemain");
  await pilihBerkas(jendela, join(planner, "rencana.build"));
  await page.getByRole("button", { name: "Simpan berkas .build…" }).click();
  await page.getByText(/Tersimpan: .*rencana\.build/).waitFor();
  assert.equal(JSON.parse(await readFile(join(planner, "rencana.build"), "utf8")).name, "monk");
});

test("dari Panduan awal dan dari Ganti karakter", async () => {
  const k = await komputerBaru();
  await k.pasangPob();
  const { page } = await buka(k);
  await page.getByText("Punya kode, link, atau berkas build?").click();
  await baca(page, "https://maxroll.gg/poe2/pob/abc");
  await page.getByRole("alert").getByText(/salin kode PoB-nya/).waitFor();
  await baca(page, encodeBuildCode(reference));
  await ringkasan(page).getByRole("heading", { name: "Monk level 60" }).waitFor();
  assert.equal(await page.getByRole("radio").count(), 0, "belum ada karakter untuk diperbarui");
  await page.setViewportSize({ width: 480, height: 600 });
  assert.deepEqual(await masalah(page), []);
  await ringkasan(page).getByLabel("Nama karakter").fill("Pertama");
  await ringkasan(page).getByRole("button", { name: "Buat karakter baru" }).click();
  await page.getByRole("button", { name: "Pakai Ice Strike" }).click();
  await page.getByRole("heading", { name: "Pertama" }).waitFor();

  await page.setViewportSize({ width: 1100, height: 800 });
  await page.getByRole("button", { name: "Ganti karakter" }).click();
  await page.getByRole("button", { name: "Buka Impor & ekspor" }).click();
  await page.getByRole("heading", { name: "Impor & ekspor", level: 1 }).waitFor();
  assert.equal(await page.getByRole("region", { name: "Ganti karakter" }).count(), 0);
  assert.match(await teks(page), /pobb\.in/);
});
