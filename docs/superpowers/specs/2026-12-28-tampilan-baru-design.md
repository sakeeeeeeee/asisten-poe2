# Rancangan tampilan baru (versi 0.10.0)

Status: menunggu persetujuan pemilik.

## Kenapa

Pemilik menilai tampilan sekarang "AI slop". Penyebabnya: semua isi dibungkus kotak bulat yang sama, angka besar dalam tiga kotak, label pil di mana-mana, ikon garis generik, dan tidak ada yang khas Path of Exile. Yang diminta: lebih menarik, tetap mudah dipahami, tetap enteng, animasi yang bagus, logo baru, dan loading screen yang lebih bagus.

## Arah yang dibandingkan

| Arah | Untung | Rugi |
|---|---|---|
| **Label loot (dipilih)** | Bahasa visualnya dikenal pemain, angka karakter selalu terlihat | Padat, kurang mewah |
| Tooltip | Paling mirip panel game | Huruf klasik lebih lambat dibaca, gaya emas-gelap umum |
| Satu langkah | Paling cepat dipahami | Paling jauh dari rasa Path of Exile |

Contoh hidupnya di `.superpowers/tampilan/gerak.html` (tidak ikut Git, karena memakai karakter pemilik).

## Aturan tampilan

- **Label** (kotak siku, latar hampir hitam, garis tepi sewarna teksnya) hanya untuk benda dari game: item, gem, passive. Warnanya seperti di game: kuning rare, biru magic, jingga unique, teal gem, putih passive. Benda lain tidak memakai label.
- **Ukuran label mengikuti nilainya**, seperti loot filter. Saran terbaik paling besar.
- **Putusan** adalah cap: PAKAI hijau penuh, TERGANTUNG kuning penuh, SIMPAN bergaris biru, LEWATI bergaris abu-abu dengan item yang diredupkan. Tulisannya selalu ada, jadi tidak bergantung pada warna.
- **Jarak ke passive** digambar sebagai titik, satu titik per poin, dan titik besar untuk notable.
- **Gear** disusun 3 x 3 seperti di inventory. Slot yang paling mudah diperbaiki bergaris putus-putus.
- Tidak ada kotak di dalam kotak, bayangan, gradasi hiasan, atau ikon di menu. Bagian dipisah dengan jarak dan judul.
- Warna: dasar `#2b2824`, kolom karakter `#211e1b`, teks `#efe9dd`, teks redup `#b9af9e`, naik `#8fd07a`, turun `#ec8a78`. Semua teks minimal 4,5:1, garis tombol minimal 3:1.
- Huruf: Barlow Condensed untuk label, judul, dan angka besar; Barlow untuk isi. Keduanya gratis (OFL), ikut di paket, teks terkecil 13 px. Lisensinya ditambahkan ke `LICENSES.txt`.

## Susunan

- **Kolom karakter di kiri, di semua layar:** nama, level, tombol naik level, DPS dengan angka panel Skills, life, resist, dan max hit. Di Cek item kolom ini menampilkan angka kalau item itu dipasang, dengan angka lama di sebelahnya.
- **Menu di atas**, delapan nama tanpa ikon, tetap Ctrl+1 sampai Ctrl+8.
- **Jendela sempit (mulai 480 px):** kolom karakter jadi satu baris ringkas di atas: nama, DPS, life, dan empat resist.
- **Karakterku:** saran berikutnya, gear, petunjuk grinding, riwayat.
- **Naik level:** passive, level gem, dan support sebagai label dengan titik poinnya.
- **Cek item:** cap putusan, item, tombol, alasan. Kalau cocok di dua slot, slotnya bisa dipilih dan kolom kiri ikut berubah. Kotak teksnya mengecil setelah item dikenali.
- **Rak:** satu baris per item, yang PAKAI di atas, yang LEWATI redup.
- **Resource, Beli, Ubah karakter, Tanya Claude, Panduan awal:** isi dan urutannya tetap, gayanya mengikuti aturan di atas.

## Gerak

- Hanya saat ada yang berubah: item jatuh, cap menghantam, angka berputar ke nilai baru, titik passive menyala, saran naik peringkat. Sorot cahaya hanya untuk PAKAI.
- Paling lama 0,6 detik per gerakan, dan tombol tetap bisa diklik. Kalau diklik lagi, gerakan lama dibatalkan.
- Kalau animasi dimatikan di Windows, semua langsung ke keadaan akhir.

## Loading screen

Diukur di laptop pemilik (28 Des 2026, versi 0.9.1): karakter tampil 2,9 detik setelah aplikasi dijalankan, saran tampil sekitar 9 detik.

- Sorot cahaya jatuh ke label bernama karakter pemain. Tanpa karakter, labelnya "Asisten PoE2".
- Satu titik menyala tiap tahap yang benar-benar selesai: mesin hitung, lalu karakter. Tidak ada persentase, karena kemajuannya tidak diketahui.
- Setelah siap, labelnya pindah menjadi judul di kolom karakter dan angkanya mulai berputar.
- Selama saran dihitung, tempatnya sudah ada sebagai garis putus-putus.
- Loading screen tidak menambah waktu tunggu: begitu siap, layarnya langsung bisa dipakai.

## Logo

Sorot cahaya yang jatuh ke label kuning, di atas dasar gelap. Digambar pada kisi 16 piksel supaya tetap jelas di taskbar. Mengganti `packaging/icon.svg` dan tanda di aplikasi. Tidak memakai gambar atau logo dari Grinding Gear Games.

## Yang tidak berubah

Mesin, hitungan, putusan, data pemain, isi teks, dan alat untuk Claude. Tidak ada library baru di aplikasi.

## Dianggap berhasil kalau

- Semua tes lulus, termasuk tes kontras, keyboard, dan jendela 480 px.
- Karakter tampil tidak lebih lambat dari sekarang, dan saat diam bebannya hampir nol, juga saat game terbuka.
- Paketnya bertambah kurang dari 1 MB.
- Pemilik melihatnya di aplikasi sungguhan dan tidak lagi menyebutnya AI slop.
