import assert from "node:assert/strict";
import { test } from "node:test";
import { dukung, kuat } from "./fixtures/builds.ts";
import { pilihTab, teks, useJendela } from "./window-helpers.ts";

const { siap } = useJendela();
// PoB does not count what Crescendo does.
const rendah = dukung(dukung(kuat, "Ice Strike", "Crescendo I"), "Ice Strike", "Rapid Attacks I").replace('level="60"', 'level="18"');

test("musuh yang terlalu kuat ditawarkan ganti, lalu angkanya ikut", async () => {
  const { page } = await siap(rendah);
  await page.getByText("Hitunganmu melawan musuh yang terlalu kuat").waitFor();
  assert.match(await teks(page), /PoB menganggap musuhmu Pinnacle boss level 82, dengan 50% resistance\. Kamu level 18/);
  const dps = async () => Number(/([\d.]+)\s+DPS dihitung untuk skill Ice Strike/.exec(await teks(page))![1].replaceAll(".", ""));
  const semula = await dps();
  // Against the wrong enemy the advice would be wrong too.
  const berikutnya = page.getByRole("region", { name: "Berikutnya" });
  assert.match(await berikutnya.innerText(), /Jawab dulu pertanyaan di atas/);
  assert.equal(await berikutnya.getByRole("button").count(), 0);
  await page.getByRole("button", { name: "Pakai monster level 18" }).click();
  await page.getByText("Hitunganmu melawan musuh yang terlalu kuat").waitFor({ state: "detached" });
  assert.equal(await page.getByLabel("Dihitung melawan").inputValue(), "monster");
  await page.waitForFunction((n) => Number(/([\d.]+)\s+DPS dihitung/.exec(document.body.innerText)![1].replaceAll(".", "")) > n, semula);
  await berikutnya.getByRole("button").first().waitFor();
  await page.getByLabel("Dihitung melawan").selectOption("pob");
  await page.waitForFunction((n) => Number(/([\d.]+)\s+DPS dihitung/.exec(document.body.innerText)![1].replaceAll(".", "")) === n, semula);
  assert.equal(await page.getByText("Hitunganmu melawan musuh yang terlalu kuat").count(), 0, "sudah dijawab, jadi tidak ditanya lagi");
});

test("Naik level: passive dan support dengan angka, jalur, dan tier", async () => {
  const { page } = await siap(rendah);
  await pilihTab(page, "Naik level");
  await page.getByText("Hitunganmu melawan musuh yang terlalu kuat").waitFor();
  assert.equal(await page.getByRole("article").count(), 0);
  await page.getByRole("button", { name: "Pakai monster level 18" }).click();
  await page.getByRole("heading", { name: "Passive berikutnya" }).waitFor();
  await page.locator("[data-testid=naik-level][aria-busy=false]").waitFor();
  await page.getByRole("heading", { name: "Passive berikutnya" }).waitFor();
  await page.getByRole("heading", { name: "Support gem untuk Ice Strike" }).waitFor();
  const kartu = page.getByRole("article");
  assert.ok((await kartu.count()) >= 2);
  for (const isi of await kartu.allInnerTexts()) assert.match(isi, /Nilai \+\d+,\d%/);
  assert.match(await page.getByRole("list", { name: "Support yang terpasang di Ice Strike" }).innerText(), /Rapid Attacks I/);
  assert.match(await teks(page), /PoB tidak menghitung efek Crescendo I, jadi aplikasi tidak menyarankan melepasnya/);
  assert.ok(await page.getByText("Menggantikan Rapid Attacks I").count() > 0);
  assert.equal(await page.getByText("Menggantikan Crescendo I").count(), 0);
  await page.getByLabel("Tier paling tinggi").selectOption("5");
  await page.locator("[data-testid=naik-level][aria-busy=false]").waitFor();
  assert.equal(await page.getByLabel("Tier paling tinggi").inputValue(), "5");
  for (const [width, height] of [[480, 600], [1100, 800]]) {
    await page.setViewportSize({ width, height });
    assert.deepEqual(await page.evaluate(() => [
      document.documentElement.scrollWidth <= innerWidth,
      [...document.querySelectorAll<HTMLElement>("button, select, p, li, h3")].filter((e) => e.offsetWidth && e.getBoundingClientRect().right > innerWidth).map((e) => e.textContent),
    ]), [true, []], `${width} px`);
  }
});
