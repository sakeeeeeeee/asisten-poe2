# Tahap 5: keputusan dan sisa pekerjaan

Catatan ini berlaku di atas [rencana Tahap 5](../plans/2026-12-26-tahap-5-naik-level.md) kalau keduanya berbeda. Tahap ini dikerjakan dini hari 26 Des 2026 saat pemilik tidur, dengan kuasa penuh darinya. Jadi keputusan di bawah belum ditinjau pemilik.

## Temuan terpenting

**Karakter pemilik (level 18) selama ini dihitung melawan Pinnacle boss level 82**, dengan 50% resistance dan 8.063 armour. Itu bawaan PoB, dan rancangan 5.1 memang mengikuti pengaturan musuh di file PoB. Di campaign ini menyesatkan: Elemental Penetration tampak menaikkan DPS 57%, padahal melawan monster biasa gunanya nol.

Yang diputuskan:

- Musuhnya bisa dipilih: seperti di PoB, monster biasa, atau boss biasa selevel karakter.
- **Bawaannya tetap seperti PoB.** Angka yang berubah tanpa penjelasan akan merusak kecocokan dengan jendela PoB yang sudah diperiksa pemilik. Aplikasi menawarkan gantinya kalau musuhnya 20 level atau lebih di atas karakter.
- **Saran "Berikutnya" dan Naik level ditahan sampai pertanyaan itu dijawab**, juga untuk Claude. Di data pemilik yang asli, saran teratasnya sebelum itu adalah Elemental Penetration, dan gem-nya akan terbuang kalau diikuti.
- Yang disarankan monster biasa, bukan boss: resistance 30% untuk boss adalah angka umum dari PoB, dan boss campaign yang sebenarnya tidak diketahui.
- Riwayat mencatat musuhnya, dan grafik hanya menyambung versi dengan skill dan musuh yang sama.

## Keputusan yang mengubah rencana

- **Hadiah quest ada di data pohon passive** ("Uhtred's Boon" dan lainnya), dan disaring karena tidak memakai poin.
- **Poin yang bisa dipindah** ditambahkan: passive yang gunanya kurang dari separuh passive terbaik berikutnya. Yang atributnya dibutuhkan gear atau gem lain tidak ditampilkan.
- **Support yang nilainya persis 0 ditandai "tidak terlihat di hitungan"**, karena biasanya PoB tidak menghitung efeknya. Sejak 0.5.1 aplikasi tidak menyarankan menggantinya, karena kerugiannya tidak diketahui.
- **"Berikutnya" diurutkan menurut nilai, bukan biaya.** Flask dan charm punya nilainya sendiri, jadi tidak ikut diurutkan bersama yang lain.
- **Jewel dengan banyak soket**: semua soket dicoba dengan hitungan cepat, dan tiga yang terbaik dihitung penuh. Tanpa itu satu cek butuh sampai 8 detik di karakter level 100.
- **Menghapus karakter juga menghapus riwayat dan salinan build-nya** dari folder data. Sebelumnya tertinggal.
- **Ekstensi Claude mendapat alat ketujuh**, `naik_level`, tanpa menaikkan `PIPE_VERSION`. Ekstensi yang lama tetap jalan, hanya tanpa alat itu.
- Nomor versi menjadi 0.5.0, lalu 0.5.1 untuk dua perbaikan di bawah, 0.5.2 untuk dua perbaikan dari [uji menu Beli](2026-12-26-tahap-4-keputusan.md), dan 0.6.0 untuk level skill gem.

## Terbukti

- **Passive sama dengan PoB.** Sampai sepuluh passive berjarak 1 sampai 5 poin diambil di PoB, disimpan, dan dibuka lagi: angkanya sama. Mengembalikan passive dan memasang atau melepas support gem juga sama.
- **Jewel sama dengan PoB**, dan dari lima soket yang terbaik tidak terlewat.
- **Enam build sungguhan** (pemilik, dan lima publik level 100) tanpa galat: Naik level selesai dalam 0,8 sampai 6,1 detik, dan satu permintaan ke mesin paling lama 0,64 detik.
- Memilih musuh tidak mengubah life dan tidak memunculkan peringatan beda angka di keenam build itu.
- **Dipasang dan dibuka di laptop pemilik**, 26 Des 2026 pukul 04.07: karakter, tujuh item di Rak, dan DPS 54 tetap sama. Pilihan musuhnya dibiarkan untuk pemilik.
- **Satu pertukaran support gem di game sungguhan**, 26 Des 2026 pukul 22.54: Rapid Attacks I menggantikan Cold Attunement di Ice Strike. Setelah diimpor lagi, 12 angka sama dan 0 beda, dengan DPS 162,8 → 171,4 melawan monster level 18. Yang diuji hitungannya, bukan saran teratas aplikasi waktu itu (lihat Bug yang ditemukan).
- **Versi 0.5.1 yang terpasang, diuji dengan salinan data pemilik**: empat kali ganti musuh dan dua kali ganti skill tanpa saran basi (34 keadaan layar), semua menu terbuka, dan janji Concussive Attack (+42,0%) serta Concentrated Area (+14,9%) sama dengan PoB setelah diterapkan. Uji yang sama di kode sebelum perbaikan menangkap kedua bug-nya.
- Tes: 385 lulus di 0.5.0 dan 388 di 0.5.1, 14 dilewati karena butuh Linux atau Wine.
- Semua layar dibandingkan sebelum dan sesudah di 1100 px, dan layar utamanya di 480 px.

## Belum terbukti

- **Saran passive sudah terbukti di game**, 27 Des 2026: pemilik naik ke level 19, mengambil Tenfold Attacks (1 poin), dan panel Skills menunjukkan 187 DPS, sama dengan yang tampil di aplikasi. Rinciannya di catatan Tahap 6. Saran yang perlu lebih dari 1 poin belum dicoba.
- Bahwa tier support gem sama dengan level Uncut Support Gem. Itu dibaca dari data PoB, bukan dari game.
- Flask, charm, dan jewel yang disalin langsung dari game. Yang dites adalah teks buatan dengan format game.
- Alat `naik_level` di aplikasi Claude yang asli. Ekstensinya perlu dipasang ulang dulu.

## Bug yang ditemukan saat menguji, diperbaiki di 0.5.1

- **Saran untuk musuh lama tetap tampil setelah musuh diganti.** Di "Berikutnya", Elemental Penetration +28,3% masih ada saat DPS sudah dihitung melawan monster level 18. Penyebabnya terbukti lewat tes: `setEnemy` mencatat pilihan baru sebelum hitungannya selesai, jadi layar meminta saran saat mesin masih memegang angka lama. `confirmSkill` punya masalah yang sama. Sekarang pilihan baru dicatat bersamaan dengan angkanya, di `#load`.
- **Aplikasi menyarankan melepas Crescendo I.** Gem itu bernilai 0 karena PoB tidak menghitung efeknya, yaitu pukulan terakhir yang terjadi dua kali. `planSupports` selalu mengganti gem yang nilainya paling kecil, jadi gem seperti ini yang pertama dilepas. Sekarang gem yang nilainya persis 0 tidak pernah disarankan untuk diganti.

## Level skill gem, sejak 0.6.0

Diminta pemilik setelah pengujian menunjukkan Ice Strike level 5 ke 6 menaikkan DPS-nya sekitar 8%.

- Hanya untuk gem skill utama. Skill dari item, atau serangan bawaan senjata, tidak punya gem yang bisa dinaikkan.
- Yang dihitung paling banyak tiga level tertinggi yang sudah bisa dipakai di level karakter itu. Level sesudahnya hanya disebut dengan syaratnya.
- Kalau atributnya kurang, level itu tetap tampil dengan yang kurang, tapi tidak masuk "Berikutnya".
- Angkanya sama dengan menaikkan level gem itu di PoB, disimpan, dan dibuka lagi (level 13 dan 14, semua angka).
- Bahwa Uncut Skill Gem menaikkan gem ke level yang sama dengan level uncut-nya berasal dari [wiki pemain](https://www.poe2wiki.net/wiki/Uncut_Skill_Gem) dan [poe2db](https://poe2db.tw/Uncut_Skill_Gems), dicek 27 Des 2026. Belum dicoba di game.

## Ide dari pengujian

- Saran memindahkan support gem yang sudah dimiliki dari skill lain. Pemilik tidak punya Uncut Support Gem, tapi punya Rapid Attacks I di dua skill lain.

## Dibiarkan

- Keystone, Ascendancy, passive khusus weapon set, dan soket jewel tidak disarankan.
- Support hanya untuk skill utama. Untuk skill lain, ganti dulu skill utamanya di Karakterku.
- PoB menganggap sebagian syarat selalu terpenuhi, misalnya untuk support "Hit and Run". Layarnya mengatakan itu, tapi tidak menandai satu per satu.
- Movement Speed, mana, stun, area, dan charge tidak masuk nilai.
- Aplikasi belum ditandatangani, dan lisensi repositori belum dipilih. Keduanya keputusan pemilik.
