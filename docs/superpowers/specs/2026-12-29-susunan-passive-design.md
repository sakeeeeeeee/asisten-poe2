# Susun ulang poin passive: rancangan

Idenya disetujui pemilik di chat pada 29 Des 2026 ("boleh men nomor 1, sekalian tambahin animasi di passive tree nya"). Bentuk animasinya diserahkan ke kami. Rencananya di `docs/superpowers/plans/2026-12-29-tahap-17-susunan-passive.md`.

## Tujuan

Pemain menekan satu tombol, dan aplikasi mencari susunan passive yang lebih baik dengan **jumlah poin yang sama**. Hasilnya: poin mana yang dikembalikan, dan ke mana dipindah.

## Yang diukur dulu

Dengan salinan data pemilik (Monk level 19, 22 poin yang bisa dipindah, melawan monster biasa), pencarian acak murni selama 35 detik menemukan Ice Strike 176,5 → 207,7 dengan memindah 5 poin, dan sekali 211,4 dengan 8 poin. Ketahanannya sama. Susunan yang dibuka sebagai build sungguhan memberi angka yang sama. Satu mesin mencoba sekitar 200 sampai 260 susunan per detik.

## Yang dibuat

Pilihan kedua di Naik level, bagian Passive tree: **Susun ulang**, di samping **Poin berikutnya**.

- **Tiga tujuan**, sama seperti arah rencana: Sakit dulu, Dua-duanya, Tahan dulu.
- **Tidak ada yang turun.** Susunan hanya ditampilkan kalau DPS, EHP, dan rata-rata max hit-nya tidak turun, tidak ada max hit yang turun lebih dari 5%, dan syarat attribute serta Spirit tetap terpenuhi.
- **Paling banyak tiga pilihan** menurut jumlah poin yang dipindah: yang terbaik, dan yang lebih hemat kalau sudah memberi sebagian besar hasilnya. Pemain memilih sendiri berapa gold yang mau ia pakai.
- **Dua daftar urut**: "Kembalikan dulu" dan "Lalu ambil". Urutannya bisa dikerjakan di game satu per satu, tanpa poin cadangan.
- **Efek yang hilang selalu tampil lengkap**, dengan peringatan bahwa stun, blind, mana, area, dan Movement Speed tidak masuk hitungan.
- **Sudah kupindah** mencatat semuanya sekaligus, dan bisa dibatalkan seperti perubahan lain.

## Cara mencarinya

1. Mesin mengukur nilai setiap passive yang dipakai kalau dilepas, dan setiap efek berbeda dalam jangkauan kalau ditambah.
2. Aplikasi menyusun ribuan pohon dari angka itu, dengan batas pindah yang berbeda-beda.
3. Mesin menghitung sungguhan calon terbaiknya. Yang menang menjadi titik awal putaran berikutnya, sampai tidak ada yang lebih baik. Sebelum berhenti, putaran berikutnya dimulai dari susunan lain yang jauh berbeda.
4. Pilihan akhir dibuka sebagai build sungguhan. Angka yang tampil dari sana.

Pencarian berjalan hanya selama layarnya terbuka, dalam potongan sekitar 0,4 detik, supaya Putusan kilat dan layar lain tetap didahulukan.

## Yang tidak dipindah

Keystone, soket jewel, ascendancy, hadiah quest, dan poin khusus weapon set. Keystone juga tidak diusulkan: itu mengubah cara bermain, jadi pilihan pemain.

## Animasi

Versi pertamanya digambar seperti kartu tempel, dan pemilik minta yang lebih elegan dengan pencahayaan yang lebih bagus. Yang sekarang dihitung kartu grafis (WebGL), tanpa pustaka tambahan.

- **Cahaya mengalir** di jalur yang sudah dimiliki, dari titik awal class ke ujungnya. Setiap passive menjawab tepat saat cahayanya lewat.
- **Terang yang sungguhan**: cahaya dihitung jauh lebih terang dari yang bisa ditampilkan layar, disebarkan halus (bloom), lalu dipetakan kembali tanpa kehilangan warna emasnya. Batu di sekitarnya ikut tersinari menurut arah cahayanya.
- **Selama mencari**, susunan yang sedang dicoba muncul seperti rasi bintang berwarna cahaya bulan. Itu susunan sungguhan, bukan hiasan.
- **Setelah ketemu**, yang dilepas terbakar dari ujung ke pangkal dan melepas percikan, lalu cahaya berlari menggambar jalur barunya. Passive baru menyala saat cahaya itu sampai.
- **Tenang sesudahnya**: baranya meredup, supaya mata tertuju ke yang baru.
- **Tetap enteng**: berhenti total kalau jendelanya tidak dipakai, jadi selama bermain tidak ada yang bergerak. Pengaturan Windows "Animation effects" mati juga mematikannya. Tanpa kartu grafis yang sanggup, pohonnya tampil diam seperti dulu.

## Cara lain yang tidak dipilih

- **Pencarian acak murni**: sudah terbukti jalan, tapi 35 detik untuk 22 poin, dan jauh lebih lama untuk karakter level tinggi.
- **Beberapa mesin sekaligus**: lebih cepat, tapi setiap mesin memakai sekitar 700 MB memori saat game mungkin terbuka.

## Batas

- "Terbaik" berarti yang terbaik yang ditemukan, bukan yang terbukti paling tinggi. Layarnya mengatakan itu.
- Yang tidak dihitung PoB tidak ikut dinilai.
- Berapa gold untuk mengembalikan passive tidak ada datanya di PoB, jadi tidak disebut angkanya.
