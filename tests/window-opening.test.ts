import assert from "node:assert/strict";
import { test } from "node:test";
import type { View } from "../app/core/types.ts";
import { kuat } from "./fixtures/builds.ts";
import { type Jendela, kolom, useJendela } from "./window-helpers.ts";

// The opening, with movement. The other tests have movement turned off, and then it ends at once.

const { komputerBaru, buka, siap } = useJendela();
const pembuka = (page: Jendela["page"]) => page.locator(".opening");

/** What the app really said, before the test held it back. */
const asli = new WeakMap<Jendela["page"], View>();

/** Opens the screens again, and holds back what the rest of the app says until the test lets it through. */
async function ulangi({ app, page }: Jendela, ubah: Partial<View> = {}) {
  if (!asli.has(page)) asli.set(page, (await page.evaluate(() => window.assistant.hello())).view);
  const view = asli.get(page)!;
  const kirim = (bagian: Partial<View>) =>
    app.evaluate((_, view) => (globalThis as any).kirim("view", view), { ...view, ...ubah, ...bagian });
  const awal: View = { ...view, ...ubah, isReady: false, pob: { kind: "missing" }, character: null, busy: "Menyalakan mesin hitung…" };
  await app.evaluate(({ BrowserWindow, ipcMain }, view) => {
    // The app itself goes on calculating, and would say that it is ready.
    const { webContents } = BrowserWindow.getAllWindows()[0];
    (globalThis as any).kirim ??= webContents.send.bind(webContents);
    webContents.send = () => {};
    ipcMain.removeHandler("hello");
    ipcMain.handle("hello", () => ({ view, item: null, isOnTop: false, version: "tes" }));
  }, awal);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  // How long the player waits for the opening once everything is ready.
  await page.evaluate(() => {
    let mulai = 0;
    new MutationObserver((_, observer) => {
      if (!mulai && document.querySelector("main")) mulai = performance.now();
      if (!mulai || document.querySelector(".opening")) return;
      observer.disconnect();
      document.body.dataset.lama = String(performance.now() - mulai);
    }).observe(document.body, { childList: true, subtree: true });
  });
  return {
    mesinSiap: () => kirim({ isReady: false, character: null, busy: "Membaca karakter…" }),
    semuaSiap: () => kirim({ isReady: true, busy: null }),
    lama: async () => {
      await pembuka(page).waitFor({ state: "detached" });
      return Number(await page.locator("body").getAttribute("data-lama"));
    },
  };
}
const nyala = (page: Jendela["page"], nama: string) => page.locator(`.opening[data-tree=lit][data-name="${nama}"]`).waitFor();

test("nama karakter sudah terukir sebelum mesin siap, lalu menjadi judul kolomnya", async () => {
  const jendela = await siap(kuat);
  const { page } = jendela;
  const semula = await kolom(page).innerText();
  const tahap = await ulangi(jendela);
  await nyala(page, "monk");
  assert.match(await pembuka(page).getByRole("status").innerText(), /Menyalakan mesin hitung/);
  assert.equal(await kolom(page).count(), 0);
  await tahap.mesinSiap();
  await page.getByText("Membaca karakter…").waitFor();
  await page.waitForTimeout(700);
  assert.equal(await kolom(page).count(), 0, "menunggu karakternya");
  await tahap.semuaSiap();
  const lama = await tahap.lama();
  assert.ok(lama > 300 && lama < 1300, `${lama} ms`);
  assert.equal(await page.locator(".side .who").evaluate((el) => getComputedStyle(el).visibility), "visible");
  // The numbers have rolled to what they are, and nothing keeps moving.
  await page.waitForTimeout(800);
  assert.equal((await kolom(page).innerText()).replace(/Versi .*/, ""), semula.replace(/Versi .*/, ""));
  assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => !(a.effect as KeyframeEffect).target!.closest(".ghost")).length), 0);
});

test("bisa dilewati dengan tombol dan klik begitu siap, dan tidak menghalangi", async () => {
  const jendela = await siap(kuat);
  const { page } = jendela;
  for (const jenis of ["keydown", "pointerdown"]) {
    const tahap = await ulangi(jendela);
    await nyala(page, "monk");
    await page.keyboard.press("a");
    await page.mouse.click(300, 300);
    assert.equal(await pembuka(page).count(), 1, "belum ada yang bisa dibuka");
    // A tenth of a second after everything is ready, faster than a test could press it.
    await page.evaluate((jenis) => new MutationObserver((_, observer) => {
      if (!document.querySelector(".side")) return;
      observer.disconnect();
      setTimeout(() => document.body.dispatchEvent(new Event(jenis, { bubbles: true })), 100);
    }).observe(document.body, { childList: true, subtree: true }), jenis);
    await tahap.semuaSiap();
    const lama = await tahap.lama();
    assert.ok(lama < 300, `${jenis}: ${lama} ms`);
    assert.equal(await page.locator(".side .who").evaluate((el) => getComputedStyle(el).visibility), "visible");
  }
});

test("nama yang panjang dan beraksen muat, di loading dan di kolomnya", async () => {
  const k = await komputerBaru();
  await k.pasangPob();
  const nama = "Penjaga_Malam_Abadi_Çelik_Ğüzel";
  await k.simpan(nama, kuat);
  const jendela = await buka(k);
  const { page } = jendela;
  await page.getByRole("button", { name: new RegExp(nama) }).click();
  await page.getByRole("button", { name: "Pakai Ice Strike" }).click();
  await kolom(page).waitFor();
  for (const [width, height] of [[1100, 800], [480, 600]]) {
    await page.setViewportSize({ width, height });
    const tahap = await ulangi(jendela);
    await nyala(page, nama);
    const lebar = Number(await pembuka(page).getAttribute("data-width"));
    assert.ok(lebar > 0.4 && lebar < 0.8, `lebar di batu: ${lebar}`);
    await tahap.semuaSiap();
    await tahap.lama();
    assert.deepEqual(await page.locator(".side").evaluate((el) => [el.scrollWidth <= el.clientWidth, el.querySelector(".who")!.scrollWidth <= el.querySelector(".who")!.clientWidth]), [true, true], `${width} px`);
  }
});

test("tanpa karakter namanya aplikasi ini, dan berakhir di Panduan awal", async () => {
  const jendela = await buka(await komputerBaru());
  const { page } = jendela;
  const tahap = await ulangi(jendela);
  await nyala(page, "Asisten PoE2");
  await tahap.semuaSiap();
  const lama = await tahap.lama();
  assert.ok(lama < 1300, `${lama} ms`);
  await page.getByRole("heading", { name: "Siapkan karaktermu" }).waitFor();
});

test("kartu grafis berhenti di tengah jalan: aplikasinya tetap terbuka", async () => {
  const jendela = await siap(kuat);
  const { page } = jendela;
  const tahap = await ulangi(jendela);
  await nyala(page, "monk");
  await page.evaluate(() => document.querySelector<HTMLCanvasElement>(".opening canvas")!.getContext("webgl")!.getExtension("WEBGL_lose_context")!.loseContext());
  await page.locator(".opening[data-tree=still]").waitFor();
  await page.locator(".opening .plain-name", { hasText: "monk" }).waitFor();
  await tahap.semuaSiap();
  assert.ok(await tahap.lama() < 1300);
  await page.getByRole("heading", { name: "monk" }).waitFor();
});

test("tanpa WebGL: gambar diam dengan nama biasa, lalu aplikasinya terbuka", async () => {
  const k = await komputerBaru();
  await k.pasangPob();
  await k.simpan("monk", kuat);
  const jendela = await buka(k, ["--disable-gpu", "--disable-software-rasterizer"]);
  const { page } = jendela;
  assert.equal(await page.evaluate(() => document.createElement("canvas").getContext("webgl")), null);
  await page.getByRole("button", { name: /monk/ }).click();
  await page.getByRole("button", { name: "Pakai Ice Strike" }).click();
  await kolom(page).waitFor();
  const tahap = await ulangi(jendela);
  await page.locator(".opening[data-tree=still]").waitFor();
  await page.locator(".opening .plain-name", { hasText: "monk" }).waitFor();
  await tahap.semuaSiap();
  assert.ok(await tahap.lama() < 1300);
  await page.getByRole("heading", { name: "monk" }).waitFor();
});

test("apa pun yang gagal di loading, aplikasinya tetap terbuka", async () => {
  const jendela = await siap(kuat);
  const { page } = jendela;
  // No canvas at all, and then something that nobody thought of.
  await page.addInitScript(() => void (HTMLCanvasElement.prototype.getContext = () => null));
  const tahap = await ulangi(jendela);
  await page.locator(".opening .plain-name", { hasText: "monk" }).waitFor();
  await tahap.semuaSiap();
  assert.ok(await tahap.lama() < 1300);
  await page.getByRole("heading", { name: "monk" }).waitFor();
  await page.addInitScript(() => void (HTMLCanvasElement.prototype.getContext = () => { throw new Error("tidak terduga"); }));
  const lagi = await ulangi(jendela);
  await page.locator(".opening").waitFor();
  await lagi.semuaSiap();
  assert.ok(await lagi.lama() < 1300);
  await page.getByRole("heading", { name: "monk" }).waitFor();
});

test("tanpa gerakan: terbuka begitu siap", async () => {
  const jendela = await siap(kuat);
  const { page } = jendela;
  const tahap = await ulangi(jendela);
  await nyala(page, "monk");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await tahap.semuaSiap();
  const lama = await tahap.lama();
  assert.ok(lama < 100, `${lama} ms`);
});
