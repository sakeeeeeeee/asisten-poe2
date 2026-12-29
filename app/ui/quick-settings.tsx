// The switch for Putusan kilat, under Cek item: what it does, what the app reads for it, and where the box appears.
import { useEffect, useState } from "preact/hooks";
import { QUICK_PLACES, type QuickChoice, type QuickPlace, type QuickView, WEAR_KEY } from "../core/quick.ts";
import { api } from "./bridge.ts";
import { ErrorText } from "./parts.tsx";

export function QuickSettings() {
  const [quick, setQuick] = useState<QuickView | null>(null);
  useEffect(() => {
    const stop = api.onQuick(setQuick);
    void api.hello().then(({ quick }) => setQuick((newer) => newer ?? quick));
    return stop;
  }, []);
  if (!quick) return null;
  const { isOn, place, problem, isKeyTaken } = quick;
  const choose = (choice: Partial<QuickChoice>) => {
    // At once in the switch, and then as the app has it.
    setQuick({ ...quick, ...choice, problem: null });
    void api.setQuick({ isOn, place, ...choice }).then(setQuick);
  };
  return (
    <section aria-labelledby="quick-title">
      <h2 id="quick-title">Putusan kilat</h2>
      <p>Tekan Ctrl+C di atas item dalam game, dan putusannya muncul beberapa detik di atas game. Kamu tidak perlu pindah jendela. Tekan Ctrl+C sekali lagi untuk menyimpannya ke Rak.</p>
      <p>Kalau item itu kamu pasang, tekan <b>{WEAR_KEY.name}</b> di game, paling lama dua menit setelah Ctrl+C. Aplikasi mencatatnya sebagai gear-mu, dan item berikutnya dibandingkan dengan itu. Tekan sekali lagi untuk membatalkan.</p>
      <label class="check">
        <input type="checkbox" checked={isOn} onChange={(e) => choose({ isOn: e.currentTarget.checked })} />
        <span>Tampilkan putusan di atas game setelah Ctrl+C</span>
      </label>
      <ErrorText>{problem}</ErrorText>
      {isOn && isKeyTaken && <p role="status">{WEAR_KEY.name} sedang dipakai program lain. Catat gear-mu lewat tombol “Sudah kupakai” di Cek item, atau tutup program itu.</p>}
      {isOn && !problem && (
        <div class="row">
          <label class="row small dim">Letak
            <select value={place} onChange={(e) => choose({ place: e.currentTarget.value as QuickPlace })}>
              {Object.entries(QUICK_PLACES).map(([place, name]) => <option key={place} value={place}>{name}</option>)}
            </select>
          </label>
          <button onClick={() => api.showQuickPlace()}>Lihat letaknya</button>
        </div>
      )}
      <p class="dim small">
        Selama ini menyala, aplikasi memperhatikan kapan ada yang disalin. Isinya baru dibaca kalau kamu menyalinnya di Path of Exile 2, sekali untuk setiap Ctrl+C, dan
        hanya untuk menilai, menyimpan, atau mencatat item itu. Selain itu, clipboard hanya dibaca saat kamu membuka jendela aplikasi ini. {WEAR_KEY.name} hanya berlaku selama game di depan, dan
        tombol lain tidak dilihat.
      </p>
      <p class="dim small">Pakai mode Windowed atau Windowed Fullscreen di game. Aplikasi ini harus tetap terbuka, boleh diminimalkan.</p>
    </section>
  );
}
