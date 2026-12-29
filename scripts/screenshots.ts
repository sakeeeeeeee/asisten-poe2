// Takes a picture of every screen, with the example character and a made-up player, in docs/gambar
// or in the folder that is given. For the documentation, and to compare before and after a change.
//   npm run screenshots -- [folder] [--width=480]
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import electron from "electron";
import { _electron, type Page } from "playwright-core";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const width = Number(args.find((arg) => arg.startsWith("--width="))?.slice(8) ?? 1100);
const out = resolve(args.find((arg) => !arg.startsWith("--")) ?? join(ROOT, "docs/gambar"));
const POB = join(ROOT, ".dev/pob-installed");

const { encodeBuildCode } = await import("../app/core/build-code.ts");
const { denganMod, dukung, kuat, pakai } = await import("../tests/fixtures/builds.ts");
const { log } = await import("../tests/fixtures/logs.ts");
const { flaskBagus, helmSoketKosong, quarterstaff, ringFire30, ringImpor } = await import("../tests/fixtures/items.ts");

const home = await mkdtemp(join(tmpdir(), "gambar-"));
const [appData, documents] = [join(home, "Roaming"), join(home, "Documents")];
const dataDir = join(appData, "Asisten PoE2");
const builds = join(documents, "Path of Building (PoE2)", "Builds");
await Promise.all([dataDir, builds, out].map((dir) => mkdir(dir, { recursive: true })));

const base = pakai(pakai(dukung(kuat, "Ice Strike", "Rapid Attacks I"), "Helmet", helmSoketKosong), "Ring 2", ringImpor)
  .replace("</PathOfBuilding2>", '<Import lastRealm="PoE2" lastLeague="Standard"/></PathOfBuilding2>');
const at = (level: number, life: number) => denganMod(base, `+${life} to maximum Life`).replace('level="60"', `level="${level}"`);
const save = (xml: string) => writeFile(join(builds, "Contoh.xml"), xml);

// A log of the game, with made-up names.
const PROGRAM_FILES = join(home, "Program Files (x86)");
const LOGS = join(PROGRAM_FILES, "Grinding Gear Games/Path of Exile 2/logs");
await mkdir(LOGS, { recursive: true });
await writeFile(join(LOGS, "Client.txt"), log([["19:02:11", "level", "ContohPenyihir", "Witch", 34], ["20:41:07", "level", "ContohMonk", "Monk", 60]]));

// Says that something was copied in the game, when this script writes that down next to it.
await cp(join(ROOT, "tests/fixtures/watch-file.lua"), join(home, "watch-file.lua"));

const launch = () => _electron.launch({
  executablePath: electron as unknown as string,
  args: [join(ROOT, "app/dist"), "--hidden", `--data-dir=${dataDir}`, `--app-data=${appData}`, `--documents=${documents}`, `--pob=${POB}`, `--watcher=${join(home, "watch-file.lua")}`, `--program-files=${PROGRAM_FILES}`],
});
let app = await launch();
try {
  const page = await app.firstWindow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width, height: 800 });
  await page.locator("main[data-ready=true]").waitFor();
  const shoot = async (name: string) => {
    await page.waitForTimeout(150);
    // As high as the page is, so that nothing falls off.
    const height = Math.max(600, Math.min(3000, await page.evaluate(() => Math.max(...[...document.querySelectorAll(".page, html")].map((el) => el.scrollHeight)))));
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: join(out, `${name}.png`) });
    await page.setViewportSize({ width, height: 800 });
    console.log(name);
  };
  const tab = (name: string) => page.getByRole("navigation").getByRole("button", { name: new RegExp(`^${name}`) }).click();
  const settle = async () => {
    await page.waitForTimeout(600);
    await page.waitForFunction(() => !/Menghitung|Menghitung ulang/.test(document.body.innerText), null, { timeout: 60_000 });
  };

  await page.getByLabel("Class").selectOption("Monk");
  await shoot("panduan-awal");
  await save(at(57, 0));
  await page.getByRole("button", { name: /Contoh/ }).click({ timeout: 30_000 }).catch(async () => {
    await page.getByRole("button", { name: /Periksa|Cari|lagi/ }).first().click();
    await page.getByRole("button", { name: /Contoh/ }).click();
  });
  await page.getByRole("button", { name: "Pakai Ice Strike" }).click();
  await page.getByRole("heading", { name: "Contoh" }).waitFor();
  await page.getByRole("button", { name: /^Pakai monster/ }).click();
  await page.getByText("Hitunganmu melawan").waitFor({ state: "detached" });
  for (const [level, life] of [[58, 40], [59, 40], [60, 90]]) {
    await page.waitForTimeout(1200);
    await save(at(level, life));
    // Not just "level 60": at level 59 there is a button "Naik ke level 60".
    await page.getByText(`Monk level ${level}`, { exact: true }).waitFor();
  }
  await tab("Resource");
  for (const [name, count] of [["Exalted", 12], ["Regal", 3], ["Chaos", 8]] as const) {
    await page.getByLabel(name, { exact: true }).fill(String(count));
    await page.getByLabel(name, { exact: true }).press("Tab");
  }
  await page.getByLabel("Tambah essence atau rune").fill("Desert Rune");
  await page.getByRole("button", { name: "Tambah", exact: true }).click();
  await tab("Cek item");
  for (const item of [ringFire30, flaskBagus, quarterstaff]) {
    await page.getByLabel("Teks item").fill(item);
    await page.getByTestId("putusan").waitFor();
    await page.getByTestId("memastikan").waitFor({ state: "detached" });
    if (item === ringFire30) {
      await page.getByRole("button", { name: "Lihat rincian" }).click();
      const opened = app.waitForEvent("window");
      await page.getByLabel("Tampilkan putusan di atas game setelah Ctrl+C").check();
      const glance = await opened;
      await glance.emulateMedia({ reducedMotion: "reduce" });
      await glance.waitForLoadState();
      await shoot("cek-item");
      await app.evaluate(({ clipboard }, item) => void (clipboard.readText = async () => item), item);
      await writeFile(join(home, "salinan"), "game 0 0");
      await glance.locator(".stamp").waitFor();
      // Under it is the game, which is not in the picture.
      await glance.evaluate(() => void (document.documentElement.style.background = "#2a2620"));
      const { height } = (await glance.locator(".glance").boundingBox())!;
      await glance.screenshot({ path: join(out, "putusan-kilat.png"), clip: { x: 0, y: 0, width: 412, height: height + 40 } });
      console.log("putusan-kilat");
    }
    await page.getByRole("button", { name: "Simpan ke Rak" }).click();
    await page.getByText("Tersimpan di Rak.").waitFor();
    await page.getByRole("button", { name: "Kosongkan" }).click();
  }
  await tab("Karakterku");
  await settle();
  await shoot("karakterku");
  await page.evaluate(() => (window as any).assistant.edit([{ level: 30 }, { act: 2 }], "Contoh"));
  const ready = page.getByRole("region", { name: "Siap ke Act 3?" });
  await ready.getByTestId("siap-act").waitFor();
  await ready.getByText("Mencari slotnya…").waitFor({ state: "detached" });
  await ready.screenshot({ path: join(out, "siap-act.png") });
  console.log("siap-act");
  await page.evaluate(() => (window as any).assistant.undo());
  await ready.waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Catat otomatis dari game" }).click();
  await page.getByRole("button", { name: "Cari namaku di log" }).click();
  await page.getByText("Yang mana kamu di game?").waitFor();
  await page.screenshot({ path: join(out, "catat-otomatis.png"), clip: { x: 0, y: 0, width, height: 560 } });
  console.log("catat-otomatis");
  await page.getByRole("region", { name: "Catat otomatis dari game" }).getByRole("button", { name: "Batal" }).click();
  await tab("Naik level");
  /** The passive tree as the player sees it, after everything that is new has lit up. */
  const withLight = async () => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.locator(".tree .above").waitFor({ state: "visible" });
    await page.evaluate(() => {
      document.hasFocus = () => true;
      window.dispatchEvent(new Event("focus"));
    });
    await page.waitForTimeout(4500);
  };
  await page.setViewportSize({ width: Math.max(width, 1440), height: 900 });
  await page.getByRole("button", { name: /^Pakai arah/ }).waitFor();
  // A character whose points went all over the place.
  await page.evaluate(async () => {
    const api = (window as any).assistant;
    const { tree } = await api.passiveTree();
    for (const name of ["Essence of the Mountain", "Blinding Strike", "Tenfold Attacks"]) {
      const { passive } = await api.tryPassive(tree.nodes.find((node: any) => node.name === name).id);
      await api.edit([{ takeAll: passive.nodes, attribute: "Dex" }], "Contoh");
    }
  });
  await page.getByRole("button", { name: "Susun ulang" }).click();
  await page.getByRole("region", { name: "Susun ulang poin" }).getByRole("button", { name: "Sakit dulu" }).click();
  await page.getByRole("button", { name: "Cari susunan terbaik" }).click();
  await page.getByRole("group", { name: "Susunan yang ditemukan" }).waitFor({ timeout: 90_000 });
  await withLight();
  await page.screenshot({ path: join(out, "susun-ulang.png") });
  await page.emulateMedia({ reducedMotion: "reduce" });
  console.log("susun-ulang");
  await page.getByRole("button", { name: "Mesin waktu" }).click();
  const years = page.getByRole("slider", { name: "Level" });
  await years.waitFor({ timeout: 90_000 });
  await page.setViewportSize({ width: Math.max(width, 1440), height: 1280 });
  await years.focus();
  await page.keyboard.press("End");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await withLight();
  // In a hidden window the tree is only in the picture when it was drawn after the light.
  await page.keyboard.press("ArrowRight");
  await years.blur();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(out, "mesin-waktu.png") });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: Math.max(width, 1440), height: 900 });
  console.log("mesin-waktu");
  await tab("Karakterku");
  await page.getByRole("button", { name: "Buat kartu untuk dipamerkan" }).click();
  const showcase = page.getByRole("region", { name: "Kartu karakter" });
  await showcase.getByRole("button", { name: "Salin gambar" }).and(page.locator(":enabled")).waitFor({ timeout: 60_000 });
  const card = await page.evaluate(() => {
    const full = document.querySelector<HTMLCanvasElement>(".showcase canvas")!;
    const small = Object.assign(document.createElement("canvas"), { width: 1600, height: 900 });
    const c = small.getContext("2d")!;
    c.imageSmoothingQuality = "high";
    c.drawImage(full, 0, 0, 1600, 900);
    return small.toDataURL("image/jpeg", 0.88).split(",")[1];
  });
  await writeFile(join(out, "kartu-karakter.jpg"), Buffer.from(card, "base64"));
  console.log("kartu-karakter");
  await showcase.getByRole("button", { name: "Tutup" }).click();
  await tab("Naik level");
  await page.getByRole("button", { name: "Poin berikutnya" }).click();
  for (let i = 0; i < 3; i++) await page.evaluate(() => (window as any).assistant.undo());
  await page.getByRole("button", { name: /^Pakai arah/ }).click();
  await page.getByRole("region", { name: "Rencanamu" }).waitFor();
  await withLight();
  await page.screenshot({ path: join(out, "passive-tree.png") });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width, height: 800 });
  await page.getByRole("button", { name: "Gem dan pindah poin" }).click();
  await page.locator("[data-testid=naik-level][aria-busy=false]").waitFor();
  await shoot("naik-level");
  await tab("Ubah karakter");
  await page.locator("[data-testid=ubah-karakter][aria-busy=false]").waitFor();
  await shoot("ubah-karakter");
  await tab("Rak");
  await settle();
  await shoot("rak");
  await tab("Resource");
  await settle();
  await shoot("resource");
  await tab("Beli");
  await page.getByLabel("Slot").selectOption("Ring 1");
  await page.locator('article[data-slot="Ring 1"][aria-busy=false]').waitFor();
  await shoot("beli");
  await tab("Tanya Claude");
  await shoot("tanya-claude");

  await tab("Impor");
  await page.getByLabel("Kode atau link build").fill(encodeBuildCode(dukung(at(62, 120), "Ice Strike", "Concentrated Area")));
  await page.getByRole("button", { name: "Baca build" }).click();
  await page.getByRole("region", { name: "Ringkasan build" }).waitFor();
  await shoot("impor-ekspor");
  // Someone with better gear, for the same skill.
  await page.getByRole("button", { name: "Batal" }).click();
  const further = pakai(pakai(dukung(at(60, 90), "Ice Strike", "Concentrated Area").replace('level="60"', 'level="78"'), "Weapon 1", quarterstaff.replace("Adds 21 to 40", "Adds 90 to 160")), "Ring 1", ringFire30).replace(/(<ConfigSet [^>]*>)/, '$1<Input name="conditionEnemyShocked" boolean="true"/>');
  await page.getByLabel("Kode atau link build").fill(encodeBuildCode(further));
  await page.getByRole("button", { name: "Baca build" }).click();
  const apart = page.getByRole("region", { name: "Bedah bedanya" });
  await apart.getByRole("button", { name: "Bedah bedanya" }).click();
  await apart.getByRole("listitem").first().waitFor({ timeout: 90_000 });
  await page.setViewportSize({ width, height: 2400 });
  await page.waitForTimeout(300);
  await apart.screenshot({ path: join(out, "bedah-build.png") });
  await page.setViewportSize({ width, height: 800 });
  console.log("bedah-build");

  // The opening moves, and now there is a name to carve.
  await app.close();
  app = await launch();
  // The box above the game is still on, and it can be the first window.
  const isMain = (one: Page) => one.url().endsWith("index.html");
  const opening = app.windows().find(isMain) ?? (await app.waitForEvent("window", { predicate: async (one) => (await one.waitForURL(/\.html$/), isMain(one)) }));
  await opening.setViewportSize({ width, height: 700 });
  await opening.locator(".opening[data-tree=lit]").waitFor();
  await opening.waitForTimeout(1300);
  await opening.screenshot({ path: join(out, "loading.jpg"), type: "jpeg", quality: 86 });
  console.log("loading");
} finally {
  await app.close();
  await rm(home, { recursive: true, force: true, maxRetries: 5 });
}
