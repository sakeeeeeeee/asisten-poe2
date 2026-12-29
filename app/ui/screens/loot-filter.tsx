// Resource: an item filter for the game that fits the character.
import { useState } from "preact/hooks";
import type { CharacterView } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { ErrorText, useAnswer } from "../parts.tsx";

export function LootFilter({ character: { info } }: { character: CharacterView }) {
  const [error, run, isBusy] = useAnswer();
  const [saved, setSaved] = useState<string | null>(null);
  return (
    <section aria-labelledby="filter-title">
      <h2 id="filter-title">Filter loot untuk game</h2>
      <p>
        Berkas yang mewarnai item di tanah sesuai karaktermu. Yang paling menonjol: currency berharga, rare di slot yang paling perlu diperbaiki, dan uncut gem yang bisa
        menaikkan {info.mainSkill ?? "skill utamamu"}. Tidak ada yang disembunyikan: yang tidak cocok tetap terlihat, hanya kecil dan redup.
      </p>
      <button disabled={isBusy} onClick={() => run(async () => {
        setSaved(null);
        const answer = await api.saveBuild("filter");
        if (answer.ok && answer.path) setSaved(answer.path);
        return answer;
      })}>{isBusy ? "Membuat…" : "Simpan filter…"}</button>
      <ErrorText>{error}</ErrorText>
      {saved && (
        <div role="status">
          <p class="small path">Tersimpan: {saved}</p>
          <ol class="how">
            <li>Berkasnya tidak perlu dibuka, karena hanya game yang membacanya. Di game, tekan Esc, lalu buka <b>Options</b>, tab <b>Game</b>.</li>
            <li>Di <b>Item Filter</b>, klik tombol panah melingkar untuk memuat ulang daftarnya.</li>
            <li>Klik <b>None</b> atau nama filter lamamu, pilih <b>{saved.split(/[\\/]/).at(-1)!.replace(/\.filter$/, "")}</b>, lalu klik <b>Save</b>.</li>
          </ol>
        </div>
      )}
      <p class="dim small">
        Filternya untuk level {info.level} dan tidak berubah sendiri. Buat lagi setelah naik sekitar lima level, atau setelah ganti jenis senjata. Filter hanya melihat jenis, level, dan rarity
        item. Bagus tidaknya efeknya baru ketahuan setelah dicek di Cek item.
      </p>
    </section>
  );
}
