# Tahap 18: Kenapa dia lebih sakit?, rencana

**Goal:** Ringkasan build di Impor & ekspor bisa menunjukkan dari mana beda DPS dan ketahanannya.

**Spec:** `docs/superpowers/specs/2026-12-29-bedah-build-design.md`

**Architecture:** `engine/lua/blend.lua` merakit build campuran dari kedua berkas dan membukanya. Aturan bagian dan porsinya murni di `app/core/dissect.ts`. `app/dissecting.ts` menjalankannya sepotong demi sepotong setiap kali layar meminta, seperti Susun ulang.

## Global Constraints

- Karakter dan catatan pemain tidak berubah.
- Semua angka dari PoB. Satu permintaan ke mesin paling lama sekitar 1,5 detik, supaya Putusan kilat tidak menunggu lama.
- Internet hanya lewat link yang ditempel pemain, seperti sekarang.

## Review Focus

- Skill utama berbeda, weapon yang tidak cocok, dan DPS yang tidak ada angkanya.
- Dia lebih lemah dari pemain.
- Nomor item yang sama di kedua berkas, jewel di passive tree, dan skill dari item.
- Class berbeda.
- Karakter berubah, atau build lain dibaca, di tengah hitungan.

## Task 1: Mesin (`engine/lua/blend.lua`, `app/engine/service.ts`)

- `blendBuilds(xml, skill, mixes: Part[][]): Promise<(Blend | { error })[]>`.
- Item di `inspectBuild` menyebut level yang dibutuhkannya.
- Tes: `tests/blend-engine.test.ts`.

## Task 2: Porsi (`app/core/dissect.ts`, `app/core/build-diff.ts`)

- `listParts(now, then): DissectPart[]`, `planMixes(parts)`, `weighParts(parts, answers, now, then): Dissection`.
- Tes: `tests/dissect.test.ts`.

## Task 3: Aplikasi (`app/dissecting.ts`, `app/assistant.ts`)

- `dissect(previewId): Promise<DissectAnswer>`: melanjutkan sekitar satu detik, dan mengembalikan keadaannya.
- Tes: `tests/dissect-assistant.test.ts`.

## Task 4: Layar (`app/ui/screens/dissect.tsx`, `app/ui/screens/transfer.tsx`)

- Tes: `tests/window-dissect.test.ts`.

## Task 5: Coba dengan build publik, dokumentasi, versi 0.19.0, semua tes
