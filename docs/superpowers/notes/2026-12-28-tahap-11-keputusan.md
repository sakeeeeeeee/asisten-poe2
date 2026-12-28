# Tahap 11 (Catatan otomatis): keputusan

28 Des 2026. Berlaku di atas rencananya. Pemilik mengizinkan log game-nya dibaca, melihat hasilnya, lalu menyetujui rancangannya ("boleh men ikut saran mu").

## Yang dipelajari dari log pemilik

- Semua 18 kenaikan level ada, dari 2 sampai 19, dan tidak ada nama lain yang naik level.
- Dari chat dan pesan lain hanya jumlah dan bentuk barisnya yang dilihat. Isi chat tidak dibuka.
- Passive yang diambil, gem, gear, dan hadiah quest selain poin tidak tercatat di log.
- Nama di log berbeda dengan nama karakter di aplikasi, jadi pemain memilihnya sendiri.

## Keputusan

- **Level dan Act hanya naik.** Kembali ke kota Act 1 tidak mengubah "Sampai di".
- **Act diambil dari kode area** (`G1_` sampai `G6_`, dan `Map…` untuk endgame), sama dengan `Data/WorldAreas.lua` di PoB. Hideout, trial, dan area liga tidak mengubah apa-apa.
- **Area hanya dipakai kalau jelas milik siapa.** Satu sesi, di antara dua login, milik karakter yang namanya muncul di situ. Tanpa nama, dipakai hanya kalau di seluruh log tidak ada nama lain. Pemain dengan dua karakter kadang harus menunggu naik level sampai Act-nya tercatat.
- **Yang dibatalkan tidak dicatat lagi**, karena `readTo` mengingat waktu baris terakhir. Karena waktu di log hanya sampai detik, baris baru menunggu dua detik supaya yang sedetik tidak terlewat.
- **Nama yang dipakai lagi** untuk karakter baru dihitung dari level 2 yang terakhir.
- **Poin yang belum dicatat** memakai cara PoB: passive di dua weapon set tidak dihitung dua kali. Untuk pemilik hasilnya pas: 18 dari level dan 4 dari quest, 22 terpakai, sisa 0.
- **Log baru dibaca setelah pemain menekan "Cari namaku di log"**, supaya ia sudah membaca penjelasannya dulu.
- **Tidak ada kotak di atas game** saat naik level. Dokumen GGG membolehkan membaca log, tapi tidak membahas itu.
- **Claude tidak mendapat isi log**, juga tidak nama di game.

## Terbukti

- Dengan salinan data dan salinan log pemilik: menambah baris level 20 tercatat dalam 4 detik, dengan 1 poin tersisa. Masuk area Act 3 mengurangi resist 10. Batalkan dua kali mengembalikan level 19, Act 2, dan DPS 177. Hasilnya sama di aplikasi hasil paket, dan log aslinya tidak berubah.
- Log 70 MB dibaca dalam 0,4 detik, dan log pemilik (1,6 MB) dalam 0,02 detik.

## Belum terbukti

- Selama game sungguhan berjalan: apakah game langsung menulis barisnya, dan tidak terganggu.
- Bunyi baris untuk satu poin. Yang terlihat di log baru "2 Passive Skill Points".
- Game dengan bahasa selain Inggris: barisnya tidak akan dikenali.
- Act 3 dan seterusnya dengan log sungguhan.
- Yang dari tahap sebelumnya: Putusan kilat di atas game, passive tree dan berkas `.build` di game, gear, support, dan level gem yang dicatat di aplikasi dibanding impor baru, Ice Strike level 6, dan pembelian pertama di level 25.
