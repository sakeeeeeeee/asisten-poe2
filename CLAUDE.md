# Asisten Karakter PoE2

Aplikasi Windows yang membantu pemain Path of Exile 2 memilih upgrade. Angkanya berasal dari mesin hitung Path of Building (PoB), bukan tebakan AI. Pemiliknya berbahasa Indonesia: balas dan tulis teks aplikasi dalam bahasa Indonesia, istilah game tetap Inggris.

## Baca dulu

1. `docs/superpowers/specs/2026-12-25-poe2-helper-design.md`: rancangan yang sudah disetujui pemilik.
2. `docs/superpowers/notes/2026-12-25-tahap-0-keputusan.md`: keputusan Tahap 0 dan daftar pekerjaan untuk Tahap 1. Berlaku di atas rencana kalau berbeda.
3. `docs/superpowers/plans/2026-12-25-tahap-0-mesin-pob.md`: rencana Tahap 0.

## Status

- Tahap 0 (pembuktian mesin) selesai dibuat di Linux, di branch `tahap-0-mesin-pob`. 85 tes lulus, termasuk 15 di Wine.
- **Belum terbukti di Windows asli.** Tahap 1 baru boleh dimulai setelah `hasil-tes.txt` dari laptop pemilik berisi `HASIL: LULUS`.

## Kalau folder ini belum punya riwayat Git

Proyek ini disalin ke laptop tanpa folder `.git`. Riwayatnya ada di `riwayat-git.bundle`. Kalau `git status` bilang ini bukan repositori, jalankan dari folder ini:

```
git init -b tahap-0-mesin-pob
git fetch riwayat-git.bundle tahap-0-mesin-pob
git reset FETCH_HEAD
git fetch riwayat-git.bundle main:main
```

`git reset` tanpa `--hard` tidak mengubah file. Kalau `git status` lalu bersih, `riwayat-git.bundle` boleh dihapus.

## Langkah berikutnya: tes di laptop ini

Paket tesnya sudah diekstrak di `dist/tes-mesin-pob/`. Petunjuk untuk pemilik ada di `BACA DULU.txt` di dalamnya.

1. Periksa apakah PoB PoE2 sudah terpasang di `%APPDATA%\Path of Building Community (PoE2)`. Pada 25 Des 2026 belum.
2. Kalau belum, minta izin pemilik, lalu unduh pemasangnya dari halaman rilis resmi:
   - https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest/download/PathOfBuildingCommunity-PoE2-Setup.exe
   - Pada 25 Des 2026 ukurannya 466.494.990 byte, dengan SHA-256 `a94a591e3e89d9d9749fd04d0e6e6927a07defada50974aa32b0516aefee82d7`. Rilis yang lebih baru punya hash lain.
3. Pemilik sendiri yang membuka PoB, login di pathofexile.com, mengimpor karakter, dan menyimpan build. Jangan meminta atau mengetik password.
4. Jalankan `"Tes Mesin PoB.exe" --selftest` dari `dist/tes-mesin-pob/`. Dengan `--selftest`, programnya tidak menunggu Enter. Exit code: 0 LULUS, 2 GAGAL, 3 PoB tidak ditemukan, 4 BELUM LENGKAP.
5. Baca `hasil-tes.txt`, lalu jelaskan hasilnya ke pemilik. Kalau GAGAL, cari penyebabnya dulu sebelum mengubah kode.

Kalau Windows atau antivirus menahan program tes, berhenti dan beri tahu pemilik. Jangan mematikan pengaman.

## Aturan yang tidak boleh dilanggar

- Aplikasi hanya membaca file PoB dan build pemilik, tidak pernah mengubahnya.
- Tidak menyentuh game: tidak membaca memori, tidak mengirim klik atau tombol.
- Tidak mengarang angka, peluang, atau harga. Kalau datanya tidak ada, katakan tidak ada.
- Item dinilai apa adanya: quality tidak dinaikkan dan rune dari item lama tidak disalin.

## Kode

- `engine/host/pobhost.c`: memuat LuaJIT dan menjalankan skrip Lua. Di Windows memakai `lua51.dll` dari folder PoB.
- `engine/lua/`: `stubs.lua` (menyalakan PoB, baca-saja), `api.lua` (`hello`, `loadBuild`, `compareItem`), `bridge.lua` (JSON per baris), `selftest.lua` (laporan tes).
- `tests/`: tes dengan `node:test`, dijalankan dengan `npm test`.

Skrip di `scripts/` ditulis dan dites di Ubuntu 24.04 dengan bash, gcc, dan Python 3. Menjalankannya di Windows belum pernah dicoba. WSL adalah jalan yang paling dekat dengan lingkungan aslinya.
