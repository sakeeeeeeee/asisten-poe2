import assert from "node:assert/strict";
import { test } from "node:test";
import { kuat, reference } from "./fixtures/builds.ts";
import { ringDenganBarisNgawur, ringFire30 } from "./fixtures/items.ts";
import { kotak, pilihTab, putusan, salinLaluBuka, teks, useJendela } from "./window-helpers.ts";

const { siap } = useJendela();

test("item di clipboard terisi dan dinilai saat jendela dibuka", async () => {
  const jendela = await siap(reference);
  const { page } = jendela;
  const t = performance.now();
  await salinLaluBuka(jendela, ringFire30.replaceAll("\n", "\r\n"));
  await putusan(page).waitFor();
  assert.ok(performance.now() - t < 3000, `${performance.now() - t} ms`);
  assert.match(await kotak(page).inputValue(), /Cinder Coil/);
  assert.match(await putusan(page).innerText(), /^(PAKAI|TERGANTUNG|LEWATI)$/);
  const isi = await teks(page);
  assert.match(isi, /di Ring [12], mengganti (Ember Loop, Ruby Ring|Frost Band, Sapphire Ring)/);

  // The same item again does not pull the player away from another screen.
  await pilihTab(page, "Karakterku");
  await salinLaluBuka(jendela, ringFire30.replaceAll("\n", "\r\n"));
  await new Promise((resolve) => setTimeout(resolve, 300));
  await page.getByRole("heading", { name: "monk" }).waitFor();
});

test("clipboard hanya dibaca saat jendela dibuka, dan teks biasa diabaikan", async () => {
  const jendela = await siap(kuat);
  const { page, app } = jendela;
  await salinLaluBuka(jendela, "password-rahasia-123");
  await page.getByRole("heading", { name: "monk" }).waitFor();
  await pilihTab(page, "Cek item");
  assert.equal(await kotak(page).inputValue(), "");
  assert.doesNotMatch(await page.content(), /rahasia/);
  assert.equal(await app.evaluate(() => (globalThis as any).dibaca), 1);
});

test("rincian menampilkan semua slot, alasan paling banyak tiga", async () => {
  const jendela = await siap(kuat);
  const { page } = jendela;
  await salinLaluBuka(jendela, ringFire30);
  await putusan(page).waitFor();
  const alasan = await page.getByTestId("alasan").getByRole("listitem").count();
  assert.ok(alasan >= 1 && alasan <= 3);
  await page.getByRole("button", { name: "Lihat rincian" }).click();
  const tabel = await page.getByRole("table").innerText();
  assert.match(tabel, /Sekarang\s+Di Ring 1\s+Di Ring 2/);
  assert.match(tabel, /Nilai \(Seimbang\)/);
  assert.match(tabel, /Fire Resistance\s+14%\s+▲ 19%\s+▲ 22%/);
});

test("fokus diganti: nilai dihitung ulang", async () => {
  const jendela = await siap(kuat);
  const { page } = jendela;
  await salinLaluBuka(jendela, ringFire30);
  const nilai = async () => (await page.getByTestId("nilai").innerText()).trim();
  await putusan(page).waitFor();
  const seimbang = await nilai();
  await page.getByLabel("Fokus").selectOption({ label: "Lebih sakit" });
  await page.waitForFunction((lama) => {
    const el = document.querySelector("[data-testid=nilai]");
    return el !== null && el.textContent!.trim() !== lama;
  }, seimbang);
  assert.match(await nilai(), /^Nilai [+−]?\d+,\d%$/);
});

test("efek yang tidak terbaca disebut", async () => {
  const jendela = await siap(kuat);
  await salinLaluBuka(jendela, ringDenganBarisNgawur);
  await putusan(jendela.page).waitFor();
  assert.match(await teks(jendela.page), /belum dihitung: Grants a Tiny Hat to nearby Goats/);
});

test("layar kosong, gagal, lalu berhasil tanpa kehilangan teks", async () => {
  const { page } = await siap(kuat);
  await pilihTab(page, "Cek item");
  assert.match(await teks(page), /arahkan kursor ke item, tekan Ctrl\+C/);

  await kotak(page).fill("halo dunia");
  await page.getByRole("button", { name: "Nilai item" }).click();
  assert.match(await page.getByRole("alert").innerText(), /Teks ini bukan item\. Tekan Ctrl\+C/);
  assert.equal(await kotak(page).inputValue(), "halo dunia");

  // Pasting an item needs no button.
  await kotak(page).fill(ringFire30);
  await putusan(page).waitFor();
  assert.equal(await page.getByRole("alert").count(), 0);
  assert.ok((await page.getByRole("status").count()) > 0);
});
