# Panduan pemakaian

Gambar di halaman ini memakai karakter contoh, bukan karakter sungguhan.

- [Pertama kali](#pertama-kali)
- [Karakterku](#karakterku)
- [Naik level](#naik-level)
- [Cek item](#cek-item)
- [Rak](#rak)
- [Resource](#resource)
- [Beli](#beli)
- [Tanya Claude](#tanya-claude)
- [Apa arti "nilai"](#apa-arti-nilai)
- [Kalau ada masalah](#kalau-ada-masalah)

## Pertama kali

![Panduan awal](gambar/panduan-awal.png)

Aplikasi ini membaca karaktermu dari Path of Building (PoB). Langkahnya hanya sekali:

1. Pasang PoB PoE2 dari halaman resminya.
2. Di PoB, impor karaktermu, lalu klik **Save**.
3. Pilih karakter itu di aplikasi.
4. Pilih skill yang paling sering kamu pakai. Semua item dinilai untuk skill ini.

**Setelah naik level atau ganti gear**, impor lagi karaktermu di PoB lalu klik **Save**. Aplikasi memperbarui datanya sendiri.

## Karakterku

![Karakterku](gambar/karakterku.png)

- **Berikutnya** berisi paling banyak tiga hal yang bisa kamu lakukan sekarang, dari yang paling menaikkan nilai. Klik salah satu untuk membuka layarnya.
- **Dihitung melawan** menentukan musuhnya. Bawaan PoB adalah Pinnacle boss level 82, yang terlalu kuat untuk karakter di campaign: penetration dan accuracy terlihat terlalu bagus, dan physical damage terlalu jelek. Pilih **monster biasa** kalau kamu masih naik level. DPS-nya lalu berbeda dari jendela PoB, dan itu wajar. Kalau musuhnya 20 level atau lebih di atasmu, aplikasi bertanya dulu, dan sarannya baru muncul setelah kamu memilih.
- **Max hit** adalah pukulan terbesar yang masih bisa kamu tahan. Yang ditandai "paling lemah" adalah jenis damage yang paling berbahaya untukmu.
- **Riwayat** menyebut apa yang berubah di setiap versi. Grafiknya muncul setelah ada tiga versi dengan skill dan musuh yang sama.

## Naik level

![Naik level](gambar/naik-level.png)

- **Passive berikutnya** mencoba semua notable yang jaraknya sampai 5 poin, lalu mengurutkannya menurut nilai per poin.
- **Kalau cuma punya 1 poin** menunjukkan satu passive terbaik di sebelahmu.
- **Poin yang bisa dipindah** adalah passive yang sudah kamu ambil, tapi hampir tidak mengubah DPS dan ketahananmu.
- **Level skill gem** menunjukkan skill gem utamamu bisa naik ke level berapa sekarang, dan Uncut Skill Gem level berapa yang kamu butuhkan. Skill dari item atau senjata tidak punya gem, jadi tidak tampil.
- **Support gem** dihitung untuk skill utama. Atur **Tier paling tinggi** sesuai Uncut Support Gem yang kamu punya.

Yang perlu diingat:

- Ini satu langkah terbaik dari posisimu sekarang, bukan rencana pohon passive. Untuk rencana lengkap, pakai PoB.
- Keystone dan Ascendancy tidak disarankan, karena sering mengubah cara main.
- Efek seperti Movement Speed, mana, stun, dan area tidak masuk nilai.
- Support yang tertulis "tidak terlihat di hitungan" belum tentu tidak berguna. PoB hanya tidak menghitung efeknya, jadi aplikasi tidak menyarankan melepasnya. Baca gunanya, lalu putuskan sendiri.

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

- **Fokus** mengatur bobot DPS dan ketahanan.
- **Jewel** dinilai di soket passive tree yang sudah kamu ambil.
- **Flask** dinilai dari jumlah yang dipulihkan, kecepatannya, dan berapa kali bisa dipakai. Nilainya tentang flask itu sendiri, bukan karaktermu.
- **Charm** hanya dibandingkan dengan charm sejenis.

Nyalakan **Advanced Mod Descriptions** di pengaturan game. Dengan itu aplikasi tahu mana yang prefix dan suffix, jadi item di Rak bisa mendapat saran craft.

Centang **Jendela selalu di atas** kalau kamu ingin melihat aplikasi ini di samping game dalam mode windowed.

## Rak

![Rak](gambar/rak.png)

Simpan item yang lumayan dari hasil Cek item. Semuanya dinilai ulang setiap kali karaktermu berubah. **Boleh dibuang** hanya tanda: kamu yang menghapusnya.

## Resource

![Resource](gambar/resource.png)

Tulis currency, essence, dan rune yang kamu punya. Aplikasi menyarankan paling banyak tiga langkah, dengan hasil, biaya, risiko, dan kapan berhenti. Yang hasilnya pasti didahulukan.

Peluang tiap stat tidak ditampilkan, karena game tidak membukanya. Setelah mengerjakan satu langkah, klik **Sudah kulakukan**, lalu perbarui karaktermu di PoB.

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
| "Hitungan aplikasi berbeda dari yang disimpan PoB" | Buka karaktermu di PoB, lalu klik Save lagi |
| Item tidak dikenali | Mungkin gear dari patch baru. Perbarui PoB dulu |
| Saran craft tidak muncul untuk itemmu | Impor karaktermu dari akun di PoB, atau salin lagi item di Rak dengan Advanced Mod Descriptions menyala |
| "Perubahan terakhir tidak bisa disimpan" | Kosongkan ruang di disk sebelum menutup aplikasi |

Datamu ada di `%APPDATA%\Asisten PoE2`. Menghapus folder itu mengembalikan aplikasi seperti baru.
