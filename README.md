# Asisten PoE2

Aplikasi Windows yang membantu pemain Path of Exile 2 memilih upgrade. Semua angkanya dihitung oleh mesin [Path of Building (PoB)](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2), bukan tebakan. Bahasanya Indonesia, dan istilah game tetap Inggris.

![Layar Karakterku: langkah berikutnya, kondisi karakter, dan riwayat](docs/gambar/karakterku.png)

Passive tree lengkap, dengan jalur yang dihitung dari stat karaktermu:

![Passive tree dengan jalur rencana yang menyala](docs/gambar/passive-tree.png)

Nama karaktermu sudah terukir selama aplikasi menyiapkan mesinnya:

![Layar loading: passive tree di batu, dengan nama karakter di tengahnya](docs/gambar/loading.jpg)

## Yang bisa dilakukan

| Layar | Gunanya |
|---|---|
| **Karakterku** | Tiga hal yang paling berguna dikerjakan sekarang, apakah karaktermu siap ke Act berikutnya, gear yang dipakai, riwayat perkembangannya, dan **kartu karakter** untuk dipamerkan |
| **Naik level** | Passive tree lengkap dengan tiga arah untuk poin berikutnya, **susunan yang lebih baik** untuk poin yang sudah dipakai, **mesin waktu** yang menunjukkan sampai level berapa gear-mu cukup, dan support gem serta level skill gem yang paling berguna |
| **Ubah karakter** | Mencatat gear, gem, passive, dan hadiah quest dengan tangan, atau mengisi karakter baru dari nol |
| **Catat otomatis** | Level dan Act dicatat sendiri dari log game, kalau kamu menyalakannya. Ada juga pengingat poin passive yang belum dicatat |
| **Cek item** | Tekan Ctrl+C di atas item dalam game, lalu lihat putusannya: PAKAI, TERGANTUNG, LEWATI, atau SIMPAN sampai level tertentu. Dengan **Putusan kilat**, putusannya muncul beberapa detik di atas game |
| **Rak** | Item yang mungkin berguna nanti, dinilai ulang setiap kali karaktermu berubah |
| **Resource** | Paling banyak tiga langkah craft dari currency, essence, dan rune yang kamu punya, dan **filter loot** untuk game yang sesuai karaktermu |
| **Beli** | Membuka situs trade resmi dengan pencarian yang sudah terisi untuk karaktermu |
| **Tanya Claude** | Bertanya di aplikasi Claude dengan data dari aplikasi ini. Boleh dilewati |
| **Impor & ekspor** | Memasukkan build dari kode, link, atau berkas, **membedah kenapa build orang lebih sakit** dari punyamu, dan mengirim karaktermu ke PoB atau ke build planner di game |

Kondisi karaktermu selalu tampil di samping semua layar: DPS, life, resist, dan pukulan terbesar yang masih bisa ditahan.

Panduan lengkapnya ada di [docs/panduan.md](docs/panduan.md).

## Memasang

Butuh Windows 64-bit.

1. Unduh `asisten-poe2.zip` dari [halaman Releases](https://github.com/sakeeeeeeee/asisten-poe2/releases).
2. Klik kanan zip-nya, pilih **Extract All**, lalu buka `Asisten PoE2.exe` di folder hasilnya.
3. Buat karaktermu di layar pertama, atau impor lewat [Path of Building PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest) kalau karaktermu sudah jauh.

PoB tidak wajib dipasang: mesin hitungnya sudah ada di dalam aplikasi. Karakter tidak bisa diambil langsung dari akun, karena Grinding Gear Games [sedang tidak menerima pendaftaran aplikasi baru](https://www.pathofexile.com/developer/docs) (dicek 28 Des 2026).

Aplikasinya belum ditandatangani, jadi Windows bisa menampilkan "Windows protected your PC" saat pertama dibuka. Kalau mau lanjut, klik **More info**, lalu **Run anyway**. Kalau antivirus menahannya, jangan matikan pengamannya: laporkan saja.

**Versi ini pra-rilis.** Hitungannya sudah dicocokkan dengan PoB, Putusan kilat sudah jalan di atas game, filter loot-nya diterima game, dan rencananya muncul di passive tree game. Tapi level yang tercatat sendiri dan urutan di Susun ulang belum terbukti di dalam game sungguhan. Yang masih harus dicoba ada di [docs/uji-di-game.md](docs/uji-di-game.md).

Ada yang tidak jalan? Klik **Periksa aplikasi**, lalu **Salin laporan**, dan tempel isinya di [laporan masalah](https://github.com/sakeeeeeeee/asisten-poe2/issues/new/choose).

## Yang tidak dilakukan

- **Tidak menyentuh game.** Tidak membaca memori, dan tidak mengirim klik atau tombol.
- **Tidak membaca log game**, kecuali kamu menyalakan Catat otomatis. Yang dipakai hanya baris tentang level, area, dan poin; chat di log itu dilewati. Log-nya tidak pernah diubah.
- **Tidak menampilkan apa pun di atas game**, kecuali kamu menyalakan Putusan kilat. Itu jendela biasa milik aplikasi ini, dan bawaannya mati. Batas yang dipakainya ada di [panduan](docs/panduan.md#putusan-kilat).
- **Tidak membaca clipboard diam-diam.** Clipboard dibaca saat kamu membuka jendela aplikasi. Kalau Putusan kilat menyala, juga satu kali untuk setiap Ctrl+C di game. Yang bukan item langsung dibuang.
- **Tidak mengubah file PoB atau build-mu.** Hanya membacanya.
- **Tidak mengarang angka, peluang, atau harga.** Kalau PoB tidak punya datanya, aplikasi mengatakannya.
- **Tidak mengirim datamu ke mana pun.** Internet hanya dipakai saat kamu sendiri menempel link build dari pobb.in atau poe2db.tw, untuk membaca build itu. Tautan lain dibuka di browsermu. Datamu tetap di laptopmu, kecuali kamu mengizinkan aplikasi Claude membacanya.
- **Tidak menyembunyikan item.** Filter loot-nya hanya menonjolkan dan meredupkan.
- **Tidak membeli apa pun.** Kamu sendiri yang membeli.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way. Ini proyek penggemar, dan GGG tidak menjamin alat pihak ketiga mana pun.

## Untuk pengembang

Butuh Windows 64-bit, Node.js 22.18 atau lebih baru, dan PoB PoE2 0.28.1 yang terpasang.

```powershell
npm install
npm run setup
npm start
```

| Perintah | Gunanya |
|---|---|
| `npm test` | Semua tes, dengan mesin PoB asli dan jendela tersembunyi |
| `npm run typecheck` | Memeriksa tipe |
| `npm run package` | Membuat `dist/asisten-poe2.zip` |
| `npm run screenshots` | Memotret ulang gambar di `docs/gambar` dengan karakter contoh |
| `npm run icon` | Membuat ulang ikon dari `packaging/icon.png` |

- [docs/uji-di-game.md](docs/uji-di-game.md): yang masih harus dicoba di game sungguhan
- [docs/arsitektur.md](docs/arsitektur.md): cara kerjanya dan letak setiap bagian
- [packaging/tampilan/](packaging/tampilan/): gambar aplikasi, dan cara merendernya ulang
- [packaging/kartu/](packaging/kartu/): lukisan dan ikon untuk Kartu karakter, dengan sumber dan lisensinya
- [CHANGELOG.md](CHANGELOG.md): perubahan di setiap versi
- [docs/superpowers/](docs/superpowers/): rancangan, rencana, dan keputusan di setiap tahap
- [CLAUDE.md](CLAUDE.md): petunjuk untuk Claude Code di repositori ini

## Lisensi

Kode di repositori ini memakai [lisensi MIT](LICENSE). Path of Building juga MIT. Di repositori ini hanya ada satu berkas darinya, di [engine/vendor/](engine/vendor/) bersama lisensinya. Selebihnya ikut di dalam zip untuk pemain, dengan lisensinya di `resources/app/engine/pob/LICENSE.md`. Lisensi pustaka yang ikut di dalam zip ada di `LICENSES.txt`. Lukisan di Kartu karakter domain publik atau CC0, dan sumbernya dicatat di [packaging/kartu/README.md](packaging/kartu/README.md).
