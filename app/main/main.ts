// The window around the app. Decides what the screens may ask for, reads the clipboard when the
// player comes to the window, and keeps everything else out.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeTheme, type Rectangle, screen, session, shell } from "electron";
import { Assistant } from "../assistant.ts";
import { QUESTIONS } from "../claude/questions.ts";
import { isSource } from "../core/craft-rules.ts";
import { AppError } from "../core/errors.ts";
import { clipboardItem } from "../core/item-text.ts";
import type { Answer, TradeBudget, TradeChoices } from "../core/types.ts";
import type { Hello } from "./contract.ts";
import { LINKS, METHODS } from "./contract.ts";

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
/** Only in the package for the player: while developing, the app takes the PoB that is installed. */
const BUNDLED = folder("pob", join(ENGINE, "pob"));

app.setName("Asisten PoE2");
// What the browser part of Electron stores stays apart from the player's data.
app.setPath("userData", join(dataDir, "jendela"));

let assistant: Assistant | undefined;
let window: BrowserWindow | undefined;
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
      dataDir, appData, documents,
      programDir: dirname(process.execPath),
      bundled: existsSync(BUNDLED) ? BUNDLED : null,
      host: join(ENGINE, process.platform === "win32" ? "pobhost.exe" : "pobhost"),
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
    title: "Asisten PoE2", icon: join(HERE, "icon.ico"), backgroundColor: "#111417", show: !isHidden,
    webPreferences: { preload: join(HERE, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, offscreen: isHidden },
  });
  asked = { bounds: place.bounds, got: window.getNormalBounds() };
  const { webContents } = window;
  webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  webContents.on("will-navigate", (event) => event.preventDefault());
  const stop = assistant.onChange((view) => webContents.send("view", view));
  window.on("closed", stop);
  window.on("close", () => writePlace(window!));
  void window.loadFile(PAGE);

  app.on("browser-window-focus", async () => {
    // Windows grants it now, when it refused before.
    if (isOnTop) window!.setAlwaysOnTop(true);
    const item = clipboardItem(await clipboard.readText(), lastItem);
    if (item) {
      lastItem = item;
      webContents.send("item", item);
    }
    // The player may come back from installing PoB or saving a build.
    if (assistant.view.isReady && assistant.view.setup !== "done" && !assistant.view.busy) void assistant.rescan();
  });
}

type Place = { bounds: { width: number; height: number; x?: number; y?: number }; isOnTop: boolean };

/** Where the window was the last time, when that is still on a screen. */
function readPlace(): Place {
  const usual: Place = { bounds: { width: 1100, height: 800 }, isOnTop: false };
  try {
    const { bounds, isOnTop } = JSON.parse(readFileSync(PLACE, "utf8")) as Place;
    if (bounds.x === undefined || bounds.y === undefined) return { ...usual, isOnTop: isOnTop === true };
    const { workArea } = screen.getDisplayMatching(bounds as Rectangle);
    const isVisible = bounds.x < workArea.x + workArea.width - 100 && bounds.x + bounds.width > workArea.x + 100
      && bounds.y >= workArea.y - 10 && bounds.y < workArea.y + workArea.height - 50;
    return { bounds: isVisible ? bounds : usual.bounds, isOnTop: isOnTop === true };
  } catch {
    return usual; // The first time, or a file that cannot be read.
  }
}

function writePlace(window: BrowserWindow): void {
  try {
    // Without a move the same as before, or the window would grow a little every time.
    const now = window.getNormalBounds();
    const isMoved = !asked || (["x", "y", "width", "height"] as const).some((side) => now[side] !== asked!.got[side]);
    writeFileSync(PLACE, JSON.stringify({ bounds: isMoved ? now : asked!.bounds, isOnTop } satisfies Place));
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
  answer("hello", (): Hello => ({ view: assistant.view, item: lastItem, isOnTop, version: app.getVersion() }));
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
}

/** The page never sends an address, only the name of one that the app knows. */
function findLink(name: string, assistant: Assistant): string | null {
  if (Object.hasOwn(LINKS, name)) return LINKS[name as keyof typeof LINKS];
  const number = /^craft-source:(\d+)$/.exec(name)?.[1];
  const url = number && assistant.view.craft.rules.sources[Number(number)]?.url;
  return url && isSource(url) ? url : null;
}
