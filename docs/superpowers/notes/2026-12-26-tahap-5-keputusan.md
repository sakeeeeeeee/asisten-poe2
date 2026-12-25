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
- **Support yang nilainya persis 0 ditandai "tidak terlihat di hitungan"**, karena biasanya PoB tidak menghitung efeknya. Menggantinya tetap ditampilkan, dengan peringatan.
- **"Berikutnya" diurutkan menurut nilai, bukan biaya.** Flask dan charm punya nilainya sendiri, jadi tidak ikut diurutkan bersama yang lain.
- **Jewel dengan banyak soket**: semua soket dicoba dengan hitungan cepat, dan tiga yang terbaik dihitung penuh. Tanpa itu satu cek butuh sampai 8 detik di karakter level 100.
- **Menghapus karakter juga menghapus riwayat dan salinan build-nya** dari folder data. Sebelumnya tertinggal.
- **Ekstensi Claude mendapat alat ketujuh**, `naik_level`, tanpa menaikkan `PIPE_VERSION`. Ekstensi yang lama tetap jalan, hanya tanpa alat itu.
- Nomor versi menjadi 0.5.0.

## Terbukti

- **Passive sama dengan PoB.** Sampai sepuluh passive berjarak 1 sampai 5 poin diambil di PoB, disimpan, dan dibuka lagi: angkanya sama. Mengembalikan passive dan memasang atau melepas support gem juga sama.
- **Jewel sama dengan PoB**, dan dari lima soket yang terbaik tidak terlewat.
- **Enam build sungguhan** (pemilik, dan lima publik level 100) tanpa galat: Naik level selesai dalam 0,8 sampai 6,1 detik, dan satu permintaan ke mesin paling lama 0,64 detik.
- Memilih musuh tidak mengubah life dan tidak memunculkan peringatan beda angka di keenam build itu.
- **Dipasang dan dibuka di laptop pemilik**, 26 Des 2026 pukul 04.07: karakter, tujuh item di Rak, dan DPS 54 tetap sama. Pilihan musuhnya dibiarkan untuk pemilik.
- Tes: 385 lulus, 14 dilewati karena butuh Linux atau Wine.
- Semua layar dibandingkan sebelum dan sesudah di 1100 px, dan layar utamanya di 480 px.

## Belum terbukti

- **Belum ada saran passive atau support yang dikerjakan di game.** Setelah satu dikerjakan dan karakternya diimpor lagi, DPS di aplikasi harus sama dengan janjinya.
- Bahwa tier support gem sama dengan level Uncut Support Gem. Itu dibaca dari data PoB, bukan dari game.
- Flask, charm, dan jewel yang disalin langsung dari game. Yang dites adalah teks buatan dengan format game.
- Alat `naik_level` di aplikasi Claude yang asli. Ekstensinya perlu dipasang ulang dulu.

## Dibiarkan

- Keystone, Ascendancy, passive khusus weapon set, dan soket jewel tidak disarankan.
- Support hanya untuk skill utama. Untuk skill lain, ganti dulu skill utamanya di Karakterku.
- PoB menganggap sebagian syarat selalu terpenuhi, misalnya untuk support "Hit and Run". Layarnya mengatakan itu, tapi tidak menandai satu per satu.
- Movement Speed, mana, stun, area, dan charge tidak masuk nilai.
- Aplikasi belum ditandatangani, dan lisensi repositori belum dipilih. Keduanya keputusan pemilik.
