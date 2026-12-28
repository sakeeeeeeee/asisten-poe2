import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "playwright-core";
import { dukung, kuat } from "./fixtures/builds.ts";
import { kolom, masalah, pilihTab, useJendela } from "./window-helpers.ts";

// Moving the points around, and the light in the passive tree.

const { siap } = useJendela();
const build = dukung(kuat, "Ice Strike", "Rapid Attacks I");
const panel = (page: Page) => page.getByRole("region", { name: "Susun ulang poin" });
/** The number of pictures that the moving light has had. */
const gambar = async (page: Page) => Number(await page.locator(".tree .above").getAttribute("data-pictures"));
/** Pixels of the tree with the colour of a line that is given back. */
const merahnya = (page: Page) => page.evaluate(() => {
  const canvas = document.querySelector<HTMLCanvasElement>(".tree canvas")!;
  const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
  let jumlah = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 90 && data[i + 1] / data[i] > 0.24 && data[i + 1] / data[i] < 0.4 && data[i + 2] / data[i] < 0.27) jumlah++;
  return jumlah;
});
/** How much of the picture above the tree is lit. It can only be read in the moment that it is drawn. */
const terang = (page: Page) => page.evaluate(async () => {
  const canvas = document.querySelector<HTMLCanvasElement>(".tree .above")!;
  const gl = canvas.getContext("webgl2")!;
  const data = new Uint8Array(4 * canvas.width * canvas.height);
  let paling = 0;
  for (let i = 0; i < 12; i++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    let jumlah = 0;
    for (let k = 0; k < data.length; k += 4) if (data[k] > 60) jumlah++;
    paling = Math.max(paling, jumlah);
  }
  return paling;
});

/** A character whose points went for survival. */
async function salahArah(page: Page): Promise<void> {
  await pilihTab(page, "Naik level");
  await page.getByRole("button", { name: "Pakai monster level 60" }).click();
  await page.getByRole("region", { name: "Pilih arah" }).getByRole("button", { name: /^Pakai arah/ }).waitFor();
  await page.evaluate(async () => {
    const api = (window as any).assistant;
    const { routes } = await api.exploreTree(20);
    const nodes = routes.find((r: any) => r.direction === "tahan").steps.flatMap((s: any) => s.nodes);
    const answer = await api.edit([{ takeAll: nodes, attribute: "Dex" }], "Passive");
    if (!answer.ok) throw new Error(answer.message);
  });
  await page.getByText("Terakhir dicatat: Passive").waitFor();
}

test("mencari susunan, melihatnya di pohon, mencatatnya, lalu membatalkannya", async () => {
  const { page } = await siap(build);
  await salahArah(page);
  await page.getByRole("button", { name: "Susun ulang" }).click();
  await panel(page).getByRole("button", { name: "Sakit dulu" }).click();
  await page.waitForTimeout(200); // The lights of the other part go out.
  const merah = await merahnya(page);
  await panel(page).getByRole("button", { name: "Cari susunan terbaik" }).click();
  await panel(page).getByText(/susunan sudah dihitung…/).waitFor();
  // The player can stop, and go on later.
  await panel(page).getByRole("button", { name: "Berhenti" }).click();
  await panel(page).getByRole("button", { name: "Lanjutkan" }).click();
  const pilihan = panel(page).getByRole("group", { name: "Susunan yang ditemukan" }).getByRole("button");
  await pilihan.first().waitFor({ timeout: 60_000 });
  const terbaik = pilihan.last();
  assert.equal(await terbaik.getAttribute("aria-pressed"), "true");
  const isi = await terbaik.innerText();
  assert.match(isi, /Pindah \d+ poin[\s\S]*DPS[\s\S]*\+\d+%[\s\S]*Ketahanan/);
  assert.match(await panel(page).innerText(), /1\. Kembalikan dulu[\s\S]*2\. Lalu ambil[\s\S]*\n1[\s\S]*gold/);
  await page.waitForTimeout(3200);
  const kiniMerah = await merahnya(page);
  // It can be one short line: the best is often to move a single point.
  assert.ok(merah === 0 && kiniMerah > 15, `yang dikembalikan terlihat merah: ${merah} jadi ${kiniMerah}`);
  assert.ok(await page.getByText("Dikembalikan", { exact: true }).isVisible());

  const dps = Number(isi.match(/DPS\s+([\d.]+)/)![1].replaceAll(".", ""));
  const atribut = panel(page).getByLabel("Attribute di jalurnya");
  if (await atribut.count()) await atribut.selectOption("Dex");
  await panel(page).getByRole("button", { name: "Sudah kupindah semuanya" }).click();
  await page.getByText(/Terakhir dicatat: Memindah \d+ poin passive/).waitFor();
  const kini = Number((await kolom(page).locator(".dps").innerText()).match(/[\d.]+/)![0].replaceAll(".", ""));
  assert.ok(Math.abs(kini - dps) <= Math.max(1, dps * 0.01), `janjinya ${dps}, jadinya ${kini}`);
  // The old answer is about another character now.
  await panel(page).getByRole("button", { name: "Cari susunan terbaik" }).waitFor();
  assert.equal(await pilihan.count(), 0);
  await page.getByRole("button", { name: "Batalkan" }).click();
  await page.getByText("Terakhir dicatat: Passive").waitFor();
  assert.deepEqual(await masalah(page), []);
});

test("cahaya mengalir selama jendelanya dipakai, dan berhenti begitu pemain kembali ke game", async () => {
  const { page } = await siap(build);
  await salahArah(page);
  // Who does not want anything to move has only the tree.
  assert.equal(await page.locator(".tree .above").isHidden(), true);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.locator(".tree .above").waitFor({ state: "visible" });
  const pusat = (nama: "focus" | "blur") => page.evaluate((nama) => {
    document.hasFocus = () => nama === "focus";
    window.dispatchEvent(new Event(nama));
  }, nama);
  await pusat("focus");
  await page.waitForTimeout(1200); // It rises slowly.
  const awal = await gambar(page);
  await page.waitForTimeout(1000);
  const sedetik = (await gambar(page)) - awal;
  assert.ok(sedetik >= 8 && sedetik <= 100, `${sedetik} gambar dalam satu detik`);
  const cahaya = await terang(page);
  assert.ok(cahaya > 300, `${cahaya} titik terang`);
  await pusat("blur");
  await page.waitForTimeout(100);
  const berhenti = await gambar(page);
  await page.waitForTimeout(600);
  assert.equal(await gambar(page), berhenti);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await pusat("focus");
  await page.waitForTimeout(400);
  assert.equal(await gambar(page), berhenti);
  assert.equal(await page.locator(".tree .above").isHidden(), true);
  // And back, without opening the screen again.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForFunction((n) => Number(document.querySelector<HTMLCanvasElement>(".tree .above")!.dataset.pictures) > n, berhenti);
});

test("kartu grafis yang diambil kembali, misalnya setelah laptop tidur, tidak menghilangkan pohonnya", async () => {
  const { page } = await siap(build);
  await salahArah(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const cahaya = page.locator(".tree .above");
  await cahaya.waitFor({ state: "visible" });
  await page.evaluate(() => {
    document.hasFocus = () => true;
    window.dispatchEvent(new Event("focus"));
    const g = window as any;
    g.ambil = document.querySelector<HTMLCanvasElement>(".tree .above")!.getContext("webgl2")!.getExtension("WEBGL_lose_context");
    g.ambil.loseContext();
  });
  await cahaya.waitFor({ state: "hidden" });
  await page.waitForTimeout(200);
  const pohonnya = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(".tree canvas")!;
    return canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data.some((x, i) => i % 4 === 0 && x > 200);
  });
  assert.ok(pohonnya);
  await page.evaluate(() => (window as any).ambil.restoreContext());
  await cahaya.waitFor({ state: "visible" });
  const berapa = await gambar(page);
  await page.waitForFunction((n) => Number(document.querySelector<HTMLCanvasElement>(".tree .above")!.dataset.pictures) > n + 5, berapa);
  await page.waitForTimeout(1200);
  assert.ok((await terang(page)) > 300);
});

test("belum ada poin yang bisa dipindah, dan semuanya muat di jendela kecil", async () => {
  const { page } = await siap(build);
  await pilihTab(page, "Naik level");
  await page.getByRole("button", { name: "Pakai monster level 60" }).click();
  await page.getByRole("button", { name: "Susun ulang" }).click();
  await panel(page).getByRole("button", { name: "Cari susunan terbaik" }).click();
  await panel(page).getByText("Belum ada poin yang bisa dipindah").waitFor();
  await page.setViewportSize({ width: 480, height: 800 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  await page.getByRole("button", { name: "Poin berikutnya" }).click();
  await page.getByRole("region", { name: "Pilih arah" }).waitFor();
});
