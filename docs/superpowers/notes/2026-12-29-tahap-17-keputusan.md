# Tahap 17: keputusan

Berlaku di atas rencananya. Pemilik memilih idenya, dan menyerahkan bentuk animasinya ("bebas mengikuti ide mu").

## Pencarian

- **Bukan acak murni.** Percobaan pertama mencoba pohon secara acak: 35 detik, dan hasilnya berbeda-beda (207, 211, 224 DPS). Sekarang mesin mengukur setiap passive dulu, lalu hanya calon terbaik yang dihitung sungguhan. Perkiraannya dekat: untuk satu susunan yang memindah 20 poin, 33,6 dibanding 31,5 yang sungguhan.
- **Rumpun, bukan titik.** Passive terbaik sering berupa lingkaran di ujung jalan yang isinya hanya Attribute. Pencarian yang hanya melihat ujung jalannya melewatkan itu: di satu karakter contoh ia menemukan +37% hanya 3 dari 43 kali. Sekarang yang di belakang tujuan ikut dinilai, sebagian pohon disusun dari nol, dan beberapa bukit didaki sebelum berhenti.
- **Larik angka yang padat** di `Ground` dan `Builder`: jutaan langkah, sekitar 4 detik per pencarian di luar waktu mesin, dipotong-potong supaya aplikasi tetap menjawab.
- **"Tidak turun" berarti paling banyak 1%.** Dengan batas 0,3% susunan terbaik untuk karakter pemilik tertolak: DPS +27% dan EHP +3%, tapi rata-rata max hit turun 0,6%. Layarnya menyebut batas 1% itu.
- **Satu jenis max hit boleh turun sampai 5%**, supaya satu elemen tidak menutup semua jalan. Itu disebut di panduan.
- **Yang tetap harus utuh sendiri.** Susunan yang baru tersambung lewat passive baru ditolak, karena di game semua yang lama dikembalikan dulu. Ini menolak beberapa susunan yang sedikit lebih baik.
- **Attribute** yang kurang untuk gear atau gem membuat susunan ditolak, begitu juga Spirit yang jadi minus.
- **Efek bersyarat** ("if you've been Hit Recently") yang hilang disebut bersama yang tidak dihitung, karena PoB biasanya menganggap syaratnya tidak terpenuhi.
- **Satu mesin**, sepotong 0,4 detik, dan hanya selama layarnya meminta. Tidak ada yang berjalan di latar.

## Animasi

- **Dihitung kartu grafis (WebGL2) dengan shader sendiri**, bukan pustaka: seluruhnya sekitar 600 baris, dan tidak menambah besar zip. Versi pertama yang digambar biasa dinilai pemilik kurang elegan.
- Digambar di canvas kedua dengan `mix-blend-mode: screen`, jadi pohonnya sendiri tetap hanya digambar kalau ada yang berubah.
- **Shader disiapkan di belakang.** Kalau ditunggu, layar tertahan sekitar 0,26 detik saat Naik level dibuka.
- **Kartu grafis yang diambil kembali**, misalnya setelah laptop tidur, hanya menghilangkan cahayanya sampai kembali. Pohonnya tetap ada.
- Berhenti begitu jendelanya tidak dipakai. Ini lebih penting daripada tampilan: game-nya biasanya terbuka di sebelah.
- Yang berkedip selama mencari adalah passive yang memang sedang dihitung.

## Terbukti

- 300 pohon kecil acak dibanding semua kemungkinannya: 298 menemukan yang terbaik, dan dua sisanya kurang 1 DPS dari sekitar 160.
- Karakter pemilik (salinan, level 19, 22 poin, monster biasa): Ice Strike 176,5 → 224,4 dan EHP 731 → 752 dengan memindah 6 poin. 29 dari 29 pencarian terakhir menemukan yang terbaik, untuk Sakit dulu dan Tahan dulu. Di aplikasi butuh 11 detik, atau 16 kalau baru saja dibuka, karena saat itu Rak dan saran craft juga dihitung.
- Karakter contoh yang paling sulit (20 poin tersebar, yang terbaik ada di sisi lain pohon): 14 dari 17 menemukan DPS 1.381, dan 3 sisanya 1.357.
- Karakter level 90 dengan 111 poin yang dipilih asal: DPS 208 → sekitar 1.680, dalam sekitar 23 detik. Hasil antar pencarian berbeda sekitar 2%, karena itu ada "Cari lebih lama".
- Angka yang dijanjikan sama dengan build yang sungguh disusun begitu, juga setelah dicatat di aplikasi.
- Item yang disalin di tengah pencarian tetap langsung dijawab.
- Di laptop pemilik (Iris Xe), satu gambar cahaya butuh sekitar 1,4 ms kartu grafis dan prosesornya sekitar 1,5%. Begitu jendela lain ada di depan: tidak ada gambar yang dihitung sama sekali, diperiksa juga tanpa Playwright, yang selalu mengaku jendelanya sedang dipakai.
- Setelah diminimalkan lalu dibuka lagi, pohon dan cahayanya utuh, difoto dari layar asli.

## Belum terbukti

- Urutan "Kembalikan dulu" di game sungguhan, dan DPS sesudahnya.
- Di game mungkin ada passive yang sedikit berbeda dari data PoB.
