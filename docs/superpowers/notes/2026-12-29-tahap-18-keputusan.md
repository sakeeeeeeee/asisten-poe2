# Tahap 18: keputusan

Berlaku di atas rencananya. Pemilik minta ide berikutnya dilanjutkan setelah 0.18.0 terbit, dan pilihannya diserahkan ke kami.

- **Dua hitungan untuk setiap bagian**: karakter pemain dengan bagian itu dari dia, dan dia dengan bagian itu dari pemain. Porsinya rata-rata keduanya. Mengganti satu per satu sampai menjadi dia akan memberi porsi yang bergantung pada urutan karangan kami.
- **Porsi dari semua pengaruh, naik maupun turun.** Awalnya porsi dari beda akhirnya, dan dua build yang saling unggul memberi "205%" dan "−69%". Sekarang selalu 0 sampai 100%, dan kesimpulannya menyebut siapa yang unggul di bagian mana.
- **Skill dan musuh ditulis ke berkasnya dulu**, jadi PoB hanya menghitung sekali untuk setiap campuran: 0,27 detik, dulu 0,55. Untuk karakter level 98 sekitar 0,5 detik.
- **Tiga campuran untuk satu permintaan**, sekitar 2 detik, supaya item yang disalin pemain tidak menunggu lebih lama dari itu.
- **Nomor item build lain digeser** supaya tidak bertabrakan. Jewel ikut dengan passive tree-nya, dan skill dari item ikut dengan itemnya.
- **Pengaturan Config disebut sebagai bagian sendiri.** Kata-katanya dari PoB dan tidak diterjemahkan, karena daftarnya panjang dan berubah setiap patch.
- **Level diberi catatan** bahwa musuhnya ikut naik level, karena itu porsinya bisa minus.

## Terbukti

- Tanpa bagian dia hasilnya sama persis dengan karakter pemain, dan dengan semua bagian sama persis dengan build dia: untuk build contoh dengan gear, jewel, support, level, dan Config yang berbeda, dan untuk musuh bawaan PoB maupun monster biasa.
- Weapon, helmet, ring, dan level sama dengan memasangnya sendiri lewat aplikasi.
- Dua karakter publik dari poe.ninja, dibandingkan dengan salinan karakter pemilik (177 DPS):
  - Invoker level 98 dengan skill yang sama, 1,5 juta DPS: passive tree 29%, weapon 25%, gem 22%, sisa −3%. 21 detik.
  - Titan level 100 dengan skill lain: skill dan weapon 63%, passive tree 22%, sisa 1%. 18 detik.
- Kodenya tidak disimpan di repositori.

## Belum terbukti

- Build yang DPS-nya dari minion. Angkanya dibaca dengan cara yang sama, tapi belum dicoba dengan karakter sungguhan.
- Angka DPS di PoB untuk build orang bukan jaminan DPS-nya di game.
