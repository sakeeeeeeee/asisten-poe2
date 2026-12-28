# Tahap 9 (Passive tree dan Rencana build): keputusan

28 Des 2026. Berlaku di atas rencananya. Pemilik menyetujui rancangannya di chat setelah melihat contoh dengan angka karakternya ("Ya, jadikan satu men").

## Yang dipelajari dari percobaan

- **Bobot fokus yang lama tidak menghasilkan pilihan.** "Lebih sakit" dan "Seimbang" memilih 20 passive yang sama. Yang membedakan adalah menilai damage saja, ketahanan saja, dan gabungannya, dengan ketahanan yang ikut menghitung evasion.
- **Jalur crit kalah di dua-duanya** dari "Dua-duanya" untuk karakter pemilik. Karena itu arah yang kalah di DPS dan ketahanan dibuang, bukan ditawarkan sebagai variasi.
- **Membuka ulang build di setiap langkah terlalu lambat**, hampir 30 detik untuk satu arah. Mesin sekarang menilai kumpulan passive tanpa membukanya: tiga arah dalam 1,7 detik, dengan hasil yang sama persis.

## Keputusan

- **Ketahanan** untuk memilih jalur adalah rata-rata perubahan max hit dan `TotalEHP`. Yang ditampilkan `TotalEHP`, karena satu angka lebih mudah dibandingkan. Penilaian item tidak berubah: tetap memakai max hit saja.
- **"Dua-duanya" memberi bobot 0,4 untuk damage.** Dengan bobot sama besar, jalurnya hampir selalu condong ke damage, karena passive damage lebih besar persentasenya.
- **Keystone tidak disarankan dan tidak dilewati.** Soket jewel dan Ascendancy juga tidak disarankan. Semuanya bisa diklik.
- **Rencana tidak berubah selama diikuti**, juga saat naik level. Menghitung ulang setiap kali bisa membuat jalurnya berpindah-pindah.
- **Pemain mengambil jalur dari aplikasi, bukan dari PoB** (`takeAll`), karena di antara dua jalan yang sama panjang keduanya bisa memilih berbeda.
- **Memilih arah ikut mengganti fokus** penilaian item. Fokusnya tetap bisa diganti sendiri di Cek item.
- **Daftar "Passive berikutnya" di layar dihapus**, supaya tidak ada dua saran yang bersaing. Karakterku tetap memakainya sebelum pemain memilih arah.
- **Antrean mesin menunggu sekejap** setelah permintaan pemain sebelum mengambil pekerjaan latar. Tanpa itu, hitungan yang berpotong-potong selalu disela: arah baru siap setelah 10,9 detik, sekarang 3,7 detik tepat setelah aplikasi dibuka.
- **Gambar milik game tidak dipakai.** Warna titik diambil dari teks efeknya.

## Terbukti

- Jarak dan jalur sama dengan PoB untuk seluruh pohon, juga untuk Ascendancy.
- Untuk karakter pemilik (Monk level 19, salinan datanya), mengambil ketiga jalur di mesin memberi DPS yang sama dengan janjinya: 436, 371, dan 203.
- Pohon tampil 0,3 detik setelah layarnya dibuka. Seluruh pohon digambar 60 kali per detik di laptop pemilik, tanpa game terbuka. Saat diam tidak ada yang digambar.
- Aplikasi hasil paket dicoba dengan salinan data pemilik: arah siap 3,9 detik setelah layarnya dibuka, tepat setelah aplikasi menyala. Mencatat 1 poin, lalu satu langkah penuh (DPS 177 menjadi 251), lalu Batalkan dua kali mengembalikan semuanya. Pohonnya menambah sekitar 50 sampai 70 MB memori.

## Belum terbukti

- Pohon dan geraknya saat game terbuka.
- Rencana yang diikuti sungguhan di game, dan berkas `.build`-nya di build planner game.
- Karakter level tinggi dengan banyak efek: satu percobaan bisa empat kali lebih lama, jadi arahnya juga.
- Mouse dengan roda halus dan layar sentuh.
- Yang dari tahap sebelumnya: gear, support, dan level gem yang dicatat di aplikasi dibanding impor baru, Ice Strike level 6, dan pembelian pertama di level 25.
