# Siap ke Act berikutnya?: rancangan

Idenya disetujui pemilik di chat pada 29 Des 2026 ("boleh men sesuai saran mu"). Isinya diubah setelah diukur dengan karakternya, lihat di bawah. Rencananya di `docs/superpowers/plans/2026-12-29-tahap-12-siap-act.md`.

## Tujuan

Pemain tahu sebelum pindah Act apakah karakternya masih cukup tahan, dan apa yang paling menolong kalau belum.

## Yang diukur dulu

Dengan salinan data pemilik, Monk level 19 di Act 2:

- **Item di Rak tidak berubah putusannya** di Act 3: ketujuhnya bernilai sama persis. Bagian itu sempat dijanjikan, dan tidak dibuat.
- **Resist yang turun 10 hanya mengurangi max hit sekitar 10%.** Yang jauh lebih terasa adalah musuhnya: menurut data PoB, boss biasa selevelnya butuh 3,2 pukulan, boss di area terakhir Act 2 (level 31) 1,6, dan di area pertama Act 3 (level 33) 1,3.

## Yang dibuat

Satu bagian di Karakterku, "Siap ke Act 3?", di bawah Berikutnya. Untuk karakter di endgame bagian ini tidak ada.

- **Satu kalimat kesimpulan** dari pukulan yang bisa ditahan di area pertama Act berikutnya, dibanding sekarang:
  - di bawah 1 pukulan: satu pukulan bisa langsung membunuh;
  - lebih dari 1,25 kali lebih rapuh dari sekarang: berapa kali lipat ketahanannya harus naik supaya setahan sekarang;
  - selain itu: siap.
- **Tabel**: sekarang, area terakhir Act ini, dan area pertama Act berikutnya, dengan resist dan jumlah pukulan boss biasa yang bisa ditahan. Area terakhir dilewati kalau levelnya tidak di atas level karakter.
- **Paling banyak tiga slot** yang paling menambah ketahanan, dengan stat yang dicari. Ini petunjuk grinding yang sudah ada, dengan fokus Lebih tahan.

## Batas

- **"Boss biasa" adalah perkiraan PoB**: satu pukulannya berisi physical, fire, cold, dan lightning sama besar, ditambah chaos yang lebih kecil. Di level 33 itu 94 untuk masing-masing, dan 38 chaos. Boss sungguhan bisa lebih ringan atau lebih berat, dan itu ditulis di layar.
- **Karakternya dihitung apa adanya**, dengan level, gear, dan passive sekarang. Kalau levelnya masih di bawah area itu, layarnya mengatakan berapa level lagi.
- Pukulan yang ditahan adalah `TotalNumberOfHits` milik PoB: rata-rata, sudah termasuk evasion dan block.
- Level area dari `Data/WorldAreas.lua` milik PoB, jadi ikut berubah kalau PoB diperbarui.

## Cara lain yang tidak dipilih

- **Hanya menunjukkan resist setelah pindah.** Itu bagian yang paling kecil pengaruhnya.
- **Memperkirakan karakter di level nanti.** Gear dan passive-nya belum diketahui, jadi angkanya karangan.
