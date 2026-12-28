# Tahap 7: Tampilan Baru (versi 0.10.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Memasang tampilan batu dan emas, kolom karakter tetap, dan loading Pohon passive di seluruh aplikasi, tanpa mengubah hitungan.

**Architecture:** Rangka baru di `app/ui/app.tsx` (kolom `Side`, menu di atas, layar). Gerak dan angka berputar di `motion.ts`, loading di `opening.tsx` di atas `tree.ts` (WebGL) dan `sparks.ts`. Gambar dirender sekali dengan skrip di `packaging/tampilan/` dan disimpan di `app/ui/assets/`.

**Tech Stack:** Preact, esbuild, WebGL 1, Web Animations API. Huruf dari `@fontsource/*` (OFL). Tidak ada library baru saat berjalan.

**Spec:** `docs/superpowers/specs/2026-12-28-tampilan-baru-design.md`

## Global Constraints

- Mesin, hitungan, putusan, data pemain, dan alat Claude tidak berubah.
- Jendela tetap tanpa internet: semua gambar dan huruf dari file aplikasi, `default-src 'self'`.
- Teks minimal 4,5:1, juga di atas gambar; garis kontrol minimal 3:1; teks terkecil 13 px.
- `prefers-reduced-motion`: semua langsung ke keadaan akhir.
- Gerak mengikuti jam, bukan jumlah gambar; berhenti sendiri saat selesai; saat diam tidak ada `requestAnimationFrame`.
- Lebar 480 px sampai layar penuh tanpa geser ke samping.
- Repo publik: gambar dan tes memakai karakter contoh, bukan karakter pemilik.

## Review Focus

- Mesin butuh waktu lama atau gagal menyala: loading tidak boleh macet; panduan awal atau pemberitahuan harus tetap terlihat. (Task 3)
- WebGL tidak ada atau hilang di tengah: gambar diam dengan nama biasa, lalu aplikasi terbuka. (Task 3)
- Nama karakter panjang, berisi spasi, garis bawah, atau huruf beraksen: muat di piringan dan di kolom. (Task 3)
- Angka berubah lagi saat masih berputar: berakhir di angka terbaru. (Task 2)
- Item yang tidak punya slot, atau skill tanpa DPS: kolom karakter kembali ke angka sekarang, tidak menampilkan sisa item sebelumnya. (Task 5)

---

### Task 1: Gambar, huruf, dan logo

**Files:** Create `app/ui/assets/{gelap,terang,redup,urut,label,tombol}.webp`, `packaging/tampilan/*`, `packaging/icon.png`. Modify `scripts/build-app.ts`, `scripts/icon.ts`, `packaging/icon.ico`, `package.json`. Delete `packaging/icon.svg`. Test `tests/theme.test.ts`.

**Interfaces:** Produces: `ui/fonts.css` dan `ui/fonts/*.woff2` di `app/dist`, keluarga huruf `Alegreya SC` (800), `Barlow` (400, 500, 600), `Barlow Condensed` (600, 700); `ui/assets/label.webp` (irisan 112) dan `ui/assets/tombol.webp` (irisan 66).

- [ ] Tes: warna tema di `styles.css` terhadap `ground`, `deep`, dan titik paling terang (persentil 95) di tengah `label.webp`; teks tombol terhadap `tombol.webp`. Semua minimal 4,5.
- [ ] Tes: `LICENSES.txt` memuat ketiga huruf; tidak ada file di `app/dist/ui` yang lebih besar dari 1 MB.
- [ ] Pasang huruf, salin gambar, buat ikon dari `packaging/icon.png` di 16 sampai 256 px. Commit.

### Task 2: Rangka, kolom karakter, angka berputar

**Files:** Create `app/ui/side.tsx`, `app/ui/motion.ts`. Modify `app/ui/app.tsx`, `app/ui/changes.tsx`, `app/ui/parts.tsx`, `app/ui/styles.css`, `app/ui/screens/{character,levelup,edit,check}.tsx`, tes jendela terkait.

**Interfaces:** Produces:
- `motion.ts`: `isCalm(): boolean`, `play(el: Element, frames: Keyframe[], ms: number, more?: KeyframeAnimationOptions): Promise<void>`, `useRolling(value: number): number`.
- `side.tsx`: `Side({ view, character, trial, panel, setPanel }: SideProps)`, `type Trial = { who: string; stats: Stats; dps: Dps }`, `type Panel = "characters" | "skill" | null`.
- `LevelBar` dan `Against` hanya ada di `Side`; `LastChange` di rangka untuk Karakterku, Naik level, Ubah karakter, Cek item.

- [ ] Tes: angka di kolom ada di semua layar; `Naik ke level 61` dari layar mana pun mengubah kolom; angka yang berubah dua kali berakhir di yang terbaru.
- [ ] Tes: 480 px: baris ringkas (nama, DPS, life, empat resist), sisanya lewat tombol `Rincian karakter`.
- [ ] Bangun rangkanya, sesuaikan tes lama yang mencari susunan lama. Commit.

### Task 3: Loading Pohon passive

**Files:** Create `app/ui/opening.tsx`, `app/ui/tree.ts`, `app/ui/sparks.ts`. Modify `app/core/types.ts`, `app/assistant.ts`, `app/main/main.ts`, `app/ui/app.tsx`, `scripts/build-app.ts` (loader `binary` untuk empat gambarnya). Test `tests/window-opening.test.ts`, `tests/tree.test.ts`, `tests/window-helpers.ts` (memakai `reducedMotion`).

**Interfaces:** Consumes `play`, `isCalm`. Produces: `View.activeName: string | null`; `tree.ts`: `throughCorners`, `invert`, `cropFor`, `makeTree(canvas): Promise<Tree | null>`; `Opening({ view, onDone })`.
Tahapnya: `pob.kind === "ok"` berarti mesin siap, `isReady` berarti karakter siap.

- [ ] Tes murni: `throughCorners` lalu `invert` mengembalikan titik semula; `cropFor` untuk 480 x 760, 1280 x 800, 2560 x 1080.
- [ ] Tes jendela dengan gerak: nama terukir sebelum mesin siap, hilang setelah siap, judul kolom terlihat, klik saat penutup melewatinya, tanpa sisa animasi.
- [ ] Tes jendela tanpa WebGL (`--disable-gpu --disable-software-rasterizer`), dan tanpa karakter: berakhir di Panduan awal.
- [ ] Bangun. Commit.

### Task 4: Karakterku

**Files:** Modify `app/core/next.ts`, `app/ui/screens/character.tsx`, `app/ui/styles.css`, `tests/next.test.ts`, `tests/window-character.test.ts`.

**Interfaces:** Produces: `NextStep` ditambah `plate: { name: string; kind: "passive" | "gem" | "item" | "stat"; rarity?: string }`, `detail: string`, `points: number | null`. `title` tetap, dipakai sebagai nama tombolnya.

- [ ] Tes: `plate`, `detail`, dan `points` untuk kelima jenis langkah.
- [ ] Tes jendela: gear di 3 x 3 dengan slot kosong tertulis `kosong`, slot dari `craft.hint` ditandai `paling mudah diperbaiki`, selain sembilan slot itu ada di daftar bawahnya.
- [ ] Bangun: label menurut urutan nilainya, titik per poin, tempat kosong saat menghitung, label jatuh saat datang. Commit.

### Task 5: Naik level dan Cek item

**Files:** Modify `app/ui/screens/{levelup,check}.tsx`, `app/ui/changes.tsx`, `app/ui/app.tsx`, `app/core/item-text.ts`, tes terkait.

**Interfaces:** Consumes `Trial`, `play`. Produces: `itemLines(text: string): string[]` (efek item tanpa keterangan mod dan rentang angka), `Dots({ points, isLit })`.

- [ ] Tes murni `itemLines`: format biasa dan Advanced Mod Descriptions.
- [ ] Tes jendela: kolom menampilkan angka kalau item dipasang, ikut berganti saat slot lain dipilih, dan kembali saat item dikosongkan atau layar ditinggalkan; item tanpa slot tidak mengubah kolom.
- [ ] Bangun. Commit.

### Task 6: Layar lain dan jendela kecil

**Files:** Modify `app/ui/screens/{shelf,setup,resources,crafts,buy,edit,claude}.tsx`, `app/ui/styles.css`.

- [ ] Rak: yang PAKAI di atas, yang LEWATI redup. Layar lain hanya gayanya.
- [ ] Semua tes 480 px lulus; potret semua layar di 1100 dan 480 px dan periksa dengan mata. Commit.

### Task 7: Periksa keseluruhan

- [ ] Semua tes di salinan kerja. Waktu sampai karakter tampil dibanding 2,9 detik; beban saat diam; ukuran paket dibanding 158 MB, juga saat game terbuka.

### Task 8: Dokumentasi dan pemasangan

- [ ] `CHANGELOG.md`, `docs/panduan.md`, `docs/arsitektur.md`, `README.md`, `CLAUDE.md`, `docs/superpowers/notes/2026-12-28-tahap-7-keputusan.md`, `docs/gambar/*`.
- [ ] Paket 0.10.0, tutup aplikasi pemilik dengan sopan, pasang, buka lewat Terminal, cek data dan loading-nya.
