import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import type { Page } from "playwright-core";
import { ARTS } from "../app/ui/card/art.ts";
import { dukung, kuat } from "./fixtures/builds.ts";
import { type Jendela, masalah, useJendela } from "./window-helpers.ts";

// The card of the character, on the screen.

const { siap } = useJendela();
const monk = dukung(kuat, "Ice Strike", "Rapid Attacks I");
const panel = (page: Page) => page.getByRole("region", { name: "Kartu karakter" });
const kartu = (page: Page) => panel(page).getByRole("img", { name: /^Kartu / });
/** Copies nothing for real, and remembers what the app wanted to copy. */
const pegangClipboard = ({ app }: Jendela) => app.evaluate(({ clipboard }) => {
  (clipboard as any).write = async (items: any[]) => {
    const blob = await items[0].getType("image/png");
    (globalThis as any).disalin = Buffer.from(await blob.arrayBuffer()).toString("base64");
  };
});
const pilihBerkas = ({ app }: Jendela, path: string | null) => app.evaluate(({ dialog }, path) => {
  const g = globalThis as any;
  g.ditanya = [];
  dialog.showOpenDialog = (async (_window: unknown, options: unknown) => (g.ditanya.push(options), { canceled: !path, filePaths: path ? [path] : [] })) as any;
  dialog.showSaveDialog = (async (_window: unknown, options: unknown) => (g.ditanya.push(options), { canceled: !path, filePath: path ?? "" })) as any;
}, path);
/** The mean colour of a part of the card. */
const warna = (page: Page, x: number, y: number, lebar: number, tinggi: number) => page.evaluate(([x, y, lebar, tinggi]) => {
  const { data } = document.querySelector<HTMLCanvasElement>(".showcase canvas")!.getContext("2d")!.getImageData(x, y, lebar, tinggi);
  const jumlah = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) jumlah[k] += data[i + k];
  return jumlah.map((n) => Math.round(n / (data.length / 4)));
}, [x, y, lebar, tinggi]);
async function buka(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Buat kartu untuk dipamerkan" }).click();
  await kartu(page).waitFor({ timeout: 60_000 });
}
const siapDisalin = (page: Page) => panel(page).getByRole("button", { name: "Salin gambar" }).and(page.locator(":enabled")).waitFor();

test("kartu digambar, lukisannya bisa diganti, lalu disalin dan disimpan tanpa menimpa", async () => {
  const jendela = await siap(monk);
  const { page, k } = jendela;
  await pegangClipboard(jendela);
  await buka(page);
  await siapDisalin(page);
  assert.deepEqual(await kartu(page).evaluate((el) => [(el as HTMLCanvasElement).width, (el as HTMLCanvasElement).height]), [2400, 1350]);
  // The Monk gets the print on light paper, and the next one is dark.
  const [siang] = await warna(page, 960, 700, 20, 200);
  assert.ok(siang > 190, String(siang));
  await panel(page).getByRole("radio", { name: "Benkei melawan ombak" }).check();
  await page.waitForFunction(() => document.querySelector<HTMLCanvasElement>(".showcase canvas")!.getContext("2d")!.getImageData(965, 700, 1, 1).data[0] < 70);
  await siapDisalin(page);
  assert.match(await panel(page).innerText(), /Yoshitoshi, 1886, domain publik/);

  await panel(page).getByRole("button", { name: "Salin gambar" }).click();
  await panel(page).getByText("Tersalin. Tempel di Discord dengan Ctrl+V.").waitFor();
  const disalin = Buffer.from(await jendela.app.evaluate(() => (globalThis as any).disalin as string), "base64");
  assert.equal(disalin.subarray(1, 4).toString(), "PNG");
  assert.deepEqual([disalin.readUInt32BE(16), disalin.readUInt32BE(20)], [2400, 1350]);

  const tujuan = join(k.documents, "kartu.png");
  await pilihBerkas(jendela, tujuan);
  await panel(page).getByRole("button", { name: "Simpan gambar" }).click();
  await panel(page).getByText(`Tersimpan: ${tujuan}`).waitFor();
  assert.ok((await readFile(tujuan)).equals(disalin));
  const [{ defaultPath }] = await jendela.app.evaluate(() => (globalThis as any).ditanya as { defaultPath: string }[]);
  assert.match(defaultPath, /monk kartu level 60\.png$/);
  await writeFile(tujuan, "milik pemain");
  await panel(page).getByRole("button", { name: "Simpan gambar" }).click();
  await panel(page).getByText("Sudah ada berkas dengan nama itu").waitFor();
  assert.equal(await readFile(tujuan, "utf8"), "milik pemain");

  assert.deepEqual(await masalah(page), []);
  // The choice is still there the next time.
  await panel(page).getByRole("button", { name: "Tutup" }).click();
  await page.getByRole("button", { name: "Kartu karakter", exact: true }).click();
  await kartu(page).waitFor();
  assert.ok(await panel(page).getByRole("radio", { name: "Benkei melawan ombak" }).isChecked());
  await page.setViewportSize({ width: 480, height: 800 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
});

test("nama bisa disembunyikan, dan gambar sendiri dipakai, atau ditolak dengan alasan", async () => {
  const jendela = await siap(monk);
  const { page, k } = jendela;
  await buka(page);
  await siapDisalin(page);
  assert.equal(await kartu(page).getAttribute("aria-label"), "Kartu monk level 60");
  const nama = () => warna(page, 985, 30, 400, 100);
  const sebelum = await nama();
  await panel(page).getByRole("checkbox", { name: "Tulis nama karakter" }).uncheck();
  await siapDisalin(page);
  assert.equal(await kartu(page).getAttribute("aria-label"), "Kartu Monk level 60");
  assert.notDeepEqual(await nama(), sebelum);

  const rusak = join(k.documents, "rusak.png");
  await writeFile(rusak, "bukan gambar");
  await pilihBerkas(jendela, rusak);
  await panel(page).getByRole("button", { name: "Pakai gambar sendiri" }).click();
  await panel(page).getByText("Gambar itu tidak bisa dibaca").waitFor();

  // A wide picture, green on the left and blue on the right.
  const lebar = join(k.documents, "layar.png");
  await writeFile(lebar, Buffer.from(await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 1920, height: 1080 });
    const c = canvas.getContext("2d")!;
    [c.fillStyle] = ["#00ff00"];
    c.fillRect(0, 0, 960, 1080);
    [c.fillStyle] = ["#0000ff"];
    c.fillRect(960, 0, 960, 1080);
    return canvas.toDataURL("image/png").split(",")[1];
  }), "base64"));
  await pilihBerkas(jendela, lebar);
  await panel(page).getByRole("button", { name: "Pakai gambar sendiri" }).click();
  await panel(page).getByRole("slider", { name: "Geser gambarnya" }).waitFor();
  await siapDisalin(page);
  assert.deepEqual([await warna(page, 100, 300, 50, 50), await warna(page, 800, 300, 50, 50)], [[0, 255, 0], [0, 0, 255]]);
  await panel(page).getByRole("slider").focus();
  await page.keyboard.press("Home");
  await page.waitForFunction(() => document.querySelector<HTMLCanvasElement>(".showcase canvas")!.getContext("2d")!.getImageData(800, 300, 1, 1).data[1] === 255);
  assert.match(await panel(page).innerText(), /tidak menyimpannya dan tidak mengirimnya/);
  assert.deepEqual(await masalah(page), []);
});

test("setiap lukisan ada, dan setiap class punya satu", () => {
  for (const { id, credit } of ARTS) {
    assert.ok(credit.length > 10, id);
    for (const file of [id, `${id}-kecil`]) assert.ok(existsSync(join("app/ui/assets/kartu", `${file}.webp`)), file);
  }
  for (const name of ["Warrior", "Ranger", "Witch", "Sorceress", "Mercenary", "Monk", "Huntress", "Druid"]) assert.equal(ARTS.filter(({ className }) => className === name).length, 1, name);
});
