import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { denganMod, kuat, pakai, pilihSkill, reference, tambahSkill } from "./fixtures/builds.ts";
import { mace } from "./fixtures/items.ts";
import { masalah, pilihTab, teks, useJendela } from "./window-helpers.ts";

const { siap } = useJendela();

/** The engines that this app has started. */
function pidMesin(parent: number): number[] {
  const query = `Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq ${parent} -and $_.Name -eq 'pobhost.exe' } | ForEach-Object ProcessId`;
  const { stdout } = spawnSync("powershell", ["-NoProfile", "-Command", query], { encoding: "utf8" });
  return stdout.trim().split(/\s+/).filter(Boolean).map(Number);
}

test("ganti skill di Karakterku, dan pertanyaan kalau skill berubah di PoB", async () => {
  const dua = tambahSkill(kuat, "Spark");
  const { page, k } = await siap(dua);
  await page.getByRole("button", { name: "Ganti skill" }).click();
  await page.getByRole("radio", { name: /Spark/ }).check();
  await page.getByRole("button", { name: "Pakai Spark" }).click();
  await page.getByText("DPS dihitung untuk skill Spark").waitFor();

  await k.simpan("monk", pilihSkill(dua, "Quarterstaff Strike", false));
  await page.getByText("Di PoB, skill utamanya sekarang Quarterstaff Strike.").waitFor();
  await page.getByRole("button", { name: "Tetap Spark" }).click();
  await page.getByText("Di PoB, skill utamanya sekarang").waitFor({ state: "detached" });
  assert.match(await teks(page), /DPS dihitung untuk skill Spark/);
});

test("ganti, tambah, dan hapus karakter", async () => {
  const { page, k } = await siap(kuat);
  await k.simpan("kedua", reference);
  await page.getByRole("button", { name: "Ganti karakter" }).click();
  await page.getByRole("button", { name: /kedua.*Monk level 60/ }).click();
  await page.getByRole("button", { name: "Pakai Ice Strike" }).click();
  await page.getByRole("heading", { name: "kedua" }).waitFor();

  await page.getByRole("button", { name: "Ganti karakter" }).click();
  await page.getByRole("button", { name: "Hapus kedua dari aplikasi" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Batal" }).click();
  await page.getByRole("button", { name: "Hapus kedua dari aplikasi" }).click();
  assert.match(await page.getByRole("dialog").innerText(), /Build di PoB tidak ikut terhapus/);
  await page.getByRole("dialog").getByRole("button", { name: "Hapus" }).click();
  await page.getByRole("heading", { name: "monk" }).waitFor();
  assert.equal(await readFile(k.buildPath("kedua"), "utf8"), reference);
  // What the app kept about it is gone too.
  await page.waitForFunction(() => !document.querySelector("nav [role=status]")?.textContent);
  assert.deepEqual([(await readdir(join(k.dataDir, "history"))).length, (await readdir(join(k.dataDir, "builds"))).length], [1, 1]);
});

test("mesin berhenti setelah jendela ditutup", async () => {
  const { page, app } = await siap(kuat);
  const pids = pidMesin(await app.evaluate(() => process.pid));
  assert.equal(pids.length, 1);
  const tertutup = app.waitForEvent("close");
  await page.close();
  await tertutup;
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.throws(() => process.kill(pids[0], 0), { code: "ESRCH" });
});

test("Berikutnya: yang bisa dilakukan sekarang, dan tombolnya membuka layarnya", async () => {
  const { page } = await siap(kuat);
  await page.getByRole("button", { name: "Pakai monster level 60" }).click();
  const bagian = page.getByRole("region", { name: "Berikutnya" });
  await bagian.getByRole("button").first().waitFor();
  await page.waitForFunction(() => !document.querySelector(".next [role=status]")?.textContent);
  const langkah = await bagian.getByRole("button").allInnerTexts();
  assert.ok(langkah.length >= 1 && langkah.length <= 3, langkah.join("|"));
  assert.ok(langkah.every((isi) => /Nilai\s+\+\d+,\d%|sambil grinding/.test(isi)), langkah.join("|"));
  await bagian.getByRole("button", { name: /^(Ambil|Ganti support) / }).first().click();
  await page.getByRole("heading", { name: "Naik level" }).waitFor();
});

test("gear seperti di inventory: sembilan tempat, yang kosong tertulis, sisanya di bawahnya", async () => {
  const { page } = await siap(pakai(kuat, "Weapon 1 Swap", mace));
  const tempat = await page.locator(".doll li").allInnerTexts();
  assert.deepEqual(tempat.map((isi) => isi.split("\n")[0]), ["Weapon 1", "Helmet", "Amulet", "Ring 1", "Body Armour", "Ring 2", "Gloves", "Belt", "Boots"]);
  assert.match(tempat[0], /^Weapon 1\s+Storm Pillar\s+Barbarous Quarterstaff$/);
  assert.match(tempat[2], /^Amulet\s+kosong$/);
  assert.match(await page.locator("dl.gear").innerText(), /^Weapon 1 Swap\s+\S/);
  assert.equal(await page.locator("dl.gear > div").count(), 1);
  // The same slot as the advice for while the player is grinding.
  const mudah = page.locator(".doll .weak");
  await mudah.waitFor();
  const slot = /^(.+), paling mudah diperbaiki/.exec(await mudah.innerText())![1];
  await pilihTab(page, "Resource");
  await page.getByText(`Slot yang paling mudah diperbaiki: ${slot}.`).waitFor();
});

test("Riwayat: grafik setelah tiga versi, dan apa yang berubah", async () => {
  const { page, k } = await siap(kuat);
  assert.match(await teks(page), /versi pertama/);
  for (const n of [30, 60]) {
    await k.simpan("monk", denganMod(kuat, `+${n} to maximum Life`).replace('level="60"', `level="${60 + n / 30}"`));
    await page.getByText(`Level ${59 + n / 30} → ${60 + n / 30}`).waitFor();
  }
  await page.getByRole("img", { name: /^Life dari [\d.]+ menjadi [\d.]+$/ }).waitFor();
  assert.equal(await page.getByRole("img", { name: /^DPS dari/ }).count(), 1);
  assert.equal(await page.locator(".trend circle").count(), 6);
  // A change of a few percent may not look like a jump from the bottom to the top.
  const tinggi = await page.getByRole("img", { name: /^Life dari/ }).locator("circle").evaluateAll((all) => all.map((c) => Number(c.getAttribute("cy"))));
  const [awal, akhir] = /Life dari ([\d.]+) menjadi ([\d.]+)/.exec((await page.getByRole("img", { name: /^Life dari/ }).getAttribute("aria-label"))!)!.slice(1).map((n) => Number(n.replaceAll(".", "")));
  assert.ok(akhir / awal < 1.1, `${awal} dan ${akhir}`);
  assert.ok(Math.max(...tinggi) - Math.min(...tinggi) < 60 && tinggi[0] > tinggi[2], tinggi.join());
});

test("Ctrl dan angka membuka menu sesuai urutannya", async () => {
  const { page } = await siap(kuat);
  for (const [angka, judul] of [["4", "Cek item"], ["6", "Resource"], ["2", "Naik level"], ["3", "Ubah karakter"], ["8", "Tanya Claude"], ["9", "Impor & ekspor"]] as const) {
    await page.keyboard.press(`Control+${angka}`);
    await page.getByRole("heading", { name: judul, exact: true, level: 1 }).waitFor();
  }
  await page.keyboard.press("Control+0");
  await page.keyboard.press("4");
  assert.equal(await page.getByRole("heading", { level: 1 }).innerText(), "Impor & ekspor");
});

test("siap ke act berikutnya: kesimpulan, tabel, dan slot yang menolong, juga di jendela sempit", async () => {
  const { page } = await siap(kuat);
  assert.equal(await page.getByRole("heading", { name: /^Siap ke/ }).count(), 0, "di endgame tidak ada");
  await page.evaluate(() => (window as any).assistant.edit([{ level: 20 }, { act: 2 }], "Mulai"));
  const bagian = page.getByRole("region", { name: "Siap ke Act 3?" });
  await bagian.getByTestId("siap-act").waitFor();
  assert.match(await bagian.getByTestId("siap-act").innerText(), /^(Siap|Belum)/);
  const tabel = await bagian.getByRole("table").innerText();
  assert.match(tabel, /Sekarang level 20[\s\S]*Akhir Act 2 level 31[\s\S]*Awal Act 3 level 33/);
  const api = await page.evaluate(() => (window as any).assistant.outlook());
  const tampil = await bagian.getByRole("row").nth(3).innerText();
  assert.ok(tampil.endsWith(api.outlook.stages[2].hits.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })), tampil);
  if (!(await bagian.getByTestId("siap-act").innerText()).startsWith("Siap")) {
    await bagian.getByRole("listitem").first().waitFor();
    assert.ok((await bagian.getByRole("listitem").count()) <= 3);
  }
  await page.setViewportSize({ width: 480, height: 800 });
  assert.deepEqual(await masalah(page), []);

  await page.evaluate(() => (window as any).assistant.edit([{ act: 6 }], "Jauh"));
  await page.getByRole("region", { name: "Siap ke endgame?" }).getByTestId("siap-act").waitFor();
});
