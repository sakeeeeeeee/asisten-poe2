import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "playwright-core";
import { dukung, kuat } from "./fixtures/builds.ts";
import { masalah, pilihTab, useJendela } from "./window-helpers.ts";

// "Mesin waktu", on the screen.

const { siap } = useJendela();
const muda = dukung(kuat, "Ice Strike", "Rapid Attacks I").replace('level="60"', 'level="30"');
const panel = (page: Page) => page.getByRole("region", { name: "Mesin waktu" });
async function buka(page: Page): Promise<void> {
  await pilihTab(page, "Naik level");
  await page.getByRole("button", { name: "Pakai monster level 30" }).click();
  await page.getByRole("button", { name: "Mesin waktu" }).click();
}

test("level demi level: kesimpulan, penggeser, grafik, dan pohon yang tumbuh", async () => {
  const { page } = await siap(muda);
  await buka(page);
  await panel(page).getByRole("status").waitFor();
  const geser = panel(page).getByRole("slider", { name: "Level" });
  await geser.waitFor({ timeout: 60_000 });
  const isi = await panel(page).innerText();
  assert.match(isi, /(Sekitar level \d+|masih cukup sampai level 65)/);
  assert.match(isi, /Gear, support, dan attribute dari gear dianggap tetap/);
  assert.match(isi, /Level 30 sekarang/);
  // Without motion it does not play by itself.
  assert.equal(await geser.getAttribute("aria-valuetext"), "Level 30");
  const rencana = () => page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(".tree canvas")!;
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    let emas = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 1] > 140 && data[i + 2] < 170) emas++;
    return emas;
  });
  const sebelum = await rencana();
  await geser.focus();
  await page.keyboard.press("End");
  await panel(page).getByText("Level 65 endgame").waitFor();
  assert.match(await panel(page).innerText(), /DPS\s+[\d.]+ perlu [\d.]+[\s\S]*Membunuh monster\s+[\d,]+ detik [\d,]+× sekarang[\s\S]*Ice Strike\s+level \d+/);
  await page.waitForTimeout(700);
  assert.ok((await rencana()) > sebelum + 200, `${sebelum} jadi ${await rencana()}`);
  // The chart chooses a level too.
  const grafik = panel(page).getByRole("img", { name: /^DPS dari level 30/ });
  const box = (await grafik.boundingBox())!;
  await grafik.click({ position: { x: box.width * 0.55, y: box.height / 2 } });
  const tengah = Number((await geser.getAttribute("aria-valuetext"))!.slice(6));
  assert.ok(tengah > 35 && tengah < 60, String(tengah));
  await panel(page).getByText("Lihat tabelnya").click();
  assert.equal(await panel(page).getByRole("row").count(), 1 + Number(await geser.getAttribute("max")) + 1);

  await panel(page).getByRole("button", { name: "Putar" }).click();
  await panel(page).getByRole("button", { name: "Jeda" }).waitFor();
  await page.waitForFunction((awal) => Number(document.querySelector<HTMLInputElement>("[aria-label=Level]")!.getAttribute("aria-valuetext")!.slice(6)) > awal, tengah);
  await panel(page).getByRole("button", { name: "Jeda" }).click();
  assert.deepEqual(await masalah(page), []);
  await page.setViewportSize({ width: 480, height: 800 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  // What the player really chose is still there.
  await page.getByRole("button", { name: "Poin berikutnya" }).click();
  await page.getByRole("region", { name: "Pilih arah" }).waitFor();
});

test("level 100 tidak punya kelanjutan, sampai levelnya diperbaiki", async () => {
  const { page } = await siap(muda.replace('level="30"', 'level="100"'));
  await pilihTab(page, "Naik level");
  const pakai = page.getByRole("button", { name: "Pakai monster level 100" });
  if (await pakai.count()) await pakai.click();
  await page.getByRole("button", { name: "Mesin waktu" }).click();
  await panel(page).getByText("Tidak ada level berikutnya").waitFor();
  // The level was a mistake: with a lower one there are levels ahead again.
  await page.evaluate(() => (window as any).assistant.edit([{ level: 97 }], "Level 97"));
  const geser = panel(page).getByRole("slider", { name: "Level" });
  await geser.waitFor({ timeout: 30_000 });
  assert.equal(await geser.getAttribute("aria-valuetext"), "Level 97");
  assert.deepEqual(await masalah(page), []);
});
