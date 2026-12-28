# Filter loot, Periksa sendiri, dan tahan patch: rancangan

Disetujui pemilik di chat pada 29 Des 2026 ("boleh men"), untuk dikerjakan sampai terpasang dan di-push malam itu juga. Rencananya di `docs/superpowers/plans/2026-12-29-tahap-13-filter-loot.md`.

## Filter loot

Aplikasi membuat berkas `.filter` untuk game, sesuai karakternya. GGG menulis bahwa [berkas filter boleh dibuat dengan alat](https://www.pathofexile.com/developer/docs/game), dan [aturan isinya](https://www.pathofexile.com/item-filter/about) dibaca 29 Des 2026.

- **Tidak ada yang disembunyikan.** Tidak ada blok `Hide`. Yang tidak cocok hanya dikecilkan dan diredupkan, jadi saran yang salah tidak membuat pemain kehilangan item.
- **Yang menonjol**, dari yang paling kuat: currency berharga, rare di slot yang paling perlu diperbaiki, uncut gem yang levelnya bisa menaikkan skill utama, unique, rare yang bisa dipakai, base yang lebih baik dari yang dipakai, flask yang lebih baik, lalu currency, rune, dan gem lain.
- **"Bisa dipakai"** berarti kelas senjata yang dipakai sekarang, dan armour dengan jenis defence yang attribute-nya terpenuhi pada base yang masih baru untuk levelnya.
- **Pemain yang menyimpan berkasnya**, dengan dialog yang terbuka di folder game kalau ada. Berkas yang sudah ada tidak pernah ditimpa; levelnya ada di nama berkas.
- **Filter tidak berubah sendiri.** Layar menyarankan membuatnya lagi setiap beberapa level.

Satu nama yang tidak dikenal game membuat seluruh filter ditolak. Karena itu armour dikenali dari angka defence-nya, bukan dari namanya. Nama kelas dan currency dicocokkan dengan filter PoE2 milik NeverSink; dari sana hanya fakta namanya yang dipakai, bukan isinya. Nama base senjata dan flask dari data PoB, sebanyak yang perlu saja.

## Periksa sendiri

Putusan kilat dan Catat otomatis bergantung pada hal di luar aplikasi yang belum pernah dilihat bekerja: judul jendela game, dan log-nya. Panel "Periksa aplikasi" menunjukkan per bagian apakah jalan, kapan terakhir terlihat, dan apa yang harus dilakukan kalau tidak. Isinya bisa disalin tanpa data pribadi.

## Tahan patch baru

- Jalan yang sudah ada diuji sampai tuntas: PoB yang lebih baru dipasang pemain, lalu aplikasi memakainya.
- Kalau hitungan memakai data yang lebih lama dari game, pemain diberi tahu. Aplikasi tidak bisa tahu patch game sendiri tanpa internet, jadi tandanya dari yang bisa dilihat: item yang tidak dikenal PoB.
