# Tahap 2: keputusan dan sisa pekerjaan

Catatan ini berlaku di atas [rencana Tahap 2](../plans/2026-12-25-tahap-2-pakai-resource.md) kalau keduanya berbeda.

## Keputusan yang mengubah rencana

- **Item diubah dengan fungsi `Craft()` milik PoB**, bukan dengan menyusun teksnya sendiri. Batas prefix dan suffix lalu benar juga untuk item yang mengubah batas itu.
- **Satu item di Rak jadi satu target untuk tiap slot** (`shelf:<id>:<slot>`), dan slot terbaiknya dipilih di `craft.ts`. Item dasar untuk petunjuk grinding juga target (`base:<slot>:<nama>`).
- **Kandidat adalah generator** yang meminta percobaan bertahap. Chaos dan Alchemy butuh dua putaran, karena kombinasi terbaik baru diketahui setelah tiap stat dicoba.
- **"Bisa merusak" diturunkan dari cara kerja currency**, bukan ditulis di file aturan. File yang diimpor tidak bisa menyebut langkah berbahaya sebagai aman.
- **Essence of the Abyss dan Essence of the Breach** ditambahkan ke aturan. Keduanya menghapus satu efek acak, jadi berisiko.
- **Item di Rak hanya disarankan kalau hasilnya minimal 1% lebih baik dari gear yang dipakai**, bukan sekadar lebih baik dari sebelumnya.
- **Langkah berisiko hanya muncul kalau bisa naik lebih banyak daripada turunnya.**
- **Satu langkah per item dan per slot**, dan semua langkah dengan currency yang sama tidak melebihi batas belanja.
- **Setelah "Sudah kulakukan", item itu tidak disarankan lagi** sampai karakternya disimpan lagi di PoB, atau versi barunya masuk ke Rak.
- **Ukuran permintaan ke mesin menyesuaikan diri**, sekitar 0,4 detik, supaya cek item tidak lama menunggu.
- `npm run package` membuat zip dari folder terpisah. Folder `dist/Asisten PoE2` hanya diganti kalau aplikasinya tidak sedang terbuka.

## Yang ditemukan dengan build level tinggi, lalu diperbaiki

- Petunjuk grinding menyebut Mageblood mudah diperbaiki, karena efek unique sering tidak masuk nilai. Slot dengan unique, atau dengan baris yang tidak dibaca PoB, sekarang dilewati.
- Efek yang tidak masuk nilai, seperti Movement Speed, sekarang disebut kalau bisa hilang.
- Rune yang jatahnya satu per karakter tidak ditawarkan lagi kalau sudah terpasang di gear lain. PoB sendiri hanya memberi peringatan.

## Terbukti

- Lima karakter publik level 100 (Assassin dengan Chaos Inoculation, Warbringer, Deadeye, Stormweaver, dan Witch dengan minion) dan build Monk pemilik. Saran untuk tiap build selesai dalam 2 sampai 15 detik, saat tiga mesin dan game berjalan bersamaan. Tidak ada teks yang rusak.
- Kalkulator cepat dan hitungan dengan benar-benar memakai item memberi nilai yang sama di 44 dari 44 percobaan yang dicek ulang.
- Menulis ulang item dengan `Craft()` tanpa mengubah apa pun tidak menggeser satu angka pun: 64 percobaan di semua gear yang terbaca pada keenam build itu.
- Angka di kartu sama dengan hasil Cek item untuk item jadinya.
- **Satu craft sungguhan di game cocok (26 Des 2026).** Kartu menyarankan Lesser Glacial Rune di quarterstaff pemilik, menggantikan Lesser Iron Rune: DPS Ice Strike 52,49 → 54,20. Pemilik memasangnya di game, lalu karakternya diimpor lagi di PoB. Semua 13 angka yang dipakai aplikasi sama persis dengan janjinya, dan tidak ada gear, skill, atau atribut lain yang berubah.

## Belum terbukti

- Craft sungguhan selain rune. Essence, Regal, Exalted, dan langkah yang berisiko belum dikerjakan di game.
- Angka yang ditulis game sendiri setelah craft. Yang dibandingkan adalah hitungan PoB dari item asli yang diimpor dari akun, bukan DPS di layar game.
- Teks *Advanced Mod Descriptions* untuk ring dan armour yang disalin dari game. Yang dicoba baru teks buatan dan tujuh senjata asli dari Tahap 1.
- File aturan yang lebih baru. Yang dites adalah salinan aturan bawaan dengan tanggal lain.

## Dibiarkan

- Dari Rak hanya 12 item dengan nilai terbaik yang dihitung. Layar menyebutkannya kalau item di Rak lebih banyak.
- Item yang butuh beberapa langkah sampai menang tidak disarankan, karena rencana beberapa langkah di luar tahap ini.
- Permintaan ke mesin untuk karakter yang berat bisa lebih lama dari 0,4 detik, paling lama 1,5 detik di pemeriksaan di atas.
- Resource dikurangi sebanyak batas di kartunya. Kalau pemain berhenti lebih awal, jumlahnya diubah sendiri.
- Currency di luar daftar (Greater dan Perfect Orb, omen, Artificer's Orb, Transmutation, Augmentation), jewel, flask, dan charm.

## Mengganti aturan currency

Aturannya di `app/core/craft-rules.json`. Setelah patch baru: cek tiap halaman `source`, ubah `patch` dan `checked`, lalu jalankan `npm test`. Pemain bisa memakai file yang sama lewat **Masukkan aturan baru** tanpa menunggu versi aplikasi berikutnya.
