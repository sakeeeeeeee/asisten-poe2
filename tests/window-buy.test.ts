import assert from "node:assert/strict";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import type { Page } from "playwright-core";
import { kuat, pakai } from "./fixtures/builds.ts";
import { kalandrasTouch } from "./fixtures/items.ts";
import { type Jendela, pilihTab, teks, useJendela } from "./window-helpers.ts";

const { siap } = useJendela();

const LEAGUE = "Conquerors of Wraeclast";
const dari = (league: string | null, xml = kuat) =>
  xml.replace(/<Import[^>]*\/>/, "").replace("</PathOfBuilding2>", `${league ? `<Import lastRealm="PoE2" lastLeague="${league}"/>` : ""}</PathOfBuilding2>`);
const tombol = (page: Page) => page.getByRole("button", { name: "Buka di situs trade" });
const pilihSlot = async (page: Page, slot: string) => {
  await page.getByLabel("Slot").selectOption(slot);
  await page.locator(`article[data-slot="${slot}"][aria-busy=false]`).waitFor();
};
const angka = (teks: string) => Number(teks.replaceAll(".", "").replace(",", "."));
/** Links that would open. */
const tiruan = ({ app }: Jendela) => app.evaluate(({ shell }) => {
  const g = globalThis as any;
  g.dibuka = [];
  shell.openExternal = async (url: string) => void g.dibuka.push(url);
});
const dibuka = ({ app }: Jendela): Promise<string[]> => app.evaluate(() => (globalThis as any).dibuka);
const isi = (url: string) => ({
  league: decodeURIComponent(url.split("/").at(-2)!), ...JSON.parse(gunzipSync(Buffer.from(url.split("/").at(-1)!, "base64url")).toString("utf8")),
});
/** Opens the search and gives what is in it. */
async function bukaPencarian(jendela: Jendela) {
  const sebelum = (await dibuka(jendela)).length;
  await tombol(jendela.page).click();
  await jendela.page.waitForFunction(() => !document.querySelector("article[data-slot] button:disabled"));
  const urls = await dibuka(jendela);
  assert.equal(urls.length, sebelum + 1);
  assert.ok(urls.at(-1)!.startsWith("https://www.pathofexile.com/trade2/search/poe2/"));
  return isi(urls.at(-1)!);
}

test("dari petunjuk grinding sampai situs trade terbuka dengan yang tampil", async () => {
  const jendela = await siap(dari(LEAGUE));
  const { page } = jendela;
  await tiruan(jendela);
  await pilihTab(page, "Resource");
  await page.getByLabel("Exalted", { exact: true }).fill("20");
  await page.getByLabel("Exalted", { exact: true }).press("Tab");
  await page.getByRole("heading", { name: "Sambil grinding, cari ini" }).waitFor();
  const saran = /Slot yang paling mudah diperbaiki: (.+?)\. /.exec(await teks(page))![1];
  await pilihTab(page, "Beli");
  await page.locator(`article[data-slot="${saran}"][aria-busy=false]`).waitFor();
  assert.equal(await page.getByLabel("Slot").inputValue(), saran);

  await pilihSlot(page, "Ring 1");
  const baris = await page.getByRole("table").getByRole("row").allInnerTexts();
  assert.equal(baris.length, 6); // the header, and the five best
  assert.match(baris[1], /^.+\s+\+\d+,\d%$/);
  assert.match(await teks(page), /Dan \d+ stat lain\./);
  assert.match(await teks(page), /Batas belanja 25% dari 20 Exalted Orb yang kamu catat\. Ini batas, bukan harga pasar\./);
  assert.match(await teks(page), /terbuka di browsermu, di league Conquerors of Wraeclast/);
  assert.match(await teks(page), /Kalau hasilnya kosong, turunkan "Lebih baik minimal" atau naikkan batas belanjanya\./);
  const { league, stats, filters } = await bukaPencarian(jendela);
  assert.equal(league, LEAGUE);
  assert.deepEqual([filters.trade_filters.filters.price, filters.type_filters.filters.category.option], [{ option: "exalted", max: 5 }, "accessory.ring"]);
  assert.ok(stats[0].filters.length > 5);

  // Another target, and another limit.
  await page.getByLabel("Lebih baik minimal").selectOption("10");
  await page.locator('article[data-slot="Ring 1"][data-target="10"][aria-busy=false]').waitFor();
  await page.getByLabel("Batas belanja").fill("2");
  await page.getByLabel("Currency").selectOption("divine");
  assert.equal(await page.getByLabel("Batas belanja").inputValue(), "", "belum punya Divine Orb");
  await page.getByLabel("Batas belanja").fill("1");
  const lagi = await bukaPencarian(jendela);
  assert.ok(lagi.stats[0].value.min > stats[0].value.min);
  assert.deepEqual(lagi.filters.trade_filters.filters.price, { option: "divine", max: 1 });
});

test("senjata, boots, dan slot kosong punya syarat sendiri", async () => {
  const jendela = await siap(dari(LEAGUE, pakai(kuat, "Ring 2", null)));
  const { page } = jendela;
  await tiruan(jendela);
  await pilihTab(page, "Beli");
  await pilihSlot(page, "Weapon 1");
  const [, jenis, minimal, sekarang] = /(Physical|Elemental|) ?DPS minimal ([\d.,]+) di situsnya\. Yang kamu pakai sekarang ([\d.,]+)\./.exec(await teks(page))!;
  assert.equal(await page.getByRole("table").count(), 0);
  assert.ok((await bukaPencarian(jendela)).filters.equipment_filters.filters[{ Physical: "pdps", Elemental: "edps" }[jenis] ?? "dps"].min === angka(minimal) && angka(minimal) > angka(sekarang));

  await pilihSlot(page, "Boots");
  const wajib = page.getByLabel("Harus ada Movement Speed, minimal 10%");
  assert.equal(await wajib.isChecked(), false);
  assert.equal((await bukaPencarian(jendela)).stats.length, 1);
  await wajib.check();
  await page.getByText("Movement Speed minimal 10%", { exact: true }).waitFor();
  assert.deepEqual((await bukaPencarian(jendela)).stats.at(-1), { type: "and", filters: [{ id: "explicit.stat_2250533757", value: { min: 10 } }] });

  await pilihSlot(page, "Ring 2");
  assert.equal(await wajib.count(), 0);
  await page.getByRole("heading", { name: "Mengisi slot yang kosong" }).waitFor();
});

test("tanpa currency, tanpa league, batas yang salah, dan gear unique", async () => {
  const jendela = await siap(dari(null, pakai(kuat, "Ring 2", kalandrasTouch)));
  const { page } = jendela;
  await tiruan(jendela);
  await pilihTab(page, "Beli");
  await pilihSlot(page, "Ring 2");
  assert.match(await teks(page), /Kalandra's Touch, Ring itu unique, dan efeknya sebagian tidak masuk nilai/);
  assert.match(await teks(page), /Nama league-mu belum diketahui/);
  assert.match(await teks(page), /belum mencatat Exalted, Divine, atau Chaos/);
  assert.equal(await tombol(page).isDisabled(), true);
  await page.getByRole("button", { name: "Isi league di Resource" }).click();
  await page.getByLabel("League").fill(LEAGUE);
  await page.getByLabel("League").press("Enter");
  await pilihTab(page, "Beli");
  await pilihSlot(page, "Ring 2");
  assert.equal((await bukaPencarian(jendela)).filters.trade_filters, undefined);

  for (const salah of ["0", "abc", "1,5"]) {
    await page.getByLabel("Batas belanja").fill(salah);
    await page.getByText("Isi dengan angka bulat, 1 atau lebih, atau kosongkan.").waitFor();
    assert.equal(await tombol(page).isDisabled(), true, salah);
  }
});

test("panduan membeli selalu ada, dan sumbernya bisa dibuka", async () => {
  const jendela = await siap(dari(LEAGUE));
  const { page } = jendela;
  await tiruan(jendela);
  await pilihTab(page, "Beli");
  const langkah = await page.getByRole("list", { name: "Cara membeli pertama kali" }).getByRole("listitem").allInnerTexts();
  assert.equal(langkah.length, 5);
  assert.match(langkah[4], /^Sebelum membayar, arahkan kursor ke item itu, tekan Ctrl\+C, lalu buka Asisten PoE2\. Beli hanya kalau putusannya PAKAI dan harganya masih sama\.$/);
  assert.match(langkah[3], /^Tekan Travel to Hideout di kartu itu\./);
  assert.match(await teks(page), /dicek 26 Des 2026\. Syarat level 25 ditulis staf Grinding Gear Games di forum resminya, dicek 27 Des 2026\./);
  for (const nama of ["maxroll.gg", "outputlag.com", "Forum resmi"]) await page.getByRole("button", { name: nama }).click();
  assert.deepEqual((await dibuka(jendela)).map((url) => new URL(url).host), ["maxroll.gg", "outputlag.com", "www.pathofexile.com"]);
  // This character is of level 60.
  assert.equal(await page.getByText("Trade baru terbuka").count(), 0);
});

test("karakter di bawah level 25 diberi tahu bahwa trade bisa masih terkunci", async () => {
  const { page } = await siap(dari(LEAGUE, kuat.replace('level="60"', 'level="24"')));
  await pilihTab(page, "Beli");
  await page.getByText("Trade baru terbuka kalau akunmu punya satu karakter level 25 atau lebih").waitFor();
  assert.match(await teks(page), /Karakter ini level 24\./);
  // Another character of the account can be of that level, and looking is always possible.
  await tombol(page).waitFor();
  assert.equal(await tombol(page).isEnabled(), true);
});

test("Resource menunjuk ke Beli kalau tidak ada langkah craft", async () => {
  const { page } = await siap(dari(LEAGUE));
  await pilihTab(page, "Resource");
  await page.getByLabel("Vaal", { exact: true }).fill("1");
  await page.getByLabel("Vaal", { exact: true }).press("Tab");
  await page.getByText("Belum ada langkah yang berguna").waitFor({ timeout: 40_000 });
  await page.getByRole("button", { name: /^Lihat pilihan beli untuk / }).click();
  await page.getByRole("heading", { name: "Beli", exact: true }).waitFor();
});

test("kontrol bernama, tidak terpotong di 480 px, dan bisa dengan keyboard", async () => {
  const { page } = await siap(dari(LEAGUE));
  await pilihTab(page, "Beli");
  await pilihSlot(page, "Ring 1");
  for (const [width, height] of [[480, 600], [1100, 800]]) {
    await page.setViewportSize({ width, height });
    const masalah = await page.evaluate(() => ({
      lebar: document.documentElement.scrollWidth - innerWidth,
      terpotong: [...document.querySelectorAll<HTMLElement>("button, select, input, td, li, p")].filter((e) => e.offsetWidth && e.getBoundingClientRect().right > innerWidth).map((e) => e.textContent!.slice(0, 40)),
      tanpaNama: [...document.querySelectorAll<HTMLInputElement>("select, input")].filter((e) => !e.labels?.length && !e.ariaLabel).length,
      kecil: [...document.querySelectorAll<HTMLElement>("button, select, input")].filter((e) => e.offsetWidth && Math.max(e.offsetHeight, e.closest("label")?.offsetHeight ?? 0) < 24).map((e) => e.outerHTML.slice(0, 80)),
    }));
    assert.ok(masalah.lebar <= 0, `${width} px`);
    assert.deepEqual([masalah.terpotong, masalah.tanpaNama, masalah.kecil], [[], 0, []], `${width} px`);
  }
  await page.getByLabel("Slot").focus();
  const urutan: string[] = [];
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    urutan.push(await page.evaluate(() => (document.activeElement as HTMLInputElement).labels?.[0]?.innerText.split("\n")[0] ?? document.activeElement!.textContent!));
  }
  assert.deepEqual(urutan.slice(0, 4), ["Lebih baik minimal", "Batas belanja", "Currency", "Buka di situs trade"]);
});
