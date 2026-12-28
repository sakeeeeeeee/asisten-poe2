import assert from "node:assert/strict";
import { test } from "node:test";
import { kuat } from "./fixtures/builds.ts";
import { flask, flaskBagus, helmQuality10, helmTanpaQuality, jewel, mace, ringFire30 } from "./fixtures/items.ts";
import { masalah, pilihTab, salinLaluBuka, teks, useJendela } from "./window-helpers.ts";

const { buka, siap } = useJendela();

test("simpan ke Rak, ganti versi, hapus dengan konfirmasi", async () => {
  const jendela = await siap(kuat);
  const { page, k } = jendela;
  await pilihTab(page, "Rak");
  assert.match(await teks(page), /Rak masih kosong/);

  await salinLaluBuka(jendela, helmTanpaQuality);
  await page.getByRole("button", { name: "Simpan ke Rak" }).click();
  await page.getByText("Tersimpan di Rak.").waitFor();
  await pilihTab(page, "Rak");
  const baris = page.getByTestId("rak-item");
  await baris.getByText(/PAKAI|TERGANTUNG|LEWATI/).waitFor();
  assert.equal(await baris.count(), 1);
  const lama = await baris.innerText();
  assert.match(lama, /Doom Veil, Oak Mask/);

  await page.getByRole("button", { name: "Ganti versi" }).click();
  await page.getByLabel("Teks item yang baru").fill("halo");
  await page.getByRole("button", { name: "Simpan versi baru" }).click();
  assert.match(await page.getByRole("alert").innerText(), /bukan item/);
  await page.getByLabel("Teks item yang baru").fill(helmQuality10);
  await page.getByRole("button", { name: "Simpan versi baru" }).click();
  await page.getByLabel("Teks item yang baru").waitFor({ state: "detached" });
  assert.equal(await baris.count(), 1);
  assert.notEqual(await baris.innerText(), lama);

  const hapus = page.getByRole("button", { name: "Hapus Doom Veil, Oak Mask dari Rak" });
  await hapus.click();
  await page.getByRole("dialog").getByRole("button", { name: "Batal" }).click();
  assert.equal(await baris.count(), 1);
  await hapus.click();
  await page.getByRole("dialog").getByRole("button", { name: "Hapus" }).click();
  await baris.waitFor({ state: "detached" });

  await jendela.app.close();
  assert.equal(await (await buka(k)).page.getByTestId("rak-item").count(), 0);
});

test("di Rak yang bisa dipakai di atas, dan yang dilewati di bawah dan redup", async () => {
  const { page } = await siap(kuat);
  for (const item of [mace, jewel, ringFire30, flask, flaskBagus, helmTanpaQuality]) await page.evaluate((item) => (window as any).assistant.shelve(item), item);
  await pilihTab(page, "Rak");
  await page.waitForFunction(() => !document.querySelector("nav [role=status]")?.textContent);
  const baris = await page.getByTestId("rak-item").evaluateAll((all) => all.map((el) => [/PAKAI|TERGANTUNG|SIMPAN|LEWATI/.exec(el.textContent!)?.[0] ?? "", el.classList.contains("faded")] as const));
  const urutan = ["PAKAI", "TERGANTUNG", "SIMPAN", "", "LEWATI"];
  assert.deepEqual(baris.map(([putusan]) => putusan), baris.map(([putusan]) => putusan).sort((a, b) => urutan.indexOf(a) - urutan.indexOf(b)));
  assert.ok(new Set(baris.map(([putusan]) => putusan)).size >= 3, baris.join("|"));
  assert.ok(baris.every(([putusan, redup]) => redup === (putusan === "LEWATI")), baris.join("|"));
});

test("resource diisi per league dan tetap ada setelah dibuka lagi", async () => {
  const { page, app, k } = await siap(kuat);
  await pilihTab(page, "Resource");
  await page.getByLabel("League").fill("Standard");
  await page.getByLabel("League").press("Enter");
  await page.getByText("Catatan untuk league Standard.").waitFor();
  await page.getByLabel("Exalted").fill("3");
  await page.getByLabel("Divine").fill("-2");
  await page.getByLabel("Divine").press("Tab");
  assert.match(await page.getByRole("alert").innerText(), /angka bulat, 0 atau lebih/);
  await page.getByLabel("Divine").fill("");
  await page.getByLabel("Divine").press("Tab");
  await page.getByRole("alert").waitFor({ state: "detached" });

  await page.getByLabel("Tambah essence atau rune").fill("Desert Rune");
  await page.getByRole("button", { name: "Tambah", exact: true }).click();
  await page.getByLabel("Jumlah Desert Rune").fill("4");
  await page.getByLabel("Jumlah Desert Rune").press("Tab");
  await page.getByLabel("Tambah essence atau rune").fill("Topi Kambing");
  await page.getByRole("button", { name: "Tambah", exact: true }).click();
  assert.match(await page.getByRole("alert").innerText(), /Pilih nama dari daftar/);
  await page.waitForTimeout(300);
  await app.close();

  const { page: lagi } = await buka(k);
  await pilihTab(lagi, "Resource");
  assert.equal(await lagi.getByLabel("Exalted").inputValue(), "3");
  assert.equal(await lagi.getByLabel("Divine").inputValue(), "");
  assert.equal(await lagi.getByLabel("Jumlah Desert Rune").inputValue(), "4");
  assert.equal(await lagi.getByLabel("League").inputValue(), "Standard");
});

test("dua kolom yang diisi cepat sama-sama tersimpan", async () => {
  const { page, app, k } = await siap(kuat);
  await pilihTab(page, "Resource");
  await page.getByLabel("Tambah essence atau rune").fill("Desert Rune");
  await page.getByRole("button", { name: "Tambah", exact: true }).click();
  await page.getByLabel("Jumlah Desert Rune").waitFor();
  // Faster than the first change can come back to the screen.
  await page.evaluate(async () => {
    for (const [nama, jumlah] of [["Exalted", "3"], ["Vaal", "1"], ["Jumlah Desert Rune", "7"], ["Chaos", "5"]]) {
      const input = [...document.querySelectorAll("input")].find((i) => (i.ariaLabel ?? i.labels?.[0]?.textContent) === nama)!;
      input.value = jumlah;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((ok) => setTimeout(ok));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  await page.waitForTimeout(500);
  await app.close();
  const { page: lagi } = await buka(k);
  await pilihTab(lagi, "Resource");
  const isi = await Promise.all(["Exalted", "Vaal", "Chaos", "Jumlah Desert Rune"].map((n) => lagi.getByLabel(n, { exact: true }).inputValue()));
  assert.deepEqual(isi, ["3", "1", "5", "7"]);
});

test("setiap kontrol punya nama, dan tidak ada yang terpotong di jendela sempit", async () => {
  const jendela = await siap(kuat);
  const { page } = jendela;
  await salinLaluBuka(jendela, ringFire30);
  await page.getByRole("button", { name: "Simpan ke Rak" }).click();
  await page.getByText("Tersimpan di Rak.").waitFor();
  for (const [width, height] of [[480, 600], [1100, 800]]) {
    await page.setViewportSize({ width, height });
    for (const tab of ["Karakterku", "Cek item", "Rak", "Resource", "Tanya Claude"]) {
      await pilihTab(page, tab);
      if (tab === "Cek item") await page.getByText(/^Kalau dipasang di/).waitFor();
      assert.deepEqual(await masalah(page), [], `${tab} di ${width} px`);
    }
  }
});
