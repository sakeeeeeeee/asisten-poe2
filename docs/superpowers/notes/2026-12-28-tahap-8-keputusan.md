# Tahap 8 (Impor & ekspor): keputusan

28 Des 2026. Berlaku di atas rencananya. Rancangan disetujui pemilik di chat ("Ya, buat").

## Kenapa impor dari akun tetap tidak ada

[Dokumen pengembang](https://www.pathofexile.com/developer/docs) Grinding Gear Games (GGG), dibaca lagi 28 Des 2026, masih menulis "We are currently unable to process new applications" dan "One product per registered application". Client id PoB karena itu tidak dipakai, dan aplikasi tidak pernah meminta cookie login. Kalau pendaftarannya dibuka: API-nya sudah punya karakter PoE2 (`/character/poe2/<name>`, izin `account:characters`), dan aplikasi desktop didaftarkan sebagai klien publik.

## Situs yang linknya dibaca

| Situs | Yang tertulis | Dipakai |
|---|---|---|
| pobb.in | README-nya menyebut `/<id>/raw` untuk alat pihak ketiga | Ya |
| poe2db.tw | Halaman `/pob` menyebut `/pob/<id>/raw` untuk alat pihak ketiga | Ya |
| pastebin.com | "Do not scrape /raw/* pages, as you will get blocked" | Tidak |
| pob.codes, rentry.co | Tidak ada keterangan untuk program | Tidak |
| maxroll.gg, poe.ninja, mobalytics.gg | Aturannya tidak terbaca (404 atau 403) | Tidak |

PoB sendiri memakai lebih banyak situs. Untuk yang lain, aplikasi meminta pemain menyalin kodenya.

**User-Agent-nya umum** (`poe2-build-reader/1.0`). Kedua situs meminta nama aplikasi dan alamat kontak, tapi kontak itu data pemilik. Tinggal mengganti satu baris di `app/data/build-links.ts` kalau pemilik memilih alamatnya.

## Keputusan lain

- **Yang ditinjau itulah yang diterapkan.** Build disimpan di `Assistant`, bukan dikirim ulang dari layar. Kalau karakternya berubah di antaranya, "Perbarui" ditolak.
- **Skill dan musuh pemain dipakai juga untuk build yang ditinjau**, supaya DPS-nya bisa dibandingkan.
- **Serangan bawaan senjata tidak disebut berubah**, karena bukan gem dan levelnya mengikuti karakter.
- **Item dengan nama sama dibandingkan efeknya**, bukan hanya namanya.
- **Berkas tidak pernah ditimpa**, juga kalau pemain menjawab "Ya" di dialog Windows. Dialognya mengusulkan nama yang masih kosong.
- **Isi `.build` dibuat modul milik PoB** (`Modules/BuildExportPoE2`). Tanpa menyebut pohon, skill set, dan item set-nya, modul itu menulis berkas kosong tanpa pesan kesalahan.
- **Impor `.build` ditunda** sampai Rencana build.

## Terbukti

- Kode dari aplikasi dibaca kotak impor PoB sendiri, di mesin, dan isinya sama persis.
- Berkas `.build` dari build pemilik berisi 26 passive, 11 skill, dan 13 slot, dan PoB membaca ke-26 passive-nya kembali.
- Unduhan sungguhan dari pobb.in dan poe2db.tw, 28 Des 2026, dengan link contoh di halaman poe2db.tw. Kodenya terbaca; isinya build PoE pertama, dan ditolak dengan alasan itu.

## Belum terbukti

- Berkas `.build` dibuka di build planner di dalam game.
- Link ke build PoE2 sungguhan. Yang dicoba dari internet hanya build PoE pertama.
- Kode ditempel di jendela PoB dengan tangan.
- Yang dari tahap sebelumnya: gear, support, dan level gem yang dicatat di aplikasi dibanding impor baru, Ice Strike level 6, pembelian pertama di level 25, dan loading saat game terbuka.
