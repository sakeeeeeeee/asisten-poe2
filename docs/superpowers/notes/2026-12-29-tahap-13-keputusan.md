# Tahap 13 (Filter loot dan perapian akhir): keputusan

29 Des 2026. Berlaku di atas rencananya. Pemilik menyetujui keempat bagiannya sekaligus di chat ("boleh men"), untuk dikerjakan sampai terpasang dan di-push.

## Filter loot

- **Tidak pernah ada blok `Hide`.** Filter tidak tahu isi item, jadi menyembunyikan sesuatu bisa membuat pemain kehilangan barang bagus.
- **Aturannya dari [dokumentasi resmi](https://www.pathofexile.com/item-filter/about)**, dibaca 29 Des 2026. Dokumentasinya tidak menyebut nama kelas PoE2, dan hanya menandai sebagian kondisi yang khusus PoE2.
- **Nama kelas, currency, dan bentuk kondisi dicocokkan dengan filter PoE2 milik [NeverSink](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2)** (0-SOFT 1.0.3b). Hanya fakta namanya yang dipakai. `DropLevel` tidak dipakai di sana, jadi di sini juga tidak.
- **Armour dikenali dari defence-nya** (`BaseEvasion` dan sejenisnya), bukan dari namanya. Nama base hanya untuk senjata dan flask, karena satu nama yang salah membuat seluruh berkas ditolak.
- **Jenis armour yang cocok** adalah yang attribute-nya terpenuhi pada base yang tidak lebih dari 8 level di bawah base terbaik untuk level itu. Senjata di weapon set lain juga dihitung dipakai.
- **Foldernya `Documents\My Games\Path of Exile 2`**, menurut petunjuk NeverSink. Kalau folder itu tidak ada, dialognya terbuka di Documents.

## Periksa aplikasi

- **"Menunggu" dibedakan dari "Bermasalah"**: yang belum pernah terlihat jalan belum tentu rusak.
- **Game dikenali dari judul atau jenis jendelanya.** Jenisnya (`POEWindowClass`) belum dilihat langsung di laptop ini. Kalau salah, judulnya tetap dipakai.
- **Laporannya tanpa nama karakter dan folder**, supaya aman dikirim ke orang lain.

## Tahan patch baru

- Diuji: PoB dengan nomor versi lebih baru yang dipasang pemain dipakai begitu aplikasi dibuka lagi, dengan karakter yang sama.
- Gear yang tidak dikenal PoB dianggap tanda game-nya lebih baru. Currency dan gem tidak, karena memang tidak bisa dicek.
- Kalau PoB yang baru tidak bisa dijalankan aplikasi ini, yang disertakan tetap dipakai dan pemain diberi tahu (sejak Tahap 6).

## Pemeriksaan ulang

Kode sejak Tahap 10 dibaca ulang dua kali, lalu aplikasinya dicoba sebagai pemain baru di komputer kosong. Yang diperbaiki:

- Catat otomatis bisa menurunkan level yang baru dicatat atau diimpor pemain. Sekarang dibandingkan lagi tepat sebelum dicatat.
- Setelah impor baru dari PoB, act dari log tidak dipakai lagi. Sekarang log dibaca lagi dari awal untuk impor yang belum pernah dilihat aplikasi.
- Filter meredupkan senjata di weapon set kedua, dan menonjolkan armour yang tidak bisa dipakai sama sekali.
- Saran ketahanan menyarankan damage untuk karakter level rendah.

## Putusan seketika (0.16.1)

Ditambahkan malam itu juga, setelah pemilik bilang masih ada waktu.

- **Putusan tampil 0,15 sampai 0,22 detik setelah Ctrl+C**, dulu 1,4 sampai 1,8 detik. Hitungan cepat PoB memberi angka yang sama dengan memakai item itu sungguhan.
- **Diuji dengan 604 item acak** dari data mod PoB, dengan sampai enam efek, di karakter pemilik dan di build contoh: 604 sama persis, 0 beda. Rata-rata 15 milidetik dibanding 350 sampai 750.
- **Hitungan penuh tetap dijalankan** di belakangnya. Kalau hasilnya sama, kotaknya tidak diulang; kalau beda, diganti.
- **Sepuluh class di tiga tingkat level** dicoba di semua fitur: 240 permintaan, 0 gagal.

## Simpan ke Rak dengan Ctrl+C kedua (0.17.0)

Disetujui pemilik di chat ("lanjut dulu aja men").

- **Hanya kalau kotaknya menawarkannya.** Setelah kotaknya hilang, Ctrl+C menampilkan putusannya lagi seperti biasa.
- **LEWATI tidak ditawarkan**, supaya menekan dua kali untuk membaca ulang tidak menyimpan barang yang tidak berguna.
- **Dua tekanan yang sangat cepat juga dihitung**: yang kedua diingat sampai putusannya siap.
- **Menahan Ctrl+C** membuat game menyalin berulang kali, jadi bisa terbaca sebagai tekanan kedua. Akibatnya hanya satu item tambahan di Rak.
- **Rak dinilai dengan hitungan cepat**, tanpa dipastikan hitungan penuh, karena 604 item acak tidak pernah berbeda. Dengan data pemilik mesin bebas 4,6 detik setelah aplikasi siap, dulu 7,1, dan nilai ketujuh itemnya sama persis.
- Di atas jendela tiruan dengan salinan data pemilik: Rak bertambah dari 7 ke 8, dengan dua kali baca untuk dua tekanan.

## Pra-rilis pertama (0.17.0)

Disetujui pemilik di chat pada 29 Des 2026 ("boleh men, lakukan apa yang bisa kamu lakukan dan aku akan ikut saran mu").

- **Lisensi MIT** atas nama akun GitHub pemilik, sama seperti PoB. Di dalam zip namanya `LISENSI.txt`, karena `LICENSE` di folder itu milik Electron.
- **Pra-rilis, bukan rilis biasa**, karena yang di bawah "Belum terbukti" belum dicoba di game, dan aplikasinya baru jalan di satu laptop. Dinaikkan menjadi rilis biasa setelah pemilik mengujinya.
- **Putusan kilat tetap mati secara bawaan.** Bahwa ia sesuai aturan GGG adalah pembacaan kami atas dokumennya, bukan persetujuan mereka. Halaman rilisnya mengatakan itu.
- **Laporan masalah** lewat formulir di GitHub, dengan isi "Salin laporan" yang tidak memuat nama karakter atau folder.
- Zip-nya diperiksa sebelum terbit: tidak ada data pemilik, Microsoft Defender tidak menemukan ancaman, dan path terpanjangnya 142 huruf (batas Windows 260).

## Terbukti

- Pemain baru tanpa PoB, tanpa game, dan tanpa data: semua layar terbuka tanpa galat, di lebar 1100 dan 480.
- Memori mesin tidak naik setelah puluhan cek item, perubahan, dan pembatalan: 675 MB di awal, 674 MB di akhir.
- Setiap baris filter sah menurut aturan resminya, dibaca balik oleh tesnya.

## Belum terbukti

Semuanya butuh game terbuka, kecuali yang terakhir. Langkahnya di `docs/uji-di-game.md`.

- ~~Filter loot dimuat game tanpa ditolak.~~ **Terbukti pada 29 Des 2026**: `item_filter_loaded_successfully` di pengaturan game berisi filter dari aplikasi ini. Pemilik sempat mengklik berkasnya di Windows dan bingung karena ditanya mau dibuka dengan apa, jadi petunjuknya diperjelas.
- Catat otomatis selama game berjalan. Putusan kilat di atas game sudah terbukti pada 29 Des 2026.
- Passive tree saat game terbuka. Berkas `.build` sudah terbukti pada 29 Des 2026: rencana pemilik muncul di passive tree game (tekan P, lalu daftar di kiri atas).
- Seberapa dekat "boss biasa" PoB dengan boss di campaign.
- Gear, support, dan level gem yang dicatat di aplikasi dibanding impor baru, Ice Strike level 6, dan pembelian pertama di level 25.
- Aplikasinya di laptop lain.
