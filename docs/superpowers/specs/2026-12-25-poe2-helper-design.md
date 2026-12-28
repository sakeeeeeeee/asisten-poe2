# Rancangan: Asisten Karakter PoE2

Tanda **[Kamu]** berarti keputusan pemain. Tanda **[Usulan]** berarti keputusan penulis yang masih boleh diubah.

## 1. Tujuan dan alasan

Pemain sering punya banyak resource di Path of Exile 2, tapi tidak tahu harus dipakai untuk apa. Ia pernah bertanya ke AI. Awalnya membantu, tapi makin lama jawabannya makin ngaco karena detail karakter hilang dari chat dan AI menebak isi game.

Aplikasi ini menyimpan data karakternya secara permanen dan memberi saran upgrade yang angkanya berasal dari hitungan.

Pemain mendapat semua gear dari grinding dan belum pernah membeli item. Ia terbuka untuk membeli suatu saat nanti. **[Kamu]**

## 2. Yang harus dan tidak boleh terjadi

**Berhasil kalau:**

- Setelah dapat item bagus, pemain tahu dalam beberapa detik apakah item itu layak dipakai, dan alasannya.
- Dengan resource yang ada, pemain mendapat maksimal tiga langkah berikutnya yang jelas.
- Setiap angka bisa ditelusuri ke data karakter atau hitungan Path of Building (PoB).
- Data karakter tetap ada saat aplikasi dibuka lagi minggu depan.

**Tidak dikerjakan:** build planner lengkap (PoB sudah melakukannya), farming otomatis, overlay di dalam game (sejak Tahap 10 ada satu kotak putusan yang bisa dinyalakan, lihat `2026-12-28-putusan-kilat-design.md`), versi HP, versi konsol, multi-pengguna.

**Gagal kalau, meski secara teknis jalan:**

- aplikasi mengarang angka, peluang, atau harga;
- aplikasi menampilkan puluhan stat tanpa kesimpulan;
- aplikasi menyentuh game (membaca memori, mengirim klik atau tombol), karena bisa membahayakan akun.

## 3. Batasan yang sudah diperiksa

Diperiksa dengan membaca kode dan data PoB PoE2 v0.28.1 (24 Des 2026). Hitungannya belum dijalankan.

- Pemain main di laptop Windows dengan bahasa game Inggris. **[Kamu]**
- PoB belum terpasang, dan pemain baru mengenalnya. **[Kamu]** Jadi aplikasi tidak boleh menganggap pemain paham PoB.
- PoB sudah bisa login ke akun game dan mengimpor karakter sendiri. Build disimpan sebagai file XML di folder `Path of Building (PoE2)/Builds/` di dalam folder pengguna, dan lokasinya bisa diubah di `Settings.xml`. Pada versi portable, folder itu ada di samping programnya, jadi aplikasi harus mencari di kedua tempat. Jadi aplikasi cukup membaca file itu dan tidak perlu login.
- PoB punya `HeadlessWrapper.lua` untuk berjalan tanpa layar, tetapi file itu tidak ikut di versi instalasi. Aplikasi harus membawa versinya sendiri, termasuk `_SimpleGraphic.def.lua` dan pembuka kompresi untuk kode build, karena bawaannya kosong. Kode PoB memakai sintaks di luar Lua standar, jadi versi LuaJIT yang cocok harus dibuktikan di tahap 0. Proyek komunitas `pob-mcp` sudah memakai cara ini.
- PoB punya pembaca teks item (`ItemClass:ParseRaw`) dan penghitung perubahan stat (`calcs.getMiscCalculator`).
- Sekitar 87% baris efek passive tree dan 75% baris efek ascendancy terbaca penuh. Sisanya terbaca sebagian atau tidak sama sekali.
- PoB punya daftar stat yang bisa muncul di tiap jenis item, dengan rentang angka dan syarat level. **Bobot kemunculannya hanya 0 atau 1, jadi peluang tidak diketahui.**
- PoB punya data stat dari essence dan rune per jenis item. Rune memberi angka tetap. Essence memberi jenis stat yang pasti, tapi angkanya berupa rentang.
- PoB tidak punya data resource atau stash pemain.
- PoB berlisensi MIT, jadi file-nya boleh disalin selama lisensinya disertakan.
- GGG tidak menjamin tool pihak ketiga mana pun diizinkan.

## 4. Pendekatan

| Cara | Kelebihan dan kekurangan |
|---|---|
| A. Halaman web pribadi | Bisa dibuka di HP dan paling cepat jadi, tapi tidak bisa menghitung ulang damage |
| B. Claude + PoB tanpa aplikasi | Hampir tidak ada yang dibuat, tapi tidak ada tampilan karakter dan resource, dan tetap berupa chat panjang |
| **C. Aplikasi laptop dengan mesin PoB** | Paling lengkap dan hitungannya akurat, tapi paling lama dibuat dan perlu dijaga saat ada patch |

**Dipilih: C. [Kamu]** Penulis sempat menyarankan A.

Peran AI: **aplikasi lengkap tanpa AI, dengan Claude sebagai teman tanya. [Kamu]** Pilihan lain adalah tanpa AI sama sekali, atau chat di dalam aplikasi yang butuh API key berbayar.

## 5. Cara kerja

### 5.0 Pertama kali dibuka

Aplikasi memandu langkah demi langkah: pasang PoB dari halaman resminya, login dan impor karakter di PoB, simpan, pilih karakter di aplikasi, lalu konfirmasi skill utama. Setelah itu, pemain hanya membuka PoB saat ingin memperbarui karakter.

### 5.1 Karakterku

- Pemain mengimpor karakter di PoB dan menyimpannya. Aplikasi menampilkan daftar build tersimpan, pemain memilih satu, dan aplikasi memuat ulang saat file berubah. **[Usulan]** Ini menggantikan rencana awal menempel kode, karena lebih praktis. Tempel kode tetap ada sebagai cadangan.
- Aplikasi hanya membaca file PoB dan tidak pernah mengubahnya.
- Yang tampil: life, energy shield, resist dibanding batasnya, max hit, DPS, dan gear per slot. Selalu tampil juga "data per tanggal ..." dan "DPS dihitung untuk skill ...".
- Skill utama dan kondisi musuh mengikuti pengaturan di file PoB. Skill utama bisa diganti di aplikasi tanpa mengubah file. Setelah impor pertama, pemain wajib mengonfirmasi skill utamanya, karena tebakan PoB bisa salah. Kalau pemain menandai beberapa skill di PoB, aplikasi memakai Full DPS. Kalau skill tidak punya angka DPS, DPS tidak ikut dinilai dan aplikasi mengatakannya. **[Usulan]**
- Setiap versi baru disimpan sebagai riwayat, supaya pemain bisa melihat perkembangannya.
- Resource diisi manual: Exalted, Divine, Chaos, Regal, Alchemy, Vaal, Annulment, lalu essence dan rune yang dipilih pemain dari daftar. Boleh kosong.
- Boleh menyimpan beberapa karakter, dengan satu yang aktif. Resource disimpan per league.

### 5.2 Cek item

1. Pemain menekan Ctrl+C di atas item dalam game, lalu membuka aplikasi. Kalau clipboard berisi teks item, kotak terisi otomatis. Clipboard hanya dibaca saat jendela aplikasi aktif.
2. Aplikasi menghitung karakter dengan item itu di setiap slot yang cocok, misalnya kedua ring, lalu menampilkan slot terbaik.
3. Hasilnya **PAKAI**, **TERGANTUNG**, atau **LEWATI**, dengan maksimal tiga alasan dan rincian yang bisa dibuka.

Aturan keputusan, berurutan **[Usulan]**:

1. Syarat level atau atribut tidak terpenuhi, atau skill yang dipakai jadi tidak bisa digunakan → LEWATI, dengan alasannya. Kalau hanya level yang kurang → "SIMPAN sampai level X".
2. Resist elemental yang tadinya mencapai batas jadi turun di bawahnya → paling tinggi TERGANTUNG.
3. Selain itu, nilai gabungan dari ketahanan dan DPS dihitung sesuai fokus pemain: Seimbang (bawaan, 50:50), Lebih tahan (75:25), atau Lebih sakit (25:75). Ketahanan adalah rata-rata perubahan persen max hit untuk physical, fire, cold, lightning, dan chaos.
4. Nilai naik minimal 3% → PAKAI. Turun lebih dari 3% → LEWATI. Di antaranya → TERGANTUNG.

Item dinilai apa adanya: quality tidak dinaikkan dan rune dari item lama tidak disalin, walaupun PoB melakukannya secara bawaan. Kalau item kalah hanya karena belum diberi rune atau quality, hasilnya TERGANTUNG dengan catatan apa yang perlu ditambahkan. **[Usulan]**

Semua batas angka disimpan di satu file pengaturan. Item dengan efek yang tidak terbaca ditandai **"belum dihitung: ..."**, dan hasilnya paling tinggi TERGANTUNG kalau efek itu ada di item baru atau item lama.

Tahap ini mencakup senjata, off-hand, armour, ring, amulet, dan belt. Jewel, flask, dan charm menyusul.

### 5.3 Rak calon item

- Item yang lumayan tapi belum lebih bagus bisa disimpan ke rak lewat satu tombol di hasil Cek item. **[Kamu]**
- Rak menampilkan slot, stat utama, dan selisihnya dengan gear sekarang. Selisih dihitung ulang setiap kali karakter berubah.
- Item yang sudah tidak layak ditandai "boleh dibuang", tapi hanya pemain yang bisa menghapusnya.
- Setelah meng-craft item, pemain menempelkan versi barunya untuk mengganti yang lama. **[Usulan]**

### 5.4 Pakai resource

Aplikasi mencari langkah terbaik untuk gear yang dipakai dan item di rak, lalu menampilkan maksimal tiga. Urutannya:

1. **Hasil bisa diperkirakan:** rune dihitung persis. Essence ditampilkan sebagai rentang terendah sampai tertinggi.
2. **Hasil acak:** menambah stat di tempat kosong. Aplikasi menampilkan stat berguna yang *mungkin* muncul dan efeknya, dengan catatan "peluang tidak diketahui".
3. **Ganti item:** kalau item terlalu lemah untuk di-craft, aplikasi menyebutkan item dasar dan stat yang perlu dicari saat grinding.

Setiap saran memuat: kondisi sekarang, langkah, biaya dari resource yang ada, hasil yang dihitung, risiko, dan **kapan berhenti** (target tercapai atau batas biaya habis). Batas biaya bawaan adalah 25% dari jumlah currency terkait dan bisa diubah. Langkah yang bisa merusak item hanya disarankan untuk item di rak, dengan peringatan. Untuk gear yang sedang dipakai, langkah itu hanya muncul kalau pemain memintanya.

PoB tidak menjelaskan cara kerja tiap currency. Aturan itu ditulis dalam satu file kecil. Setiap aturan mencantumkan sumber, tanggal cek, dan versi patch. Kalau aturan belum dicek untuk patch terbaru, saran tetap muncul dengan label "aturan dari patch X, cek dulu di game", dan langkah yang bisa merusak item disembunyikan. Pemain memilih versi patch di aplikasi. File aturan diperbarui dengan meminta Claude mengecek ulang sumbernya, lalu file barunya dimasukkan ke aplikasi. **[Usulan]**

### 5.5 Beli (pilihan tambahan)

- Muncul sebagai alternatif kalau craft tidak bisa memperbaiki slot terlemah.
- Aplikasi menyusun daftar kebutuhan: slot, stat minimal, dan syarat level. Setelah itu aplikasi membuka situs trade resmi dengan pencarian yang sudah terisi. Pembelian tetap dilakukan pemain sendiri.
- Aplikasi menyarankan batas belanja dari resource pemain, dan menyebutnya batas belanja, bukan harga pasar.
- Ada panduan singkat untuk pembelian pertama, karena pemain belum pernah mencobanya.

### 5.6 Tanya Claude

- Aplikasi menyediakan penghubung lokal (server MCP) untuk aplikasi Claude di laptop yang sama. Isinya hanya bisa dibaca: karakter, rak, resource, riwayat, cek item, saran, dan pencarian data item atau stat.
- Setiap jawaban alat menyertakan versi data dan daftar efek yang belum dihitung.
- Petunjuk untuk Claude: angka hanya boleh berasal dari alat ini, dan kalau tidak ada, bilang "tidak ada datanya". Pengetahuan umum harus ditandai sebagai belum dicek.
- Ini memperkecil risiko halusinasi, tapi tidak menghilangkannya. Aplikasi tetap berguna tanpa Claude.

### 5.7 Naik level (ditambahkan di Tahap 5)

- Aplikasi menunjukkan notable, support gem, dan level skill gem utama yang paling menaikkan nilai dari posisi karakter sekarang. Ini satu langkah, bukan build planner.
- Kondisi musuh di 5.1 bisa diganti pemain, karena bawaan PoB terlalu kuat untuk karakter level rendah.
- Keputusan ini diambil penulis dengan kuasa dari pemilik, dan belum ditinjau. Lihat [catatan Tahap 5](../notes/2026-12-26-tahap-5-keputusan.md).

## 6. Tahan terhadap patch

- Sejak tahap 6 aplikasi membawa mesin PoB sendiri. PoB yang terpasang dipakai kalau versinya lebih baru, jadi memperbarui PoB tetap ikut memperbarui hitungan.
- Saat versi PoB berubah, aplikasi menguji satu build contoh dulu. Kalau gagal, aplikasi memakai salinan PoB terakhir yang berfungsi dan memberi tahu pemain bahwa datanya mungkin lama.
- Tanpa PoB terpasang, karakter dibuat dan diubah di aplikasi (tahap 6). Untuk impor dari akun, aplikasi menampilkan cara memasang PoB dari halaman resmi.

## 7. Urutan pembuatan

Setiap tahap harus bisa dipakai sendiri.

0. **Pembuktian mesin.** Jalankan PoB tanpa layar, muat build, ganti satu item, dan cocokkan hasilnya dengan tampilan PoB. Dibuat dan diuji di Linux dulu, lalu pemain menjalankan tes kecil di laptopnya dan mengirimkan hasilnya. Kalau gagal, berhenti dan tinjau ulang pendekatan sebelum membuat tampilan.
1. Panduan awal, Karakterku, Cek item, dan Rak.
2. Pakai resource.
3. Tanya Claude.
4. Beli.

## 8. Teknologi [Usulan]

- Aplikasi Windows dengan Electron dan TypeScript, dalam bentuk zip yang tinggal dibuka.
- Mesin PoB berjalan sebagai proses LuaJIT terpisah dan berkomunikasi lewat JSON. Kalau macet, prosesnya dimulai ulang tanpa menutup aplikasi.
- Data disimpan lokal di laptop. Tidak ada server, akun, atau password yang diminta.
- Bahasa antarmuka Indonesia, dengan istilah game tetap dalam bahasa Inggris.

## 9. Cara memastikan hasilnya benar

- Hasil cek item dicocokkan dengan tampilan PoB pada minimal lima build dari class berbeda dan karakter pemain sendiri. Selisih yang diterima hanya pembulatan, dengan pilihan PoB untuk menaikkan quality dan menyalin rune dimatikan.
- Ada tes untuk setiap aturan keputusan, item yang tidak terbaca, file PoB rusak, PoB tidak ditemukan, dan resource kosong.
- Target waktu cek item di bawah 3 detik.

## 10. Diserahkan ke pembuat

Struktur kode, format penyimpanan, pustaka tampilan, dan detail proses LuaJIT. Tampilan akhir ditunjukkan sebagai mockup ke pemain sebelum layar dibuat.
