// Prepares .dev/ for the tests. Linux builds everything from the pinned sources. Windows takes the
// program of the self-test and a copy of the installed PoB, so it needs no compiler.
import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** The PoB release that made the numbers in tests/fixtures. */
const POB_VERSION = "0.28.1";

if (process.platform === "win32") await setupWindows();
else
  for (const script of ["setup-dev.sh", "make-layout.sh"])
    execFileSync("bash", [join(ROOT, "scripts", script)], { stdio: "inherit" });

async function setupWindows() {
  const installed = join(process.env.APPDATA!, "Path of Building Community (PoE2)");
  const manifest = await readFile(join(installed, "manifest.xml"), "utf8").catch(() => {
    throw new Error(`Path of Building PoE2 is not installed in ${installed}`);
  });
  const version = manifest.match(/<Version\b[^>]* number="([^"]+)"/)?.[1];
  if (version !== POB_VERSION)
    throw new Error(`the tests need PoB ${POB_VERSION}, but ${version} is installed; keep the copy in .dev/pob-installed`);

  await mkdir(join(ROOT, ".dev/bin"), { recursive: true });
  await cp(join(ROOT, "dist/tes-mesin-pob/Tes Mesin PoB.exe"), join(ROOT, ".dev/bin/pobhost.exe"));

  // The passive trees of older versions take 360 MB, and only builds of those versions need them.
  const copy = join(ROOT, ".dev/pob-installed");
  await rm(copy, { recursive: true, force: true });
  await cp(installed, copy, { recursive: true, filter: (path) => !/[\\/]TreeData[\\/]0_\d+$/.test(path) });
  console.log(`PoB ${version} copied to ${copy}`);
}
