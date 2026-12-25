import { execFileSync } from "node:child_process";
import { rename, rm } from "node:fs/promises";
import { join } from "node:path";

/** Zips these files and folders inside `dir`. */
export async function zip(target: string, dir: string, names: string[]): Promise<void> {
  // The tar of Windows itself makes zips, for files that are called so. Git's tar, which can come first in the path, does not.
  const made = `${target}.zip`;
  await rm(made, { force: true });
  execFileSync(join(process.env.SystemRoot!, "System32", "tar.exe"), ["-a", "-c", "-f", made, "-C", dir, ...names]);
  await rm(target, { force: true });
  await rename(made, target);
}
