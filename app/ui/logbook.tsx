// Catatan otomatis: lets the player choose who they are in the log of the game, and says which points are not written down yet.
import { useState } from "preact/hooks";
import { formatDate } from "../core/messages.ts";
import type { CharacterView, PlayersAnswer } from "../core/types.ts";
import { api } from "./bridge.ts";
import { ErrorText, useAnswer } from "./parts.tsx";

export function LogbookPanel({ character: { logbook, info }, onClose }: { character: CharacterView; onClose: () => void }) {
  const [found, setFound] = useState<PlayersAnswer | null>(null);
  const [isSearching, setSearching] = useState(false);
  const [error, run, isBusy] = useAnswer();
  const search = async () => {
    setSearching(true);
    setFound(await api.findPlayers().catch((): PlayersAnswer => ({ ok: false, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." })));
    setSearching(false);
  };
  const point = async () => (await api.chooseLogFile()) && search();
  return (
    <section class="panel" aria-labelledby="logbook-title">
      <h2 id="logbook-title">Catat otomatis dari game</h2>
      <p>Selama kamu main, game menulis log di laptopmu. Dari log itu aplikasi tahu kapan kamu naik level, masuk Act baru, dan dapat poin passive dari quest. Level dan Act-nya langsung dicatat, dan bisa kamu batalkan.</p>
      <p>Passive, gem, dan gear tidak ada di log, jadi tetap kamu catat sendiri.</p>
      <p class="dim small">Yang dipakai hanya baris tentang level, area, dan poin. Log itu juga memuat chat; barisnya dilewati, tidak disimpan, dan tidak dikirim ke mana pun. Log-nya tidak pernah diubah.</p>
      {logbook ? (
        <>
          <p>Yang diikuti: <b>{logbook.who}</b></p>
          <ErrorText>{logbook.problem}</ErrorText>
          <div class="row">
            {logbook.problem && <button onClick={point}>Pilih sendiri berkasnya</button>}
            <button disabled={isBusy} onClick={() => run(() => api.setLogbook(null))}>Berhenti mencatat otomatis</button>
            <button class="link" onClick={onClose}>Tutup</button>
          </div>
        </>
      ) : found?.ok ? (
        <>
          <h3 id="who-title">Yang mana kamu di game?</h3>
          <div class="list" role="group" aria-labelledby="who-title">
            {found.players.map(({ who, className, level, at }) => (
              <button key={who} disabled={isBusy} onClick={() => run(() => api.setLogbook(who))}>
                <span>{who}</span>
                <span class="dim">{className} level {level}</span>
                <span class="dim small end">{formatDate(at)}</span>
              </button>
            ))}
          </div>
          {!found.players.some(({ className }) => className === info.className || className === info.ascendClassName) && <p class="dim small">Tidak ada {info.className} di log ini. Naik satu level dulu di game, lalu cari lagi.</p>}
          <button class="link" onClick={onClose}>Batal</button>
        </>
      ) : (
        <>
          {found && <ErrorText>{found.message}</ErrorText>}
          <div class="row">
            <button class="main" disabled={isSearching} onClick={search}>{isSearching ? "Mencari…" : "Cari namaku di log"}</button>
            {found && <button onClick={point}>Pilih sendiri berkasnya</button>}
            <button class="link" onClick={onClose}>Batal</button>
          </div>
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

/** Points that the character has in the game and not here. openTree: null when the tree is on the screen already. */
export function SparePoints({ character: { logbook, plan }, openTree }: { character: CharacterView; openTree: (() => void) | null }) {
  const points = logbook?.sparePoints ?? 0;
  if (points === 0) return null;
  const next = plan?.steps.find(({ isDone }) => !isDone);
  return (
    <div class="last small" role="status">
      <span><b>{points} poin passive</b> belum dicatat di sini.{next && <> Berikutnya di rencanamu: <b>{next.name}</b>.</>}</span>
      {openTree && <button class="link" onClick={openTree}>Buka passive tree</button>}
    </div>
  );
}
