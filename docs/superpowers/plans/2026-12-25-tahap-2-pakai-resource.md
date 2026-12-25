# Tahap 2: Pakai Resource Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pemain mengisi currency, essence, dan rune yang ia punya, lalu aplikasi menampilkan paling banyak tiga langkah craft yang dihitung untuk gear dan item di Rak, plus satu petunjuk apa yang dicari saat grinding.

**Architecture:** Mesin mendapat metode baru yang mencoba perubahan item dengan kalkulator cepat PoB (`GetMiscCalculator`), sekitar 10 ms per percobaan. Cara kerja tiap currency ada di satu file aturan bersumber, dan penyusunan langkah adalah fungsi TypeScript murni. Kelas `CraftAdvisor` menjalankannya di latar belakang, lalu menghitung ulang langkah yang akan ditampilkan dengan cara Tahap 1 (benar-benar memakai item) sebelum pemain melihatnya.

**Tech Stack:** Sama dengan Tahap 1. Tidak ada paket atau unduhan baru.

**Spec:** `docs/superpowers/specs/2026-12-25-poe2-helper-design.md`, bagian 2, 3, 5.1 (resource), 5.4, 6, dan 9. [Keputusan Tahap 1](../notes/2026-12-25-tahap-1-keputusan.md) berlaku untuk kode yang sudah ada.

**Mockup:** `docs/superpowers/mockups/2026-12-25-tahap-2.html`. Susunan layar dan teksnya mengikuti file ini.

**Di luar tahap ini:** Beli, Tanya Claude, jewel, flask, charm, rencana beberapa langkah sekaligus, serta currency yang tidak ada di daftar resource (Greater dan Perfect Orb, omen, Artificer's Orb, Transmutation, Augmentation).

## Yang sudah dibuktikan sebelum rencana ini ditulis

Dicoba pada build Monk pemilik dengan PoB 0.28.1, 25 Des 2026:

- Build hasil impor dan teks *Advanced Mod Descriptions* memuat prefix dan suffix, jadi tempat kosong diketahui.
- 100 percobaan di enam slot selesai dalam 1,0 detik. Hasil kalkulator cepat sama dengan `compareItem` di keenam slot.
- Rune, essence, Regal, Exalted, dan item dasar bisa dihitung. Semua angka di mockup berasal dari percobaan ini, kecuali yang ditandai ilustrasi.

## Aturan currency dan sumbernya

Dicek 25 Des 2026 untuk patch 1.0.1. [Catatan patch 1.0.0](https://poe2db.tw/Version_1.0.0) dan [1.0.1](https://poe2db.tw/Version_1.0.1) tidak mengubah ketujuh orb ini. Teks aturannya dari halaman item di `https://poe2db.tw/us/<Nama_Item>`.

| Resource | Dipakai ke | Yang terjadi | Bisa merusak |
|---|---|---|---|
| Rune dan augment lain | Senjata atau armour dengan soket | Mengisi soket. Isi lama hilang dan tidak bisa diambil lagi | Tidak |
| Essence Lesser, biasa, Greater | Magic | Jadi rare, ditambah satu stat yang pasti | Tidak |
| Regal Orb | Magic | Jadi rare, efek lama tetap, tambah satu stat acak | Tidak |
| Exalted Orb | Rare, paling banyak enam efek | Tambah satu stat acak | Tidak |
| Orb of Alchemy | Normal atau magic | Jadi rare dengan empat stat acak, efek lama tidak dipertahankan | Magic: ya |
| Essence Perfect, Hysteria, Delirium, Horror, Insanity | Rare | Satu efek acak hilang, ditambah satu stat yang pasti | Ya |
| Chaos Orb | Rare | Satu efek acak hilang, tambah satu stat acak | Ya |
| Orb of Annulment | Magic atau rare | Satu efek acak hilang | Ya |
| Divine Orb | Semua item | Angka semua efek diacak lagi di dalam rentangnya | Ya |
| Vaal Orb | Semua item | Berubah tak terduga dan tidak bisa diubah lagi | Ya |

Peluang tidak pernah disebut: poe2db sendiri menulis bahwa bobot stat tidak bisa diambil dari file game, dan data PoB hanya berisi 0 atau 1.

## Keputusan yang diambil rencana ini

| Hal | Keputusan |
|---|---|
| Letak saran | Di layar Resource yang sudah ada, di bawah isiannya. Pemain mengisi jumlah dan langsung melihat gunanya. |
| "Ganti item" | Ditampilkan sebagai satu kotak terpisah, "Sambil grinding, cari ini", di luar batas tiga langkah, karena tidak memakai resource. Menurut urutan di spec, saran ini akan hampir selalu tersingkir. |
| Berguna atau tidak | Langkah ditampilkan kalau menaikkan nilai minimal 1%. Untuk yang acak: kalau minimal satu jenis stat menaikkan nilai 1% bahkan di angka terendahnya. |
| Urutan yang acak | Menurut berapa bagian jenis stat yang berguna, lalu nilai tertinggi. Selalu diberi keterangan bahwa itu bukan peluang. |
| Satu item, satu langkah | Tidak ada dua langkah untuk item yang sama, karena setelah langkah pertama hitungannya berubah. |
| Batas belanja | 25% dari jumlah currency itu, dibulatkan ke bawah, paling sedikit 1. Bisa diubah ke 10, 25, 50, atau 100%. |
| Kapan berhenti | Rune, essence, Regal, Alchemy: sekali. Exalted: tempat kosong habis atau batas belanja tercapai. Chaos, Annulment, Divine: nilai mencapai +3% atau batas belanja tercapai. |
| Vaal Orb | Tidak pernah disarankan, dengan alasannya, karena hasilnya tidak bisa dihitung. |
| Essence dan stat yang sudah ada | Kalau item sudah punya stat dari kelompok yang sama, atau sisi prefix/suffix-nya penuh, essence itu tidak disarankan. Sumbernya tidak menjelaskan apa yang terjadi. |
| Item yang tempat kosongnya tidak terbaca | Tidak dihitung untuk Exalted, Regal, Chaos, dan essence. Pemain diminta menyalakan Advanced Mod Descriptions. Rune tetap dihitung. |
| Item dasar "Runeforged" | Tidak disebut di petunjuk grinding, karena itu hasil craft, bukan drop. |

## Global Constraints

- Semua Global Constraints Tahap 1 berlaku, termasuk: hanya membaca file PoB, tidak menyentuh game, tanpa internet, teks Indonesia dengan istilah game Inggris, angka dengan koma desimal, keterbacaan dan keyboard.
- "Aplikasi mengarang angka, peluang, atau harga" berarti gagal. Kata "peluang" hanya boleh muncul di kalimat "Peluang tiap stat tidak diketahui".
- "Dengan resource yang ada, pemain mendapat maksimal tiga langkah berikutnya yang jelas."
- "Setiap saran memuat: kondisi sekarang, langkah, biaya dari resource yang ada, hasil yang dihitung, risiko, dan kapan berhenti."
- "Langkah yang bisa merusak item hanya disarankan untuk item di rak, dengan peringatan. Untuk gear yang sedang dipakai, langkah itu hanya muncul kalau pemain memintanya."
- "Kalau aturan belum dicek untuk patch terbaru, saran tetap muncul dengan label 'aturan dari patch X, cek dulu di game', dan langkah yang bisa merusak item disembunyikan."
- Batas angka ditambahkan ke `app/core/thresholds.json`: `"craft": { "useful": 1, "share": 25, "max": 3 }`.
- Angka yang ditampilkan selalu dari hitungan dengan benar-benar memakai item. Kalkulator cepat hanya untuk memilih.
- Cek item pemain selalu didahulukan. Satu permintaan craft ke mesin paling lama 0,5 detik (paling banyak 40 percobaan).
- Item corrupted, mirrored, dan sanctified tidak pernah diberi saran. Item unique hanya untuk aturan yang menyebut `UNIQUE`: augment dan Divine.

## Review Focus

1. Resource kosong, atau hanya berisi currency yang tidak berguna sekarang: ada penjelasan, bukan layar kosong. (Task 3 dan 6)
2. Karakter diperbarui atau item Rak diganti saat saran sedang dihitung: saran lama tidak pernah tampil untuk gear baru. (Task 5)
3. Item dengan efek yang tidak dibaca PoB, atau stat yang tidak berpengaruh pada nilai seperti Rarity: ditulis "tidak masuk nilai", bukan "tidak berguna". (Task 3)
4. File aturan yang diimpor rusak, atau lebih tua dari bawaan: ditolak dengan alasan, dan aturan lama tetap dipakai. (Task 2 dan 5)
5. Karakter level tinggi dengan item enam efek, soket penuh, dan Chaos Inoculation: tetap selesai dalam beberapa detik dan tanpa `NaN` atau angka tak terbatas di layar. (Task 1 dan 7)

## Struktur file

| File | Tanggung jawab |
|---|---|
| `engine/lua/craft.lua` | Membaca tempat kosong, daftar stat yang mungkin, dan mencoba perubahan item |
| `app/core/craft-rules.json` | Aturan tiap currency, dengan sumber, tanggal cek, dan patch |
| `app/core/craft-rules.ts` | Memeriksa file aturan dan membandingkan versi patch |
| `app/core/craft.ts` | Menyusun percobaan, menilai hasilnya, dan memilih tiga langkah |
| `app/crafts.ts` | `CraftAdvisor`: menjalankan semuanya di latar belakang |
| `app/ui/screens/crafts.tsx` | Kartu langkah dan kotak grinding |
| Diubah | `engine/lua/{api,bridge}.lua`, `app/engine/service.ts`, `app/assistant.ts`, `app/data/store.ts`, `app/core/types.ts`, `app/main/{main,contract}.ts`, `app/ui/screens/resources.tsx`, `app/ui/styles.css` |

---

### Task 1: Mesin bisa mencoba perubahan item

**Files:**
- Create: `engine/lua/craft.lua`, `tests/craft-engine.test.ts`
- Modify: `engine/lua/api.lua` (memuat `craft.lua` dan memberi akses ke build yang dimuat), `app/engine/service.ts`, `app/core/types.ts`, `tests/fixtures/items.ts`

**Interfaces:**
- Produces, di `types.ts`:

```ts
type Side = "Prefix" | "Suffix";
type CraftTarget = {
  id: string;                      // "worn:Boots" atau "shelf:<id>"
  slot: string;                    // untuk item Rak: slot yang paling baik menurut kalkulator cepat
  itemName: string; rarity: "NORMAL" | "MAGIC" | "RARE" | "UNIQUE" | "RELIC";
  isLocked: boolean;               // corrupted, mirrored, atau sanctified
  isUsable: boolean;               // syarat terpenuhi dan skill utama bisa dipakai
  sockets: (string | null)[];      // nama rune, null kalau kosong
  open: Record<Side, number> | null; // magic dan normal: tempat kosong setelah jadi rare. null: prefix dan suffix-nya tidak terbaca
  mods: { text: string; side: Side; isFixed: boolean }[]; // isFixed: fractured
};
type PoolEntry = { group: string; side: Side; low: { modId: string; text: string }; high: { modId: string; text: string } };
type Change = {
  rune?: { socket: number; name: string };
  remove?: number[];               // nomor di `mods`, mulai 0
  add?: { modId: string; roll: 0 | 1 }[];
  reroll?: 0 | 1;                  // semua angka ke batas bawah atau atas
};
type Trial = { target: string; change: Change };
type EssenceMod = { modId: string; group: string; side: Side; low: string; high: string };
type TrialResult = { before: Stats; after: Stats; dps: { before: Dps; after: Dps }; resistCaps: SlotResult["resistCaps"];
  unmet: Unmet[]; skillBlocked: string | null } | { error: string };
```

- Produces, protokol: `craftTargets {shelf: {id, text}[]}` → `CraftTarget[]`; `craftPool {target}` → `PoolEntry[]`; `craftEssences {target}` → `Record<string, EssenceMod>`, menurut nama essence; `craftRunes {target}` → `string[]`; `tryCrafts {trials: Trial[], exact?: boolean}` → `TrialResult[]`.
- Produces, `EngineService`: metode bernama sama, semuanya `later`, dan gagal dengan `superseded` kalau build berganti.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test("tempat kosong dibaca dari build impor dan dari teks advanced", async () => {
  const t = await targets(denganRingCrafted, [{ id: "a", text: ringAdvanced }, { id: "b", text: ringFire30 }]);
  assert.deepEqual(cari(t, "worn:Ring 2").open, { Prefix: 1, Suffix: 1 });
  assert.deepEqual(cari(t, "shelf:a").open, { Prefix: 3, Suffix: 2 });
  assert.equal(cari(t, "shelf:b").open, null);       // teks biasa: tidak menebak
});
test("stat yang mungkin: hanya sisi yang kosong, item level cukup, kelompok yang belum ada", async () => { /* ring itemLevel 8: tidak ada Strength2 (level 11); FireResist sudah ada: tidak muncul */ });
test("hasil percobaan sama dengan menempel item jadinya", async () => {
  // untuk rune, tambah, hapus, dan reroll: tryCrafts, tryCrafts exact, dan compareItem dari teks item jadinya memberi angka yang sama
});
test("rune di soket terisi mengganti yang lama", async () => { /* helmQuality10DenganRune: Desert Rune diganti Lesser Glacial Rune: Fire -14, Cold +10 */ });
test("satu percobaan yang gagal tidak menggagalkan yang lain", async () => { /* modId ngawur: { error }, sisanya terisi */ });
test("40 percobaan selesai di bawah 1,5 detik dan build tidak berubah", async () => { /* save sebelum dan sesudah sama */ });
test("max hit tak terbatas dan DPS kosong tetap berupa angka atau null", async () => { /* Chaos Inoculation, Herald of Ice */ });
```

`denganRingCrafted` memakai Ring 2 dengan baris `Crafted: true`, `Prefix:`, dan `Suffix:` seperti yang ditulis PoB saat mengimpor: dua prefix dan dua suffix.

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `node_modules/node/bin/node.exe --test tests/craft-engine.test.ts`
Expected: FAIL, `unknown_method`.

- [ ] **Step 3: Implementasikan**

- Item jadi disusun dari `item:BuildRaw()` tanpa baris `Crafted`, `Prefix`, dan `Suffix`, dengan header rare yang memakai `item.baseName`. Stat baru ditambahkan sebagai baris dari `itemLib.applyRange(baris, roll)`.
- Kelompok stat dari `mod.group`, sisi dari `mod.type`, syarat `mod.level <= item.itemLevel`, dan `item:GetModSpawnWeight(mod) > 0`. `low` adalah tier dengan level terendah di angka terendah; `high` tier tertinggi di angka tertinggi.
- Cepat: `build.calcsTab:GetMiscCalculator()` dengan `{ repSlotName, repItem }`. `exact`: `wear` lalu `reload` dari Tahap 1.
- Rune: `item.runes[socket]`, `UpdateRunes()`, `BuildAndParseRaw()`.

- [ ] **Step 4: Jalankan, pastikan lulus, commit**

Run: `npm test`
Expected: PASS.
`git commit -m "try crafts on an item with PoB's fast calculator"`

---

### Task 2: File aturan currency

**Files:**
- Create: `app/core/craft-rules.json`, `app/core/craft-rules.ts`, `tests/craft-rules.test.ts`

**Interfaces:**
- Produces:

```ts
type Action = "socket" | "upgrade-keep" | "upgrade-discard" | "add" | "replace" | "remove" | "reroll" | "corrupt";
type CraftRule = { resource: string; action: Action; rarities: CraftTarget["rarity"][]; adds: number; isGuaranteed: boolean;
  isRisky: boolean; text: string; source: string };
type CraftRules = { patch: string; checked: string /* YYYY-MM-DD */; rules: CraftRule[] };
function parseRules(json: string): CraftRules;                 // melempar AppError "bad_rules" dengan alasan
function ruleFor(rules: CraftRules, resource: string): CraftRule | null;
function isOutdated(rules: CraftRules, gamePatch: string): boolean; // "1.0.1" < "1.0.2", "1.0.0" < "1.0.0c" < "1.0.1"
function newestRules(bundled: CraftRules, imported: CraftRules | null): CraftRules; // menurut `checked`
```

- `resource` untuk essence memakai awalan: `"Lesser Essence"`, `"Essence of"`, `"Greater Essence"`, `"Perfect Essence"`, dan nama lengkap untuk Hysteria, Delirium, Horror, Insanity. Augment memakai `"augment"`. `ruleFor` mencari nama lengkap dulu, lalu awalan terpanjang.

- [ ] **Step 1: Tulis tes yang gagal**

Setiap baris tabel "Aturan currency dan sumbernya" menjadi satu pemeriksaan pada file bawaan: `action`, `rarities`, `isRisky`. Ditambah:

```ts
test("setiap aturan punya sumber https dan teks, file punya patch dan tanggal", () => {});
test("file yang rusak ditolak dengan alasan", () => {
  for (const [ubah, alasan] of [[(r) => delete r.patch, /patch/], [(r) => (r.rules[0].action = "sulap"), /action/], [(r) => (r.rules[0].source = "kata teman"), /source/]]) { /* bad_rules */ }
});
test("versi patch dibandingkan dengan benar", () => { /* tiga pasang di atas, dan versi yang sama tidak kedaluwarsa */ });
test("aturan impor yang lebih tua tidak dipakai", () => {});
test("Essence of Hysteria tidak mengikuti aturan Essence biasa", () => {});
```

- [ ] **Step 2: Jalankan, pastikan gagal.** Run: `node_modules/node/bin/node.exe --test tests/craft-rules.test.ts`. Expected: FAIL, modul tidak ditemukan.
- [ ] **Step 3: Tulis file aturan dan `craft-rules.ts`.** Isi `text` dan `source` dari tabel di atas; `patch` "1.0.1", `checked` "2026-12-25".
- [ ] **Step 4: Jalankan, pastikan lulus, commit.** `git commit -m "write down what each currency does, with its source"`

---

### Task 3: Menyusun dan memilih langkah

**Files:**
- Create: `app/core/craft.ts`, `tests/craft.test.ts`
- Modify: `app/core/thresholds.json`, `app/core/verdict.ts` (mengekspor `weigh` dan `listDifferences`)

**Interfaces:**
- Consumes: `CraftTarget`, `PoolEntry`, `Trial`, `TrialResult`, `CraftRules`, `Resources`, `Focus`.
- Produces:

```ts
type CraftOptions = { focus: Focus; share: 10 | 25 | 50 | 100; allowRiskyWorn: boolean; isOutdated: boolean };
type Material = { targets: CraftTarget[]; pools: Record<string, PoolEntry[]>; essences: Record<string, Record<string, EssenceMod>>; runes: Record<string, string[]> };
type Candidate = { id: string; target: CraftTarget; resource: string; rule: CraftRule; uses: number; trials: { label: string; low: number; high: number }[]; requests: Trial[] };
type Suggestion = {
  id: string; kind: "certain" | "random" | "risky"; resource: string; targetId: string;
  title: string; subtitle: string; score: { low: number; high: number };
  facts: { now: string; result: string; cost: string; risk: string; stop: string };
  outcomes: { text: string; low: number; high: number; isCounted: boolean }[]; // kosong untuk yang pasti
};
function listCandidates(material: Material, resources: Resources, rules: CraftRules, options: CraftOptions): Candidate[];
function judge(candidate: Candidate, results: TrialResult[], options: CraftOptions): Suggestion | null; // null: tidak berguna
function choose(suggestions: Suggestion[]): Suggestion[];      // paling banyak 3
function notAdvised(resources: Resources, rules: CraftRules): string | null; // kalimat tentang Vaal
```

- [ ] **Step 1: Tulis tes yang gagal**

Dengan `Material` dan `TrialResult` buatan. Setiap baris satu tes:

| Keadaan | Hasil |
|---|---|
| Lesser Body Rune 1, soket Boots terisi Lesser Storm Rune, nilai +2,3 | `certain`, biaya "1 dari 1 Lesser Body Rune", risiko "Lesser Storm Rune yang lama hilang", berhenti "Cukup sekali" |
| Rune yang sama cocok di Boots (+2,3) dan Body Armour (+1,9) | satu saran, Boots |
| Rune yang butuh level di atas karakter | tidak disarankan |
| Essence Lesser ke ring magic, +2,0 sampai +3,0 | `certain`, nilai rentang, hasil menyebut "+20 sampai +29" |
| Essence ke ring rare, atau ke ring yang sudah punya kelompok stat itu | tidak disarankan |
| Exalted 3, satu prefix kosong, 6 jenis, 5 berguna | `random`, `uses` 1, "5 di antaranya menaikkan nilai minimal 1%", berhenti karena tempatnya penuh |
| Exalted 3, tiga tempat kosong, batas 25% | `uses` 1, berhenti karena batas belanja |
| Exalted 40, tiga tempat kosong, batas 25% | `uses` 3 |
| Exalted, semua jenis di bawah 1% | tidak disarankan |
| Regal ke rare, Exalted ke rare dengan enam efek | tidak disarankan |
| Chaos 6, item di Rak | `risky`, biaya "1 dari 6", rentang dari kehilangan efek terbaik sampai hasil terbaik |
| Chaos, gear yang dipakai, `allowRiskyWorn` false lalu true | tidak ada, lalu ada |
| Chaos, item di Rak, `isOutdated` | tidak ada |
| Perfect Essence, sisi stat-nya penuh | tidak disarankan |
| Annulment dan Divine ke item di Rak | rentang dari percobaan hapus satu per satu, dan dari semua angka terendah sampai tertinggi |
| Efek fractured | tidak pernah masuk percobaan hapus |
| Alchemy ke item normal di Rak, lalu ke item magic | `random`, lalu `risky` |
| Item corrupted | tidak ada langkah apa pun |
| Tempat kosong tidak terbaca (`open` null) | hanya rune yang dihitung |
| Item Rak yang `isUsable` false | tidak ada langkah |
| Stat tanpa pengaruh pada nilai | `isCounted` false, ditulis "tidak masuk nilai" |
| Pasti +1,2, acak sampai +16, berisiko sampai +30 | urutan pasti, acak, berisiko |
| Empat saran, dua untuk item yang sama | paling banyak tiga, satu per item |
| Vaal 5 | tidak pernah jadi saran; `notAdvised` menyebut alasannya |
| Resource kosong | `listCandidates` kosong |

Satu tes tambahan memeriksa semua teks yang dihasilkan: tidak ada `NaN`, `Infinity`, "undefined", dan kata "peluang" hanya di kalimat yang diizinkan.

- [ ] **Step 2: Jalankan, pastikan gagal.** Run: `node_modules/node/bin/node.exe --test tests/craft.test.ts`. Expected: FAIL, modul tidak ditemukan.
- [ ] **Step 3: Implementasikan.**
  - Nilai memakai `weigh` dari Tahap 1, dibanding gear yang sekarang dipakai di slot itu.
  - Percobaan untuk Chaos dan Perfect Essence: hapus tiap efek yang boleh hilang, lalu tambah `high` tiap kelompok yang mungkin. Nilai terendah adalah hapus tanpa tambahan yang berguna.
  - Alchemy: terendah adalah item dasar tanpa stat, tertinggi adalah empat stat terbaik yang boleh bersama (paling banyak tiga per sisi).
  - `uses = min(tempat kosong atau 1, max(1, floor(jumlah × share / 100)))`.
- [ ] **Step 4: Jalankan, pastikan lulus, commit.** `git commit -m "choose at most three crafts from what the player has"`

---

### Task 4: Petunjuk grinding

**Files:**
- Modify: `engine/lua/craft.lua`, `app/core/craft.ts`, `app/engine/service.ts`
- Test: `tests/craft-engine.test.ts`, `tests/craft.test.ts`

**Interfaces:**
- Produces, protokol: `craftBases {slot}` → `BaseOption[]`, dengan `type BaseOption = { base: string; after: TrialResult; stats: { text: string; after: TrialResult }[] }`, dua dasar terbaik menurut kalkulator cepat, masing-masing dengan semua kelompok stat di angka terendah tier tertingginya.
- Produces: `type GrindHint = { slot: string; worn: string | null; base: string; score: number; stats: string[] /* tepat 3 */ }`; `function pickHint(perSlot: { slot: string; worn: string | null; options: BaseOption[] }[], focus: Focus): GrindHint | null`.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test("dasar yang ditawarkan bisa dipakai karakter dan bukan Runeforged", async () => { /* level dan atribut terpenuhi, nama tidak diawali "Runeforged" */ });
test("senjata hanya dari jenis yang bisa dipakai skill utama", async () => { /* Ice Strike: hanya quarterstaff */ });
test("slot dengan perbaikan terbesar yang dipilih, dengan tiga stat", () => {});
test("tidak ada petunjuk kalau semua gear sudah lebih baik dari dasar terbaik plus satu stat", () => {});
```

- [ ] **Step 2: Jalankan, pastikan gagal.** Expected: FAIL, `unknown_method`.
- [ ] **Step 3: Implementasikan.** Dasar dari `data.itemBases` dengan `type` yang sama, tidak `hidden`, `req` terpenuhi. Item level stat memakai level karakter, karena level area pemain tidak diketahui. Dihitung satu slot per permintaan.
- [ ] **Step 4: Jalankan, pastikan lulus, commit.** `git commit -m "say what to look for while grinding"`

---

### Task 5: Saran dihitung di latar belakang

**Files:**
- Create: `app/crafts.ts`, `tests/crafts.test.ts`
- Modify: `app/assistant.ts`, `app/data/store.ts`, `app/core/types.ts`, `app/core/messages.ts`, `tests/store.test.ts`

**Interfaces:**
- Consumes: Task 1 sampai 4, `EngineService`.
- Produces:

```ts
type CraftView = { status: "empty" | "busy" | "ready"; suggestions: Suggestion[]; hint: GrindHint | null; notAdvised: string | null;
  unreadable: string[] /* nama item yang tempat kosongnya tidak terbaca */;
  rules: { patch: string; checked: string; sources: string[]; isOutdated: boolean }; gamePatch: string; share: CraftOptions["share"]; allowRiskyWorn: boolean };
type CraftInput = { info: BuildInfo; focus: Focus; shelf: { id: string; text: string }[]; resources: Resources; rules: CraftRules; options: CraftOptions } | null; // null: belum ada karakter
class CraftAdvisor { constructor(service: EngineService, onChange: () => void); update(input: CraftInput): void; readonly view: CraftView; idle(): Promise<void> }
// Assistant
markDone(suggestionId: string): Promise<Answer>;   // mengurangi resource sebanyak `uses`
undoDone(): Promise<void>;                          // mengembalikan pengurangan terakhir
setCraftOptions(options: { share?: number; allowRiskyWorn?: boolean; gamePatch?: string }): Promise<Answer>;
importRules(json: string): Promise<Answer>;
```

- `State` mendapat `craft?: { share, allowRiskyWorn, gamePatch }`. `schema` tetap 1; field yang tidak ada diisi bawaan saat dibuka. Aturan impor disimpan di `craft-rules.json` di folder data.

- [ ] **Step 1: Tulis tes yang gagal, dengan mesin asli**

```ts
test("mengisi resource memunculkan saran dengan angka yang benar-benar dipakai", async () => { /* angka saran sama dengan compareItem dari item jadinya */ });
test("cek item pemain tidak menunggu saran", async () => { /* check selesai di bawah 3 detik selama saran dihitung */ });
test("karakter berubah di tengah hitungan: saran lama tidak pernah tampil", async () => { /* setiap view: suggestions milik savedAt yang sama */ });
test("saran yang gagal di hitungan pasti diganti kandidat berikutnya", async () => {});
test("sudah kulakukan mengurangi resource, batalkan mengembalikannya", async () => { /* 3 -> 2 -> 3 */ });
test("patch game lebih baru dari aturan: langkah berisiko hilang dan labelnya muncul", async () => {});
test("aturan impor: rusak ditolak, lebih tua ditolak, lebih baru dipakai dan bertahan setelah dibuka lagi", async () => {});
test("data Tahap 1 tanpa field craft tetap terbuka", async () => {});
test("tanpa skill utama atau PoB: status empty, tidak ada error", async () => {});
```

- [ ] **Step 2: Jalankan, pastikan gagal.** Expected: FAIL, modul tidak ditemukan.
- [ ] **Step 3: Implementasikan.** `update` menunggu 300 ms tanpa perubahan sebelum mulai, supaya mengetik angka tidak memicu hitungan berulang. Permintaan dipecah 40 percobaan. Tiga teratas dihitung ulang dengan `exact`; yang nilainya jatuh di bawah batas dibuang dan kandidat berikutnya dicoba.
- [ ] **Step 4: Jalankan, pastikan lulus, commit.** `git commit -m "advise on crafts in the background"`

---

### Task 6: Layar

**Files:**
- Create: `app/ui/screens/crafts.tsx`, `tests/window-crafts.test.ts`
- Modify: `app/ui/screens/resources.tsx`, `app/ui/styles.css`, `app/main/{main,contract}.ts`

**Interfaces:**
- Produces, `window.assistant`: metode Task 5, dan `chooseRulesFile()` yang membuka dialog file lalu memanggil `importRules`. `openLink` juga menerima `"craft-source:<nomor>"`, dan hanya membuka alamat `https://poe2db.tw/` atau `https://www.pathofexile.com/` dari aturan yang sedang dipakai.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test("mengisi Lesser Body Rune memunculkan kartu dengan lima keterangannya", async () => { /* Sekarang, Hasil, Biaya, Risiko, Berhenti */ });
test("Lihat kemungkinan menampilkan semua jenis stat dan kalimat tentang peluang", async () => {});
test("Sudah kulakukan, lalu Batalkan", async () => {});
test("langkah berisiko muncul hanya setelah kotaknya dicentang, dengan peringatan", async () => {});
test("keadaan kosong, tidak ada langkah, dan aturan lama sesuai mockup 3", async () => {});
test("patch game dan batas belanja bisa diubah, dan tetap ada setelah dibuka lagi", async () => {});
test("tautan sumber hanya membuka alamat dari file aturan", async () => {});
test("kontrol bernama, tidak terpotong di 480 px, bisa dengan keyboard", async () => {});
```

- [ ] **Step 2: Jalankan, pastikan gagal.** Expected: FAIL pada tes baru.
- [ ] **Step 3: Implementasikan sesuai mockup.** Saran lama tetap terlihat dengan tulisan "Menghitung ulang…" selama resource berubah, tapi dihapus saat karakter berubah.
- [ ] **Step 4: Jalankan, pastikan lulus, bandingkan tangkapan layar dengan mockup di 1100 dan 480 px, commit.** `git commit -m "show what to do with the resources"`

---

### Task 7: Paket dan pemeriksaan

**Files:**
- Modify: `packaging/BACA DULU APLIKASI.txt`, `CLAUDE.md`, `tests/package.test.ts`
- Create: `docs/superpowers/notes/<tanggal>-tahap-2-keputusan.md`

- [ ] **Step 1: Uji dengan karakter level tinggi.** Lima build publik dari class berbeda, termasuk minion dan Chaos Inoculation, seperti di catatan Tahap 1. Untuk tiap build: semua saran selesai di bawah 30 detik, angka cepat dan pasti sama di tiga saran teratas, dan tidak ada teks yang rusak. Build tidak disimpan di repositori.
- [ ] **Step 2: Paket.** Aplikasi dari `dist/` ditutup dulu. Run: `npm run package; npm test`. Expected: PASS.
- [ ] **Step 3: Pemeriksaan bersama pemilik.** Pemilik mengisi resource aslinya, memilih satu langkah yang tidak berisiko, melakukannya di game, lalu mengimpor lagi di PoB. Life, resist, dan DPS di Karakterku harus sama dengan yang dijanjikan kartu, atau berada di dalam rentangnya. Kalau pemilik tidak mau memakai resource-nya untuk tes, langkah ini ditulis **belum terbukti**.
- [ ] **Step 4: Catat hasil dan sisa pekerjaan, commit.** `git commit -m "record what was checked for stage 2"`
