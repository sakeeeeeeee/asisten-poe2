import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { kuat } from "./fixtures/builds.ts";
import { ringFire30 } from "./fixtures/items.ts";
import { putusan, salinLaluBuka, useJendela } from "./window-helpers.ts";

const ZIP = fileURLToPath(new URL("../dist/asisten-poe2.zip", import.meta.url));
const skip = !existsSync(ZIP) && "buat dulu dengan npm run package";

describe("paket untuk pemain", { skip }, () => {
  let root: string;
  let folder: string;
  // Extracted like a player does, in a folder with a space and an accent.
  const program = { get executablePath() { return join(folder, "Asisten PoE2.exe"); }, args: [] };
  before(async () => {
    root = await mkdtemp(join(tmpdir(), "Unduhan José "));
    execFileSync(join(process.env.SystemRoot!, "System32", "tar.exe"), ["-xf", ZIP, "-C", root]);
    folder = join(root, "Asisten PoE2");
  });
  after(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
  const { siap, komputerBaru, buka } = useJendela(program);

  test("berisi semua yang dibutuhkan dan tidak lebih", async () => {
    const files = (await readdir(folder, { recursive: true })).map((name) => name.replaceAll("\\", "/"));
    for (const name of [
      "Asisten PoE2.exe", "BACA DULU.txt", "LISENSI.txt", "LICENSE", "LICENSES.chromium.html", "resources/app/main.js", "resources/app/preload.cjs",
      "resources/app/ui/index.html", "resources/app/engine/pobhost.exe", "resources/app/engine/lua/bridge.lua",
      "resources/app/engine/lua/craft.lua", "resources/app/engine/lua/lookup.lua", "resources/app/engine/lua/trade.lua", "resources/app/engine/lua/levelup.lua", "resources/app/engine/lua/flasks.lua", "resources/app/claude/asisten-poe2.mcpb", "resources/app/icon.ico", "resources/app/LICENSES.txt",
      "resources/app/engine/vendor/LICENSE.md", "resources/app/engine/reference.xml",
      "resources/app/engine/pob/Launch.lua", "resources/app/engine/pob/LICENSE.md", "resources/app/engine/pob/lua51.dll", "resources/app/engine/pob/TreeData/1_0/tree.lua",
    ]) assert.ok(files.includes(name), `tidak ada: ${name}`);
    assert.deepEqual(files.filter((name) => /^resources\/app\/engine\/pob\/.*\.(png|zst|exe)$/.test(name)), []);
    assert.deepEqual(files.filter((name) => /node_modules|\.test\.|\.dev|\.superpowers|\.ts$|state\.json/.test(name)), []);

    // Nothing of the player who made the zip.
    const own = files.filter((name) => !name.startsWith("resources/app/engine/pob/")).filter((name) => /^(BACA DULU\.txt|LISENSI\.txt|resources\/app\/.*\.(js|cjs|json|lua|xml|html|css))$/.test(name));
    for (const name of own) {
      const text = await readFile(join(folder, name), "utf8");
      assert.doesNotMatch(text, /strongest|C:\\+Users|C:\/Users|@gmail/i, name);
    }
  });

  test("menyala dan menilai ring contoh", async () => {
    const jendela = await siap(kuat);
    await salinLaluBuka(jendela, ringFire30);
    await putusan(jendela.page).waitFor();
    assert.equal(await jendela.app.evaluate(({ app }) => app.isPackaged), true);
  });

  test("tanpa PoB di laptopnya: angkanya sama dengan PoB yang terpasang", async () => {
    const k = await komputerBaru();
    await k.simpan("monk", kuat);
    const { page, app } = await buka(k);
    assert.equal(await page.getByText("Pasang Path of Building").count(), 0);
    await page.getByRole("button", { name: /monk/ }).click();
    await page.getByRole("button", { name: "Pakai Ice Strike" }).click();
    await page.getByRole("heading", { name: "monk" }).waitFor();
    await salinLaluBuka({ app, page, k }, ringFire30);
    await putusan(page).waitFor();
    // Of the full calculation: the verdict is there before that.
    const tampil = async (p: typeof page) => (await p.getByTestId("memastikan").waitFor({ state: "detached" }), p.locator("main").innerText());
    const jendela = await siap(kuat);
    await salinLaluBuka(jendela, ringFire30);
    await putusan(jendela.page).waitFor();
    assert.equal(await tampil(page), await tampil(jendela.page));
    assert.match(await page.locator(".side").innerText(), /mesin hitung PoB 0\.28\.1[\s\S]*isn't affiliated with or endorsed by Grinding Gear Games in any way\./);
  });
});
