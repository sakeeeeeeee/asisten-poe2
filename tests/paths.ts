import { fileURLToPath } from "node:url";
import { PobEngine } from "../app/engine/client.ts";

const fromRoot = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

export const POBHOST = fromRoot(process.platform === "win32" ? ".dev/bin/pobhost.exe" : ".dev/bin/pobhost");
export const POB_DIR = fromRoot(".dev/pob-installed");
export const BRIDGE = fromRoot("engine/lua/bridge.lua");
export const fixture = (name: string) => fromRoot(`tests/fixtures/${name}`);

export const startEngine = (pobDir = POB_DIR, script = BRIDGE) => PobEngine.start({ host: POBHOST, pobDir, script });
