# Tahap 7: keputusan dan sisa pekerjaan

Catatan ini berlaku di atas [rencana Tahap 7](../plans/2026-12-28-tahap-7-tampilan.md) kalau keduanya berbeda. Dikerjakan 28 Des 2026 di branch `tahap-7-tampilan`. Pemilik memilih konsepnya dari beberapa contoh, menyetujui penerapannya, lalu tidur selama pengerjaannya.

## Keputusan yang mengubah rencana

- **Penutup loading 0,8 detik**, bukan 1,5 detik seperti di contoh, karena rancangannya membatasi tambahan waktu tunggu satu detik. Namanya menyala 0,28 detik, lalu terangkat 0,54 detik.
- **Selama mesin menyala, gambarnya 20 kali per detik**, bukan 60. Dengan 60, mesinnya butuh 2,86 detik, bukan 2,3 detik: layar yang terus digambar ulang memperlambat hitungan PoB di laptop pemilik (i5-12500H, punya inti cepat dan inti hemat). Setelah siap, geraknya tetap 60 per detik.
- **Tulisan di layar loading adalah keadaan yang sebenarnya** ("Menyalakan mesin hitung…", "Membaca karakter…"), bukan tiga kalimat tetap seperti di contoh.
- **Kolom karakter dan layarnya digulir sendiri-sendiri.** Kalau seluruh halaman yang digulir, scrollbar yang muncul menggeser gambar loading tepat saat namanya terangkat. Akibatnya, tombol PageDown baru bekerja setelah layarnya diklik atau dicapai dengan Tab.
- **Layar baru mulai dari atas**, dan panel "Ganti karakter" serta "Ganti skill" selalu terlihat saat dibuka.
- **Kotak teks di Cek item tidak membesar lagi saat dipilih.** Waktu masih begitu, tombol di bawahnya bergeser saat diklik, dan klik pertamanya hilang.
- **Di Rak**, urutannya PAKAI, TERGANTUNG, SIMPAN, yang belum dinilai, lalu LEWATI.
- **Skrip Blender ada di `packaging/tampilan/`**, dan satu perintah membuat ulang semua gambarnya.

## Terbukti

- Cahaya loading tidak pernah mendahului: sebelum mesin siap ia berhenti di bawah setengah jalan, sebelum karakter siap namanya tidak menyala, berapa pun lamanya.
- Aplikasi tetap terbuka tanpa WebGL, saat kartu grafis berhenti di tengah jalan, saat kanvasnya gagal, tanpa karakter, dan dengan nama yang panjang dan beraksen.
- Penutupnya bisa dilewati dengan tombol atau klik, dan dilewati sendiri kalau gerakan dimatikan di Windows.
- Semua teks punya kontras minimal 4,5:1, juga di atas gambar batu dan emas.
- Semua kontrol bisa dipakai di lebar 480 px tanpa geser ke samping, termasuk di kolom karakter.
- Hitungan, putusan, saran, dan data pemain tidak berubah: tes mesin dan aturannya sama seperti di 0.9.1, ditambah tes untuk label, efek item, dan cahaya.

- **Waktu buka**, diukur dari program hasil paket dengan karakter contoh, enam kali bergantian: karakter siap 2,74 detik di 0.9.1 dan 2,81 detik di 0.10.0. Penutup loading-nya menambah 0,9 detik, dan bisa dilewati dengan klik.
- **Beban:** saat diam tidak ada kerja prosesor sama sekali. Memorinya 214 jadi 261 MB, dan paketnya 165,4 jadi 166,7 MB.
- Tes: 453 lulus, 0 gagal, 14 dilewati karena butuh Linux atau Wine.
- **Versi 0.10.0 terpasang di laptop pemilik**, 28 Des 2026 pukul 12.08, dengan izinnya. DPS, angka panel Skills, life, resist, level, dan isi Rak sama seperti sebelum diganti.

## Belum terbukti

- Loading dan geraknya saat game terbuka. Semua ukuran di atas diambil tanpa game.

- Yang dari tahap sebelumnya: gear, support, dan level gem yang dicatat di aplikasi dibanding impor baru, Ice Strike level 6, dan pembelian pertama di level 25.
- Penilaian pemilik atas tampilan jadinya.
