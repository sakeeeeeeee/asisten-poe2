// Periksa aplikasi: what works, what still waits for the game, and what to do when something does not.
import { formatDate } from "./messages.ts";
import type { PobStatus } from "./types.ts";

/** Times are null when it has not happened since the app was opened. */
export type Health = {
  /** hasUnknown: the player checked gear that this PoB does not know, so the game is probably newer. */
  data: { hasUnknown: boolean };
  quick: { isOn: boolean; problem: string | null; /** null: nobody looks. */ game: "closed" | "open" | "front" | null; copiedAt: number | null; shownAt: number | null };
  /** writtenAt: when the game last wrote to its log. notedAt: when the app last wrote something down from it. */
  log: { isOn: boolean; problem: string | null; writtenAt: number | null; notedAt: number | null };
  claude: { isAllowed: boolean; problem: string | null; readAt: number | null };
};

/** ok: it was seen working. waiting: nothing is wrong, but it has not been seen working. */
export type Check = { name: string; state: "ok" | "waiting" | "problem" | "off"; text: string };

export function listChecks(pob: PobStatus, { data, quick, log, claude }: Health): Check[] {
  const checks: Check[] = [pob.kind === "ok"
    ? { name: "Mesin hitung", state: "ok", text: `Jalan, dengan PoB ${pob.version}${pob.isBundled ? " yang ikut di aplikasi ini" : " yang kamu pasang"}.` }
    : { name: "Mesin hitung", state: "problem", text: "Path of Building belum siap. Ikuti langkahnya di layar utama." }];
  if (pob.kind === "ok") checks.push(data.hasUnknown
    ? { name: "Data game", state: "problem", text: `Kamu mengecek gear yang belum dikenal PoB ${pob.version}, jadi game-nya mungkin sudah di-update. Pasang PoB PoE2 yang terbaru, lalu buka lagi aplikasi ini.` }
    : { name: "Data game", state: "ok", text: "Setelah patch besar, pasang PoB PoE2 yang terbaru. Aplikasi ini memakainya sendiri begitu dibuka lagi." });

  if (!quick.isOn) checks.push({ name: "Putusan kilat", state: "off", text: "Mati. Nyalakan di bagian bawah Cek item." });
  else if (quick.problem) checks.push({ name: "Putusan kilat", state: "problem", text: quick.problem });
  else checks.push(
    quick.copiedAt !== null || quick.game === "open" || quick.game === "front"
      ? { name: "Game dikenali", state: "ok", text: quick.game === "closed" ? "Tadi terlihat. Sekarang game-nya tertutup." : "Path of Exile 2 terbuka dan dikenali." }
      : { name: "Game dikenali", state: "waiting", text: "Game belum terlihat. Buka Path of Exile 2 dan lihat baris ini lagi. Kalau tetap begini padahal game-nya terbuka, salin laporan di bawah." },
    quick.copiedAt !== null
      ? { name: "Ctrl+C di game", state: "ok", text: `Terakhir ${formatDate(quick.copiedAt)}.` }
      : { name: "Ctrl+C di game", state: "waiting", text: "Belum ada. Di game, arahkan kursor ke item, lalu tekan Ctrl+C." },
    quick.shownAt !== null
      ? { name: "Kotak putusan", state: "ok", text: `Terakhir tampil ${formatDate(quick.shownAt)}. Kalau kamu tidak melihatnya, pakai mode Windowed Fullscreen di game.` }
      : { name: "Kotak putusan", state: "waiting", text: "Belum tampil. Kotaknya muncul setelah Ctrl+C di atas item." });

  if (!log.isOn) checks.push({ name: "Catat otomatis", state: "off", text: "Mati. Nyalakan lewat “Catat otomatis dari game” di kolom karakter." });
  else if (log.problem) checks.push({ name: "Catat otomatis", state: "problem", text: log.problem });
  else checks.push(
    log.writtenAt !== null
      ? { name: "Log game", state: "ok", text: `Terbaca. Game terakhir menulisnya ${formatDate(log.writtenAt)}.` }
      : { name: "Log game", state: "waiting", text: "Sedang dibaca." },
    log.notedAt !== null
      ? { name: "Catat otomatis", state: "ok", text: `Terakhir mencatat ${formatDate(log.notedAt)}.` }
      : { name: "Catat otomatis", state: "waiting", text: "Belum ada yang dicatat sejak aplikasi dibuka. Naik level atau Act berikutnya akan tercatat sendiri." });

  checks.push(!claude.isAllowed ? { name: "Tanya Claude", state: "off", text: "Mati. Boleh dilewati." }
    : claude.problem ? { name: "Tanya Claude", state: "problem", text: claude.problem }
    : claude.readAt !== null ? { name: "Tanya Claude", state: "ok", text: `Terakhir dibaca ${formatDate(claude.readAt)}.` }
    : { name: "Tanya Claude", state: "waiting", text: "Belum ada yang dibaca Claude sejak aplikasi dibuka." });
  return checks;
}

export const STATE_NAMES: Record<Check["state"], string> = { ok: "Jalan", waiting: "Menunggu", problem: "Bermasalah", off: "Mati" };

/** To send to who helps. No names and no folders: only what the app itself says. */
export const writeReport = (checks: Check[], app: string, system: string): string =>
  [`Asisten PoE2 ${app}, ${system}`, ...checks.map(({ name, state, text }) => `[${STATE_NAMES[state]}] ${name}: ${text}`)].join("\n");
