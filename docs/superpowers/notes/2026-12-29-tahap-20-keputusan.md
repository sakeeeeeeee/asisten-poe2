# Tahap 20: keputusan

Berlaku di atas rencananya. Pemilik memilih tampilannya sendiri dari contoh, setelah menolak sepuluh konsep buatan kami.

- **Lukisan nyata, bukan tokoh buatan sendiri.** Pemilik menilai tokoh 3D buatan kami kurang bagus, dan ia benar. Lukisan cetak kayu Jepang abad ke-19 bebas dipakai, punya warna sendiri, dan cocok dengan class di PoE2.
- **Tata letaknya dari kartu build yang sudah dikenal** (Enka.Network, StarRailCard): gambar besar di satu sisi, semua angka di sisi lain, dan satu ukuran untuk membandingkan tiap gear.
- **Ukuran itu adalah sumbangan terhadap slot kosong**, bukan peringkat. Peringkat butuh data pemain lain, dan aplikasi ini tidak punya.
- **Hanya satu label untuk satu gear**: yang lebih besar dari DPS dan rata-rata kelima max hit. Yang tidak menaikkan keduanya tidak diberi label. Unique yang menurunkan DPS tapi menaikkan max hit, misalnya, hanya tertulis max hit-nya.
- **Stat yang tidak muat tidak dipotong**: baris panjang memakai huruf yang lebih sempit, lalu dua baris, lalu dilewati kalau ada stat lain yang utuh.
- **Dua slot untuk satu permintaan.** Setiap slot butuh sekitar 0,6 detik karena build-nya dibuka ulang. Itu disengaja: bow yang dilepas ikut melepas quiver-nya, jadi memasangnya kembali di build yang sama tidak aman.
- **Kartunya tampil sebelum semua label selesai**, tapi baru bisa disalin setelah lengkap.
- **Tidak memakai kartu grafis untuk canvas yang ditampilkan**, karena isinya dibaca lagi untuk disalin.
- **Pilihan lukisan disimpan di jendela aplikasi** (`localStorage`), bukan di data pemain: tidak ada yang rusak kalau hilang.
- **Gambar sendiri** hanya dibaca dan hanya ada selama aplikasi terbuka.
- **Kredit pelukis ada di layar, tidak di kartunya.** Lisensinya tidak mewajibkannya, dan lukisannya sendiri memuat tanda tangan pelukisnya.

## Terbukti

- Angka setiap slot kosong sama persis dengan melepas gear itu sungguhan, lalu membuka build-nya lagi.
- Kartu untuk karakter contoh, salinan karakter pemilik, karakter level 1 tanpa skill, dan karakter karangan level 98 dengan sepuluh gear, DPS 12 juta, dan 87 passive: tidak ada tulisan yang bertumpuk atau keluar.
- Yang disalin adalah PNG 2400 × 1350 yang utuh, dan Windows menyediakannya juga sebagai gambar biasa (CF_DIB). Diuji di window station tersendiri, supaya clipboard pemilik tidak tersentuh.
- Pemilik menempelnya di Discord pada 29 Des 2026, dan kartunya muncul utuh.
- Berkas yang sudah ada tidak ditimpa. Gambar yang rusak ditolak dengan alasannya.
- Setiap lukisan yang diunduh cocok dengan sidik jari di Wikimedia Commons.

## Belum terbukti

- Gambar sendiri belum dicoba dengan screenshot PoE2.
- Kartu untuk ascendancy, dua weapon set, dan `Ring 3` belum dilihat dengan karakter sungguhan.
