// Puts the whole app in app/dist: the bundled program, the screens, and the engine next to it.
// Electron can start that folder, and the zip for the player contains the same files.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, type Metafile } from "esbuild";
import { TOOLS } from "../app/claude/tools.ts";
import { zip } from "./zip.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIST = join(ROOT, "app/dist");

/** The typefaces of the screens, in the weights that styles.css and the card use. */
const FONTS = [
  { family: "Alegreya SC", from: "alegreya-sc", weights: [800] },
  { family: "Barlow", from: "barlow", weights: [400, 500, 600, 700, 800] },
  { family: "Barlow Condensed", from: "barlow-condensed", weights: [500, 600, 700, 800] },
];

await rm(DIST, { recursive: true, force: true });
await mkdir(join(DIST, "ui"), { recursive: true });

const common = { bundle: true, absWorkingDir: ROOT, logLevel: "warning", legalComments: "none", metafile: true } as const;
const bundles = await Promise.all([
  build({ ...common, entryPoints: ["app/main/main.ts"], outfile: join(DIST, "main.js"), platform: "node", format: "esm", external: ["electron"] }),
  // The sandbox of Electron only runs CommonJS here.
  build({ ...common, entryPoints: ["app/main/preload.ts"], outfile: join(DIST, "preload.cjs"), platform: "node", format: "cjs", external: ["electron"] }),
  build({ ...common, entryPoints: ["app/main/quick-preload.ts"], outfile: join(DIST, "quick-preload.cjs"), platform: "node", format: "cjs", external: ["electron"] }),
  build({ ...common, entryPoints: ["app/ui/quick.tsx"], outfile: join(DIST, "ui/quick.js"), platform: "browser", format: "esm", jsx: "automatic", jsxImportSource: "preact", minify: true }),
  build({
    ...common, entryPoints: ["app/ui/app.tsx"], outfile: join(DIST, "ui/app.js"), platform: "browser", format: "esm",
    jsx: "automatic", jsxImportSource: "preact", minify: true,
    // The pictures of the opening are read as numbers: WebGL does not take a picture from a file.
    loader: { ".webp": "binary" },
  }),
]);

const { version } = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8"));

// The extension for the Claude app: a zip with one program, which runs on the Node of that app.
const EXTENSION = join(DIST, "claude/extension");
const extension = await build({
  ...common, entryPoints: ["app/claude/bridge.ts"], outfile: join(EXTENSION, "server/index.mjs"), platform: "node", target: "node20", format: "esm",
  define: { VERSION: JSON.stringify(version) },
});
const manifest = JSON.parse(await readFile(join(ROOT, "app/claude/manifest.json"), "utf8"));
await writeFile(join(EXTENSION, "manifest.json"), JSON.stringify({ ...manifest, version, tools: TOOLS.map(({ name, title }) => ({ name, description: title })) }, null, 2));
await writeFile(join(EXTENSION, "LICENSES.txt"), await readLicenses([extension.metafile]));
await writeFile(join(DIST, "LICENSES.txt"), await readLicenses(bundles.map(({ metafile }) => metafile), FONTS.map(({ from }) => `@fontsource/${from}`)));
if (process.platform === "win32") await zip(join(DIST, "claude/asisten-poe2.mcpb"), EXTENSION, ["manifest.json", "server", "LICENSES.txt"]);
await rm(EXTENSION, { recursive: true, force: true });

/** The licenses of the packages that are in these bundles: they have to go along. */
async function readLicenses(metafiles: Metafile[], others: string[] = []): Promise<string> {
  const names = new Set(others.concat(metafiles.flatMap(({ inputs }) => Object.keys(inputs)).flatMap((path) => /^.*node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(path)?.[1] ?? [])));
  const texts = [...names].sort().map(async (name) => `==== ${name} ====\n\n${await readFile(join(ROOT, "node_modules", name, "LICENSE"), "utf8")}`);
  return (await Promise.all(texts)).join("\n\n");
}

/** The typefaces go along as files, because the window has no internet. */
async function copyFonts(): Promise<void> {
  await mkdir(join(DIST, "ui/fonts"), { recursive: true });
  const rules = await Promise.all(FONTS.flatMap(({ family, from, weights }) => weights.flatMap((weight) => ["latin-ext", "latin"].map(async (subset) => {
    const folder = join(ROOT, "node_modules/@fontsource", from);
    const file = `${from}-${subset}-${weight}-normal.woff2`;
    await cp(join(folder, "files", file), join(DIST, "ui/fonts", file));
    // The package says for which letters each file is.
    const range = new RegExp(`${file.replaceAll(".", "\\.")}[^}]*unicode-range: ([^;}]+)`).exec(await readFile(join(folder, `${weight}.css`), "utf8"))![1];
    return `@font-face { font-family: "${family}"; font-weight: ${weight}; font-display: block; src: url(fonts/${file}) format("woff2"); unicode-range: ${range}; }`;
  }))));
  await writeFile(join(DIST, "ui/fonts.css"), rules.join("\n"));
}
await copyFonts();

await writeFile(join(DIST, "package.json"), JSON.stringify({ name: "asisten-poe2", productName: "Asisten PoE2", version, type: "module", main: "main.js" }));

const host = process.platform === "win32" ? "pobhost.exe" : "pobhost";
for (const [from, to] of [
  ["app/ui/index.html", "ui/index.html"],
  ["app/ui/quick.html", "ui/quick.html"],
  ["app/ui/styles.css", "ui/styles.css"],
  ["app/ui/assets/label.webp", "ui/assets/label.webp"],
  ["app/ui/assets/tombol.webp", "ui/assets/tombol.webp"],
  ["app/ui/assets/kartu", "ui/assets/kartu"],
  ["packaging/icon.ico", "icon.ico"],
  [`.dev/bin/${host}`, `engine/${host}`],
  ["engine/lua", "engine/lua"],
  ["engine/vendor", "engine/vendor"],
  ["tests/fixtures/reference.xml", "engine/reference.xml"],
  ["tests/fixtures/reference.json", "engine/reference.json"],
])
  await cp(join(ROOT, from), join(DIST, to), { recursive: true });
