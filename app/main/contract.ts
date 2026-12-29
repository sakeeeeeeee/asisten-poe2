// What the screens can ask the rest of the app for. Nothing else gets through.
import type { Assistant } from "../assistant.ts";
import type { Health } from "../core/health.ts";
import type { QuickBox, QuickChoice, QuickPlace, QuickView } from "../core/quick.ts";
import type { Answer, ImportAnswer, SaveAnswer, TradeBudget, TradeChoices, View } from "../core/types.ts";

export const METHODS = [
  "rescan", "addCharacter", "previewImport", "dissect", "applyImport", "activate", "removeCharacter", "skillDps", "confirmSkill", "setFocus", "setEnemy", "setLeague",
  "setCount", "check", "glance", "shelve", "discard", "markDone", "undoDone", "setCraftOptions", "setClaudeAccess", "planTrade", "planLevelUp", "outlook", "toughSlots", "passiveTree", "exploreTree", "tryPassive", "rearrange", "forecast", "card", "choosePlan", "edit", "undo", "findPassives", "findGems", "describeBuild",
  "startOptions", "createCharacter", "findPlayers", "setLogbook",
] as const;

export const LINKS = {
  "pob-release": "https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest",
  "poe-site": "https://www.pathofexile.com",
  "claude-download": "https://claude.com/download",
  "trade-guide": "https://maxroll.gg/poe2/resources/trade-in-path-of-exile-2",
  "trade-guide-2": "https://outputlag.com/guides/path-of-exile-2-price-check-trade-site-exiled-exchange-2/",
  "trade-level": "https://www.pathofexile.com/forum/view-thread/3942709",
};

export type LinkName = keyof typeof LINKS | `craft-source:${number}`;

/** The first answer to the page: what to show, and an item that was on the clipboard before it was ready. */
export type Hello = { view: View; item: string | null; /** The window stays above the game. */ isOnTop: boolean; quick: QuickView; version: string };

/** To the box above the game. null: nothing any more. stays: for how long it is there, in milliseconds. */
export type QuickMessage = { box: QuickBox | null; place: QuickPlace; stays: number };

export type Bridge = Pick<Assistant, (typeof METHODS)[number]> & {
  hello(): Promise<Hello>;
  /** Whether the window stays above the others, for example next to the game. */
  setOnTop(isOnTop: boolean): Promise<void>;
  /** Whether the verdict appears above the game after Ctrl+C, and where. */
  setQuick(choice: QuickChoice): Promise<QuickView>;
  /** Shows for a moment where that is. */
  showQuickPlace(): Promise<void>;
  /** What works now, and what does not. */
  health(): Promise<Health>;
  /** Copies what Periksa aplikasi shows, without anything about the player. */
  copyReport(): Promise<void>;
  /** Opens a page in the player's browser: one of LINKS, or the source of a rule for currency, by its number. */
  openLink(name: LinkName): Promise<void>;
  /** Lets the player point out where PoB is. */
  choosePobFolder(): Promise<void>;
  /** Lets the player choose a file with newer rules for currency. */
  chooseRulesFile(): Promise<Answer>;
  /** Lets the player point out the log of the game. false: none was chosen. */
  chooseLogFile(): Promise<boolean>;
  /** Lets the player choose a build file, and reads it like previewImport does. null: none was chosen. */
  chooseBuildFile(): Promise<ImportAnswer | null>;
  /** Copies the character as a code for PoB. */
  copyBuildCode(): Promise<Answer>;
  /** Saves the character where the player chooses: for PoB, for the build planner in the game, or as an item filter. Never over another file. */
  saveBuild(kind: "pob" | "game" | "plan" | "filter"): Promise<SaveAnswer>;
  /** One of the pictures for the card, by its name. */
  cardPicture(name: string): Promise<Uint8Array<ArrayBuffer>>;
  /** Lets the player choose a picture of their own for the card. It is only read. null: none was chosen. */
  chooseCardPicture(): Promise<{ ok: true; bytes: Uint8Array<ArrayBuffer> | null } | { ok: false; message: string }>;
  /** Copies the card, as a PNG. */
  copyCard(png: Uint8Array): Promise<Answer>;
  /** Saves the card where the player chooses. Never over another file. */
  saveCard(png: Uint8Array): Promise<SaveAnswer>;
  /** Shows the extension for the Claude app in the file manager, to drag it from there. */
  showClaudeExtension(): Promise<void>;
  /** Opens the search on the trade site in the player's browser. The page never sees its address. */
  openTrade(choices: TradeChoices, budget: TradeBudget | null): Promise<Answer>;
  /** Copies one of QUESTIONS. */
  copyQuestion(index: number): Promise<void>;
  /** These return a function that removes the listener. */
  onView(listener: (view: View) => void): () => void;
  onItem(listener: (text: string) => void): () => void;
  onQuick(listener: (view: QuickView) => void): () => void;
};
