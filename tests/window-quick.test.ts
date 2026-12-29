import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import type { Page } from "playwright-core";
import { dukung, kuat, pakai } from "./fixtures/builds.ts";
import { ringDenganBarisNgawur, ringFire30 } from "./fixtures/items.ts";
import { fixture } from "./paths.ts";
import { type Jendela, kotak, masalah, pilihTab, putusan, salinLaluBuka, teks, useJendela } from "./window-helpers.ts";

// Putusan kilat in the real app, with a watcher that does what the test says. Nothing appears on the screen.

const { siap, buka } = useJendela();
let folder: string;
before(async () => {
  folder = await mkdtemp(join(tmpdir(), "kilat "));
  await cp(fixture("watch-file.lua"), join(folder, "watch-file.lua"));
});
after(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

const PENGAMAT = () => `--watcher=${join(folder, "watch-file.lua")}`;
const sakelar = (page: Page) => page.getByLabel("Tampilkan putusan di atas game setelah Ctrl+C");

const helm = (nama: string, efek: string) => `Item Class: Helmets\nRarity: ${efek ? "Rare" : "Normal"}\n${nama}Hooded Mask\n--------\nEvasion Rating: 46\nEnergy Shield: 19\n--------\nRequires: Level 16, 15 Dex, 15 Int\n--------\nItem Level: 20\n${efek && `--------\n${efek}\n`}`;
const helmPolos = helm("", "");
/** Wears something that is worse than an empty mask. */
const helmBuruk = pakai(dukung(kuat, "Ice Strike", "Rapid Attacks I"), "Helmet", helm("Grim Veil\n", "+46 to maximum Life\n+300 to maximum Mana\n25% reduced Damage"));

/** The app of a player who has done the setup, with the watcher of the test. */
async function siapKilat(xml = kuat): Promise<Jendela> {
  const jendela = await siap(xml, [PENGAMAT()]);
  await pilihTab(jendela.page, "Cek item");
  return jendela;
}

/** Turns it on, and returns the page of the box above the game. */
async function nyalakan({ app, page }: Jendela): Promise<Page> {
  const muncul = app.waitForEvent("window");
  await sakelar(page).check();
  const layar = await muncul;
  layar.setDefaultTimeout(10_000);
  await layar.emulateMedia({ reducedMotion: "reduce" });
  await layar.waitForLoadState();
  return layar;
}

const kata = (baris: string) => writeFile(join(folder, "salinan"), baris);

/** The player presses Ctrl+C in the game, or something is copied in another program. Leaves the real clipboard alone. */
async function salin({ app }: Jendela, isi: string, dari = "game 700 400") {
  await app.evaluate(({ clipboard }, isi) => {
    const g = globalThis as any;
    g.dibaca ??= 0;
    clipboard.readText = async () => (g.dibaca++, isi);
  }, isi);
  await kata(dari);
}
const dibaca = ({ app }: Jendela) => app.evaluate(() => (globalThis as any).dibaca ?? 0);
const jumlahJendela = ({ app }: Jendela) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);

test("mati dulu, dijelaskan, lalu putusan muncul setelah Ctrl+C di game dan itemnya menunggu di Cek item", async () => {
  const jendela = await siapKilat();
  const { app, page } = jendela;
  assert.equal(await sakelar(page).isChecked(), false);
  assert.equal(await jumlahJendela(jendela), 1);
  assert.match(await teks(page), /sekali untuk setiap Ctrl\+C/);
  assert.match(await teks(page), /Windowed Fullscreen/);

  // What the app asks for: Windows can refuse it while someone plays on this computer.
  await app.evaluate(({ BrowserWindow }) => {
    const asli = BrowserWindow.prototype.setAlwaysOnTop;
    BrowserWindow.prototype.setAlwaysOnTop = function (...minta) {
      if (this.getTitle() === "Putusan kilat") (globalThis as any).diminta = minta;
      return asli.apply(this, minta);
    };
  });
  const layar = await nyalakan(jendela);
  assert.equal((await layar.locator("body").innerText()).trim(), "");
  const sifat = await app.evaluate(({ BrowserWindow }) => {
    const box = BrowserWindow.getAllWindows().find((w) => w.getTitle() === "Putusan kilat")!;
    return { fokus: box.isFocusable(), diminta: (globalThis as any).diminta, terlihat: box.isVisible() };
  });
  assert.deepEqual(sifat, { fokus: false, diminta: [true, "screen-saver"], terlihat: false });

  await salin(jendela, ringFire30.replaceAll("\n", "\r\n"));
  await layar.locator(".stamp").waitFor();
  const isi = await layar.locator("body").innerText();
  assert.match(isi, /^(PAKAI|TERGANTUNG|LEWATI)\s+[+−]\d+,\d%\s+Cinder Coil Iron Ring\s+Ring [12], mengganti .+/);
  const alasan = await layar.getByRole("listitem").allInnerTexts();
  assert.equal(await dibaca(jendela), 1);
  // The window of the player stays where it was, until the player comes to it.
  assert.equal(await kotak(page).inputValue(), "");

  // The same verdict as in Cek item, and the clipboard is not read again for it.
  const cap = (await layar.locator(".stamp").innerText()).trim();
  const nilai = (await layar.locator(".gain").innerText()).trim();
  await app.evaluate(({ app, BrowserWindow }) => app.emit("browser-window-focus", {}, BrowserWindow.getAllWindows()[0]));
  await putusan(page).waitFor();
  assert.equal((await putusan(page).innerText()).trim(), cap);
  assert.ok((await page.getByTestId("nilai").innerText()).endsWith(nilai));
  assert.deepEqual(await page.getByTestId("alasan").getByRole("listitem").allInnerTexts(), alasan);
  assert.match(await kotak(page).inputValue(), /Cinder Coil/);
  assert.equal(await dibaca(jendela), 1);
});

test("kenapa: kotaknya menyebut efek yang membuat bedanya, sama dengan Cek item", async () => {
  const jendela = await siapKilat(helmBuruk);
  const layar = await nyalakan(jendela);
  await salin(jendela, helmPolos);
  await layar.locator(".stamp").waitFor();
  const kenapa = await layar.locator(".why").allInnerTexts();
  assert.equal(kenapa[0], "DPS naik terutama karena 25% reduced Damage di Grim Veil ikut hilang.");
  assert.match(kenapa[1], /^Mana turun .* Itu tidak masuk nilai\.$/);
  const { app, page } = jendela;
  await app.evaluate(({ app, BrowserWindow }) => app.emit("browser-window-focus", {}, BrowserWindow.getAllWindows()[0]));
  await putusan(page).waitFor();
  await page.locator(".why").first().waitFor();
  assert.deepEqual(await page.locator(".why").allInnerTexts(), kenapa);
  assert.deepEqual(await masalah(page), []);
  if (process.env.POTRET) {
    await layar.evaluate(() => void (document.documentElement.style.background = "#2a2620"));
    await layar.screenshot({ path: join(process.env.POTRET, "kotak-kenapa.png") });
    await page.screenshot({ path: join(process.env.POTRET, "cek-kenapa.png"), fullPage: true });
  }
});

test("Ctrl+Shift+C mencatat item yang dipasang, hanya selama game di depan, dan sekali lagi membatalkannya", async () => {
  const jendela = await siapKilat(helmBuruk);
  const { app, page } = jendela;
  await app.evaluate(({ globalShortcut }) => {
    const g = globalThis as any;
    g.tombol = null;
    globalShortcut.register = ((code: string, tekan: () => void) => ((g.tombol = { code, tekan }), true)) as any;
    globalShortcut.unregister = () => void (g.tombol = null);
  });
  const tombol = () => app.evaluate(() => (globalThis as any).tombol?.code ?? null);
  const tekan = () => app.evaluate(() => (globalThis as any).tombol.tekan());
  const tunggu = async (isi: string | null) => { for (let i = 0; i < 200 && (await tombol()) !== isi; i++) await page.waitForTimeout(20); assert.equal(await tombol(), isi); };
  const layar = await nyalakan(jendela);
  const dipakai = () => page.evaluate(async () => (await (window as any).assistant.hello()).view.character.info.gear.map(({ name }: { name: string }) => name) as Promise<string[]>);
  const semula = await dipakai();
  await kata("front");
  await page.waitForTimeout(100);
  assert.equal(await tombol(), null, "belum ada item");
  await salin(jendela, helmPolos);
  await layar.getByText("Sudah kamu pasang? Tekan Ctrl+Shift+C.").waitFor();
  assert.equal(await tombol(), "Control+Shift+C");
  // Another program is in front: the key is its own again.
  await kata("open");
  await tunggu(null);
  await kata("front");
  await tunggu("Control+Shift+C");

  await tekan();
  await layar.getByText(/^Tercatat dipakai di Helmet/).waitFor();
  assert.ok((await dipakai()).includes("Hooded Mask"), String(await dipakai()));
  assert.equal(await dibaca(jendela), 1, "clipboard tidak dibaca lagi");
  await tekan();
  await layar.getByText("Dibatalkan. Karaktermu kembali seperti tadi.").waitFor();
  assert.deepEqual(await dipakai(), semula);

  await sakelar(page).uncheck();
  assert.equal(await tombol(), null);
});

test("tombol yang dipakai program lain dikatakan, dan tidak ditawarkan", async () => {
  const jendela = await siapKilat(helmBuruk);
  await jendela.app.evaluate(({ globalShortcut }) => void (globalShortcut.register = (() => false) as any));
  const layar = await nyalakan(jendela);
  await kata("front");
  await jendela.page.waitForTimeout(100);
  await salin(jendela, helmPolos);
  await layar.locator(".stamp").waitFor();
  assert.equal(await layar.getByText(/Ctrl\+Shift\+C/).count(), 0);
  await jendela.page.getByText("Ctrl+Shift+C sedang dipakai program lain.").waitFor();
});

test("kotaknya hilang sendiri, dan muncul lagi untuk item yang sama", async () => {
  const jendela = await siapKilat();
  const layar = await nyalakan(jendela);
  for (let i = 0; i < 2; i++) {
    await salin(jendela, ringFire30);
    await layar.locator(".stamp").waitFor();
    const t = performance.now();
    await layar.locator(".glance").waitFor({ state: "detached" });
    const lama = performance.now() - t;
    assert.ok(lama > 4500 && lama < 7500, `${lama} ms`);
  }
  assert.equal(await dibaca(jendela), 2);
});

test("salinan program lain tidak dibaca, dan teks yang bukan item tidak tampil", async () => {
  const jendela = await siapKilat();
  const { page } = jendela;
  const layar = await nyalakan(jendela);
  await salin(jendela, "password-rahasia-123", "other");
  await page.waitForTimeout(400);
  assert.equal(await dibaca(jendela), 0);
  await salin(jendela, "password-rahasia-123");
  await page.waitForTimeout(400);
  assert.equal(await dibaca(jendela), 1);
  for (const p of [page, layar]) assert.doesNotMatch(await p.content(), /rahasia/);
  assert.equal(await layar.locator(".glance").count(), 0);

  // An item from the game, and then another one from the trade site: the newest is in Cek item.
  await salin(jendela, ringFire30);
  await layar.locator(".stamp").waitFor();
  await kata("other");
  await page.waitForTimeout(200);
  await salinLaluBuka(jendela, ringDenganBarisNgawur);
  await putusan(page).waitFor();
  assert.match(await kotak(page).inputValue(), /Tiny Hat/);
});

test("catatan disebut, dan isi yang panjang tetap di dalam jendelanya", async () => {
  const jendela = await siapKilat();
  const layar = await nyalakan(jendela);
  await salin(jendela, ringDenganBarisNgawur);
  await layar.getByText("Ada catatan lain di Cek item.").waitFor();
  const muat = async () => layar.evaluate(() => {
    const { left, top, right, bottom } = document.querySelector(".glance")!.getBoundingClientRect();
    const samping = [...document.querySelectorAll(".glance *")].filter((el) => el.getBoundingClientRect().right > right + 0.5).map((el) => el.outerHTML.slice(0, 80));
    return [...samping, ...(left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight ? [] : [`${left},${top} sampai ${right},${bottom} di ${innerWidth}x${innerHeight}`])];
  });
  assert.deepEqual(await muat(), []);
  const panjang = "Fire Resistance −34%, turun di bawah batas 75% yang harus dijaga sebelum masuk Act berikutnya, dan max hit fire ikut turun jauh";
  await jendela.app.evaluate(({ BrowserWindow }, panjang) => {
    const box = BrowserWindow.getAllWindows().find((w) => w.getTitle() === "Putusan kilat")!;
    box.webContents.send("box", { place: "top", stays: 60_000, box: {
      kind: "verdict", verdict: "SIMPAN", stamp: "SIMPAN sampai level 100", gain: "+1.234,5%", isLoss: false, name: "Corpsewade of the Unbroken Circle, Runeforged Expert Waxed Footwraps", rarity: "RARE",
      where: "Body Armour, mengganti Morbid Shelter, Expert Hexer's Robe", reasons: [panjang, `${panjang}.`, `${panjang}!`], hasNotes: true, shelf: "offer", wear: true,
      remarks: ["Ketahanan turun terutama karena Fire Damage from Hits Contributes to Shock Chance instead of Flammability Magnitude and Ignite Chance di Corpsewade of the Unbroken Circle ikut hilang.", "Mana turun 12.345 → 1.234 (−90,0%). Itu tidak masuk nilai."] } });
  }, panjang);
  await layar.getByText("SIMPAN sampai level 100").waitFor();
  assert.deepEqual(await muat(), [], "isi terpanjang");
});

test("letaknya bisa dipilih dan dilihat, dan diingat bersama sakelarnya", async () => {
  const jendela = await siapKilat();
  const { app, page, k } = jendela;
  let layar = await nyalakan(jendela);
  const letak = () => app.evaluate(({ BrowserWindow, screen }) => {
    const { x, y, width, height } = BrowserWindow.getAllWindows().find((w) => w.getTitle() === "Putusan kilat")!.getBounds();
    const layar = screen.getPrimaryDisplay().bounds;
    return { kiri: x - layar.x, kanan: layar.width - (x + width), atas: y - layar.y, bawah: layar.height - (y + height) };
  });
  await page.getByRole("button", { name: "Lihat letaknya" }).click();
  await layar.getByText("Putusannya muncul di sini.").waitFor();
  const { kiri, kanan, atas } = await letak();
  assert.ok(Math.abs(kiri - kanan) <= 2 && atas === 0, JSON.stringify({ kiri, kanan, atas }));

  await page.getByLabel("Letak").selectOption({ label: "Kanan atas" });
  await layar.locator("body.top-right").waitFor();
  assert.ok(Math.abs((await letak()).kanan) <= 1);
  await page.getByLabel("Letak").selectOption({ label: "Tengah bawah" });
  await layar.locator("body.bottom").waitFor();
  assert.ok(Math.abs((await letak()).bawah) <= 1);
  await app.close();

  const lagi = await buka(k, [PENGAMAT()]);
  await pilihTab(lagi.page, "Cek item");
  assert.equal(await sakelar(lagi.page).isChecked(), true);
  assert.equal(await lagi.page.getByLabel("Letak").inputValue(), "bottom");
  while (lagi.app.windows().length < 2) await lagi.page.waitForTimeout(50);
  layar = lagi.app.windows().find((p) => p !== lagi.page)!;
  await salin(lagi, ringFire30);
  await layar.locator(".stamp").waitFor({ timeout: 10_000 });
  assert.equal(JSON.parse(await readFile(join(k.dataDir, "jendela.json"), "utf8")).quick.isOn, true);

  // Turned off, nothing is left that watches.
  await sakelar(lagi.page).uncheck();
  assert.equal(await jumlahJendela(lagi), 1);
  await kata("game 700 400");
  await lagi.page.waitForTimeout(300);
  assert.equal(await dibaca(lagi), 1);
});

test("pengamat yang berhenti sendiri dikatakan, dan bisa dinyalakan lagi", async () => {
  await rm(join(folder, "salinan"), { force: true });
  const jendela = await siapKilat();
  const { page } = jendela;
  await nyalakan(jendela);
  await kata("berhenti");
  await page.getByText("Putusan kilat berhenti sendiri.").waitFor();
  assert.equal(await jumlahJendela(jendela), 1);
  await sakelar(page).uncheck();
  assert.equal(await page.getByText("Putusan kilat berhenti sendiri.").count(), 0);
  const layar = await nyalakan(jendela);
  await salin(jendela, ringFire30);
  await layar.locator(".stamp").waitFor();
});

test("menutup jendela aplikasi menutup semuanya, dan di jendela sempit pengaturannya tetap bisa dipakai", async () => {
  const jendela = await siapKilat();
  const { app, page } = jendela;
  await nyalakan(jendela);
  await page.setViewportSize({ width: 480, height: 800 });
  assert.deepEqual(await masalah(page), []);
  const tutup = app.waitForEvent("close", { timeout: 8000 });
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() !== "Putusan kilat")!.close());
  await tutup;
});

test("Ctrl+C kedua menyimpan item ke Rak, dan aplikasinya ikut berubah", async () => {
  const jendela = await siapKilat();
  const { page } = jendela;
  const layar = await nyalakan(jendela);
  await salin(jendela, ringFire30);
  await layar.getByText("Ctrl+C lagi untuk simpan ke Rak").waitFor();
  await kata("game 700 400");
  await layar.getByText(/^Tersimpan di Rak/).waitFor();
  assert.equal(await dibaca(jendela), 2, "satu kali baca untuk setiap Ctrl+C");
  await pilihTab(page, "Rak");
  await page.getByText("Cinder Coil").first().waitFor();
  await kata("game 700 400");
  await layar.getByText("Sudah ada di Rak").waitFor();
});

test("Periksa aplikasi: barisnya berubah begitu game terlihat, disalin, dan kotaknya tampil", async () => {
  const jendela = await siapKilat();
  const { app, page } = jendela;
  const layar = await nyalakan(jendela);
  await page.getByRole("button", { name: "Periksa aplikasi" }).click();
  const panel = page.getByRole("region", { name: "Periksa aplikasi" });
  const baris = (nama: string, keadaan: string) => panel.getByRole("listitem").filter({ hasText: nama }).getByText(keadaan, { exact: true }).waitFor();
  await baris("Game dikenali", "Menunggu");
  await kata("open");
  await baris("Game dikenali", "Jalan");
  await baris("Ctrl+C di game", "Menunggu");
  await salin(jendela, ringFire30);
  await layar.locator(".stamp").waitFor();
  await baris("Ctrl+C di game", "Jalan");
  await baris("Kotak putusan", "Jalan");
  await baris("Catat otomatis", "Mati");
  await app.evaluate(({ clipboard }) => void (clipboard.writeText = ((text: string) => ((globalThis as any).laporan = text)) as any));
  await panel.getByRole("button", { name: "Salin laporan" }).click();
  await panel.getByRole("button", { name: "Tersalin" }).waitFor();
  const laporan = await app.evaluate(() => (globalThis as any).laporan as string);
  assert.match(laporan, /^Asisten PoE2 \d+\.\d+\.\d+, Windows [\d.]+\n/);
  assert.doesNotMatch(laporan, /Cinder|monk|\\/i);
  await page.setViewportSize({ width: 480, height: 800 });
  assert.deepEqual(await masalah(page), []);
});
