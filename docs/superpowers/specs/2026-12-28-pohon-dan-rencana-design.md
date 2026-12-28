# Passive tree dan Rencana build: rancangan

Disetujui pemilik di chat pada 28 Des 2026 ("Ya, jadikan satu men"), setelah melihat contoh dengan angka karakternya. Rencananya di `docs/superpowers/plans/2026-12-28-tahap-9-pohon-rencana.md`.

## Tujuan

Pemilik menyusun sendiri build-nya dan ingin aplikasi memberi beberapa pilihan arah yang sesuai dengan stat karakternya, di atas passive tree yang lengkap dan bagus. Saran yang lama hanya melihat 5 poin ke depan.

## Yang dibuat

**Passive tree lengkap** di layar Naik level
- Semua passive, garis lengkungnya, dan Ascendancy class itu, digambar sendiri dengan gaya batu dan emas. Warna titik menunjukkan jenisnya.
- Geser, zoom dengan roda atau tombol, "Ke karakterku", "Seluruh pohon", dan cari kata. Yang cocok menyala.
- Yang menambah DPS atau ketahanan bersinar, dengan angkanya, untuk notable sampai 9 poin dari karakter.
- Klik passive: isinya, jaraknya, pengaruhnya ke DPS dan ketahanan, lalu **Sudah kuambil** atau **Sudah kukembalikan**.

**Tiga arah** untuk 10, 20, atau 40 poin berikutnya: Sakit dulu, Dua-duanya, Tahan dulu
- Setiap arah menampilkan DPS dan ketahanan di ujungnya, dan jalurnya menyala di pohon.
- Yang sama dengan arah lain, atau kalah di DPS maupun ketahanan, tidak ditampilkan.
- Setelah dipilih: daftar langkah bernomor, "Berikutnya" di Karakterku memakai langkah pertamanya, dan fokus penilaian item ikut arah itu.
- Rencana tetap sama selama pemain mengikutinya. Passive di luar jalur, gear, gem, skill utama, atau musuh yang berganti membuat sisanya dihitung ulang.
- Bisa disimpan sebagai `.build` untuk build planner di game.

Support gem, level skill gem, dan poin yang bisa dipindah tetap ada, di bagian **Gem dan pindah poin**.

## Batas

- Angkanya memakai gear, gem, dan level sekarang.
- **Ketahanan** adalah `TotalEHP` milik PoB, yang ikut menghitung evasion. Untuk memilih jalur, itu dirata-rata dengan perubahan max hit.
- Skill utama tidak diganti. Keystone, soket jewel, dan Ascendancy tidak masuk jalur; keystone juga tidak dilewati. Semuanya tetap bisa diklik.
- Gambar milik game tidak dipakai: itu milik Grinding Gear Games dan repo ini publik.
- Tidak ada yang bergerak saat diam, dan gerakan mati kalau dimatikan di Windows.

## Cara lain yang tidak dipilih

- **Mengubah bobot fokus saja.** Dicoba: "sakit" dan "seimbang" memilih jalur yang sama persis.
- **Memakai jendela atau gambar PoB.** Pemilik ingin tidak bergantung pada PoB, dan gambarnya milik game.
- **WebGL.** Canvas biasa sudah menggambar 4.473 titik dalam 3,5 ms, dan lebih sederhana.
- **Mengalokasikan passive satu per satu di mesin.** Dicoba: hampir 30 detik untuk satu arah, karena build dibuka ulang di setiap langkah.
