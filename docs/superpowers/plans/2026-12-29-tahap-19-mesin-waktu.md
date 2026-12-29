# Tahap 19: Mesin waktu, rencana

**Goal:** Naik level menunjukkan sampai level berapa gear sekarang masih cukup.

**Spec:** `docs/superpowers/specs/2026-12-29-mesin-waktu-design.md`

**Architecture:** `engine/lua/future.lua` menjalankan satu salinan build melewati beberapa level. Pilihan level dan kesimpulannya murni di `app/core/future.ts`. `app/forecasting.ts` merencanakan jalannya dan meminta level sepotong demi sepotong. Layarnya memakai pohon yang sudah ada.

## Global Constraints

- Setiap anggapan tertulis di layar. Tidak ada gear yang dikarang.
- Karakter dan rencana pemain tidak berubah.
- Satu permintaan ke mesin paling lama sekitar 1,5 detik.

## Review Focus

- Karakter level 100, dan karakter di endgame.
- Skill tanpa angka DPS, dan skill dari item yang tidak punya gem.
- Tidak ada passive yang berguna di arah itu, atau poinnya habis.
- Attribute yang kurang untuk gem yang dinaikkan.
- Karakter berubah di tengah hitungan.

## Task 1: Mesin (`engine/lua/future.lua`, `app/engine/service.ts`)

- `future(stops: { level, nodes, isNow? }[]): Promise<FutureStop[]>`. Tes: `tests/future-engine.test.ts`.

## Task 2: Aturan (`app/core/future.ts`, `app/core/thresholds.json`)

- `pickLevels(level)`, `spreadPoints(levels, nodes)`, `judgeFuture(stops)`. Tes: `tests/future.test.ts`.

## Task 3: Aplikasi (`app/forecasting.ts`, `app/planner.ts`, `app/assistant.ts`)

- `forecast(direction): Promise<ForecastAnswer>`. Tes: `tests/future-assistant.test.ts`.

## Task 4: Layar (`app/ui/screens/future.tsx`, `app/ui/line-chart.tsx`, `app/ui/passives/tree-view.tsx`)

- Tes: `tests/window-future.test.ts`.

## Task 5: Dokumentasi, versi 0.20.0, semua tes
