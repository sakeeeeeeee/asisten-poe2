// Makes dist/asisten-poe2.zip: the app for the player, to extract and open. The same app stays in
// dist/Asisten PoE2, to open it without extracting.
import { cp, open, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { packager } from "@electron/packager";
import { bundlePob } from "./bundle-pob.ts";
import { zip } from "./zip.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIST = join(ROOT, "dist");
/** Apart from the app that may be open now. */
const OUT = join(DIST, ".baru");
const NAME = "Asisten PoE2";
const { devDependencies } = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8"));

await rm(OUT, { recursive: true, force: true });
await import("./build-app.ts");
const [made] = await packager({
  dir: join(ROOT, "app/dist"),
  out: OUT,
  name: NAME,
  platform: "win32",
  arch: "x64",
  icon: join(ROOT, "packaging/icon.ico"),
  electronVersion: devDependencies.electron,
  // The engine is a program of its own, which cannot start from inside an archive.
  asar: false,
  overwrite: true,
  quiet: true,
});

const folder = join(OUT, NAME);
await rename(made, folder);
await bundlePob(join(ROOT, ".dev/pob-installed"), join(folder, "resources/app/engine/pob"));
// LICENSE in that folder is the one of Electron.
for (const [from, to] of [["packaging/BACA DULU APLIKASI.txt", "BACA DULU.txt"], ["LICENSE", "LISENSI.txt"]]) {
  await writeFile(join(folder, to), (await readFile(join(ROOT, from), "utf8")).replace(/\r?\n/g, "\r\n"));
}

const target = join(DIST, "asisten-poe2.zip");
await zip(target, OUT, [NAME]);
console.log(target);

// Windows refuses to rename a folder with a program that runs, and then nothing in it has changed. It also
// refuses while the folder is open in the file manager; then the files in it can still be replaced.
const [current, old] = [join(DIST, NAME), join(DIST, ".lama")];
await rm(old, { recursive: true, force: true });
const isFree = await rename(current, old).then(() => true, (error) => error.code === "ENOENT");
if (isFree) {
  await rename(folder, current);
  await rm(old, { recursive: true, force: true });
} else if (await isRunning(join(current, `${NAME}.exe`))) {
  console.log(`${current} sedang dipakai, jadi isinya masih versi lama. Tutup aplikasinya, lalu jalankan perintah ini lagi.`);
} else {
  const files = async (dir: string) => (await readdir(dir, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name)));
  const wanted = new Set(await files(folder));
  for (const file of await files(current)) if (!wanted.has(file)) await rm(join(current, file));
  await cp(folder, current, { recursive: true, force: true });
}
await rm(OUT, { recursive: true, force: true });

/** Windows does not let anyone write to the file of a program that runs. */
async function isRunning(program: string): Promise<boolean> {
  const file = await open(program, "r+").catch(() => null);
  await file?.close();
  return file === null;
}
