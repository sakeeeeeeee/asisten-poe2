import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { accessSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { deflateSync, gunzipSync, gzipSync, inflateSync } from "node:zlib";
import { POB_DIR } from "./engine-client.ts";
import { reference } from "./fixtures/builds.ts";

// The Windows package, run under Wine the way the player runs it: unpacked in Downloads, started
// without arguments, in the account of a user whose name has an accent and a space.

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const ZIP = join(ROOT, "dist/tes-mesin-pob.zip");
const PROGRAM = "Tes Mesin PoB.exe";
const USER = "José Pérez";
const POB_FOLDER = "Path of Building Community (PoE2)";
const APPDATA_POB = `AppData/Roaming/${POB_FOLDER}`;
const PACKAGE = "Downloads/tes-mesin-pob";

const EXPLORER = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer";

/** The end of the question for the PoB folder. */
const TANYA = "langsung tekan Enter.\n";
const TUTUP = "Tekan Enter untuk menutup jendela ini.";
const KIRIM = /\nKirim laporan itu\.\n\nTekan Enter untuk menutup jendela ini\.\n$/;
const ULANGI = /\nIkuti Catatan di atas, lalu jalankan tes ini lagi\.\n\nTekan Enter untuk menutup jendela ini\.\n$/;

/** For one run of the program, in milliseconds. */
const TIME_LIMIT = 120_000;

const tools = ["wine", "wineserver", "zip", "unzip", "script"];
const missing = tools.filter((tool) => !isInstalled(tool));
const skip = missing.length > 0 && `butuh ${tools.join(", ")}; tidak ada: ${missing.join(", ")}`;

function isInstalled(tool: string): boolean {
  return (process.env.PATH ?? "").split(delimiter).some((dir) => {
    try {
      accessSync(join(dir, tool));
      return true;
    } catch {
      return false;
    }
  });
}

/** Without TMPDIR, because Ubuntu's wineserver 9.0 crashes on it. */
const wineEnv = (prefix: string): NodeJS.ProcessEnv => ({
  PATH: process.env.PATH,
  HOME: join(prefix, "home"),
  USER,
  LC_ALL: "C.UTF-8",
  WINEPREFIX: prefix,
  WINEDEBUG: "-all",
});

type Options = {
  args?: string[];
  /** What is installed as PoB in the usual place. By default the real one. */
  pob?: string | null;
  /** Build files, by name, and the folder they are in, which counts from drive C. */
  builds?: Record<string, string>;
  buildDir?: string;
  /** Extra files, by path from the user's folder. */
  files?: Record<string, string | Buffer>;
  /** Changes the Wine prefix before the program starts. `home` is the user's folder. */
  prepare?: (prefix: string, home: string) => Promise<void>;
  /** The folder the program is started in, from the user's folder. By default its own. */
  cwd?: string;
  /** What the player types, each time after this text has appeared. */
  answers?: [prompt: string, text: string][];
  /** Whether the window has to stay open until the player presses Enter. */
  waits?: boolean;
  /** Runs the program in a terminal, so that it reads and writes a real Windows console. */
  terminal?: boolean;
  /** PoB may print to stderr, which it does outside the self-test. */
  logs?: boolean;
};

type Result = { exitCode: number | null; report: string; console: string; home: string };

let root: string;
let unpacked: string;
let template: string;

/** Runs a program of the package in its own copy of Windows, and waits until it ends. */
async function runInWine(program: string, options: Options = {}): Promise<Result> {
  const prefix = await mkdtemp(join(root, "wine-"));
  const home = join(prefix, "drive_c/users", USER);
  try {
    // The system files are the same for all, so hard links will do.
    run("cp", ["-a", ...["dosdevices", "system.reg", "user.reg", "userdef.reg", ".update-timestamp"].map((name) => join(template, name)), prefix]);
    await mkdir(join(prefix, "drive_c"));
    run("cp", ["-al", join(template, "drive_c/windows"), join(prefix, "drive_c")]);
    run("cp", ["-a", join(template, "drive_c/users"), join(prefix, "drive_c")]);
    await cp(unpacked, join(home, PACKAGE), { recursive: true });

    if (options.pob !== null) await symlink(options.pob ?? POB_DIR, join(home, APPDATA_POB));
    const buildDir = join(prefix, "drive_c", options.buildDir ?? `users/${USER}/Documents/Path of Building (PoE2)/Builds`);
    for (const [name, xml] of Object.entries(options.builds ?? {})) await write(join(buildDir, name), xml);
    for (const [path, data] of Object.entries(options.files ?? {})) await write(join(home, path), data);
    const reportPath = join(home, PACKAGE, "hasil-tes.txt");
    await write(reportPath, "HASIL: LULUS\ndari tes kemarin\n");
    await options.prepare?.(prefix, home);

    const command = [join(home, PACKAGE, program), ...(options.args ?? [])];
    const { exitCode, output } = await play(command, join(home, options.cwd ?? PACKAGE), wineEnv(prefix), options);
    const report = await readFile(reportPath, "utf8");
    return { exitCode, report: report.replaceAll("\r\n", "\n"), console: output, home };
  } finally {
    // Only ends what runs in this prefix.
    spawnSync("wineserver", ["-k"], { env: wineEnv(prefix) });
    spawnSync("wineserver", ["-w"], { env: wineEnv(prefix) });
    await rm(prefix, { recursive: true });
  }
}

/** Starts the program and answers like the player does. */
async function play(command: string[], cwd: string, env: NodeJS.ProcessEnv, options: Options) {
  const child = options.terminal
    ? spawn("script", ["-qefc", ["wine", ...command].map((part) => `'${part}'`).join(" "), "/dev/null"], { cwd, env })
    : spawn("wine", command, { cwd, env });
  const answers = [...(options.answers ?? [])];
  const waits = options.waits ?? true;
  if (waits) answers.push([TUTUP, options.terminal ? "\r" : "\n"]);

  let raw = "";
  let output = "";
  let seen = 0;
  let typing = 0;
  let endedEarly = false;
  child.stdin.on("error", () => {}); // The program may stop without reading.
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
    raw += chunk;
    output = options.terminal ? readTerminal(raw) : raw.replaceAll("\r\n", "\n");
    while (answers.length > 0 && output.includes(answers[0][0], seen)) {
      const [prompt, text] = answers.shift()!;
      seen = output.indexOf(prompt, seen) + prompt.length;
      // It must really wait, so the answer comes a little later.
      typing++;
      setTimeout(() => {
        typing--;
        child.stdin.write(text);
      }, 300);
    }
  });
  let errors = "";
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => (errors += chunk));
  const limit = setTimeout(() => {
    output += "\n(stopped by the test, because it took too long)";
    spawnSync("wineserver", ["-k"], { env });
  }, TIME_LIMIT);
  const exitCode = await new Promise<number | null>((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", () => (endedEarly = typing > 0));
    child.on("close", resolve);
  });
  clearTimeout(limit);
  child.stdin.destroy();
  if (!options.logs) assert.equal(errors, "");
  assert.ok(!endedEarly, `the window closed by itself:\n${output}`);
  assert.deepEqual(answers, [], `the program did not ask for this:\n${output}`);
  if (!waits) assert.ok(!output.includes(TUTUP), output);
  return { exitCode, output };
}

/** The text that Wine draws in a terminal. It skips over spaces instead of writing them. */
const readTerminal = (raw: string) =>
  raw
    .replace(/\x1b\[(\d*)C/g, (_, count) => " ".repeat(Number(count || 1)))
    .replace(/\x1b\[[?\d;]*[A-Za-z]/g, "")
    .replace(/\r+\n/g, "\n");

async function write(path: string, data: string | Buffer) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}

function run(command: string, args: string[], options: { env?: NodeJS.ProcessEnv; cwd?: string } = {}): string {
  const result = spawnSync(command, args, { encoding: "utf8", maxBuffer: 1 << 26, ...options });
  assert.equal(result.status, 0, `${command}: ${result.error?.message ?? result.stdout + result.stderr}`);
  return result.stdout;
}

/** How a file of this computer is called in Wine. */
const windowsPath = (path: string) => `Z:${path.replaceAll("/", "\\")}`;
const fixture = (name: string) => windowsPath(fileURLToPath(new URL(`fixtures/${name}`, import.meta.url)));

/** Changes the registry of a prefix. */
function registry(prefix: string, key: string, name: string, value: string) {
  run("wine", ["reg", "add", key, "/v", name, "/d", value, "/f"], { env: wineEnv(prefix) });
}

/** The files of a folder that counts as PoB, but was never opened. The test then stops within a moment. */
async function pobBaru(folder: string): Promise<Record<string, string | Buffer>> {
  const lua: [string, Buffer][] = [];
  for (const name of ["lua51.dll", "vcruntime140.dll"]) lua.push([`${folder}/${name}`, await readFile(join(POB_DIR, name))]);
  return { ...Object.fromEntries(lua), [`${folder}/Launch.lua`]: 'error("Launch.lua dijalankan")', [`${folder}/first.run`]: "" };
}

/** SHA-256 of every relative path and the contents of every file. */
async function hashTree(dir: string): Promise<string> {
  const hash = createHash("sha256");
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const paths = entries.map((entry) => ({ path: join(entry.parentPath, entry.name), isFile: entry.isFile() }));
  for (const { path, isFile } of paths.sort((a, b) => (a.path < b.path ? -1 : 1))) {
    hash.update(`${path.slice(dir.length)}\0`);
    if (isFile) hash.update(createHash("sha256").update(await readFile(path)).digest());
  }
  return hash.digest("hex");
}

describe("paket Windows", { skip, concurrency: 2 }, () => {
  before(async () => {
    root = await mkdtemp(join(tmpdir(), "windows-"));
    // Always built from the files as they are now, so the tests never see an old zip.
    run(join(ROOT, "scripts/build-windows.sh"), []);
    unpacked = join(root, "paket");
    run("unzip", ["-q", ZIP, "-d", unpacked]);

    template = join(root, "template");
    await mkdir(template);
    run("wine", ["wineboot", "--init"], { env: wineEnv(template) });
    run("wineserver", ["-w"], { env: wineEnv(template) });
    // Wine links the user's folders to the ones in the Linux home folder, when those exist.
    await mkdir(join(template, "drive_c/users", USER, "Documents"), { recursive: true });
  });
  after(() => root && rm(root, { recursive: true }));

  test("zip berisi yang dibutuhkan saja", async () => {
    const names = run("unzip", ["-Z1", ZIP]).trimEnd().split("\n").sort();
    assert.deepEqual(names, [
      "BACA DULU.txt",
      PROGRAM,
      "engine/lua/api.lua",
      "engine/lua/selftest.lua",
      "engine/lua/stubs.lua",
      "engine/vendor/LICENSE.md",
      "engine/vendor/_SimpleGraphic.def.lua",
      "reference.json",
      "reference.xml",
    ]);

    const readme = await readFile(join(unpacked, "BACA DULU.txt"), "latin1");
    assert.doesNotMatch(readme, /[^\r]\n|\r[^\n]/, "Notepad needs Windows line endings");
    assert.doesNotMatch(readme, /[^\r\n -~]/, "plain ASCII looks the same in every encoding");

    // What Windows shows about the program.
    const program = await readFile(join(unpacked, PROGRAM));
    const property = (name: string) => program.toString("utf16le").match(new RegExp(`${name}\\0+([^\\0]+)\\0`))?.[1];
    assert.deepEqual(["FileDescription", "ProductName", "FileVersion", "ProductVersion", "CompanyName"].map(property), [
      "Tes Mesin PoB", "Tes Mesin PoB", "0.1.0", "0.1.0", undefined,
    ]);
    const manifest = program.toString("latin1").match(/<assemblyIdentity[^>]*>/)?.[0];
    assert.equal(manifest?.match(/ version="([^"]*)"/)?.[1], "0.1.0.0");
  });

  test("paket Windows lulus di Wine", async () => {
    const hash = await hashTree(POB_DIR);
    const r = await runInWine("Tes Mesin PoB.exe", { builds: { "Monk ku.xml": reference } });
    assert.equal(r.exitCode, 0);
    assert.match(r.report, /^HASIL: LULUS$/m);
    assert.match(r.report, /Monk ku: cocok/);

    // The same numbers as on Linux, from PoB's own lua51.dll.
    assert.match(r.report, /^Build contoh: cocok, 114 angka dibandingkan$/m);
    assert.match(r.report, /^ {2}Hasil ring cocok, 26 angka dibandingkan$/m);
    assert.match(r.report, /^Sistem: Windows 10\.0 build \d{5} x64, LuaJIT 2\.1\.\d+$/m);
    assert.match(r.report, /^Folder PoB: ~\\AppData\\Roaming\/Path of Building Community \(PoE2\)$/m);
    assert.doesNotMatch(r.report, /José|kemarin|Catatan/);

    assert.match(r.console, /Mencocokkan karakter 1 dari 1: Monk ku/);
    assert.match(r.console, /di folder: C:\\users\\José Pérez\\Downloads\\tes-mesin-pob\n/);
    assert.match(r.console, KIRIM);
    assert.equal(await hashTree(POB_DIR), hash, "the PoB folder has changed");
  });

  test("folder Documents yang dipindah ke OneDrive tetap ditemukan", async () => {
    const documents = `C:\\users\\${USER}\\OneDrive\\Dokumen`;
    const r = await runInWine(PROGRAM, {
      buildDir: `users/${USER}/OneDrive/Dokumen/Path of Building (PoE2)/Builds`,
      builds: { "Monk é.xml": reference },
      prepare: async (prefix) => registry(prefix, `${EXPLORER}\\User Shell Folders`, "Personal", documents),
    });
    assert.equal(r.exitCode, 0);
    assert.match(r.report, /^Monk é: cocok/m);
    assert.match(r.report, /^Folder build: ~\\OneDrive\\Dokumen\/Path of Building \(PoE2\)\/Builds \(1 file\)$/m);
  });

  test("tanpa build tersimpan hasilnya BELUM LENGKAP", async () => {
    // Started from a command line, so the window stays open anyway.
    const r = await runInWine(PROGRAM, { args: ["--selftest"], waits: false });
    assert.equal(r.exitCode, 4);
    assert.ok(r.report.startsWith("HASIL: BELUM LENGKAP\n"), r.report);
    assert.match(r.report, /^- Belum ada karakter tersimpan di PoB\. Impor karaktermu/m);
    assert.match(r.console, /\nIkuti Catatan di atas, lalu jalankan tes ini lagi\.\n$/);
  });

  test("Inflate dan Deflate memakai zlib1.dll dari PoB", async () => {
    const text = "Path of Building ".repeat(20_000);
    const data = [deflateSync(text), gzipSync(text)].map((data) => data.toString("base64"));
    const r = await runInWine(PROGRAM, { args: [windowsPath(POB_DIR), fixture("zlib-probe.lua"), ...data], waits: false, logs: true });
    assert.equal(r.exitCode, 0);
    const probe = JSON.parse(r.console);
    assert.ok(probe.inflatedZlib === text && probe.inflatedGzip === text);
    assert.ok(inflateSync(Buffer.from(probe.deflated, "base64")).toString() === text);
    assert.ok(gunzipSync(Buffer.from(probe.gzipped, "base64")).toString() === text);
    assert.equal(probe.inflatedTruncated, null);
  });

  // The rest does not start PoB.

  test("folder PoB dan skrip sebagai argumen tetap jalan", async () => {
    const r = await runInWine(PROGRAM, {
      args: [windowsPath(POB_DIR), fixture("host-probe.lua"), `C:\\users\\${USER}\\Isi`, "argumen kedua"],
      files: { "Isi/Monk é.xml": "", "Isi/Sub é/a.txt": "" },
      waits: false,
    });
    assert.equal(r.exitCode, 0);
    const { entries, scriptDir, ...rest } = JSON.parse(r.console);
    assert.deepEqual(rest, {
      pobDir: windowsPath(POB_DIR),
      startDir: `C:\\users\\${USER}\\Downloads\\tes-mesin-pob`,
      documents: `C:\\users\\${USER}\\Documents`,
      appdata: `C:\\users\\${USER}\\AppData\\Roaming`,
      home: `C:\\users\\${USER}`,
      clockRuns: true,
      missing: "string",
      extra: "argumen kedua",
      inPobFolder: true,
    });
    assert.deepEqual(
      entries.sort((a: { name: string }, b: { name: string }) => (a.name < b.name ? -1 : 1)),
      [{ name: "Monk é.xml", isDir: false }, { name: "Sub é", isDir: true }],
    );
  });

  test("lua51.dll tidak ada", async () => {
    const files = await pobBaru(APPDATA_POB);
    delete files[`${APPDATA_POB}/lua51.dll`];
    const r = await runInWine(PROGRAM, { pob: null, files });
    assert.equal(r.exitCode, 2);
    assert.match(r.report, /^File lua51\.dll tidak ada di folder Path of Building \(PoE2\)\.$/m);
    assert.match(r.report, /^Folder PoB: ~\\AppData\\Roaming/m);
    assert.match(r.report, /^Sistem: Windows 10\.0 build \d{5}$/m);
    assert.match(r.console, ULANGI);
  });

  test("lua51.dll rusak", async () => {
    const files = await pobBaru(APPDATA_POB);
    const lua = files[`${APPDATA_POB}/lua51.dll`] as Buffer;
    for (const broken of [Buffer.from("bukan DLL"), lua.subarray(0, lua.length / 2)]) {
      const r = await runInWine(PROGRAM, { pob: null, files: { ...files, [`${APPDATA_POB}/lua51.dll`]: broken } });
      assert.equal(r.exitCode, 2, r.console);
      assert.ok(r.report.startsWith("HASIL: GAGAL\n\nMesin Path of Building tidak bisa dimuat.\n"), r.report);
      assert.match(r.report, /^cannot load lua51\.dll from the PoB folder \(Windows error \d+\)$/m);
      assert.match(r.console, /\nIkuti Catatan di atas\. Kalau Path of Building \(PoE2\) sendiri normal, kirim laporan itu\.\n\nTekan Enter/);
    }
  });

  test("zlib1.dll hanya diambil dari folder PoB", async () => {
    // Wine has a zlib1.dll among the system files, as some laptops do. Windows looks there first.
    const { [`${APPDATA_POB}/first.run`]: _, ...files } = await pobBaru(APPDATA_POB);
    const r = await runInWine(PROGRAM, { pob: null, files });
    assert.equal(r.exitCode, 2, r.console);
    assert.match(r.report, /^Path of Building: tidak bisa dinyalakan$/m);
    assert.match(r.report, /Path of Building Community \(PoE2\)\\zlib1\.dll/);
    assert.doesNotMatch(r.report, /Launch\.lua dijalankan/);
  });

  test("PoB tidak ditemukan", async () => {
    const r = await runInWine(PROGRAM, { pob: null, answers: [[TANYA, "\n"]] });
    assert.equal(r.exitCode, 3);
    assert.match(r.report, /^Path of Building tidak ditemukan di laptop ini\.$/m);
    assert.match(r.console, ULANGI);
  });

  test("folder PoB yang diseret ke jendela", async () => {
    const files = await pobBaru("PoB ku é");
    const folder = `C:\\users\\${USER}\\PoB ku é`;
    for (const answers of [
      [[TANYA, `"C:\\users\\${USER}\\Downloads"\r\n`], ["Itu bukan dari folder", `"${folder}"\r\n`]],
      [[TANYA, `${folder}\\\r\n`]],
      [[TANYA, `"${folder}\\Launch.lua"\r\n`]],
    ] as [string, string][][]) {
      const r = await runInWine(PROGRAM, { pob: null, files, answers });
      assert.equal(r.exitCode, 2, r.console);
      assert.match(r.report, /^Path of Building: belum pernah dibuka/m);
      assert.match(r.report, /^Folder PoB: ~\\PoB ku é$/m);
      assert.match(r.console, ULANGI);
    }
  });

  test("jendela konsol menerima huruf beraksen", async () => {
    // The other tests use pipes, which do not go through the Windows console.
    const r = await runInWine(PROGRAM, {
      pob: null,
      files: await pobBaru("PoB ku é"),
      answers: [["langsung tekan Enter.", `"C:\\users\\${USER}\\PoB ku é"\r`]],
      terminal: true,
    });
    assert.equal(r.exitCode, 2, r.console);
    assert.match(r.report, /^Folder PoB: ~\\PoB ku é$/m);
    // Wine's C library spoils accents that are printed to a console, so only the report can show it.
    assert.match(r.console, /PoB ku é"\n[^]*Selesai\. HASIL: GAGAL/);
  });

  test("file PoB di root drive, dijatuhkan ke ikon program", async () => {
    // The program starts in a folder on the same drive, which must not be taken for the root.
    const r = await runInWine(PROGRAM, {
      pob: null,
      files: { ...(await pobBaru("usb")), "usb/Data/a.txt": "" },
      prepare: (prefix, home) => symlink(join(home, "usb"), join(prefix, "dosdevices/p:")),
      args: ["P:\\Launch.lua"],
      cwd: "usb/Data",
    });
    assert.equal(r.exitCode, 2, r.console);
    assert.match(r.report, /^Path of Building: belum pernah dibuka/m);
    assert.match(r.report, /^Folder PoB: P:\\$/m);
    // The report is next to the program, wherever it was started.
    assert.match(r.console, /disimpan sebagai hasil-tes\.txt di folder: C:\\users\\José Pérez\\Downloads\\tes-mesin-pob\n/);
    assert.match(r.console, ULANGI);
  });

  test("beberapa file sekaligus dijatuhkan ke ikon program", async () => {
    const files = await pobBaru("PoB ku é");
    const folder = `C:\\users\\${USER}\\PoB ku é`;
    // The second one is what Windows passes for a selection that starts with a folder.
    for (const args of [[`${folder}\\lua51.dll`, `${folder}\\first.run`], [`${folder}\\Data`, `${folder}\\Launch.lua`]]) {
      const r = await runInWine(PROGRAM, { pob: null, files: { ...files, "PoB ku é/Data/a.txt": "" }, args, cwd: "PoB ku é" });
      assert.equal(r.exitCode, 2, r.console);
      assert.match(r.report, /^Lebih dari satu file atau folder diseret ke program ini\.$/m);
      assert.match(r.console, ULANGI);
    }
  });

  test("Windows yang terlalu lama disebutkan", async () => {
    const windows = "HKLM\\Software\\Microsoft\\Windows NT\\CurrentVersion";
    const prepare = async (prefix: string) => registry(prefix, windows, "CurrentBuildNumber", "17763");
    const fromHost = await runInWine(PROGRAM, { pob: null, prepare, answers: [[TANYA, "\n"]] });
    const fromLua = await runInWine(PROGRAM, { pob: null, prepare, files: await pobBaru(APPDATA_POB) });
    assert.match(fromLua.report, /belum pernah dibuka/);
    for (const r of [fromHost, fromLua]) {
      assert.match(r.report, /^Sistem: Windows 10\.0 build 17763\b/m);
      assert.match(r.report, /^- Windows di laptop ini terlalu lama.*build 18362/m);
      assert.match(r.console, /^- Windows di laptop ini terlalu lama/m);
    }
  });
});
