# Arsitektur

Untuk yang akan mengubah kodenya. Alasan di balik keputusannya ada di [catatan setiap tahap](superpowers/notes/).

## Gambaran besar

```mermaid
flowchart LR
  subgraph app [Asisten PoE2]
    ui[Layar Preact] <-->|contract.ts| main[Proses utama Electron]
    main --> assistant[assistant.ts]
    assistant --> rules[app/core: aturan murni]
    assistant --> service[engine/service.ts: antrean]
    assistant --> store[data/store.ts]
  end
  service <-->|JSON per baris| engine[pobhost.exe: PoB tanpa layar]
  engine --> copy[PoB yang disertakan, atau salinan yang lebih baru]
  files[Build di folder PoB] --> assistant
  sites[pobb.in dan poe2db.tw] -->|hanya link yang ditempel pemain| assistant
  claude[Aplikasi Claude] -->|ekstensi dan named pipe| assistant
```

- **Mesin** adalah proses terpisah. `engine/host/pobhost.c` memuat LuaJIT dari folder PoB dan menjalankan `engine/lua/bridge.lua`. Kalau macet atau mati, aplikasi menyalakannya lagi dengan build yang sama.
- **PoB ikut di dalam paket**, tanpa gambar dan programnya (`scripts/bundle-pob.ts`, 72 MB, atau 6 MB di dalam zip). PoB yang terpasang hanya dipakai kalau versinya lebih baru.
- **Mesin tidak pernah berjalan dari folder PoB pemain**, karena Windows akan mengunci berkasnya. `guard.ts` menyalin versi yang lebih baru itu, mencobanya dengan build contoh, dan kembali ke yang disertakan kalau gagal.
- **Perubahan dari pemain** (`edit` di `assistant.ts`) menjadi berkas build baru di folder data aplikasi. File PoB tidak pernah ditulis. Selama `editedAt` lebih baru dari file PoB, versi aplikasi yang dipakai.
- **Layar tidak punya akses apa pun** selain metode yang tercantum di `app/main/contract.ts`. Halamannya tidak bisa membuka alamat sendiri, dan semua permintaan jaringan dari jendela diblokir.
- **Satu-satunya permintaan internet** ada di `app/data/build-links.ts`: membaca build dari link yang ditempel pemain. Alamatnya disusun aplikasi dari daftar situs yang mendokumentasikan alamat bacanya untuk program.
- **Impor ditinjau dulu.** `previewImport` di `assistant.ts` membuka build lain sebentar di mesin dan menyimpannya; `applyImport` menerapkan yang ditinjau itu, dan menolak kalau karakternya berubah sesudahnya. Berkas ekspor ditulis tanpa pernah menimpa (`flag: "wx"`).

## Letak setiap bagian

| Folder | Isi |
|---|---|
| `engine/host/` | `pobhost.c`: menjalankan skrip Lua dengan LuaJIT milik PoB |
| `engine/lua/` | Semua yang bisa diminta dari PoB, lihat tabel berikutnya |
| `app/core/` | Aturan murni tanpa mesin, disk, atau layar. Batas angkanya di `thresholds.json` |
| `app/engine/` | `client.ts` satu proses, `service.ts` antrean dan nyala ulang, `guard.ts` salinan PoB |
| `app/data/` | `pob-files.ts` mencari PoB dan build, `build-links.ts` membaca link build, `game-log.ts` mencari dan membaca log game, `store.ts` data pemain |
| `app/claude/` | Alat dan jawaban untuk aplikasi Claude, dan isi ekstensinya |
| `app/assistant.ts` | Seluruh aplikasi tanpa jendela |
| `app/crafts.ts` | Saran craft di latar belakang |
| `app/planner.ts` | Isi passive tree dan arah build untuk karakter yang terbuka, dihitung sekali sampai karakternya berubah |
| `app/logbook.ts` | Catat otomatis: mengikuti log game selama karakternya memakainya |
| `app/quick.ts` | Putusan kilat tanpa jendelanya: membaca clipboard sekali dan meminta putusannya |
| `app/main/` | Jendela Electron, clipboard, dan izin untuk layar. `quick-boxes.ts` kotak putusan di atas game |
| `app/ui/` | Layar dan gaya. `side.tsx` kolom karakter, `opening.tsx` dan `tree.ts` layar loading, `motion.tsx` semua yang bergerak, `passives/` gambar passive tree |
| `packaging/tampilan/` | Skrip Blender untuk gambar di `app/ui/assets` dan logonya |
| `scripts/` | Persiapan, build, paket, gambar dokumentasi, dan ikon |
| `tests/` | Tes. Namanya menunjukkan bagiannya: `window-*` memakai jendela asli yang tersembunyi |

## Mesin

Setiap baris adalah satu JSON: `{ id, method, params }`, dijawab `{ id, result }` atau `{ id, error }`.

| Metode | Berkas | Gunanya |
|---|---|---|
| `hello`, `collect` | `api.lua` | Versi PoB, dan membersihkan memori |
| `loadBuild` | `api.lua` | Membuka build dengan skill dan musuh pilihan pemain |
| `skillDps` | `api.lua` | DPS setiap skill |
| `compareItem` | `api.lua`, `flasks.lua` | Memasang item di setiap slot yang cocok, dengan hitungan penuh |
| `craftTargets`, `craftBases`, `craftPool`, `craftEssences`, `craftRunes`, `craftNames` | `craft.lua`, `api.lua` | Apa yang bisa berubah di sebuah item |
| `tryCrafts` | `craft.lua` | Mencoba banyak perubahan item dengan hitungan cepat |
| `gearDetails`, `searchData` | `lookup.lua` | Rincian gear dan pencarian di data PoB, untuk Claude |
| `tradeSlot` | `trade.lua` | Nomor stat dan kategori di situs trade |
| `levelUp`, `tryLevelUp` | `levelup.lua` | Passive dan support gem yang dekat, level skill gem utama, dan percobaannya |
| `findPassives` | `levelup.lua` | Passive menurut nama atau efeknya |
| `passiveTree` | `tree.lua` | Seluruh passive tree: letak, garis, isi, dan yang sudah diambil |
| `editBuild` | `edit.lua` | Menerapkan perubahan pemain, dan mengembalikan build barunya |
| `describeBuild`, `findGems` | `edit.lua` | Isi layar Ubah karakter |
| `startOptions`, `newBuild` | `edit.lua` | Karakter baru |
| `inspectBuild` | `transfer.lua` | Isi build lain, tanpa menutup build yang terbuka |
| `lootFilter` | `filter.lua` | Kelas item, jenis defence, dan base yang cocok untuk karakter, untuk filter loot |
| `outlook` | `outlook.lua` | Berapa pukulan boss biasa yang bisa ditahan sekarang dan di Act berikutnya |
| `future` | `future.lua` | Karakter di level-level berikutnya dengan gear yang sekarang: DPS, life monster, dan pukulan boss yang bisa ditahan |
| `blendBuilds` | `blend.lua` | Karakter yang terbuka dengan beberapa bagian dari build lain, masing-masing dihitung sebagai build sendiri |
| `explainItem` | `explain.lua` | Apa yang dilakukan setiap baris di item lama dan item baru, untuk satu slot, dengan hitungan cepat |
| `emptySlots` | `card.lua` | Karakter dengan satu slot kosong, untuk setiap slot yang diminta: DPS dan max hit |
| `plannerFile` | `transfer.lua` | Berkas `.build` untuk build planner di game, dibuat modul milik PoB |

Hitungan cepat memakai `GetMiscCalculator` milik PoB dan butuh sekitar 3 sampai 20 ms, tergantung karakternya. Hitungan penuh butuh 0,3 sampai 1,5 detik karena build-nya dibuka lagi setelahnya. Tesnya memastikan keduanya memberi angka yang sama.

Cek item dan Putusan kilat menampilkan hitungan cepat dulu (`glance`, `compareItem` dengan `quick`), lalu memastikannya dengan hitungan penuh. Yang cepat hanya menjawab kalau pasti: untuk senjata jenis lain, item yang memberi skill, dan jewel dengan radius, ia tidak menjawab dan hitungan penuh yang ditunggu. Kotak putusan menunggu 0,6 detik sebelum memastikan, supaya item berikutnya tidak tertahan: mesin tidak bisa disela.

Setelah putusannya ada, `explainItem` menghapus setiap baris efek satu per satu dan menghitung lagi, sekitar 10 ms per baris. `core/explain.ts` memilih baris yang menjelaskan paling sedikit separuh perubahannya; kalau tidak ada, tidak ada yang ditulis. Hanya slot terbaik yang dijelaskan, dan hanya kalau hitungan cepat pasti benar. Batasnya di `cause` di `thresholds.json`.

## Passive tree dan arah build

- `core/passive-tree.ts` mencari jalan terpendek seperti PoB. Tesnya membandingkan jarak semua passive dengan milik PoB.
- `core/build-plan.ts` memilih langkah satu per satu: yang paling menaikkan per poin, dari notable dalam jarak 9 poin dan passive kecil di sebelahnya. Mesin menilai kumpulan passive tanpa membuka ulang build, dan yang dulu kecil nilainya tidak dicoba lagi. Tiga arah untuk 20 poin selesai dalam sekitar 2 detik.
- Kenaikan diukur dengan logaritma supaya bisa dijumlahkan. Ketahanan adalah rata-rata perubahan max hit dan `TotalEHP`. Bobot setiap arah ada di `thresholds.json`.
- Rencana yang dipilih tersimpan di karakter (`plan`). `follow()` memeriksa apakah pemain masih mengikutinya; kalau tidak, atau gear dan gem berganti, `assistant.ts` menghitung sisanya lagi.
- `core/future.ts` memilih level yang dihitung untuk Mesin waktu dan mengartikan angkanya. `forecasting.ts` mencari jalan passive-nya dulu, lalu tiga level setiap kali layar meminta.
- `core/dissect.ts` menentukan bagian mana yang berbeda antara dua build, campuran apa yang dihitung PoB, dan porsi masing-masing. `dissecting.ts` menjalankannya tiga campuran setiap kali layar meminta. Kalau semua bagian ditukar, hasilnya harus sama persis dengan build yang lain; itu yang dijaga tesnya.
- `core/rearrange.ts` mencari tempat yang lebih baik untuk poin yang sudah dipakai. Mesin mengukur nilai setiap passive satu per satu, ribuan pohon disusun dari angka itu (sebagian diperbaiki sedikit demi sedikit, sebagian dari nol), lalu mesin menghitung sungguhan calon terbaiknya. Yang menang menjadi titik awal putaran berikutnya. Yang dikembalikan selalu bisa dilepas satu per satu sebelum yang baru diambil.
- `rearranging.ts` menjalankannya sepotong demi sepotong, sekitar 0,4 detik setiap kali layar meminta kelanjutannya. Jadi pencarian berhenti sendiri kalau layarnya ditutup, dan item yang disalin pemain didahulukan. Hasil akhirnya dibuka sebagai build sungguhan sebelum ditampilkan.
- `ui/passives/`: `camera.ts` letak dan zoom, `draw.ts` gambarnya di satu canvas, `tree-view.tsx` mouse dan tombolnya. Pohonnya hanya digambar ulang kalau ada yang berubah. Yang bergerak ada di canvas kedua di atasnya, dan dihitung kartu grafis: `flow.ts` jalan cahayanya, `light.ts` mesinnya (cahaya, bloom, batu yang tersinari), dan `shaders.ts` yang dijalankan di kartu grafis. Hanya selama jendelanya dipakai. Tidak ada gambar milik game.

## Kartu karakter

- `core/card.ts` menentukan isinya: urutan gear, stat mana yang ditulis dan cara menyingkatnya, gambar untuk tiap jenis item, dan sumbangan tiap gear. `carding.ts` meminta dua slot setiap kali layar meminta, jadi kartunya tampil dulu dan labelnya menyusul. `core/card-labels.ts` mencari tempat untuk nama passive supaya tidak ada yang bertumpuk.
- `ui/card/` menggambarnya di canvas 2400 × 1350: `art.ts` daftar lukisan dan warnanya, `draw.ts` tata letaknya, `tree.ts` jalan di passive tree, dan `pen.ts` tulisan dan tanda kecil. Yang ditampilkan, disalin, dan disimpan adalah canvas yang sama.
- Lukisan dan ikonnya dibaca proses utama (`cardPicture`), karena canvas yang memuat gambar dari berkas tidak bisa disalin. Proses utama juga yang menulis ke clipboard, hanya saat tombolnya ditekan, dan menyimpan berkasnya tanpa pernah menimpa.
- Gambarnya dibuat dengan `packaging/kartu/`. Di sana juga dicatat dari mana setiap lukisan berasal.

## Putusan kilat

- `engine/lua/watch.lua` berjalan di `pobhost.exe` tersendiri, hanya selama sakelarnya menyala. Dua puluh kali per detik ia menanyakan nomor urut clipboard ke Windows, tanpa membuka clipboard. `copies.lua` memutuskan apakah salinan itu dari game: jendelanya di depan, dan clipboard tidak diisi program lain.
- Yang dikirim ke aplikasi hanya satu baris, `game <x> <y>` atau `other`. `engine/copies.ts` membacanya, dan `quick.ts` membaca clipboard satu kali untuk setiap `game`.
- Ctrl+C kedua di item yang sama, selama kotaknya menawarkannya, menyimpannya ke Rak. Setiap tekanan tetap satu kali baca.
- Ctrl+Shift+C (`WEAR_KEY`) didaftarkan lewat `globalShortcut` milik Electron, jadi Windows hanya memberi tahu tentang kombinasi itu. `quick-boxes.ts` mendaftarkannya hanya selama game di depan dan `quick.ts` punya item yang bisa dipasang, supaya program lain tetap punya tombolnya. `assistant.wear()` mencatatnya, dan `unwear()` hanya membatalkan kalau belum ada perubahan lain.
- `quick.ts` hanya menghitung item terakhir kalau beberapa disalin berurutan. Item itu disimpan sampai ada salinan lain, jadi membuka jendela aplikasi tidak membaca clipboard lagi.
- `main/quick-boxes.ts` memegang jendelanya: tanpa fokus, ditembus klik, dan disembunyikan setelah enam detik. Halamannya (`ui/quick.tsx`) hanya bisa menerima isi kotak, tidak bisa meminta apa pun.

## Catat otomatis

- `core/game-log.ts` mengubah satu baris log menjadi kejadian, atau membuangnya. Log juga memuat chat, jadi polanya harus persis sama dengan baris milik game. Baris chat selalu diawali nama pengirimnya, sehingga tidak bisa menirunya.
- `progressOf()` menyimpulkan level, act, dan poin quest untuk satu nama. Baris area tidak menyebut nama, jadi hanya dipakai kalau sesi bermainnya (di antara dua login) jelas milik karakter itu. Kode areanya dari `Data/WorldAreas.lua` di PoB, dan tesnya memeriksa semuanya.
- `data/game-log.ts` mencari `logs/Client.txt` di Steam dan versi tanpa Steam, lalu membaca yang baru saja. `logbook.ts` melihatnya setiap dua detik.
- `assistant.ts` mencatat lewat `edit` yang sama dengan tombol pemain, jadi Batalkan, riwayat, dan rencana ikut jalan. `readTo` di karakter mengingat sampai mana log sudah dicatat, supaya yang dibatalkan tidak tercatat lagi.
- Poin yang belum dicatat = level − 1 + poin quest di log − `spentPoints`, dengan cara PoB menghitung passive di weapon set.

## Filter loot

`filter.lua` mengumpulkan fakta dari PoB, dan `core/loot-filter.ts` menulis berkasnya. Satu nama yang tidak dikenal game membuat seluruh berkas ditolak, jadi armour dikenali dari angka defence-nya, dan nama base hanya dipakai untuk senjata dan flask. Tesnya membaca berkasnya kembali menurut [aturan resmi](https://www.pathofexile.com/item-filter/about) dan mencocokkan item contoh. Tidak pernah ada blok `Hide`.

## Aturan yang memilih

Aturan di `app/core/` tidak memanggil mesin. Yang butuh percobaan ditulis sebagai *generator*: ia meminta daftar percobaan, menerima hasilnya, lalu meminta lagi atau selesai.

```ts
const plan = await followPlan(planLevelUp(data, focus, tier), (trials) => service.tryLevelUp(trials));
```

Dengan begitu aturannya bisa dites dengan mesin tiruan, dan `followPlan` memecah permintaan supaya cek item pemain bisa masuk di antaranya.

| Berkas | Memutuskan |
|---|---|
| `verdict.ts` | PAKAI, TERGANTUNG, LEWATI, atau SIMPAN |
| `explain.ts` | Kenapa putusannya begitu, dan peringatan mana |
| `craft.ts` | Langkah craft, dengan aturan currency di `craft-rules.json` |
| `trade.ts` | Pencarian di situs trade |
| `levelup.ts` | Passive, support gem, dan level skill gem berikutnya |
| `next.ts` | Tiga hal di "Berikutnya" |
| `outlook.ts` | Siap atau belum ke Act berikutnya |
| `loot-filter.ts` | Isi berkas filter untuk game |
| `health.ts` | Isi Periksa aplikasi, dan laporannya |
| `history.ts` | Apa yang berubah di antara dua versi |

## Tampilan

- **Kerangka:** `app.tsx` menaruh kolom karakter di kiri, menu di atas, dan satu layar di bawahnya. Di bawah 760 px kolomnya jadi satu baris di atas.
- **Gambar batu dan emas** dirender sekali di Blender dan ikut di dalam program. Label dan tombol adalah `border-image` di `styles.css`.
- **Gerak** lewat `play` di `motion.tsx`: hanya saat ada yang berubah, mengikuti jam, dan langsung selesai kalau gerakan dimatikan di Windows. Saat diam tidak ada yang digambar.
- **Layar loading** menyatukan gambar gelap dan terang di WebGL. Sejauh mana cahayanya ditentukan `advance` di `tree.ts` dari dua hal: mesin siap (`pob.kind`) dan karakter siap (`isReady`). Nama karakternya datang dari `View.activeName`, yang sudah diketahui sebelum mesinnya menyala. Tanpa WebGL gambarnya diam.
- **Huruf** Alegreya SC, Barlow, dan Barlow Condensed ikut sebagai berkas, karena jendelanya tidak punya internet.

## Data pemain

Di `%APPDATA%\Asisten PoE2`:

| Berkas | Isi |
|---|---|
| `state.json`, `state.bak.json` | Karakter, Rak, resource, dan pilihan, dengan cadangan versi sebelumnya |
| `history/<id>.jsonl` | Satu baris untuk setiap versi karakter |
| `builds/<id>.xml` | Build terakhir yang bisa dibaca, atau yang diubah di aplikasi |
| `builds/<id>.batal.json` | Versi sebelum sepuluh perubahan terakhir |
| `craft-rules.json` | Aturan currency yang dimasukkan pemain, kalau ada |
| `jendela.json` | Ukuran dan posisi jendela, dan pilihan Putusan kilat |
| `pob/<versi>/` | Salinan PoB yang lebih baru dari yang disertakan, kalau ada |
| `claude.json` | Kunci untuk ekstensi Claude, hanya selama izinnya menyala |

`state.json` punya nomor `schema`. Bidang baru dibuat opsional supaya data lama tetap terbaca. Versi lama menolak membuka data dengan schema yang lebih baru.

## Tes

`npm test` menjalankan semuanya dengan mesin PoB asli. Tidak ada tes yang memakai internet, data pemain, atau folder PoB pemain: `tests/assistant-helpers.ts` membuat komputer tiruan di folder sementara.

Satu berkas saja:

```powershell
node_modules/node/bin/node.exe --test tests/levelup.test.ts
```

Skrip di `tests/fixtures/*-probe.lua` menambah metode untuk tes, misalnya memasang item seperti di jendela PoB lalu menyimpan build-nya. Itu yang membuktikan angka aplikasi sama dengan PoB.

## Setelah patch game

1. Perbarui PoB, lalu buka aplikasinya. Versi barunya dicoba dulu dengan build contoh. Setelah `npm run setup` dan `npm run package`, versi itu juga ikut di dalam paket.
2. Cek setiap sumber di `app/core/craft-rules.json`, lalu ubah `patch` dan `checked`.
3. Untuk mengembangkan dengan PoB baru, jalankan lagi `npm run setup` dan `npm test`. Nomor versi PoB di tes perlu ikut diganti.
4. Kalau stat di situs trade berubah, `Data/TradeSiteStats.lua` milik PoB yang membawanya.
