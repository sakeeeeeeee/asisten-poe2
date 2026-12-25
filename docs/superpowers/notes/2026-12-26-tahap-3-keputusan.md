# Tahap 3: keputusan dan sisa pekerjaan

Catatan ini berlaku di atas [rencana Tahap 3](../plans/2026-12-26-tahap-3-tanya-claude.md) kalau keduanya berbeda.

## Keputusan yang mengubah rencana

- **Angka dikirim sebagai teks yang sama dengan layar** ("+4,1%", "434"), bukan angka mentah. Claude tinggal mengulangnya.
- **Hasil pencarian juga menyebut** jenis item tempat stat bisa muncul, jumlah per jenis data, dan apakah satu item hanya punya sebagian barisnya. Tanpa itu Claude bisa mengira Mageblood punya semua Legacy sekaligus.
- **Efek "Bonded" pada rune ditandai sendiri**, karena PoB hanya menghitungnya untuk karakter tertentu.
- **Jawaban menunggu paling lama 10 detik** kalau karakter sedang dibaca, supaya tidak langsung kedaluwarsa.
- **Rak dikirim dari yang nilainya terbaik.**
- **Ekstensi berisi tiga file**, termasuk `LICENSES.txt`, dan programnya tidak dipadatkan supaya bisa diperiksa siapa pun.

## Ditemukan dan diperbaiki

- Riwayat di layar sempat kosong sesaat setiap kali versi baru karakter dibaca.
- Mengisi dua resource dengan cepat bisa menghilangkan yang pertama, karena layar mengirim seluruh daftar tiap kali. Sekarang tiap angka disimpan sendiri (`setCount`). Cacat ini sudah ada sejak Tahap 1.

## Terbukti

- Klien MCP resmi memakai keenam alat lewat berkas `.mcpb` hasil ekstrak, dengan protokol 2024-11-05 sampai 2025-11-25. `mcpb validate` menerima manifesnya.
- Angka di jawaban sama dengan Karakterku, Cek item, Rak, dan Resource, dites dengan mesin asli. Jawaban untuk build Monk pemilik juga dibaca satu per satu dari salinan datanya.
- `cek_item` tidak menyimpan apa pun. Mematikan izin langsung memutus dan menghapus kuncinya.
- Jawaban tidak memuat lokasi file, nama pengguna, atau karakter yang tidak aktif.
- Proses di dalam aplikasi Claude bisa membaca kunci dan terhubung ke program di luarnya (dicoba sebelum rencana ditulis).

- **Pemasangan di aplikasi Claude yang asli (26 Des 2026, versi 20.3155.1).** Pemilik menyeret berkasnya ke halaman Extensions. Tidak ada peringatan, dan Claude tidak meminta izin saat memakai alatnya. Ekstensinya berjalan dengan Node.js bawaan Claude.
- **Sepuluh pertanyaan uji: tidak ada angka karangan.** Ditempel sekaligus dalam satu chat baru. Setiap angka di sembilan jawaban sama dengan data aplikasi, termasuk rincian Ruby Ring contoh di kedua slot. Peluang dan DPS level 90 dijawab "tidak ada datanya".
- **Satu jawaban tidak seperti yang diminta rencana.** Untuk harga Mageblood, Claude mencari di web dan menyebut sumbernya, bukan menjawab "tidak ada datanya". Harganya bukan karangan: poe.ninja menunjukkan 440 Divine saat dicek, Claude menulis 439. Angka 394 Divine untuk 23 Desember tidak bisa dipastikan dari halaman yang ia sebut.

## Belum terbukti

- Pertanyaan yang diajukan satu per satu, chat yang panjang, dan model Claude yang lain. Yang dicoba satu kali, dengan sepuluh pertanyaan sekaligus.
- Apakah aplikasi Claude meneruskan petunjuk server. Karena itu aturannya diulang di tiap alat dan tiap jawaban. Log Claude tidak mencatat pemanggilan alat.

## Dibiarkan

- Setelah memperbarui aplikasi, ekstensi di Claude tidak ikut diperbarui. Kalau keduanya tidak cocok lagi (`PIPE_VERSION` naik), Claude menyuruh memasang ulang. Perubahan yang masih cocok, misalnya keterangan alat, baru terlihat setelah dipasang ulang.
- Asisten PoE2 harus terbuka saat bertanya.
- Aturan untuk harga dari web belum ditulis di petunjuk. Itu diputuskan di Tahap 4 (Beli).
- Riwayat mencatat nama gear, bukan rune dan efeknya. Jadi Claude tahu DPS naik dari 52 ke 54, tapi tidak tahu bahwa sebabnya rune.
- Tab Code dan Cowork, HP, dan claude.ai di browser.
