# Tahap 9: Passive tree dan Rencana build, rencana

**Goal:** Passive tree lengkap di Naik level, dengan tiga arah build yang dihitung dari karakter pemain.

**Spec:** `docs/superpowers/specs/2026-12-28-pohon-dan-rencana-design.md`

**Architecture:** Mesin memberi isi pohon sekali (`passiveTree`) dan menilai kumpulan passive apa saja tanpa membuka ulang build (`tryLevelUp` dengan `nodes`). Mencari jalan dan memilih jalur adalah fungsi TypeScript murni yang meminta percobaan, seperti saran lain. `Assistant` menyimpan rencana yang dipilih dan menyesuaikannya saat karakter berubah. Gambarnya satu canvas yang hanya digambar kalau ada yang berubah.

## Global Constraints

- Aplikasi hanya membaca file PoB dan build pemilik. Tidak mengarang angka. Teks Indonesia, istilah game Inggris.
- Semua batas angka di `thresholds.json`.
- Percobaan untuk rencana mendahulukan permintaan pemain (`later: true`).
- Tidak ada gambar baru dari game, dan tidak ada yang berputar saat diam.

## Review Focus

- Jarak di aplikasi berbeda dari PoB: jalurnya lalu tidak bisa diambil.
- Karakter tanpa skill, tanpa angka DPS, atau tanpa passive sama sekali.
- Karakter berganti saat arah sedang dihitung.
- Pemain mengambil jalur setengahnya, lalu Batalkan.
- Layar 480 px dan tanpa mouse.

## Task 1: Mesin (`engine/lua/tree.lua`, `levelup.lua`, `edit.lua`, `transfer.lua`)

- `passiveTree()` → `PassiveTree`: titik, garis, yang sudah diambil, dan titik mulai.
- `tryLevelUp` menerima `{ nodes: number[] }`, dan setiap jawaban punya `ehp`.
- `editBuild` menerima `{ takeAll: number[], attribute? }`. `plannerFile` menerima `steps: number[][]`.
- `BuildInfo.passives`: id yang sudah diambil.
- Tes: jarak dan jalur dari `passive-tree.ts` sama dengan `pathDist` PoB untuk semua passive.

## Task 2: Jalan (`app/core/passive-tree.ts`)

- `makeGraph(tree)`, `reach(graph, from, most)` → jarak dan jalur setiap titik, `pathTo(graph, from, id)`.

## Task 3: Arah (`app/core/build-plan.ts`)

- `measureAround(tree)`: nilai setiap calon di sekitar karakter. `planRoutes(tree, around, points)`: paling banyak tiga arah, dengan evaluasi malas supaya cepat. `isOnRoute(...)`: apakah rencana masih berlaku.

## Task 4: Aplikasi (`app/assistant.ts`)

- `passiveTree()`, `planRoutes(points)`, `tryPassive(id)`, `choosePlan(direction, points)`; `CharacterView.plan`. `nextSteps` memakai langkah pertama rencana.

## Task 5: Gambar (`app/ui/passives/`)

- `camera.ts`: geser, zoom, batas, dan titik di bawah kursor. `draw.ts`: gambarnya. `tree-view.tsx`: komponennya.

## Task 6: Layar Naik level, `.build` rencana, dan jawaban untuk Claude

## Task 7: Dokumentasi, versi 0.12.0, semua tes, coba dengan salinan data pemilik, paket
