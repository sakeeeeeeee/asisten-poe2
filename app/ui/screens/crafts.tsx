// What to do with the resources: at most three steps, and what to look for while playing.
import { useId, useState } from "preact/hooks";
import { formatDay } from "../../core/messages.ts";
import { percent } from "../../core/numbers.ts";
import thresholds from "../../core/thresholds.json" with { type: "json" };
import type { CraftView, GrindHint, Outcome, Suggestion, View } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { ErrorText, useAnswer, useDraft } from "../parts.tsx";

export function Crafts({ view, openBuy }: { view: View; openBuy: () => void }) {
  const { craft } = view;
  const { suggestions, status, done, hint, unreadable } = craft;
  const [error, run] = useAnswer();
  return (
    <>
      <div class="row craft-title">
        <h2>Langkah berikutnya</h2>
        <span class="dim small" role="status">{status === "busy" && suggestions.length > 0 ? "Menghitung ulang…" : ""}</span>
      </div>
      <p class="dim small">Paling banyak tiga. Yang hasilnya pasti didahulukan, lalu yang acak. Kerjakan satu, lalu catat item barunya lewat Cek item.</p>
      {craft.rules.isOutdated && <Outdated craft={craft} />}
      {done && (
        <div class="card">
          <b>{done.what}</b>
          <p>{done.next}</p>
          <button onClick={() => api.undoDone()}>Batalkan</button>
        </div>
      )}
      {suggestions.map((suggestion, index) => (
        <Step key={suggestion.id} number={index + 1} suggestion={suggestion} onDone={() => run(() => api.markDone(suggestion.id))} />
      ))}
      <ErrorText>{error}</ErrorText>
      {suggestions.length === 0 && <NoSteps craft={craft} buySlot={view.trade.suggestedSlot} openBuy={openBuy} />}
      {(unreadable.worn.length > 0 || unreadable.shelf.length > 0) && (
        <div class="card">
          <b>Sebagian item tidak bisa dihitung</b>
          <p>Tempat kosongnya tidak terbaca, jadi hanya rune yang dicoba di item ini.</p>
          {unreadable.shelf.length > 0 && (
            <p>
              Di Rak: {unreadable.shelf.join("; ")}. Nyalakan Advanced Mod Descriptions di pengaturan game, salin lagi item itu, lalu pakai Ganti versi
              di Rak.
            </p>
          )}
          {unreadable.worn.length > 0 && <p>Yang kamu pakai: {unreadable.worn.join("; ")}. Impor karaktermu dari akunmu di PoB, lalu Save.</p>}
        </div>
      )}
      {hint && <Hint hint={hint} />}
      <Settings craft={craft} />
    </>
  );
}

function NoSteps({ craft: { status, problem }, buySlot, openBuy }: { craft: CraftView; buySlot: string | null; openBuy: () => void }) {
  const [title, text] = status === "empty" ? ["Resource belum diisi", "Tulis dulu jumlah currency, essence, atau rune yang kamu punya. Kira-kira saja boleh."]
    : status === "busy" ? ["Menghitung…", "Mencoba semua kemungkinan di gear dan Rak-mu. Biasanya beberapa detik."]
    : problem ? ["Saran belum bisa dihitung", problem]
    : ["Belum ada langkah yang berguna", "Dengan resource ini, tidak ada yang menaikkan nilai minimal 1%. Simpan dulu, dan lanjutkan grinding."];
  return (
    <div class="card" role="status">
      <b>{title}</b>
      <p>{text}</p>
      {status === "ready" && !problem && buySlot && <button class="link" onClick={openBuy}>Lihat pilihan beli untuk {buySlot}</button>}
    </div>
  );
}

function Outdated({ craft: { rules, gamePatch } }: { craft: CraftView }) {
  return (
    <div class="card">
      <b class="TERGANTUNG">Aturan dari patch lama</b>
      <p>Kamu memilih patch {gamePatch}, tapi aturannya dari patch {rules.patch}. Cek dulu di game. Langkah yang bisa merusak item disembunyikan.</p>
    </div>
  );
}

const FACTS = { now: "Sekarang", result: "Hasil", cost: "Biaya", risk: "Risiko", stop: "Berhenti" } as const;

function Step({ number, suggestion, onDone }: { number: number; suggestion: Suggestion; onDone: () => void }) {
  const { title, itemName, rarity, subtitle, score, facts, outcomes, kind } = suggestion;
  const [isOpen, setOpen] = useState(false);
  const id = useId();
  const isRisky = kind === "risky";
  return (
    <article class={`card step ${isRisky ? "risky" : ""}`}>
      <div class="row">
        <span class="no" aria-hidden="true">{number}</span>
        <h3 id={id}>{title[0]}<span class={rarity}>{itemName}</span>{title[1]}</h3>
        <span class={`end num score ${score.low > 0 ? "up" : ""}`}>
          Nilai {percent(score.low)}{score.high !== score.low && ` sampai ${percent(score.high)}`}
        </span>
      </div>
      <p class={`small ${isRisky ? "down" : "dim"}`}>{subtitle}</p>
      <dl class="facts num">
        {Object.entries(FACTS).map(([key, name]) => (
          <div key={key}><dt>{name}</dt><dd class={isRisky && key === "risk" ? "down" : ""}>{facts[key as keyof typeof FACTS]}</dd></div>
        ))}
      </dl>
      <div class="row">
        <button class={isRisky ? "" : "main"} aria-describedby={id} onClick={onDone}>Sudah kulakukan</button>
        {outcomes.length > 0 && (
          <button class="link" aria-describedby={id} aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>{isOpen ? "Tutup" : "Lihat"} kemungkinan</button>
        )}
      </div>
      {isOpen && <Outcomes outcomes={outcomes} />}
    </article>
  );
}

function Outcomes({ outcomes }: { outcomes: Outcome[] }) {
  const counted = outcomes.filter(({ isCounted, blocked }) => isCounted || blocked);
  const others = outcomes.filter((outcome) => !counted.includes(outcome));
  return (
    <>
      <table class="num outcomes">
        <thead><tr><th>Yang mungkin terjadi</th><th class="n">Nilai terendah</th><th class="n">Nilai tertinggi</th></tr></thead>
        <tbody>
          {counted.map(({ text, low, high, blocked }, index) => (
            <tr key={index}>
              <td>{text}</td>
              {blocked ? <td class="n dim" colSpan={2}>{blocked}</td> : <><td class="n">{percent(low)}</td><td class={`n ${high > 0 ? "up" : ""}`}>{percent(high)}</td></>}
            </tr>
          ))}
        </tbody>
      </table>
      {others.length > 0 && <p class="dim small">Tidak masuk nilai: {others.map(({ text }) => text).join("; ")}.</p>}
      <p class="dim small">Peluang tiap stat tidak diketahui, karena game tidak membukanya. Jumlah jenis stat di atas bukan peluang.</p>
    </>
  );
}

function Hint({ hint: { slot, worn, base, score, scoreWithStat, stats, uncounted } }: { hint: GrindHint }) {
  const isEnough = score > 0;
  return (
    <div class="card">
      <div class="row"><h3>Sambil grinding, cari ini</h3><span class="end dim small">tidak memakai resource</span></div>
      <p>
        Slot yang paling mudah diperbaiki: <b>{slot}</b>. <b>{base}</b> {isEnough ? "tanpa efek apa pun" : <>dengan <b>{stats[0]}</b> saja</>} sudah
        lebih baik dari {worn ? <b>{worn}</b> : "slot yang kosong"} (nilai {percent(isEnough ? score : scoreWithStat)}). Cari yang
        punya <b>{new Intl.ListFormat("id-ID", { type: "disjunction" }).format(stats)}</b>.
      </p>
      {uncounted === null && <p class="dim small">Efek seperti Movement Speed tidak masuk nilai. Cek dulu apa {worn} punya yang seperti itu.</p>}
      {uncounted !== null && uncounted.length > 0 && (
        <p class="dim small">Yang tidak masuk nilai di {worn}: {uncounted.join("; ")}. Pertimbangkan sendiri sebelum menggantinya.</p>
      )}
    </div>
  );
}

function Settings({ craft }: { craft: CraftView }) {
  const { rules, notAdvised, share, allowRiskyWorn } = craft;
  const [isOpen, setOpen] = useState(false);
  const [chosenShare, setShare] = useDraft<number>(share);
  const [isAllowed, setAllowed] = useDraft<boolean>(allowRiskyWorn);
  const [error, run, isBusy] = useAnswer();
  return (
    <>
      <div class="craft-settings">
        <label class="row small">
          Batas belanja
          <select value={chosenShare} onChange={(e) => {
            const share = Number(e.currentTarget.value) as CraftView["share"];
            setShare(share);
            void run(() => api.setCraftOptions({ share }));
          }}>
            {[10, 25, 50, 100].map((percent) => <option key={percent} value={percent}>{percent}% dari jumlah tiap currency</option>)}
          </select>
        </label>
        <label class="check">
          <input type="checkbox" checked={isAllowed} onChange={(e) => {
            const allowRiskyWorn = e.currentTarget.checked;
            setAllowed(allowRiskyWorn);
            void run(() => api.setCraftOptions({ allowRiskyWorn }));
          }} />
          <span>Tampilkan juga langkah yang bisa merusak gear yang sedang kupakai</span>
        </label>
      </div>
      <p class="dim small">
        {notAdvised && `Tidak disarankan: ${notAdvised}. `}
        {craft.isShelfCut && `Dari Rak hanya ${thresholds.craft.shelf} item dengan nilai terbaik yang dihitung. `}
        Aturan currency dari patch {rules.patch}, dicek {formatDay(rules.checked)}.
      </p>
      <div class="row small">
        <button class="link" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>{isOpen ? "Tutup" : "Lihat"} sumber</button>
        <button class="link" disabled={isBusy} onClick={() => run(() => api.chooseRulesFile())}>Masukkan aturan baru</button>
      </div>
      <ErrorText>{error}</ErrorText>
      {isOpen && (
        <ul class="sources small" aria-label="Sumber aturan">
          {rules.sources.map(({ resource, text, url }, index) => (
            <li key={resource}>
              <b>{resource === "augment" ? "Rune dan isi soket lain" : resource.endsWith(" of") ? `${resource} …` : resource}</b>
              <span>{text}</span>
              <button class="link" aria-label={`Buka sumber untuk ${resource}`} onClick={() => api.openLink(`craft-source:${index}`)}>{new URL(url).host}</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The patch that the player plays. Saves when they leave the field. */
export function GamePatch({ patch }: { patch: string }) {
  const [value, setValue] = useDraft(patch);
  const [error, run] = useAnswer();
  const save = () => value.trim() !== patch && run(() => api.setCraftOptions({ gamePatch: value.trim() || null }));
  return (
    <>
      <label class="row small dim">Patch game
        <input class="patch" value={value} onInput={(e) => setValue(e.currentTarget.value)} onChange={save} onKeyDown={(e) => e.key === "Enter" && save()} />
      </label>
      <ErrorText>{error}</ErrorText>
    </>
  );
}
