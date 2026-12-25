# Tahap 1: keputusan dan sisa pekerjaan

Catatan ini berlaku di atas [rencana Tahap 1](../plans/2026-12-25-tahap-1-aplikasi.md) kalau keduanya berbeda.

## Keputusan yang mengubah rencana

- **Mesin selalu jalan dari salinan PoB milik aplikasi** (`%APPDATA%\Asisten PoE2\pob\<versi>`), bukan dari folder PoB. Alasannya: Windows mengunci `lua51.dll` selama mesin menyala, dan `UpdateApply.lua` milik PoB mencoba menulis file tanpa batas, jadi pembaruan PoB bisa macet. Salinan ini juga cadangan kalau versi baru gagal. Passive tree versi lama (`0_*`) baru disalin kalau ada build yang membutuhkannya.
- **Syarat atribut diperiksa per slot.** PoB hanya melaporkan syarat tertinggi, jadi syarat gem bisa menutupi syarat item baru.
- **Skill yang memang sudah tidak bisa dipakai tidak disalahkan ke item.** DPS lalu tidak ikut dinilai, dengan keterangan.
- **Kalau ada yang menghalangi, alasannya hanya penghalang itu.** Perubahan angka tetap ada di rincian.
- **Item yang belum diidentifikasi tidak dinilai.** PoB akan menghitungnya seperti item tanpa efek.
- **Disk penuh:** aplikasi tetap menilai dengan data terbaru di memori dan memberi tahu pemain.
- **Build tanpa skill** tidak perlu konfirmasi skill, dan dinilai tanpa DPS.
- **Riwayat:** mengganti skill untuk versi yang sama mengganti catatannya, supaya DPS dari tebakan yang salah tidak tersimpan.

## Terbukti

- Semua tes mesin Tahap 0 berjalan di Windows asli, tanpa WSL. Tes `selftest` dan `windows` dilewati di Windows karena butuh Linux atau Wine.
- Dengan PoB dan build pemilik: buka pertama 10 detik (sekali untuk setiap versi PoB), berikutnya 2,5 detik, cek ring 0,8 detik. File PoB dan build tidak berubah.
- Aplikasi dari zip menyala di folder dengan spasi dan huruf beraksen, tanpa permintaan internet.

## Belum terbukti

- Hasil ganti item di karakter pemilik dibandingkan dengan jendela PoB (Task 11, langkah 3).
- Lima build asli dari class berbeda, termasuk satu build minion.
- Pembaruan PoB sungguhan. Yang dites adalah versi buatan: satu rusak, satu berfungsi.

## Dibiarkan

- Mesin memakai memori sampai sekitar 0,5 GB selama aplikasi terbuka.
- Kalau PoB dihapus atau sedang diperbarui, layar kembali ke langkah 1 sampai PoB ada lagi. Datanya tidak hilang.
- PoB yang dipasang ulang dengan nomor versi yang sama tidak disalin ulang.
- Menghapus karakter tidak menghapus riwayat dan build terakhirnya dari folder data.
- Nama league diketik sendiri, karena file build PoB tidak memuatnya.
- Jendela dites dalam keadaan tersembunyi (`--hidden`).
