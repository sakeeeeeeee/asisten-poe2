# Tahap 19: keputusan

Berlaku di atas rencananya. Pemilik minta "lanjut mesin waktu men"; rinciannya diserahkan ke kami.

- **Gear sengaja tetap.** Aplikasi tidak menebak gear di level nanti. Yang ditanyakan adalah sampai kapan gear yang sekarang cukup, dan semua anggapannya ditulis di layar.
- **Titik pertama adalah karakter apa adanya**, tanpa menaikkan gem. Jadi "sekarang" sama dengan DPS di kolom karakter kalau musuhnya monster biasa, dan semua perbandingan mulai dari situ.
- **Ukuran ketinggalan adalah waktu membunuh**, bukan DPS. DPS yang naik terlihat bagus, padahal life monster naik lebih cepat. Batasnya 1,5 kali waktu sekarang, di `thresholds.json`.
- **"Satu pukulan membunuh" memakai angka yang dibulatkan** seperti yang dibaca pemain. Awalnya layar menulis "1,0" dan sekaligus bilang satu pukulan membunuh.
- **Attribute yang bisa dipilih di passive** menjadi attribute yang paling dibutuhkan gem utama. Yang sudah kurang sekarang tidak diulang sebagai kabar baru.
- **Sampai level 65**, atau 20 level ke depan untuk yang sudah melewati level 45. Paling banyak 15 titik, tiga titik untuk satu permintaan, supaya item yang disalin pemain tidak menunggu lama.
- **Dua grafik, bukan satu grafik dengan dua sumbu.** Garis yang dituju selalu putus-putus, jadi bedanya tidak hanya dari warna. Semua angkanya juga ada di tabel.
- **Cahaya di pohon hanya menyalakan passive yang baru** saat jalannya bertambah. Saat levelnya dimundurkan, tidak ada yang menyala ulang.
- **Pertama kali dibuka ia berputar sendiri**, kecuali animasi dimatikan di Windows.

## Terbukti

- Untuk build contoh dan salinan karakter pemilik: DPS di level nanti sama persis dengan karakter yang sungguh diubah ke level itu lewat jalan lain (level, passive, gem, act). Sembilan titik, tiga arah.
- Karakter yang terbuka tidak berubah sesudahnya.
- Karakter pemilik (Monk level 19, arah Dua-duanya): membunuh monster butuh 1,6 kali waktu sekarang di sekitar level 35 dan 5,8 kali di level 65. Ice Strike kekurangan Int di sekitar level 59.
- Lamanya sekitar 10 detik, 16 sampai 25 detik tepat setelah aplikasi dibuka.
- Life monster di tabel PoB melonjak di level 70, 75, dan 80 (misalnya 14.887 di level 74 dan 18.609 di level 75). Loncatan di grafik datang dari situ, bukan dari hitungan kami.

## Belum terbukti

- Belum dibandingkan dengan karakter yang sungguh mencapai level itu di game.
- Life monster biasa dari tabel PoB, bukan diukur di game. Boss biasa tetap perkiraan PoB.
