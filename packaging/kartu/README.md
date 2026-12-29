# Gambar untuk Kartu karakter

Aplikasinya hanya membawa hasilnya di `app/ui/assets/kartu`, sekitar 4 MB.

| Berkas | Isi |
|---|---|
| `unduh.mjs` | Mengunduh sepuluh lukisan dari Wikimedia Commons, sekitar 27 MB, dan mencocokkan sidik jarinya. Berjalan pelan, karena situsnya membatasi unduhan beruntun |
| `ikon.py` | Gambar 26 jenis gear, dirender di [Blender](https://www.blender.org) |
| `buat.mjs` | Memotong lukisannya, menyamakan warna kertasnya, dan mengubah gear menjadi warna datar dengan garis tinta |

## Membuat ulang

Butuh Blender 5.3, ffmpeg, dan Node 24. Jalankan dari Git Bash:

```bash
mkdir -p lukisan gear
node packaging/kartu/unduh.mjs lukisan
"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P packaging/kartu/ikon.py -- gear 640 48
node_modules/node/bin/node.exe packaging/kartu/buat.mjs lukisan gear
```

Merender gear-nya butuh sekitar satu menit dengan GTX 1650.

## Menambah lukisan

1. Hanya karya yang di Wikimedia Commons tercatat domain publik atau CC0. Tulis sumbernya di tabel di bawah.
2. Tambahkan ke daftar di `unduh.mjs`, dan bagian yang dipakai ke `PARTS` di `buat.mjs`.
3. Tambahkan ke `ARTS` di `app/ui/card/art.ts`, dengan warna yang mengikuti lukisannya.

## Sumber lukisan

Semuanya cetak kayu Jepang abad ke-19. Pelukisnya sudah meninggal lebih dari 100 tahun: Utagawa Kuniyoshi pada 1861, dan Tsukioka Yoshitoshi pada 1892. "Domain publik" di tabel ini adalah catatan di Wikimedia Commons.

| Nama | Karya | Pelukis | Tahun | Koleksi | Lisensi |
|---|---|---|---|---|---|
| `lu` | [Lu Zhishen, biksu bertato (Kaoshō Rochishin)](https://commons.wikimedia.org/wiki/File:Utagawa_Kuniyoshi_Lu_Zhishen_el_monje_tatuado.jpg) | Utagawa Kuniyoshi | 1843–47 | Museum of Fine Arts, Boston | Domain publik |
| `benkei` | [Benkei di Teluk Daimotsu, dari *One Hundred Aspects of the Moon*](https://commons.wikimedia.org/wiki/File:Yoshitoshi_tsuki.jpg) | Tsukioka Yoshitoshi | 1886 | tidak dicatat | Domain publik |
| `asahina` | [Asahina Yoshihide dengan gada besinya](https://commons.wikimedia.org/wiki/File:Asahina_Yoshihide_%E6%9C%9D%E5%A4%B7%E7%BE%A9%E7%A7%80_%28BM_2008,3037.15314%29.jpg) | Utagawa Kuniyoshi | 1843–44 | British Museum, 2008,3037.15314 | Domain publik |
| `hangaku` | [Hangaku Gozen, dari *Yoshitoshi musha burui*](https://commons.wikimedia.org/wiki/File:Hangakujo_LCCN2002700059.jpg) | Tsukioka Yoshitoshi | 1885 | Library of Congress, 2002700059 | Domain publik |
| `huarong` | [Hua Rong (Shōrikō Kaei) memanah angsa, dari seri Suikoden](https://commons.wikimedia.org/wiki/File:Shoriko_kaei_shooting_a_wild_goose.jpg) | Utagawa Kuniyoshi | 1827–30, menurut lembar yang sama di British Museum (2008,3037.10057) | tidak dicatat | Domain publik |
| `tomoe` | [Tomoe onna, dari *Kokon hime kagami*](https://commons.wikimedia.org/wiki/File:Kokon_hime_kagami_Tomoe_onna_by_Tsukioka_Yoshitoshi.jpg) | Tsukioka Yoshitoshi | 1875–76 | British Museum | Domain publik |
| `komagine` | [Komagine Hachibyōe, dari *Kaidai hyaku sensō*](https://commons.wikimedia.org/wiki/File:Komagine_Hachibyoe,_een_pistool_op_de_beschouwer_richtend_Komagine_Hachibyoe_%28titel_op_object%29_Honderd_krijgers_geselecteerd_door_Yoshitoshi_%28serietitel%29_Kaidai_hyaku_senso_%28serietitel_op_object%29,_RP-P-2002-366.jpg) | Tsukioka Yoshitoshi | 1868 | Rijksmuseum, RP-P-2002-366 | CC0 |
| `kerangka` | [Takiyasha dan kerangka raksasa, lembar tengah](https://commons.wikimedia.org/wiki/File:Takiyasha_the_Witch_and_the_Skeleton_Spectre_2.jpg) | Utagawa Kuniyoshi | 1845–46 | British Museum | Domain publik |
| `takiyasha` | [Takiyasha dan kerangka raksasa, lembar kiri](https://commons.wikimedia.org/wiki/File:Takiyasha_the_Witch_and_the_Skeleton_Spectre_1.jpg) | Utagawa Kuniyoshi | 1845–46 | British Museum, 2008,3037.20106 | Domain publik |
| `gongsun` | [Gongsun Sheng (Nyūunryū Kōsonshō) memanggil naga, dari seri Suikoden](https://commons.wikimedia.org/wiki/File:Nyuunryu_Kosonsho_%E5%85%A5%E9%9B%B2%E9%BE%8D%E5%85%AC%E5%AD%AB%E5%8B%9D_%28Gongsun_Sheng%29_%28BM_2008,3037.10024%29.jpg) | Utagawa Kuniyoshi | 1827–30 | British Museum, 2008,3037.10024 | Domain publik |

Tidak ada gambar dari Path of Exile. Ketentuan Grinding Gear Games melarang memakai atau menyebarkannya tanpa izin tertulis.
