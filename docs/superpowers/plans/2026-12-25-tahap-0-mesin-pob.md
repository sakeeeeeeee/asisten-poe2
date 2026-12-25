# Tahap 0: Pembuktian Mesin PoB Implementation Plan

> **Sebagian rencana ini sudah diganti.** Kalau isinya berbeda, yang berlaku adalah [keputusan Tahap 0](../notes/2026-12-25-tahap-0-keputusan.md).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membuktikan bahwa mesin hitung PoB bisa dijalankan tanpa layar, di Linux dan di laptop Windows pemain, dengan angka yang sama seperti PoB.

**Architecture:** Program kecil `pobhost` memuat LuaJIT dan menjalankan skrip `bridge.lua` di dalam folder PoB. Di Windows ia memakai `lua51.dll` milik PoB sendiri, supaya sintaks khusus PoB pasti cocok. Skrip menerima dan membalas satu baris JSON per permintaan. Mode `--selftest` memakai fungsi yang sama untuk membuat laporan yang dikirim pemain.

**Tech Stack:** C (host), Lua/LuaJIT (bridge), TypeScript di Node 22 dengan `node:test` (tes), Zig 0.17.1 dari paket pip `ziglang` (kompilasi Windows), Wine 9 (uji Windows).

**Spec:** `docs/superpowers/specs/2026-12-25-poe2-helper-design.md`, terutama bagian 3, 5.2, 6, 7 (Tahap 0), dan 9.

**Di luar tahap ini:** tampilan, aturan PAKAI/TERGANTUNG/LEWATI, rak, resource, trade, dan Claude. Tahap 1 mendapat rencana sendiri setelah pemain mengirim hasil tes yang lulus.

## Global Constraints

- PoB dipatok ke commit `60e8e7c4b761f12421c6b883e17cf6fa7a94ab65` (rilis 0.28.1; belum punya tag); LuaJIT Linux ke commit `2460b3ff93a1c955de3d62cfc825de7d68dc272e` (sama dengan `Dockerfile` PoB).
- "Aplikasi hanya membaca file PoB dan tidak pernah mengubahnya."
- Tidak menyentuh game: tidak membaca memori, tidak mengirim klik atau tombol.
- Item dinilai apa adanya: quality tidak dinaikkan dan rune dari item lama tidak disalin.
- "Selisih yang diterima hanya pembulatan": selisih relatif paling besar 0,01%.
- "Target waktu cek item di bawah 3 detik."
- stdout hanya untuk JSON; semua cetakan PoB dialihkan ke stderr.
- Teks untuk pemain berbahasa Indonesia, istilah game tetap Inggris.
- File yang diambil dari PoB disimpan di `engine/vendor/` bersama `LICENSE.md`-nya.

## Review Focus

1. Folder Documents dipindah ke OneDrive, atau PoB versi portable: folder Builds tetap ditemukan, atau pesan jelas yang meminta lokasinya. (Task 4)
2. Folder Builds berisi file rusak atau subfolder: file rusak dilewati dengan alasan, sisanya tetap dites. (Task 4)
3. Nama pengguna Windows memakai spasi atau huruf seperti `é`: PoB dan build tetap terbaca. (Task 4 di Linux, Task 5 di Wine)
4. Teks dari Ctrl+C memakai baris `\r\n` dan diawali `Item Class:`: hasilnya sama dengan teks `\n`. (Task 3)
5. Teks yang ditempel bukan item, atau item dasarnya belum dikenal PoB: balasan error yang jelas, dan permintaan berikutnya tetap dilayani. (Task 3)

## Struktur file

| File | Tanggung jawab |
|---|---|
| `scripts/setup-dev.sh` | Mengambil dan membangun PoB, LuaJIT, dan lua-utf8 ke `.dev/` |
| `scripts/make-layout.sh` | Menyusun `.dev/pob-installed/` seperti hasil instalasi, mengikuti `manifest.cfg` |
| `scripts/build-windows.sh` | Membuat `dist/tes-mesin-pob.zip` |
| `engine/host/pobhost.c` | Memuat LuaJIT dan menyediakan fungsi sistem untuk Lua |
| `engine/lua/stubs.lua` | Pengganti layar, pengaman baca-saja, kompresi |
| `engine/lua/api.lua` | `hello`, `loadBuild`, `compareItem` |
| `engine/lua/bridge.lua` | Putaran JSON di stdin/stdout |
| `engine/lua/selftest.lua` | Mencari PoB, mengetes, menulis laporan |
| `engine/vendor/` | `_SimpleGraphic.def.lua` dan `LICENSE.md` dari PoB |
| `tests/engine-client.ts` | Klien tes yang menjalankan host |
| `tests/fixtures/` | Build contoh dan teks item |

---

### Task 1: PoB menyala tanpa layar dan hanya bisa membaca

**Files:**
- Create: `package.json`, `.gitignore` (`.dev/`, `dist/`), `scripts/setup-dev.sh`, `scripts/make-layout.sh`, `engine/host/pobhost.c`, `engine/lua/{stubs,api,bridge}.lua`, `engine/vendor/*`, `tests/engine-client.ts`
- Test: `tests/boot.test.ts`

**Interfaces:**
- Produces, baris perintah: `pobhost <folder-pob> <skrip.lua> [argumen...]`. Host pindah ke `<folder-pob>` sebelum menjalankan skrip, dan mengatur `package.path`/`package.cpath` ke `lua/` dan akar folder itu.
- Produces, global Lua `host`: `host.scriptDir: string`, `host.listdir(path) -> {{name=string, isDir=boolean}...} | nil, string`, `host.documents() -> string|nil`, `host.appdata() -> string|nil`.
- Produces, protokol: permintaan `{"id":1,"method":"hello","params":{}}`; balasan `{"id":1,"ok":true,"result":...}` atau `{"id":1,"ok":false,"error":{"code":string,"message":string}}`. Kode: `bad_request`, `unknown_method`, `internal`.
- Produces, `hello` → `{pobVersion: string, treeVersion: string}`.
- Produces, TS: `class PobEngine { static start(pobDir: string): Promise<PobEngine>; call<T>(method: string, params?: object): Promise<T>; stop(): Promise<void> }`. `call` melempar `EngineError` dengan properti `code`.

- [ ] **Step 1: Inisialisasi repo dan tulis `setup-dev.sh` serta `make-layout.sh`**

`git init`, lalu commit spec dan plan. `make-layout.sh` menyalin isi `runtime/` dan `src/` ke satu folder datar, membuang yang tercantum di `exclude-files` pada `manifest.cfg`, dan menyertakan `src/TreeData`, `manifest.xml`, `changelog.txt`, `LICENSE.md`.

Run: `scripts/setup-dev.sh && scripts/make-layout.sh && ls .dev/pob-installed/{Launch.lua,lua51.dll,lua/dkjson.lua} && test ! -e .dev/pob-installed/HeadlessWrapper.lua`
Expected: ketiga file tercetak, exit 0.

- [ ] **Step 2: Tulis tes yang gagal**

```ts
test("hello melaporkan versi PoB", async () => {
  const r = await engine.call<Hello>("hello");
  assert.equal(r.pobVersion, "0.28.1");
  assert.equal(r.treeVersion, "1_0");
});
test("metode tak dikenal tidak mematikan mesin", async () => {
  await assert.rejects(engine.call("ngawur"), { code: "unknown_method" });
  assert.ok(await engine.call("hello"));
});
test("folder PoB tidak berubah", async () => {
  // hashTree(dir): SHA-256 dari semua path relatif + isi file
  assert.equal(await hashTree(POB_DIR), hashSebelumStart);
});
```

- [ ] **Step 3: Jalankan, pastikan gagal**

Run: `node --test tests/boot.test.ts`
Expected: FAIL, `pobhost` tidak ditemukan.

- [ ] **Step 4: Implementasikan host**

`int main(int argc, char **argv)` di `pobhost.c`. Linux: ditautkan ke LuaJIT patokan. Windows: `lua51.dll` dari `<folder-pob>` dimuat dengan `LoadLibraryExW(..., LOAD_WITH_ALTERED_SEARCH_PATH)` dan fungsi Lua diambil dengan `GetProcAddress`. Error Lua dicetak ke stderr dengan traceback, exit code 1.

- [ ] **Step 5: Implementasikan stubs, bridge, dan `hello`**

`stubs.lua` memuat `engine/vendor/_SimpleGraphic.def.lua`, menyalin perilaku `HeadlessWrapper.lua` (callback, `require("lcurl.safe")` mengembalikan nil), lalu:
- `print` dan `ConPrintf` menulis ke stderr;
- `io.open` dengan mode yang mengandung `w`, `a`, atau `+` mengembalikan `nil, "read-only"`; `os.remove` dan `os.rename` mengembalikan `nil, "read-only"`;
- `Inflate` dan `Deflate` memakai zlib lewat FFI: `zlib1` di Windows, `z` di Linux.

`bridge.lua` menjalankan `Launch.lua`, memanggil `OnInit` dan satu `OnFrame`, lalu berhenti dengan pesan jelas kalau `promptMsg` terisi. Setiap permintaan dibungkus `xpcall`.

- [ ] **Step 6: Jalankan, pastikan lulus**

Run: `node --test tests/boot.test.ts`
Expected: PASS, 3 tes.

- [ ] **Step 7: Commit**

`git commit -m "run PoB headless behind a read-only JSON bridge"`

---

### Task 2: Memuat build dan mencocokkan angkanya

**Files:**
- Modify: `engine/lua/api.lua`
- Create: `scripts/make-fixture.lua`, `tests/fixtures/reference.xml`
- Test: `tests/build.test.ts`

**Interfaces:**
- Consumes: `PobEngine`, protokol Task 1.
- Produces, Lua: `api.loadBuild(xml: string) -> BuildInfo`, `api.savedStats(xml: string) -> {[stat]=number}`, `api.diffStats(saved, current) -> {{stat, saved, current}...}` (hanya yang selisih relatifnya > 0,0001).
- Produces, `loadBuild {xml}` → `BuildInfo`:

```ts
type Stats = Record<"Life"|"EnergyShield"|"FireResist"|"ColdResist"|"LightningResist"|"ChaosResist"
  |"PhysicalMaximumHitTaken"|"FireMaximumHitTaken"|"ColdMaximumHitTaken"|"LightningMaximumHitTaken"
  |"ChaosMaximumHitTaken"|"CombinedDPS"|"FullDPS", number>;   // nama output PoB apa adanya; yang tidak ada = 0
type BuildInfo = { className: string; ascendClassName: string; level: number; mainSkill: string | null;
  stats: Stats; mismatches: { stat: string; saved: number; current: number }[] };
```

- Error baru: `bad_build` untuk XML rusak atau bukan build PoB.

- [ ] **Step 1: Buat build contoh**

`make-fixture.lua` memakai mesin Task 1 untuk membuat build Monk level 60 dengan satu skill serangan, quarterstaff, helmet, body armour, dua ring, dan belt, lalu mencetak hasil `build:SaveDB` ke stdout. Total resist elemental harus di bawah 45% supaya kenaikan di Task 3 terlihat.

Run: `.dev/bin/pobhost .dev/pob-installed scripts/make-fixture.lua > tests/fixtures/reference.xml && grep -c '<PlayerStat' tests/fixtures/reference.xml`
Expected: angka lebih dari 10.

- [ ] **Step 2: Tulis tes yang gagal**

```ts
test("angka sama dengan yang disimpan PoB", async () => {
  const b = await engine.call<BuildInfo>("loadBuild", { xml: reference });
  assert.equal(b.className, "Monk");
  assert.equal(b.level, 60);
  assert.ok(b.mainSkill && b.stats.Life > 0 && b.stats.CombinedDPS > 0);
  assert.deepEqual(b.mismatches, []);
});
test("angka tersimpan yang diubah ketahuan", async () => {
  const b = await engine.call<BuildInfo>("loadBuild", { xml: ubahPlayerStat(reference, "Life", 1.05) });
  assert.deepEqual(b.mismatches.map(m => m.stat), ["Life"]);
});
test("XML rusak ditolak dan mesin tetap hidup", async () => {
  for (const xml of ["", "<halo/>", reference.slice(0, 500)])
    await assert.rejects(engine.call("loadBuild", { xml }), { code: "bad_build" });
  assert.equal((await engine.call<BuildInfo>("loadBuild", { xml: reference })).level, 60);
});
```

- [ ] **Step 3: Jalankan, pastikan gagal** dengan `node --test tests/build.test.ts`. Expected: FAIL `unknown_method`.

- [ ] **Step 4: Implementasikan `loadBuild`, `savedStats`, dan `diffStats`**

Muat lewat `main:SetMode("BUILD", false, "", xml)` lalu satu `OnFrame`. Angka dibaca dari `build.calcsTab.mainOutput`. `savedStats` membaca elemen `PlayerStat` di dalam `Build`. `diffStats` hanya membandingkan stat yang ada di file.

- [ ] **Step 5: Jalankan, pastikan lulus.** Expected: PASS, 3 tes.

- [ ] **Step 6: Commit** `git commit -m "load builds and verify stats against PoB's saved values"`

---

### Task 3: Membandingkan satu item

**Files:**
- Modify: `engine/lua/api.lua`
- Create: `tests/fixtures/items.ts`, `tests/fixtures/reference-ring-swapped.xml`
- Test: `tests/compare.test.ts`

**Interfaces:**
- Consumes: `api.loadBuild`, tipe `Stats`.
- Produces, `compareItem {text}` →

```ts
type CompareResult = { itemName: string; quality: number;
  slots: { slot: string; replaces: string | null; before: Stats; after: Stats }[];
  unread: string[] };   // baris stat yang tidak terbaca penuh oleh PoB
```

- Error baru: `no_build` (belum memuat build), `not_an_item`, `unknown_base`.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test("ring dicoba di kedua slot", async () => {
  const r = await compare(ringFire30);            // ring rare, hanya +30% to Fire Resistance
  assert.deepEqual(r.slots.map(s => s.slot).sort(), ["Ring 1", "Ring 2"]);
});
test("hasil sama dengan benar-benar memakai item", async () => {
  // reference-ring-swapped.xml: build contoh yang Ring 1-nya sudah diganti lewat make-fixture.lua
  const s = (await compare(ringFire30)).slots.find(s => s.slot === "Ring 1")!;
  assert.deepEqual(s.after, (await load(swapped)).stats);
});
test("quality dibiarkan apa adanya", async () => {
  assert.equal((await compare(helmTanpaQuality)).quality, 0);
  assert.equal((await compare(helmQuality10)).quality, 10);
});
test("teks Windows sama hasilnya", async () => {
  assert.deepEqual(await compare(ringFire30.replaceAll("\n", "\r\n")), await compare(ringFire30));
});
test("stat yang tidak terbaca dilaporkan", async () => {
  assert.deepEqual((await compare(ringDenganBarisNgawur)).unread, ["Grants a Tiny Hat to nearby Goats"]);
});
test("bukan item dan base tak dikenal", async () => {
  await assert.rejects(compare("halo dunia"), { code: "not_an_item" });
  await assert.rejects(compare(ringBaseNgawur), { code: "unknown_base" });
  assert.equal((await compare(ringFire30)).slots.length, 2);
});
test("cek item di bawah 3 detik", async () => {
  const t = performance.now(); await compare(ringFire30);
  assert.ok(performance.now() - t < 3000);
});
```

Teks item memakai format Ctrl+C game, diawali `Item Class: Rings`.

- [ ] **Step 2: Jalankan, pastikan gagal** dengan `node --test tests/compare.test.ts`. Expected: FAIL `unknown_method`.

- [ ] **Step 3: Implementasikan `api.compareItem(text: string) -> CompareResult`**

Item dibuat dengan `new("Item"):Item(text)` tanpa `highQuality` dan tanpa `NormaliseQuality`, dan tidak lewat `CreateDisplayItemFromRaw`, karena jalur itu menyalin rune. Slot kandidat adalah slot aktif di `itemsTab.orderedSlots` yang lolos `IsItemValidForSlot`, dibatasi ke senjata, off-hand, armour, ring, amulet, dan belt pada weapon set yang dipakai. Setiap slot dihitung dengan `calcFunc({ repSlotName = slot, repItem = item }, true)` dari `build.calcsTab:GetMiscCalculator()`. `unread` berasal dari baris yang punya `modLine.extra`.

- [ ] **Step 4: Jalankan semua tes, pastikan lulus.** Run: `node --test tests/`. Expected: PASS, 13 tes.

- [ ] **Step 5: Commit** `git commit -m "compare a pasted item in every matching slot"`

---

### Task 4: Laporan tes untuk pemain

**Files:**
- Create: `engine/lua/selftest.lua`
- Test: `tests/selftest.test.ts`

**Interfaces:**
- Consumes: `api.loadBuild`, `api.compareItem`, `host.*`.
- Produces: `pobhost --selftest [folder-pob]` menulis `hasil-tes.txt` di folder kerja saat program dibuka. Exit 0 kalau LULUS, 2 kalau GAGAL, 3 kalau PoB tidak ditemukan. Pada mode ini `stubs.lua` hanya mengizinkan penulisan ke file itu.
- Produces, Lua: `selftest.findPob(arg) -> string|nil`, `selftest.findBuildDirs(pobDir) -> {string...}`.

Urutan pencarian PoB: argumen; `<appdata>/Path of Building Community (PoE2)`; folder tempat program berada; lalu meminta pemain menyeret folder PoB ke jendela. Folder build: atribut `buildPath` di `Settings.xml`, lalu `<documents>/Path of Building (PoE2)/Builds/`, lalu `<folder-pob>/Builds/`. Subfolder ikut dibaca sampai dua tingkat.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test("LULUS dengan build contoh dan build pemain", async () => {
  const r = await selftest({ builds: { "Monk ku.xml": reference } });
  assert.equal(r.exitCode, 0);
  assert.match(r.report, /^HASIL: LULUS$/m);
  assert.match(r.report, /Monk ku: cocok/);
});
test("build rusak dilewati, sisanya tetap dites", async () => {
  const r = await selftest({ builds: { "rusak.xml": "<x", "sub/bagus.xml": reference } });
  assert.equal(r.exitCode, 0);
  assert.match(r.report, /rusak: dilewati \(file tidak terbaca\)/);
  assert.match(r.report, /bagus: cocok/);
});
test("selisih angka berarti GAGAL dan disebutkan", async () => {
  const r = await selftest({ builds: { "beda.xml": ubahPlayerStat(reference, "Life", 1.05) } });
  assert.equal(r.exitCode, 2);
  assert.match(r.report, /beda: beda angka, Life PoB=\S+ mesin=\S+/);
});
test("buildPath khusus dan nama folder beraksen", async () => {
  const r = await selftest({ home: "Rumah José", buildPath: "Rumah José/Build ku", builds: { "a.xml": reference } });
  assert.match(r.report, /a: cocok/);
});
test("PoB tidak ada", async () => {
  const r = await selftest({ pobDir: null, stdin: "\n" });
  assert.equal(r.exitCode, 3);
  assert.match(r.report, /Path of Building tidak ditemukan/);
});
test("laporan tidak memuat nama pengguna", async () => {
  const r = await selftest({ home: "Rumah José", builds: { "a.xml": reference } });
  assert.doesNotMatch(r.report, /José/);
});
```

- [ ] **Step 2: Jalankan, pastikan gagal.** Expected: FAIL, opsi `--selftest` tidak dikenal.

- [ ] **Step 3: Implementasikan `selftest.lua` dan opsi `--selftest`**

Isi laporan, berurutan: baris `HASIL:`; versi PoB; hasil build contoh; satu baris per build pemain; hasil satu cek item beserta waktunya; pesan error lengkap kalau ada. Path pemain diganti `~`. Kalau tidak ada build pemain, hasilnya tetap LULUS dengan catatan `Belum ada karakter tersimpan di PoB`.

- [ ] **Step 4: Jalankan semua tes, pastikan lulus.** Expected: PASS, 19 tes.

- [ ] **Step 5: Commit** `git commit -m "add player-facing engine self-test report"`

---

### Task 5: Paket Windows

**Files:**
- Create: `scripts/build-windows.sh`, `engine/host/pobhost.manifest`, `engine/host/pobhost.rc`, `packaging/BACA DULU.txt`
- Test: `tests/windows.test.ts`

**Interfaces:**
- Consumes: `pobhost.c`, `selftest.lua`.
- Produces: `dist/tes-mesin-pob.zip` berisi `Tes Mesin PoB.exe`, `engine/`, `reference.xml`, dan `BACA DULU.txt`. Klik dua kali tanpa argumen sama dengan `--selftest`, lalu jendela menunggu Enter. PoB tidak ikut dibungkus.

- [ ] **Step 1: Tulis tes yang gagal**

Tes membuka zip, menaruh `.dev/pob-installed` di `C:\users\José\AppData\Roaming\Path of Building Community (PoE2)` dalam prefix Wine baru, dan menaruh `reference.xml` sebagai `Monk ku.xml` di `Documents\Path of Building (PoE2)\Builds`.

```ts
test("paket Windows lulus di Wine", async () => {
  const r = await runInWine("Tes Mesin PoB.exe");
  assert.equal(r.exitCode, 0);
  assert.match(r.report, /^HASIL: LULUS$/m);
  assert.match(r.report, /Monk ku: cocok/);
});
```

- [ ] **Step 2: Pasang Wine, jalankan, pastikan gagal.** Run: `apt-get install -y wine64 && node --test tests/windows.test.ts`. Expected: FAIL, zip tidak ada.

- [ ] **Step 3: Implementasikan `build-windows.sh`**

Kompilasi dengan `python3 -m ziglang cc -target x86_64-windows-gnu`. Manifest mengatur `activeCodePage` ke `UTF-8`. Folder Documents diambil dengan `SHGetKnownFolderPath(FOLDERID_Documents)`.

- [ ] **Step 4: Tulis `BACA DULU.txt`**

Isinya, dalam urutan ini: pasang PoB PoE2 dari halaman resminya di GitHub; impor karakter di PoB dan simpan; ekstrak zip; buka `Tes Mesin PoB.exe`; kirim `hasil-tes.txt`. Jelaskan bahwa Windows mungkin menampilkan peringatan karena program belum ditandatangani, dan bahwa program hanya membaca file PoB, tidak menyentuh game, dan tidak mengirim apa pun ke internet.

- [ ] **Step 5: Jalankan semua tes, pastikan lulus.** Expected: PASS, 20 tes.

- [ ] **Step 6: Commit** `git commit -m "package the engine self-test for Windows"`

---

## Gerbang keputusan

Tahap 0 selesai kalau pemain mengirim `hasil-tes.txt` dengan `HASIL: LULUS` dan minimal satu karakternya sendiri berstatus `cocok`. Kalau tidak, telusuri penyebabnya dengan superpowers:systematic-debugging. Kalau mesin memang tidak bisa dipakai di laptopnya, tinjau ulang bagian 4 spec bersama pemain sebelum membuat tampilan.
