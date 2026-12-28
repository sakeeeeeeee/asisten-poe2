# Tahap 8: Impor & ekspor, rencana

**Goal:** Impor kode, link, dan berkas build, dan ekspor ke kode, berkas PoB, dan `.build`, tanpa membuka PoB.

**Spec:** `docs/superpowers/specs/2026-12-28-impor-ekspor-design.md`

**Architecture:** Mesin mendapat dua metode: `inspectBuild` membuka build lain sebentar lalu mengembalikan yang aktif, dan `plannerFile` membuat isi `.build` dengan modul PoB sendiri. Perbandingannya fungsi TypeScript murni. `Assistant` memegang build yang sedang ditinjau, jadi yang diterapkan pasti yang dilihat pemain. Dialog berkas dan clipboard tetap di proses utama.

## Global Constraints

- Aplikasi hanya membaca file PoB dan build pemilik. Semua berkas ditulis dengan `flag: "wx"`.
- Tidak mengarang angka. Teks Indonesia, istilah game Inggris.
- Permintaan jaringan hanya di `app/data/build-links.ts`, hanya ke alamat yang disusun aplikasi sendiri, tanpa mengikuti pengalihan, paling lama 15 detik dan 5 MB.
- User-Agent tidak memuat nama atau alamat pemilik sampai ia menyetujuinya.
- Tidak ada tes yang memakai internet.

## Review Focus

- Kode yang mengembang sangat besar: ditolak, aplikasi tetap jalan.
- Build PoE pertama: dikatakan begitu, bukan "bukan kode".
- Karakter berubah di antara ringkasan dan "Perbarui": ditolak, tidak menimpa perubahan itu.
- Item dengan nama sama tapi efek berbeda: tampil sebagai perubahan.
- Skill utama tidak ada di build yang diimpor: ditanyakan, dan Batalkan mengembalikan skill yang lama.

## Task 1: Kode dan link (`app/core/build-code.ts`, `app/data/build-links.ts`)

- `encodeBuildCode(xml: string): string` dan `readBuildText(text: string): string` (XML atau kode; galat `not_a_build_code`, `poe1_build`).
- `findBuildLink(text: string): { site: string; url: string } | null`; link dari situs lain: galat `unknown_link`.
- `downloadBuild(url: string, fetch?: typeof globalThis.fetch): Promise<string>`; galat `link_missing`, `no_internet`.
- Tes: `tests/build-code.test.ts`. Kode aplikasi juga dibaca lewat kotak impor PoB sendiri di mesin.

## Task 2: Mesin (`engine/lua/transfer.lua`, `app/engine/service.ts`)

- `inspectBuild({ xml, skill, enemy })` → `{ info, parts, items: { slot, label, name, lines }[], passives: number[] }`. Build aktif, Rak mesin, dan base-nya tetap ada sesudahnya, juga kalau build yang dibuka rusak.
- `plannerFile({ name })` → `{ text }`; galat `no_planner` kalau PoB-nya belum punya.
- Tes: `tests/transfer-engine.test.ts`.

## Task 3: Perbandingan (`app/core/build-diff.ts`)

- `compareBuilds(now: Inspected, then: Inspected): string[]`, kosong kalau sama.
- Tes: `tests/build-diff.test.ts`, satu untuk setiap jenis perubahan.

## Task 4: Aplikasi (`app/assistant.ts`)

- `previewImport(text: string, from?: string): Promise<ImportAnswer>`, `applyImport(id: string, name: string | null): Promise<Answer>` (null: memperbarui karakter aktif), `exportBuild(kind: ExportKind): Promise<ExportAnswer>`.
- `addFromCode` dihapus; dua tes lama memakai jalan yang baru.
- Tes: `tests/transfer-assistant.test.ts`.

## Task 5: Jendela (`app/main/main.ts`, `app/main/contract.ts`)

- `chooseBuildFile()`, `copyBuildCode()`, `saveBuild(kind)`.

## Task 6: Layar (`app/ui/screens/transfer.tsx`)

- `ImportForm` dipakai juga di Panduan awal; panel Ganti karakter menunjuk ke layar ini.
- Tes: `tests/window-transfer.test.ts`, termasuk ukuran 480 px.

## Task 7: Dokumentasi, versi 0.11.0, semua tes, dan coba di aplikasi hasil paket
