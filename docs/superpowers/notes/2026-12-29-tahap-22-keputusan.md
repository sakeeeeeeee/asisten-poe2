# Tahap 22: keputusan

Pemilik bertanya apakah item yang ia pasang di game langsung tercatat lewat Catat otomatis, dan minta dibuatkan shortcut kalau belum. Jawabannya belum, dan tidak bisa: log game hanya menulis level, area, dan poin passive.

- **Ctrl+Shift+C, bersebelahan dengan Ctrl+C.** Urutannya mengikuti yang dilakukan pemain: cek, pasang, lalu catat. Ctrl+C ketiga tidak dipakai, karena ia harus melewati Rak dulu dan kotaknya sudah hilang sebelum itemnya terpasang.
- **Didaftarkan ke Windows, bukan memantau keyboard.** `globalShortcut` memakai `RegisterHotKey`: aplikasi hanya diberi tahu tentang satu kombinasi itu. Tidak ada yang dikirim ke game, dan clipboard tidak dibaca lagi; yang dicatat adalah teks dari Ctrl+C sebelumnya.
- **Hanya selama game di depan dan ada item yang bisa dipasang.** Banyak program memakai Ctrl+Shift+C sendiri, misalnya untuk menyalin di terminal. Kalau program lain sudah memegangnya, kotaknya tidak menawarkannya dan Cek item mengatakannya.
- **Dua menit**, cukup untuk memasang item. Item lain yang dicek setelahnya menggantikannya.
- **Slotnya yang disebut di kotak**, yaitu yang terbaik menurut putusannya. Untuk ring yang dipasang di tangan lain, pemain mencatatnya lewat Cek item.
- **Bisa dibatalkan dengan tombol yang sama** selama kotak "Tercatat" tampil, karena salah tekan pasti terjadi. Pembatalan ditolak kalau setelahnya ada perubahan lain, misalnya level yang tercatat sendiri: yang terbuang nanti perubahan yang salah.
- **LEWATI dan SIMPAN tidak punya tombol.** Yang LEWATI masih bisa dicatat lewat aplikasi, dan yang SIMPAN memang belum bisa dipakai.
- **Tekanan yang juga terbaca sebagai Ctrl+C oleh game diabaikan** selama item itu sedang atau baru dicatat, supaya kotaknya tidak diganti putusan lagi.

## Terbukti

- Item yang dicatat jadi gear di slotnya, keluar dari Rak, dan semuanya kembali kalau dibatalkan.
- Tombolnya hilang begitu program lain di depan, dan kembali saat game di depan lagi.
- Jawaban item lama yang terlambat tidak pernah memberi slotnya ke item baru.
- Pemilik mencobanya di game pada 30 Des 2026 dan puas. Di data aplikasinya, gear yang ia pasang tercatat semenit setelah versi ini dibuka.
