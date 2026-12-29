import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import type { Page } from "playwright-core";
import type { PassiveTree } from "../app/core/types.ts";
import { dukung, kuat } from "./fixtures/builds.ts";
import { kolom, masalah, pilihTab, useJendela } from "./window-helpers.ts";

// The passive tree and the plan, on the screens.

const { siap } = useJendela();
const build = dukung(kuat, "Ice Strike", "Rapid Attacks I");
const kanvas = (page: Page) => page.getByRole("application", { name: /^Passive tree/ });
const arah = (page: Page) => page.getByRole("region", { name: "Pilih arah" });
const rencana = (page: Page) => page.getByRole("region", { name: "Rencanamu" });
const kamera = async (page: Page) => (await kanvas(page).getAttribute("data-view"))!.split(",").map(Number);
const buka = async (page: Page) => {
  await pilihTab(page, "Naik level");
  // PoB's own enemy is far too strong for the example. Before that is answered there is no plan.
  assert.equal(await kanvas(page).count(), 0);
  await page.getByRole("button", { name: "Pakai monster level 60" }).click();
  await arah(page).getByRole("button", { name: /^Pakai arah/ }).waitFor();
};
/** Where the passive is on the screen now, or null when it is out of sight. */
async function letak(page: Page, nama: string): Promise<{ x: number; y: number }> {
  const [x, y, zoom] = await kamera(page);
  const box = (await kanvas(page).boundingBox())!;
  const titik = await page.evaluate(async (nama) => {
    const answer = await (window as any).assistant.passiveTree() as { tree: PassiveTree };
    return answer.tree.nodes.find((n) => n.name === nama)!;
  }, nama);
  return { x: (titik.x - x) * zoom + box.width / 2, y: (titik.y - y) * zoom + box.height / 2 };
}
/** The part of the picture that is not as dark as the stone. */
const terang = (page: Page) => page.evaluate(() => {
  const canvas = document.querySelector<HTMLCanvasElement>(".tree canvas")!;
  const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
  let emas = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 1] > 140 && data[i + 2] < 170) emas++;
  return emas;
});

test("arah dilihat, dipilih, dan diikuti sampai Karakterku", async () => {
  const { page } = await siap(build);
  await buka(page);
  const pilihan = arah(page).getByRole("button", { name: /^(Sakit dulu|Dua-duanya|Tahan dulu)/ });
  assert.ok((await pilihan.count()) >= 2);
  assert.match(await pilihan.first().innerText(), /DPS[\s\S]*\+\d+%[\s\S]*Ketahanan[\s\S]*Lewat /);
  const emas = await terang(page);
  assert.ok(emas > 100, `jalurnya menyala, ${emas}`);
  await arah(page).getByRole("button", { name: /^Sakit dulu/ }).click();
  assert.equal(await arah(page).getByRole("button", { name: /^Sakit dulu/ }).getAttribute("aria-pressed"), "true");
  await arah(page).getByLabel("untuk").selectOption("10");
  await page.locator("[data-testid=pohon][aria-busy=false]").waitFor();
  await arah(page).getByRole("button", { name: "Pakai arah Sakit dulu" }).click();

  await rencana(page).getByText("0 dari 10 poin.").waitFor();
  const langkah = rencana(page).getByRole("listitem");
  const [satu, dua] = await langkah.getByRole("button", { name: /./ }).allInnerTexts().then((all) => all.filter((t) => !/^(Sudah|Baru)/.test(t)));
  assert.match(await langkah.first().innerText(), /\d+ poin[\s\S]*DPS [\d.]+ → [\d.]+/);
  await pilihTab(page, "Karakterku");
  await page.getByRole("region", { name: "Berikutnya" }).getByRole("button", { name: new RegExp(`^Ambil ${satu} di passive tree`) }).click();
  await rencana(page).waitFor();

  const dps = await kolom(page).locator(".dps").innerText();
  const atribut = langkah.first().getByLabel("Attribute di jalurnya");
  if (await atribut.count()) await atribut.selectOption("Dex");
  await rencana(page).getByRole("button", { name: `Sudah kuambil ${satu}` }).click();
  await page.getByText(`Terakhir dicatat: Passive ${satu}`).waitFor();
  await langkah.first().getByText("sudah kamu ambil").waitFor();
  assert.equal(await rencana(page).locator("[aria-current=step] button").first().innerText(), dua);
  assert.notEqual(await kolom(page).locator(".dps").innerText(), dps);
  await page.getByRole("button", { name: "Batalkan" }).click();
  await rencana(page).getByText("0 dari 10 poin.").waitFor();

  await rencana(page).getByRole("button", { name: "Ganti arah" }).click();
  await arah(page).getByRole("button", { name: "Batal" }).click();
  await rencana(page).getByRole("button", { name: "Hapus rencana" }).click();
  await arah(page).waitFor();
});

test("passive diklik di pohon: isinya, pengaruhnya, diambil, lalu dikembalikan", async () => {
  const { page } = await siap(build);
  await buka(page);
  const nama = "Concussive Attack";
  const klik = async () => {
    const { x, y } = await letak(page, nama);
    await kanvas(page).click({ position: { x, y } });
  };
  await klik();
  const kartu = page.getByRole("complementary", { name: nama });
  await kartu.getByText(/dengan semua di jalurnya/).waitFor();
  assert.match(await kartu.innerText(), /notable[\s\S]*25% increased Attack Damage[\s\S]*\d+ poin dari sini[\s\S]*DPS \+\d+,\d%/);
  const atribut = kartu.getByLabel("Attribute di jalurnya");
  if (await atribut.count()) await atribut.selectOption("Dex");
  await kartu.getByRole("button", { name: `Sudah kuambil ${nama}` }).click();
  await page.getByText(`Terakhir dicatat: Passive ${nama}`).waitFor();
  await kartu.getByText("Sudah kamu punya").waitFor();
  await kartu.getByRole("button", { name: `Sudah kukembalikan ${nama}` }).click();
  await page.getByText(`Terakhir dicatat: Mengembalikan ${nama}`).waitFor();
  await kartu.getByRole("button", { name: `Tutup ${nama}` }).click();
  assert.equal(await kartu.count(), 0);
});

test("pohon digeser, diperbesar, dan dicari, juga tanpa mouse", async () => {
  const { page } = await siap(build);
  await buka(page);
  const [x, y, zoom] = await kamera(page);
  const box = (await kanvas(page).boundingBox())!;
  const tengah = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(tengah.x, tengah.y);
  await page.mouse.down();
  await page.mouse.move(tengah.x - 100, tengah.y - 40, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  const digeser = await kamera(page);
  assert.ok(Math.abs(digeser[0] - x - 100 / zoom) < 2 && Math.abs(digeser[1] - y - 40 / zoom) < 2, `${digeser} dari ${[x, y, zoom]}`);
  assert.equal(await page.locator(".about-passive").count(), 0, "menggeser bukan mengeklik");
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(100);
  assert.ok((await kamera(page))[2] > zoom * 1.3);
  await page.getByRole("button", { name: "Seluruh pohon" }).click();
  await page.waitForTimeout(100);
  const semua = (await kamera(page))[2];
  assert.ok(semua < zoom);
  await kanvas(page).focus();
  await page.keyboard.press("+");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(100);
  assert.ok((await kamera(page))[2] > semua && (await kamera(page))[0] > 0);

  await page.getByLabel("Cari passive di pohon").fill("concussive ATTACK");
  const hasil = page.getByRole("region", { name: "Hasil pencarian" });
  await hasil.getByRole("button", { name: "Concussive Attack" }).click();
  await page.getByRole("complementary", { name: "Concussive Attack" }).waitFor();
  await page.waitForTimeout(100);
  const { x: kiri, y: atas } = await letak(page, "Concussive Attack");
  assert.ok(Math.abs(kiri - box.width / 2) < 2 && Math.abs(atas - box.height / 2) < 2, "yang dicari ada di tengah");
  await page.getByLabel("Cari passive di pohon").fill("kambing");
  await hasil.getByText("Tidak ada yang cocok").waitFor();
  // Coming back from another screen, the player looks where they looked.
  const terakhir = await kamera(page);
  await pilihTab(page, "Rak");
  await pilihTab(page, "Naik level");
  await kanvas(page).waitFor();
  assert.deepEqual(await kamera(page), terakhir);
});

test("rencana disimpan untuk game, dan semuanya muat di jendela kecil", async () => {
  const { app, page, k } = await siap(build);
  await buka(page);
  for (const [width, height] of [[480, 600], [1100, 800], [1500, 900]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    assert.deepEqual(await masalah(page), [], `memilih arah, ${width} px`);
  }
  await arah(page).getByRole("button", { name: /^Pakai arah/ }).click();
  await rencana(page).waitFor();
  await rencana(page).getByRole("button", { name: /./ }).nth(1).click();
  await page.locator(".about-passive").waitFor();
  for (const [width, height] of [[480, 600], [1100, 800], [1500, 900]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    assert.deepEqual(await masalah(page), [], `mengikuti rencana, ${width} px`);
    const { width: lebar, height: tinggi } = (await kanvas(page).boundingBox())!;
    assert.ok(lebar > 300 && tinggi >= 380, `${lebar} x ${tinggi}`);
  }
  const tujuan = join(k.root, "rencana.build");
  await app.evaluate(({ dialog }, path) => void (dialog.showSaveDialog = (async () => ({ canceled: false, filePath: path })) as any), tujuan);
  await rencana(page).getByRole("button", { name: "Simpan untuk game (.build)…" }).click();
  await rencana(page).getByText(`Tersimpan: ${tujuan}`).waitFor();
  assert.match(await readFile(tujuan, "utf8"), /Langkah 1: /);
  assert.match(await rencana(page).innerText(), /tidak perlu dibuka[\s\S]*tekan P[\s\S]*kiri atas[\s\S]*berakhiran “rencana”/);
});

test("diam tidak menggambar apa pun, dan menggambar seluruh pohon tetap cepat", async () => {
  const { page } = await siap(build);
  await buka(page);
  await page.waitForTimeout(1200);
  const hitung = () => page.evaluate(() => new Promise<number>((done) => {
    const context = document.querySelector<HTMLCanvasElement>(".tree canvas")!.getContext("2d")!;
    const asli = context.setTransform.bind(context) as (...a: unknown[]) => void;
    let kali = 0;
    context.setTransform = (...a: unknown[]) => (kali++, asli(...a));
    setTimeout(() => {
      delete (context as any).setTransform;
      done(kali);
    }, 700);
  }));
  assert.equal(await hitung(), 0);
  await page.getByRole("button", { name: "Seluruh pohon" }).click();
  await page.waitForTimeout(100);
  const ms = await page.evaluate(() => new Promise<number>((done) => {
    const canvas = document.querySelector<HTMLCanvasElement>(".tree canvas")!;
    const mulai = performance.now();
    let n = 0;
    const lagi = () => {
      canvas.dispatchEvent(new KeyboardEvent("keydown", { key: n % 2 ? "ArrowLeft" : "ArrowRight", bubbles: true }));
      if (++n < 40) requestAnimationFrame(lagi);
      else done((performance.now() - mulai) / n);
    };
    lagi();
  }));
  assert.ok(ms < 60, `${ms} ms untuk setiap gambar`);
});
