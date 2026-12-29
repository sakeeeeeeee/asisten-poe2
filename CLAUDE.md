# Asisten Karakter PoE2

Aplikasi Windows yang membantu pemain Path of Exile 2 memilih upgrade. Angkanya berasal dari mesin hitung Path of Building (PoB), bukan tebakan AI. Pemiliknya berbahasa Indonesia: balas dan tulis teks aplikasi dalam bahasa Indonesia, istilah game tetap Inggris.

## Baca dulu

1. `docs/superpowers/specs/2026-12-25-poe2-helper-design.md`: rancangan yang sudah disetujui pemilik.
2. `docs/superpowers/notes/2026-12-25-tahap-0-keputusan.md`: keputusan Tahap 0 dan daftar pekerjaan untuk Tahap 1. Berlaku di atas rencana kalau berbeda.
3. `docs/superpowers/notes/2026-12-25-tahap-1-keputusan.md`: keputusan Tahap 1 dan yang belum terbukti. Berlaku di atas rencananya.
4. `docs/superpowers/plans/2026-12-25-tahap-1-aplikasi.md`: rencana Tahap 1. Mockup layarnya di `docs/superpowers/mockups/2026-12-25-tahap-1.html`.
5. `docs/superpowers/notes/2026-12-26-tahap-2-keputusan.md`: keputusan Tahap 2 dan yang belum terbukti. Berlaku di atas rencananya.
6. `docs/superpowers/plans/2026-12-25-tahap-2-pakai-resource.md`: rencana Tahap 2. Mockupnya di `docs/superpowers/mockups/2026-12-25-tahap-2.html`.
7. `docs/superpowers/notes/2026-12-26-tahap-3-keputusan.md`: keputusan Tahap 3 dan yang belum terbukti. Berlaku di atas rencananya.
8. `docs/superpowers/plans/2026-12-26-tahap-3-tanya-claude.md`: rencana Tahap 3. Mockupnya di `docs/superpowers/mockups/2026-12-26-tahap-3.html`.
9. `docs/superpowers/notes/2026-12-26-tahap-4-keputusan.md`: keputusan Tahap 4 dan yang belum terbukti. Berlaku di atas rencananya.
10. `docs/superpowers/plans/2026-12-26-tahap-4-beli.md`: rencana Tahap 4. Mockupnya di `docs/superpowers/mockups/2026-12-26-tahap-4.html`.
11. `docs/superpowers/notes/2026-12-26-tahap-5-keputusan.md`: keputusan Tahap 5 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-26-tahap-5-naik-level.md`.
12. `docs/superpowers/notes/2026-12-27-tahap-6-keputusan.md`: keputusan Tahap 6 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-27-tahap-6-tanpa-pob.md`.
13. `docs/superpowers/notes/2026-12-28-tahap-7-keputusan.md`: keputusan Tahap 7 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-28-tahap-7-tampilan.md`. Rancangannya di `docs/superpowers/specs/2026-12-28-tampilan-baru-design.md`.
14. `docs/superpowers/notes/2026-12-28-tahap-8-keputusan.md`: keputusan Tahap 8 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-28-tahap-8-impor-ekspor.md`. Rancangannya di `docs/superpowers/specs/2026-12-28-impor-ekspor-design.md`.
15. `docs/superpowers/notes/2026-12-28-tahap-9-keputusan.md`: keputusan Tahap 9 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-28-tahap-9-pohon-rencana.md`. Rancangannya di `docs/superpowers/specs/2026-12-28-pohon-dan-rencana-design.md`.
16. `docs/superpowers/notes/2026-12-28-tahap-10-keputusan.md`: keputusan Tahap 10 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-28-tahap-10-putusan-kilat.md`. Rancangannya di `docs/superpowers/specs/2026-12-28-putusan-kilat-design.md`.
17. `docs/superpowers/notes/2026-12-28-tahap-11-keputusan.md`: keputusan Tahap 11 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-28-tahap-11-catatan-otomatis.md`. Rancangannya di `docs/superpowers/specs/2026-12-28-catatan-otomatis-design.md`.
18. `docs/superpowers/notes/2026-12-29-tahap-12-keputusan.md`: keputusan Tahap 12 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-29-tahap-12-siap-act.md`. Rancangannya di `docs/superpowers/specs/2026-12-29-siap-act-design.md`.
19. `docs/superpowers/notes/2026-12-29-tahap-13-keputusan.md`: keputusan Tahap 13 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-29-tahap-13-filter-loot.md`. Rancangannya di `docs/superpowers/specs/2026-12-29-filter-loot-design.md`. Daftar uji untuk pemilik di `docs/uji-di-game.md`.
20. `docs/superpowers/notes/2026-12-29-tahap-17-keputusan.md`: keputusan Tahap 17 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-29-tahap-17-susunan-passive.md`. Rancangannya di `docs/superpowers/specs/2026-12-29-susunan-passive-design.md`.
21. `docs/superpowers/notes/2026-12-29-tahap-18-keputusan.md`: keputusan Tahap 18 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-29-tahap-18-bedah-build.md`. Rancangannya di `docs/superpowers/specs/2026-12-29-bedah-build-design.md`.
22. `docs/superpowers/notes/2026-12-29-tahap-19-keputusan.md`: keputusan Tahap 19 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-29-tahap-19-mesin-waktu.md`. Rancangannya di `docs/superpowers/specs/2026-12-29-mesin-waktu-design.md`.
23. `docs/superpowers/notes/2026-12-29-tahap-20-keputusan.md`: keputusan Tahap 20 dan yang belum terbukti. Berlaku di atas rencananya, `docs/superpowers/plans/2026-12-29-tahap-20-kartu-karakter.md`. Rancangannya di `docs/superpowers/specs/2026-12-29-kartu-karakter-design.md`.
24. `docs/superpowers/notes/2026-12-29-tahap-21-keputusan.md`: keputusan Tahap 21 (alasan di putusan item). Kecil, jadi tanpa rancangan dan rencana sendiri.
25. `docs/superpowers/notes/2026-12-29-tahap-22-keputusan.md`: keputusan Tahap 22 (Ctrl+Shift+C untuk gear yang dipasang). Kecil, jadi tanpa rancangan dan rencana sendiri.
26. `docs/arsitektur.md`: letak setiap bagian, metode mesin, dan berkas data. `docs/panduan.md`: cara pakainya untuk pemain.
27. `docs/superpowers/plans/2026-12-25-tahap-0-mesin-pob.md`: rencana Tahap 0.

## Status

- Tahap 0 (pembuktian mesin) selesai dibuat di Linux, di branch `tahap-0-mesin-pob`. 85 tes lulus, termasuk 15 di Wine.
- **Terbukti di Windows asli pada 25 Des 2026.** `hasil-tes.txt` dari laptop pemilik berisi `HASIL: LULUS` dengan PoB 0.28.1: build contoh cocok (114 angka), build Monk pemilik cocok (116 angka), ganti ring cocok (26 angka). Tidak ada file PoB atau build yang berubah.
- **Tahap 1 (aplikasi) sudah dibuat** di branch `tahap-1-aplikasi`: Panduan awal, Karakterku, Cek item, Rak, dan Resource. Zip untuk pemilik ada di `dist/asisten-poe2.zip`.
- **Pemeriksaan Tahap 1 (25 Des 2026):** ganti item di build pemilik sama dengan jendela PoB, dan sembilan build publik dari delapan class lain cocok (1.006 angka, 0 beda). Tujuh senjata yang disalin pemilik dari game juga terbaca benar. Ring dan armour dari game belum dicoba.
- **Tahap 2 (Pakai resource) sudah dibuat** di branch `tahap-2-pakai-resource`: paling banyak tiga langkah craft, dan petunjuk apa yang dicari sambil grinding, di layar Resource. Satu craft rune di game sungguhan cocok dengan janjinya (13 angka, 0 beda); essence dan orb belum dicoba.
- **Tahap 3 (Tanya Claude) sudah dibuat** di branch `tahap-3-tanya-claude`: ekstensi untuk aplikasi Claude yang membaca data aplikasi ini, dengan izin yang mati secara bawaan. Sudah dipasang di aplikasi Claude pemilik, dan sepuluh pertanyaan uji tidak menghasilkan angka karangan; untuk harga, Claude mencari sendiri di web.
- **Tahap 4 (Beli) sudah dibuat** di branch `tahap-4-beli`: menu Beli menyusun pencarian di situs trade resmi untuk satu slot, dengan panduan membeli pertama. Dari item acak yang lolos saringannya, 1.090 dari 1.092 memang PAKAI. Tiga item dari pencarian sungguhan (ring, quarterstaff, body armour) juga lebih baik dari gear pemilik. Belum ada pembelian sungguhan: trade baru terbuka kalau akunnya punya karakter level 25, dan pemilik masih level 18. Ini tahap terakhir di rancangan.
- **Tahap 5 (Naik level) sudah dibuat** di branch `tahap-5-level-up`, dengan kuasa penuh dari pemilik saat ia tidur: passive, support gem, dan level skill gem berikutnya, pilihan musuh, jewel, flask, charm, ringkasan "Berikutnya", riwayat bergambar, tampilan baru, dan dokumentasi. Satu pertukaran support gem di game sungguhan cocok dengan janjinya (12 angka, 0 beda), dan satu passive (Tenfold Attacks) memberi DPS yang sama dengan panel Skills di game (187). Dua bug saran yang ditemukan saat itu diperbaiki di 0.5.1. Keputusannya belum ditinjau pemilik.
- **Tahap 6 (Tanpa PoB) sudah dibuat** di branch `tahap-6-tanpa-pob`: mesin PoB ikut di dalam paket, perubahan dicatat di aplikasi (level, Act, passive, gem, gear, hadiah quest) dengan Batalkan, dan karakter bisa dibuat dari nol. Level dan passive yang dicatat pemilik di aplikasi sama persis dengan impor baru dari akun (16 angka, 0 beda); gear dan gem belum dibandingkan begitu. Impor langsung dari akun belum bisa, karena Grinding Gear Games tidak menerima pendaftaran aplikasi.
- **Tahap 7 (Tampilan) sudah dibuat** di branch `tahap-7-tampilan`: batu dan emas, kolom karakter di semua layar, label seperti loot, dan loading "Pohon passive" yang dipilih pemilik. Hitungannya tidak berubah.
- **Tahap 8 (Impor & ekspor) sudah dibuat** di branch `tahap-8-impor-ekspor`: impor dari kode, link, dan berkas dengan ringkasan dulu, dan ekspor ke kode, berkas PoB, dan `.build` untuk build planner di game. Impor langsung dari akun tetap belum bisa.
- **Tahap 9 (Passive tree dan Rencana build) sudah dibuat** di branch `tahap-9-pohon-rencana`: passive tree lengkap di Naik level, dan sampai tiga arah untuk poin berikutnya yang dihitung dari stat karakter, bisa diikuti dan disimpan untuk game. Jarak di pohon sama dengan PoB untuk semua passive. Berkas `.build`-nya muncul di passive tree game pada 29 Des 2026.
- **Tahap 10 (Putusan kilat) sudah dibuat** di branch `tahap-10-putusan-kilat`: putusan item muncul beberapa detik di atas game langsung setelah Ctrl+C, kalau pemain menyalakannya di Cek item. Terbukti di atas game sungguhan pada 29 Des 2026 (Steam, Windowed Fullscreen 1920 × 1080), juga Ctrl+C kedua ke Rak.
- **Tahap 11 (Catatan otomatis) sudah dibuat** di branch `tahap-11-catatan-otomatis`: level dan Act dicatat sendiri dari log game kalau pemain menyalakannya, dengan pengingat poin passive. Cocok dengan log asli pemilik sampai level 19; belum dicoba selama game berjalan.
- **Tahap 12 (Siap ke Act berikutnya?) sudah dibuat** di branch `tahap-12-siap-act`: berapa pukulan boss biasa yang bisa ditahan di Act berikutnya, dan slot yang paling menolong, di Karakterku. Boss-nya perkiraan PoB; belum dibandingkan dengan boss di game.
- **Tahap 13 (Filter loot dan perapian akhir) sudah dibuat** di branch `tahap-13-filter-loot`: filter loot untuk game, layar Periksa aplikasi, pemakaian PoB baru diuji sampai tuntas, dan seluruh kode sejak Tahap 10 diperiksa ulang. Filternya diterima game sungguhan pada 29 Des 2026. Sejak 0.16.1 (branch `tahap-14-putusan-seketika`) putusan item tampil seketika dengan hitungan cepat, lalu dipastikan hitungan penuh, dan sejak 0.17.0 (branch `tahap-15-simpan-dari-game`) Ctrl+C kedua menyimpan item ke Rak.
- **Pra-rilis pertama: 0.17.0** (branch `tahap-16-rilis`), dengan lisensi MIT, di halaman Releases GitHub. Dinaikkan menjadi rilis biasa setelah pemilik menguji di game.
- **Tahap 17 (Susun ulang poin passive) sudah dibuat** di branch `tahap-17-susunan-passive`: mencari susunan passive yang lebih baik dengan jumlah poin yang sama, dan cahaya yang mengalir di passive tree. Angkanya sama dengan build yang sungguh disusun begitu; belum dicoba di game. Terbit sebagai pra-rilis 0.18.0.
- **Tahap 18 (Kenapa dia lebih sakit?) sudah dibuat** di branch `tahap-18-bedah-build`: membedah build orang lain bagian demi bagian terhadap karakter pemain, di Impor & ekspor. Dicoba dengan dua karakter publik level 98 dan 100.
- **Tahap 19 (Mesin waktu) sudah dibuat** di branch `tahap-19-mesin-waktu`: karakter di level-level berikutnya dengan gear yang sekarang, di Naik level. Angkanya sama dengan karakter yang sungguh diubah ke level itu; belum dibandingkan dengan game.
- **Tahap 20 (Kartu karakter) sudah dibuat** di branch `tahap-20-kartu-karakter`: gambar karakter untuk dipamerkan, dengan sumbangan tiap gear dan sepuluh lukisan Jepang yang domain publik. Pemilik sudah menempelnya di Discord dan muncul utuh. Terbit bersama Tahap 18 dan 19 sebagai pra-rilis 0.21.0.
- **Tahap 21 (Kenapa putusannya begitu) sudah dibuat** di branch `tahap-21-kenapa`, setelah pemilik bingung kenapa mask putih mendapat PAKAI: satu baris efek yang paling menyebabkan perubahannya, dan peringatan mana. Pemilik sudah mencobanya di game.
- **Tahap 22 (Sudah kupakai dari dalam game) sudah dibuat** di branch `tahap-22-sudah-kupakai`, atas permintaan pemilik: Ctrl+Shift+C mencatat item yang baru dicek sebagai gear yang dipakai. Pemilik sudah mencobanya di game pada 30 Des 2026.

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
- Clipboard dibaca hanya saat jendela aplikasi dibuka, dan kalau Putusan kilat menyala, tepat satu kali untuk setiap Ctrl+C di game. Salinan di program lain tidak dibaca, dan keyboard tidak dipantau: satu-satunya tombol di luar jendela aplikasi adalah Ctrl+Shift+C, yang didaftarkan ke Windows hanya selama game di depan dan ada item yang baru dicek. Ini dari aturan GGG; melanggarnya bisa membuat akun pemilik ditutup.
- Log game dibaca hanya kalau pemain menyalakan Catat otomatis, dan tidak pernah diubah. Yang dipakai hanya baris level, area, dan poin. Isi chat tidak disimpan, ditampilkan, atau dikirim, juga tidak saat memeriksa sesuatu untuk pemilik.
- Tidak mengarang angka, peluang, atau harga. Kalau datanya tidak ada, katakan tidak ada.
- Filter loot tidak pernah menyembunyikan item, dan berkasnya hanya memakai kata kunci dari dokumentasi resminya.
- Item dinilai apa adanya: quality tidak dinaikkan dan rune dari item lama tidak disalin.
- Internet hanya untuk link build yang ditempel pemain, dan hanya lewat `app/data/build-links.ts`. Tidak ada data pemain yang dikirim, dan tidak ada berkas yang ditimpa.

## Kode

- `engine/host/pobhost.c`: memuat LuaJIT dan menjalankan skrip Lua. Di Windows memakai `lua51.dll` dari folder PoB yang diberikan.
- `engine/lua/`: `stubs.lua` (menyalakan PoB, baca-saja), `api.lua` (yang bisa diminta dari mesin), `craft.lua` (mencoba perubahan item), `lookup.lua` (rincian gear dan pencarian di data PoB), `trade.lua` (nomor stat dan kategori di situs trade), `levelup.lua` (passive dan support gem yang dekat, dan level skill gem), `flasks.lua` (angka flask dan charm), `edit.lua` (menerapkan perubahan pemain dan membuat build baru), `transfer.lua` (meninjau build lain, dan berkas untuk build planner di game), `tree.lua` (seluruh passive tree), `watch.lua` dan `copies.lua` (mengenali Ctrl+C di game untuk Putusan kilat, tanpa membuka clipboard), `outlook.lua` (karakter di Act berikutnya), `filter.lua` (data untuk filter loot), `blend.lua` (karakter dengan sebagian dari build lain), `future.lua` (karakter di level nanti), `card.lua` (karakter dengan satu slot kosong), `explain.lua` (item tanpa satu baris efeknya), `bridge.lua` (JSON per baris), `selftest.lua` (laporan tes Tahap 0).
- `app/core/`: aturan murni. `verdict.ts` menentukan PAKAI, TERGANTUNG, LEWATI, atau SIMPAN; semua batas angkanya di `thresholds.json`, dan `explain.ts` memilih alasannya. Pesan kesalahan untuk pemain di `messages.ts`. `craft-rules.json` berisi cara kerja tiap currency dengan sumbernya; `craft.ts` memilih langkahnya. `trade.ts` menyusun pencarian di situs trade, `levelup.ts` memilih passive, support gem, dan level skill gem, `next.ts` dan `history.ts` untuk Karakterku, `build-code.ts`, `build-diff.ts`, dan `dissect.ts` (dari mana beda dua build) untuk Impor & ekspor, `passive-tree.ts` (jalan di pohon), `build-plan.ts` (arah build), `rearrange.ts` (susunan yang lebih baik), dan `future.ts` (sampai kapan gear-nya cukup) untuk Naik level, `quick.ts` isi dan letak kotak Putusan kilat, `game-log.ts` arti baris log game, `outlook.ts` siap atau belum ke Act berikutnya, `card.ts` dan `card-labels.ts` isi Kartu karakter, `loot-filter.ts` isi filter loot, `health.ts` isi Periksa aplikasi.
- `app/engine/`: `client.ts` (satu proses mesin), `service.ts` (antrean, batas waktu, nyala ulang), `guard.ts` (memilih PoB yang disertakan atau salinan yang lebih baru), `copies.ts` (proses pengamat salinan).
- `app/data/`: `pob-files.ts` (mencari PoB dan build), `build-links.ts` (membaca link build), `game-log.ts` (mencari dan membaca log game), `store.ts` (data pemain).
- `app/claude/`: `tools.ts` (alat dan aturan untuk Claude), `answers.ts` (jawabannya), `pipe.ts` (jalan dari aplikasi Claude ke sini), `bridge.ts` (isi ekstensinya). `tools.ts` dan `pipe.ts` ikut masuk ke ekstensi, jadi tidak boleh memuat bagian lain aplikasi.
- `app/crafts.ts`: menghitung saran craft di latar belakang. `app/planner.ts`: pohon dan arah build untuk karakter yang terbuka. `app/rearranging.ts`, `app/dissecting.ts`, `app/forecasting.ts`, dan `app/carding.ts`: pencarian susunan, bedah build, mesin waktu, dan isi kartu, sepotong demi sepotong. `app/assistant.ts`: seluruh aplikasi tanpa jendela. `app/logbook.ts`: mengikuti log game. `app/quick.ts`: Putusan kilat tanpa jendelanya. `app/main/`: jendela Electron, dan kotak di atas game (`quick-boxes.ts`). `app/ui/`: layar Preact; `side.tsx` kolom karakter, `opening.tsx` dan `tree.ts` layar loading, `motion.tsx` semua yang bergerak, `passives/` gambar passive tree dan cahayanya, `light.ts` dan `shaders.ts` untuk kartu grafis (jangan tertukar dengan `tree.ts`, pohon di layar loading). `card/` menggambar Kartu karakter. Gambarnya dari `packaging/tampilan/` (Blender) dan `packaging/kartu/` (lukisan domain publik; sumber setiap lukisan wajib dicatat di README-nya).

## Perintah di laptop ini

- `npm install`, lalu `npm run setup` sekali. Setup menyalin PoB 0.28.1 yang terpasang ke `.dev/` untuk tes. Kalau PoB sudah lebih baru, simpan salinan yang ada.
- `npm test`: semua tes, sekitar 2 menit, atau 5 menit kalau game sedang terbuka. `npm run typecheck`: cek tipe.
- `npm run screenshots`: memotret ulang gambar di `docs/gambar` setelah tampilan berubah. `npm run icon`: membuat ulang ikon dari `packaging/icon.png`.
- `npm start`: membuka aplikasi. `npm run package`: membuat `dist/asisten-poe2.zip`. Folder `dist/Asisten PoE2` ikut diganti hanya kalau aplikasinya tidak sedang terbuka.
- npm memakai Node 24 dari `node_modules`, bukan Node 20 yang terpasang. Menjalankan satu berkas tes: `node_modules/node/bin/node.exe --test tests/<nama>.test.ts`.

Skrip `.sh` di `scripts/` untuk Ubuntu 24.04 dan membuat paket tes Tahap 0. Di laptop ini tidak ada WSL.
