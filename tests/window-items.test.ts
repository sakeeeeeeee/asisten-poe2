import assert from "node:assert/strict";
import { test } from "node:test";
import { kuat, reference } from "./fixtures/builds.ts";
import { jewel, ringDenganBarisNgawur, ringFire30 } from "./fixtures/items.ts";
import { kolom, kotak, pilihTab, putusan, salinLaluBuka, teks, useJendela } from "./window-helpers.ts";

const { siap } = useJendela();

test("item di clipboard terisi dan dinilai saat jendela dibuka", async () => {
  const jendela = await siap(reference);
  const { page } = jendela;
  const t = performance.now();
  await salinLaluBuka(jendela, ringFire30.replaceAll("\n", "\r\n"));
  await putusan(page).waitFor();
  assert.ok(performance.now() - t < 3000, `${performance.now() - t} ms`);
  assert.match(await kotak(page).inputValue(), /Cinder Coil/);
  assert.match(await putusan(page).innerText(), /^(PAKAI|TERGANTUNG|LEWATI)$/);
  const isi = await teks(page);
  assert.match(isi, /di Ring [12], mengganti (Ember Loop, Ruby Ring|Frost Band, Sapphire Ring)/);

  // The same item again does not pull the player away from another screen.
  await pilihTab(page, "Karakterku");
  await salinLaluBuka(jendela, ringFire30.replaceAll("\n", "\r\n"));
  await new Promise((resolve) => setTimeout(resolve, 300));
  await page.getByRole("heading", { name: "monk" }).waitFor();
});

test("putusan tampil sebelum hitungan penuh selesai, dan isinya tidak bergeser atau berubah sesudahnya", async () => {
  const jendela = await siap(kuat);
  const { page } = jendela;
  // What is on the screen at every change, from the first verdict on.
  await page.evaluate(() => {
    const g = window as any;
    g.jejak = [];
    new MutationObserver(() => {
      const cap = document.querySelector("[data-testid=putusan]");
      if (cap) g.jejak.push({ y: Math.round(cap.getBoundingClientRect().top), putusan: document.querySelector(".verdict-row")!.textContent, pasti: !document.querySelector("[data-testid=memastikan]") });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await salinLaluBuka(jendela, ringFire30);
  await page.waitForFunction(() => (window as any).jejak.at(-1)?.pasti);
  const jejak: { y: number; putusan: string; pasti: boolean }[] = await page.evaluate(() => (window as any).jejak);
  assert.ok(jejak.some(({ pasti }) => !pasti), "putusannya tampil lebih dulu");
  assert.equal(new Set(jejak.map(({ y }) => y)).size, 1, JSON.stringify(jejak));
  assert.equal(new Set(jejak.map(({ putusan }) => putusan)).size, 1);
});

test("clipboard hanya dibaca saat jendela dibuka, dan teks biasa diabaikan", async () => {
  const jendela = await siap(kuat);
  const { page, app } = jendela;
  await salinLaluBuka(jendela, "password-rahasia-123");
  await page.getByRole("heading", { name: "monk" }).waitFor();
  await pilihTab(page, "Cek item");
  assert.equal(await kotak(page).inputValue(), "");
  assert.doesNotMatch(await page.content(), /rahasia/);
  assert.equal(await app.evaluate(() => (globalThis as any).dibaca), 1);
});

test("rincian menampilkan semua slot, alasan paling banyak tiga", async () => {
  const jendela = await siap(kuat);
  const { page } = jendela;
  await salinLaluBuka(jendela, ringFire30);
  await putusan(page).waitFor();
  const alasan = await page.getByTestId("alasan").getByRole("listitem").count();
  assert.ok(alasan >= 1 && alasan <= 3);
  await page.getByRole("button", { name: "Lihat rincian" }).click();
  const tabel = await page.getByRole("table").innerText();
  assert.match(tabel, /Sekarang\s+Di Ring 1\s+Di Ring 2/);
  assert.match(tabel, /Nilai \(Seimbang\)/);
  assert.match(tabel, /Fire Resistance\s+14%\s+▲ 19%\s+▲ 22%/);
});

test("fokus diganti: nilai dihitung ulang", async () => {
  const jendela = await siap(kuat);
  const { page } = jendela;
  await salinLaluBuka(jendela, ringFire30);
  const nilai = async () => (await page.getByTestId("nilai").innerText()).trim();
  await putusan(page).waitFor();
  const seimbang = await nilai();
  await page.getByLabel("Fokus").selectOption({ label: "Lebih sakit" });
  await page.waitForFunction((lama) => {
    const el = document.querySelector("[data-testid=nilai]");
    return el !== null && el.textContent!.trim() !== lama;
  }, seimbang);
  assert.match(await nilai(), /^Nilai\s+[+−]?\d+,\d%$/);
});

test("kolom karakter menunjukkan angka dengan item yang dicoba, dan kembali setelahnya", async () => {
  const { page } = await siap(kuat);
  await page.waitForFunction(() => !document.querySelector("nav [role=status]")?.textContent);
  const semula = await kolom(page).innerText();
  assert.match(semula, /Fire\s+14 \/ 75%/);
  const coba = async (item: string) => {
    await kotak(page).fill(item);
    await page.getByRole("heading", { name: "Cek item" }).waitFor();
    await page.locator(".result").waitFor();
  };
  await pilihTab(page, "Cek item");
  await coba(ringFire30);
  const slot = /di (Ring [12])/.exec(await page.locator(".verdict-row").innerText())![1];
  const lain = slot === "Ring 1" ? "Ring 2" : "Ring 1";
  // Fire goes from 14 to 19 in Ring 1 and to 22 in Ring 2, like in the table with every slot.
  const sampai = (pola: RegExp) => page.waitForFunction(({ source }) => new RegExp(source).test(document.querySelector<HTMLElement>(".side")!.innerText), { source: pola.source });
  const kembali = async (kapan: string) => {
    await page.waitForFunction((semula) => document.querySelector<HTMLElement>(".side")!.innerText === semula, semula).catch(() => {});
    assert.equal(await kolom(page).innerText(), semula, kapan);
  };
  const fire = { "Ring 1": /Fire\s+14\s+menjadi\s+19 \/ 75%/, "Ring 2": /Fire\s+14\s+menjadi\s+22 \/ 75%/ } as Record<string, RegExp>;
  await sampai(new RegExp(`Kalau dipasang di ${slot}`));
  assert.match(await kolom(page).innerText(), fire[slot]);
  assert.doesNotMatch(await kolom(page).innerText(), /Di panel Skills game/, "tidak ada datanya untuk item yang belum dipakai");

  await page.getByRole("group", { name: "Slot yang dilihat" }).getByRole("button", { name: new RegExp(`^${lain}`) }).click();
  await sampai(new RegExp(`Kalau dipasang di ${lain}`));
  assert.match(await kolom(page).innerText(), fire[lain]);
  assert.match(await page.locator(".verdict-row").innerText(), new RegExp(`di ${lain}`));

  await page.getByRole("button", { name: "Kosongkan" }).click();
  await kembali("dikosongkan");
  await coba(ringFire30);
  await pilihTab(page, "Rak");
  await kembali("layar ditinggalkan");
  // Straight from an item with a slot to one without.
  await pilihTab(page, "Cek item");
  await page.locator(".verdict-row").waitFor();
  await kotak(page).fill(jewel);
  await page.getByText("belum punya Jewel Socket yang diambil").waitFor();
  await kembali("item tanpa slot");
});

test("efek yang tidak terbaca disebut", async () => {
  const jendela = await siap(kuat);
  await salinLaluBuka(jendela, ringDenganBarisNgawur);
  await putusan(jendela.page).waitFor();
  assert.match(await teks(jendela.page), /belum dihitung: Grants a Tiny Hat to nearby Goats/);
});

test("layar kosong, gagal, lalu berhasil tanpa kehilangan teks", async () => {
  const { page } = await siap(kuat);
  await pilihTab(page, "Cek item");
  assert.match(await teks(page), /arahkan kursor ke item, tekan Ctrl\+C/);

  await kotak(page).fill("halo dunia");
  await page.getByRole("button", { name: "Nilai item" }).click();
  assert.match(await page.getByRole("alert").innerText(), /Teks ini bukan item\. Tekan Ctrl\+C/);
  assert.equal(await kotak(page).inputValue(), "halo dunia");

  // Pasting an item needs no button.
  await kotak(page).fill(ringFire30);
  await putusan(page).waitFor();
  assert.equal(await page.getByRole("alert").count(), 0);
  assert.ok((await page.getByRole("status").count()) > 0);
});
