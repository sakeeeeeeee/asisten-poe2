# Tahap 12: Siap ke Act berikutnya?, rencana

**Goal:** Karakterku menunjukkan berapa pukulan boss yang bisa ditahan di Act berikutnya, dan slot mana yang paling menolong.

**Spec:** `docs/superpowers/specs/2026-12-29-siap-act-design.md`

**Architecture:** Metode mesin `outlook` membuka salinan build (`withCopy`), menghitungnya melawan boss biasa di dua atau tiga level, dan mengembalikan build yang aktif. Aturan kesimpulannya fungsi murni. Slotnya dari `CraftAdvisor.hints("tahan")`, yang memakai ulang hitungan petunjuk grinding.

## Global Constraints

- Catatan karakter dan file build tidak berubah.
- Semua angka dari PoB. Layar menyebut bahwa boss-nya perkiraan.
- Cek item tidak menunggu lebih dari sekitar 2 detik karena hitungan ini.

## Review Focus

- Karakter di endgame: bagiannya tidak ada.
- Karakter yang levelnya sudah di atas area pertama Act berikutnya: tidak disuruh menunggu level.
- Act yang diganti pemain selama dihitung: hasil lama tidak tampil.
- Musuh pilihan pemain dan isi Config-nya: tidak ikut berubah.
- Semua gear lebih baik dari base mana pun: tidak ada slot, dan itu dikatakan.

## Task 1: Mesin (`engine/lua/outlook.lua`, `engine/lua/api.lua`, `app/engine/service.ts`)

- `outlook()` → `Outlook | null`: `{ act, next, stages: { id: "now" | "end" | "next", act, level, hits, resists }[] }`.
- `applyEnemy(build, enemy, level?)`.
- Tes: `tests/outlook-engine.test.ts`.

## Task 2: Kesimpulan (`app/core/outlook.ts`, `app/core/craft.ts`, `app/crafts.ts`)

- `judgeOutlook(outlook: Outlook, level: number): OutlookVerdict` dengan `{ kind: "deadly" | "weaker" | "ready", factor, levelsLeft }`; batasnya di `thresholds.json`.
- `pickHint` menjadi `rankHints`, dan `CraftAdvisor.hints(focus)`.
- Tes: `tests/outlook.test.ts`, `tests/crafts.test.ts`.

## Task 3: Aplikasi dan layar (`app/assistant.ts`, `app/ui/screens/character.tsx`)

- `outlook(): Promise<OutlookAnswer>` dan `toughSlots(): Promise<ToughSlotsAnswer>`: kesimpulannya didahulukan, slotnya menyusul.
- Tes: `tests/outlook-assistant.test.ts`, `tests/window-character.test.ts`.

## Task 4: Dokumentasi, versi 0.15.0, semua tes, dan coba dengan salinan data pemilik
