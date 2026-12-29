# Tahap 20: Kartu karakter, rencana

**Goal:** Pemain bisa membuat, menyalin, dan menyimpan gambar karakternya yang layak dipamerkan.

**Spec:** `docs/superpowers/specs/2026-12-29-kartu-karakter-design.md`

**Architecture:** `engine/lua/card.lua` menghitung karakter dengan satu slot kosong. `app/core/card.ts` (murni) menentukan isi kartunya. `app/carding.ts` meminta slot sepotong demi sepotong. `app/ui/card/` menggambar di canvas, dan `app/ui/screens/card.tsx` layarnya. Proses utama hanya membaca lukisan, menyalin, dan menyimpan.

## Global Constraints

- Tidak ada angka yang dikarang; yang tidak diketahui PoB tidak ditulis.
- Tidak ada gambar dari game. Setiap lukisan tercatat sumbernya.
- Tidak ada yang dikirim ke internet. Berkas pemain tidak ditimpa.
- Clipboard hanya ditulis, dan hanya saat pemain menekan tombolnya.
- Kartu tetap 2400 × 1350, juga di layar dengan skala lain.

## Review Focus

- Karakter baru: tanpa gear, tanpa skill, atau tanpa passive.
- Sepuluh gear sekaligus, dua senjata, dan senjata yang membawa skill-nya sendiri.
- DPS jutaan, nama karakter 23 huruf, dan nama unique yang panjang.
- Build akhir dengan lebih dari 100 passive: nama passive tidak boleh bertumpuk.
- Karakter berubah saat kartunya sedang dihitung.
- Berkas gambar sendiri yang rusak atau sangat besar.

## Task 1: Mesin (`engine/lua/card.lua`, `engine/lua/lookup.lua`, `app/engine/service.ts`)

- `emptySlots(slots: string[]): Promise<EmptySlot[]>`, dan `type` di `GearDetail`. Tes: `tests/card-engine.test.ts`.

## Task 2: Aturan (`app/core/card.ts`)

- `makeCard(info, gear, parts, empties): Card`, `shortLine(text)`, `pickLines(lines)`, `giftOf(now, empty)`, `iconOf(type)`. Tes: `tests/card.test.ts`.

## Task 3: Aplikasi (`app/carding.ts`, `app/assistant.ts`, `app/main/main.ts`)

- `card(): Promise<CardAnswer>`; `cardPicture(id)`, `chooseCardPicture()`, `copyCard(png)`, `saveCard(png)`. Tes: `tests/card-assistant.test.ts`.

## Task 4: Gambar (`packaging/kartu/`, `app/ui/assets/kartu/`)

- Lukisan yang sudah dipotong, ikon semua jenis gear, dan catatan sumbernya.

## Task 5: Layar (`app/ui/card/`, `app/ui/screens/card.tsx`)

- Tes: `tests/card-labels.test.ts` untuk letak nama passive, `tests/window-card.test.ts` untuk layarnya.

## Task 6: Dokumentasi, versi 0.21.0, semua tes
