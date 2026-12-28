# Rancangan tampilan baru (versi 0.10.0)

Status: pemilik memilih konsep loading **Pohon passive** pada 28 Des 2026. Menunggu persetujuannya untuk menerapkannya ke aplikasi.

## Kenapa

Pemilik menilai tampilan sekarang "AI slop". Penyebabnya: semua isi dibungkus kotak bulat yang sama, angka besar dalam tiga kotak, label pil di mana-mana, ikon garis generik, dan tidak ada yang khas Path of Exile. Yang diminta: lebih menarik, tetap mudah dipahami, tetap enteng, animasi yang bagus, logo baru, dan loading screen yang lebih bagus.

## Arah yang dibandingkan

| Arah | Hasil |
|---|---|
| **Label loot** | Dipilih untuk susunan layarnya dan animasinya |
| Tooltip, Satu langkah | Tidak dipilih |
| Label loot dengan kotak CSS | Ditolak: "terlalu AI banget". Datar, tanpa bahan dan cahaya |
| Besi tempa (dirender di Blender) | Disukai, tapi tidak dipilih untuk loading |
| **Pohon passive (dirender di Blender)** | Dipilih. Batu hitam bertepi emas, cahayanya mengikuti kemajuan loading |

Contoh hidup dan skrip Blender-nya di `.superpowers/tampilan/` (tidak ikut Git, karena memakai karakter pemilik). Skrip dan bahannya dipindah ke `packaging/tampilan/` saat diterapkan.

## Aturan tampilan

- **Bahan:** batu tulis hitam dan emas tua, dirender di Blender dan disimpan sebagai gambar. Label, kotak item, cap putusan, dan tombol memakai satu gambar pelat yang ditarik menurut ukurannya.
- **Label** hanya untuk benda dari game: item, gem, passive. Warna tulisannya seperti di game: kuning rare, biru magic, jingga unique, teal gem, krem passive.
- **Ukuran label mengikuti nilainya**, seperti loot filter. Saran terbaik paling besar.
- **Putusan** adalah cap: PAKAI berpendar hijau, TERGANTUNG kuning, SIMPAN biru, LEWATI redup bersama itemnya. Tulisannya selalu ada, jadi tidak bergantung pada warna.
- **Jarak ke passive** digambar sebagai titik, satu titik per poin, dan titik besar untuk notable. Titiknya menyala saat diambil.
- **Gear** disusun 3 x 3 seperti di inventory. Slot yang paling mudah diperbaiki ditandai.
- Bagian lain polos: dasar `#12141a`, kolom karakter `#0c0e13`, garis emas ganda, tanpa kotak di dalam kotak dan tanpa ikon di menu. Teks `#efe9dc`, teks redup `#b3ac9c`, judul emas `#dcb667`, naik `#97d47f`, turun `#ec8a78`. Semua teks minimal 4,5:1, juga di atas gambar.
- Huruf: Alegreya SC untuk nama dan judul, Barlow Condensed untuk angka besar, Barlow untuk isi. Ketiganya gratis (OFL), ikut di paket, teks terkecil 13 px. Lisensinya ditambahkan ke `LICENSES.txt`.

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

- Piringan batu berukir pohon passive di lantai kuil, dikelilingi lilin. Namanya sudah terukir sejak awal, dan bisa nama apa pun. Tanpa karakter, tulisannya "Asisten PoE2".
- Cahaya emas berjalan dari kluster di tepi, lewat cabang dan cincin, ke nama. Ia menunggu di depan tahap yang belum selesai (mesin hitung, lalu karakter), jadi tidak pernah mendahului. Tidak ada persentase.
- Setelah siap, namanya menyala dari tengah, terangkat dari batu, dan menjadi judul di kolom karakter. Angkanya mulai berputar.
- Dibuat dari dua gambar (gelap dan terang), satu peta urutan cahaya, dan satu gambar lilin redup, disatukan di WebGL. Kalau WebGL tidak ada: gambar terang dengan nama biasa.
- Selama saran dihitung, tempat labelnya sudah ada dan berkedip pelan.
- Loading screen tidak menambah waktu tunggu lebih dari satu detik, dan bisa dilewati dengan klik atau tombol apa pun.

## Logo

Medali batu hitam berbingkai kepang emas dengan huruf A yang menyala, dari bahan yang sama. Terbaca sampai 16 piksel. Mengganti `packaging/icon.svg` dan tanda di aplikasi. Polanya rancangan sendiri, tidak memakai gambar atau logo dari Grinding Gear Games.

## Yang tidak berubah

Mesin, hitungan, putusan, data pemain, isi teks, dan alat untuk Claude. Tidak ada library baru di aplikasi, dan pemain tidak perlu memasang Blender. Tekstur dari Poly Haven (CC0).

## Dianggap berhasil kalau

- Semua tes lulus, termasuk tes kontras, keyboard, dan jendela 480 px.
- Karakter tampil tidak lebih lambat dari sekarang, dan saat diam bebannya hampir nol, juga saat game terbuka.
- Paketnya bertambah kurang dari 3 MB (gambarnya sekarang sekitar 0,9 MB).
- Pemilik melihatnya di aplikasi sungguhan dan tidak lagi menyebutnya AI slop.
