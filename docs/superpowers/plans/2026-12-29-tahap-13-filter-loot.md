# Tahap 13: Filter loot dan perapian akhir, rencana

**Spec:** `docs/superpowers/specs/2026-12-29-filter-loot-design.md`

## Global Constraints

- Tidak ada blok `Hide`. Tidak ada berkas yang ditimpa.
- Hanya kata kunci, rentang angka, dan kelas yang tertulis di dokumentasi atau dicocokkan dengan filter PoE2 yang dipakai orang.
- Isi berkas hanya ASCII, dengan akhir baris Windows.

## Review Focus

- Karakter tanpa senjata, tanpa flask, atau dengan slot kosong: filternya tetap sah.
- Karakter hybrid: jenis defence yang bisa dipakai lebih dari satu.
- Item yang cocok dengan dua blok: yang lebih penting yang menang.
- Unique dari kelas yang tidak dipakai: tetap menonjol.

## Task 1: Data gear untuk filter (`engine/lua/filter.lua`)

- `lootFilter()` → `FilterGear`. Tes: `tests/filter-engine.test.ts`.

## Task 2: Isi berkasnya (`app/core/loot-filter.ts`)

- `writeFilter(gear: FilterGear, wishes: FilterWishes): string`. Tes: `tests/filter.test.ts`, dengan pembaca filter kecil yang memeriksa setiap baris dan mencocokkan item contoh.

## Task 3: Menyimpannya (`app/assistant.ts`, `app/main/main.ts`, `app/ui/screens/resources.tsx`)

- `exportBuild("filter")` dan `saveBuild("filter")`. Tes: `tests/window-filter.test.ts`.

## Task 4: Periksa sendiri (`app/ui/health.tsx`, `app/main/quick-boxes.ts`, `app/logbook.ts`)

## Task 5: Tahan patch (`app/engine/guard.ts`, `tests/guard.test.ts`, `app/assistant.ts`)

## Task 6: Pemeriksaan seluruh kode, pemain baru, kecepatan, dokumentasi, dan paket 0.16.0
