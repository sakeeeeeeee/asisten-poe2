// What the screens can ask the rest of the app for. Nothing else gets through.
import type { Assistant } from "../assistant.ts";
import type { Answer, View } from "../core/types.ts";

export const METHODS = [
  "rescan", "addCharacter", "addFromCode", "activate", "removeCharacter", "skillDps", "confirmSkill", "setFocus", "setLeague",
  "setResources", "check", "shelve", "discard", "markDone", "undoDone", "setCraftOptions", "setClaudeAccess",
] as const;

export const LINKS = {
  "pob-release": "https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest",
  "poe-site": "https://www.pathofexile.com",
  "claude-download": "https://claude.com/download",
};

export type LinkName = keyof typeof LINKS | `craft-source:${number}`;

/** The first answer to the page: what to show, and an item that was on the clipboard before it was ready. */
export type Hello = { view: View; item: string | null };

export type Bridge = Pick<Assistant, (typeof METHODS)[number]> & {
  hello(): Promise<Hello>;
  /** Opens a page in the player's browser: one of LINKS, or the source of a rule for currency, by its number. */
  openLink(name: LinkName): Promise<void>;
  /** Lets the player point out where PoB is. */
  choosePobFolder(): Promise<void>;
  /** Lets the player choose a file with newer rules for currency. */
  chooseRulesFile(): Promise<Answer>;
  /** Shows the extension for the Claude app in the file manager, to drag it from there. */
  showClaudeExtension(): Promise<void>;
  /** Copies one of QUESTIONS. */
  copyQuestion(index: number): Promise<void>;
  /** Both return a function that removes the listener. */
  onView(listener: (view: View) => void): () => void;
  onItem(listener: (text: string) => void): () => void;
};
