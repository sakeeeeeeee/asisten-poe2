import { contextBridge, ipcRenderer } from "electron";
import type { QuickMessage } from "./contract.ts";

// The box above the game only shows what it is given, and can ask for nothing.
contextBridge.exposeInMainWorld("quick", {
  onBox: (listener: (message: QuickMessage) => void) => void ipcRenderer.on("box", (_event, message: QuickMessage) => listener(message)),
});
