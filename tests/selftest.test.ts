import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { access, cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe as nodeDescribe, test as nodeTest } from "node:test";
import { fileURLToPath } from "node:url";
import { POB_DIR, POBHOST } from "./paths.ts";
import { gantiPlayerStat, reference, referensi, ubahPlayerStat } from "./fixtures/builds.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

// These tests give the program a home folder through HOME, which Windows does not use. There the
// same program has passed on the player's laptop.
const skip = process.platform === "win32" && "butuh HOME Linux atau Wine";
const describe = (name: string, options: object, body: () => void) => nodeDescribe(name, { skip, ...options }, body);
const test = (name: string, body: (t: any) => unknown) => nodeTest(name, { skip }, body as any);
const POB_FOLDER = "Path of Building Community (PoE2)";
const USER_FOLDER = "Path of Building (PoE2)";

/** How many numbers PoB saved in the example build. */
const JUMLAH_ANGKA = reference.match(/<PlayerStat /g)!.length;

const TERSIMPAN = /Laporan disimpan sebagai hasil-tes\.txt di folder: \/.*\/kerja$/m;
const TERSIMPAN_DI_PAKET = /Laporan disimpan sebagai hasil-tes\.txt di folder: \/.*\/paket$/m;
const TIDAK_TERSIMPAN = /Laporan tidak bisa disimpan sebagai hasil-tes\.txt di folder: \/.*\/kerja$/m;

/** The last line on the console: what the player has to do now. */
const KIRIM = /\nKirim laporan itu\.\n$/;
const ULANGI = /\nIkuti Catatan di atas, lalu jalankan tes ini lagi\.\n$/;
const KIRIM_KALAU_NORMAL = /\nIkuti Catatan di atas\. Kalau Path of Building \(PoE2\) sendiri normal, kirim laporan itu\.\n$/;

/** How the player saves a build again. PoB disables "Save" for a build that has not changed. */
const SIMPAN_LAGI = String.raw`buka build itu di PoB, simpan lagi, lalu jalankan tes ini lagi\. Kalau tombol "Save" abu-abu, ketik satu huruf di tab "Notes" dulu\.`;

const tanpaAngka = reference.replace(/<PlayerStat [^>]*>/g, "");

// Paths in the options count from a new temporary folder, which holds the home folder,
// the unpacked program ("paket") and the folder the program is started in ("kerja").
type Options = {
  home?: string;
  /** Build files, by path inside the player's build folder. */
  builds?: Record<string, string>;
  /** The build folder the player chose in PoB's settings, instead of the usual one. */
  buildPath?: string;
  /** What is installed as PoB. By default the real one. */
  pobDir?: string | null;
  /** Extra files, by path. */
  files?: Record<string, string>;
  /** Makes it impossible to write the report. */
  reportLocked?: boolean;
  /** Changes in the files of the program, by path. */
  patches?: Record<string, (text: string) => string>;
  /** Leaves out the files that come next to the program. */
  onlyProgram?: boolean;
  argument?: string | string[];
  /** Starts the program from its icon, so without --selftest. */
  clicked?: boolean;
  stdin?: string;
  /** Stops the program the hard way as soon as this is on the console. */
  killAt?: RegExp;
  env?: Record<string, string>;
};

type Result = { exitCode: number | null; report: string; console: string; root: string };

const roots: string[] = [];
after(() => Promise.all(roots.map((root) => rm(root, { recursive: true }))));

async function selftest(options: Options): Promise<Result> {
  const root = await mkdtemp(join(tmpdir(), "selftest-"));
  roots.push(root);
  const home = join(root, options.home ?? "home");
  const userDir = join(home, "Documents", USER_FOLDER);

  const paket = join(root, "paket");
  await cp(POBHOST, join(paket, "pobhost"));
  if (!options.onlyProgram) {
    await cp(join(ROOT, "engine"), join(paket, "engine"), { recursive: true });
    await writeFile(join(paket, "reference.xml"), reference);
    await writeFile(join(paket, "reference.json"), JSON.stringify(referensi));
  }
  for (const [path, change] of Object.entries(options.patches ?? {})) {
    const text = await readFile(join(paket, path), "utf8");
    assert.notEqual(change(text), text, `the patch for ${path} changes nothing`);
    await writeFile(join(paket, path), change(text));
  }

  if (options.pobDir !== null) {
    await mkdir(join(home, ".config"), { recursive: true });
    await symlink(options.pobDir ?? POB_DIR, join(home, ".config", POB_FOLDER));
  }
  const write = async (path: string, text: string) => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text);
  };
  const buildDir = options.buildPath ? join(root, options.buildPath) : join(userDir, "Builds");
  if (options.buildPath) await write(join(userDir, "Settings.xml"), settings(`${buildDir}/`));
  for (const [path, xml] of Object.entries(options.builds ?? {})) await write(join(buildDir, path), xml);
  for (const [path, text] of Object.entries(options.files ?? {})) await write(join(root, path), text);

  const reportPath = join(root, options.clicked ? "paket" : "kerja", "hasil-tes.txt");
  if (options.reportLocked) await mkdir(reportPath, { recursive: true });
  else await write(reportPath, "HASIL: LULUS\ndari tes kemarin\n");
  await mkdir(join(root, "kerja"), { recursive: true });

  const child = spawn(
    join(paket, "pobhost"),
    [options.clicked ? [] : "--selftest", options.argument ?? []].flat(),
    { cwd: join(root, "kerja"), env: { HOME: home, ...options.env } },
  );
  let output = "";
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
    output += chunk;
    if (options.killAt?.test(output)) child.kill("SIGKILL");
  });
  let errors = "";
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => (errors += chunk));
  child.stdin.on("error", () => {}); // The program may stop without reading.
  if (!options.killAt) child.stdin.end((options.stdin ?? "").replaceAll("<root>", root));
  const exitCode = await new Promise<number | null>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });
  // The player sees stderr in the same window.
  assert.equal(errors, "");
  const report = options.reportLocked ? "" : await readFile(reportPath, "utf8");
  return { exitCode, report, console: output, root };
}

/** PoB's settings file with a build folder of the player's choice. */
const settings = (buildPath: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<PathOfBuilding2>\n\t<Misc buildPath="${buildPath}"/>\n</PathOfBuilding2>\n`;

/** A PoB folder with some of its files changed. */
async function pobDengan(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "pob-"));
  roots.push(dir);
  for (const name of await readdir(POB_DIR)) {
    if (!(name in files)) await symlink(join(POB_DIR, name), join(dir, name));
  }
  for (const [name, text] of Object.entries(files)) await writeFile(join(dir, name), text);
  return dir;
}

/** A PoB folder that says it has another version than the one that made the example build. */
async function pobVersiLain(): Promise<string> {
  const manifest = await readFile(join(POB_DIR, "manifest.xml"), "utf8");
  return pobDengan({ "manifest.xml": manifest.replace('number="0.28.1"', 'number="0.29.0"') });
}

/** The files of a folder that counts as PoB, but was never opened. The test then stops within a moment. */
const pobBaru = (folder: string) => ({
  [`${folder}/lua51.dll`]: "",
  [`${folder}/Launch.lua`]: 'error("Launch.lua dijalankan")',
  [`${folder}/first.run`]: "",
});

/** The program with something put between selftest.lua and api.lua. */
const ubahApi = (code: string) => ({
  "engine/lua/api.lua": (text: string) => text.replace(/return api\s*$/, `${code}\nreturn api\n`),
});

// These tests start PoB, about 8 seconds each.
describe("dengan PoB menyala", { concurrency: 2 }, () => {
  test("LULUS dengan build contoh dan build pemain", async () => {
    const r = await selftest({ builds: { "Monk ku.xml": reference } });
    assert.equal(r.exitCode, 0);
    assert.match(r.report, /^HASIL: LULUS$/m);
    assert.match(r.report, /Monk ku: cocok/);

    assert.ok(r.report.startsWith("HASIL: LULUS\n"), r.report);
    assert.doesNotMatch(r.report, /kemarin|Catatan/);
    assertOrder(r.report, [
      /^Path of Building: versi 0\.28\.1$/m,
      new RegExp(`^Build contoh: cocok, ${JUMLAH_ANGKA} angka dibandingkan$`, "m"),
      new RegExp(`^Monk ku: cocok, ${JUMLAH_ANGKA} angka dibandingkan$`, "m"),
      /^Build contoh: \d+,\d detik untuk 2 slot/m,
      /^ {2}Ring 1 \(mengganti Ember Loop, Ruby Ring\): Life 1028 jadi 997, FireResist 14 jadi 19, CombinedDPS 206 jadi 200$/m,
      /^ {2}Ring 2 \(mengganti Frost Band, Sapphire Ring\): Life 1028 jadi 1028, FireResist 14 jadi 22, /m,
      /^ {2}Hasil ring cocok, 26 angka dibandingkan$/m,
      /^Monk ku: \d+,\d detik untuk 2 slot/m,
      /^Sistem: Linux x64, LuaJIT 2\.1\S*$/m,
      /^Memori Lua: sampai \d{2,4} MB$/m,
    ]);
    for (const [line, seconds] of r.report.matchAll(/^.*: (\d+,\d) detik untuk.*$/gm))
      assert.equal(/lebih lama/.test(line), Number(seconds.replace(",", ".")) > 3, line);

    assertOrder(r.console, [/Menyalakan/, /build contoh/, /1 dari 1: Monk ku/, /HASIL: LULUS/, TERSIMPAN, KIRIM]);
  });

  test("build rusak dilewati, sisanya tetap dites", async () => {
    const r = await selftest({
      builds: {
        "rusak.xml": "<x",
        "sub/bagus.xml": reference,
        "kosong.xml": tanpaAngka,
        "nan.xml": reference.replace(/(<PlayerStat stat="[^"]+" value=")[^"]*/g, "$1tidak ada"),
        "z/y/Dalam.XML": reference,
        "z/y/x/kedalaman.xml": reference,
        "catatan.txt": "bukan build",
      },
    });
    assert.equal(r.exitCode, 0);
    assert.match(r.report, /rusak: dilewati \(file tidak terbaca\)/);
    assert.match(r.report, /bagus: cocok/);

    // Nothing was compared here, so it must not look like a match.
    assert.match(r.report, /^kosong: tidak bisa dibandingkan/m);
    assert.match(r.report, /^nan: tidak bisa dibandingkan/m);
    assert.match(r.report, new RegExp(`^- Build yang tidak bisa dibandingkan tidak ikut dinilai.*${SIMPAN_LAGI}$`, "m"));
    assert.match(r.report, /^z\/y\/Dalam: cocok/m);
    assert.doesNotMatch(r.report, /kedalaman|catatan\.txt/);
    // The item check takes the first build that matches, not the first file.
    assert.match(r.report, /^sub\/bagus: \d+,\d detik/m);
    assert.equal(r.report.match(/detik untuk/g)!.length, 2);
    // The raw message is for us, so it comes last.
    assertOrder(r.report, [/^rusak: dilewati/m, /^Rincian/m, /^\[rusak\] not a build/m]);
    // One build matched, so the test is complete.
    assertOrder(r.console, [/HASIL: LULUS/, /Catatan/, TERSIMPAN, KIRIM]);
  });

  test("tanpa satu pun build yang bisa dibandingkan hasilnya BELUM LENGKAP", async () => {
    const [skipped, nothing] = await Promise.all([
      selftest({ builds: { "rusak.xml": "<x", "potong.xml": reference.slice(0, 900) } }),
      selftest({ builds: { "rusak.xml": "<x", "kosong.xml": tanpaAngka } }),
    ]);
    for (const r of [skipped, nothing]) {
      assert.equal(r.exitCode, 4);
      assert.ok(r.report.startsWith("HASIL: BELUM LENGKAP\n"), r.report);
      assert.match(r.report, /^- .*belum ada karaktermu yang cocok/im);
      assert.match(r.console, /HASIL: BELUM LENGKAP/);
    }
    // PoB may be able to open these files, and then the fault is ours.
    assert.match(skipped.report, /^- Semua build dilewati\. Kirim laporan ini.*impor karaktermu.*simpan.*jalankan tes ini lagi/im);
    assert.match(nothing.report, new RegExp(`^- .*tidak bisa dibandingkan.*${SIMPAN_LAGI}$`, "m"));
    assertOrder(skipped.console, [TERSIMPAN, KIRIM]);
    assertOrder(nothing.console, [TERSIMPAN, ULANGI]);
  });

  test("selisih angka berarti GAGAL dan disebutkan", async () => {
    const r = await selftest({ builds: { "beda.xml": ubahPlayerStat(reference, "Life", 1.05) } });
    assert.equal(r.exitCode, 2);
    assert.match(r.report, /beda: beda angka, Life PoB=\S+ mesin=\S+/);

    assert.ok(r.report.startsWith("HASIL: GAGAL\n"), r.report);
    const [, saved, current] = r.report.match(/^beda: .*Life PoB=(\S+) mesin=(\S+)$/m)!;
    assert.ok(Math.abs(Number(saved) / Number(current) - 1.05) < 1e-6);
    assert.match(r.report, new RegExp(`^- .*versi lama.*${SIMPAN_LAGI} Kalau masih beda, kirim laporan ini\\.$`, "m"));
    assert.match(r.report, /^- .*belum ada karaktermu yang cocok/im);
    assertOrder(r.console, [/versi lama/, TERSIMPAN, ULANGI]);
  });

  test("buildPath khusus dan nama folder beraksen", async () => {
    const r = await selftest({ home: "Rumah José", buildPath: "Rumah José/Build ku", builds: { "a.xml": reference } });
    assert.match(r.report, /a: cocok/);
  });

  test("laporan tidak memuat nama pengguna", async () => {
    const r = await selftest({
      home: "Rumah José",
      builds: { "a.xml": reference, "ledak.xml": `${reference}<!-- ledak -->`, "z.xml": reference },
      patches: ubahApi(`
        local loadBuild = api.loadBuild
        function api.loadBuild(xml)
          if xml:find("ledak") then
            local home = os.getenv("HOME")
            error("rusak di " .. home .. "/Documents dan " .. home:gsub("/", "\\\\") .. "\\\\Documents dan ..."
              .. home:sub(-7) .. "/Documents dan " .. home:upper() .. "/Documents")
          end
          return loadBuild(xml)
        end`),
    });
    assert.doesNotMatch(r.report, /José/);

    // One crashing build is a failure, but does not stop the others.
    assert.equal(r.exitCode, 2);
    assert.match(r.report, /^ledak: PoB error/m);
    assert.match(r.report, /rusak di ~\/Documents dan ~\\Documents dan ~\/Documents dan ~\/Documents/);
    assert.match(r.report, /^z: cocok/m);
  });

  test("PoB versi lain: selisih build contoh hanya catatan", async () => {
    const r = await selftest({
      pobDir: await pobVersiLain(),
      patches: {
        "reference.xml": (xml) => ubahPlayerStat(xml, "Life", 1.05),
        // An item check that is too slow is told, but is not a failure either. Nor are other results.
        ...ubahApi(`
          local compareItem = api.compareItem
          function api.compareItem(text)
            local start = host.clock()
            repeat until host.clock() - start > 3.1
            local result = compareItem(text)
            result.slots[2].after.Life = 1
            return result
          end`),
      },
    });
    assert.equal(r.exitCode, 4);
    assert.ok(r.report.startsWith("HASIL: BELUM LENGKAP\n"), r.report);
    assert.match(r.report, /^Path of Building: versi 0\.29\.0$/m);
    assert.match(r.report, /^Build contoh: beda angka, Life PoB=\S+ mesin=\S+$/m);
    assert.match(r.report, /^- .*0\.28\.1.*0\.29\.0/m);
    assert.match(r.report, /^Build contoh: [3-9],\d detik untuk 2 slot \(lebih lama dari target 3 detik\)$/m);
    assert.match(r.report, /^ {2}Hasil ring tidak dinilai, karena versi PoB berbeda$/m);
    assert.match(r.report, /^- Belum ada karakter tersimpan di PoB\. Impor karaktermu.*simpan.*jalankan tes ini lagi/m);
    assertOrder(r.console, [/Belum ada karakter tersimpan/, TERSIMPAN, ULANGI]);
    assert.match(r.report, /~\/Documents\/Path of Building \(PoE2\)\/Builds \(tidak ada\)/);
  });

  test("PoB versi lain: build contoh tanpa satu pun angka yang sama berarti GAGAL", async () => {
    const r = await selftest({
      pobDir: await pobVersiLain(),
      patches: ubahApi(`
        local diffStats = api.diffStats
        function api.diffStats(saved, current)
          for stat in pairs(saved) do current[stat] = 7777 end
          return diffStats(saved, current)
        end`),
    });
    assert.equal(r.exitCode, 2);
    assert.ok(r.report.startsWith("HASIL: GAGAL\n"), r.report);
    assert.doesNotMatch(r.report, /wajar/);
    assertOrder(r.console, [TERSIMPAN, KIRIM]);
  });

  test("PoB versi lain: angka yang tersimpan sebagai 0 bukan bukti", async () => {
    // Numbers that PoB does not know anymore are 0 for us, the same as the many that are saved as 0.
    const r = await selftest({
      pobDir: await pobVersiLain(),
      patches: ubahApi(`
        local diffStats = api.diffStats
        function api.diffStats(saved) return diffStats(saved, {}) end`),
    });
    assert.equal(r.exitCode, 2);
    assert.ok(r.report.startsWith("HASIL: GAGAL\n"), r.report);
    assert.doesNotMatch(r.report, /wajar/);
  });

  test("hasil cek item yang salah berarti GAGAL", async () => {
    const r = await selftest({
      builds: { "a.xml": reference },
      patches: ubahApi(`
        local compareItem = api.compareItem
        function api.compareItem(text)
          local result = compareItem(text)
          for _, slot in ipairs(result.slots) do
            if slot.slot == "Ring 2" then
              slot.after.Life = slot.after.Life * 1.0002
              slot.after.FullDPS = slot.after.FullDPS * 1.00005
            end
          end
          return result
        end`),
    });
    assert.equal(r.exitCode, 2);
    assert.match(r.report, /^a: cocok/m);
    assert.match(r.report, /^ {2}Hasil ring beda di 1 dari 26 angka/m);
    assertOrder(r.report, [/^Rincian/m, /^\[Build contoh, cek item, Ring 2\] Life PoB=1028 mesin=1028\.2056$/m]);
    assertOrder(r.console, [TERSIMPAN, KIRIM]);
  });

  test("PoB 0.28.1: selisih build contoh berarti GAGAL", async () => {
    const r = await selftest({ patches: { "reference.xml": (xml) => gantiPlayerStat(xml, "Life", () => "1") } });
    assert.equal(r.exitCode, 2);
    assert.match(r.report, /^Build contoh: beda angka, Life PoB=1 mesin=\d+$/m);
  });

  test("cek item yang error berarti GAGAL dengan pesannya", async () => {
    const r = await selftest({
      // This folder is also inside the usual build folder. The build must still appear once.
      buildPath: `home/Documents/${USER_FOLDER}/Builds/Liga`,
      builds: { "a.xml": reference },
      patches: ubahApi(`
        local compareItem, calls = api.compareItem, 0
        function api.compareItem(text)
          calls = calls + 1
          if calls == 2 then error("ring meledak") end
          return compareItem(text)
        end`),
    });
    assert.equal(r.exitCode, 2);
    assert.match(r.report, /^Build contoh: \d+,\d detik untuk 2 slot/m);
    assert.equal(r.report.match(/a: cocok/g)!.length, 1);
    assert.match(r.report, /^a: PoB error/m);
    assertOrder(r.report, [/^Rincian/m, /ring meledak/, /stack traceback/]);
    assertOrder(r.console, [TERSIMPAN, KIRIM]);
  });
});

test("PoB tidak ada", async () => {
  const r = await selftest({ pobDir: null, stdin: "\n" });
  assert.equal(r.exitCode, 3);
  assert.match(r.report, /Path of Building tidak ditemukan/);

  assert.ok(r.report.startsWith("HASIL: GAGAL\n"), r.report);
  assert.match(r.report, /^- Pasang Path of Building/m);
  assertOrder(r.console, [
    /klik kanan ikon Path of Building \(PoE2\).*"Buka lokasi file" \("Open file location"\)/i,
    /seret/i,
    /Path of Building tidak ditemukan/,
    TERSIMPAN,
    ULANGI,
  ]);
  // The same when there is nobody to answer.
  assert.equal((await selftest({ pobDir: null })).exitCode, 3);
});

test("folder PoB dicari berurutan", async () => {
  const folder = async (options: Options) => {
    const r = await selftest(options);
    assert.equal(r.exitCode, 2, r.console);
    return r.report.match(/^Folder PoB: (.*)$/m)![1].replace(r.root, "<root>");
  };
  const files = { ...pobBaru("PoB argumen"), ...pobBaru("paket"), ...pobBaru("PoB José") };
  const appdata = `home/.config/${POB_FOLDER}`;

  // A relative argument counts from the folder the program was started in.
  const all = { pobDir: null, files: { ...files, ...pobBaru(appdata) } };
  assert.equal(await folder({ ...all, argument: "../PoB argumen" }), "<root>/PoB argumen");
  assert.equal(await folder({ ...all, argument: "../kerja" }), `~/.config/${POB_FOLDER}`);
  assert.equal(await folder({ ...all }), `~/.config/${POB_FOLDER}`);
  assert.equal(await folder({ pobDir: null, files }), "<root>/paket");

  // Dragging a folder onto the window types its path. A wrong one can be corrected.
  const dragged = { pobDir: null, files: pobBaru("PoB José") };
  assert.equal(await folder({ ...dragged, stdin: '"<root>/kerja"\n"<root>/PoB José"\r\n' }), "<root>/PoB José");
  assert.equal(await folder({ ...dragged, stdin: "  <root>/PoB José/ \n" }), "<root>/PoB José");
  // "Buka lokasi file" shows the files in the folder, not the folder itself.
  assert.equal(await folder({ ...dragged, stdin: '"<root>/PoB José/first.run"\n' }), "<root>/PoB José");
});

test("dibuka dari ikonnya, program menjalankan tes dan menunggu Enter", async () => {
  const TUTUP = /\nTekan Enter untuk menutup jendela ini\.\n$/;
  const files = { ...pobBaru("PoB José"), ...pobBaru("paket") };
  const start = (options: Options) => selftest({ clicked: true, pobDir: null, ...options });

  // Double-clicked, and with a folder or a file dropped on the icon.
  for (const [argument, folder] of [
    [undefined, "paket"],
    ["../PoB José", "PoB José"],
    ["../PoB José/Launch.lua", "PoB José"],
  ] as const) {
    const r = await start({ argument, files });
    assert.equal(r.exitCode, 2);
    assert.match(r.report, /^Path of Building: belum pernah dibuka/m);
    assert.ok(r.report.includes(`\nFolder PoB: ${r.root}/${folder}\n`), r.report);
    assertOrder(r.console, [TERSIMPAN_DI_PAKET, /Ikuti Catatan di atas/, TUTUP]);
  }

  // The other endings: in C, and when selftest.lua breaks. The first Enter is the answer to the question.
  const endings: [Options, number][] = [
    [{ stdin: "\n\n" }, 3],
    [{ onlyProgram: true }, 2],
    [{ files: { "paket/Launch.lua": "" } }, 2],
    [{ files, patches: { "engine/lua/selftest.lua": () => "rusak" } }, 2],
  ];
  for (const [options, exitCode] of endings) {
    const r = await start(options);
    assert.equal(r.exitCode, exitCode, r.console);
    assertOrder(r.console, [/hasil-tes\.txt di folder/, TUTUP]);
  }

  // It really waits: without an answer it has to be stopped.
  const waiting = await start({ files, killAt: TUTUP });
  assert.equal(waiting.exitCode, null);
  assert.match(waiting.report, /^Path of Building: belum pernah dibuka/m);

  // Anything else is not a start from the icon.
  const run = spawnSync(POBHOST, ["tidak ada"], { encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^usage: /);
});

test("beberapa file sekaligus di ikonnya: program menjelaskan dan menunggu Enter", async () => {
  const pob = "../PoB José";
  for (const argument of [
    [`${pob}/lua51.dll`, `${pob}/first.run`],
    [pob, "../kerja"],
    // PoB's own scripts must not be run, whatever is dropped with them.
    [`${pob}/Assets`, `${pob}/Launch.lua`],
    [`${pob}/Launch.lua`, `${pob}/LAIN.LUA`, `${pob}/lua51.dll`],
  ]) {
    const r = await selftest({
      clicked: true,
      pobDir: null,
      files: { ...pobBaru("PoB José"), "PoB José/Assets/a.txt": "", "PoB José/LAIN.LUA": "print('LAIN.LUA dijalankan')" },
      argument,
    });
    assert.equal(r.exitCode, 2, r.console);
    assert.ok(r.report.startsWith("HASIL: GAGAL\n\nLebih dari satu file atau folder diseret ke program ini.\n"), r.report);
    assert.match(r.report, /^- Klik dua kali program ini/m);
    assertOrder(r.console, [TERSIMPAN_DI_PAKET, /Ikuti Catatan di atas/, /\nTekan Enter untuk menutup jendela ini\.\n$/]);
    assert.doesNotMatch(r.console, /dijalankan/);
  }
});

test("PoB tanpa lua51.dll disebut tidak lengkap", async () => {
  const appdata = `home/.config/${POB_FOLDER}`;
  const rusak = (folder: string) => ({ [`${folder}/Launch.lua`]: "" });
  for (const options of [
    { files: rusak(appdata) },
    { files: rusak("PoB ku"), stdin: "<root>/PoB ku\n" },
    { files: rusak("PoB ku"), argument: "../PoB ku" },
  ]) {
    const r = await selftest({ pobDir: null, ...options });
    assert.equal(r.exitCode, 2);
    assert.ok(r.report.startsWith("HASIL: GAGAL\n"), r.report);
    assert.match(r.report, /^File lua51\.dll tidak ada di folder Path of Building \(PoE2\)\.$/m);
    assert.match(r.report, /^- .*antivirus.*jalankan tes ini lagi/im);
    assertOrder(r.console, [/File lua51\.dll tidak ada/, TERSIMPAN, ULANGI]);
    assert.doesNotMatch(r.console, /bukan folder|tidak ditemukan/);
  }
  // A complete PoB elsewhere is used instead.
  const r = await selftest({ pobDir: null, files: { ...rusak(appdata), ...pobBaru("paket") } });
  assert.match(r.report, /^Folder PoB: .*\/paket$/m);
});

test("PoB yang belum pernah dibuka tidak dijalankan", async () => {
  const r = await selftest({ pobDir: null, files: pobBaru("paket") });
  assert.equal(r.exitCode, 2);
  assert.match(r.report, /^Path of Building: belum pernah dibuka/m);
  assert.match(r.report, /^- Buka Path of Building sekali/m);
  assert.doesNotMatch(r.report, /Launch\.lua dijalankan/);
  await access(join(r.root, "paket/first.run"));
  assertOrder(r.console, [/Buka Path of Building sekali/, TERSIMPAN, ULANGI]);
});

test("PoB yang tidak bisa menyala dilaporkan dengan pesannya", async () => {
  const launch = `
    ConPrintf("Memuat data")
    SetMainObject({ OnInit = function(self) self.promptMsg = "^1Error:\\n^0data hilang" end })`;
  const r = await selftest({ pobDir: null, files: { "paket/Launch.lua": launch, "paket/lua51.dll": "" } });
  assert.equal(r.exitCode, 2);
  assert.match(r.report, /^Path of Building: tidak bisa dinyalakan/m);
  assertOrder(r.report, [/^Rincian/m, /Error:\ndata hilang/]);
  assert.match(r.report, /Memuat data/);
  assertOrder(r.console, [TERSIMPAN, KIRIM_KALAU_NORMAL]);
});

test("Lua yang tidak bisa dimuat dilaporkan", async () => {
  // On Windows this is about lua51.dll. Here the program cannot enter the PoB folder instead.
  const dir = await mkdtemp(join(tmpdir(), "chdir-"));
  roots.push(dir);
  await writeFile(join(dir, "chdir.c"), "int chdir(const char *path) { (void)path; return -1; }\n");
  const gcc = spawnSync("gcc", ["-shared", "-fPIC", "-o", join(dir, "chdir.so"), join(dir, "chdir.c")], { encoding: "utf8" });
  assert.equal(gcc.status, 0, gcc.stderr);

  const r = await selftest({ pobDir: null, files: pobBaru("paket"), env: { LD_PRELOAD: join(dir, "chdir.so") } });
  assert.equal(r.exitCode, 2);
  assert.match(r.report, /^Mesin Path of Building tidak bisa dimuat\.$/m);
  assert.match(r.report, /^- .*jalankan tes ini lagi\. Kalau di sana normal, kirim laporan ini\.$/m);
  assertOrder(r.report, [/^Rincian/m, /cannot open the PoB folder/]);
  assertOrder(r.console, [TERSIMPAN, KIRIM_KALAU_NORMAL]);
});

test("laporan yang tidak bisa disimpan muncul di jendela", async () => {
  const fromLua = await selftest({ pobDir: null, reportLocked: true, files: pobBaru("paket") });
  assert.equal(fromLua.exitCode, 2);
  assertOrder(fromLua.console, [/HASIL: GAGAL/, /belum pernah dibuka/, /Sistem: /, TIDAK_TERSIMPAN]);

  const fromHost = await selftest({ pobDir: null, reportLocked: true });
  assert.equal(fromHost.exitCode, 3);
  assertOrder(fromHost.console, [/HASIL: GAGAL/, /tidak ditemukan/, TIDAK_TERSIMPAN]);
});

test("program yang mati di tengah jalan meninggalkan laporan GAGAL", async () => {
  const r = await selftest({
    pobDir: null,
    files: pobBaru("paket"),
    patches: {
      "engine/lua/stubs.lua": (text) => text.replace(/return stubs\s*$/, "function stubs.boot() os.exit(139) end\n$&"),
    },
  });
  assert.equal(r.exitCode, 139);
  assert.ok(r.report.startsWith("HASIL: GAGAL\n"), r.report);
  assert.match(r.report, /berhenti sebelum selesai.*Menyalakan Path of Building/);
});

test("program yang mati sebelum Lua jalan juga meninggalkan laporan GAGAL", async () => {
  const asking = await selftest({ pobDir: null, killAt: /tekan Enter/ });
  assert.equal(asking.exitCode, null);
  assert.ok(asking.report.startsWith("HASIL: GAGAL\n"), asking.report);
  assert.match(asking.report, /berhenti sebelum selesai.*Mencari Path of Building/);

  // The script ends the process before its first own step.
  const loading = await selftest({
    pobDir: null,
    files: pobBaru("paket"),
    patches: { "engine/lua/selftest.lua": (text) => `os.exit(139)\n${text}` },
  });
  assert.equal(loading.exitCode, 139);
  assert.ok(loading.report.startsWith("HASIL: GAGAL\n"), loading.report);
  assert.match(loading.report, /berhenti sebelum selesai.*Memuat mesin/);
});

test("error di selftest.lua sendiri masuk laporan", async () => {
  // The program is in the home folder here, like in Downloads.
  const broken = (change: (text: string) => string) =>
    selftest({ home: "", pobDir: null, files: pobBaru("paket"), patches: { "engine/lua/selftest.lua": change } });

  for (const [change, message] of [
    [(text) => `ini bukan Lua\n${text}`, /~\/paket\/engine\/lua\/selftest\.lua:1: /],
    [(text) => `error("rusak")\n${text}`, /~\/paket\/engine\/lua\/selftest\.lua:1: rusak\nstack traceback/],
    [() => "", /selftest\.lua ended without a result/],
  ] as [(text: string) => string, RegExp][]) {
    const r = await broken(change);
    assert.equal(r.exitCode, 2);
    assert.ok(r.report.startsWith("HASIL: GAGAL\n"), r.report);
    assertOrder(r.report, [/^Rincian/m, message]);
    assert.ok(!r.report.includes(r.root), r.report);
    assertOrder(r.console, [TERSIMPAN, KIRIM]);
  }
});

test("zip yang belum diekstrak semua dilaporkan", async () => {
  const r = await selftest({ onlyProgram: true });
  assert.equal(r.exitCode, 2);
  assert.match(r.report, /^- Ekstrak/m);
  assertOrder(r.report, [/^Rincian/m, /engine\/lua\/selftest\.lua/]);
  assertOrder(r.console, [TERSIMPAN, ULANGI]);
});

test("folder build dicari di tempat yang sama seperti PoB", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "selftest-"));
  t.after(() => rm(root, { recursive: true }));
  const documents = join(root, "Documents", USER_FOLDER);
  await mkdir(documents, { recursive: true });
  const find = () => {
    const probe = fileURLToPath(new URL("fixtures/selftest-probe.lua", import.meta.url));
    const run = spawnSync(POBHOST, [POB_DIR, probe, root], { encoding: "utf8", env: { HOME: root } });
    assert.equal(run.status, 0, run.stderr);
    return JSON.parse(run.stdout);
  };
  const usual = [`${documents}/Builds`, `${root}/Builds`];
  assert.deepEqual(find(), usual);

  // An installed PoB keeps its settings in Documents, a portable one next to the program.
  await writeFile(join(documents, "Settings.xml"), settings("/data/Build &amp; lain/"));
  assert.deepEqual(find(), ["/data/Build & lain", ...usual]);
  await writeFile(join(root, "Settings.xml"), settings("/portable"));
  assert.deepEqual(find(), ["/data/Build & lain", "/portable", ...usual]);

  // The root of a drive keeps its slash: "D:" alone is the current folder of that drive.
  await writeFile(join(documents, "Settings.xml"), settings("D:/"));
  await writeFile(join(root, "Settings.xml"), settings("E:\\"));
  assert.deepEqual(find(), ["D:/", "E:\\", ...usual]);

  await writeFile(join(documents, "Settings.xml"), settings(`${documents}/Builds/`));
  await writeFile(join(root, "Settings.xml"), "<rusak");
  assert.deepEqual(find(), usual);
});

/** Every pattern is in the text, each one after the previous one. */
function assertOrder(text: string, patterns: RegExp[]) {
  let rest = text;
  for (const pattern of patterns) {
    const match = rest.match(pattern);
    assert.ok(match, `${pattern} is missing, or in the wrong place, in:\n${text}`);
    rest = rest.slice(match.index! + match[0].length);
  }
}
