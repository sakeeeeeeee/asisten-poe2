// Runs before the tests, so that they never use an old engine or stop halfway without one.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

if (process.platform === "win32") {
  for (const path of [".dev/bin/pobhost.exe", ".dev/pob-installed/Launch.lua"])
    if (!existsSync(join(ROOT, path))) {
      console.error(`Run 'npm run setup' first: ${path} is missing`);
      process.exit(1);
    }
} else {
  execFileSync("bash", [join(ROOT, "scripts/build-host.sh")], { stdio: "inherit" });
}
