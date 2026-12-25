// PoB updates itself, and a new version can break the engine. So every version is tried once with
// the example build. The last version that passed is kept as a copy, for when the next one fails.
import { cp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { AppError } from "../core/errors.ts";
import type { BuildInfo, CompareResult } from "../core/types.ts";
import { PobEngine } from "./client.ts";

export type PobChoice = {
  dir: string;
  version: string;
  /** Set when the installed PoB does not work and the copy is used. */
  fallback: null | { failedVersion: string };
};

type Options = {
  installed: string;
  backupDir: string;
  host: string;
  script: string;
  /** The example build, and an item for a slot of which there are two. */
  reference: { xml: string; item: string };
};

const TIMEOUT = 60_000;

/** The version in PoB's manifest, or null when there is none. */
export async function readPobVersion(dir: string): Promise<string | null> {
  const manifest = await readFile(join(dir, "manifest.xml"), "utf8").catch(() => "");
  return manifest.match(/<Version\b[^>]*\bnumber="([^"]+)"/)?.[1] ?? null;
}

export async function choosePob(options: Options): Promise<PobChoice> {
  const { installed, backupDir } = options;
  const passedFile = join(dirname(backupDir), "pob-lulus.json");
  const version = (await readPobVersion(installed)) ?? "?";
  const passed = await readFile(passedFile, "utf8").then((text) => JSON.parse(text).version, () => null);
  const backupVersion = await readPobVersion(backupDir);
  if (passed === version && backupVersion === version) return { dir: installed, version, fallback: null };

  try {
    await tryOut(installed, options);
  } catch (error) {
    if (backupVersion && passed === backupVersion)
      return { dir: backupDir, version: backupVersion, fallback: { failedVersion: version } };
    throw new AppError("pob_failed", `PoB ${version} does not work: ${error}`);
  }
  // Without room for the copy the app still works, only without a safety net.
  await keepCopy(installed, backupDir)
    .then(() => writeFile(passedFile, JSON.stringify({ version })))
    .catch(() => {});
  return { dir: installed, version, fallback: null };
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

/** Passive trees of older versions take 360 MB, and only builds of those versions need them. */
const isOldTree = (path: string) => /[\\/]TreeData[\\/]0_\d+$/.test(path);

async function keepCopy(from: string, to: string): Promise<void> {
  const unfinished = `${to}.baru`;
  await rm(unfinished, { recursive: true, force: true });
  await mkdir(dirname(to), { recursive: true });
  await cp(from, unfinished, { recursive: true, filter: (path) => !isOldTree(path) });
  await rm(to, { recursive: true, force: true, maxRetries: 5 });
  await rename(unfinished, to);
}
