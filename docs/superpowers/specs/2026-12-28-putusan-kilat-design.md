# Putusan kilat: rancangan

Disetujui pemilik di chat pada 28 Des 2026, setelah melihat gambarannya. Pemicunya ia pilih sendiri: "ctrl+C". Rencananya di `docs/superpowers/plans/2026-12-28-tahap-10-putusan-kilat.md`.

## Tujuan

Sekarang pemain harus pindah jendela untuk melihat putusan setiap item. Dengan Putusan kilat, ia menekan Ctrl+C di game dan putusannya muncul sebentar di atas game.

## Yang dibuat

- **Kotak putusan** selebar 372 px: putusan, nilai, nama item, slot dan yang diganti, dan alasannya (paling banyak tiga, sama seperti di Cek item). Kalau ada catatan, misalnya efek yang belum dihitung, kotaknya menunjuk ke Cek item.
- Kotaknya menulis "Menghitung…" dulu, lalu putusannya. Hilang sendiri 6 detik setelah putusannya muncul. Salinan berikutnya menggantikannya.
- **Sakelar di Cek item**, bawaannya mati, dengan penjelasan apa yang dibaca. Letaknya bisa dipilih: tengah atas, kiri atas, kanan atas, atau tengah bawah, dengan tombol untuk melihat letaknya.
- Item yang terakhir disalin menunggu di Cek item saat jendela aplikasi dibuka. Sejak 0.17.0, Ctrl+C kedua di item yang sama menyimpannya ke Rak selama kotaknya menawarkannya.

## Aturan GGG

[Dokumennya](https://www.pathofexile.com/developer/docs), dibaca 28 Des 2026, membolehkan clipboard dibaca hanya sekali per tombol yang ditekan pemain, dan selama pemain tahu datanya dipakai untuk apa. Melanggar aturan itu bisa berakibat akun ditutup. Halamannya tidak menyebut Ctrl+C, dan tidak membahas program yang menunggu salinan. Jadi "satu Ctrl+C, satu kali baca" adalah tafsiran kita. Pemilik memilihnya setelah diberi tahu soal ini.

Karena itu:

- **Clipboard dibaca tepat sekali untuk setiap Ctrl+C di game.** Item yang sudah dibaca disimpan aplikasi, jadi membuka jendelanya sesudah itu tidak membaca lagi.
- **Hanya salinan dari game.** Jendela Path of Exile 2 sedang di depan, dan yang mengisi clipboard bukan program lain. Itu diketahui dari Windows tanpa membuka clipboard. Salinan di program lain tidak dibaca.
- **Tidak ada yang dikirim ke game**, tidak ada tombol yang dipantau, dan prosesnya tidak disentuh.
- **Pemain yang menyalakannya**, setelah membaca apa yang dibaca aplikasi.

## Batas

- Kotaknya tidak merebut fokus, dan klik mouse menembusnya.
- Tidak tampil di mode Fullscreen eksklusif. Yang didukung Windowed dan Windowed Fullscreen.
- Aplikasinya harus terbuka, boleh diminimalkan.
- Teks yang bukan item diabaikan tanpa kotak.
- Kalau pengamatnya berhenti, Cek item mengatakannya.

## Cara lain yang tidak dipilih

- **Tombol sendiri** (Ctrl+C, lalu misalnya F8). Paling jelas sesuai aturan, tapi satu tombol lebih banyak untuk setiap item. Pemilik memilih langsung.
- **Aplikasi yang menekan Ctrl+C sendiri** saat pemain menekan satu tombol, seperti beberapa alat lain. Itu mengirim tombol ke game, dan aplikasi ini tidak melakukannya.
- **Memantau keyboard** untuk tahu kapan Ctrl+C ditekan. Tidak perlu, dan antivirus wajar mencurigainya.
- **Modul native untuk Electron.** `pobhost.exe` yang sudah ada bisa bertanya ke Windows lewat LuaJIT.
