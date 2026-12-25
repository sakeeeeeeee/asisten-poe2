# Tahap 0: keputusan dan sisa pekerjaan

Catatan ini berlaku di atas [rencana Tahap 0](../plans/2026-12-25-tahap-0-mesin-pob.md) kalau keduanya berbeda.

## Keputusan

### Angka yang dilihat pemain

- **Item dicoba dengan benar-benar memakainya di build, lalu build aslinya dimuat ulang.** `calcFunc` dari rencana tidak dipakai. Alasannya: `calcFunc` salah kalau item memberi skill, atau kalau skill utama pindah ke weapon set lain.
- **Kalau skill utama pindah ke weapon set lain, angkanya mengikuti PoB.** Alasannya: satu aturan untuk semua kasus, yaitu angka PoB saat item itu dipakai.
- **Skill yang diberikan item lama dan item baru membawa semua pilihan pemain:** support, tanda Full DPS, dan aktif atau tidaknya. PoB sendiri membuat grup baru yang kosong. Alasannya: menempel item yang sama persis tidak boleh mengubah angka, dan item yang lebih bagus tidak boleh terlihat lebih buruk. Kalau di game support-nya ternyata hilang, DPS yang tampil terlalu tinggi sampai support itu dipasang lagi.

### Hasil tes

- **Ada hasil ketiga, `BELUM LENGKAP` (exit 4).** `LULUS` butuh minimal satu build pemain yang cocok; menurut rencana, tanpa build pun hasilnya `LULUS`. Alasannya: tanpa build pemain, hitungan untuk karakternya belum terbukti. Exit lainnya tetap: 0 `LULUS`, 2 `GAGAL`, 3 PoB tidak ditemukan.
- **Build tanpa angka tersimpan disebut "tidak bisa dibandingkan", bukan "cocok".** Setiap "cocok" menyebut jumlah angka yang dibandingkan. Alasannya: tidak membandingkan apa pun jangan sampai terlihat seperti lulus.
- **Selisih di build contoh hanya berarti `GAGAL` pada PoB 0.28.1**, versi yang membuatnya. Di versi lain itu cuma catatan, kecuali tidak ada satu pun angka selain nol yang cocok. Alasannya: versi baru memang bisa mengubah angka.
- **Cek item di build contoh ikut dinilai**, dengan 26 angka di `reference.json`, juga hanya pada PoB 0.28.1. Alasannya: tidak ada tes lain yang memeriksa penggantian item di Windows. File itu ikut di zip.

### Cara kerja program

- **Folder PoB dicari oleh `pobhost.c`, bukan `selftest.lua`.** Alasannya: di Windows, Lua dimuat dari folder PoB, jadi belum bisa dipakai untuk mencarinya.
- **PoB yang belum pernah dibuka (ada `first.run`) ditolak.** Alasannya: `Launch.lua` akan menjalankan pembaruan PoB di dalam proses kita.
- **Kalau program dibuka dari ikonnya, laporan disimpan di sebelah program**, bukan di folder kerja. Alasannya: setelah sesuatu diseret ke ikon, folder kerjanya bisa saja folder PoB.
- **Memori Lua dibersihkan lebih sering daripada bawaan PoB** (`setpause` 150, bukan 400). Alasannya: 100 cek item berturut-turut memakai sekitar 2 GB, dan dengan 150 di bawah 1 GB.

## Dibawa ke Tahap 1

### Hasil cek item

- Batas resist belum ada di hasil, padahal aturan PAKAI/TERGANTUNG/LEWATI membutuhkannya.
- Baris yang tidak terbaca baru dilaporkan untuk item baru, belum untuk item yang diganti.
- Syarat level dan atribut yang tidak terpenuhi belum diberitahukan.
- Hasil tidak menyebutkan bahwa senjata dua tangan juga melepas shield. Angkanya sudah benar.
- Hasil tidak menyebutkan skill dan weapon set mana yang dipakai untuk angka `after`.

### Kecepatan dan memori

- Setiap slot memuat ulang build, sekitar 0,5 detik. Ini terlalu lambat kalau banyak item dihitung ulang, misalnya di rak. Ide: pakai `calcFunc` untuk item biasa, dan cocokkan dulu hasilnya dengan cara sekarang.
- Bersihkan memori di antara dua cek, saat pemain tidak menunggu. Di Wine, cek paling lambat 3,2 detik, sedikit di atas target 3 detik.
- "Memori Lua" di laporan hanya diukur di antara langkah, jadi puncaknya bisa lebih tinggi.

### Ketahanan program

- `PobEngine.stop()` perlu batas waktu.
- PoB yang kita jalankan tidak membaca `Settings.xml` milik pemain. Penggantinya `GetUserPath` mengembalikan teks kosong, jadi PoB mencarinya di akar drive dan memakai pengaturan bawaan.
- `bridge.lua` membaca JSON di luar `xpcall`. JSON dengan 200.000 kurung bersarang mematikan mesin; seharusnya dibalas `bad_request`.
- Selisih dengan angka NaN tampil sebagai 0 dan 0.
- Di Windows, `pobhost` harus dijalankan tersembunyi supaya tidak muncul jendela konsol.
- Folder PoB untuk PoE1 diterima sebagai PoB. Isi laporannya belum dites.
- Dua file `.lua` dari subfolder PoB yang diseret bersamaan ke ikon membuat jendela langsung tertutup.

### Yang belum dibuktikan

- Lima build asli dari class berbeda (bagian 9 spec).
- Satu item yang ditukar, dicocokkan dengan jendela PoB sendiri.
- Item unique dan passive yang mengubah cara item dipakai belum diperiksa semuanya.
- Di Windows asli, angka yang dibulatkan ke bawah mungkin beda 1 karena pustaka matematika Microsoft, dan itu berarti `GAGAL`. Rinciannya ada di laporan.

### Kode dan tes

- Beberapa aturan dan teks laporan ada di `pobhost.c` dan juga di `selftest.lua`.
- `host.home()` hanya dipakai oleh satu tes.
- Tes "cek item di bawah 3 detik" bisa sesekali gagal di komputer lambat.
- Tes `Life * 1.05` di `build.test.ts` membandingkan angka persis, jadi bisa gagal kalau build contoh dibuat ulang.
- Belum ada tes untuk penghapusan `main.popups` di `api.lua`.
