# Tahap 5: Naik level dan perapian

> Dikerjakan langsung di sesi ini dengan superpowers:executing-plans. Pemilik memberi kuasa penuh pada 26 Des 2026 pukul 03:12 ("mengupgrade tampilan, menambahkan fitur, dan yang lainnya, do your best"), dengan syarat dokumentasinya lengkap. Jadi rencana ini tidak menunggu persetujuan, dan semua keputusannya ditulis di sini supaya bisa ditinjau.

**Tujuan:** pemain level rendah tahu apa yang harus dilakukan berikutnya, termasuk saat naik level, dan semua jenis item bisa dicek.

**Spec:** [rancangan](../specs/2026-12-25-poe2-helper-design.md). Bagian 5.2 menyebut jewel, flask, dan charm "menyusul". Passive dan support gem tidak ada di rancangan; alasannya di bawah.

## Yang dibuat, urut dari yang paling berguna

| # | Isi | Kenapa |
|---|---|---|
| 1 | Menu **Naik level**: passive dan support gem yang paling menaikkan nilai | Pemilik level 18 tanpa currency. Di tahap ini kekuatannya terutama dari passive dan gem, dan aplikasi belum membantu di sana. |
| 2 | **Jewel, flask, dan charm** di Cek item dan Rak | Dijanjikan di rancangan. |
| 3 | **Berikutnya** di Karakterku: paling banyak tiga hal yang bisa dilakukan sekarang | Saran tersebar di empat layar. Rancangan meminta "langkah berikutnya yang jelas". |
| 4 | **Riwayat** dengan grafik, dan apa yang berubah di antara dua versi | Riwayat sekarang hanya angka. |
| 5 | **Tampilan**: ikon menu, susunan yang lebih tenang, jendela "selalu di atas" | Diminta pemilik. |
| 6 | **Dokumentasi**: README, panduan pemakaian, arsitektur, catatan perubahan, keputusan | Diminta pemilik. |

## Keputusan

- **Bukan build planner.** Aplikasi tidak menyusun pohon passive. Ia hanya menjawab "dari titikku sekarang, notable mana yang paling berharga per poin". PoB tetap tempat merencanakan.
- **Yang dihitung hanya notable biasa sampai 5 poin jauhnya**, ditambah satu passive terdekat untuk 1 poin. Keystone tidak disarankan, karena sering mengubah cara main dan angkanya bisa menipu. Ascendancy juga tidak, karena memakai poin lain dan banyak efeknya belum dibaca PoB.
- **Diurutkan menurut nilai per poin**, dengan nilai yang sama seperti di Cek item (fokus pemain).
- **Passive Attribute di jalur dihitung tanpa efek**, karena pemain memilih sendiri Strength, Dexterity, atau Intelligence. Layar mengatakannya.
- **Support gem hanya untuk skill utama**, dan hanya sampai tier yang dipilih pemain. Bawaannya tier tertinggi yang sudah ia pakai. Lineage tidak disarankan.
- **Efek yang tidak dihitung PoB ditulis apa adanya**, dan yang bersyarat ("if you've been Hit recently") hanya masuk nilai kalau syaratnya menyala di PoB.
- **Jewel** dinilai seperti gear lain, di setiap soket passive yang sudah diambil. Kalau belum ada soket, aplikasi mengatakannya.
- **Flask** dinilai dari angka flask itu sendiri: jumlah yang dipulihkan, kecepatannya, dan berapa kali bisa dipakai saat penuh. **Charm** hanya dibandingkan dengan charm sejenis; yang lain jenis hasilnya TERGANTUNG, karena gunanya bergantung pada musuh.
- **Mesin tetap baca-saja**, dan tidak ada permintaan internet baru.

## Batasan yang tetap berlaku

Semua aturan di `CLAUDE.md`: angka hanya dari PoB, tidak menyentuh game, tidak mengubah file PoB atau build, teks aplikasi bahasa Indonesia dengan istilah game Inggris.

## Tugas

1. **Mesin** (`engine/lua/levelup.lua`, `tests/levelup-engine.test.ts`): `levelUp` memberi daftar passive dan support; `tryLevelUp {trials}` menghitung `{ nodes }` atau `{ remove, add }`. Angkanya harus sama dengan mengambil passive atau memasang gem itu di PoB lalu menghitung ulang.
2. **Aturan** (`app/core/levelup.ts`, `tests/levelup.test.ts`): `planLevelUp` memilih dan mengurutkan.
3. **Aplikasi dan layar** (`app/assistant.ts`, `app/ui/screens/levelup.tsx`, tes jendela).
4. **Jewel, flask, charm** (`engine/lua/api.lua`, `app/core/verdict.ts`, tes dengan mesin asli).
5. **Berikutnya** (`app/core/next.ts`, Karakterku) dan **Riwayat**.
6. **Tampilan** di semua layar, dibandingkan sebelum dan sesudah di 1100 dan 480 px.
7. **Claude**: alat `naik_level` di ekstensi.
8. **Dokumentasi, semua tes, paket, dan pasang di laptop pemilik.**

## Fokus tinjauan

- Karakter tanpa poin di pohon, dengan ascendancy, dengan passive khusus weapon set, atau dengan semua notable dekat sudah diambil.
- Skill utama tanpa support, dengan support penuh, minion, dan Full DPS.
- Jewel tanpa soket, jewel dengan radius, flask lama yang kosong, mana flask.
- Build level 100 yang lambat dihitung: cek item pemain tetap didahulukan.
- Layar yang tetap terbaca di 480 px dan dengan keyboard saja.
