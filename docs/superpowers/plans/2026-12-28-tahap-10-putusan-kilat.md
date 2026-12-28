# Tahap 10: Putusan kilat, rencana

**Goal:** Putusan item muncul sebentar di atas game langsung setelah Ctrl+C, tanpa pindah jendela.

**Spec:** `docs/superpowers/specs/2026-12-28-putusan-kilat-design.md`

**Architecture:** Skrip Lua kecil di `pobhost.exe` bertanya ke Windows 20 kali per detik apakah nomor urut clipboard berubah, dan mengirim satu baris: `game <x> <y>` atau `other`. `CopyWatcher` membaca baris itu. `QuickVerdict` (tanpa Electron) membaca clipboard sekali, meminta `Assistant.check`, dan memberi isi kotak. `QuickBoxes` di proses utama memegang jendela kotaknya.

## Global Constraints

- Clipboard dibaca tepat sekali per salinan dari game, dan tidak pernah untuk salinan program lain.
- Tidak mengirim tombol atau klik, tidak memantau keyboard, tidak menyentuh proses game.
- Bawaannya mati. Kotak tidak merebut fokus, dan klik menembusnya.
- Tidak mengarang angka: kotak hanya menampilkan isi `CheckAnswer`. Teks Indonesia, istilah game Inggris.
- Tes tidak mengubah clipboard pemilik dan tidak menampilkan jendela.

## Review Focus

- Tiga item disalin cepat berturut-turut: yang tampil yang terakhir, dan yang di tengah tidak dihitung.
- Salinan di program lain setelah salinan di game: saat jendela dibuka, yang diambil isi clipboard terbaru.
- Item yang sama disalin lagi setelah kotaknya hilang: kotaknya muncul lagi.
- Jendela utama ditutup: aplikasi benar-benar berhenti walaupun kotaknya masih ada, dan pengamatnya ikut berhenti.
- Alasan yang panjang: tetap di dalam kotak.

## Task 1: Pengamat (`engine/lua/copies.lua`, `engine/lua/watch.lua`, `app/engine/copies.ts`)

- `copies.lua`: `return function(windows, title) → poll()`; `windows` berisi `number()`, `front()`, `owner()`, `title(w)`, `process(w)`. `poll()` mengembalikan `"game"`, `"other"`, atau `nil`, setelah nomornya diam satu putaran.
- `watch.lua <judul jendela game>`: putaran 50 ms, berhenti saat stdin ditutup.
- `CopyWatcher.start({ host, pobDir, script, onCopy, onStop })`, `stop()`. `onCopy(from: { x: number; y: number } | null)`, `null` untuk program lain. `onStop` hanya kalau berhenti sendiri.
- Tes: `tests/copies.test.ts`, dengan Windows tiruan di `tests/fixtures/copies-probe.lua`, dan `watch.lua` yang asli dinyalakan dan dihentikan.

## Task 2: Isi kotak (`app/core/quick.ts`, `app/quick.ts`)

- `quickBox(answer: CheckAnswer, text: string): QuickBox`, dan `placeOf(display, place)` untuk letaknya.
- `verdictText` dan `hasScore` pindah dari `check.tsx` ke `app/core/messages.ts`.
- `QuickVerdict({ read, check, show })` dengan `copied()`, `forget()`, dan `item`.
- Tes: `tests/quick.test.ts`.

## Task 3: Jendela (`app/main/quick-boxes.ts`, `app/main/quick-preload.ts`, `app/ui/quick.html`, `app/ui/quick.tsx`)

- `setQuick(choice: QuickChoice): Promise<QuickView>`, `showQuickPlace()`, dan `onQuick(listener)` di `contract.ts`; `Hello.quick`. Pilihannya disimpan di `jendela.json`.
- `--watcher=<skrip>` mengganti pengamatnya di tes.
- Tes: `tests/window-quick.test.ts`.

## Task 4: Sakelar di Cek item (`app/ui/quick-settings.tsx`)

- Tes: `tests/window-quick.test.ts`, termasuk ukuran 480 px.

## Task 5: Dokumentasi, versi 0.13.0, semua tes, dan coba di aplikasi hasil paket

- README, panduan, arsitektur, `BACA DULU APLIKASI.txt`, CHANGELOG, CLAUDE.md, dan catatan keputusan. Kalimat "tidak memakai overlay" diganti dengan yang sebenarnya.
