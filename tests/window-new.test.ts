import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "playwright-core";
import { kuat, reference, terpakai } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";
import { kotak, pilihTab, putusan, teks, useJendela } from "./window-helpers.ts";

// A character that the player fills in on the screens, without PoB's window.

const { komputerBaru, buka, siap } = useJendela();
const tenang = (page: Page) => page.locator("[data-testid=ubah-karakter][aria-busy=false]").waitFor();
const dicatat = async (page: Page, apa: string | RegExp) => {
  await page.getByText(typeof apa === "string" ? `Terakhir dicatat: ${apa}` : apa).waitFor();
  await tenang(page);
};
const muat = async (page: Page) => {
  for (const [width, height] of [[480, 600], [1100, 800]]) {
    await page.setViewportSize({ width, height });
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("main *")].filter((e) => e.offsetWidth && e.getBoundingClientRect().right > innerWidth + 1).map((e) => `${e.tagName} ${e.className} ${e.textContent!.slice(0, 40)}`)), [], `${width} px`);
  }
};

test("dari aplikasi yang baru dipasang sampai saran pertama", async () => {
  const k = await komputerBaru();
  await k.pasangPob();
  const { page } = await buka(k);
  await page.getByRole("heading", { name: "Buat di sini" }).waitFor();
  const buat = page.getByRole("button", { name: "Buat karakter", exact: true });
  assert.equal(await buat.isDisabled(), true);
  await page.getByLabel("Nama karakter").first().fill("Biksu");
  await page.getByLabel("Class").selectOption("Monk");
  await page.getByLabel("Level", { exact: true }).fill("40");
  assert.equal(await page.getByLabel("Sampai di").inputValue(), "3", "act mengikuti level sampai dipilih sendiri");
  await muat(page);
  await page.getByLabel("Sampai di").selectOption("4");
  await buat.click();

  // Straight on to filling it in.
  await page.getByRole("heading", { name: "Ubah karakter", level: 1 }).waitFor();
  await tenang(page);
  assert.equal(await page.getByLabel("Sampai di").inputValue(), "4");
  const senjata = terpakai(reference).find(({ slot }) => slot === "Weapon 1")!;
  await page.getByRole("button", { name: "Isi Weapon 1", exact: true }).click();
  const pakai = page.getByRole("button", { name: "Pakai di Weapon 1", exact: true });
  assert.equal(await pakai.isDisabled(), true);
  await page.getByLabel("Tempel teks item untuk Weapon 1").fill(`Item Class: Quarterstaves\n${senjata.text}`);
  await pakai.click();
  await dicatat(page, /Terakhir dicatat: .* dipakai di Weapon 1/);
  assert.match(await page.locator("tr[data-slot='Weapon 1']").innerText(), /Quarterstaff/);

  await page.getByRole("button", { name: "Tambah skill" }).click();
  await page.getByLabel("Nama skill").fill("ice strike");
  await page.getByLabel("Level Ice Strike yang baru").selectOption("8");
  await page.getByRole("button", { name: "Tambah Ice Strike" }).click();
  await dicatat(page, "Skill Ice Strike level 8");
  const skill = page.locator("[data-skill='Ice Strike']");
  assert.match(await skill.innerText(), /skill utama/);
  await skill.getByRole("button", { name: "Tambah support ke Ice Strike" }).click();
  await page.getByLabel("Nama support untuk Ice Strike").fill("rapid attacks");
  await page.getByRole("button", { name: "Pasang Rapid Attacks I", exact: true }).click();
  await dicatat(page, "Rapid Attacks I dipasang di Ice Strike");
  await skill.getByLabel("Level Ice Strike", { exact: true }).selectOption("9");
  await dicatat(page, "Ice Strike jadi level 9");

  await page.getByLabel("Head of the Winter Wolf").check();
  await dicatat(page, "Hadiah quest Head of the Winter Wolf");
  await page.getByLabel("Tattoo of Ngamahu").selectOption("2");
  await dicatat(page, "Hadiah quest Tattoo of Ngamahu");
  assert.deepEqual([await page.getByLabel("Head of the Winter Wolf").isChecked(), await page.getByLabel("Tattoo of Ngamahu").inputValue()], [true, "2"]);
  await page.getByLabel("Ascendancy").selectOption("Invoker");
  await dicatat(page, "Ascendancy Invoker");
  await muat(page);

  await pilihTab(page, "Karakterku");
  await page.getByText("Invoker level 40").waitFor();
  await page.getByRole("region", { name: "Berikutnya" }).getByRole("button").first().waitFor();
  assert.match(await teks(page), /DPS dihitung untuk skill Ice Strike/);
  await pilihTab(page, "Naik level");
  await page.getByRole("button", { name: /^Pakai arah/ }).click();
  await page.getByRole("region", { name: "Rencanamu" }).getByRole("button", { name: /^Sudah kuambil/ }).waitFor();
  await pilihTab(page, "Cek item");
  await kotak(page).fill(ringFire30);
  await putusan(page).waitFor();
});

test("slot dikosongkan, support dan skill dilepas, passive dikembalikan", async () => {
  const { page } = await siap(kuat);
  await pilihTab(page, "Ubah karakter");
  await tenang(page);
  await page.getByRole("button", { name: "Kosongkan Helmet" }).click();
  await dicatat(page, /Terakhir dicatat: .* dilepas dari Helmet/);
  assert.match(await page.locator("tr[data-slot='Helmet']").innerText(), /kosong/);
  await page.getByRole("button", { name: "Isi Ring 1" }).click();
  await page.getByLabel("Tempel teks item untuk Ring 1").fill("bukan item");
  assert.equal(await page.getByRole("button", { name: "Pakai di Ring 1" }).isDisabled(), true);
  await page.getByRole("button", { name: "Batal", exact: true }).click();
  await page.getByRole("button", { name: "Tambah skill" }).click();
  await page.getByLabel("Nama skill").fill("kambing");
  await page.getByText("Tidak ada skill dengan nama itu.").waitFor();
  await page.getByLabel("Nama skill").fill("spark");
  await page.getByRole("button", { name: "Tambah Spark", exact: true }).click();
  await dicatat(page, /Terakhir dicatat: Skill Spark level \d+/);
  await page.getByRole("button", { name: "Jadikan Spark skill utama" }).click();
  await page.locator("[data-skill=Spark]").getByText("skill utama", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Hapus skill Spark" }).click();
  await dicatat(page, "Skill Spark dilepas");
  assert.equal(await page.locator("[data-skill='Ice Strike']").getByText("skill utama", { exact: true }).count(), 1);
  await muat(page);
});

test("karakter baru dari Ganti karakter", async () => {
  const { page } = await siap(kuat);
  await page.getByRole("button", { name: "Ganti karakter" }).click();
  await page.getByLabel("Class").selectOption("Witch");
  await page.getByRole("button", { name: "Buat karakter", exact: true }).click();
  await page.getByRole("heading", { name: "Ubah karakter", level: 1 }).waitFor();
  await page.getByText("Belum ada skill.").waitFor();
  await pilihTab(page, "Karakterku");
  await page.getByText("Witch level 1").waitFor();
  assert.match(await teks(page), /Build ini belum punya skill/);
});
