import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { basename } from "node:path";
import { test } from "node:test";
import { ask } from "../app/claude/pipe.ts";
import { QUESTIONS } from "../app/claude/questions.ts";
import { kuat } from "./fixtures/builds.ts";
import { type Jendela, pilihTab, teks, useJendela } from "./window-helpers.ts";

const { buka, siap } = useJendela();
const IZIN = "Izinkan aplikasi Claude membaca data ini";

/** What the app does outside its window, without doing it. */
const catat = ({ app }: Jendela) => app.evaluate(({ shell, clipboard }) => {
  const g = globalThis as any;
  g.luar = [];
  shell.openExternal = async (url: string) => void g.luar.push(url);
  shell.showItemInFolder = (path: string) => void g.luar.push(path);
  clipboard.writeText = (async (text: string) => void g.luar.push(text)) as never;
});
const luar = ({ app }: Jendela): Promise<string[]> => app.evaluate(() => (globalThis as any).luar);

test("dari penjelasan, menyalakan izin, dibaca Claude, sampai mematikannya", async () => {
  const jendela = await siap(kuat);
  const { page, k } = jendela;
  await pilihTab(page, "Tanya Claude");
  const awal = await teks(page);
  assert.match(awal, /Boleh dilewati: semua layar lain tetap jalan tanpa Claude/);
  assert.match(awal, /Claude hanya membaca[\s\S]*Yang dibaca Claude ikut terkirim ke Anthropic/);
  assert.doesNotMatch(awal, /Pasang ke aplikasi Claude/);
  assert.equal(await page.getByLabel(IZIN).isChecked(), false);
  assert.equal((await ask(k.dataDir, "karakter", {})).ok, false);

  await page.getByLabel(IZIN).check();
  await page.getByRole("heading", { name: "Pasang ke aplikasi Claude" }).waitFor();
  assert.match(await teks(page), /Belum ada yang dibaca Claude/);
  assert.match(await teks(page), /Settings.*Desktop app.*Manage.*Extensions/);
  assert.ok((await ask(k.dataDir, "karakter", {})).ok);
  await page.getByText(/Terakhir dibaca: Karakter dan gear, \d+ \w+ \d{4}, \d\d\.\d\d/).waitFor();

  await catat(jendela);
  await page.getByRole("button", { name: "Tampilkan filenya" }).click();
  await page.getByRole("button", { name: /Unduh di claude\.com/ }).click();
  await page.getByRole("button", { name: `Salin: ${QUESTIONS[1]}` }).click();
  await page.getByText("Tersalin").waitFor();
  const [file, link, tersalin] = await luar(jendela);
  assert.deepEqual([basename(file), existsSync(file), link, tersalin], ["asisten-poe2.mcpb", true, "https://claude.com/download", QUESTIONS[1]]);
  // The page can only ask for an example by its number.
  await page.evaluate(async () => { for (const n of [99, -1, "0", "teks lain", null]) await (window as any).assistant.copyQuestion(n); });
  assert.equal((await luar(jendela)).length, 3);

  await page.getByLabel(IZIN).uncheck();
  await page.getByRole("heading", { name: "Pasang ke aplikasi Claude" }).waitFor({ state: "detached" });
  assert.equal((await ask(k.dataDir, "karakter", {})).ok, false);
});

test("izin tetap ada setelah dibuka lagi, dan semuanya bisa dipakai di jendela sempit dengan keyboard", async () => {
  const jendela = await siap(kuat);
  await pilihTab(jendela.page, "Tanya Claude");
  await jendela.page.getByLabel(IZIN).focus();
  await jendela.page.keyboard.press("Space");
  await jendela.page.getByRole("heading", { name: "Pasang ke aplikasi Claude" }).waitFor();
  await jendela.app.close();

  const { page } = await buka(jendela.k);
  await pilihTab(page, "Tanya Claude");
  assert.equal(await page.getByLabel(IZIN).isChecked(), true);
  for (const [width, height] of [[480, 600], [1100, 800]]) {
    await page.setViewportSize({ width, height });
    const masalah = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("button, input, li, p, h3")].flatMap((el) => {
        const { width, height, right } = (el.matches("[type=checkbox]") ? el.closest("label")! : el).getBoundingClientRect();
        const nama = el.getAttribute("aria-label") || (el as HTMLInputElement).labels?.[0]?.textContent || el.textContent;
        return [
          ...(nama?.trim() || el.matches("p") ? [] : [`tanpa nama: ${el.outerHTML.slice(0, 80)}`]),
          ...(right > innerWidth ? [`terpotong: ${nama}`] : []),
          ...(el.matches("button, input") && (width < 24 || height < 24) ? [`terlalu kecil: ${nama}`] : []),
        ];
      }).concat(document.documentElement.scrollWidth > innerWidth ? ["layar bisa digeser ke samping"] : []));
    assert.deepEqual(masalah, [], `${width} px`);
  }
});
