# Tahap 10 (Putusan kilat): keputusan

28 Des 2026. Berlaku di atas rencananya. Rancangan disetujui pemilik di chat setelah melihat gambarannya, dan pemicunya ia pilih sendiri: langsung setelah Ctrl+C.

## Aturan GGG

[Dokumen pengembang](https://www.pathofexile.com/developer/docs) Grinding Gear Games (GGG), dibaca 28 Des 2026:

- Membaca layar atau clipboard "may only be performed once per manual key press".
- Informasi boleh dibaca selama pemain tahu datanya dipakai untuk apa.
- Pelanggaran aturan overlay bisa berakibat akun ditutup, juga akun pemakainya.
- Tidak disebut: Ctrl+C, menunggu salinan di latar belakang, dan memeriksa jendela mana yang di depan.

Pemilik diberi tahu bahwa "satu Ctrl+C, satu kali baca" adalah tafsiran kita, bukan jaminan GGG, lalu memilih yang langsung. Kalau GGG menulis aturan yang lebih jelas, bagian ini yang harus dibaca ulang lebih dulu.

## Keputusan

- **"Dari game" diketahui dari dua hal:** jendela di depan berjudul `Path of Exile 2`, dan pemilik clipboard bukan program lain. Kalau Windows tidak tahu pemiliknya, jendela di depan yang menentukan. Dengan begitu, program lain yang mengisi clipboard selama bermain tidak dibaca.
- **Menunggu satu putaran sampai nomornya diam** (50 ms), karena satu salinan bisa mengubah nomor urut clipboard beberapa kali.
- **Item yang sudah dibaca disimpan** sampai ada salinan lain. Membuka jendela aplikasi memakai yang disimpan itu, jadi clipboard tidak dibaca dua kali untuk satu Ctrl+C.
- **Kalau beberapa item disalin cepat, hanya yang terakhir yang dihitung.** Yang sedang dihitung diselesaikan, tapi tidak ditampilkan.
- **Semua alasan tampil, bukan dua seperti di gambarannya.** Alasan yang turun sering ada di urutan ketiga. Dengan dua alasan, item contoh terlihat bagus padahal DPS-nya turun 3,4%.
- **Pengamatnya proses sendiri** (`watch.lua` di `pobhost.exe`), supaya tetap mengamati selama mesin menghitung. Ia hanya mengirim `game` dengan letak jendelanya, atau `other`; judul jendela lain tidak pernah dikirim.
- **Kotaknya jendela tersendiri**, dibuat saat sakelarnya dinyalakan. Windows pernah menolak "selalu di atas" untuk program yang dibuka saat game di depan (Tahap 6), jadi itu diminta lagi setiap kali kotaknya tampil dan setiap kali jendela aplikasi dibuka.
- **Pilihannya disimpan di `jendela.json`**, bukan di `state.json`, karena tentang laptop ini dan bukan tentang karakternya.

## Terbukti

- Dengan pengamat, clipboard, dan kotak yang asli, di atas jendela tiruan yang memenuhi layar dan berjudul sama dengan game: kotaknya muncul 0,13 detik setelah disalin, putusannya setelah 1,8 detik, dan hilang 6,2 detik kemudian. Clipboard dibaca tepat satu kali, dan jendela di depan tetap di depan.
- Kotaknya tetap di atas dan fokusnya tidak berpindah, juga di atas jendela tiruan yang mengunci posisi depan (`LockSetForegroundWindow`), keadaan yang dulu membuat Windows menolak "Jendela selalu di atas".
- Putusan, nilai, dan alasannya sama dengan Cek item.
- Aplikasi hasil paket dicoba dengan cara yang sama, dengan salinan data pemilik: dua salinan berurutan, putusannya setelah 1,6 dan 1,4 detik, clipboard dibaca dua kali. Selama menyala, aplikasi memakai sekitar 100 MB memori lebih banyak.

## Belum terbukti

- ~~Di atas game sungguhan.~~ **Terbukti pada 29 Des 2026** oleh pemilik dengan versi Steam, Windowed Fullscreen 1920 × 1080: kotaknya muncul setelah Ctrl+C, dan isi Rak bertambah satu setelah Ctrl+C kedua. Judul jendela game diambil dari petunjuk [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2), alat lain untuk PoE2.
- Apakah permainan terasa terganggu selama kotaknya tampil.
- Dua layar, dan layar dengan skala yang berbeda.
- Yang dari tahap sebelumnya: passive tree dan berkas `.build` di game, gear, support, dan level gem yang dicatat di aplikasi dibanding impor baru, Ice Strike level 6, dan pembelian pertama di level 25.
