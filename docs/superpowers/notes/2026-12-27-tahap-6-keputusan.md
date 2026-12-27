# Tahap 6: keputusan dan sisa pekerjaan

Catatan ini berlaku di atas [rencana Tahap 6](../plans/2026-12-27-tahap-6-tanpa-pob.md) kalau keduanya berbeda. Dikerjakan malam 27 Des 2026 di branch `tahap-6-tanpa-pob`, setelah pemilik menyetujui ketiga tahapnya.

## Keputusan yang mengubah rencana

- **Mesin yang disertakan dipakai langsung dari foldernya**, tanpa disalin dan diuji ulang di laptop pemain. Ia sudah diuji sebelum masuk paket. Salinan lama di folder data (sekitar 200 MB) dihapus sendiri.
- **Paketnya hanya bertambah 6 MB** (152 jadi 158 MB), karena gambar PoB tidak dipakai.
- **Act ditambahkan.** Setiap act mengurangi resist 10%, dan bawaan PoB adalah akhir game (−60%). PoB menebaknya dari jumlah passive saat mengimpor. Aplikasi tidak menebak diam-diam: ia menawarkan tebakan itu, dan pemain yang memutuskan.
- **Hadiah quest ditambahkan**, karena bonusnya tetap dan ada di data pohon passive PoB.
- **"Sudah kupakai" menghapus item lama dari berkas build**, supaya berkasnya tidak terus membesar. Batalkan tetap mengembalikannya.
- **Charm tanpa tempat kosong** tidak punya tombol "Sudah kupakai" di Cek item, karena aplikasi tidak tahu charm mana yang dilepas. Slotnya dipilih di Ubah karakter.
- **Impor baru dari PoB menggantikan** semua yang dicatat di aplikasi, dan pemain diberi tahu.
- Nomor versi: 0.7.0 untuk mesin, 0.8.0 untuk mencatat perubahan, 0.9.0 untuk karakter dari nol.

## Kenapa karakter tidak diambil dari akun

[Dokumen pengembang](https://www.pathofexile.com/developer/docs) Grinding Gear Games, dibaca 27 Des 2026, menulis bahwa pendaftaran aplikasi baru sedang tidak diproses. API-nya sendiri sudah punya karakter PoE2 lengkap dengan gear, passive, dan skill. Satu pendaftaran hanya untuk satu produk, jadi client id milik PoB tidak dipakai. Kalau pendaftarannya dibuka lagi, ini yang paling layak dikerjakan.

## Terbukti

- Mesin dari folder yang dipangkas menjawab sama persis dengan PoB yang utuh, dan aplikasi hasil paket menampilkan teks yang sama di komputer tiruan tanpa PoB.
- Setiap perubahan (level, passive, gear, support, level gem) menghasilkan angka yang sama dengan melakukannya di PoB, disimpan, lalu dibuka lagi, dan sama dengan janji yang tampil sebelumnya.
- **Build contoh yang disusun ulang dari nol** lewat metode yang sama dengan layarnya punya angka yang sama dengan aslinya.
- **Karakter pemilik disusun ulang dari nol**, 27 Des 2026: Monk level 18 dengan 10 gear, semua skill dan support-nya, 21 passive, dan 3 hadiah quest. Dibandingkan dengan impornya dari akun: 12 angka sama, 0 beda. Yang dipakai metode mesinnya, bukan diketik di layar.
- Tes: 432 lulus, 14 dilewati karena butuh Linux atau Wine.
- **Versi 0.9.0 dipasang dan dibuka di laptop pemilik**, 27 Des 2026 pukul 02.53: karakter, 7 item di Rak, dan DPS 171 tetap sama. Salinan PoB lama di folder datanya terhapus sendiri (sekitar 205 jadi 8 MB).
- **Angkanya cocok dengan panel Skills di game**, dari screenshot pemilik 27 Des 2026 pukul 16.26. Panel itu tidak menghitung armour musuh. Dengan armour musuh 0, PoB memberi Ice Strike 180,32 DPS, shockwave Tempest Bell 60,33, dan ledakan Herald of Ice 88,75. Di game tertulis 181, 61, dan 89, jadi ketiganya sama kalau dibulatkan ke atas. Aplikasi menampilkan 171 untuk Ice Strike karena armour monster level 18 memotong physical damage-nya dari 8 jadi sekitar 4. Sejak 0.9.1 angka panel itu ikut ditampilkan, dibulatkan ke atas, dan hanya kalau serangannya tidak bisa meleset.
- **Versi 0.9.1 terpasang di laptop pemilik** (27 Des 2026) dan menampilkan 171 DPS dengan "sekitar 181" di bawahnya, sama dengan game.
- **"Jendela selalu di atas" ditolak Windows selama pemilik bermain.** Yang diukur: jendela terlihat pun tidak menjadi topmost saat game di depan. Aplikasi memintanya lagi saat diklik. Belum dilihat langsung apakah jendelanya lalu bertahan di atas game.
- **Perubahan sungguhan yang dicatat di aplikasi cocok dengan game**, 27 Des 2026 pukul 17.16: pemilik naik ke level 19, mengambil Tenfold Attacks, dan mencatat keduanya di aplikasi. Aplikasi menampilkan "sekitar 187" (186,24), dan pemilik melihat 187 di panel Skills. Catatannya juga sama dengan impor lama yang level dan passive-nya diubah dengan tangan: 16 angka sama, 0 beda. Dari game yang dicocokkan hanya DPS itu.
- **Catatan di aplikasi sama dengan impor baru dari akun**, 27 Des 2026 pukul 17.35, setelah perubahan di atas dikerjakan di game: 16 angka sama, 0 beda, termasuk DPS, Life 466, resist, dan max hit. Isi build-nya juga sama: 26 titik passive, 13 item, semua skill dan support, dan hadiah quest. Setelah Save di PoB, aplikasi memakai impornya dan angkanya tidak berubah. PoB melewati satu gem bernama "Removed Skill", seperti di dua impor sebelumnya.

## Belum terbukti

- Perubahan gear, support, dan level gem yang dicatat di aplikasi, dibandingkan dengan impor baru. Yang sudah dibandingkan baru level dan passive.
- PoB yang lebih baru dari 0.28.1, karena belum ada.
- Passive khusus weapon set tidak bisa dicatat di aplikasi. Untuk itu impor lewat PoB.
