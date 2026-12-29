import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { test } from "node:test";
import { kuat } from "./fixtures/builds.ts";
import { masalah, pilihTab, useJendela } from "./window-helpers.ts";

const { siap } = useJendela();

test("filter loot disimpan di folder game, tanpa menimpa yang sudah ada", async () => {
  const { app, page, k } = await siap(kuat);
  const game = join(k.documents, "My Games", "Path of Exile 2");
  await mkdir(game, { recursive: true });
  await pilihTab(page, "Resource");
  const bagian = page.getByRole("region", { name: "Filter loot untuk game" });
  await bagian.waitFor();
  // The dialog proposes a name, and the player takes it.
  await app.evaluate(({ dialog }) => {
    dialog.showSaveDialog = (async (_window: unknown, options: any) => (((globalThis as any).diminta = options), { canceled: false, filePath: options.defaultPath })) as any;
  });
  const simpan = async () => {
    await bagian.getByRole("button", { name: "Simpan filter…" }).click();
    await bagian.getByText(/^Tersimpan: /).waitFor();
    return (await app.evaluate(() => (globalThis as any).diminta)) as { defaultPath: string; filters: { extensions: string[] }[] };
  };
  const pertama = await simpan();
  assert.equal(dirname(pertama.defaultPath), game);
  assert.equal(basename(pertama.defaultPath), "Asisten PoE2 monk level 60.filter");
  assert.deepEqual(pertama.filters[0].extensions, ["filter"]);
  const isi = await readFile(pertama.defaultPath, "utf8");
  assert.match(isi, /^# Filter loot dari Asisten PoE2, untuk Monk level 60\./);
  assert.match(isi, /Class == "Quarterstaves"/);
  assert.match(isi, /BaseType "Uncut Skill Gem"\r\n\tGemLevel >= \d+/);
  assert.doesNotMatch(isi, /^Hide/m);
  // Windows asks with which program to open it, when the player clicks on the file.
  const petunjuk = await bagian.getByRole("listitem").allInnerTexts();
  assert.equal(petunjuk.length, 3);
  assert.match(petunjuk[0], /tidak perlu dibuka.*Options.*Game/);
  assert.match(petunjuk[1], /Item Filter.*panah melingkar/);
  assert.match(petunjuk[2], /None.*Asisten PoE2 monk level 60.*Save/);

  await writeFile(pertama.defaultPath, "punya pemain");
  const kedua = await simpan();
  assert.notEqual(kedua.defaultPath, pertama.defaultPath);
  assert.equal(await readFile(pertama.defaultPath, "utf8"), "punya pemain");
  // Also when the player insists on the same name.
  await app.evaluate(({ dialog }, path) => void (dialog.showSaveDialog = (async () => ({ canceled: false, filePath: path })) as any), pertama.defaultPath);
  await bagian.getByRole("button", { name: "Simpan filter…" }).click();
  await bagian.getByRole("alert").waitFor();
  assert.equal(await readFile(pertama.defaultPath, "utf8"), "punya pemain");
  await page.setViewportSize({ width: 480, height: 800 });
  assert.deepEqual(await masalah(page), []);
});
