# Tahap 1: keputusan dan sisa pekerjaan

Catatan ini berlaku di atas [rencana Tahap 1](../plans/2026-12-25-tahap-1-aplikasi.md) kalau keduanya berbeda.

## Keputusan yang mengubah rencana

- **Mesin selalu jalan dari salinan PoB milik aplikasi** (`%APPDATA%\Asisten PoE2\pob\<versi>`), bukan dari folder PoB. Alasannya: Windows mengunci `lua51.dll` selama mesin menyala, dan `UpdateApply.lua` milik PoB mencoba menulis file tanpa batas, jadi pembaruan PoB bisa macet. Salinan ini juga cadangan kalau versi baru gagal. Passive tree versi lama (`0_*`) baru disalin kalau ada build yang membutuhkannya.
- **Syarat atribut diperiksa per slot.** PoB hanya melaporkan syarat tertinggi, jadi syarat gem bisa menutupi syarat item baru.
- **Skill yang memang sudah tidak bisa dipakai tidak disalahkan ke item.** DPS lalu tidak ikut dinilai, dengan keterangan.
- **Kalau ada yang menghalangi, alasannya hanya penghalang itu.** Perubahan angka tetap ada di rincian.
- **Item yang belum diidentifikasi tidak dinilai.** PoB akan menghitungnya seperti item tanpa efek.
- **Disk penuh:** aplikasi tetap menilai dengan data terbaru di memori dan memberi tahu pemain.
- **Build tanpa skill** tidak perlu konfirmasi skill, dan dinilai tanpa DPS.
- **Riwayat:** mengganti skill untuk versi yang sama mengganti catatannya, supaya DPS dari tebakan yang salah tidak tersimpan.

## Terbukti

- Semua tes mesin Tahap 0 berjalan di Windows asli, tanpa WSL. Tes `selftest` dan `windows` dilewati di Windows karena butuh Linux atau Wine.
- Dengan PoB dan build pemilik: buka pertama 10 detik (sekali untuk setiap versi PoB), berikutnya 2,5 detik, cek ring 0,8 detik. File PoB dan build tidak berubah.
- **Ganti item sama dengan jendela PoB.** Di salinan build Monk pemilik, tiga item berformat Ctrl+C (quarterstaff, ring di kedua slot, body armour) dipasang lewat jendela PoB 0.28.1 lalu disimpan. Ke-13 angka yang dipakai aplikasi sama di keempat kasus, dan 116 angka lain di file juga cocok.
- **Build dari class lain cocok.** Sembilan karakter publik level 99-100 dari poe.ninja dibuka dan disimpan di jendela PoB 0.28.1, setelah angka lamanya dihapus: Shadow, Druid, Huntress, Mercenary, Ranger, Sorceress (dua), Warrior, dan Witch. Dua memakai minion dan dua memakai Chaos Inoculation. 1.006 angka dibandingkan, 0 beda.
- **Menempel item yang sudah dipakai tidak mengubah angka** di semua slot gear kesembilan build itu, kecuali weapon set yang tidak dipakai skill utama, yang memang tidak dicoba.
- **Item yang disalin dari game terbaca benar.** Pemilik memakai aplikasinya sambil main dan menyimpan tujuh senjata ke Rak, semuanya dengan "Advanced Mod Descriptions" menyala. Damage, crit, attack speed, syarat level, dan atribut yang dihitung PoB sama dengan yang ditulis game di ketujuh item, dan teks advanced memberi angka yang sama dengan teks biasa.
- Aplikasi dari zip menyala di folder dengan spasi dan huruf beraksen, tanpa permintaan internet.

## Belum terbukti

- Ring dan armour yang disalin dari game. Ketujuh item asli tadi semuanya senjata; ring dan armour baru dites dengan teks yang ditulis sendiri.
- Ketujuh item asli tidak dipasang lagi di jendela PoB, karena game sedang terbuka. Buktinya adalah angka yang ditulis game.
- Pembaruan PoB sungguhan. Yang dites adalah versi buatan: satu rusak, satu berfungsi.

## Cara mengulang pencocokan dengan jendela PoB

Jangan memakai PoB pemilik. Salin `.dev/pob-installed` ke folder lain, hapus `installed.cfg`, dan lengkapi `TreeData` dari PoB terpasang supaya PoB tidak mengunduhnya. Tanpa `installed.cfg`, PoB menyimpan pengaturan dan build di foldernya sendiri. Taruh build di `Builds/` tanpa elemen `PlayerStat`, atur `defaultItemQuality="0"` dan `migrateAugments="false"` di `Settings.xml`, buka tiap build, lalu tekan Ctrl+S. Setelah itu `loadBuild` harus memberi `mismatches` kosong. Build orang lain tidak disimpan di repositori.

## Dibiarkan

- Mesin memakai memori sampai sekitar 0,65 GB selama aplikasi terbuka (diukur saat pemilik main, dengan tujuh item di Rak).
- Kalau PoB dihapus atau sedang diperbarui, layar kembali ke langkah 1 sampai PoB ada lagi. Datanya tidak hilang.
- PoB yang dipasang ulang dengan nomor versi yang sama tidak disalin ulang.
- Menghapus karakter tidak menghapus riwayat dan build terakhirnya dari folder data.
- Nama league diketik sendiri, karena file build PoB tidak memuatnya.
- Jendela dites dalam keadaan tersembunyi (`--hidden`).
