// The window around the app. Decides what the screens may ask for, reads the clipboard when the
// player comes to the window, and keeps everything else out.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { readFile, stat, writeFile } from "node:fs/promises";
import { release } from "node:os";
import { basename, dirname, join, parse } from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, clipboard, ClipboardItem, dialog, ipcMain, Menu, nativeTheme, type Rectangle, screen, session, shell } from "electron";
import { Assistant } from "../assistant.ts";
import { QUESTIONS } from "../claude/questions.ts";
import { isSource } from "../core/craft-rules.ts";
import { AppError } from "../core/errors.ts";
import { type Health, listChecks, writeReport } from "../core/health.ts";
import { clipboardItem } from "../core/item-text.ts";
import { messageFor } from "../core/messages.ts";
import { QUICK_PLACES, type QuickChoice } from "../core/quick.ts";
import type { Answer, ImportAnswer, SaveAnswer, TradeBudget, TradeChoices } from "../core/types.ts";
import type { Hello } from "./contract.ts";
import { LINKS, METHODS } from "./contract.ts";
import { QuickBoxes } from "./quick-boxes.ts";

const HERE = import.meta.dirname;
const ENGINE = join(HERE, "engine");
const PAGE = join(HERE, "ui/index.html");
const EXTENSION = join(HERE, "claude/asisten-poe2.mcpb");

/** The tests use another folder than the player's own. */
const folder = (name: string, usual: string) => app.commandLine.getSwitchValue(name) || usual;
const appData = folder("app-data", app.getPath("appData"));
const documents = folder("documents", app.getPath("documents"));
const dataDir = folder("data-dir", join(appData, "Asisten PoE2"));
const PLACE = join(dataDir, "jendela.json");
/** Where the game looks for item filters. */
const GAME = join(documents, "My Games", "Path of Exile 2");
/** Where the game looks for builds of others, says https://www.pathofexile.com/developer/docs/game. */
const PLANNER = join(GAME, "BuildPlanner");
/** What can be saved, for the dialog. folder: where the game reads it, when that is there. */
const FILES = {
  pob: { title: "Simpan berkas build PoB", folder: null, type: { name: "Build PoB", extensions: ["xml"] } },
  game: { title: "Simpan untuk build planner di game", folder: PLANNER, type: { name: "Build planner PoE2", extensions: ["build"] } },
  plan: { title: "Simpan untuk build planner di game", folder: PLANNER, type: { name: "Build planner PoE2", extensions: ["build"] } },
  filter: { title: "Simpan filter loot untuk game", folder: GAME, type: { name: "Filter loot PoE2", extensions: ["filter"] } },
};
/** Where the game is installed, to find its log. The tests have a folder of their own, with a made-up one. */
const PROGRAM_FILES = app.commandLine.getSwitchValue("program-files").split(";").concat(app.commandLine.hasSwitch("program-files") ? [] : [process.env["ProgramFiles(x86)"] ?? "", process.env.ProgramFiles ?? ""]).filter(Boolean);
/** Far more than any build. */
const MOST_BYTES = 20_000_000;
/** Of a picture that the player chooses, and of the card itself. */
const MOST_PICTURE = 40_000_000;
const PICTURES = join(HERE, "ui/assets/kartu");
/** Only in the package for the player: while developing, the app takes the PoB that is installed. */
const BUNDLED = folder("pob", join(ENGINE, "pob"));
const HOST = join(ENGINE, process.platform === "win32" ? "pobhost.exe" : "pobhost");
const WATCHER = folder("watcher", join(ENGINE, "lua/watch.lua"));

app.setName("Asisten PoE2");
// What the browser part of Electron stores stays apart from the player's data.
app.setPath("userData", join(dataDir, "jendela"));

let assistant: Assistant | undefined;
let window: BrowserWindow | undefined;
let quick: QuickBoxes | undefined;
/** Where the window was asked to be, and where Windows put it: with a scaled screen that differs a little. */
let asked: { bounds: Place["bounds"]; got: Rectangle } | undefined;
/** What the player chose. Windows refuses it to a program that opens while the player is busy in a game. */
let isOnTop = false;
/** The last item from the clipboard, so that it is offered only once. */
let lastItem: string | null = null;

if (app.requestSingleInstanceLock()) {
  app.on("second-instance", () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", (event) => {
    if (!assistant) return;
    if (window && !window.isDestroyed()) writePlace(window);
    // First let the engine stop and the last change reach the disk.
    event.preventDefault();
    const closing = assistant;
    assistant = undefined;
    void Promise.race([closing.close(), new Promise((resolve) => setTimeout(resolve, 5000))]).finally(() => app.exit());
  });
  void app.whenReady().then(start);
} else {
  app.quit();
}

async function start(): Promise<void> {
  Menu.setApplicationMenu(null);
  nativeTheme.themeSource = "dark";
  session.defaultSession.webRequest.onBeforeRequest(({ url }, reply) => reply({ cancel: !url.startsWith("file:") }));
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, reply) => reply(false));

  try {
    assistant = await Assistant.start({
      dataDir, appData, documents, logs: { programFiles: PROGRAM_FILES },
      programDir: dirname(process.execPath),
      bundled: existsSync(BUNDLED) ? BUNDLED : null,
      host: HOST,
      script: join(ENGINE, "lua/bridge.lua"),
      reference: {
        xml: readFileSync(join(ENGINE, "reference.xml"), "utf8"),
        item: JSON.parse(readFileSync(join(ENGINE, "reference.json"), "utf8")).item,
      },
    });
  } catch (error) {
    dialog.showErrorBox("Asisten PoE2 tidak bisa dibuka", error instanceof AppError && error.code === "newer_state"
      ? "Data aplikasi ini dibuat oleh versi yang lebih baru. Buka versi yang lebih baru itu supaya datamu tidak rusak."
      : `Folder data tidak bisa dibaca atau ditulis:\n${dataDir}`);
    app.exit(1);
    return;
  }
  answerScreens(assistant);
  openWindow(assistant);
}

function openWindow(assistant: Assistant): void {
  // The tests use a hidden window. Drawn off the screen, because Chromium draws a hidden one once a second.
  const isHidden = app.commandLine.hasSwitch("hidden");
  const place = readPlace();
  isOnTop = place.isOnTop;
  window = new BrowserWindow({
    ...place.bounds, minWidth: 480, minHeight: 600, alwaysOnTop: place.isOnTop,
    title: "Asisten PoE2", icon: join(HERE, "icon.ico"), backgroundColor: "#0b0a0c", show: !isHidden,
    webPreferences: { preload: join(HERE, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, offscreen: isHidden },
  });
  asked = { bounds: place.bounds, got: window.getNormalBounds() };
  const { webContents } = window;
  webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  webContents.on("will-navigate", (event) => event.preventDefault());
  quick = new QuickBoxes({
    choice: place.quick, dir: HERE, host: HOST, watcher: WATCHER, isHidden,
    // The one of the app itself never changes. While developing there is none.
    pobDir: () => (existsSync(BUNDLED) ? BUNDLED : assistant.engineDir),
    check: (text) => assistant.check(text),
    glance: (text) => assistant.glance(text),
    isShelved: (text) => assistant.view.shelf.some((item) => item.text === text),
    shelve: (text) => assistant.shelve(text),
    wear: (text, slot) => assistant.wear(text, slot),
    unwear: () => assistant.unwear(),
    onView: (view) => webContents.send("quick", view),
  });
  const stop = assistant.onChange((view) => {
    webContents.send("view", view);
    quick!.update();
  });
  window.on("closed", () => {
    stop();
    // The app only stops when no window is left.
    quick!.close();
  });
  window.on("close", () => writePlace(window!));
  void window.loadFile(PAGE);

  app.on("browser-window-focus", async () => {
    // Windows grants it now, when it refused before.
    if (isOnTop) window!.setAlwaysOnTop(true);
    quick!.stayOnTop();
    const item = clipboardItem(quick!.item ?? (await clipboard.readText()), lastItem);
    if (item) {
      lastItem = item;
      webContents.send("item", item);
    }
    // The player may come back from installing PoB or saving a build.
    if (assistant.view.isReady && assistant.view.setup !== "done" && !assistant.view.busy) void assistant.rescan();
  });
}

type Place = { bounds: { width: number; height: number; x?: number; y?: number }; isOnTop: boolean; quick: QuickChoice };

/** Where the window was the last time, when that is still on a screen. */
function readPlace(): Place {
  const usual: Place = { bounds: { width: 1100, height: 800 }, isOnTop: false, quick: { isOn: false, place: "top" } };
  try {
    const { bounds, ...saved } = JSON.parse(readFileSync(PLACE, "utf8")) as Place;
    const isOnTop = saved.isOnTop === true;
    // Not there yet in a file of an older version.
    const quick: QuickChoice = { isOn: saved.quick?.isOn === true, place: Object.hasOwn(QUICK_PLACES, saved.quick?.place) ? saved.quick.place : "top" };
    if (bounds.x === undefined || bounds.y === undefined) return { ...usual, isOnTop, quick };
    const { workArea } = screen.getDisplayMatching(bounds as Rectangle);
    const isVisible = bounds.x < workArea.x + workArea.width - 100 && bounds.x + bounds.width > workArea.x + 100
      && bounds.y >= workArea.y - 10 && bounds.y < workArea.y + workArea.height - 50;
    return { bounds: isVisible ? bounds : usual.bounds, isOnTop, quick };
  } catch {
    return usual; // The first time, or a file that cannot be read.
  }
}

function writePlace(window: BrowserWindow): void {
  try {
    // Without a move the same as before, or the window would grow a little every time.
    const now = window.getNormalBounds();
    const isMoved = !asked || (["x", "y", "width", "height"] as const).some((side) => now[side] !== asked!.got[side]);
    writeFileSync(PLACE, JSON.stringify({ bounds: isMoved ? now : asked!.bounds, isOnTop, quick: quick!.choice } satisfies Place));
  } catch {
    // The window opens at its usual place then.
  }
}

/** Answers our own page only, and only the methods in the contract. */
function answerScreens(assistant: Assistant): void {
  const answer = (channel: string, handler: (...args: any[]) => unknown) =>
    ipcMain.handle(channel, (event, ...args) => {
      if (event.senderFrame?.url !== pathToFileURL(PAGE).href) throw new Error("not our page");
      return handler(...args);
    });
  answer("hello", (): Hello => ({ view: assistant.view, item: lastItem, isOnTop, quick: quick!.view, version: app.getVersion() }));
  for (const method of METHODS) answer(method, (...args) => (assistant[method] as (...args: unknown[]) => unknown)(...args));
  answer("openLink", (name: unknown) => {
    const url = findLink(String(name), assistant);
    return url ? shell.openExternal(url) : undefined;
  });
  answer("setOnTop", (isWanted: unknown) => {
    isOnTop = isWanted === true;
    window!.setAlwaysOnTop(isOnTop);
    writePlace(window!);
  });
  answer("setQuick", (choice: QuickChoice) => {
    const view = quick!.set(choice?.isOn === true, choice?.place);
    writePlace(window!);
    return view;
  });
  answer("showQuickPlace", () => quick!.showPlace());
  const health = (): Health => ({ quick: quick!.health, ...assistant.health });
  answer("health", health);
  answer("copyReport", () => clipboard.writeText(writeReport(listChecks(assistant.view.pob, health()), app.getVersion(), `Windows ${release()}`)));
  answer("choosePobFolder", async () => {
    const { filePaths } = await dialog.showOpenDialog(window!, { title: "Pilih folder Path of Building (PoE2)", properties: ["openDirectory"] });
    if (filePaths[0]) await assistant.setPobDir(filePaths[0]);
  });
  answer("showClaudeExtension", () => shell.showItemInFolder(EXTENSION));
  answer("openTrade", async (choices: TradeChoices, budget: TradeBudget | null): Promise<Answer> => {
    const link = await assistant.tradeLink(choices, budget);
    if (!link.ok) return link;
    await shell.openExternal(link.url);
    return { ok: true };
  });
  answer("copyQuestion", (index: unknown) => {
    const question = typeof index === "number" ? QUESTIONS[index] : undefined;
    return question ? clipboard.writeText(question) : undefined;
  });
  answer("chooseRulesFile", async (): Promise<Answer> => {
    const { filePaths } = await dialog.showOpenDialog(window!, {
      title: "Pilih file aturan currency", properties: ["openFile"], filters: [{ name: "Aturan currency", extensions: ["json"] }],
    });
    return filePaths[0] ? assistant.importRules(await readFile(filePaths[0], "utf8")) : { ok: true };
  });
  answer("chooseLogFile", async (): Promise<boolean> => {
    const { filePaths: [path] } = await dialog.showOpenDialog(window!, { title: "Pilih Client.txt di folder logs milik Path of Exile 2", properties: ["openFile"], filters: [{ name: "Log game", extensions: ["txt"] }] });
    if (path) await assistant.setGameLog(path);
    return Boolean(path);
  });
  answer("chooseBuildFile", async (): Promise<ImportAnswer | null> => {
    const { filePaths: [path] } = await dialog.showOpenDialog(window!, {
      title: "Pilih berkas build PoB", properties: ["openFile"], filters: [{ name: "Build PoB", extensions: ["xml", "txt"] }],
    });
    if (!path) return null;
    const text = await stat(path).then(({ size }) => (size <= MOST_BYTES ? readFile(path, "utf8") : null)).catch(() => null);
    return text === null ? refusal("unreadable_file") : assistant.previewImport(text, basename(path));
  });
  answer("copyBuildCode", async (): Promise<Answer> => {
    const build = await assistant.exportBuild("code");
    if (!build.ok) return build;
    clipboard.writeText(build.text);
    return { ok: true };
  });
  answer("saveBuild", async (kind: unknown): Promise<SaveAnswer> => {
    if (typeof kind !== "string" || !Object.hasOwn(FILES, kind)) return refusal("bad_params");
    const { title, folder, type } = FILES[kind as keyof typeof FILES];
    const build = await assistant.exportBuild(kind as keyof typeof FILES);
    if (!build.ok) return build;
    return saveAs({ title, defaultPath: freePath(folder && existsSync(folder) ? folder : documents, build.fileName), filters: [type] }, build.text);
  });

  answer("cardPicture", (name: unknown) => {
    if (typeof name !== "string" || !/^[a-z-]+$/.test(name)) throw new Error("no such picture");
    return readFile(join(PICTURES, `${name}.webp`));
  });
  answer("chooseCardPicture", async () => {
    const { filePaths: [path] } = await dialog.showOpenDialog(window!, {
      title: "Pilih gambar untuk kartumu", properties: ["openFile"], filters: [{ name: "Gambar", extensions: ["png", "jpg", "jpeg", "webp"] }],
    });
    if (!path) return { ok: true, bytes: null };
    const bytes = await stat(path).then(({ size }) => (size <= MOST_PICTURE ? readFile(path) : null)).catch(() => null);
    return bytes ? { ok: true, bytes } : refusal("unreadable_picture");
  });
  answer("copyCard", async (png: unknown): Promise<Answer> => {
    if (!isPng(png)) return refusal("bad_params");
    await clipboard.write([new ClipboardItem({ "image/png": new Blob([png], { type: "image/png" }) })]);
    return { ok: true };
  });
  answer("saveCard", (png: unknown): Promise<SaveAnswer> | SaveAnswer => {
    if (!isPng(png)) return refusal("bad_params");
    const pictures = folder("documents", app.getPath("pictures"));
    return saveAs({ title: "Simpan kartu karakter", defaultPath: freePath(pictures, assistant.fileName("kartu", "png")), filters: [{ name: "Gambar PNG", extensions: ["png"] }] }, png);
  });
}

const isPng = (value: unknown): value is Uint8Array<ArrayBuffer> => value instanceof Uint8Array && value.length <= MOST_PICTURE && Buffer.from(value.subarray(0, 4)).toString("latin1") === "\x89PNG";

async function saveAs(options: Electron.SaveDialogOptions, content: string | Uint8Array): Promise<SaveAnswer> {
  const { filePath } = await dialog.showSaveDialog(window!, options);
  if (!filePath) return { ok: true, path: null };
  try {
    // The files of the player are never written over, also not when they say yes to the question of Windows.
    await writeFile(filePath, content, { flag: "wx" });
    return { ok: true, path: filePath };
  } catch (error) {
    return refusal((error as NodeJS.ErrnoException).code === "EEXIST" ? "file_exists" : "cannot_save");
  }
}

const refusal = (code: string) => ({ ok: false as const, message: messageFor(new AppError(code, code)) });

/** The name, with a number when there is a file with that name. */
function freePath(folder: string, fileName: string): string {
  const { name, ext } = parse(fileName);
  let path = join(folder, fileName);
  for (let n = 2; existsSync(path); n++) path = join(folder, `${name} (${n})${ext}`);
  return path;
}

/** The page never sends an address, only the name of one that the app knows. */
function findLink(name: string, assistant: Assistant): string | null {
  if (Object.hasOwn(LINKS, name)) return LINKS[name as keyof typeof LINKS];
  const number = /^craft-source:(\d+)$/.exec(name)?.[1];
  const url = number && assistant.view.craft.rules.sources[Number(number)]?.url;
  return url && isSource(url) ? url : null;
}
