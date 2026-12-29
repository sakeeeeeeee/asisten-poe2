// What the player reads when something does not work: the cause, and what to do next.
import { AppError } from "./errors.ts";
import type { Direction, Enemy, Focus, SlotVerdict } from "./types.ts";

export const FOCUS_NAMES: Record<Focus, string> = { seimbang: "Seimbang", tahan: "Lebih tahan", sakit: "Lebih sakit" };
export const DIRECTION_NAMES: Record<Direction, string> = { sakit: "Sakit dulu", dua: "Dua-duanya", tahan: "Tahan dulu" };

const MESSAGES: Record<string, string> = {
  not_an_item: "Teks ini bukan item. Tekan Ctrl+C saat kursor ada di atas item dalam game, lalu coba lagi.",
  unknown_base: "PoB belum mengenal jenis item ini. Yang bisa dicek: senjata, off-hand, armour, ring, amulet, belt, jewel, flask, dan charm. Kalau itu gear baru dari patch terakhir, pasang Path of Building PoE2 yang terbaru. Aplikasi memakainya sendiri setelah dibuka lagi.",
  unidentified: "Item ini belum diidentifikasi, jadi efeknya belum diketahui. Identifikasi dulu di game, lalu tekan Ctrl+C lagi.",
  internal: "PoB gagal menghitung item ini. Item lain tetap bisa dicek.",
  engine_stopped: "Mesin hitung berhenti saat mencoba ini, lalu dinyalakan lagi. Coba sekali lagi; item lain tetap bisa dicek.",
  bad_build: "PoB tidak bisa membuka build ini. Buka karaktermu di PoB, simpan lagi, lalu coba lagi.",
  not_a_build_code: "Ini bukan build PoE2. Yang bisa dibaca: kode dari PoB (Import/Export Build, Generate, lalu Copy), link pobb.in atau poe2db.tw, dan berkas build PoB.",
  poe1_build: "Ini build untuk Path of Exile pertama. Aplikasi ini hanya untuk PoE2.",
  unknown_link: "Link dari situs ini tidak bisa dibuka aplikasi. Buka linknya di browser, salin kode PoB-nya di sana, lalu tempel kodenya di sini. Yang bisa langsung: pobb.in dan poe2db.tw.",
  link_missing: "Tidak ada build di link itu. Mungkin sudah dihapus, atau linknya terpotong saat disalin.",
  no_internet: "Situsnya tidak bisa dibuka sekarang. Periksa internetmu lalu coba lagi, atau buka linknya di browser dan salin kode PoB-nya ke sini.",
  unreadable_build: "Build ini tidak bisa dibuka mesin hitung. Mungkin isinya terpotong saat disalin, atau dibuat dengan versi PoB yang lebih baru.",
  old_tree: "Build ini memakai passive tree dari patch lama, yang tidak ada di aplikasi ini. Cari versi build yang sudah diperbarui untuk patch sekarang.",
  old_preview: "Ringkasan ini sudah tidak berlaku. Baca lagi build-nya, lalu coba sekali lagi.",
  unreadable_file: "Berkas itu tidak bisa dibaca. Pilih berkas build dari PoB, yang berakhiran .xml.",
  unreadable_picture: "Gambar itu tidak bisa dibaca. Pilih berkas PNG, JPG, atau WebP yang tidak lebih dari 40 MB.",
  file_exists: "Sudah ada berkas dengan nama itu, dan aplikasi ini tidak pernah menimpa berkas. Simpan lagi dengan nama lain.",
  cannot_save: "Berkasnya tidak bisa disimpan di sana. Pilih folder lain, lalu coba lagi.",
  no_plan: "Pilih dulu arah build-mu di Naik level.",
  no_route: "Arah itu tidak tersedia untuk karaktermu sekarang. Pilih arah lain.",
  no_planner: "PoB yang dipakai aplikasi belum bisa membuat berkas untuk game. Kode dan berkas PoB tetap bisa dibuat.",
  bad_params: "Pilihan itu tidak dikenal.",
  no_build: "Pilih dulu karaktermu di Karakterku.",
  no_skill: "Pilih dulu skill utamamu di Karakterku.",
  no_pob: "Path of Building PoE2 belum siap dipakai.",
  pob_failed: "Path of Building yang terpasang tidak bisa dijalankan. Buka PoB sekali. Kalau di sana juga error, pasang ulang, lalu periksa lagi.",
  bad_resources: "Jumlah harus angka bulat, 0 atau lebih.",
  old_rules: "Aturan di file ini lebih lama dari yang sedang dipakai, jadi tidak dimasukkan.",
  bad_craft_options: "Pilihan itu tidak dikenal. Patch ditulis seperti 1.0.1.",
  bad_slot: "Slot itu tidak ada di karaktermu sekarang. Pilih slot lain.",
  bad_budget: "Batas belanja harus angka bulat, 1 atau lebih, atau dikosongkan.",
  old_suggestion: "Saran itu sudah berubah. Lihat lagi langkah yang tampil sekarang.",
  superseded: "Karaktermu baru saja berubah. Coba sekali lagi.",
  bad_change: "Perubahan itu tidak bisa dicatat di karaktermu yang sekarang. Lihat lagi yang tampil di layar, lalu coba lagi.",
  no_game_log: "Log Path of Exile 2 tidak ditemukan di laptop ini. Pilih sendiri berkas Client.txt, di folder logs milik game.",
  no_players: "Belum ada baris naik level di log itu. Naik satu level dulu di game, lalu cari lagi.",
  nothing_to_undo: "Tidak ada perubahan yang bisa dibatalkan.",
  changed_since: "Sejak itu ada perubahan lain di karaktermu. Batalkan lewat aplikasi, di atas layar Karakterku.",
};

export function messageFor(error: unknown): string {
  // Has a sentence for the player already.
  if (error instanceof AppError && error.code === "refused") return error.message;
  if (error instanceof AppError && error.code === "bad_rules")
    return `File ini tidak bisa dipakai sebagai aturan currency (${error.message}). Aturan yang lama tetap dipakai.`;
  const known = error instanceof AppError ? MESSAGES[error.code] : undefined;
  return known ?? "Ada yang tidak beres di aplikasi ini. Coba lagi, atau tutup lalu buka lagi aplikasinya.";
}

export const verdictText = ({ verdict, keepUntilLevel }: SlotVerdict): string =>
  verdict === "SIMPAN" ? `SIMPAN sampai level ${keepUntilLevel}` : verdict;

/** With something in the way of using the item its score says nothing. */
export const hasScore = ({ verdict, lostOnScore, hasNoScore }: SlotVerdict): boolean => !hasNoScore && (verdict !== "LEWATI" || lostOnScore);

const date = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const day = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** From "2026-12-25" to "25 Des 2026". */
export const formatDay = (date: string): string => day.format(new Date(date));

/** For example "25 Des 2026, 21.11". */
export const formatDate = (time: number): string => date.format(time);

/** Against whom the numbers are, as the player reads it. */
export const describeEnemy = ({ kind, level }: Enemy) =>
  `${{ None: "monster biasa", Boss: "boss biasa", Pinnacle: "Pinnacle boss", Uber: "Uber boss" }[kind]} level ${level}`;
