# Catatan otomatis: rancangan

Disetujui pemilik di chat pada 28 Des 2026 ("boleh men ikut saran mu"), setelah log game-nya dibaca dengan izinnya. Rencananya di `docs/superpowers/plans/2026-12-28-tahap-11-catatan-otomatis.md`.

## Tujuan

Semua putusan bergantung pada catatan yang terbaru, dan sekarang pemain harus mencatat setiap naik level sendiri. Game menulis log selama dimainkan, jadi level dan Act bisa dicatat dari situ.

## Yang ada di log

`logs/Client.txt` di folder game, diperiksa di laptop pemilik:

| Yang dicari | Barisnya |
|---|---|
| Naik level | `: <nama> (Monk) is now level 19` |
| Area yang dimasuki | `Generating level 16 area "G2_1" with seed …` |
| Poin dari quest | `: You have received 2 Passive Skill Points.` |

18 dari 18 kenaikan level pemilik terbaca. Passive yang diambil, gem, gear, dan hadiah quest lain tidak ada di sana. Kode areanya cocok dengan `Data/WorldAreas.lua` di PoB: `G1_` sampai `G6_` untuk Act 1 sampai 6, dan `Map…` untuk endgame.

## Yang dibuat

- **Panel "Catat otomatis dari game"** di kolom karakter, bawaannya mati. Log baru dibaca setelah pemain menekan "Cari namaku di log", lalu ia memilih namanya. Pilihannya untuk satu karakter di aplikasi.
- **Level dan Act langsung dicatat**, hanya kalau naik. Tampil di "Terakhir dicatat" dengan tulisan "dari game", dan bisa dibatalkan. Yang sudah dibatalkan tidak dicatat lagi.
- **Pengingat poin passive**: berapa poin yang belum dicatat di aplikasi, dan langkah berikutnya dari rencana kalau ada.
- **Yang terlewat ikut dibaca** saat aplikasi dibuka, jadi aplikasinya tidak harus terbuka selama bermain.

## Batas

- **Aturan GGG** ([dokumennya](https://www.pathofexile.com/developer/docs), dibaca 28 Des 2026): log boleh dibaca "as long as the user is aware of what you are doing with that data". Yang dilarang berjalan otomatis adalah makro. Aplikasi ini tidak mengirim apa pun ke game, dan tidak menampilkan apa pun di atas game karena isi log.
- **Hanya dibaca.** Log tidak pernah diubah atau disalin.
- **Chat dilewati.** Log juga memuat chat. Hanya baris yang bentuknya persis seperti di atas yang disimpan di memori. Tulisan chat yang meniru baris itu tidak bisa lolos, karena baris chat selalu diawali nama pengirimnya.
- **Pemain lain di party** juga bisa muncul di log. Level hanya diambil dari nama yang dipilih. Area tidak menyebut nama, jadi hanya dipakai kalau sesi bermainnya jelas milik karakter itu.
- **Poin yang belum dicatat** dihitung dari level, poin quest di log, dan passive di aplikasi. Kalau log-nya tidak lengkap, hitungannya kurang, bukan lebih.

## Cara lain yang tidak dipilih

- **Bertanya setiap kali sebelum mencatat.** Pemilik memilih langsung, karena bisa dibatalkan.
- **Mengambil dari akun.** Pendaftaran aplikasi di GGG masih ditutup.
- **Kotak di atas game saat naik level.** Aturannya tidak membahas itu, dan kotak Putusan kilat sendiri belum diuji di game.
