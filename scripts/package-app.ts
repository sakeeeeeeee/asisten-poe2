// Makes dist/asisten-poe2.zip: the app for the player, to extract and open. The same app stays in
// dist/Asisten PoE2, to open it without extracting.
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { packager } from "@electron/packager";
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
const readme = await readFile(join(ROOT, "packaging/BACA DULU APLIKASI.txt"), "utf8");
await writeFile(join(folder, "BACA DULU.txt"), readme.replace(/\r?\n/g, "\r\n"));

const target = join(DIST, "asisten-poe2.zip");
await zip(target, OUT, [NAME]);
console.log(target);

// Windows refuses to rename a folder with a program that runs, and then nothing in it has changed.
const [current, old] = [join(DIST, NAME), join(DIST, ".lama")];
await rm(old, { recursive: true, force: true });
const isFree = await rename(current, old).then(() => true, (error) => error.code === "ENOENT");
if (isFree) {
  await rename(folder, current);
  await rm(old, { recursive: true, force: true });
} else console.log(`${current} sedang dipakai, jadi isinya masih versi lama. Tutup aplikasinya, lalu jalankan perintah ini lagi.`);
await rm(OUT, { recursive: true, force: true });
