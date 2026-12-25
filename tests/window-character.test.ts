import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { kuat, pilihSkill, reference, tambahSkill } from "./fixtures/builds.ts";
import { teks, useJendela } from "./window-helpers.ts";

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
