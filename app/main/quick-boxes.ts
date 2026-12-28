// Putusan kilat: watches for a copy in the game while the player wants that, and shows the verdict above the game for a
// moment. The box never takes the focus, and the mouse goes through it.
import { join } from "node:path";
import { BrowserWindow, clipboard, screen } from "electron";
import { placeOf, type QuickBox, type QuickChoice, type QuickPlace, type QuickView, QUICK_PLACES } from "../core/quick.ts";
import type { Health } from "../core/health.ts";
import type { Answer, CheckAnswer } from "../core/types.ts";
import { type Copied, CopyWatcher, type GameState } from "../engine/copies.ts";
import { QuickVerdict } from "../quick.ts";
import type { QuickMessage } from "./contract.ts";

type Options = {
  choice: QuickChoice;
  /** The folder with the page and its preload. */
  dir: string;
  host: string;
  watcher: string;
  /** Where the Lua of the watcher comes from, or null while there is none. */
  pobDir: () => string | null;
  check: (text: string) => Promise<CheckAnswer>;
  glance: (text: string) => Promise<CheckAnswer | null>;
  isShelved: (text: string) => boolean;
  shelve: (text: string) => Promise<Answer>;
  onView: (view: QuickView) => void;
  /** For the tests: nothing appears on the screen. */
  isHidden: boolean;
};

/** In milliseconds: long enough to read a verdict, and for the box to fade away. */
const [STAYS, FADES] = [6000, 160];
/** More than the box needs, which is as high as its text. */
const SIZE = { width: 412, height: 480 };

export class QuickBoxes {
  #options: Options;
  #choice: QuickChoice;
  #problem: string | null = null;
  #verdict: QuickVerdict;
  #watcher: CopyWatcher | null = null;
  #window: { box: BrowserWindow; isLoaded: Promise<unknown> } | null = null;
  #timer: NodeJS.Timeout | undefined;
  /** The middle of the window of the game, to use the same screen. */
  #game: Copied = null;
  /** For Periksa aplikasi: null while nobody looks. */
  #state: GameState | null = null;
  #copiedAt: number | null = null;
  #shownAt: number | null = null;

  constructor(options: Options) {
    this.#options = options;
    this.#choice = options.choice;
    const { check, glance, isShelved, shelve } = options;
    this.#verdict = new QuickVerdict({ read: async () => clipboard.readText(), check, glance, isShelved, shelve, stays: STAYS, show: (box) => void this.#show(box) });
    this.update();
  }

  get choice(): QuickChoice {
    return this.#choice;
  }

  get view(): QuickView {
    return { ...this.#choice, problem: this.#problem };
  }

  get health(): Health["quick"] {
    return { isOn: this.#choice.isOn, problem: this.#problem, game: this.#state, copiedAt: this.#copiedAt, shownAt: this.#shownAt };
  }

  /** What the player copied in the game last and is still on the clipboard, or null when that is not known. */
  get item(): string | null {
    return this.#verdict.item;
  }

  set(isOn: boolean, place: unknown): QuickView {
    const isMoved = typeof place === "string" && Object.hasOwn(QUICK_PLACES, place) && place !== this.#choice.place;
    this.#choice = { isOn, place: isMoved ? (place as QuickPlace) : this.#choice.place };
    this.#problem = null;
    if (!isOn) this.close();
    this.update();
    if (isOn && isMoved) this.showPlace();
    return this.view;
  }

  /** Starts watching when the player wants that and the engine is there. */
  update(): void {
    const { pobDir, host, watcher: script } = this.#options;
    const dir = pobDir();
    if (!this.#choice.isOn || this.#watcher || this.#problem || !dir) return;
    this.#openWindow();
    this.#state = "closed";
    this.#watcher = CopyWatcher.start({
      host, script, pobDir: dir,
      onCopy: (from) => {
        if (!from) return this.#verdict.forget();
        this.#game = from;
        this.#copiedAt = Date.now();
        void this.#verdict.copied();
      },
      onGame: (state) => (this.#state = state),
      onStop: () => {
        this.close();
        this.#problem = "Putusan kilat berhenti sendiri. Matikan centangnya, lalu nyalakan lagi.";
        this.#options.onView(this.view);
      },
    });
  }

  /** Lets the player see where the verdict will be. */
  showPlace(): void {
    if (this.#window) void this.#show({ kind: "note", name: null, text: "Putusannya muncul di sini." });
  }

  /** Windows can refuse this to a program that opens while the player is in the game, and grants it later. */
  stayOnTop(): void {
    this.#window?.box.setAlwaysOnTop(true, "screen-saver");
  }

  close(): void {
    clearTimeout(this.#timer);
    void this.#watcher?.stop();
    this.#watcher = null;
    this.#state = null;
    this.#verdict.forget();
    this.#window?.box.destroy();
    this.#window = null;
  }

  #openWindow(): void {
    if (this.#window) return;
    const { dir, isHidden } = this.#options;
    const box = new BrowserWindow({
      ...SIZE, title: "Putusan kilat", show: false, frame: false, transparent: true, resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false,
      webPreferences: { preload: join(dir, "quick-preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false, offscreen: isHidden },
    });
    box.setIgnoreMouseEvents(true);
    box.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    box.webContents.on("will-navigate", (event) => event.preventDefault());
    this.#window = { box, isLoaded: box.loadFile(join(dir, "ui/quick.html")).catch(() => {}) };
    this.stayOnTop();
  }

  async #show(box: QuickBox): Promise<void> {
    const window = this.#window;
    if (!window) return;
    await window.isLoaded;
    if (window !== this.#window) return;
    clearTimeout(this.#timer);
    const { place } = this.#choice;
    const { bounds } = this.#game ? screen.getDisplayNearestPoint(this.#game) : screen.getPrimaryDisplay();
    window.box.setBounds(placeOf(bounds, place, SIZE));
    const send = (box: QuickBox | null) => window.box.webContents.send("box", { box, place, stays: STAYS } satisfies QuickMessage);
    send(box);
    if (!this.#options.isHidden) {
      this.stayOnTop();
      window.box.showInactive();
    }
    // What it calculates always ends in something that goes away.
    if (box.kind === "busy") return;
    if (box.kind === "verdict") this.#shownAt = Date.now();
    this.#timer = setTimeout(() => {
      // Empty before it goes, or the next box would begin with this one.
      send(null);
      this.#timer = setTimeout(() => window.box.hide(), FADES);
    }, STAYS);
  }
}
