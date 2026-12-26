# Tahap 4: keputusan dan sisa pekerjaan

Catatan ini berlaku di atas [rencana Tahap 4](../plans/2026-12-26-tahap-4-beli.md) kalau keduanya berbeda.

## Keputusan yang mengubah rencana

- **Senjata serangan dicari dengan Physical DPS, Elemental DPS, atau DPS total**, bukan selalu DPS total 10% di atas senjata sekarang. Mesin mengukur seberapa besar tiap jenis damage menaikkan nilai untuk skill pemain, di setiap item dasar, lalu memakai batas dari item dasar yang paling jelek. "Lebih baik minimal" sekarang juga berlaku untuk senjata.
- **DPS di situs trade dianggap memakai quality 20%.** Batas damage fisiknya dikali 1,2, supaya item dengan quality 0 tetap lebih baik apa adanya. Dasarnya kode Exiled Exchange 2, yang mencari di situs yang sama. Terbukti di kartu item situsnya pada 26 Des 2026.
- **Bobot tiap stat diukur di dua angka, dan yang paling kecil yang dipakai.** Resistance tidak naik lurus: di build uji level 60, +35% Cold Resistance menambah 11,5% nilai, tapi +20% hanya 2,7%.
- **Yang ditopang gear lama jadi syarat wajib**: atribut untuk gem dan gear lain, dan resistance yang sudah penuh. Dipakai stat total milik situsnya (`pseudo_total_...`), yang menghitung semua baris item.
- **Batas atribut dihitung tanpa gear yang diganti.** Gear itu bisa jadi yang memberi Strength untuk item lain.
- **Batas belanja terpisah dari rencananya**, jadi mengetik angka tidak membuat aplikasi menghitung ulang.
- **Nama league di Resource yang dipakai**, dan terisi dari build kalau masih kosong. PoB menulis `lastLeague` hanya sekali, jadi isinya bisa league lama. Resource yang dulu dicatat tanpa league ikut pindah.

## Ditemukan dan diperbaiki

- Kalau aplikasi ditutup saat mesin hitungnya sedang dinyalakan, proses mesin itu tertinggal. Cacat ini sudah ada sejak Tahap 1.

## Terbukti

- **Item yang lolos saringan memang PAKAI: 1.090 dari 1.092.** Lima build publik level 100 (Ranger, Warrior, Sorceress, Witch minion, dan satu Chaos Inoculation) dengan rare biasa di tiap slot, dan build pemilik level 18 dengan gear aslinya. Itemnya disusun acak dari stat yang sah, dan dinilai mesin PoB. Senjata serangan: 70 dari 70.
- **Situsnya menerima `pdps` dan stat total.** Dibuka di Edge pemilik, 26 Des 2026 pukul 03.41: quarterstaff dengan Physical DPS minimal 70,6 menemukan 92 item, dan belt dengan total Strength minimal 3 menemukan 1 item.
- Dua yang meleset nilainya 2,1% dan 2,5%, bukan lebih jelek dari gear lama.
- Satu slot selesai dalam 0,3 sampai 7 detik. Yang paling lama adalah amulet Sorceress level 100.
- **Satu ring dari hasil pencarian sungguhan ternyata PAKAI**, 26 Des 2026: pencarian Ring 1 (minimal +5%, melawan monster level 18) menemukan lebih dari 2.000 ring. Item pertamanya punya jumlah 6,9 di situs, dan aplikasi menilainya +8,8% (DPS +9,0%, ketahanan +8,6%). Teksnya ditulis ulang dari layar, bukan disalin dari game.
- **Satu quarterstaff dari hasil pencarian sungguhan juga PAKAI**, 26 Des 2026: pencarian Weapon 1 (DPS minimal 80,9) menemukan 700 item. Yang dicek berharga 1 Exalted Orb dan Gold Fee 4.233, dengan DPS 94,98 di situs. Aplikasi menilainya +23,2% (DPS +46,5%).
- **Satu body armour dari hasil pencarian sungguhan memang lebih baik**, 26 Des 2026: pencarian Body Armour (minimal +5%) menemukan 49 item. Yang dicek bernilai +17,5% (ketahanan +35,0%), dengan jumlah 8,4 di situs. Harganya 510 Divine Orb, karena pencarian tanpa batas belanja menampilkan semua harga.
- **Situsnya memang menghitung damage fisik dengan quality 20%, dan damage elemental apa adanya.** Kartu quarterstaff itu tanpa quality: damage fisik 7-28 dengan 1,45 serangan per detik adalah 25,375, dan situs menulis 30,45, tepat 1,2 kalinya. Elemental-nya 64,52, sama dengan apa adanya.
- **Trade baru terbuka kalau akunnya punya satu karakter level 25 atau lebih.** Pemilik (level 18) mencoba membeli pada 27 Des 2026 dan ditolak dengan pesan bahwa akunnya belum bisa memakai fitur itu. Staf Grinding Gear Games menulis syaratnya di forum resmi ([8 Juni 2026](https://www.pathofexile.com/forum/view-thread/3954788), [4 Juni 2026](https://www.pathofexile.com/forum/view-thread/3942709)): karakter mana pun di akun itu boleh, dan mode SSF tidak bisa trade.

## Bug yang ditemukan saat menguji, diperbaiki di 0.5.2

- **Menu Beli tidak memberi tahu bahwa trade butuh karakter level 25.** Sekarang karakter di bawah level itu mendapat pemberitahuan. Tombol pencariannya tetap menyala, karena karakter lain di akun yang sama bisa saja sudah level 25 dan aplikasi tidak tahu.
- **Syarat level item yang punya dua rune sama bisa terlalu tinggi.** Teks dari game hanya memuat jumlahnya, misalnya "32% increased Armour, Evasion and Energy Shield (rune)". PoB menebaknya sebagai 14% + 18% (Greater Iron Rune, level 30), padahal bisa juga 16% + 16% (Iron Rune, level 15). Body armour itu tertulis "Requires: Level 16", tapi aplikasi menjawab SIMPAN sampai level 30. Sekarang PoB hanya boleh menebak dari rune yang level-nya tidak melebihi yang tertulis (`withRunesOfLevel` di `api.lua`). Angka nilainya tidak berubah.

## Belum terbukti

- `edps` dan syarat resistance belum dibuka di situsnya.
- Item sungguhan dari situsnya. Tidak ada tombol salin di sana, jadi teksnya harus diketik ulang atau disalin di toko penjual.
- **Ctrl+C di toko penjual, dan layar pembeliannya.** Belum ada pembelian yang bisa dilakukan, karena pemilik belum punya karakter level 25. Tombol di kartu itemnya bernama "Travel to Hideout". Panduan di layar berasal dari panduan pemain.

## Dibiarkan

- Saringannya memilih aman, jadi ada item bagus yang tidak ikut tampil. Kalau hasilnya kosong, layarnya menyarankan menurunkan target atau menaikkan batas belanja.
- Stat gabungan dalam satu baris modifier, rune, dan jewel tidak ikut dicari.
- Kritikal dan tambahan level skill di senjata serangan tidak ikut dicari, walaupun ikut dihitung di gear lama.
- Kalau syarat resistance-nya sangat tinggi, misalnya +57% di satu ring, hasilnya bisa selalu kosong.
