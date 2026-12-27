import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { kuat, reference, tambahSkill } from "./fixtures/builds.ts";
import { teks, useJendela } from "./window-helpers.ts";

const { komputerBaru, buka } = useJendela();

test("pertama dibuka tanpa PoB: cara memasang terlihat", async () => {
  const { page, app } = await buka(await komputerBaru());
  const isi = await teks(page);
  assert.match(isi, /Siapkan karaktermu/);
  assert.match(isi, /PathOfBuildingCommunity-PoE2-Setup\.exe/);

  // Links open in the player's own browser, and only the two that the app knows.
  await app.evaluate(({ shell }) => {
    (globalThis as any).dibuka = [];
    shell.openExternal = async (url: string) => void (globalThis as any).dibuka.push(url);
  });
  await page.getByRole("button", { name: "Buka halaman unduhan" }).click();
  await page.evaluate(() => (window as any).assistant.openLink("https://example.com"));
  assert.deepEqual(await app.evaluate(() => (globalThis as any).dibuka), [
    "https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest",
  ]);
});

test("dari memasang PoB sampai Karakterku", async () => {
  const k = await komputerBaru();
  const { page } = await buka(k);
  await k.pasangPob();
  await page.getByRole("button", { name: "Periksa lagi" }).click();
  await page.getByText("Authorize with Path of Exile").waitFor();
  assert.match(await teks(page), /Ditemukan, versi 0\.28\.1/);

  await k.simpan("strongest", tambahSkill(reference, "Herald of Ice"));
  await page.getByRole("button", { name: "Periksa lagi" }).click();
  await page.getByRole("button", { name: /strongest.*Monk level 60/ }).click();
  await page.getByRole("heading", { name: "Skill apa yang paling sering kamu pakai untuk menyerang?" }).waitFor();
  await page.getByText("DPS 206").waitFor();
  assert.match(await teks(page), /Herald of Ice\s+PoB tidak punya angka DPS-nya/);
  await page.getByRole("button", { name: "Pakai Ice Strike" }).click();

  await page.getByRole("heading", { name: "strongest" }).waitFor();
  const isi = await teks(page);
  assert.match(isi, /Data per \d+ \w+ \d{4}, \d\d\.\d\d/);
  assert.match(isi, /DPS dihitung untuk skill Ice Strike/);
  assert.match(isi, /1\.028\s+Life/);
  assert.match(isi, /Fire\s+14 \/ 75%/);
  assert.match(isi, /Storm Pillar, Barbarous Quarterstaff/);
  assert.match(isi, /paling lemah/);
});

test("bisa dipakai dengan keyboard saja", async () => {
  const k = await komputerBaru();
  await k.pasangPob();
  await k.simpan("monk", reference);
  const { page } = await buka(k);
  /** Presses Tab until the focus is on this control. Every stop on the way has to be visible. */
  const tabKe = async (name: RegExp) => {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const { nama, outline } = await page.evaluate(() => {
        const el = document.activeElement as HTMLInputElement;
        return { nama: el.labels?.[0]?.innerText ?? el.innerText ?? "", outline: getComputedStyle(el).outlineStyle };
      });
      assert.notEqual(outline, "none", `fokus tidak terlihat di ${nama}`);
      if (name.test(nama)) return;
    }
    assert.fail(`tidak sampai di ${name}`);
  };
  await tabKe(/^monk/);
  await page.keyboard.press("Enter");
  await page.getByRole("radio", { name: /Ice Strike/ }).waitFor();
  await tabKe(/^Pakai Ice Strike/);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "monk" }).waitFor();
  await tabKe(/^Rak/);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Rak", exact: true }).waitFor();
});

test("jendela tertutup rapat dan tanpa internet", async () => {
  const { page, app } = await buka(await komputerBaru());
  const awal = page.url();
  const luar: string[] = [];
  page.on("request", (request) => void (request.url().startsWith("file:") || luar.push(request.url())));
  await page.reload();
  await page.locator("main[data-ready=true]").waitFor();
  assert.deepEqual(luar, []);
  const hasil = await page.evaluate(async () => ({
    node: [typeof (globalThis as any).process, typeof (globalThis as any).require],
    jendela: window.open("https://example.com") === null,
    ambil: await fetch("https://example.com").then(() => "bisa", () => "ditolak"),
    // Only what the screens need.
    asing: typeof (window as any).assistant.close,
  }));
  assert.deepEqual(hasil, { node: ["undefined", "undefined"], jendela: true, ambil: "ditolak", asing: "undefined" });
  await page.evaluate(() => void (location.href = "https://example.com"));
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(page.url(), awal);
  assert.equal(app.windows().length, 1);
});

test("warna tema memenuhi kontras", async () => {
  const css = await readFile(new URL("../app/ui/styles.css", import.meta.url), "utf8");
  const warna = (name: string) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))![1];
  const terang = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const kontras = (a: string, b: string) => {
    const [x, y] = [terang(warna(a)), terang(warna(b))].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const latar = ["bg", "panel", "raised"];
  for (const name of ["text", "dim", "accent", "pakai", "tergantung", "lewati", "simpan", "rare", "magic", "unique"])
    for (const di of latar) assert.ok(kontras(name, di) >= 4.5, `${name} di ${di}: ${kontras(name, di).toFixed(2)}`);
  for (const di of latar) assert.ok(kontras("edge", di) >= 3, `garis di ${di}`);
});

test("jendela selalu di atas, dan tempatnya diingat", async () => {
  const k = await komputerBaru();
  await k.pasangPob();
  await k.simpan("monk", kuat);
  const { page, app } = await buka(k);
  await page.getByRole("button", { name: /monk/ }).click();
  await page.getByRole("button", { name: "Pakai Ice Strike" }).click();
  const keadaan = (a: typeof app) => a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getNormalBounds());
  // What the app asks of Windows. Whether it gets it depends on the program in front: while someone plays, Windows
  // refuses it to every other program.
  const catat = (a: typeof app) => a.evaluate(({ BrowserWindow }) => {
    const [w] = BrowserWindow.getAllWindows();
    const asli = w.setAlwaysOnTop.bind(w);
    const diminta: boolean[] = (globalThis as any).diminta = [];
    w.setAlwaysOnTop = (isOnTop, ...rest) => { diminta.push(isOnTop); asli(isOnTop, ...rest); };
  });
  const diminta = (a: typeof app) => a.evaluate(() => (globalThis as any).diminta as boolean[]);
  const fokus = (a: typeof app) => a.evaluate(({ app, BrowserWindow }) => { app.emit("browser-window-focus", {}, BrowserWindow.getAllWindows()[0]); });
  await catat(app);
  await fokus(app);
  assert.deepEqual(await diminta(app), [], "tidak meminta apa pun kalau pemain tidak memilihnya");
  const pin = page.getByLabel("Jendela selalu di atas");
  assert.equal(await pin.isChecked(), false);
  await pin.check();
  for (const sampai = Date.now() + 5000; !(await diminta(app)).length && Date.now() < sampai;) await page.waitForTimeout(50);
  assert.deepEqual(await diminta(app), [true]);
  await app.evaluate(({ BrowserWindow }) => {
    const [w] = BrowserWindow.getAllWindows();
    w.setBounds({ x: 40, y: 30, width: 700, height: 650 });
    // What Windows makes of it at the moment of closing is not what the player chose.
    w.setAlwaysOnTop(false);
  });
  const sebelum = await keadaan(app);
  await app.close();
  const lagi = await buka(k);
  const sesudah = await keadaan(lagi.app);
  // Opened while a game was in front: Windows refused, so the app asks again as soon as the player comes to it.
  await lagi.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setAlwaysOnTop(false));
  await catat(lagi.app);
  await fokus(lagi.app);
  assert.deepEqual(await diminta(lagi.app), [true]);
  // With a scaled screen Windows rounds these, but not a little further every time.
  for (const sisi of ["x", "y", "width", "height"] as const) assert.ok(Math.abs(sesudah[sisi] - sebelum[sisi]) <= 10, `${sisi}: ${sesudah[sisi]} dan ${sebelum[sisi]}`);
  const tersimpan = await readFile(join(k.dataDir, "jendela.json"), "utf8");
  assert.equal(await lagi.page.getByLabel("Jendela selalu di atas").isChecked(), true);
  await lagi.app.close();
  assert.equal(await readFile(join(k.dataDir, "jendela.json"), "utf8"), tersimpan);
  // On a screen that is gone, or a broken file: the usual place.
  for (const isi of ['{"bounds":{"x":90000,"y":90000,"width":700,"height":650},"isOnTop":false}', "rusak"]) {
    await writeFile(join(k.dataDir, "jendela.json"), isi);
    const { app } = await buka(k);
    const { width, height } = await keadaan(app);
    assert.ok(Math.abs(width - 1100) <= 10 && Math.abs(height - 800) <= 10, `${isi}: ${width} x ${height}`);
    await app.close();
  }
});
