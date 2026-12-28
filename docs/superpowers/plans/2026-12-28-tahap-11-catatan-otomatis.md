# Tahap 11: Catatan otomatis, rencana

**Goal:** Level dan Act karakter tercatat sendiri dari log game, dengan pengingat poin passive yang belum dicatat.

**Spec:** `docs/superpowers/specs/2026-12-28-catatan-otomatis-design.md`

**Architecture:** `core/game-log.ts` mengubah baris log menjadi kejadian dan menyimpulkan kemajuan satu nama; murni. `data/game-log.ts` mencari berkasnya dan membaca yang baru setiap dua detik. `Assistant` membandingkannya dengan karakter yang terbuka dan memakai `edit` yang sudah ada, jadi Batalkan, riwayat, dan rencana ikut jalan.

## Global Constraints

- Log hanya dibaca, dan baru setelah pemain memintanya. Baris selain yang dikenal langsung dibuang.
- Level dan Act hanya naik. Yang sudah dibatalkan tidak dicatat lagi.
- Bidang baru di `state.json` opsional.
- Tes memakai log tiruan. Tidak ada nama atau baris dari log pemilik di repo.

## Review Focus

- Chat yang meniru baris naik level: diabaikan.
- Dua karakter di satu akun: Act dari karakter lain tidak ikut tercatat.
- Baris yang baru tertulis setengah: ditunggu sampai lengkap.
- Log yang diganti atau dikosongkan game: dibaca lagi dari awal.
- Batalkan tepat setelah tercatat: tidak tercatat lagi dua detik kemudian.

## Task 1: Baris menjadi kejadian (`app/core/game-log.ts`)

- `readLogLine(line: string): LogEvent | null`, `actOf(area: string): number | null`.
- `listPlayers(events: LogEvent[], className: string): Player[]`, yang paling mungkin di depan.
- `progressOf(events: LogEvent[], who: string, after: number, until?: number): Progress` dengan `Progress = { level, act, questPoints, readTo }`.
- Tes: `tests/game-log.test.ts`, termasuk semua area di `WorldAreas.lua`.

## Task 2: Berkasnya (`app/data/game-log.ts`)

- `findGameLog({ chosen, programFiles }): Promise<string | null>`: pilihan pemain, Steam dan foldernya yang lain, lalu versi tanpa Steam. Kalau ada lebih dari satu, yang terakhir ditulis.
- `class LogFile`: `read(): Promise<boolean>` membaca yang baru, `events`.
- Tes: di berkas yang sama.

## Task 3: Mencatat (`app/assistant.ts`, `engine/lua/api.lua`)

- `BuildInfo.spentPoints`: poin yang terpakai, dengan cara PoB menghitung passive di weapon set.
- `Character.logbook?: { who; readTo }`, `State.gameLog?: string`.
- `findPlayers()`, `setLogbook(who | null)`, `setGameLog(path)`, dan `CharacterView.logbook`.
- Tes: `tests/logbook-assistant.test.ts`.

## Task 4: Layar (`app/ui/logbook.tsx`, `app/ui/side.tsx`, `app/ui/changes.tsx`)

- `chooseLogFile()` di `contract.ts`; `--program-files` untuk tes.
- Tes: `tests/window-logbook.test.ts`, termasuk ukuran 480 px.

## Task 5: Dokumentasi, versi 0.14.0, semua tes, dan coba dengan salinan data dan log pemilik
