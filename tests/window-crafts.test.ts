import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import type { Page } from "playwright-core";
import { bundledRules } from "../app/core/craft-rules.ts";
import { kuat, pakai } from "./fixtures/builds.ts";
import { helmSoketKosong, ringFire30, ringImpor } from "./fixtures/items.ts";
import { type Jendela, pilihTab, salinLaluBuka, teks, useJendela } from "./window-helpers.ts";

const { buka, siap } = useJendela();

const isi = async (page: Page, nama: string, jumlah: number) => {
  await page.getByLabel(nama, { exact: true }).fill(String(jumlah));
  await page.getByLabel(nama, { exact: true }).press("Tab");
};
const tambah = async (page: Page, nama: string) => {
  await page.getByLabel("Tambah essence atau rune").fill(nama);
  await page.getByRole("button", { name: "Tambah", exact: true }).click();
};
const kartu = (page: Page, judul: RegExp | string) => page.getByRole("article").filter({ has: page.getByRole("heading", { name: judul }) });
const fakta = async (page: Page, judul: RegExp | string) => {
  const daftar = kartu(page, judul).locator("dl");
  const [nama, nilai] = await Promise.all([daftar.locator("dt").allInnerTexts(), daftar.locator("dd").allInnerTexts()]);
  return Object.fromEntries(nama.map((n, i) => [n, nilai[i]]));
};
/** Links that would open, and the file that the player would choose. */
const tiruan = ({ app }: Jendela, file: string | null) => app.evaluate(({ shell, dialog }, file) => {
  const g = globalThis as any;
  g.dibuka = [];
  shell.openExternal = async (url: string) => void g.dibuka.push(url);
  dialog.showOpenDialog = (async () => ({ canceled: file === null, filePaths: file === null ? [] : [file] })) as never;
}, file);
const dibuka = ({ app }: Jendela): Promise<string[]> => app.evaluate(() => (globalThis as any).dibuka);

test("dari kosong sampai satu langkah dikerjakan, lalu dibatalkan", async () => {
  const { page } = await siap(pakai(kuat, "Helmet", helmSoketKosong));
  await pilihTab(page, "Resource");
  await page.getByText("Resource belum diisi").waitFor();
  await page.getByRole("heading", { name: "Sambil grinding, cari ini" }).waitFor();
  assert.match(await teks(page), /Slot yang paling mudah diperbaiki: .+\. .+ (sudah|saja sudah) lebih baik dari .+ \(nilai \+\d+,\d%\)\. Cari yang punya .+\./);

  await tambah(page, "Desert Rune");
  const judul = "Pasang Desert Rune di Doom Veil, Oak Mask (Helmet)";
  await kartu(page, judul).waitFor();
  const f = await fakta(page, judul);
  assert.deepEqual({ ...f, Hasil: "" }, {
    Sekarang: "Soketnya kosong", Hasil: "", Biaya: "1 dari 1 Desert Rune", Risiko: "Tidak ada efek yang hilang, tapi isi soket tidak bisa diambil lagi", Berhenti: "Cukup sekali",
  });
  assert.match(f.Hasil, /Fire Resistance/);
  assert.match(await kartu(page, judul).innerText(), /Nilai \+\d+,\d%[\s\S]*Hasilnya pasti/);
  assert.equal(await page.getByRole("button", { name: "Lihat kemungkinan" }).count(), 0);

  await page.getByRole("button", { name: "Sudah kulakukan" }).click();
  await page.getByText("1 Desert Rune dikurangi dari catatanmu.").waitFor();
  assert.match(await teks(page), /impor lagi karaktermu di PoB lalu Save/);
  assert.equal(await page.getByLabel("Jumlah Desert Rune").inputValue(), "0");
  assert.equal(await kartu(page, judul).count(), 0);
  await page.getByRole("button", { name: "Batalkan" }).click();
  await kartu(page, judul).waitFor();
  assert.equal(await page.getByLabel("Jumlah Desert Rune").inputValue(), "1");
});

test("yang acak dan yang berisiko, aturan lama, dan pilihan yang tetap ada", async () => {
  const { page, app, k } = await siap(pakai(kuat, "Ring 2", ringImpor));
  await pilihTab(page, "Resource");
  await isi(page, "Exalted", 3);
  await isi(page, "Vaal", 1);
  const exalted = /^Pakai Exalted Orb ke Mind Whorl, Iron Ring \(Ring 2\)$/;
  await kartu(page, exalted).waitFor();
  await kartu(page, exalted).getByRole("button", { name: "Lihat kemungkinan" }).click();
  const tabel = kartu(page, exalted).getByRole("table");
  assert.match(await tabel.innerText(), /\+\(\d+–\d+\) to maximum Life\s+\+\d+,\d%\s+\+\d+,\d%/);
  assert.match(await kartu(page, exalted).innerText(), /Tidak masuk nilai: .*Mana[\s\S]*Peluang tiap stat tidak diketahui, karena game tidak membukanya\./);
  assert.match(await teks(page), /Tidak disarankan: Vaal Orb, karena hasilnya tidak bisa dihitung/);

  // Risky steps only when the player asks for them.
  await isi(page, "Chaos", 8);
  await page.getByText("Menghitung ulang…").waitFor({ state: "detached" });
  await kartu(page, exalted).waitFor();
  assert.equal(await page.getByText("Bisa merusak item ini").count(), 0);
  await page.getByLabel("Batas belanja").selectOption("50");
  await isi(page, "Exalted", 0);
  await page.getByLabel("Tampilkan juga langkah yang bisa merusak gear yang sedang kupakai").check();
  const chaos = /^Pakai Chaos Orb ke Mind Whorl/;
  await kartu(page, chaos).waitFor();
  assert.match(await kartu(page, chaos).innerText(), /Bisa merusak item ini[\s\S]*Batas belanjamu 4 \(50%\)[\s\S]*tidak bisa dikembalikan/);

  await page.getByLabel("Patch game").fill("besok");
  await page.getByLabel("Patch game").press("Enter");
  assert.match(await page.getByRole("alert").innerText(), /Patch ditulis seperti 1\.0\.1/);
  await page.getByLabel("Patch game").fill("9.0.0");
  await page.getByLabel("Patch game").press("Enter");
  await page.getByText(`Kamu memilih patch 9.0.0, tapi aturannya dari patch ${bundledRules.patch}.`).waitFor();
  await kartu(page, chaos).waitFor({ state: "detached" });
  await page.getByText("Belum ada langkah yang berguna").waitFor();
  await app.close();

  const { page: lagi } = await buka(k);
  await pilihTab(lagi, "Resource");
  assert.deepEqual([
    await lagi.getByLabel("Patch game").inputValue(), await lagi.getByLabel("Batas belanja").inputValue(),
    await lagi.getByLabel("Tampilkan juga langkah yang bisa merusak").isChecked(),
  ], ["9.0.0", "50", true]);
});

test("sumber aturan dan aturan baru dari file", async () => {
  const jendela = await siap(kuat);
  const { page, k } = jendela;
  await pilihTab(page, "Resource");
  await tiruan(jendela, null);
  await page.getByRole("button", { name: "Lihat sumber" }).click();
  const sumber = page.getByRole("list", { name: "Sumber aturan" }).getByRole("listitem");
  assert.equal(await sumber.count(), bundledRules.rules.length);
  await sumber.filter({ hasText: "Chaos Orb" }).getByRole("button").click();
  assert.deepEqual(await dibuka(jendela), ["https://poe2db.tw/us/Chaos_Orb"]);
  // Only by number, from the rules in use.
  await page.evaluate(async () => {
    for (const nama of ["craft-source:999", "craft-source:-1", "https://jahat.example", "craft-source:0x1", "__proto__"]) await (window as any).assistant.openLink(nama);
  });
  assert.equal((await dibuka(jendela)).length, 1);

  const pilih = page.getByRole("button", { name: "Masukkan aturan baru" });
  await pilih.click(); // and then "Cancel" in the dialog
  assert.equal(await page.getByRole("alert").count(), 0);
  const file = join(k.root, "aturan.json");
  await writeFile(file, "{}");
  await tiruan(jendela, file);
  await pilih.click();
  assert.match(await page.getByRole("alert").innerText(), /tidak bisa dipakai sebagai aturan currency \(yang salah: patch\)/);
  await writeFile(file, JSON.stringify({ ...bundledRules, patch: "1.0.2", checked: "2030-02-03" }));
  await pilih.click();
  await page.getByText("Aturan currency dari patch 1.0.2, dicek 3 Feb 2030.").waitFor();
  assert.equal(await page.getByRole("alert").count(), 0);
});

test("item yang tidak terbaca disebut, dan semuanya bisa dipakai di jendela sempit dengan keyboard", async () => {
  const jendela = await siap(pakai(kuat, "Ring 2", ringImpor));
  const { page } = jendela;
  await salinLaluBuka(jendela, ringFire30);
  await page.getByRole("button", { name: "Simpan ke Rak" }).click();
  await page.getByText("Tersimpan di Rak.").waitFor();
  await pilihTab(page, "Resource");
  await isi(page, "Exalted", 3);
  await page.getByText("Sebagian item tidak bisa dihitung").waitFor();
  assert.match(await teks(page), /Di Rak: Cinder Coil, Iron Ring\. Nyalakan Advanced Mod Descriptions/);
  assert.match(await teks(page), /Yang kamu pakai: .*Storm Pillar, Barbarous Quarterstaff.*\. Impor karaktermu dari akunmu di PoB/);

  const lihat = page.getByRole("button", { name: "Lihat kemungkinan" }).first();
  await lihat.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Tutup kemungkinan" }).waitFor();
  await page.getByRole("button", { name: "Lihat sumber" }).click();
  for (const [width, height] of [[480, 600], [1100, 800]]) {
    await page.setViewportSize({ width, height });
    const masalah = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("button, input, select, td, dd, h3")].flatMap((el) => {
        const { width, height, right } = (el.matches("[type=checkbox]") ? el.closest("label")! : el).getBoundingClientRect();
        const isControl = el.matches("button, input, select");
        const nama = el.getAttribute("aria-label") || (el as HTMLInputElement).labels?.[0]?.textContent || el.textContent;
        return [
          ...(nama?.trim() ? [] : [`tanpa nama: ${el.outerHTML.slice(0, 80)}`]),
          ...(right > innerWidth ? [`terpotong: ${nama}`] : []),
          ...(isControl && (width < 24 || height < 24) ? [`terlalu kecil: ${nama}`] : []),
        ];
      }).concat(document.documentElement.scrollWidth > innerWidth ? ["layar bisa digeser ke samping"] : []));
    assert.deepEqual(masalah, [], `${width} px`);
  }
});
