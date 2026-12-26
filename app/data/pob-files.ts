// Finds PoB and the builds that the player saved, and notices when a build is saved again.
// Everything here only reads.
import { access, readdir, readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { readPobVersion } from "../engine/guard.ts";
import type { BuildFile, PobStatus } from "../core/types.ts";

const exists = (path: string) => access(path).then(() => true, () => false);

/** Looks in the folder the player chose, then where PoB's installer puts it, then next to the app. */
export async function findPob(options: { chosen: string | null; appData: string; programDir: string }): Promise<PobStatus> {
  const folders = [options.chosen, join(options.appData, "Path of Building Community (PoE2)"), options.programDir];
  let problem: PobStatus = { kind: "missing" };
  for (const dir of folders) {
    if (!dir) continue;
    const status = await checkPob(dir);
    if (status.kind === "ok") return status;
    if (problem.kind === "missing") problem = status;
  }
  return problem;
}

async function checkPob(dir: string): Promise<PobStatus> {
  const has = (name: string) => exists(join(dir, name));
  if (!(await has("Launch.lua"))) return { kind: "missing" };
  if (!(await has("Path of Building-PoE2.exe"))) return { kind: "not-poe2" };
  // Before the check for missing files: PoB fetches the last ones when it is opened the first time.
  if (await has("first.run")) return { kind: "never-opened" };
  const version = await readPobVersion(dir);
  if (!version || !(await has("lua51.dll")) || !(await has("zlib1.dll"))) return { kind: "incomplete" };
  return { kind: "ok", dir, version, isBundled: false };
}

/** All builds that PoB can open, the last saved first, and the names of files that are not builds.
 * pobDir: null when PoB is not installed; there can still be builds from before, or from another computer. */
export async function findBuilds(options: { pobDir: string | null; documents: string }): Promise<{ builds: BuildFile[]; unreadable: string[] }> {
  // An installed PoB keeps its settings and builds in Documents, a portable one in its own folder.
  const userDirs = [join(options.documents, "Path of Building (PoE2)"), ...(options.pobDir ? [options.pobDir] : [])];
  const chosen = await Promise.all(userDirs.map(readBuildPath));
  const folders = [...chosen.filter((dir) => dir !== null), ...userDirs.map((dir) => join(dir, "Builds"))];

  const builds = new Map<string, BuildFile>();
  const unreadable: string[] = [];
  for (const folder of new Set(folders.map((dir) => resolve(dir)))) {
    for (const { path, name } of await listXml(folder)) {
      const key = process.platform === "win32" ? path.toLowerCase() : path;
      if (builds.has(key)) continue;
      const build = await describeBuild(path, name);
      if (build) builds.set(key, build);
      else unreadable.push(name);
    }
  }
  return { builds: [...builds.values()].sort((a, b) => b.savedAt - a.savedAt), unreadable };
}

/** The folder for builds that the player chose in PoB. Settings.xml also holds the login of the
 * player's account, so nothing else of it may leave this function. */
async function readBuildPath(userDir: string): Promise<string | null> {
  const settings = await readFile(join(userDir, "Settings.xml"), "utf8").catch(() => "");
  const path = settings.match(/<Misc\b[^>]*\sbuildPath="([^"]*)"/)?.[1].trim();
  return path ? unescapeXml(path) : null;
}

const unescapeXml = (text: string) =>
  text.replace(/&(lt|gt|quot|apos|amp);/g, (_, name) => ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" })[name as "lt"]);

/** The build files in a folder and in two levels of folders below it. */
async function listXml(dir: string, prefix = "", level = 0): Promise<{ path: string; name: string }[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const found: { path: string; name: string }[] = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (level < 2) found.push(...(await listXml(path, `${prefix}${entry.name}/`, level + 1)));
    } else if (/\.xml$/i.test(entry.name)) {
      found.push({ path, name: prefix + entry.name.slice(0, -4) });
    }
  }
  return found;
}

async function describeBuild(path: string, name: string): Promise<BuildFile | null> {
  try {
    const { xml, savedAt } = await readBuild(path);
    const tag = xml.includes("<PathOfBuilding2") && xml.match(/<Build\s[^>]*>/)?.[0];
    if (!tag) return null;
    const attribute = (key: string) => tag.match(new RegExp(`\\s${key}="([^"]*)"`))?.[1] ?? "";
    const ascendancy = attribute("ascendClassName");
    return {
      path, name, savedAt,
      className: ascendancy && ascendancy !== "None" ? ascendancy : attribute("className"),
      level: Number(attribute("level")) || 1,
    };
  } catch {
    return null;
  }
}

export type BuildText = {
  xml: string;
  savedAt: number;
  /** Changes when the file does. */
  signature: string;
};

export async function readBuild(path: string): Promise<BuildText> {
  const { mtimeMs, size } = await stat(path);
  return { xml: await readFile(path, "utf8"), savedAt: Math.round(mtimeMs), signature: `${mtimeMs}:${size}` };
}

const isComplete = (xml: string) => xml.trimEnd().endsWith("</PathOfBuilding2>");

/** How often a file that is locked or not complete is read again before it is reported as it is. */
const MAX_TRIES = 5;

/**
 * Reports every new version of a build file once, when PoB has finished writing it, and when the
 * file is gone or stays locked. `signature` is of the version that the caller already has.
 * Asks for the time of the file again and again, because the notifications of Windows are not
 * reliable for folders in OneDrive. Returns a function that stops it.
 */
export function watchBuild(
  path: string,
  signature: string,
  { onChange, onMissing }: { onChange: (build: BuildText) => void; onMissing: () => void },
  { intervalMs = 1000, stableMs = 500 } = {},
): () => void {
  const MISSING = "missing";
  let known = signature;
  let candidate = "";
  let since = 0;
  let tries = 0;
  let isStopped = false;
  let timer: NodeJS.Timeout;

  const check = async () => {
    const now = await stat(path).then(({ mtimeMs, size }) => `${mtimeMs}:${size}`, () => MISSING);
    if (now === known) {
      candidate = "";
    } else if (now !== candidate) {
      candidate = now;
      since = Date.now();
      tries = 0;
    } else if (Date.now() - since >= stableMs) {
      const build = now === MISSING ? null : await readBuild(path).catch(() => null);
      if (isStopped) return;
      if (now !== MISSING && !(build && isComplete(build.xml)) && ++tries < MAX_TRIES) {
        since = Date.now();
      } else {
        known = build?.signature ?? now;
        candidate = "";
        if (build) onChange(build);
        else onMissing();
      }
    }
  };
  const loop = async () => {
    await check();
    if (!isStopped) timer = setTimeout(loop, intervalMs);
  };
  void loop();
  return () => {
    isStopped = true;
    clearTimeout(timer);
  };
}
