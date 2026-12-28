# Kenapa dia lebih sakit?: rancangan

Salah satu "ide liar" yang ditawarkan pada 29 Des 2026. Pemilik minta dilanjutkan setelah 0.18.0 terbit ("tadi kamu masih punya ide lain"). Rencananya di `docs/superpowers/plans/2026-12-29-tahap-18-bedah-build.md`.

## Tujuan

Pemain menempel link build orang, dan tahu **dari mana** bedanya: berapa bagian dari weapon, gem, passive, dan seterusnya. Jadi ia tahu apa yang dikejar duluan.

## Cara menghitungnya

Untuk setiap bagian yang berbeda, PoB menghitung dua build sungguhan:

1. karaktermu dengan bagian itu dari dia;
2. build dia dengan bagian itu dari kamu.

Yang pertama menunjukkan apa yang kamu dapat kalau hanya meniru itu. Yang kedua menunjukkan seberapa besar ia bergantung padanya. Porsinya adalah rata-rata keduanya, dihitung sebagai kelipatan. Kalau semua bagian ditukar, hasilnya sama persis dengan build dia, dan itu yang dijaga tesnya.

## Bagiannya

Weapon (dengan off-hand dan weapon set kedua), helmet, body armour, gloves, boots, amulet, ring, belt, flask dan charm, passive tree (dengan jewel dan Ascendancy), gem, level, dan **pengaturan di tab Config PoB**.

Yang terakhir penting: banyak build di internet mencentang keadaan ideal, misalnya charge penuh atau musuh yang selalu kena shock. Kalau porsinya besar, layarnya mengatakan bahwa itu anggapan, bukan gear.

Kalau skill utamanya berbeda, weapon dan gem menjadi satu bagian, karena skill orang lain tidak jalan dengan weapon-mu.

## Yang ditampilkan

Di ringkasan build yang sudah ada di Impor & ekspor, satu tombol: **Bedah bedanya**. Hasilnya daftar dari porsi terbesar, untuk DPS atau ketahanan:

- porsinya dalam persen, dan kelipatannya;
- apa yang ia pakai dan kamu pakai;
- "Kalau hanya ini yang kamu tiru": DPS-mu menjadi berapa, dan level yang dibutuhkan item itu.

## Batas

- Item, passive, dan gem dinilai apa adanya. Apakah kamu bisa membelinya tidak dijawab, karena harga tidak ada datanya.
- Bagian yang saling menguatkan tidak bisa dibagi adil. Sisanya disebut sebagai sisa, bukan dimasukkan ke salah satu.
- Musuhnya sesuai pilihan pemain, di level masing-masing karakter, sama seperti ringkasannya.

## Cara lain yang tidak dipilih

- **Mengganti satu per satu sampai menjadi build dia**: porsinya bergantung pada urutannya, dan urutannya karangan.
- **Hanya "kalau kamu pakai punyanya"**: weapon bagus di karakter yang passive-nya lemah terlihat kecil, padahal di build dia besar.
