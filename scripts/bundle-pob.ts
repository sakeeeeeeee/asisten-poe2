// Copies what the engine needs of PoB, for the package of the player: without the pictures, the programs and the
// passive trees of old versions that is a third of it. PoB's license goes along.
import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { extname, join } from "node:path";

const FOLDERS = ["Classes", "Data", "Modules", "lua"];
const FILES = ["manifest.xml", "LICENSE.md", "lua51.dll", "lua-utf8.dll", "zlib1.dll"];
/** legion: the jewels that change the passives around them. */
const TREES = /^(1_\d+|legion)$/;
const PICTURES = new Set([".png", ".zst", ".webp", ".jpg"]);
const isNeeded = (path: string) => !PICTURES.has(extname(path)) && !path.endsWith("tree.json");

export async function bundlePob(from: string, to: string): Promise<void> {
  await rm(to, { recursive: true, force: true });
  await mkdir(join(to, "TreeData"), { recursive: true });
  const scripts = (await readdir(from)).filter((name) => name.endsWith(".lua"));
  const trees = (await readdir(join(from, "TreeData"))).filter((name) => TREES.test(name)).map((name) => join("TreeData", name));
  for (const name of [...FOLDERS, ...FILES, ...scripts, ...trees]) await cp(join(from, name), join(to, name), { recursive: true, filter: isNeeded });
}
