import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import type { Page } from "playwright-core";
import { kuat } from "./fixtures/builds.ts";
import { pilihTab, useJendela } from "./window-helpers.ts";

// The frame around every screen: the character on the left, the menu above.

const { siap } = useJendela();
const kolom = (page: Page) => page.getByRole("complementary", { name: "Karaktermu" });
const angka = async (page: Page) => Number(/([\d.]+)\s*DPS/.exec(await kolom(page).innerText())![1].replaceAll(".", ""));

test("kolom karakter ada di semua layar, dan berubah dari layar mana pun", async () => {
  const { page } = await siap(kuat);
  for (const [tab, judul] of [["Karakterku", "Berikutnya"], ["Naik level", "Naik level"], ["Ubah karakter", "Ubah karakter"], ["Cek item", "Cek item"], ["Rak", "Rak"], ["Resource", "Resource"], ["Beli", "Beli"], ["Tanya Claude", "Tanya Claude"]]) {
    await pilihTab(page, tab);
    await page.getByRole("heading", { level: 1, name: judul, exact: true }).waitFor();
    assert.equal(await page.getByRole("heading", { level: 1 }).count(), 1, tab);
    const isi = await kolom(page).innerText();
    for (const pola of [/monk/i, /Monk level 60/, /DPS dihitung untuk skill Ice Strike/, /Life\s+[\d.]+/, /Energy Shield\s+\d+/, /Fire\s+−?\d+ \/ 75%/, /paling lemah/, /Data per /, /mesin hitung PoB 0\.28\.1/]) assert.match(isi, pola, tab);
  }
  await kolom(page).getByRole("button", { name: "Naik ke level 61" }).click();
  await page.getByText("Monk level 61").waitFor();
  assert.equal(await page.getByRole("heading", { level: 1 }).innerText(), "Tanya Claude");
});

test("panel yang dibuka dan layar baru langsung terlihat, juga setelah digulir ke bawah", async () => {
  const { page } = await siap(kuat);
  const gulir = () => page.evaluate(() => { const el = document.querySelector(".page")!; el.scrollTop = el.scrollHeight; return el.scrollTop; });
  await pilihTab(page, "Ubah karakter");
  await page.getByRole("heading", { name: "Hadiah quest" }).waitFor();
  assert.ok(await gulir() > 300);
  await kolom(page).getByRole("button", { name: "Ganti karakter" }).click();
  await page.getByRole("heading", { name: "Karakter di aplikasi ini" }).waitFor();
  const atas = (nama: string) => page.getByRole("heading", { name: nama, exact: true }).evaluate((el) => el.getBoundingClientRect().top);
  const terlihat = async (nama: string) => assert.ok(await atas(nama) >= 0 && await atas(nama) < 500, `${nama}: ${await atas(nama)}`);
  await terlihat("Karakter di aplikasi ini");
  await kolom(page).getByRole("button", { name: "Ganti karakter" }).click();
  await gulir();
  await page.keyboard.press("Control+2");
  await page.getByRole("heading", { level: 1, name: "Naik level" }).waitFor();
  await terlihat("Naik level");
});

test("angka yang berubah lagi saat masih berputar berakhir di yang terbaru", async () => {
  const { page } = await siap(kuat);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const lawan = kolom(page).getByLabel("Dihitung melawan");
  const hasil: number[] = [];
  for (const musuh of ["monster", "pob"]) {
    await lawan.selectOption(musuh);
    await page.waitForFunction((musuh) => { const s = [...document.querySelectorAll("select")].find((x) => x.labels?.[0]?.textContent?.startsWith("Dihitung")); return s?.value === musuh && !s.disabled; }, musuh);
    await page.waitForTimeout(700);
    hasil.push(await angka(page));
  }
  assert.ok(hasil[0] > hasil[1], hasil.join());
  await lawan.selectOption("monster");
  await page.waitForFunction(() => !document.querySelector<HTMLSelectElement>(".side select:disabled"));
  await lawan.selectOption("pob");
  await page.waitForFunction(() => !document.querySelector<HTMLSelectElement>(".side select:disabled"));
  await page.waitForTimeout(700);
  assert.equal(await angka(page), hasil[1]);
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
});

test("di jendela sempit karakternya satu baris ringkas, sisanya lewat tombol", async () => {
  const { page } = await siap(kuat);
  await page.setViewportSize({ width: 480, height: 800 });
  const tinggi = (await kolom(page).boundingBox())!.height;
  assert.ok(tinggi < 150, `${tinggi} px`);
  for (const pola of [/monk/i, /DPS/, /Life/, /Fire/, /Chaos/]) assert.match(await kolom(page).innerText(), pola);
  assert.equal(await kolom(page).getByLabel("Dihitung melawan").isVisible(), false);
  const tombol = kolom(page).getByRole("button", { name: "Rincian karakter" });
  await tombol.click();
  assert.equal(await tombol.getAttribute("aria-expanded"), "true");
  for (const isi of [kolom(page).getByLabel("Dihitung melawan"), kolom(page).getByLabel("Sampai di"), kolom(page).getByRole("button", { name: "Naik ke level 61" }), kolom(page).getByLabel("Jendela selalu di atas")]) assert.ok(await isi.isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test("semua teks terbaca, juga di atas gambar batu dan emas", async () => {
  const { page } = await siap(kuat);
  const css = await readFile(new URL("../app/ui/styles.css", import.meta.url), "utf8");
  const warna = (name: string) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))![1];
  const linear = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const terang = (hex: string) => [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const kontras = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  /** How light the middle of a picture is, where the words are: only one spot in twenty is lighter. */
  const gambar = async (name: string) => page.evaluate(async (isi) => {
    const peta = await createImageBitmap(new Blob([Uint8Array.from(atob(isi), (c) => c.charCodeAt(0))]));
    const c = new OffscreenCanvas(peta.width, peta.height).getContext("2d")!;
    c.drawImage(peta, 0, 0);
    const { data } = c.getImageData(peta.width * 0.15, peta.height * 0.3, peta.width * 0.7, peta.height * 0.4);
    const f = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    const semua = Array.from({ length: data.length / 16 }, (_, i) => 0.2126 * f(data[i * 16]) + 0.7152 * f(data[i * 16 + 1]) + 0.0722 * f(data[i * 16 + 2])).sort((a, b) => a - b);
    return semua[Math.floor(semua.length * 0.95)];
  }, (await readFile(new URL(`../app/ui/assets/${name}.webp`, import.meta.url))).toString("base64"));
  const latar = { ground: terang(warna("ground")), deep: terang(warna("deep")), field: terang(warna("field")), label: await gambar("label") };
  const isi = ["text", "dim", "gold", "title", "pakai", "tergantung", "lewati", "simpan", "rare", "magic", "unique", "gem"];
  for (const [di, cahaya] of Object.entries(latar)) for (const name of isi) assert.ok(kontras(terang(warna(name)), cahaya) >= 4.5, `${name} di ${di}: ${kontras(terang(warna(name)), cahaya).toFixed(2)}`);
  const tombol = await gambar("tombol");
  assert.ok(kontras(terang(warna("on-gold")), tombol) >= 4.5, `tombol emas: ${kontras(terang(warna("on-gold")), tombol).toFixed(2)}`);
  for (const di of ["ground", "deep", "field"] as const) assert.ok(kontras(terang(warna("edge")), latar[di]) >= 3, `garis di ${di}`);
});
