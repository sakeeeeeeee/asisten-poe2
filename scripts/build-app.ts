// Puts the whole app in app/dist: the bundled program, the screens, and the engine next to it.
// Electron can start that folder, and the zip for the player contains the same files.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIST = join(ROOT, "app/dist");

await rm(DIST, { recursive: true, force: true });
await mkdir(join(DIST, "ui"), { recursive: true });

const common = { bundle: true, absWorkingDir: ROOT, logLevel: "warning", legalComments: "none" } as const;
await Promise.all([
  build({ ...common, entryPoints: ["app/main/main.ts"], outfile: join(DIST, "main.js"), platform: "node", format: "esm", external: ["electron"] }),
  // The sandbox of Electron only runs CommonJS here.
  build({ ...common, entryPoints: ["app/main/preload.ts"], outfile: join(DIST, "preload.cjs"), platform: "node", format: "cjs", external: ["electron"] }),
  build({
    ...common, entryPoints: ["app/ui/app.tsx"], outfile: join(DIST, "ui/app.js"), platform: "browser", format: "esm",
    jsx: "automatic", jsxImportSource: "preact", minify: true,
  }),
]);

const { version } = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8"));
await writeFile(join(DIST, "package.json"), JSON.stringify({ name: "asisten-poe2", productName: "Asisten PoE2", version, type: "module", main: "main.js" }));

const host = process.platform === "win32" ? "pobhost.exe" : "pobhost";
for (const [from, to] of [
  ["app/ui/index.html", "ui/index.html"],
  ["app/ui/styles.css", "ui/styles.css"],
  [`.dev/bin/${host}`, `engine/${host}`],
  ["engine/lua", "engine/lua"],
  ["engine/vendor", "engine/vendor"],
  ["tests/fixtures/reference.xml", "engine/reference.xml"],
  ["tests/fixtures/reference.json", "engine/reference.json"],
])
  await cp(join(ROOT, from), join(DIST, to), { recursive: true });
