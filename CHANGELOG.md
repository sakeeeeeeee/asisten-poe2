# Catatan perubahan

## 0.23.0 (29 Des 2026)

### Baru

- **Ctrl+Shift+C di dalam game** mencatat item yang baru kamu pasang, tanpa membuka aplikasi. Cek itemnya dengan Ctrl+C, pasang, lalu tekan Ctrl+Shift+C paling lama dua menit kemudian. Tekan sekali lagi untuk membatalkan. Kalau item itu ada di Rak, ia ikut keluar dari Rak.

### Berubah

- Petunjuk memasang filter loot dan berkas `.build` lebih jelas: berkasnya tidak perlu dibuka, dan tombol mana yang diklik di game.

## 0.22.0 (29 Des 2026)

### Baru

- **Kenapa putusannya begitu**: Cek item dan kotak Putusan kilat menyebut satu baris efek yang paling menyebabkan perubahannya, misalnya "DPS naik terutama karena 25% reduced Damage di helm lamamu ikut hilang". Barisnya dicari dengan hitungan PoB, dan tidak ditulis kalau tidak ada satu penyebab yang jelas.
- **Mana yang turun banyak** ikut disebut, karena mana tidak masuk nilai.

## 0.21.0 (29 Des 2026)

### Baru

- **Kartu karakter**: satu gambar tentang karaktermu untuk dipamerkan, misalnya di Discord. Isinya skill utama dan DPS, daya tahan, passive tree, dan semua gear dengan stat terpentingnya. Setiap gear diberi label sumbangannya: seberapa besar DPS atau max hit naik dibanding slot itu kosong. Klik **Salin gambar**, lalu tempel.
- **Sepuluh lukisan** cetak kayu Jepang abad ke-19 yang bebas dipakai, satu untuk setiap class, dan warna kartunya mengikuti lukisannya. Gambar sendiri, misalnya screenshot karaktermu, juga bisa dipakai.

## 0.20.0 (29 Des 2026)

### Baru

- **Mesin waktu** di Naik level: karaktermu di level-level berikutnya dengan gear yang sekarang. Kamu melihat di level berapa gear itu mulai ketinggalan, kapan satu pukulan boss bisa membunuh, dan attribute yang akan kurang untuk gem. Geser levelnya atau putar, dan passive tree-nya ikut tumbuh.

## 0.19.0 (29 Des 2026)

### Baru

- **Kenapa dia lebih sakit?** di Impor & ekspor: tempel build orang, klik Bedah bedanya, dan lihat dari mana bedanya datang. Setiap bagian punya porsinya untuk DPS dan ketahanan, angkamu kalau hanya bagian itu yang ditiru, dan level yang dibutuhkan. Pengaturan ideal di Config PoB ikut disebut, karena itu anggapan dan bukan gear.

## 0.18.0 (29 Des 2026)

### Baru

- **Susun ulang** di Naik level: aplikasi mencari tempat yang lebih baik untuk passive point yang sudah kamu pakai, dengan jumlah poin yang sama. Paling banyak tiga pilihan, dari yang hemat sampai yang terkuat, dengan urutan yang bisa dikerjakan di game. DPS dan ketahanan tidak pernah turun lebih dari 1%, dan efek yang hilang tapi tidak dihitung selalu disebut.
- **Passive tree yang hidup**, dengan cahaya yang dihitung kartu grafis: emas mengalir di jalur milikmu dan setiap passive menjawab saat dilewati, batunya ikut tersinari, yang dilepas terbakar, dan cahaya berlari menggambar jalur barunya. Semuanya diam begitu kamu kembali ke game.

## 0.17.0 (29 Des 2026)

### Baru

- **Simpan ke Rak dari dalam game**: tekan Ctrl+C sekali lagi di item yang sama selama kotak putusannya masih tampil. Yang putusannya LEWATI tidak ditawarkan, dan item yang sudah ada di Rak tidak disimpan dua kali.

### Berubah

- Rak dinilai dengan hitungan cepat juga, jadi mesinnya bebas lebih cepat setelah aplikasi dibuka dan setelah karaktermu berubah.
- Kodenya sekarang memakai lisensi MIT, dan aplikasinya bisa diunduh dari halaman Releases. Ini pra-rilis pertama.

## 0.16.1 (29 Des 2026)

### Berubah

- **Putusan item langsung muncul**, di Cek item dan di kotak di atas game: sekitar 0,2 detik setelah Ctrl+C, dulu satu sampai dua detik. Hitungan penuh tetap dijalankan di belakangnya untuk memastikan. Senjata jenis lain dan item yang memberi skill masih butuh waktu seperti dulu.

## 0.16.0 (29 Des 2026)

### Baru

- **Filter loot untuk game** di Resource: menonjolkan currency berharga, rare di slot yang paling perlu diperbaiki, uncut gem untuk skill utamamu, dan base yang lebih baik. Tidak ada item yang disembunyikan.
- **Periksa aplikasi** di kolom karakter: apakah game terlihat, Ctrl+C terbaca, kotaknya tampil, dan log-nya tercatat. Laporannya bisa disalin tanpa data pribadi.
- Aplikasi memberi tahu kalau data game-nya mungkin sudah lama, dan memakai PoB yang lebih baru begitu kamu memasangnya.

### Diperbaiki

- Catat otomatis tidak lagi menurunkan level yang baru kamu catat atau impor sendiri.
- Setelah impor baru dari PoB, Act dilengkapi lagi dari log. PoB hanya menebaknya dari jumlah passive.
- "Yang paling menambah ketahananmu" bisa menyarankan damage untuk karakter level rendah. Sekarang yang dihitung hanya ketahanannya.
- Game tetap dikenali kalau judul jendelanya sedikit berbeda.

## 0.15.0 (29 Des 2026)

### Baru

- **Siap ke Act berikutnya?** di Karakterku: berapa pukulan boss biasa yang bisa kamu tahan sekarang, di akhir Act ini, dan di awal Act berikutnya, dengan resist-mu di sana. Kalau belum siap, ada sampai tiga slot yang paling menambah ketahananmu.

Boss biasa di sini perkiraan Path of Building, jadi pakai angkanya untuk membandingkan.

## 0.14.0 (28 Des 2026)

### Baru

- **Catat otomatis dari game**: level dan Act dicatat sendiri begitu kamu naik level atau masuk Act baru, dan bisa dibatalkan. Yang terjadi selama aplikasi tertutup ikut dicatat saat dibuka. Nyalakan di kolom karakter, lalu pilih namamu.
- **Pengingat poin passive**: berapa poin yang belum kamu catat, dan langkah berikutnya dari rencanamu.

Bawaannya mati. Kalau menyala, aplikasi membaca log yang ditulis game di laptopmu. Yang dipakai hanya baris tentang level, area, dan poin. Chat di log itu dilewati. Passive, gem, dan gear tidak ada di log, jadi tetap dicatat dengan tombol.

## 0.13.0 (28 Des 2026)

### Baru

- **Putusan kilat**: tekan Ctrl+C di atas item dalam game, dan putusannya muncul beberapa detik di atas game. Kamu tidak perlu pindah jendela. Nyalakan di bagian bawah Cek item, dan pilih letaknya.

Bawaannya mati. Kalau menyala, clipboard dibaca satu kali untuk setiap Ctrl+C di Path of Exile 2, dan yang kamu salin di program lain tidak dibaca. Tidak ada yang dikirim ke game. Game-nya harus memakai mode Windowed atau Windowed Fullscreen.

## 0.12.0 (28 Des 2026)

### Baru

- **Passive tree lengkap** di Naik level, digambar dengan gaya batu dan emas. Bisa digeser, diperbesar, dicari, dan setiap passive bisa diklik untuk melihat pengaruhnya ke DPS dan ketahananmu.
- **Rencana build**: sampai tiga arah untuk 10, 20, atau 40 poin berikutnya, dihitung dari stat karaktermu: Sakit dulu, Dua-duanya, atau Tahan dulu. Setelah dipilih, langkahnya tampil satu per satu di pohon, di Karakterku, dan di penilaian item.
- Rencana bisa disimpan sebagai `.build` untuk build planner di dalam game.
- Claude bisa membaca rencanamu. Pasang ulang ekstensinya sekali supaya ia tahu cara memakainya.

### Berubah

- Naik level sekarang dibagi dua: Passive tree, dan Gem dan pindah poin. Daftar "Passive berikutnya" digantikan arah dan pohonnya.
- Saran yang kamu buka sekarang didahulukan dari hitungan latar, jadi lebih cepat muncul tepat setelah aplikasi dibuka.
- Saat membaca link build, aplikasi memperkenalkan diri ke pobb.in dan poe2db.tw dengan alamat repo ini.

## 0.11.0 (28 Des 2026)

### Baru

- **Impor & ekspor**, layar baru di ujung menu (Ctrl+9), supaya PoB tidak perlu dibuka untuk itu.
- **Impor** dari kode PoB, link pobb.in atau poe2db.tw, dan berkas build. Sebelum ada yang berubah, kamu melihat DPS, life, dan daftar yang berbeda dari karaktermu. Karakter yang diperbarui bisa dibatalkan.
- **Ekspor** menjadi kode PoB, berkas PoB, atau berkas `.build` untuk build planner di dalam game.

### Berubah

- Kode build di Panduan awal sekarang memakai formulir yang sama, jadi link dan berkas juga bisa.
- Internet dipakai untuk pertama kalinya, hanya saat kamu menempel link build dan menekan Baca build. Tidak ada datamu yang dikirim.

Impor langsung dari akun belum bisa: Grinding Gear Games masih tidak menerima pendaftaran aplikasi baru.

## 0.10.0 (28 Des 2026)

### Baru

- **Tampilan baru**, batu dan emas. Saran di Karakterku jadi label seperti loot di game: yang paling berguna yang paling besar.
- **Kolom karakter** selalu ada di samping: DPS, life, resist, dan max hit. Di Cek item, angkanya berubah menjadi keadaanmu kalau item itu dipakai. Kalau itemnya cocok di beberapa slot, pilih slotnya.
- **Layar loading** dengan passive tree di batu. Cahayanya mengikuti yang benar-benar sudah siap, lalu nama karaktermu terangkat dan menjadi judul kolomnya. Klik atau tekan tombol apa pun untuk melewati bagian akhirnya.
- **Gear seperti di inventory**, dengan slot yang masih kosong dan slot yang paling mudah diperbaiki.
- **Rak diurutkan**: yang bisa dipakai di atas, yang dilewati di bawah dan redup.
- Logo baru.

### Berubah

- Naik level, Act, musuh, dan skill utama sekarang diatur di kolom karakter, dari layar mana pun.
- Kalau gerakan dimatikan di Windows, aplikasi ini juga tidak bergerak.

Hitungan, putusan, dan datamu tidak berubah.

## 0.9.1 (27 Des 2026)

### Baru

- Di bawah DPS ada angka yang seharusnya tampil di **panel Skills game**, supaya kamu bisa mengecek apakah catatan karaktermu masih cocok. Panel itu tidak menghitung armour dan resist musuh, jadi angkanya lebih besar dari DPS di aplikasi.

### Diperbaiki

- Pilihan "Jendela selalu di atas" bisa hilang kalau aplikasi dibuka saat kamu sedang di dalam game, karena Windows menolaknya saat itu. Sekarang pilihannya tetap diingat, dan diminta lagi begitu kamu mengeklik aplikasinya.

## 0.9.0 (27 Des 2026)

### Baru

- **Buat karakter tanpa PoB**: pilih class, level, dan Act, lalu isi gear, skill gem, passive, dan hadiah quest di layar **Ubah karakter**. Build contoh yang disusun ulang dengan cara ini angkanya sama persis dengan PoB.
- Layar **Ubah karakter** juga untuk karakter yang diimpor: slot mana pun termasuk weapon swap, flask, dan charm, support di setiap skill, dan Ascendancy.

## 0.8.0 (27 Des 2026)

### Baru

- **Catat perubahan di aplikasi**, tanpa impor ulang di PoB: naik level, Act, passive, support gem, level skill gem, dan gear. Tombolnya ada di Karakterku, Naik level, Cek item, dan Rak.
- **Batalkan** perubahan terakhir, sampai sepuluh langkah ke belakang, juga setelah aplikasi ditutup.
- **Cari passive** menurut nama atau efeknya, untuk yang kamu ambil di luar saran.
- Impor baru dari PoB tetap bisa, dan menggantikan yang dicatat di aplikasi.

## 0.7.0 (27 Des 2026)

### Baru

- **Tidak perlu memasang Path of Building.** Mesin hitungnya sudah ada di dalam aplikasi. PoB yang terpasang tetap dipakai kalau versinya lebih baru.
- Pernyataan bahwa aplikasi ini tidak berafiliasi dengan Grinding Gear Games.

## 0.6.0 (27 Des 2026)

### Baru

- **Level skill gem** di Naik level: skill gem utamamu bisa naik ke level berapa, berapa DPS dan mana-nya sesudah itu, dan Uncut Skill Gem level berapa yang dicari. Ikut tampil di "Berikutnya", dan bisa ditanyakan ke Claude.

## 0.5.2 (27 Des 2026)

### Diperbaiki

- Item dengan dua rune yang sama bisa dijawab "butuh level 30" padahal di item-nya tertulis level 16. Sekarang syarat level yang tertulis di item yang dipakai.
- Menu Beli memberi tahu bahwa trade baru terbuka kalau akunmu punya satu karakter level 25 atau lebih, dengan sumbernya di forum resmi.

## 0.5.1 (26 Des 2026)

### Diperbaiki

- Setelah musuh diganti, "Berikutnya" masih menampilkan saran untuk musuh yang lama sampai layarnya dibuka ulang. Hal yang sama bisa terjadi setelah skill utama diganti.
- Aplikasi menyarankan melepas support gem yang efeknya tidak dihitung PoB, misalnya Crescendo I. Sekarang yang diganti hanya gem yang nilainya memang terhitung, dan Naik level menyebut gem mana yang tidak dihitung.

## 0.5.0 (26 Des 2026)

### Baru

- **Naik level.** Notable yang paling menaikkan nilai per poin, satu passive terbaik kalau hanya punya 1 poin, poin yang bisa dipindah, dan support gem untuk skill utama.
- **Pilihan musuh.** PoB bawaannya menghitung melawan Pinnacle boss level 82. Sekarang bisa diganti ke monster atau boss selevel karakter, dan aplikasi menawarkannya kalau musuhnya jauh di atas levelmu.
- **Beli.** Pencarian di situs trade resmi yang sudah terisi untuk satu slot, dengan panduan membeli pertama kali.
- **Jewel, flask, dan charm** bisa dicek dan disimpan di Rak.
- **Berikutnya** di Karakterku: paling banyak tiga hal yang berguna dikerjakan sekarang.
- **Riwayat** punya grafik DPS dan life, dan menyebut apa yang berubah: level, passive, gear, rune, dan support gem.
- **Jendela selalu di atas**, ukuran dan posisi jendela yang diingat, dan pintasan Ctrl+1 sampai Ctrl+7.
- **Claude** bisa menanyakan passive dan support gem berikutnya, dan setiap jawaban menyebut musuh yang dipakai di hitungan. Ekstensinya perlu dipasang ulang sekali.
- Ikon aplikasi, nomor versi di menu, dan tampilan yang diperbarui di semua layar.

### Diperbaiki

- Kalau aplikasi ditutup saat mesin hitungnya sedang dinyalakan, prosesnya tertinggal.
- Riwayat dan salinan build tetap tersimpan setelah karakternya dihapus dari aplikasi.

## 0.1.0 (25 dan 26 Des 2026)

- Panduan awal, Karakterku, Cek item, dan Rak.
- Resource: paling banyak tiga langkah craft, dan apa yang dicari sambil grinding.
- Tanya Claude: ekstensi untuk aplikasi Claude yang hanya membaca, dengan izin yang mati secara bawaan.
