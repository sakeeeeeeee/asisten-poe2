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
| **Karakterku** | Tiga hal yang paling berguna dikerjakan sekarang, apakah karaktermu siap ke Act berikutnya, gear yang dipakai, dan riwayat perkembangannya |
| **Naik level** | Passive tree lengkap dengan tiga arah untuk poin berikutnya, dan support gem serta level skill gem yang paling berguna |
| **Ubah karakter** | Mencatat gear, gem, passive, dan hadiah quest dengan tangan, atau mengisi karakter baru dari nol |
| **Catat otomatis** | Level dan Act dicatat sendiri dari log game, kalau kamu menyalakannya. Ada juga pengingat poin passive yang belum dicatat |
| **Cek item** | Tekan Ctrl+C di atas item dalam game, lalu lihat putusannya: PAKAI, TERGANTUNG, LEWATI, atau SIMPAN sampai level tertentu. Dengan **Putusan kilat**, putusannya muncul beberapa detik di atas game |
| **Rak** | Item yang mungkin berguna nanti, dinilai ulang setiap kali karaktermu berubah |
| **Resource** | Paling banyak tiga langkah craft dari currency, essence, dan rune yang kamu punya, dan **filter loot** untuk game yang sesuai karaktermu |
| **Beli** | Membuka situs trade resmi dengan pencarian yang sudah terisi untuk karaktermu |
| **Tanya Claude** | Bertanya di aplikasi Claude dengan data dari aplikasi ini. Boleh dilewati |
| **Impor & ekspor** | Memasukkan build dari kode, link, atau berkas, dan mengirim karaktermu ke PoB atau ke build planner di game |

Kondisi karaktermu selalu tampil di samping semua layar: DPS, life, resist, dan pukulan terbesar yang masih bisa ditahan.

Panduan lengkapnya ada di [docs/panduan.md](docs/panduan.md).

## Memasang

1. Ekstrak `asisten-poe2.zip`, lalu buka `Asisten PoE2.exe`. Zip-nya dibuat dari kode ini dengan `npm run package`.
2. Buat karaktermu di layar pertama, atau impor lewat [Path of Building PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest) kalau karaktermu sudah jauh.

PoB tidak wajib dipasang: mesin hitungnya sudah ada di dalam aplikasi. Karakter tidak bisa diambil langsung dari akun, karena Grinding Gear Games [sedang tidak menerima pendaftaran aplikasi baru](https://www.pathofexile.com/developer/docs) (dicek 28 Des 2026).

Aplikasinya belum ditandatangani, jadi Windows bisa menampilkan peringatan saat pertama dibuka.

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
- [CHANGELOG.md](CHANGELOG.md): perubahan di setiap versi
- [docs/superpowers/](docs/superpowers/): rancangan, rencana, dan keputusan di setiap tahap
- [CLAUDE.md](CLAUDE.md): petunjuk untuk Claude Code di repositori ini

## Lisensi

Pemilik belum memilih lisensi untuk kode di repositori ini. Path of Building memakai lisensi MIT. Kodenya tidak ada di repositori ini, tapi ikut di dalam zip untuk pemain bersama lisensinya, di `resources/app/engine/pob/LICENSE.md`. Lisensi pustaka yang ikut di dalam zip ada di `LICENSES.txt`.
