# Asisten Karakter PoE2

Aplikasi Windows yang membantu pemain Path of Exile 2 memilih upgrade. Angkanya berasal dari mesin hitung Path of Building (PoB), bukan tebakan AI. Pemiliknya berbahasa Indonesia: balas dan tulis teks aplikasi dalam bahasa Indonesia, istilah game tetap Inggris.

## Baca dulu

1. `docs/superpowers/specs/2026-12-25-poe2-helper-design.md`: rancangan yang sudah disetujui pemilik.
2. `docs/superpowers/notes/2026-12-25-tahap-0-keputusan.md`: keputusan Tahap 0 dan daftar pekerjaan untuk Tahap 1. Berlaku di atas rencana kalau berbeda.
3. `docs/superpowers/plans/2026-12-25-tahap-1-aplikasi.md`: rencana Tahap 1. Mockup layarnya di `docs/superpowers/mockups/2026-12-25-tahap-1.html`.
4. `docs/superpowers/plans/2026-12-25-tahap-0-mesin-pob.md`: rencana Tahap 0.

## Status

- Tahap 0 (pembuktian mesin) selesai dibuat di Linux, di branch `tahap-0-mesin-pob`. 85 tes lulus, termasuk 15 di Wine.
- **Terbukti di Windows asli pada 25 Des 2026.** `hasil-tes.txt` dari laptop pemilik berisi `HASIL: LULUS` dengan PoB 0.28.1: build contoh cocok (114 angka), build Monk pemilik cocok (116 angka), ganti ring cocok (26 angka). Tidak ada file PoB atau build yang berubah.
- Belum terbukti: hasil ganti item di karakter pemilik dibandingkan dengan jendela PoB, dan lima build asli dari class berbeda. Keduanya masuk rencana Tahap 1.
- Tahap 1 boleh dimulai setelah pemilik menyetujui rencananya.

## Kalau folder ini belum punya riwayat Git

Proyek ini disalin ke laptop tanpa folder `.git`. Riwayatnya ada di `riwayat-git.bundle`. Kalau `git status` bilang ini bukan repositori, jalankan dari folder ini:

```
git init -b tahap-0-mesin-pob
git fetch riwayat-git.bundle tahap-0-mesin-pob
git reset FETCH_HEAD
git fetch riwayat-git.bundle main:main
```

`git reset` tanpa `--hard` tidak mengubah file. Kalau `git status` lalu bersih, `riwayat-git.bundle` boleh dihapus.

## Laptop ini

- PoB PoE2 terpasang di `%APPDATA%\Path of Building Community (PoE2)`, build pemilik di `Documents\Path of Building (PoE2)\Builds`. Pemilik sendiri yang login dan mengimpor karakter di PoB. Jangan meminta atau mengetik password.
- `Settings.xml` milik PoB berisi token login. Yang boleh dibaca hanya `buildPath`. Jangan menampilkan, menyalin, atau mencatat isi lainnya.
- Kalau sesi berjalan di aplikasi Claude, folder baru di `%APPDATA%` hanya terlihat oleh aplikasi itu. Apa pun yang harus ada di sana untuk pemilik dipasang lewat panel Terminal.
- Mengulang tes mesin: jalankan `"Tes Mesin PoB.exe" --selftest` dari `dist/tes-mesin-pob/`, lalu baca `hasil-tes.txt`. Exit code: 0 LULUS, 2 GAGAL, 3 PoB tidak ditemukan, 4 BELUM LENGKAP. Kalau GAGAL, cari penyebabnya dulu sebelum mengubah kode.
- Program yang sama juga menjalankan mesin untuk aplikasi: `"Tes Mesin PoB.exe" <folder-pob> engine/lua/bridge.lua`.

Kalau Windows atau antivirus menahan program, berhenti dan beri tahu pemilik. Jangan mematikan pengaman.

## Aturan yang tidak boleh dilanggar

- Aplikasi hanya membaca file PoB dan build pemilik, tidak pernah mengubahnya.
- Tidak menyentuh game: tidak membaca memori, tidak mengirim klik atau tombol.
- Tidak mengarang angka, peluang, atau harga. Kalau datanya tidak ada, katakan tidak ada.
- Item dinilai apa adanya: quality tidak dinaikkan dan rune dari item lama tidak disalin.

## Kode

- `engine/host/pobhost.c`: memuat LuaJIT dan menjalankan skrip Lua. Di Windows memakai `lua51.dll` dari folder PoB.
- `engine/lua/`: `stubs.lua` (menyalakan PoB, baca-saja), `api.lua` (`hello`, `loadBuild`, `compareItem`), `bridge.lua` (JSON per baris), `selftest.lua` (laporan tes).
- `tests/`: tes dengan `node:test`, dijalankan dengan `npm test`.

Skrip di `scripts/` ditulis dan dites di Ubuntu 24.04 dengan bash, gcc, dan Python 3. Di laptop ini tidak ada WSL, jadi skrip itu tidak dipakai di sini. Rencana Tahap 1 menyiapkan cara menjalankan tes langsung di Windows.
