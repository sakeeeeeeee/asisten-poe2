import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "playwright-core";
import { dukung, kuat, ubahSkill } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";
import { kotak, pilihTab, putusan, teks, useJendela } from "./window-helpers.ts";

// The player tells the app what changed in the game, with the buttons on the screens.

const { siap } = useJendela();
const build = ubahSkill(dukung(kuat, "Ice Strike", "Rapid Attacks I"), "Ice Strike", (group) => group.replace('level="13"', 'level="12"'));
const naikLevel = async (page: Page) => {
  await pilihTab(page, "Naik level");
  // Without this answer the advice waits.
  await page.getByRole("button", { name: /^Pakai monster level/ }).click();
  await page.getByRole("region", { name: "Pilih arah" }).getByRole("button", { name: /^Pakai arah/ }).waitFor();
};
const bagianGem = async (page: Page) => {
  await page.getByRole("button", { name: "Gem dan pindah poin" }).click();
  await tenang(page);
};
const tenang = (page: Page) => page.locator("[data-testid=naik-level][aria-busy=false]").waitFor();
const siapUbah = (page: Page) => page.locator("[data-testid=ubah-karakter][aria-busy=false]").waitFor();
const terakhir = (page: Page) => page.getByText(/^Terakhir dicatat: /);
const muat = async (page: Page) => {
  for (const [width, height] of [[480, 600], [1100, 800]]) {
    await page.setViewportSize({ width, height });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width} px`);
  }
};

test("naik level, passive, gem, dan support lewat tombolnya, lalu dibatalkan", async () => {
  const { page } = await siap(build);
  await page.getByRole("button", { name: "Naik ke level 61" }).click();
  await page.getByText("Monk level 61").waitFor();
  assert.match(await teks(page), /Diperbarui di aplikasi ini, /);
  assert.equal(await terakhir(page).innerText(), "Terakhir dicatat: Naik ke level 61");

  await naikLevel(page);
  // A passive with an attribute on its way waits for the choice.
  await page.getByLabel("Cari passive di pohon").fill("concussive attack");
  const nama = "Concussive Attack";
  await page.getByRole("region", { name: "Hasil pencarian" }).getByRole("button", { name: nama }).click();
  const ambil = page.getByRole("button", { name: `Sudah kuambil ${nama}` });
  await ambil.waitFor();
  assert.equal(await ambil.isDisabled(), true);
  await page.getByRole("complementary", { name: nama }).getByLabel("Attribute di jalurnya").selectOption("Dex");
  await ambil.click();
  await page.getByText(new RegExp(`Terakhir dicatat: Passive ${nama}, \\d+ poin`)).waitFor();
  await bagianGem(page);

  await page.getByRole("button", { name: /^Sudah kunaikkan Ice Strike ke level 14/ }).click();
  await page.getByText("Terakhir dicatat: Ice Strike naik ke level 14").waitFor();
  await tenang(page);
  assert.match(await teks(page), /sekarang level 14/);
  await page.getByRole("button", { name: /^Sudah kupasang .* di soket yang kosong/ }).first().click();
  await page.getByText(/Terakhir dicatat: Memasang /).waitFor();
  await tenang(page);
  await muat(page);

  for (const kini of ["Ice Strike naik ke level 14", `Passive ${nama}`, "Naik ke level 61"]) {
    await page.getByRole("button", { name: "Batalkan" }).click();
    await page.getByText(new RegExp(`Terakhir dicatat: ${kini}`)).waitFor();
  }
  await page.getByRole("button", { name: "Batalkan" }).click();
  await terakhir(page).waitFor({ state: "detached" });
  await pilihTab(page, "Karakterku");
  assert.match(await teks(page), /Monk level 60\s[\s\S]*Data per /);
});

test("level lain diketik, dan passive dicari menurut nama", async () => {
  const { page } = await siap(build);
  await naikLevel(page);
  await page.getByRole("button", { name: "Level lain" }).click();
  const simpan = page.getByRole("button", { name: "Simpan level" });
  for (const salah of ["", "0", "101", "60", "x"]) {
    await page.getByLabel("Level", { exact: true }).fill(salah);
    assert.equal(await simpan.isDisabled(), true, salah);
  }
  await page.getByLabel("Level", { exact: true }).fill("55");
  await simpan.click();
  await page.getByText("Terakhir dicatat: Level 60 jadi 55").waitFor();

  await pilihTab(page, "Ubah karakter");
  await siapUbah(page);
  await page.getByLabel("Cari passive").fill("attack damage");
  await page.getByLabel("Cari passive").press("Enter");
  const hasil = page.getByTestId("hasil-passive");
  await hasil.getByText(/^Dan \d+ lainnya/).waitFor();
  const satu = hasil.getByRole("article").filter({ hasText: "1 poin" }).filter({ hasNot: page.getByLabel("Attribute di jalurnya") }).first();
  const nama = await satu.getByRole("heading").innerText();
  await satu.getByRole("button", { name: /^Sudah kuambil/ }).click();
  await page.getByText(`Terakhir dicatat: Passive ${nama}, 1 poin`).waitFor();
  await siapUbah(page);
  await page.getByRole("button", { name: "Cari" }).click();
  await hasil.getByText("sudah kamu punya").first().waitFor();
  await hasil.getByRole("button", { name: `Sudah kukembalikan ${nama}` }).first().click();
  await page.getByText(new RegExp(`Terakhir dicatat: Mengembalikan ${nama}`)).waitFor();
  await page.getByLabel("Cari passive").fill("kambing");
  await page.getByRole("button", { name: "Cari" }).click();
  await page.getByText("Tidak ada passive dengan kata itu").waitFor();
  await muat(page);
});

test("act dipilih, dan resist-nya ikut", async () => {
  const { page } = await siap(build);
  const fire = async () => Number(/Fire\s+([−\d]+) \/ \d+%/.exec(await teks(page))![1].replace("−", "-"));
  const semula = await fire();
  assert.equal(await page.getByLabel("Sampai di").inputValue(), "7");
  await page.getByLabel("Sampai di").selectOption("2");
  await page.getByText("Terakhir dicatat: Pindah ke Act 2").waitFor();
  assert.equal(await fire(), semula + 50);
  assert.equal(await page.getByLabel("Sampai di").inputValue(), "2");
  await muat(page);
});

test("item yang dipakai masuk ke karakter, dari Cek item dan dari Rak", async () => {
  const { page } = await siap(build);
  await pilihTab(page, "Cek item");
  await kotak(page).fill(ringFire30);
  await putusan(page).waitFor();
  assert.equal(await page.getByRole("button", { name: /^Sudah kupakai di Ring [12]$/ }).count(), 2);
  await page.getByRole("button", { name: "Simpan ke Rak" }).click();
  await page.getByText("Tersimpan di Rak.").waitFor();
  await pilihTab(page, "Rak");
  await page.getByRole("button", { name: /^Sudah kupakai .* di Ring/ }).click();
  await page.getByText("Rak masih kosong").waitFor();
  await pilihTab(page, "Karakterku");
  const [, nama, slot] = /Terakhir dicatat: (.+) dipakai di (Ring [12])/.exec(await teks(page))!;
  assert.match(await teks(page), new RegExp(`${slot}\\s+${nama.replace(", ", "\\s+")}`));
  await page.getByRole("button", { name: "Batalkan" }).click();
  await terakhir(page).waitFor({ state: "detached" });
  await pilihTab(page, "Rak");
  await page.getByTestId("rak-item").waitFor();

  await pilihTab(page, "Cek item");
  await page.getByRole("button", { name: "Sudah kupakai di Ring 2" }).click();
  await page.getByText(/Terakhir dicatat: .* dipakai di Ring 2/).waitFor();
  await muat(page);
});
