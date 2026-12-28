import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "playwright-core";
import { encodeBuildCode } from "../app/core/build-code.ts";
import { denganMod, dukung, kuat, pakai } from "./fixtures/builds.ts";
import { quarterstaff, ringFire30 } from "./fixtures/items.ts";
import { masalah, pilihTab, useJendela } from "./window-helpers.ts";

// "Dari mana bedanya?", under a build that the player has read.

const { siap } = useJendela();
const aku = dukung(kuat, "Ice Strike", "Rapid Attacks I");
const dia = denganMod(pakai(pakai(dukung(aku, "Ice Strike", "Concentrated Area"), "Ring 1", ringFire30), "Weapon 1", quarterstaff), "+150 to maximum Life")
  .replace(/(<ConfigSet [^>]*>)/, '$1<Input name="conditionEnemyShocked" boolean="true"/>');
const bedah = (page: Page) => page.getByRole("region", { name: "Bedah bedanya" });
async function baca(page: Page, xml: string): Promise<void> {
  await pilihTab(page, "Impor & ekspor");
  await page.getByLabel("Kode atau link build").fill(encodeBuildCode(xml));
  await page.getByRole("button", { name: "Baca build" }).click();
  await page.getByRole("region", { name: "Ringkasan build" }).waitFor();
}

test("build orang dibedah: porsi terbesar dulu, untuk DPS dan ketahanan", async () => {
  const { page } = await siap(aku);
  await baca(page, dia);
  await bedah(page).getByRole("button", { name: "Bedah bedanya" }).click();
  await bedah(page).getByRole("status").getByText(/dari \d+ campuran sudah dihitung…/).waitFor();
  const daftar = bedah(page).getByRole("listitem");
  await daftar.first().waitFor({ timeout: 60_000 });
  const isi = await bedah(page).innerText();
  assert.match(isi, /DPS-(nya|mu) \d+,\d+ kali (punyamu|punya dia)\./);
  assert.match(isi, /Terutama dari .+: \d+% dari bedanya\./);
  const weapon = await daftar.filter({ hasText: "Weapon" }).innerText();
  assert.match(weapon, /×\d+,\d+ −?\d+% dari bedanya[\s\S]*Dia: .*Quarterstaff[\s\S]*Kalau hanya ini yang kamu tiru: DPS [\d.]+ \([+−]\d+%\)/);
  // The largest first.
  const kali = (await daftar.locator(".end b").allInnerTexts()).map((t) => Math.abs(Math.log(Number(t.slice(1).replace(",", ".")))));
  assert.deepEqual(kali, kali.toSorted((a, b) => b - a));
  await bedah(page).getByRole("button", { name: "Ketahanan" }).click();
  await bedah(page).getByText(/^Ketahanan(nya|mu| kalian) /).waitFor();
  assert.deepEqual(await masalah(page), []);
  await page.setViewportSize({ width: 480, height: 800 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
});

test("build yang sama tidak bisa dibedah, dan tanpa karakter tombolnya tidak ada", async () => {
  const { page } = await siap(aku);
  await baca(page, aku);
  await page.getByText(/^Isinya sama dengan/).waitFor();
  assert.equal(await bedah(page).count(), 0);
});
