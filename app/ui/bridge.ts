import type { Bridge } from "../main/contract.ts";

declare global {
  interface Window {
    assistant: Bridge;
  }
}

/** The rest of the app, behind the wall of the window. */
export const api = window.assistant;
