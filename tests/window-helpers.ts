import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, before } from "node:test";
import { fileURLToPath } from "node:url";
import { _electron, type ElectronApplication, type Page } from "playwright-core";
import { Komputer } from "./assistant-helpers.ts";

const APP = fileURLToPath(new URL("../app/dist", import.meta.url));
const ELECTRON: string = createRequire(import.meta.url)("electron");

export type Jendela = { app: ElectronApplication; page: Page; k: Komputer };

/** For one test file: opens the real app, in a hidden window, on made-up computers. */
export function useJendela(program: { executablePath: string; args: string[] } = { executablePath: ELECTRON, args: [APP] }) {
  let root: string;
  const terbuka: ElectronApplication[] = [];
  before(async () => (root = await mkdtemp(join(tmpdir(), "jendela é "))));
  afterEach(() => Promise.all(terbuka.splice(0).map((app) => app.close())));
  after(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

  let count = 0;
  const komputerBaru = async () => {
    const k = new Komputer(join(root, `komputer ${++count}`));
    await k.sudahDiuji();
    return k;
  };
  const buka = async (k: Komputer, switches: string[] = []): Promise<Jendela> => {
    const app = await _electron.launch({
      executablePath: program.executablePath,
      args: [...program.args, ...switches, "--hidden", `--data-dir=${k.dataDir}`, `--app-data=${k.appData}`, `--documents=${k.documents}`],
    });
    terbuka.push(app);
    // With Putusan kilat on, the box above the game can be the first window.
    const isMain = (one: Page) => one.url().endsWith("index.html");
    const page = app.windows().find(isMain) ?? (await app.waitForEvent("window", { predicate: async (one) => (await one.waitForURL(/\.html$/), isMain(one)) }));
    // Movement has a test of its own.
    await page.emulateMedia({ reducedMotion: "reduce" });
    page.setDefaultTimeout(15_000);
    await page.locator("main[data-ready=true]").waitFor();
    return { app, page, k };
  };
  /** The app of a player who has done the setup with this build. */
  const siap = async (xml: string, switches: string[] = []): Promise<Jendela> => {
    const k = await komputerBaru();
    await k.pasangPob();
    await k.simpan("monk", xml);
    const jendela = await buka(k, switches);
    await jendela.page.getByRole("button", { name: /monk/ }).click();
    await jendela.page.getByRole("button", { name: "Pakai Ice Strike" }).click();
    await jendela.page.getByRole("heading", { name: "monk" }).waitFor();
    return jendela;
  };
  return { komputerBaru, buka, siap };
}

/** Everything that the player can read now. */
export const teks = (page: Page) => page.locator("body").innerText();

/** The player copies something in the game and goes to the window. Leaves the real clipboard alone. */
export async function salinLaluBuka({ app }: Jendela, isi: string) {
  await app.evaluate(({ app, BrowserWindow, clipboard }, isi) => {
    const g = globalThis as any;
    g.dibaca ??= 0;
    clipboard.readText = async () => (g.dibaca++, isi);
    app.emit("browser-window-focus", {}, BrowserWindow.getAllWindows()[0]);
  }, isi);
}
export const pilihTab = (page: Page, tab: string) => page.getByRole("navigation").getByRole("button", { name: new RegExp(`^${tab}`) }).click();
/** The column with the character, next to every screen. */
export const kolom = (page: Page) => page.getByRole("complementary", { name: "Karaktermu" });
export const kotak = (page: Page) => page.getByLabel("Teks item");
export const putusan = (page: Page) => page.getByTestId("putusan");

/** What cannot be used in a window of this size, also in the column of the character: no name, cut off, or too small. */
export async function masalah(page: Page): Promise<string[]> {
  const rincian = page.getByRole("button", { name: "Rincian karakter" });
  if (await rincian.isVisible() && (await rincian.getAttribute("aria-expanded")) === "false") await rincian.click();
  return page.evaluate(() => {
    // Without the scroll bar.
    const wide = document.documentElement.clientWidth;
    const canSlide = [document.documentElement, ...document.querySelectorAll(".side, .page")].some((el) => el.scrollWidth > el.clientWidth);
    return [...document.querySelectorAll<HTMLElement>("button, input, select, textarea, td, dd, li, p, h3")].filter((el) => el.checkVisibility()).flatMap((el) => {
      const isControl = el.matches("button, input, select, textarea");
      const nama = el.getAttribute("aria-label") || (el as HTMLInputElement).labels?.[0]?.textContent || el.textContent;
      // The whole line of a radio button or a checkbox can be clicked.
      const { width, height, right } = (el.matches("[type=radio], [type=checkbox]") ? el.closest("label")! : el).getBoundingClientRect();
      return [
        ...(nama?.trim() || !isControl ? [] : [`tanpa nama: ${el.outerHTML.slice(0, 80)}`]),
        ...(right > wide + 0.5 ? [`terpotong: ${nama}`] : []),
        ...(isControl && (width < 24 || height < 24) ? [`terlalu kecil: ${nama}`] : []),
      ];
    }).concat(canSlide ? ["layar atau kolomnya bisa digeser ke samping"] : []);
  });
}
