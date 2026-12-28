# Tahap 17: Susun ulang poin passive, rencana

**Goal:** Naik level bisa mencari susunan passive yang lebih baik dengan poin yang sama, dan passive tree-nya hidup.

**Spec:** `docs/superpowers/specs/2026-12-29-susunan-passive-design.md`

**Architecture:** Aturan pencarian adalah generator murni di `app/core/rearrange.ts`, seperti `planRoutes`: ia meminta percobaan dan menerima angka. `RoutePlanner` menjalankannya sepotong demi sepotong setiap kali layar meminta kelanjutannya, jadi berhenti sendiri kalau layarnya ditutup. Animasi digambar di kanvas kedua di atas pohon.

## Global Constraints

- Semua angka yang tampil dari PoB.
- Pencarian tidak menahan permintaan lain lebih dari sekitar 0,4 detik.
- Animasi berhenti kalau jendela tidak dipakai, atau kalau pemain mematikan animasi di Windows.
- Catatan karakter hanya berubah lewat "Sudah kupindah".

## Review Focus

- Karakter tanpa passive, atau tanpa angka DPS.
- Passive yang tersambung lewat jewel, dan poin weapon set: tidak dipindah dan tidak putus.
- Attribute yang jadi kurang setelah beberapa passive dilepas bersama.
- Karakter berubah di tengah pencarian: hasil lama tidak tampil.
- Jalur baru lewat passive attribute: pemain memilih attribute-nya.

## Task 1: Mesin (`engine/lua/levelup.lua`, `engine/lua/edit.lua`)

- `LevelUpTrial.without?: number[]` bersama `nodes`: menambah dan melepas sekaligus. `unmet` juga menyebut Spirit.
- `BuildChange.refundAll?: number[]`: satu per satu, dan menolak kalau ada passive lain yang ikut lepas.
- Tes: `tests/levelup-engine.test.ts`, `tests/edit-engine.test.ts`.

## Task 2: Pencarian (`app/core/rearrange.ts`, `app/core/thresholds.json`)

- `searchTrees(tree, direction, search: Search, random?): Generator<LevelUpTrial[], void, Result[]>`; `Search = { tried, part, start, best, trying }`.
- `pickOptions(tree, search, direction): Rearrangement[]` dengan `{ drop, take, end }`, `drop` dan `take` berurutan.
- Tes: `tests/rearrange.test.ts`, di pohon kecil dengan jawaban yang dihitung dari semua kemungkinan.

## Task 3: Aplikasi (`app/planner.ts`, `app/assistant.ts`, `app/main/contract.ts`)

- `rearrange(direction): Promise<RearrangeAnswer>`: melanjutkan pencarian sekitar 0,4 detik, dan mengembalikan keadaannya.
- Pilihan akhir dibuka sebagai build sungguhan sebelum `isDone`.
- Tes: `tests/rearrange-assistant.test.ts`.

## Task 4: Layar (`app/ui/screens/rearrange.tsx`, `app/ui/screens/plan.tsx`)

- Tes: `tests/window-rearrange.test.ts`.

## Task 5: Animasi (`app/ui/passives/flow.ts`, `app/ui/passives/glow.ts`, `app/ui/passives/tree-view.tsx`)

- `makeFlow(scene, ids, start)`: jalur dari titik awal dengan jaraknya. `lightsAt(flow, time, …)`: letak cahayanya. Keduanya murni.
- Tes: `tests/passive-flow.test.ts`, `tests/window-rearrange.test.ts`.

## Task 6: Dokumentasi, versi 0.18.0, semua tes, dan coba dengan salinan data pemilik
