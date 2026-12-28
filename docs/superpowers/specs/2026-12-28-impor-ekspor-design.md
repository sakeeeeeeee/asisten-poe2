# Impor & ekspor: rancangan

Disetujui pemilik di chat pada 28 Des 2026 ("Ya, buat"). Rencananya di `docs/superpowers/plans/2026-12-28-tahap-8-impor-ekspor.md`.

## Tujuan

Pemilik ingin impor/ekspor seperti di Path of Building (PoB) ada di aplikasi, supaya PoB tidak perlu dibuka untuk itu. Layar ini juga pintu masuk untuk "Rencana build" nanti: build yang diincar masuk lewat kode atau link yang sama.

## Yang dibuat

Satu layar baru, **Impor & ekspor**, di akhir menu (Ctrl+9).

**Impor**
- Satu kotak untuk kode PoB atau link, dan tombol untuk memilih berkas `.xml` atau `.txt`.
- Sebelum ada yang berubah, tampil ringkasan: class, level, DPS, life, dan daftar yang berbeda dari karakter sekarang (level, act, passive, gear, skill, support, hadiah quest).
- Pemain memilih: memperbarui karakter yang aktif, atau membuat karakter baru. Kalau class-nya berbeda, bawaannya karakter baru.
- Memperbarui karakter dicatat sebagai satu langkah yang bisa dibatalkan, sama seperti perubahan lain.
- Formulir yang sama dipakai di Panduan awal, menggantikan "Punya kode build dari PoB?".

**Ekspor**, untuk karakter yang aktif dan sesuai catatan di aplikasi
- Salin kode PoB.
- Simpan berkas PoB (`.xml`).
- Simpan berkas `.build` untuk build planner di dalam game.

## Batas

- **Impor langsung dari akun tidak ada.** Dokumen Grinding Gear Games (GGG), dibaca 28 Des 2026, masih menulis pendaftaran aplikasi baru tidak diproses, dan satu pendaftaran hanya untuk satu produk. Aplikasi tidak memakai client id PoB, dan tidak pernah meminta cookie atau password.
- **Internet hanya dipakai saat pemain menempel link dan menekan tombolnya**, hanya ke situs yang mendokumentasikan alamat bacanya untuk program: pobb.in (`/<id>/raw`) dan poe2db.tw (`/pob/<id>/raw`). Pastebin melarang pembacaan `/raw`, dan maxroll, pob.codes, rentry, serta poe.ninja tidak mendokumentasikannya. Untuk situs lain, aplikasi meminta pemain menyalin kodenya.
- **Tidak ada yang diunggah.** Kode dan berkas hanya pergi kalau pemain sendiri yang mengirimnya.
- **Aplikasi tidak menimpa berkas apa pun.** Kalau namanya sudah ada, pemain diminta memilih nama lain. Build pemain di folder PoB jadi tidak mungkin berubah.
- **Pemain yang memilih tempat menyimpan `.build`.** Dialognya terbuka di folder BuildPlanner kalau ada. GGG melarang aplikasi yang mengutak-atik file game; berkas `.build` sendiri didokumentasikan untuk dibuat oleh alat pihak ketiga.
- Impor berkas `.build` ditunda sampai Rencana build.

## Cara lain yang tidak dipilih

- **Membuka jendela PoB untuk impor/ekspor.** Paling sedikit kerjanya, tapi justru itu yang ingin dihindari pemilik.
- **Impor langsung mengganti karakter tanpa ringkasan**, seperti PoB. Satu kode yang salah tempel lalu menghapus semua catatan.
- **Mengunggah untuk membuat link pendek.** Build jadi publik, dan pobb.in tidak mendokumentasikan unggahan.
