// Periksa aplikasi: what works, looked at again and again while it is open, so that the player can try things in the game.
import { useEffect, useState } from "preact/hooks";
import { type Health, listChecks, STATE_NAMES } from "../core/health.ts";
import type { View } from "../core/types.ts";
import { api } from "./bridge.ts";

const EVERY = 1500;

export function HealthPanel({ view, onClose }: { view: View; onClose: () => void }) {
  const [health, setHealth] = useState<Health | null>(null);
  const [isCopied, setCopied] = useState(false);
  useEffect(() => {
    let isCurrent = true;
    const look = () => void api.health().then((health) => isCurrent && setHealth(health), () => {});
    look();
    const timer = setInterval(look, EVERY);
    return () => {
      isCurrent = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <section class="panel" aria-labelledby="health-title">
      <h2 id="health-title">Periksa aplikasi</h2>
      <p>Biarkan ini terbuka, lalu coba di game: tekan Ctrl+C di atas item, atau naik level. Barisnya berubah sendiri kalau sudah jalan.</p>
      {health && (
        <ul class="checks">
          {listChecks(view.pob, health).map(({ name, state, text }) => (
            <li key={name}><span class={`standing ${state}`}>{STATE_NAMES[state]}</span><span><b>{name}</b> {text}</span></li>
          ))}
        </ul>
      )}
      <div class="row">
        <button onClick={() => void api.copyReport().then(() => setCopied(true))}>{isCopied ? "Tersalin" : "Salin laporan"}</button>
        <button onClick={() => void api.openLink("pob-release")}>Buka halaman unduhan PoB</button>
        <button class="link" onClick={onClose}>Tutup</button>
      </div>
      <p class="dim small">Laporannya hanya berisi yang tampil di sini, versi aplikasi, dan versi Windows. Tidak ada nama karakter atau folder.</p>
    </section>
  );
}
