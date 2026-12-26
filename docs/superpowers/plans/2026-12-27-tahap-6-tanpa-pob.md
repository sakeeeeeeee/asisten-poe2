# Tahap 6: aplikasi tanpa memasang PoB

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Dikerjakan langsung di sesi ini, TDD, satu commit untuk tiap bagian yang selesai.

**Goal:** Pemain bisa memakai aplikasi tanpa memasang atau membuka Path of Building (PoB).

**Disetujui pemilik:** 27 Des 2026, ketiga tahap berurutan. Ia boleh meminta jeda kapan saja.

**Spec:** [rancangan](../specs/2026-12-25-poe2-helper-design.md) dan catatan keputusan tiap tahap.

## Batasan

- Mesin hitungnya tetap PoB. Aplikasi menyertakannya, dengan lisensi dan namanya. Menulis mesin sendiri tidak dikerjakan: hampir 97.000 baris Lua yang berubah di tiap patch.
- Karakter tidak bisa diambil langsung dari akun. Grinding Gear Games sedang tidak menerima pendaftaran aplikasi ([dokumen resminya](https://www.pathofexile.com/developer/docs), dibaca 27 Des 2026), dan client id milik PoB tidak dipakai.
- File PoB dan build pemilik tetap hanya dibaca. Perubahan di aplikasi disimpan di folder data aplikasi.
- Tidak menyentuh game. Pemain yang memberi tahu apa yang berubah.
- Aplikasi publik harus menulis bahwa ia tidak berafiliasi dengan atau didukung Grinding Gear Games.

## Tahap 1: mesin di dalam aplikasi (0.7.0)

- `scripts/package-app.ts` menyalin PoB dari `.dev/pob-installed` ke `resources/app/engine/pob`, tanpa gambar, program, dan pohon passive lama. `LICENSE.md` PoB ikut.
- `app/engine/guard.ts`: `chooseEngine({ bundled, installed, … })`. PoB yang terpasang dipakai hanya kalau versinya lebih baru dari yang disertakan, lewat salinan yang diuji seperti sekarang. Kalau tidak ada atau gagal, yang disertakan dipakai langsung dari foldernya.
- `View.pob` tetap menyebut versi yang dipakai. Langkah "Pasang PoB" hilang dari Panduan awal kalau mesinnya disertakan. Mencari build tetap jalan tanpa PoB terpasang.
- Bukti: aplikasi hasil paket menyala di komputer tiruan tanpa PoB, dan angkanya sama dengan PoB yang terpasang.

## Tahap 2: ubah karakter di aplikasi (0.8.0)

- `engine/lua/edit.lua`, metode `editBuild({ changes })`: satu atau beberapa perubahan, lalu build barunya sebagai XML. Perubahannya: `level`, `take` (passive), `refund`, `wear` (teks item ke satu slot), `remove` (slot), `support` (tambah, lepas, ganti), `gemLevel`.
- `Character.editedAt`: waktu perubahan terakhir di aplikasi. Selama lebih baru dari file PoB-nya, versi aplikasi yang dipakai. Impor baru di PoB menggantikannya.
- Batalkan perubahan terakhir, paling banyak sepuluh ke belakang, juga setelah aplikasi ditutup.
- Layar: naik level di Karakterku; "Sudah kuambil", "Sudah kukembalikan", "Sudah kupasang", dan "Sudah kunaikkan" di Naik level; "Sudah kupakai" di Cek item dan Rak; pencarian passive menurut nama.
- Passive Attribute di jalur meminta pilihan Strength, Dexterity, atau Intelligence.
- Bukti: tiap perubahan menghasilkan angka yang sama dengan melakukannya di PoB, disimpan, lalu dibuka lagi; dan sama dengan janji yang tampil sebelum ditekan.

## Tahap 3: karakter dari nol (0.9.0)

- `newBuild({ className, level })` di mesin, dan "Buat karakter baru" di Panduan awal dan Ganti karakter.
- Layar "Ubah karakter": level, gear tiap slot (tempel dari game), skill gem dengan support-nya, dan passive.
- `editBuild` ditambah `addSkill`, `removeSkill`, dan `ascendancy`.
- Bukti: build contoh yang disusun ulang dari nol lewat layar itu angkanya sama dengan aslinya.

## Review Focus

- Pemain menekan tombol yang salah: Batalkan harus mengembalikan semuanya, termasuk setelah aplikasi ditutup.
- Build di PoB disimpan lagi saat ada perubahan di aplikasi: yang terbaru menang, dan pemain diberi tahu.
- Item yang ditekan "Sudah kupakai" melepas item lain (senjata dua tangan dan shield).
- PoB yang terpasang lebih lama, lebih baru, rusak, atau dihapus saat aplikasi terbuka.
- Pembaruan aplikasi: folder mesin lama dan salinan 197 MB di folder data tidak tertinggal.
