# Gambar aplikasi

Batu, emas, dan lilinnya dirender di [Blender](https://www.blender.org) dari skrip di folder ini. Aplikasinya hanya membawa hasilnya, sekitar 740 KB, jadi pemain tidak butuh Blender.

| Berkas | Isi |
|---|---|
| `pohon.py` | Piringan passive tree di layar loading. Hasilnya empat gambar dari tempat yang sama: gelap, terang, lilin redup, dan peta kapan tiap titik menyala |
| `bahan.py` | Label, tombol, dan logo |
| `dasar.py` | Yang dipakai keduanya: tekstur, lampu, lantai batu, dan pengaturan render |
| `huruf-a.png` | Bentuk huruf di logo, dari Alegreya SC |
| `ambil-bahan.mjs` | Mengunduh teksturnya, sekitar 17 MB, dan mencocokkan checksum-nya |
| `buat.sh` | Semuanya sekaligus: mengunduh, merender, memberi pendar, lalu menyimpan ke `app/ui/assets` dan `packaging/icon.png` |

Nama karakter tidak ada di gambarnya. `app/ui/tree.ts` yang mengukir dan menyalakannya, supaya bisa nama apa pun. Kalau kameranya diubah, salin empat angka `SUDUT` yang ditulis `pohon.py` ke `NAME_PLACE` di sana.

## Membuat ulang

Butuh Blender 5.3, ffmpeg, dan Node. Jalankan dari Git Bash:

```bash
bash packaging/tampilan/buat.sh coba 0.25   # seperempat ukuran, ke folder coba
bash packaging/tampilan/buat.sh             # ukuran penuh, menimpa gambar aplikasi
npm run icon                                # ikon Windows dari packaging/icon.png
```

Kalau Blender-nya ada di tempat lain, tulis lokasinya di variabel `BLENDER`. Percobaan kecil butuh sekitar satu menit dengan GTX 1650.

## Lisensi

Teksturnya CC0 dari [Poly Haven](https://polyhaven.com): [monastery_stone_floor](https://polyhaven.com/a/monastery_stone_floor) dan [small_empty_room_3](https://polyhaven.com/a/small_empty_room_3). Tidak ada gambar dari Path of Exile.
