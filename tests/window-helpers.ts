import { createRequire } from "node:module";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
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
    await mkdir(k.dataDir, { recursive: true });
    // This PoB has been tried out by the tests of the engine already.
    await writeFile(join(k.dataDir, "pob-lulus.json"), JSON.stringify({ passed: "0.28.1", copied: null }));
    return k;
  };
  const buka = async (k: Komputer): Promise<Jendela> => {
    const app = await _electron.launch({
      executablePath: program.executablePath,
      args: [...program.args, "--hidden", `--data-dir=${k.dataDir}`, `--app-data=${k.appData}`, `--documents=${k.documents}`],
    });
    terbuka.push(app);
    const page = await app.firstWindow();
    page.setDefaultTimeout(15_000);
    await page.locator("main[data-ready=true]").waitFor();
    return { app, page, k };
  };
  /** The app of a player who has done the setup with this build. */
  const siap = async (xml: string): Promise<Jendela> => {
    const k = await komputerBaru();
    await k.pasangPob();
    await k.simpan("monk", xml);
    const jendela = await buka(k);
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
export const kotak = (page: Page) => page.getByLabel("Teks item");
export const putusan = (page: Page) => page.getByTestId("putusan");
