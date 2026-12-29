# Panduan pemakaian

Gambar di halaman ini memakai karakter contoh, bukan karakter sungguhan.

- [Pertama kali](#pertama-kali)
- [Kolom karakter](#kolom-karakter)
- [Karakterku](#karakterku)
- [Naik level](#naik-level)
- [Ubah karakter](#ubah-karakter)
- [Cek item](#cek-item)
- [Putusan kilat](#putusan-kilat)
- [Rak](#rak)
- [Resource](#resource)
- [Beli](#beli)
- [Tanya Claude](#tanya-claude)
- [Apa arti "nilai"](#apa-arti-nilai)
- [Kalau ada masalah](#kalau-ada-masalah)

## Pertama kali

![Panduan awal](gambar/panduan-awal.png)

Aplikasi perlu tahu karaktermu. Pilih salah satu cara:

| Cara | Cocok untuk |
|---|---|
| **Buat di sini** | Karakter baru, atau kalau kamu tidak mau memasang program lain. Pilih class, level, dan Act, lalu isi sisanya di [Ubah karakter](#ubah-karakter) |
| **Impor lewat Path of Building (PoB)** | Karakter yang sudah jauh, karena semuanya terisi dari akunmu. Pasang PoB PoE2, impor karaktermu di sana, klik **Save**, lalu pilih karakter itu di aplikasi |

Punya kode PoB, link, atau berkas build? Buka **Punya kode, link, atau berkas build?** di bawahnya. Caranya sama dengan [Impor & ekspor](#impor--ekspor).

Setelah impor, pilih skill yang paling sering kamu pakai. Semua item dinilai untuk skill ini.

**Setelah ada yang berubah di game**, catat di aplikasi:

| Yang terjadi di game | Yang kamu tekan |
|---|---|
| Naik level | **Naik ke level …** di kolom karakter |
| Pindah act | **Sampai di** di kolom karakter. Setiap act mengurangi resist 10%, jadi ini berpengaruh besar |
| Mengambil passive | **Sudah kuambil** di sarannya, atau cari namanya |
| Ganti gear | Ctrl+C item itu di game, lalu **Sudah kupakai** di Cek item |
| Memasang atau menaikkan gem | **Sudah kupasang** atau **Sudah kunaikkan** di Naik level |

Salah tekan? **Batalkan** mengembalikan perubahan terakhir, sampai sepuluh langkah ke belakang. Kalau ada yang lupa dicatat, impor lagi di PoB: yang terbaru yang dipakai.

### Catat otomatis dari game

![Memilih nama di log game](gambar/catat-otomatis.png)

Level dan Act tidak harus kamu catat sendiri. Selama kamu main, game menulis log di laptopmu, dan aplikasi bisa membacanya.

1. Klik **Catat otomatis dari game** di kolom karakter, lalu **Cari namaku di log**.
2. Pilih namamu di game. Yang paling cocok ada di atas.

Setelah itu level dan Act berubah sendiri beberapa detik setelah kejadiannya, dan **Batalkan** tetap bisa dipakai. Yang terjadi selama aplikasi tertutup ikut dicatat saat aplikasi dibuka. Kalau kamu punya poin passive yang belum dicatat, jumlahnya tampil di atas layar.

- **Yang tetap kamu catat sendiri:** passive, gem, gear, dan hadiah quest seperti resist. Itu tidak ada di log.
- **Yang dibaca:** hanya baris tentang level, area, dan poin. Log itu juga memuat chat; barisnya dilewati, tidak disimpan, dan tidak dikirim ke mana pun. Log-nya tidak pernah diubah. [Grinding Gear Games membolehkan](https://www.pathofexile.com/developer/docs) log dibaca selama kamu tahu datanya dipakai untuk apa (dicek 28 Des 2026).
- **Kalau log-nya tidak ditemukan**, pilih sendiri `Client.txt` di folder `logs` milik game.
- **Kalau kamu punya beberapa karakter**, log tidak selalu menyebut siapa yang sedang bermain. Act-nya kadang baru tercatat setelah karakter itu naik level.
- Hanya untuk game berbahasa Inggris.

## Kolom karakter

Selalu ada di samping, di semua layar. Di jendela yang sempit isinya satu baris di atas, dan **Rincian karakter** membuka sisanya.

- **DPS** dihitung untuk skill utamamu. **Ganti skill** memilih yang lain.
- **Resist** ditulis dibanding batasnya, misalnya 14 / 75%.
- Saat kamu mengecek item, angka di sini berubah menjadi keadaanmu kalau item itu dipakai: hijau kalau naik, merah kalau turun, dengan angka lamanya di sebelahnya.
- **Dihitung melawan** menentukan musuhnya. Bawaan PoB adalah Pinnacle boss level 82, yang terlalu kuat untuk karakter di campaign: penetration dan accuracy terlihat terlalu bagus, dan physical damage terlalu jelek. Pilih **monster biasa** kalau kamu masih naik level. DPS-nya lalu berbeda dari jendela PoB, dan itu wajar. Kalau musuhnya 20 level atau lebih di atasmu, aplikasi bertanya dulu, dan sarannya baru muncul setelah kamu memilih.
- **Di panel Skills game** adalah angka yang seharusnya tampil di game untuk skill utamamu. Game tidak menghitung armour dan resist musuh, jadi angkanya lebih besar dari DPS di aplikasi. Kalau angka ini jauh berbeda dari yang kamu lihat di game, ada yang belum tercatat: cek gear, gem, passive, dan hadiah quest. Angkanya tidak tampil kalau seranganmu bisa meleset, karena belum diketahui cara game menghitungnya.
- **Max hit** adalah pukulan terbesar yang masih bisa kamu tahan. Yang ditandai "paling lemah" adalah jenis damage yang paling berbahaya untukmu.
- **Ganti karakter** juga untuk menambah dan menghapus karakter.
- **Periksa aplikasi** menunjukkan bagian mana yang sudah jalan bersama game, dan apa yang harus dilakukan kalau belum. **Salin laporan** menyalin isinya, tanpa nama karakter atau folder.

## Karakterku

![Karakterku](gambar/karakterku.png)

- **Berikutnya** berisi paling banyak tiga hal yang bisa kamu lakukan sekarang, dari yang paling menaikkan nilai. Yang paling berguna labelnya paling besar. Lingkaran kecil di bawah label passive adalah jumlah poin sampai ke sana. Klik labelnya untuk membuka layarnya.
- **Siap ke Act …?** membandingkan ketahananmu sekarang dengan di Act berikutnya, lihat di bawah. Untuk karakter di endgame bagian ini tidak ada.
- **Gear yang dipakai** disusun seperti di inventory. Slot bergaris putus-putus hijau adalah yang paling mudah diperbaiki sambil grinding. Rinciannya ada di [Resource](#resource).
- **Riwayat** menyebut apa yang berubah di setiap versi. Grafiknya muncul setelah ada tiga versi dengan skill dan musuh yang sama.

### Kartu karakter

![Kartu karakter](gambar/kartu-karakter.jpg)

Klik **Buat kartu untuk dipamerkan** di atas daftar gear, atau **Kartu karakter** di kolom karakter. Kartunya langsung tampil, dan label di gear menyusul dalam 5 sampai 15 detik.

- **Salin gambar**, lalu tekan Ctrl+V di Discord atau aplikasi lain. **Simpan gambar** membuat berkas PNG 2400 × 1350.
- **Label di gear** adalah sumbangannya. PoB menghitung karaktermu lagi dengan slot itu kosong. **+20% DPS** berarti dengan gear itu DPS-mu 20% lebih besar daripada tanpa apa-apa di sana, dan **+20% max hit** berarti pukulan yang bisa kamu tahan rata-rata 20% lebih besar. Yang ditulis yang lebih besar dari keduanya. **Sumber DPS** berarti skill utamamu tidak bisa dipakai tanpa gear itu.
- Labelnya tidak bisa dijumlahkan, karena gear saling memengaruhi. Gear tanpa label tidak menaikkan DPS atau max hit, tapi bisa berguna untuk hal lain, misalnya movement speed atau attribute.
- **Lukisan**: setiap class punya satu, dan kamu bebas memilih yang mana saja. Aplikasi mengingat pilihanmu untuk tiap class.
- **Pakai gambar sendiri** untuk memakai berkas gambarmu, misalnya screenshot karaktermu. Kalau gambarnya lebar, geser sampai karaktermu terlihat. Gambarnya tidak disimpan aplikasi dan tidak dikirim ke mana pun.
- Hilangkan centang **Tulis nama karakter** kalau kamu tidak mau namamu terlihat.
- DPS di kartu melawan musuh yang kamu pilih di "Dihitung melawan", dan musuhnya ikut tertulis.
- Jewel, flask, dan charm tidak dimuat.

### Siap ke Act berikutnya?

![Siap ke Act berikutnya](gambar/siap-act.png)

Setiap pindah Act, resist fire, cold, dan lightning turun 10%, dan musuhnya memukul jauh lebih keras. Tabelnya menunjukkan berapa pukulan boss biasa yang bisa kamu tahan sekarang, di area terakhir Act ini, dan di area pertama Act berikutnya.

- **Siap** berarti ketahananmu di sana hampir sama dengan sekarang atau lebih baik.
- **Belum** disertai berapa kali lipat ketahananmu perlu naik, dan sampai tiga slot yang paling menolong dengan stat yang dicari.
- **Boss biasa** di sini perkiraan PoB, bukan boss tertentu. Boss di game bisa lebih ringan atau lebih berat. Pakai angkanya untuk membandingkan, bukan sebagai jaminan.
- Karaktermu dihitung dengan level, gear, dan passive sekarang. Naik level di jalan tentu ikut menolong.
- Musuh yang kamu pilih di "Dihitung melawan" tidak berpengaruh di bagian ini.

## Naik level

Ada dua bagian: **Passive tree**, dan **Gem dan pindah poin**.

### Passive tree

![Passive tree](gambar/passive-tree.png)

Seluruh passive tree, dengan Ascendancy class-mu di tepinya.

- **Menggeser dan memperbesar**: tarik dengan mouse, putar rodanya, atau pakai tombol di bawah. Tombol panah, + dan − juga bisa setelah pohonnya diklik.
- **Warna titik** menunjukkan jenisnya, misalnya biru muda untuk cold dan merah untuk life. Emas berarti sudah kamu punya, atau ada di rencanamu.
- **Yang bersinar** menambah DPS (oranye) atau ketahanan (hijau), untuk notable sampai 9 poin darimu.
- **Klik passive** untuk melihat isinya, jaraknya, dan pengaruhnya. Dari situ kamu juga bisa mencatat **Sudah kuambil** atau **Sudah kukembalikan**.
- **Cari** dengan kata bahasa Inggris seperti di game. Yang cocok menyala di pohon, dan yang terdekat ada di daftar.

**Memilih arah**

1. Pilih untuk berapa poin: 10, 20, atau 40.
2. Bandingkan arahnya: **Sakit dulu**, **Dua-duanya**, dan **Tahan dulu**. Yang ditampilkan adalah DPS dan ketahananmu di ujungnya, dengan gear, gem, dan level yang sekarang. Arah yang kalah di dua-duanya tidak ditampilkan, jadi kadang hanya ada satu atau dua.
3. Klik **Pakai arah**. Langkahnya tampil berurutan, langkah berikutnya muncul di Karakterku, dan item dinilai menurut arah itu.

Setiap naik level kamu mendapat satu poin, jadi satu langkah bisa butuh beberapa level. **Baru 1 poin** mencatat satu passive di jalurnya. Kalau kamu mengambil passive lain, atau gear, gem, dan skill-mu berganti, sisa rencananya dihitung ulang untuk arah yang sama. **Simpan untuk game** membuat berkas untuk build planner di dalam game, dengan nomor langkah di setiap passive. Di game, tekan **P**, lalu pilih namanya di kiri atas passive tree. Berkasnya tidak perlu dibuka.

Yang perlu diingat:

- **Ketahanan** di sini adalah EHP dari PoB, yang ikut menghitung evasion dan block. Angkanya berbeda dari max hit di kolom karakter.
- Keystone, soket jewel, dan Ascendancy tidak masuk rencana, karena sering mengubah cara main. Klik saja kalau mau melihat pengaruhnya.
- Skill utamamu tidak diganti, dan efek seperti Movement Speed, mana, stun, dan area tidak masuk hitungan.

**Susun ulang poin yang sudah dipakai**

![Susun ulang poin](gambar/susun-ulang.png)

Klik **Susun ulang** di samping Poin berikutnya. Jumlah poinnya tetap, hanya tempatnya yang dicari.

1. Pilih yang kamu mau: Sakit dulu, Dua-duanya, atau Tahan dulu. Lalu klik **Cari susunan terbaik**. Biasanya 10 sampai 15 detik, lebih lama tepat setelah aplikasi dibuka, dan bisa setengah menit untuk karakter dengan 100 poin lebih.
2. Pilih dari paling banyak tiga susunan. Yang memindah sedikit poin lebih hemat gold, yang banyak biasanya lebih kuat. Di pohon, yang merah dikembalikan dan yang menyala diambil.
3. Kerjakan di game menurut daftarnya: **Kembalikan dulu** dari atas ke bawah, **Lalu ambil** dari atas ke bawah. Dengan urutan itu tidak ada yang terputus.
4. Setelah selesai, klik **Sudah kupindah semuanya**. Salah tekan bisa dibatalkan.

Sebelum mengerjakannya:

- **Baca yang hilang.** Efek seperti stun, blind, mana, dan Movement Speed tidak masuk hitungan, dan yang bersyarat ("if you've been Hit Recently") biasanya juga tidak. Kalau ada, aplikasi menyebutnya di bawah daftarnya.
- Yang ditampilkan hanya susunan yang DPS dan ketahananmu tidak turun lebih dari 1%. Satu jenis max hit bisa turun sampai 5%.
- Hasilnya adalah yang terbaik yang **ditemukan**, bukan jaminan yang paling tinggi. **Cari lebih lama** melanjutkan dari situ.
- Keystone, soket jewel, Ascendancy, dan poin khusus weapon set tidak dipindah.
- Mengembalikan passive memakai gold. PoB tidak punya data jumlahnya, jadi lihat dulu di game.

**Mesin waktu: sampai kapan gear ini cukup?**

![Mesin waktu](gambar/mesin-waktu.png)

Klik **Mesin waktu** di samping Susun ulang. Aplikasi menghitung karaktermu di level-level berikutnya **dengan gear yang sekarang**, sekitar 10 sampai 25 detik. Pertanyaannya bukan seberapa kuat kamu nanti, tapi kapan gear ini mulai ketinggalan.

- Kesimpulannya di atas: di level berapa membunuh monster mulai jauh lebih lama dari sekarang, di level berapa satu pukulan boss biasa bisa membunuhmu, dan attribute yang akan kurang untuk gem-mu.
- Geser levelnya, atau klik **Putar**. Passive tree-nya ikut tumbuh menurut arah yang kamu pilih.
- Di grafik DPS, garis putus-putus adalah DPS yang dibutuhkan supaya monster mati secepat sekarang. Klik grafiknya untuk memilih level, dan angka lengkapnya ada di **Lihat tabelnya**.

Anggapannya:

- Gear, support, dan attribute dari gear tetap seperti sekarang. Kalau kamu ganti gear, hitungannya mulai lagi.
- Satu passive point per level, tanpa hadiah quest, dan gem utamamu selalu dinaikkan sampai batas levelmu.
- Musuhnya monster biasa dan boss biasa selevelmu, dan resist-mu turun setiap pindah act. Boss biasa di sini perkiraan PoB. Area yang levelnya di atasmu lebih berat dari ini.
- Di endgame, life monster melonjak di level 70, 75, dan 80. Itu dari data PoB, jadi grafiknya memang naik seperti tangga di sana.

**Cahaya di pohon** mengalir di jalur milikmu selama jendela aplikasinya dipakai, dan bintang kebiruan saat mencari adalah susunan yang sedang dihitung. Begitu kamu kembali ke game, semuanya diam, jadi tidak membebani laptop. Kalau tidak suka, matikan "Animation effects" di pengaturan Windows.

### Gem dan pindah poin

![Gem dan pindah poin](gambar/naik-level.png)

- **Level skill gem** menunjukkan skill gem utamamu bisa naik ke level berapa sekarang, dan Uncut Skill Gem level berapa yang kamu butuhkan. Skill dari item atau senjata tidak punya gem, jadi tidak tampil.
- **Support gem** dihitung untuk skill utama. Atur **Tier paling tinggi** sesuai Uncut Support Gem yang kamu punya.
- **Poin yang bisa dipindah** adalah passive yang sudah kamu ambil, tapi hampir tidak mengubah DPS dan ketahananmu. Untuk memindah banyak poin sekaligus, pakai Susun ulang di Passive tree.

Support yang tertulis "tidak terlihat di hitungan" belum tentu tidak berguna. PoB hanya tidak menghitung efeknya, jadi aplikasi tidak menyarankan melepasnya. Baca gunanya, lalu putuskan sendiri.

## Ubah karakter

![Ubah karakter](gambar/ubah-karakter.png)

Di sini semuanya bisa diisi dengan tangan:

- **Gear**: setiap slot, termasuk weapon swap, flask, dan charm. Tempel teks item dari game.
- **Skill gem**: tambah atau hapus skill, atur levelnya, dan pasang support. Skill pertama otomatis jadi skill utama.
- **Passive**: cari menurut nama atau efeknya. Kalau di jalurnya ada passive Attribute, pilih dulu atributnya.
- **Hadiah quest**: bonus tetap dari campaign, misalnya resist dan Spirit. Centang yang sudah kamu dapat.
- **Ascendancy** dan passive-nya.

## Cek item

![Cek item](gambar/cek-item.png)

1. Di game, arahkan kursor ke item, lalu tekan **Ctrl+C**.
2. Buka aplikasi ini. Teksnya terisi dan langsung dinilai.

| Putusan | Artinya |
|---|---|
| **PAKAI** | Nilainya naik 3% atau lebih |
| **TERGANTUNG** | Hampir sama, atau ada yang perlu kamu timbang sendiri. Alasannya tertulis |
| **LEWATI** | Nilainya turun lebih dari 3%, atau item itu tidak bisa kamu pakai |
| **SIMPAN sampai level X** | Lebih baik, tapi levelmu belum cukup |

Kalau itemnya cocok di beberapa slot, misalnya ring, pilih slotnya di bawah putusan. Kolom karakter ikut berubah.

- **Kalimat di bawah alasannya** menyebut kenapa: satu baris efek yang paling menyebabkan perubahannya, di item baru atau di item lama yang ikut hilang. Item putih bisa saja PAKAI kalau item lamamu punya efek buruk, misalnya "25% reduced Damage". Kalau kalimatnya tidak ada, penyebabnya lebih dari satu baris, atau datang dari base item itu sendiri.
- **Mana** tidak masuk nilai. Kalau turun 15% atau lebih, itu disebut supaya kamu bisa menimbangnya sendiri.
- **Fokus** mengatur bobot DPS dan ketahanan.
- **Jewel** dinilai di soket passive tree yang sudah kamu ambil.
- **Flask** dinilai dari jumlah yang dipulihkan, kecepatannya, dan berapa kali bisa dipakai. Nilainya tentang flask itu sendiri, bukan karaktermu.
- **Charm** hanya dibandingkan dengan charm sejenis.

Nyalakan **Advanced Mod Descriptions** di pengaturan game. Dengan itu aplikasi tahu mana yang prefix dan suffix, jadi item di Rak bisa mendapat saran craft.

Centang **Jendela selalu di atas** di kolom karakter kalau kamu ingin melihat aplikasi ini di samping game dalam mode windowed.

## Putusan kilat

![Kotak putusan yang muncul di atas game](gambar/putusan-kilat.png)

Supaya tidak perlu pindah jendela untuk setiap item. Nyalakan di bagian bawah Cek item, lalu tekan **Ctrl+C** di atas item dalam game. Putusannya langsung muncul di atas game, dan hilang sendiri setelah enam detik.

- Game-nya harus memakai mode **Windowed** atau **Windowed Fullscreen**. Di mode Fullscreen kotaknya tidak terlihat.
- Aplikasi ini harus tetap terbuka. Boleh diminimalkan. Selama Putusan kilat menyala, ia memakai sekitar 100 MB memori lebih banyak.
- Letaknya bisa dipilih, dan **Lihat letaknya** menampilkannya sebentar.
- Kalau kotaknya tidak muncul, buka jendela aplikasi ini sekali, lalu kembali ke game. Windows bisa menolak jendela di atas game dari program yang baru dibuka saat kamu bermain.
- Kotaknya tidak menghalangi mouse. Kamu tetap bisa mengeklik yang ada di bawahnya.
- **Tekan Ctrl+C sekali lagi** di item yang sama selama kotaknya masih tampil, dan itemnya tersimpan di Rak. Item yang putusannya LEWATI tidak ditawarkan. Salah simpan bisa dihapus di layar Rak.
- **Tekan Ctrl+Shift+C** setelah item itu kamu pasang di game, paling lama dua menit setelah Ctrl+C. Aplikasi mencatatnya sebagai gear-mu di slot yang disebut kotaknya, jadi item berikutnya dibandingkan dengan yang benar. Selama kotak "Tercatat" masih tampil, Ctrl+Shift+C sekali lagi membatalkannya. Setelah itu, pakai **Batalkan** di aplikasi. Kalau ring-nya kamu pasang di slot yang lain, catat lewat Cek item. Aplikasi tidak bisa tahu sendiri gear apa yang kamu pasang, karena game tidak menulisnya di log.
- Rincian item terakhir menunggu di Cek item.

**Yang dibaca.** Selama menyala, aplikasi memperhatikan kapan ada yang disalin. Isinya baru dibaca kalau salinan itu berasal dari Path of Exile 2, tepat satu kali untuk setiap Ctrl+C. Yang kamu salin di program lain tidak dibaca. Aplikasi tidak memantau keyboard, dan tidak mengirim apa pun ke game. Untuk Ctrl+Shift+C, Windows memberi tahu aplikasi hanya tentang kombinasi itu, dan hanya selama game di depan dan ada item yang baru kamu cek. Menekannya tidak membaca clipboard.

**Aturan Grinding Gear Games.** [Dokumen mereka](https://www.pathofexile.com/developer/docs) membolehkan clipboard dibaca sekali untuk setiap tombol yang ditekan pemain (dicek 28 Des 2026). Dokumen itu tidak menyebut Ctrl+C secara khusus. Bahwa satu Ctrl+C sama dengan satu kali baca adalah pembacaan kami, bukan jaminan dari mereka. Kalau kamu ragu, biarkan mati. Cek item tetap bisa dipakai dengan pindah jendela.

## Rak

![Rak](gambar/rak.png)

Simpan item yang lumayan dari hasil Cek item, atau langsung dari game lewat [Putusan kilat](#putusan-kilat). Semuanya dinilai ulang setiap kali karaktermu berubah: yang bisa dipakai naik ke atas, yang dilewati turun dan redup. **Boleh dibuang** hanya tanda: kamu yang menghapusnya.

## Resource

![Resource](gambar/resource.png)

Tulis currency, essence, dan rune yang kamu punya. Aplikasi menyarankan paling banyak tiga langkah, dengan hasil, biaya, risiko, dan kapan berhenti. Yang hasilnya pasti didahulukan.

Peluang tiap stat tidak ditampilkan, karena game tidak membukanya. Setelah mengerjakan satu langkah, klik **Sudah kulakukan**, lalu catat item barunya lewat Cek item.

### Filter loot untuk game

Di bagian bawah Resource, **Simpan filter…** membuat berkas yang mewarnai item di tanah sesuai karaktermu.

| Yang kamu lihat | Artinya |
|---|---|
| Label emas terang | Currency berharga |
| Label hijau terang | Rare di slot yang paling perlu diperbaiki, dan uncut gem yang bisa menaikkan skill utamamu |
| Label jingga | Unique |
| Tulisan kuning | Rare lain yang bisa kamu pakai, dan jewel |
| Garis hijau | Base atau flask yang lebih baik dari yang kamu pakai |
| Kecil dan redup | Tidak cocok untukmu. Tetap bisa diambil |

1. Simpan berkasnya di folder yang diusulkan.
2. Berkasnya tidak perlu dibuka. Kalau Windows bertanya mau membukanya dengan apa, tutup saja: hanya game yang membacanya.
3. Di game, tekan Esc, buka **Options**, tab **Game**. Di **Item Filter**, klik panah melingkar untuk memuat ulang daftarnya, pilih berkas itu, lalu klik **Save**.

- **Tidak ada yang disembunyikan**, jadi tebakan yang salah tidak membuatmu kehilangan item.
- **"Bisa dipakai"** dilihat dari jenis senjatamu, termasuk weapon set kedua, dan jenis armour yang attribute-nya kamu penuhi.
- Filternya tidak berubah sendiri. Buat lagi setelah naik sekitar lima level, atau ganti jenis senjata. Berkas yang lama tidak ditimpa.
- Filter hanya melihat jenis, level, dan rarity. Bagus tidaknya efeknya dicek di Cek item.

## Beli

![Beli](gambar/beli.png)

Pilih slot, target, dan batas belanja. Tombolnya membuka situs trade resmi dengan pencarian yang sudah terisi. Kamu yang memilih dan membeli.

Trade di Path of Exile 2 baru terbuka kalau akunmu punya satu karakter level 25 atau lebih. Sebelum itu pencariannya tetap bisa dibuka, tapi game menolak pembeliannya.

Pencariannya sengaja ketat, supaya yang tampil benar-benar lebih baik. Kalau hasilnya kosong, turunkan **Lebih baik minimal** atau naikkan batas belanjanya. Tanpa batas belanja semua harga ikut tampil, termasuk yang tidak masuk akal.

Kalau senjata yang dicari, aplikasi memilih Physical DPS, Elemental DPS, atau DPS total sesuai skill-mu.

## Tanya Claude

![Tanya Claude](gambar/tanya-claude.png)

Kalau kamu memakai aplikasi Claude di laptop yang sama, kamu bisa bertanya di sana tentang karaktermu. Nyalakan izinnya, lalu ikuti langkah pemasangan di layar.

Yang dibaca Claude ikut terkirim ke Anthropic, seperti isi chat lainnya. Izinnya mati sampai kamu menyalakannya, dan bisa dimatikan kapan saja. Setelah memperbarui aplikasi ini, pasang ulang ekstensinya sekali.

## Impor & ekspor

![Impor & ekspor](gambar/impor-ekspor.png)

Memasukkan dan mengirim build tanpa membuka PoB.

**Impor**

1. Tempel kode PoB atau link, lalu klik **Baca build**. Atau klik **Pilih berkas…** untuk berkas `.xml` dari PoB.
2. Baca ringkasannya: DPS dan life-nya, dan apa saja yang berbeda dari karaktermu. Belum ada yang berubah sampai di sini.
3. Pilih **Perbarui** untuk mengganti isi karakter yang aktif, atau **Buat karakter baru** kalau itu build orang lain. **Batalkan** mengembalikan karaktermu seperti sebelumnya.

Link yang bisa langsung dibaca hanya pobb.in dan poe2db.tw, karena dua situs itu menyediakan alamatnya untuk program. Untuk situs lain, buka halamannya dan salin kode PoB-nya. Kalau build itu punya beberapa passive tree, yang dibaca hanya yang terpilih saat disimpan.

**Kenapa dia lebih sakit?**

![Dari mana bedanya](gambar/bedah-build.png)

Setelah build orang terbaca, klik **Bedah bedanya** di ringkasannya. Biasanya 15 sampai 25 detik. PoB menghitung karaktermu dengan satu bagian dari build itu, lalu bagian berikutnya, dan sebaliknya. Hasilnya daftar dari yang paling berpengaruh, untuk **DPS** atau **Ketahanan**:

- **×10** berarti bagian itu membuatnya sepuluh kali lebih besar. **25% pengaruhnya** adalah porsinya dari pengaruh semua bagian. Kalau di bawah ×1 dan batangnya merah, bagian itu lebih baik punyamu.
- **Kalau hanya ini yang kamu tiru** adalah angkamu kalau hanya bagian itu yang kamu ganti. Kadang malah turun: passive tree orang lain bisa mengandalkan gear yang belum kamu punya.
- **Butuh level …** muncul kalau itemnya belum bisa kamu pakai.
- **Pengaturan di Config PoB** bukan gear. Itu keadaan yang dianggap terjadi, misalnya musuh yang selalu kena shock. Kalau porsinya besar, jangan heran DPS di game lebih rendah.
- Kalau skill utamanya berbeda, weapon dan gem dihitung sebagai satu bagian, karena skill dia tidak jalan dengan weapon-mu.

Situs seperti poe.ninja menyediakan kode PoB dari karakter publik. Salin kodenya di sana, lalu tempel di sini.

**Ekspor**, sesuai yang tercatat di aplikasi

| Pilihan | Gunanya |
|---|---|
| **Salin kode** | Ditempel di PoB, di chat, atau di situs build. Isinya seluruh build, termasuk catatan yang kamu tulis di PoB |
| **Simpan berkas PoB** | Berkas `.xml` untuk dibuka di PoB |
| **Simpan berkas .build** | Untuk build planner di dalam game. Simpan di `Documents\My Games\Path of Exile 2\BuildPlanner` |

Aplikasi tidak pernah menimpa berkas yang sudah ada, jadi build-mu di folder PoB aman.

Impor langsung dari akun belum bisa di sini, karena Grinding Gear Games sedang tidak menerima pendaftaran aplikasi baru. Kalau catatanmu meleset dan mau disamakan dengan akun, impor lewat PoB seperti di [Pertama kali](#pertama-kali).

## Apa arti "nilai"

Nilai adalah perubahan karaktermu dalam persen dibanding sekarang, gabungan dari dua hal:

- **DPS** skill utamamu.
- **Ketahanan**, yaitu rata-rata perubahan max hit untuk physical, fire, cold, lightning, dan chaos.

Dengan fokus Seimbang, keduanya dihitung separuh-separuh. Lebih tahan memakai 75% ketahanan, dan Lebih sakit memakai 75% DPS.

Item dinilai apa adanya: quality tidak dinaikkan, dan rune dari item lama tidak disalin.

## Kalau ada masalah

| Yang terjadi | Yang bisa dilakukan |
|---|---|
| Angkanya beda dari PoB | Lihat **Dihitung melawan**. Kalau bukan "seperti di PoB", perbedaannya wajar |
| Angkanya beda dari game | Bandingkan dengan baris **Di panel Skills game**, bukan dengan DPS besarnya. Kalau tetap beda, cek **Sampai di** dan hadiah quest di Ubah karakter. Kalau masih beda, impor lagi lewat PoB |
| "Hitungan aplikasi berbeda dari yang disimpan PoB" | Buka karaktermu di PoB, lalu klik Save lagi |
| Item tidak dikenali | Mungkin gear dari patch baru. Pakai versi terbaru aplikasi ini, atau pasang PoB versi terbaru: aplikasi memakai yang lebih baru |
| Saran craft tidak muncul untuk itemmu | Impor karaktermu dari akun di PoB, atau salin lagi item di Rak dengan Advanced Mod Descriptions menyala |
| Link build tidak bisa dibuka | Buka linknya di browser, salin kode PoB-nya, lalu tempel kodenya di Impor & ekspor |
| Build ditolak karena passive tree patch lama | Build itu dibuat untuk patch sebelumnya. Cari versinya yang sudah diperbarui |
| "Perubahan terakhir tidak bisa disimpan" | Kosongkan ruang di disk sebelum menutup aplikasi |

Masalahnya tidak ada di daftar ini? Klik **Periksa aplikasi** di kolom karakter, lalu **Salin laporan**, dan tempel isinya di [laporan masalah](https://github.com/sakeeeeeeee/asisten-poe2/issues/new/choose). Laporannya tidak memuat nama karakter atau folder.

Datamu ada di `%APPDATA%\Asisten PoE2`. Menghapus folder itu mengembalikan aplikasi seperti baru.
