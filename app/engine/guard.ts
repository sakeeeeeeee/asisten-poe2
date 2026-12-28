// The app comes with a PoB of its own, which nothing else touches. A newer one that the player has installed is
// better: it knows the last patch. But the engine never runs from PoB's own folder. Windows locks the files of a running engine, and
// PoB's updater then waits for ever to replace them. So the app keeps a copy, in a folder with the
// version as its name. Every new version is tried out in its copy first; when it does not work,
// the copy of the version before is used.
import { access, cp, mkdir, readdir, readFile, realpath, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { AppError } from "../core/errors.ts";
import type { BuildInfo, CompareResult } from "../core/types.ts";
import { PobEngine } from "./client.ts";

export type PobChoice = {
  /** The folder for the engine. */
  dir: string;
  version: string;
  /** Set when the installed PoB does not work and an older copy is used. */
  fallback: null | { failedVersion: string };
  /** false: there was no room for a copy, so the engine has to run from PoB's own folder. */
  isCopy: boolean;
  /** The one that came with the app. */
  isBundled: boolean;
};

type Options = {
  installed: string;
  /** The folder with one copy for each version. */
  copiesDir: string;
  host: string;
  script: string;
  /** The example build, and an item for a slot of which there are two. */
  reference: { xml: string; item: string };
  /** Called when this version is new, because copying and trying it takes some seconds. */
  onNew?: () => void;
};

const TIMEOUT = 60_000;

/** At the end of the name of a copy that has not passed yet. */
const NEW = ".baru";

/** The version in PoB's manifest, or null when there is none. */
export async function readPobVersion(dir: string): Promise<string | null> {
  const manifest = await readFile(join(dir, "manifest.xml"), "utf8").catch(() => "");
  return manifest.match(/<Version\b[^>]*\bnumber="([^"]+)"/)?.[1] ?? null;
}

/** Whether version a comes after version b, like 0.28.1 after 0.9.12. */
const isNewer = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true }) > 0;

/** The PoB to calculate with. bundled: the folder of the one that came with the app. It was tried out before it went
 * into the app, so it is used as it is. installed: the folder of the player's own PoB, or null.
 * Throws `pob_failed` when there is none that works. */
export async function chooseEngine({ bundled, installed, ...options }: Omit<Options, "installed"> & { bundled: string | null; installed: string | null }): Promise<PobChoice> {
  const version = bundled && (await readPobVersion(bundled));
  if (!version) {
    if (!installed) throw new AppError("no_pob", "there is no PoB");
    return choosePob({ ...options, installed });
  }
  const own: PobChoice = { dir: bundled, version, fallback: null, isCopy: false, isBundled: true };
  const newer = installed && (await readPobVersion(installed));
  if (!newer || !isNewer(newer, version)) return own;
  const choice = await choosePob({ ...options, installed }).catch(() => null);
  return choice && isNewer(choice.version, version) ? choice : { ...own, fallback: { failedVersion: newer } };
}

/** Finds a copy that works, or makes one. Throws `pob_failed` when PoB does not work and there is no older copy. */
export async function choosePob(options: Options): Promise<PobChoice> {
  const { installed, copiesDir } = options;
  const version = (await readPobVersion(installed)) ?? "?";
  const own = join(copiesDir, version.replace(/[^\w.-]/g, "_"));
  if ((await readPobVersion(own)) === version) return { dir: own, version, fallback: null, isCopy: true, isBundled: false };

  options.onNew?.();
  const candidate = own + NEW;
  const isCopy = await copyPob(installed, candidate).then(() => true, () => false);
  try {
    await tryOut(isCopy ? candidate : installed, options);
  } catch (error) {
    await rm(candidate, REMOVE).catch(() => {});
    const last = await newestCopy(copiesDir);
    if (last) return { ...last, fallback: { failedVersion: version }, isCopy: true, isBundled: false };
    throw new AppError("pob_failed", `PoB ${version} does not work: ${error}`);
  }
  if (!isCopy) {
    await rm(candidate, REMOVE).catch(() => {});
    return { dir: installed, version, fallback: null, isCopy, isBundled: false };
  }
  await rm(own, REMOVE);
  await rename(candidate, own);
  return { dir: own, version, fallback: null, isCopy, isBundled: false };
}

/** Call it when no engine runs from an older copy any more. */
export async function removeOldCopies({ dir, isCopy, isBundled }: PobChoice, copiesDir: string): Promise<void> {
  if (!isCopy && !isBundled) return;
  for (const name of await readdir(copiesDir).catch(() => [])) if (join(copiesDir, name) !== dir) await rm(join(copiesDir, name), REMOVE);
}

/** Adds the passive trees that this build needs and the copy does not have. */
export async function completeTrees(xml: string, installed: string, dir: string): Promise<void> {
  for (const [, tree] of xml.matchAll(/\btreeVersion="(\d+_\d+)"/g)) {
    const [from, to] = [installed, dir].map((folder) => join(folder, "TreeData", tree));
    const has = (path: string) => access(path).then(() => true, () => false);
    if (installed === dir || (await has(to)) || !(await has(from))) continue;
    await cp(from, to + NEW, { recursive: true });
    await rename(to + NEW, to);
  }
}

/** Whether the build has a passive tree that this PoB does not have, which it then cannot open. */
export async function lacksTree(xml: string, dir: string): Promise<boolean> {
  const trees = new Set([...xml.matchAll(/\btreeVersion="(\d+_\d+)"/g)].map(([, tree]) => join(dir, "TreeData", tree)));
  const isThere = await Promise.all([...trees].map((path) => access(path).then(() => true, () => false)));
  return isThere.includes(false);
}

/** Right after an engine has stopped Windows can keep its files for a moment. */
const REMOVE = { recursive: true, force: true, maxRetries: 10, retryDelay: 200 };

/** The passive trees of older versions take 360 MB, and hardly any build needs them; see completeTrees. */
const isOldTree = (path: string) => /[\\/]TreeData[\\/]0_\d+$/.test(path);

async function copyPob(from: string, to: string): Promise<void> {
  await rm(to, REMOVE);
  await mkdir(to, { recursive: true });
  // The real folder: a link would only be copied as a link.
  await cp(await realpath(from), to, { recursive: true, filter: (path) => !isOldTree(path) });
}

async function newestCopy(copiesDir: string): Promise<{ dir: string; version: string } | null> {
  const names = (await readdir(copiesDir).catch(() => [])).filter((name) => !name.endsWith(NEW));
  names.sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  for (const name of names) {
    const dir = join(copiesDir, name);
    const version = await readPobVersion(dir);
    if (version) return { dir, version };
  }
  return null;
}

/** Throws when this PoB cannot do what the app needs. The numbers may differ: new versions change them. */
async function tryOut(pobDir: string, { host, script, reference }: Options): Promise<void> {
  const engine = await PobEngine.start({ host, script, pobDir, timeoutMs: TIMEOUT });
  try {
    const { mainSkill, stats } = await engine.call<BuildInfo>("loadBuild", { xml: reference.xml }, TIMEOUT);
    if (mainSkill !== "Ice Strike" || !(stats.Life > 0) || !(stats.FullDPS > 0))
      throw new Error(`the example build gives ${mainSkill}, ${stats.Life} Life and ${stats.FullDPS} DPS`);
    const { slots } = await engine.call<CompareResult>("compareItem", { text: reference.item }, TIMEOUT);
    if (slots.length !== 2) throw new Error(`the example ring fits ${slots.length} slots`);
  } finally {
    await engine.stop();
  }
}
