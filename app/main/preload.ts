import { contextBridge, ipcRenderer } from "electron";
import { METHODS } from "./contract.ts";

const listen = (channel: string) => (listener: (value: any) => void) => {
  const forward = (_event: unknown, value: unknown) => listener(value);
  ipcRenderer.on(channel, forward);
  return () => void ipcRenderer.off(channel, forward);
};
const ask = (channel: string) => (...args: unknown[]) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld("assistant", {
  ...Object.fromEntries([...METHODS, "hello", "setOnTop", "setQuick", "showQuickPlace", "health", "copyReport", "openLink", "choosePobFolder", "chooseRulesFile", "chooseLogFile", "chooseBuildFile", "copyBuildCode", "saveBuild", "cardPicture", "chooseCardPicture", "copyCard", "saveCard", "showClaudeExtension", "copyQuestion", "openTrade"].map((method) => [method, ask(method)])),
  onView: listen("view"),
  onItem: listen("item"),
  onQuick: listen("quick"),
});
