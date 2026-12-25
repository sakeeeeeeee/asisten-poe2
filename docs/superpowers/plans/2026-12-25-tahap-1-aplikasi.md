# Tahap 1: Aplikasi Asisten PoE2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplikasi Windows yang memandu pemain sampai karakternya terbaca, menampilkan karakternya, menilai item dari Ctrl+C sebagai PAKAI, TERGANTUNG, LEWATI, atau SIMPAN, dan menyimpan calon item di rak.

**Architecture:** Mesin Tahap 0 tetap dipakai: `pobhost` menjalankan `bridge.lua` sebagai proses terpisah, dan `api.lua` ditambah data yang dibutuhkan aturan keputusan. Aturannya ditulis sebagai fungsi TypeScript murni. Kelas `Assistant` menyatukan mesin, file PoB, penyimpanan, dan aturan tanpa Electron, sehingga bisa dites utuh. Electron hanya menjadi jendela tipis di atasnya.

**Tech Stack:** Electron 45.8.2, Preact 11.3.0, esbuild 0.28.2, TypeScript 7.1.2 (cek tipe), Node 24.24.0 dari paket npm `node` (tes), `playwright-core` 1.66.1 (tes jendela), `@electron/packager` 20.3.1 (zip). Mesin: `pobhost` dan Lua dari Tahap 0.

**Spec:** `docs/superpowers/specs/2026-12-25-poe2-helper-design.md`, bagian 2, 5.0 sampai 5.3, 6, 8, dan 9. [Keputusan Tahap 0](../notes/2026-12-25-tahap-0-keputusan.md) berlaku di atasnya untuk hal yang dibahas di sana.

**Mockup:** `docs/superpowers/mockups/2026-12-25-tahap-1.html`. Susunan layar dan teksnya mengikuti file ini.

**Di luar tahap ini:** saran pemakaian resource (Tahap 2), Tanya Claude (Tahap 3), Beli (Tahap 4), serta jewel, flask, dan charm.

## Keputusan yang diambil rencana ini

Spec menyerahkan atau belum menjawab hal-hal ini. Pemilik boleh mengubahnya sebelum pekerjaan dimulai.

| Hal | Keputusan |
|---|---|
| SIMPAN sampai level X | Hanya muncul kalau level satu-satunya syarat yang kurang **dan** itemnya layak kalau sudah bisa dipakai. Item yang tetap kalah hasilnya LEWATI. |
| Batas 3% | Dibandingkan setelah dibulatkan ke satu desimal, supaya angka di layar selalu cocok dengan hasilnya. Tepat +3,0% berarti PAKAI, tepat −3,0% berarti TERGANTUNG. |
| "Kalah hanya karena belum diberi rune atau quality" | Item dihitung sekali lagi dengan quality item lama (kalau lebih tinggi) dan rune item lama di soket yang sudah ada dan masih kosong. Soket baru dan anoint tidak ditambahkan. Kalau hasilnya bukan LEWATI lagi, putusannya TERGANTUNG dengan catatan yang perlu ditambahkan. |
| Full DPS | Dipakai otomatis kalau dua skill atau lebih dicentang di PoB. Kalau satu atau lebih dicentang, Full DPS bisa dipilih di aplikasi. |
| Skill minion | Memakai DPS minion dari PoB. |
| Pilihan skill | Diingat berdasarkan nama, bukan urutan. Kalau skill itu hilang, atau skill utama di file PoB berubah, aplikasi bertanya lagi dan tidak mengganti diam-diam. |
| Kecepatan rak | Rak dihitung satu per satu di latar belakang, dan Cek item selalu didahulukan. `calcFunc` tidak dipakai: di laptop ini satu slot hanya butuh sekitar 0,3 detik. |
| Tampilan | Gelap, karena dipakai berdampingan dengan game. |
| Unduhan untuk pembuatan | Paket npm yang disebut di Tech Stack, semuanya dari registry npm, dan Electron (159 MB) dari rilis resminya di GitHub. Semua masuk ke folder proyek; Node yang terpasang di laptop tidak diubah. |
| Lokasi data | `%APPDATA%\Asisten PoE2`, supaya data tetap ada saat folder aplikasi diganti versi baru. |

## Global Constraints

- "Aplikasi hanya membaca file PoB dan tidak pernah mengubahnya." Folder PoB dan folder Builds tidak pernah dibuka untuk ditulis.
- `Settings.xml` milik PoB berisi token login. Hanya atribut `buildPath` yang boleh keluar dari fungsi yang membacanya; isi lainnya tidak dicatat, disimpan, atau ditampilkan.
- Tidak menyentuh game: tidak membaca memori, tidak mengirim klik atau tombol.
- "Clipboard hanya dibaca saat jendela aplikasi aktif." Teks yang bukan item langsung dibuang.
- Tidak mengarang angka, peluang, atau harga. Angka yang tidak ada ditulis "tidak ada datanya".
- Item dinilai apa adanya: quality tidak dinaikkan dan rune dari item lama tidak disalin, kecuali pada hitungan kedua di tabel di atas, yang selalu diberi keterangan.
- "Target waktu cek item di bawah 3 detik."
- "Semua batas angka disimpan di satu file pengaturan": `app/core/thresholds.json`.
- Maksimal tiga alasan per hasil.
- Teks untuk pemain berbahasa Indonesia, istilah game tetap Inggris. Angka memakai koma desimal (`+5,2%`).
- Keterbacaan: kontras teks minimal 4,5:1, garis kotak isian dan tombol minimal 3:1. Naik dan turun ditandai ▲ dan ▼, tidak hanya dengan warna. Semua fungsi bisa dipakai dengan keyboard, dengan tanda fokus yang terlihat. Setiap kotak isian punya label. Area klik minimal 24×24 px.
- Setiap layar punya keadaan kosong, menghitung, dan gagal seperti mockup 7. Pesan gagal menyebut sebab dan langkah berikutnya, dan teks yang sudah dimasukkan tidak dihapus.
- Aplikasi tidak memakai internet. Satu-satunya tautan keluar dibuka di browser pemain: halaman rilis PoB dan `https://www.pathofexile.com`.
- Tes berjalan di Windows tanpa WSL. `pobhost.c` tidak diubah, jadi program yang sudah lulus di laptop pemilik tetap dipakai.
- Pesan commit berbahasa Inggris, diakhiri baris `Co-Authored-By` yang berlaku untuk sesi itu.

## Review Focus

1. PoB memperbarui diri saat aplikasi terbuka: mesin dimulai ulang dengan versi baru, dan kalau versi baru gagal, salinan lama dipakai dengan pemberitahuan. (Task 5 dan 8)
2. File build dibaca saat PoB masih menulisnya, atau sedang dikunci OneDrive: dicoba lagi, dan data lama tetap tampil. (Task 6 dan 8)
3. Setelah impor ulang, skill pilihan hilang atau ada dua skill bernama sama: aplikasi bertanya, bukan menilai item untuk skill lain. (Task 2 dan 8)
4. Teks item disalin dengan "Advanced Mod Descriptions" menyala di game: hasilnya sama dengan teks biasa. (Task 3)
5. Clipboard berisi password atau chat saat jendela dibuka: tidak ditampilkan, disimpan, atau dicatat. (Task 8)

## Struktur file

| File | Tanggung jawab |
|---|---|
| `app/core/types.ts` | Tipe yang dipakai bersama |
| `app/core/verdict.ts`, `thresholds.json` | Aturan keputusan dan batas angkanya |
| `app/core/text.ts` | Mengenali teks item, membuka kode build, menulis angka |
| `app/engine/client.ts` | Satu proses `pobhost` (dipindah dari `tests/engine-client.ts`) |
| `app/engine/service.ts` | Antrean, batas waktu, menyalakan ulang mesin |
| `app/engine/guard.ts` | Menguji PoB versi baru dan menyimpan salinan yang berfungsi |
| `app/data/pob-files.ts` | Mencari PoB dan build, memantau perubahan file |
| `app/data/store.ts` | `state.json` dan riwayat |
| `app/assistant.ts` | Menyatukan semuanya, tanpa Electron |
| `app/main/main.ts`, `preload.ts` | Jendela, clipboard, tautan keluar |
| `app/ui/` | Layar Preact |
| `scripts/setup.ts`, `pretest.ts`, `build-app.ts`, `package-app.ts` | Persiapan, tes, dan paket |
| `engine/lua/api.lua`, `bridge.lua` | Ditambah, tidak ditulis ulang |

---

### Task 1: Tes mesin berjalan di Windows

**Files:**
- Create: `scripts/setup.ts`, `scripts/pretest.ts`, `tests/paths.ts`, `tsconfig.json`
- Move: `tests/engine-client.ts` ke `app/engine/client.ts`
- Modify: `package.json`, `tests/{boot,build,compare,selftest,windows}.test.ts`

**Interfaces:**
- Produces: `POBHOST`, `POB_DIR`, `BRIDGE: string` di `tests/paths.ts`.
- Produces: `PobEngine.start(options: { host: string; pobDir: string; script: string }): Promise<PobEngine>`, `call<T>(method, params?)`, `stop(): Promise<void>`, `readonly closed: Promise<void>`; `EngineError` dengan `code`.

- [ ] **Step 1: Siapkan paket dan skrip**

Branch baru `tahap-1-aplikasi` dari `tahap-0-mesin-pob`. Commit dulu `CLAUDE.md`, rencana ini, dan mockup: `git commit -m "record the passed laptop test and plan stage 1"`. Lalu `npm install -D node@24.24.0 typescript@7.1.2 @types/node@24`. Dengan paket `node`, `npm test` memakai Node 24 tanpa mengubah Node 20 yang terpasang di laptop. Skrip: `"setup": "node scripts/setup.ts"`, `"pretest": "node scripts/pretest.ts"`, `"test": "node --test \"tests/*.test.ts\""`, `"typecheck": "tsc --noEmit"`.

`setup.ts` di Linux menjalankan kedua skrip `.sh` yang lama. Di Windows:
- menyalin `dist/tes-mesin-pob/Tes Mesin PoB.exe` ke `.dev/bin/pobhost.exe`;
- menyalin PoB terpasang ke `.dev/pob-installed`, tanpa `TreeData/0_*` (192 MB, sudah terbukti bisa menyala);
- berhenti dengan pesan jelas kalau versi di `manifest.xml` bukan `0.28.1`.

`pretest.ts` di Linux menjalankan `build-host.sh`; di Windows memastikan kedua hasil di atas ada.

- [ ] **Step 2: Jalankan setup, lalu tes yang ada**

Run: `npm run setup; npm test`
Expected: `boot`, `build`, dan `compare` berjalan di Windows. Yang gagal karena Linux dicatat untuk Step 3.

- [ ] **Step 3: Sesuaikan tes**

`selftest.test.ts` dan `windows.test.ts` dilewati di Windows dengan alasan `"butuh HOME Linux atau Wine"`. Tes `boot` yang membuat folder PoB buatan menyalin `lua51.dll` ke folder itu di Windows. Tes mesin lainnya tidak boleh dilewati.

- [ ] **Step 4: Tambah tes `stop()` yang tidak menggantung**

```ts
test("stop tidak menunggu mesin yang macet", async () => {
  const macet = await PobEngine.start({ host: POBHOST, pobDir: POB_DIR, script: HANG_PROBE });
  macet.call("hang").catch(() => {});
  const t = performance.now();
  await macet.stop();
  assert.ok(performance.now() - t < 4000);
});
```

`tests/fixtures/hang-probe.lua` menambah metode `hang` yang berputar terus. `stop()` menutup stdin, menunggu 2 detik, lalu mematikan prosesnya sendiri. `spawn` memakai `windowsHide: true`.

- [ ] **Step 5: Jalankan, pastikan lulus, commit**

Run: `npm run typecheck; npm test`
Expected: tidak ada kegagalan; yang dilewati hanya `selftest` dan `windows`.
`git commit -m "run the engine tests on Windows"`

---

### Task 2: Mesin memberi data karakter yang lengkap

**Files:**
- Modify: `engine/lua/api.lua`, `app/core/types.ts`
- Test: `tests/build.test.ts`

**Interfaces:**
- Produces, di `types.ts`:

```ts
type SkillChoice = { kind: "full" } | { kind: "skill"; name: string; nth: number }; // nth: ke berapa di antara nama yang sama, mulai 1
type Dps = { value: number | null; kind: "skill" | "minion" | "full" };             // null: PoB tidak punya angkanya
type SkillDps = { name: string; nth: number; dps: Dps };
type Resist = "Fire" | "Cold" | "Lightning" | "Chaos";
type GearItem = { slot: string; name: string; rarity: string; unread: string[] };
type BuildInfo = {
  className: string; ascendClassName: string; level: number;
  mainSkill: string | null;               // skill yang sedang dihitung
  fileSkill: SkillChoice | null;          // pilihan di file PoB
  skillFound: boolean;                    // false: skill yang diminta tidak ada, jadi yang dihitung skill dari file
  skills: { name: string; nth: number; inFullDps: boolean }[];
  dps: Dps; stats: Stats; resistCaps: Record<Resist, number>;
  attributes: Record<"Str" | "Dex" | "Int", number>;
  gear: GearItem[]; mismatches: { stat: string; saved: number; current: number }[];
};
```

- Produces, protokol: `loadBuild {xml, skill?: SkillChoice}` → `BuildInfo`; `skillDps {}` → `SkillDps[]` untuk build yang dimuat.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test("gear, batas resist, dan atribut ikut dilaporkan", async () => {
  const b = await load(reference);
  assert.deepEqual(b.resistCaps, { Fire: 75, Cold: 75, Lightning: 75, Chaos: 75 });
  assert.deepEqual(b.gear.map((g) => g.slot), ["Weapon 1", "Helmet", "Body Armour", "Ring 1", "Ring 2", "Belt"]);
  assert.ok(b.attributes.Dex > 0);
});
test("skill bisa diganti tanpa mengubah angka tersimpan", async () => {
  const b = await load(duaSkill, { kind: "skill", name: "Spark", nth: 1 });
  assert.deepEqual([b.mainSkill, b.skillFound, b.mismatches], ["Spark", true, []]);
  assert.deepEqual(b.fileSkill, { kind: "skill", name: "Ice Strike", nth: 1 });
});
test("skill yang tidak ada dilaporkan, bukan diganti diam-diam", async () => {
  const b = await load(reference, { kind: "skill", name: "Fireball", nth: 1 });
  assert.deepEqual([b.skillFound, b.mainSkill], [false, "Ice Strike"]);
});
test("dua skill bernama sama dibedakan", async () => {
  const b = await load(duaIceStrike, { kind: "skill", name: "Ice Strike", nth: 2 });
  assert.ok(b.skillFound);
  assert.deepEqual(b.skills.filter((s) => s.name === "Ice Strike").map((s) => s.nth), [1, 2]);
});
test("skill tanpa DPS dan skill minion", async () => {
  assert.equal((await load(gantiSkill(reference, "Herald of Ice"))).dps.value, null);
  const m = await load(gantiSkill(reference, "Skeletal Warrior"));
  assert.equal(m.dps.kind, "minion");
  assert.ok(m.dps.value! > 0);
});
test("Full DPS dipakai kalau dua skill dicentang", async () => {
  const b = await load(duaSkillDicentang);
  assert.deepEqual([b.dps.kind, b.dps.value], ["full", b.stats.FullDPS]);
});
test("DPS setiap skill bisa diminta tanpa mengubah build", async () => {
  const b = await load(duaSkill);
  const daftar = await engine.call<SkillDps[]>("skillDps");
  assert.equal(daftar.find((s) => s.name === "Ice Strike")!.dps.value, b.dps.value);
  assert.deepEqual((await compare(ringFire30)).slots[0].before, b.stats);
});
```

`duaSkill`, `duaIceStrike`, dan `duaSkillDicentang` dibuat di berkas tes dari `reference` dengan pembantu di `fixtures/builds.ts`. Kalau di PoB nama `Skeletal Warrior` tidak dikenali sebagai gem, pakai nama persis dari `Data/Gems.lua` untuk skill minion pertama yang punya DPS.

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npm test`
Expected: FAIL pada tes baru, misalnya `resistCaps` undefined. Tes lama tetap lulus.

- [ ] **Step 3: Implementasikan di `api.lua`**

- Skill: dari `build.skillsTab.socketGroupList[i].displaySkillList` lewat `getActiveSkillDisplayName`. Mengganti skill berarti mengisi `build.mainSocketGroup` dan `group.mainActiveSkill`, `buildFlag = true`, lalu `main:OnFrame()`. `mismatches` dihitung sebelum skill diganti.
- `loaded` menyimpan `{ build, xml, skill }`, dan setiap pemuatan ulang di `compareItem` memasang skill yang sama.
- Batas resist: `<Elemen>Resist + Missing<Elemen>Resist`.
- DPS minion: `mainOutput.Minion.CombinedDPS`. Nilai 0 atau tidak ada menjadi `null`, kecuali `mainSkill` sedang `skillFlags.disable`; saat itu nilainya 0.
- Gear: slot di `GEAR_SLOTS` yang terpakai, urut seperti `orderedSlots`, dengan `unread` dari `unreadLines`.

- [ ] **Step 4: Jalankan, pastikan lulus, commit**

Run: `npm test`
Expected: PASS.
`git commit -m "report gear, resist caps and a chosen skill"`

---

### Task 3: Mesin memberi alasan kenapa item tidak bisa dipakai

**Files:**
- Modify: `engine/lua/api.lua`, `engine/lua/bridge.lua`, `app/core/types.ts`, `tests/fixtures/items.ts`
- Test: `tests/compare.test.ts`, `tests/boot.test.ts`

**Interfaces:**
- Produces, protokol: `compareItem {text, matchWorn?: boolean}` → `CompareResult`; `collect {}` → `{ memoryKB: number }`. `before` dan `after` tetap `Stats` seperti di Tahap 0.

```ts
type Unmet = { what: "level" | "Str" | "Dex" | "Int"; needs: number; has: number; item: string };
type SlotResult = {
  slot: string; replaces: string | null; alsoRemoves: string[];
  before: Stats; after: Stats;
  dps: { before: Dps; after: Dps }; resistCaps: { before: Record<Resist, number>; after: Record<Resist, number> };
  unreadOld: string[];
  unmet: Unmet[];              // hanya syarat yang belum terpenuhi karena item ini dipasang
  skillBlocked: string | null; // alasan dari PoB
  weaponSet: { before: number; after: number };
  added: { quality: number | null; runes: string[] } | null; // hanya dengan matchWorn
};
type CompareResult = { itemName: string; itemType: string /* item.base.type, misalnya "Ring" */; rarity: string; quality: number; unread: string[]; slots: SlotResult[] };
```

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test("syarat yang kurang dilaporkan dengan angkanya", async () => {
  const [s] = (await compareWith(level18, bodyInt41)).slots;
  assert.deepEqual(s.unmet.map((u) => u.what).sort(), ["Int", "level"]);
  assert.ok(s.unmet.every((u) => u.has < u.needs));
});
test("item lama yang memberi atribut: gear lain yang jadi kurang ikut dilaporkan", async () => { /* amulet +30 Int dilepas, helm butuh Int */ });
test("syarat yang memang sudah kurang sebelumnya tidak disalahkan ke item baru", async () => { /* unmet kosong untuk ring */ });
test("senjata yang tidak cocok dengan skill", async () => {
  assert.match((await compareWith(reference, bow)).slots[0].skillBlocked!, /not usable/);
});
test("shield yang ikut lepas disebut", async () => {
  assert.deepEqual((await compareWith(maceShield, greathammer)).slots[0].alsoRemoves, ["Test Subject, Splintered Tower Shield"]);
});
test("efek item lama yang tidak terbaca dilaporkan", async () => { /* unreadOld berisi baris "Tiny Hat" */ });
test("matchWorn menyamakan quality dan rune, dan hanya kalau diminta", async () => {
  const biasa = (await compareWith(helmLamaQ10Rune, helmSoketKosong)).slots[0];
  const setara = (await compareWith(helmLamaQ10Rune, helmSoketKosong, { matchWorn: true })).slots[0];
  assert.equal(biasa.added, null);
  assert.equal(setara.added!.quality, 10);
  assert.equal(setara.added!.runes.length, 1);
  assert.equal(setara.after.FireResist - biasa.after.FireResist, 14);
});
test("matchWorn tidak menambah soket", async () => { /* helmTanpaQuality tanpa soket: runes [] */ });
test("teks Advanced Mod Descriptions sama hasilnya", async () => {
  await load(reference);
  assert.deepEqual((await compare(ringAdvanced)).slots, (await compare(ringFire30)).slots);
});
test("JSON bersarang terlalu dalam dibalas bad_request", () => { /* 200.000 "[" lalu hello tetap ok */ });
```

`compareWith(xml, item, options?)` memuat build lalu membandingkan item. `level18` adalah `reference` dengan `level="18"`; `bodyInt41` adalah Ascetic Garb. Tes yang isinya komentar memakai pola yang sama dengan tetangganya; komentar itu menyebut data dan hasil yang diperiksa. `ringAdvanced` adalah `ringFire30` dengan baris `{ Suffix Modifier "of the Kiln" (Tier: 3) — Elemental, Fire, Resistance }` di atas efeknya dan angka berbentuk `+30(26-30)%`.

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npm test`
Expected: FAIL pada tes baru.

- [ ] **Step 3: Implementasikan**

- `unmet` level: `item.requirements.level` dibanding `build.characterLevel`. Atribut: `output.Req<X> > output.<X>` sesudah dipasang, kecuali sebelum dipasang sudah kurang karena sumber (`Req<X>Item`) yang sama.
- `skillBlocked`: `mainSkill.disableReason` kalau `skillFlags.disable`.
- `alsoRemoves`: isi slot gear yang terisi sebelum dan kosong sesudah, selain slot yang diganti.
- `matchWorn`: quality menjadi yang tertinggi dari kedua item. Rune item lama diisikan berurutan ke soket kosong item baru kalau ada di `itemsTab:GetValidRunesForItem(item)`, lalu `item:UpdateRunes()` dan `item:BuildAndParseRaw()`. Item corrupted atau mirrored tidak diubah.
- `bridge.lua`: `json.decode` dibungkus `pcall`; gagal berarti `bad_request`.
- `collect`: `collectgarbage()` penuh.

- [ ] **Step 4: Jalankan, pastikan lulus, commit**

Run: `npm test`
Expected: PASS, termasuk "menempel item yang sudah dipakai tidak mengubah apa pun" dan "cek item di bawah 3 detik".
`git commit -m "say why an item cannot be used"`

---

### Task 4: Aturan keputusan

**Files:**
- Create: `app/core/verdict.ts`, `app/core/thresholds.json`, `app/core/text.ts`
- Test: `tests/verdict.test.ts`, `tests/text.test.ts`

**Interfaces:**
- Produces:

```ts
type Focus = "seimbang" | "tahan" | "sakit";
type Verdict = "PAKAI" | "SIMPAN" | "TERGANTUNG" | "LEWATI";
type SlotVerdict = {
  slot: string; replaces: string | null; verdict: Verdict; keepUntilLevel: number | null;
  score: number; durability: number; dpsChange: number | null;  // persen, satu desimal
  reasons: string[];      // paling banyak 3
  changes: string[];      // stat dengan perubahan terbesar, paling banyak 3, untuk Rak: "Lightning +20%", "Life −7"
  notes: string[];        // "belum dihitung: ...", yang perlu ditambahkan, shield ikut lepas, weapon set lain
};
type ItemVerdict = { itemName: string; rarity: string; slots: SlotVerdict[]; noSlot: string | null }; // slots[0] yang terbaik
function judgeItem(result: CompareResult, ctx: { focus: Focus; level: number; skillName: string | null; matched?: CompareResult }): ItemVerdict;
function needsMatched(verdict: ItemVerdict): boolean; // true: slot terbaik LEWATI hanya karena nilainya
function looksLikeItem(text: string): boolean;        // /^\s*Item Class: [^\n]+\r?\nRarity: /
function decodeBuildCode(code: string): string;       // base64 URL-safe + zlib, error "not_a_build_code"
function percent(value: number): string;              // 5.21 -> "+5,2%", -0.64 -> "−0,6%"
```

- `thresholds.json`: `{ "use": 3, "skip": -3, "durabilityWeight": { "seimbang": 0.5, "tahan": 0.75, "sakit": 0.25 } }`.

- [ ] **Step 1: Tulis tes yang gagal**

`slot(ubah)` membuat `SlotResult` netral lalu menimpa field yang disebut. Setiap baris tabel ini satu tes:

| Masukan | Hasil |
|---|---|
| Max hit fire 540 → 802, DPS 52,492 → 52,871 | PAKAI, `score` 5.2, `durability` 9.7, `dpsChange` 0.7 |
| Max hit fire 540 → 720, DPS 52,492 → 48,323 | TERGANTUNG, `score` −0.6 |
| Lightning 7 → 27, Life 434 → 427, selain itu tetap | `changes` ["Lightning +20%", "Life −7"] |
| Nilai mentah 2,96 dan 2,94 | PAKAI dan TERGANTUNG |
| Nilai mentah −3,04 dan −3,06 | TERGANTUNG dan LEWATI |
| Ketahanan +8%, DPS −4%, fokus tahan, seimbang, sakit | `score` 5, 2, −1 |
| `skillBlocked` terisi, nilai +50% | LEWATI, alasan pertama menyebut skill |
| `unmet` Int, nilai +50% | LEWATI, "Butuh 41 Intelligence, kamu punya 36" |
| `unmet` hanya level 24, nilai +5% | SIMPAN, `keepUntilLevel` 24 |
| `unmet` hanya level 24, nilai −10% | LEWATI |
| Fire 75/75 → 70/75, nilai +20% | TERGANTUNG, "Fire Resistance turun di bawah batas, 75% → 70%" |
| Fire 40/75 → 30/75, nilai +20% | PAKAI |
| Chaos 75/75 → 60/75, nilai +20% | PAKAI (aturan ini hanya untuk elemental) |
| `unread` pada item baru, atau `unreadOld`, nilai +20% | TERGANTUNG, catatan "belum dihitung: ..." |
| `unread` pada item baru, nilai −20% | LEWATI, catatan tetap ada |
| DPS `null` sebelum dan sesudah, ketahanan +4% | PAKAI, `dpsChange` null, catatan "DPS tidak ikut dinilai: PoB tidak punya angkanya" |
| DPS `null` → 40, dan 40 → `null` | `dpsChange` 100 dan −100 |
| Max hit chaos 1e308 → 1e308, lalu 500 → 1e308, lalu 1e308 → 500 | perubahan chaos 0, +100, −100; tidak ada `NaN` atau `Infinity` di teks mana pun |
| LEWATI −5%, `matched` +1% dengan quality 10 dan satu rune | TERGANTUNG, catatan "Kalau diberi quality 10% dan Desert Rune seperti item lamamu, nilainya +1,0%" |
| Dua slot: LEWATI +0% karena syarat, TERGANTUNG −1% | slot TERGANTUNG di depan |
| `slots` kosong, `itemType` Jewel, Flask, Charm | `noSlot` "Jewel, flask, dan charm belum bisa dicek di versi ini." |
| `slots` kosong, item lain | `noSlot` "Item ini tidak bisa dipasang dengan senjata yang kamu pakai sekarang." |

Untuk `text.test.ts`: `looksLikeItem` menerima `ringFire30` dengan `\n` dan `\r\n`, dan menolak `""`, `"halo"`, serta teks panjang yang memuat `Item Class:` di tengah. `decodeBuildCode` mengembalikan XML yang dikodekan dengan `deflateSync` dan menolak teks acak.

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npm test`
Expected: FAIL, modul tidak ditemukan.

- [ ] **Step 3: Implementasikan**

- Ketahanan: rata-rata perubahan persen dari lima max hit. Nilai: `bobot × ketahanan + (1 − bobot) × DPS`, atau ketahanan saja kalau DPS tidak ikut dinilai.
- Urutan aturan: `skillBlocked` atau `unmet` atribut → LEWATI; nilai dibanding batas; resist elemental turun dari batas → paling tinggi TERGANTUNG; efek tidak terbaca → paling tinggi TERGANTUNG; `matched`; terakhir hanya level yang kurang → SIMPAN kalau hasil sebelumnya bukan LEWATI.
- Alasan: penghalang dulu, lalu resist yang turun di bawah batas, lalu perubahan resist, ketahanan rata-rata, DPS, dan Life, urut dari perubahan terbesar. Perubahan DPS di bawah 1% ditulis "hampir sama".
- Urutan slot: PAKAI, SIMPAN, TERGANTUNG, LEWATI, lalu nilai tertinggi.

- [ ] **Step 4: Jalankan, pastikan lulus, commit**

Run: `npm test`
Expected: PASS.
`git commit -m "decide PAKAI, TERGANTUNG, LEWATI or SIMPAN"`

---

### Task 5: Mesin yang tahan macet dan tahan pembaruan PoB

**Files:**
- Create: `app/engine/service.ts`, `app/engine/guard.ts`
- Test: `tests/service.test.ts`, `tests/guard.test.ts`

**Interfaces:**
- Consumes: `PobEngine` (Task 1), `loadBuild`, `compareItem`, `skillDps`, `collect` (Task 2 dan 3).
- Produces:

```ts
class EngineService {
  constructor(options: { host: string; script: string; timeoutMs?: number /* 20000 */; idleMs?: number /* 5000 */ });
  open(pobDir: string): Promise<{ pobVersion: string }>;
  load(xml: string, skill?: SkillChoice): Promise<BuildInfo>;
  compare(text: string, options?: { matchWorn?: boolean; later?: boolean }): Promise<CompareResult>;
  skillDps(): Promise<SkillDps[]>;
  close(): Promise<void>;
}
type PobChoice = { dir: string; version: string; fallback: null | { failedVersion: string } };
function choosePob(options: { installed: string; backupDir: string; host: string; script: string; reference: { xml: string; item: string } }): Promise<PobChoice>;
```

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test("cek pemain didahulukan dari antrean rak", async () => { /* 5 compare later, 1 compare biasa: yang biasa selesai kedua */ });
test("mesin macet dimulai ulang dan build dimuat lagi", async () => { /* hang-probe, timeoutMs 1500: compare berikutnya berhasil dengan angka yang sama */ });
test("item yang dua kali mematikan mesin ditolak, yang lain tetap jalan", async () => {
  await assert.rejects(service.compare(ITEM_MAUT), { code: "engine_stopped" });
  assert.equal((await service.compare(ringFire30)).slots.length, 2);
});
test("jawaban untuk build lama tidak dipakai setelah build baru dimuat", async () => { /* compare later yang antre sebelum load ditolak { code: "superseded" } */ });
test("memori dibersihkan saat menganggur", async () => { /* idleMs 100: collect terpanggil sekali, tidak saat ada antrean */ });

test("PoB versi baru yang lulus disalin sebagai cadangan", async () => { /* backupDir/manifest.xml versi sama, TreeData/0_* tidak ikut */ });
test("PoB versi baru yang rusak memakai cadangan", async () => {
  const pilihan = await choosePob({ ...opsi, installed: pobRusakVersi0290 });
  assert.deepEqual(pilihan, { dir: backupDir, version: "0.28.1", fallback: { failedVersion: "0.29.0" } });
});
test("tanpa cadangan, PoB rusak melapor pob_failed", async () => { /* rejects code pob_failed */ });
test("versi yang sudah pernah lulus tidak diuji ulang", async () => { /* panggilan kedua tidak menyalakan mesin */ });
test("salinan yang terputus tidak dianggap cadangan", async () => { /* folder pob-cadangan.baru tanpa rename diabaikan dan dibuat ulang */ });
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npm test`
Expected: FAIL, modul tidak ditemukan.

- [ ] **Step 3: Implementasikan**

- Satu permintaan berjalan pada satu waktu. Permintaan biasa didahulukan dari yang `later`. Permintaan yang gagal karena mesin mati dicoba sekali lagi di mesin baru.
- `choosePob`: versi dibaca dari `manifest.xml`. Uji sebuah versi berarti menyalakan mesin, memuat `reference.xml` (skill utama `Ice Strike`, Life dan Full DPS di atas 0), dan membandingkan ring contoh (dua slot). Angka tidak harus sama, karena versi baru memang bisa mengubahnya. Hasil uji per versi dicatat di `backupDir/../pob-lulus.json`.
- Salinan dibuat di `pob-cadangan.baru`, lalu diganti nama. `TreeData/0_*` tidak disalin.

- [ ] **Step 4: Jalankan, pastikan lulus, commit**

Run: `npm test`
Expected: PASS.
`git commit -m "keep the engine alive through hangs and PoB updates"`

---

### Task 6: Mencari PoB dan build

**Files:**
- Create: `app/data/pob-files.ts`
- Test: `tests/pob-files.test.ts`

**Interfaces:**
- Produces:

```ts
type PobStatus = { kind: "missing" | "never-opened" | "incomplete" | "not-poe2" } | { kind: "ok"; dir: string; version: string };
type BuildFile = { path: string; name: string; className: string; level: number; savedAt: number };
function findPob(options: { chosen: string | null; appData: string; programDir: string }): Promise<PobStatus>;
function findBuilds(options: { pobDir: string; documents: string }): Promise<{ builds: BuildFile[]; unreadable: string[] }>;
function watchBuild(path: string, onChange: (xml: string) => void, onMissing: () => void): () => void;
```

- [ ] **Step 1: Tulis tes yang gagal**

Setiap baris satu tes dengan folder sementara:

| Keadaan | Hasil |
|---|---|
| PoB ada di `%APPDATA%\Path of Building Community (PoE2)` | `ok` dengan versi dari `manifest.xml` |
| Folder pilihan pemain ada | didahulukan dari `%APPDATA%` |
| Ada `first.run` | `never-opened` |
| Tidak ada `lua51.dll` | `incomplete` |
| `Launch.lua` ada tapi `Path of Building-PoE2.exe` tidak | `not-poe2` |
| `buildPath` di `Settings.xml` menunjuk folder lain | build dari folder itu ikut ditemukan |
| PoB portable: `Builds` di samping programnya | ditemukan |
| Build di subfolder sampai dua tingkat, satu file rusak, satu file `.txt` | yang benar ditemukan, yang rusak ada di `unreadable` |
| Nama folder memakai spasi dan `é` | terbaca |
| `Settings.xml` berisi `lastToken="rahasia"` | teks `rahasia` tidak ada di nilai balik atau pesan error mana pun |
| File build ditulis dua tahap, jeda 300 ms | `onChange` dipanggil sekali dengan XML utuh |
| File build dihapus lalu dibuat lagi | `onMissing`, lalu `onChange` |

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npm test`
Expected: FAIL, modul tidak ditemukan.

- [ ] **Step 3: Implementasikan**

Urutan folder build sama dengan `selftest.findBuildDirs`. `className` dan `level` diambil dari elemen `<Build>`. `watchBuild` memakai `fs.watchFile` dengan jeda 1 detik, menunggu ukuran dan waktu file tidak berubah selama 500 ms, dan mencoba lagi sampai lima kali kalau file terkunci atau tidak berakhir dengan `</PathOfBuilding2>`.

- [ ] **Step 4: Jalankan, pastikan lulus, commit**

Run: `npm test`
Expected: PASS.
`git commit -m "find PoB and the saved builds"`

---

### Task 7: Penyimpanan yang tidak kehilangan data

**Files:**
- Create: `app/data/store.ts`
- Test: `tests/store.test.ts`

**Interfaces:**
- Produces:

```ts
type Character = { id: string; name: string; source: { kind: "file"; path: string } | { kind: "code" };
  skill: SkillChoice | null /* null: belum dikonfirmasi */; fileSkill: SkillChoice | null; focus: Focus; league: string };
type ShelfItem = { id: string; characterId: string; text: string; addedAt: number };
type Resources = { currency: Partial<Record<"Exalted" | "Divine" | "Chaos" | "Regal" | "Alchemy" | "Vaal" | "Annulment", number>>;
  items: { name: string; count: number }[] };
type State = { schema: 1; pobDir: string | null; activeId: string | null; characters: Character[]; shelf: ShelfItem[];
  resources: Record<string /* league */, Resources> };
type Snapshot = { savedAt: number; level: number; skill: string | null; dps: Dps; stats: Stats; gear: { slot: string; name: string }[] };
class Store {
  static open(dir: string): Promise<Store>;
  readonly state: State; readonly notice: string | null;
  update(change: (state: State) => void): Promise<void>;
  addSnapshot(characterId: string, snapshot: Snapshot): Promise<void>; // dilewati kalau savedAt sama dengan yang terakhir
  history(characterId: string): Promise<Snapshot[]>;                   // terbaru dulu
  saveXml(characterId: string, xml: string): Promise<void>;            // build terakhir yang terbaca
  loadXml(characterId: string): Promise<string | null>;
}
```

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test("data tetap ada setelah dibuka lagi", async () => { /* update, open ulang, deepEqual */ });
test("folder kosong memberi state awal tanpa pemberitahuan", async () => { /* notice null */ });
test("state.json rusak: cadangan dipakai dan file rusak disimpan", async () => {
  await writeFile(join(dir, "state.json"), "{rusak");
  const s = await Store.open(dir);
  assert.equal(s.state.characters.length, 1);
  assert.match(s.notice!, /cadangan/);
  assert.ok((await readdir(dir)).some((f) => f.startsWith("state.rusak-")));
});
test("dua update bersamaan tidak saling menimpa", async () => { /* Promise.all 20 update, semua ada */ });
test("baris riwayat yang terpotong dilewati, sisanya terbaca", async () => { /* jsonl dengan baris akhir setengah */ });
test("versi file dengan savedAt sama tidak dicatat dua kali", async () => { /* history length 1 */ });
test("state dari versi aplikasi yang lebih baru tidak ditimpa", async () => { /* schema 2: open rejects code newer_state */ });
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npm test`
Expected: FAIL, modul tidak ditemukan.

- [ ] **Step 3: Implementasikan**

`state.json` ditulis ke file sementara, versi lama menjadi `state.bak.json`, lalu diganti nama. Update dijalankan berurutan. Riwayat di `history/<id>.jsonl`, build terakhir di `builds/<id>.xml`.

- [ ] **Step 4: Jalankan, pastikan lulus, commit**

Run: `npm test`
Expected: PASS.
`git commit -m "store characters, shelf, resources and history"`

---

### Task 8: `Assistant` menyatukan semuanya

**Files:**
- Create: `app/assistant.ts`
- Modify: `engine/lua/api.lua` (`craftNames {}` → `{ runes: string[]; essences: string[] }`, dari `data.itemMods.Runes` dan `data.essences`)
- Test: `tests/assistant.test.ts`

**Interfaces:**
- Consumes: semua yang di atas.
- Produces:

```ts
type SetupStep = "pob" | "build" | "character" | "skill" | "done";
type ShelfView = { id: string; itemName: string; rarity: string; verdict: ItemVerdict | null; note: string | null; canDiscard: boolean };
type View = {
  setup: SetupStep; pob: PobStatus; notices: string[]; busy: string | null;
  builds: BuildFile[]; characters: { id: string; name: string }[];
  character: null | { id: string; name: string; savedAt: number; info: BuildInfo; weakestHit: string; focus: Focus; league: string;
    history: Snapshot[]; skillQuestion: null | "first" | "missing" | "changed-in-pob" };
  shelf: ShelfView[]; resources: Resources; craftNames: { runes: string[]; essences: string[] };
};
type CheckAnswer = { ok: true; verdict: ItemVerdict; result: CompareResult } | { ok: false; message: string };
class Assistant {
  static start(options: { dataDir: string; appData: string; documents: string; programDir: string; host: string; script: string }): Promise<Assistant>;
  readonly view: View; onChange(listener: (view: View) => void): () => void;
  rescan(): Promise<void>; setPobDir(dir: string): Promise<void>;
  addCharacter(path: string): Promise<void>; addFromCode(name: string, code: string): Promise<void>;
  activate(id: string): Promise<void>; removeCharacter(id: string): Promise<void>;
  skillDps(): Promise<SkillDps[]>; confirmSkill(skill: SkillChoice): Promise<void>;
  setFocus(focus: Focus): Promise<void>; setLeague(league: string): Promise<void>; setResources(resources: Resources): Promise<void>;
  check(text: string): Promise<CheckAnswer>;
  shelve(text: string, replaceId?: string): Promise<void>; discard(id: string): Promise<void>;
  close(): Promise<void>;
}
function clipboardItem(text: string, last: string | null): string | null; // null untuk yang bukan item atau yang sama dengan terakhir
```

- [ ] **Step 1: Tulis tes yang gagal, dengan mesin asli dan folder sementara**

```ts
test("panduan maju langkah demi langkah", async () => { /* pob -> build -> character -> skill -> done */ });
test("skill harus dikonfirmasi sebelum cek item", async () => {
  assert.deepEqual(await a.check(ringFire30), { ok: false, message: "Pilih dulu skill utamamu di Karakterku." });
});
test("cek ring di build contoh memberi hasil per slot", async () => { /* ok, dua slot, angka after sama dengan reference.json */ });
test("LEWATI karena nilai dihitung sekali lagi dengan quality dan rune lama", async () => { /* TERGANTUNG dengan catatan */ });
test("build berubah: tampilan, riwayat, dan rak ikut baru", async () => { /* tulis swapped ke file yang sama; savedAt baru, history 2, nilai ring di rak berubah */ });
test("build rusak: data lama tetap tampil dengan pemberitahuan", async () => { /* notices berisi "belum bisa dibaca", character.info tetap */ });
test("skill pilihan hilang setelah impor", async () => { /* skillQuestion "missing", check ditolak sampai dijawab */ });
test("skill utama diganti di PoB", async () => { /* skillQuestion "changed-in-pob", hitungan tetap memakai pilihan lama sampai dijawab */ });
test("PoB diperbarui saat aplikasi terbuka", async () => { /* versi manifest berubah, file build berubah: choosePob dipanggil lagi, check tetap jalan */ });
test("angka mesin yang beda dari angka tersimpan diberitahukan", async () => { /* ubahPlayerStat Life 1.05: notices menyebut Life */ });
test("kode build ditempel sebagai cadangan", async () => { /* addFromCode lalu tetap ada setelah start ulang */ });
test("item rak yang rusak tidak menghentikan yang lain", async () => { /* satu ringBaseNgawur: note terisi, sisanya terhitung */ });
test("ganti versi item di rak", async () => { /* shelve dengan replaceId: jumlah tetap, teks baru */ });
test("boleh dibuang hanya tanda", async () => { /* LEWATI: canDiscard true, item tetap ada; SIMPAN: false */ });
test("pesan untuk teks yang bukan item dan base yang tidak dikenal", async () => { /* dua message berbeda, bahasa Indonesia */ });
test("isi clipboard yang bukan item tidak tersimpan di mana pun", async () => {
  assert.equal(clipboardItem("password-rahasia-123", null), null);
  assert.ok(!(await semuaFile(dataDir)).includes("password-rahasia-123"));
});
test("tidak ada file PoB dan build yang berubah", async () => { /* hashTree sebelum dan sesudah seluruh berkas tes ini */ });
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npm test`
Expected: FAIL, modul tidak ditemukan.

- [ ] **Step 3: Implementasikan**

`matched` hanya diminta kalau `needsMatched` benar. `canDiscard` berarti slot terbaik LEWATI pada karakter yang sekarang. Pesan error dipetakan dari `code` ke teks Indonesia di satu tabel; pesan teknis tidak ditampilkan. Karakter yang dihapus dari aplikasi tidak menghapus file PoB.

- [ ] **Step 4: Jalankan, pastikan lulus, commit**

Run: `npm test`
Expected: PASS.
`git commit -m "join engine, files, storage and rules"`

---

### Task 9: Jendela, Panduan awal, dan Karakterku

**Files:**
- Create: `app/main/{main,preload}.ts`, `app/ui/{index.html,app.tsx,styles.css}`, `app/ui/screens/{setup,character}.tsx`, `scripts/build-app.ts`
- Test: `tests/window.test.ts`

**Interfaces:**
- Consumes: `Assistant`, `View`.
- Produces: `window.assistant` lewat `contextBridge`, berisi metode `Assistant` yang sama ditambah `onView(listener)`, `onClipboardItem(listener)`, dan `openLink("pob-release" | "poe-site")`.
- Produces, argumen untuk tes: `--data-dir`, `--app-data`, `--documents`.

- [ ] **Step 1: Pasang paket dan tulis tes yang gagal**

`npm install -D electron@45.8.2 esbuild@0.28.2 preact@11.3.0 playwright-core@1.66.1`. Unduhan Electron sekitar 159 MB.

```ts
test("pertama dibuka tanpa PoB: cara memasang terlihat", async () => { /* teks "Pasang Path of Building PoE2", tombol ke halaman rilis */ });
test("dari memilih karakter sampai Karakterku", async () => {
  // pilih reference, konfirmasi Ice Strike; layar berisi Life, "DPS dihitung untuk skill Ice Strike", "Data per"
});
test("jendela tertutup rapat", async () => {
  // process dan require tidak ada di halaman; navigasi ke https://example.com ditolak; window.open ditolak
});
test("bisa dipakai dengan keyboard saja", async () => { /* Tab dan Enter dari Panduan awal sampai Karakterku; elemen fokus selalu punya outline */ });
test("setiap kontrol punya nama dan setiap isian punya label", async () => { /* semua button, input, textarea, select lewat accessibility tree */ });
test("warna tema memenuhi kontras", () => { /* pasangan warna dari styles.css: teks 4,5, garis kontrol 3 */ });
test("tidak ada permintaan jaringan", async () => { /* session.webRequest mencatat 0 permintaan selain file: */ });
test("semua proses mesin berhenti setelah jendela ditutup", async () => { /* pid pobhost sudah tidak ada */ });
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npm test`
Expected: FAIL, `app/dist/main.js` tidak ada.

- [ ] **Step 3: Implementasikan**

- `contextIsolation`, `sandbox`, tanpa `nodeIntegration`, CSP `default-src 'self'`. Semua permintaan selain `file:` diblokir. `openLink` hanya menerima dua nama di atas.
- Jendela awal 1100×800, paling kecil 480×600. Di bawah 760 px daftar menu pindah ke atas dan baris Rak bertumpuk, tanpa bagian yang terpotong.
- Satu aplikasi saja: `requestSingleInstanceLock`; membuka lagi memunculkan jendela yang ada.
- `app.setName("Asisten PoE2")` sebelum `userData` dipakai.
- Layar mengikuti mockup 1 dan 2. Panduan memuat langkah impor dari `packaging/BACA DULU.txt` bagian 2, dan tulisan bahwa centang bawaan di layar impor PoB dibiarkan. Pilihan skill menampilkan DPS dari `skillDps`, dan "PoB tidak punya angka DPS-nya" untuk `null`.

- [ ] **Step 4: Jalankan, pastikan lulus, lihat layarnya, commit**

Run: `npm test`
Expected: PASS. Ambil tangkapan layar Panduan awal dan Karakterku, lalu bandingkan dengan mockup, juga pada lebar jendela 900 px dan skala Windows 150%.
`git commit -m "show the guide and the character"`

---

### Task 10: Cek item, Rak, dan Resource

**Files:**
- Create: `app/ui/screens/{check,shelf,resources}.tsx`
- Modify: `app/ui/app.tsx`, `app/main/main.ts`
- Test: `tests/window.test.ts`

**Interfaces:**
- Consumes: `window.assistant`, `clipboardItem`.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test("item di clipboard terisi dan dinilai saat jendela aktif", async () => {
  // clipboard berisi ringFire30, jendela difokuskan: pindah ke Cek item, putusan tampil dalam 3 detik
});
test("clipboard tidak dibaca saat jendela tidak aktif", async () => { /* clipboard.readText disadap: 0 panggilan sebelum fokus */ });
test("layar kosong, menghitung, dan gagal sesuai mockup 7", async () => { /* hasil diumumkan lewat role="status", kesalahan lewat role="alert", teks di kotak tetap ada */ });
test("teks biasa di clipboard tidak mengubah layar", async () => { /* kotak tetap kosong, tab tidak pindah */ });
test("rincian menampilkan semua slot, alasan paling banyak tiga", async () => { /* ringFire30: kolom "Di Ring 1" dan "Di Ring 2" */ });
test("fokus diganti: putusan dihitung ulang", async () => { /* ringFire30, Lebih sakit lalu Lebih tahan: angka Nilai berbeda, build tidak dimuat ulang */ });
test("simpan ke Rak, ganti versi, hapus dengan konfirmasi", async () => { /* helmTanpaQuality diganti helmQuality10: tetap 1 item; batal menghapus: tetap 1; setuju: 0 */ });
test("resource diisi per league dan tetap ada setelah dibuka lagi", async () => { /* angka negatif dan huruf ditolak; kosong boleh */ });
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npm test`
Expected: FAIL pada tes baru.

- [ ] **Step 3: Implementasikan mockup 3 sampai 7**

Clipboard dibaca di proses utama hanya pada peristiwa `browser-window-focus`. Hasil yang terlambat untuk teks lama dibuang. Selama menghitung, layar menampilkan "Menghitung..." dan tetap bisa dipakai.

- [ ] **Step 4: Jalankan, pastikan lulus, lihat layarnya, commit**

Run: `npm test`
Expected: PASS. Tangkapan layar dibandingkan dengan mockup 3 sampai 7, lalu layar Task 9 dan 10 diperiksa sekali dengan skill `ui-ux-pro-max`. Saran untuk HP dan animasi hias tidak dipakai.
`git commit -m "check items, keep a shelf and note resources"`

---

### Task 11: Zip dan pemeriksaan di laptop pemilik

**Files:**
- Create: `scripts/package-app.ts`, `packaging/BACA DULU APLIKASI.txt`
- Modify: `CLAUDE.md`, `package.json` (`"package": "node scripts/package-app.ts"`)
- Test: `tests/package.test.ts`

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test("paket berisi semua yang dibutuhkan dan tidak lebih", async () => {
  // ada: Asisten PoE2.exe, pobhost.exe, engine/lua, engine/vendor/LICENSE.md, reference.xml, reference.json, BACA DULU
  // tidak ada: .dev, tests, node_modules, build atau nama karakter pemilik, alamat email
});
test("aplikasi dari paket menyala dan menilai ring contoh", async () => { /* exe hasil paket, folder sementara, nama folder memakai spasi dan é */ });
```

- [ ] **Step 2: Implementasikan dan jalankan**

`npm install -D @electron/packager@20.3.1`. Zip dibuat dengan `tar -a -c -f`, yang sudah ada di Windows.
Run: `npm run package; npm test`
Expected: PASS, `dist/asisten-poe2.zip` ada.
`git commit -m "package the app as a zip"`

- [ ] **Step 3: Pemeriksaan bersama pemilik**

1. Pemilik mengekstrak zip lewat File Explorer dan membuka aplikasinya sendiri. Kalau Windows atau antivirus menahannya, berhenti dan jangan mematikan pengaman.
2. Pemilik menekan Ctrl+C pada tiga item dari game: senjata, ring, dan armour.
3. Untuk ketiganya, item dipasang juga di jendela PoB pada **salinan** build, dengan pilihan PoB untuk menaikkan quality dan menyalin rune dimatikan. Life, resist, dan DPS harus sama dengan aplikasi, selain pembulatan.
4. Empat build asli dari class lain: pemilik membukanya di PoB 0.28.1 dan menyimpannya, supaya angkanya berasal dari jendela PoB. Tes mesin harus menulis "cocok" untuk semuanya, termasuk satu build minion. Kalau build itu tidak tersedia, tulis bahwa syarat lima class **belum** terpenuhi.
5. Hash folder PoB dan Builds sebelum dan sesudah sama, selain yang diubah PoB sendiri.

- [ ] **Step 4: Catat hasilnya**

Tulis hasil dan yang belum terbukti di `CLAUDE.md`, lalu commit.
`git commit -m "record what was checked on the player's laptop"`

---

## Daftar "Dibawa ke Tahap 1" dan tempatnya

| Dari catatan Tahap 0 | Tempat |
|---|---|
| Batas resist, efek item lama, syarat level dan atribut, shield ikut lepas, skill dan weapon set | Task 2, 3, 4 |
| Kecepatan rak, membersihkan memori di antara cek | Task 5 |
| `stop()` tanpa batas waktu, jendela konsol tersembunyi | Task 1 |
| JSON bersarang | Task 3 |
| Folder PoB untuk PoE1 | Task 6 |
| Item yang ditukar dicocokkan dengan jendela PoB, lima build | Task 11 |
| `Settings.xml` pemain tidak dibaca mesin | Tidak diubah. Angka yang beda dari file diberitahukan (Task 8) |
| Selisih NaN tampil 0 dan 0 | Tidak diubah. Nama stat-nya tetap diberitahukan (Task 8) |
| Teks ganda di `pobhost.c`, `host.home()`, tes `Life * 1.05`, dua file diseret ke ikon | Tidak dikerjakan. Hanya menyangkut program tes Tahap 0 |
