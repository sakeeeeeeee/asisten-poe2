# Tahap 17: keputusan

Berlaku di atas rencananya. Pemilik memilih idenya, dan menyerahkan bentuk animasinya ("bebas mengikuti ide mu").

## Pencarian

- **Bukan acak murni.** Percobaan pertama mencoba pohon secara acak: 35 detik, dan hasilnya berbeda-beda (207, 211, 224 DPS). Sekarang mesin mengukur setiap passive dulu, lalu hanya calon terbaik yang dihitung sungguhan.
- **"Tidak turun" berarti paling banyak 1%.** Dengan batas 0,3% susunan terbaik untuk karakter pemilik tertolak: DPS +27% dan EHP +3%, tapi rata-rata max hit turun 0,6%. Layarnya menyebut batas 1% itu.
- **Satu jenis max hit boleh turun sampai 5%**, supaya satu elemen tidak menutup semua jalan. Itu disebut di panduan.
- **Yang tetap harus utuh sendiri.** Susunan yang baru tersambung lewat passive baru ditolak, karena di game semua yang lama dikembalikan dulu. Ini menolak beberapa susunan yang sedikit lebih baik.
- **Attribute** yang kurang untuk gear atau gem membuat susunan ditolak, begitu juga Spirit yang jadi minus.
- **Efek bersyarat** ("if you've been Hit Recently") yang hilang disebut bersama yang tidak dihitung, karena PoB biasanya menganggap syaratnya tidak terpenuhi.
- **Satu mesin**, sepotong 0,4 detik, dan hanya selama layarnya meminta. Tidak ada yang berjalan di latar.

## Animasi

- Digambar di canvas kedua, jadi pohonnya sendiri tetap hanya digambar kalau ada yang berubah.
- Berhenti begitu jendelanya tidak dipakai. Ini lebih penting daripada tampilan: game-nya biasanya terbuka di sebelah.
- Yang berkedip selama mencari adalah passive yang memang sedang dihitung.

## Terbukti

- 300 pohon kecil acak dibanding semua kemungkinannya: 298 menemukan yang terbaik, dan dua sisanya kurang 1 DPS dari sekitar 160.
- Karakter pemilik (salinan, level 19, 22 poin, monster biasa): 18 dari 18 pencarian untuk Sakit dulu dan Dua-duanya menemukan susunan yang sama, begitu juga 6 dari 6 untuk Tahan dulu. Yang pertama itu Ice Strike 176,5 → 224,4 dan EHP 731 → 752 dengan memindah 6 poin, dalam 4 sampai 8 detik.
- Karakter level 90 dengan 111 poin yang dipilih asal: DPS 208 → sekitar 1.500, dalam sekitar 30 detik. Hasil antar pencarian berbeda sampai 11%, karena itu ada "Cari lebih lama".
- Angka yang dijanjikan sama dengan build yang sungguh disusun begitu, juga setelah dicatat di aplikasi.
- Item yang disalin di tengah pencarian tetap langsung dijawab.
- Beban prosesor animasinya di bawah 1%, dan 0% saat jendelanya tidak dipakai, dengan pohon level 90.

## Belum terbukti

- Urutan "Kembalikan dulu" di game sungguhan, dan DPS sesudahnya.
- Di game mungkin ada passive yang sedikit berbeda dari data PoB.
