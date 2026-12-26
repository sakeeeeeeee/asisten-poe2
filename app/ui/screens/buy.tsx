// Beli: a search on the official trade site for a slot that is hard to improve otherwise. The player buys.
import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { formatNumber, percent } from "../../core/numbers.ts";
import thresholds from "../../core/thresholds.json" with { type: "json" };
import {
  type NoTradePlan, TRADE_CURRENCIES, TRADE_TARGETS, type TradeAnswer, type TradeBudget, type TradeChoices, type TradeCurrency, type TradePlan,
  type View,
} from "../../core/types.ts";
import { api } from "../bridge.ts";
import { ErrorText, useAnswer } from "../parts.tsx";

/** Like the trade site compares it, so not rounded any further. */
const decimal = (value: number) => value.toLocaleString("id-ID", { maximumFractionDigits: 1 });

const DPS_NAMES = { physical: "Physical DPS", elemental: "Elemental DPS", total: "DPS" };

/** How many of the stats are shown. The search has more. */
const SHOWN = 5;

export function BuyScreen({ view, openResources }: { view: View; openResources: () => void }) {
  const { trade, character } = view;
  const [chosenSlot, setSlot] = useState<string | null>(null);
  const [target, setTarget] = useState<TradeChoices["target"]>(thresholds.trade.target as TradeChoices["target"]);
  const [wantsSpeed, setSpeed] = useState(trade.hasMovementSpeed);
  const slot = trade.slots.some((s) => s.slot === chosenSlot) ? chosenSlot : trade.suggestedSlot;
  const needsSpeed = slot === "Boots" && wantsSpeed;

  // The answer, with what it is for: until the next one has come, the old one is shown but cannot be opened.
  const key = JSON.stringify([slot, target, needsSpeed, character?.id, character?.savedAt, character?.skill, character?.focus, character?.league]);
  const [state, setState] = useState<{ key: string; slot: string; answer: TradeAnswer } | null>(null);
  useEffect(() => {
    if (!slot) return;
    let isCurrent = true;
    const show = (answer: TradeAnswer) => isCurrent && setState({ key, slot, answer });
    api.planTrade({ slot, target, needsSpeed }).then(show, () => show({ ok: false, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." }));
    return () => void (isCurrent = false);
  }, [key]);
  const isBusy = state?.key !== key;
  const answer = state?.slot === slot ? state.answer : null;
  const plan = answer?.ok ? answer.plan : null;

  const [first] = trade.budgets;
  const [typed, setTyped] = useState<{ currency: TradeCurrency; amount: string } | null>(null);
  const suggest = (currency: TradeCurrency) => String(trade.budgets.find((b) => b.currency === currency)?.amount ?? "");
  const { currency, amount } = typed ?? { currency: first?.currency ?? "exalted", amount: first ? suggest(first.currency) : "" };
  const isGood = amount.trim() === "" || (/^\d+$/.test(amount.trim()) && Number(amount) > 0 && Number.isSafeInteger(Number(amount)));
  const budget: TradeBudget | null = amount.trim() === "" ? null : { currency, amount: Number(amount) };

  return (
    <>
      <h1>Beli</h1>
      <p class="dim">Untuk slot yang susah diperbaiki sendiri. Aplikasi ini hanya menyiapkan pencariannya, dan kamu yang membeli.</p>
      <div class="wishes">
        <label>Slot
          <select value={slot ?? ""} onChange={(e) => setSlot(e.currentTarget.value)}>
            {!slot && <option value="">Memilih…</option>}
            {trade.slots.map((s) => <option key={s.slot} value={s.slot}>{s.slot}</option>)}
          </select>
        </label>
        <label>Lebih baik minimal
          <select value={target} onChange={(e) => setTarget(Number(e.currentTarget.value) as TradeChoices["target"])}>
            {TRADE_TARGETS.map((n) => <option key={n} value={n}>+{n}%</option>)}
          </select>
        </label>
        <label>Batas belanja
          <input class="amount" inputMode="numeric" value={amount} aria-invalid={!isGood} onInput={(e) => setTyped({ currency, amount: e.currentTarget.value })} />
        </label>
        <label>Currency
          <select value={currency} onChange={(e) => {
            const currency = e.currentTarget.value as TradeCurrency;
            setTyped({ currency, amount: suggest(currency) });
          }}>
            {(Object.keys(TRADE_CURRENCIES) as TradeCurrency[]).map((name) => <option key={name} value={name}>{TRADE_CURRENCIES[name]} Orb</option>)}
          </select>
        </label>
      </div>
      <ErrorText>{isGood ? null : "Isi dengan angka bulat, 1 atau lebih, atau kosongkan."}</ErrorText>
      <BudgetNote view={view} currency={currency} amount={amount.trim()} />
      {slot === "Boots" && (
        <label class="check">
          <input type="checkbox" checked={wantsSpeed} onChange={(e) => setSpeed(e.currentTarget.checked)} />
          <span>Harus ada Movement Speed, minimal {thresholds.trade.speed}%</span>
        </label>
      )}
      {character && character.info.level < thresholds.trade.level && (
        <div class="notice" role="note">
          <b>Trade baru terbuka kalau akunmu punya satu karakter level {thresholds.trade.level} atau lebih</b>
          <p>
            Karakter ini level {character.info.level}. Kalau belum ada karakter lain yang sudah level {thresholds.trade.level}, game akan menolak pembelianmu.
            Pencariannya tetap bisa dibuka untuk melihat-lihat.
          </p>
        </div>
      )}
      <article class="card" data-slot={slot} data-target={target} aria-busy={isBusy}>
        {!answer ? <div role="status"><b>Menghitung…</b><p>Mencari stat yang paling menaikkan nilai di slot ini. Biasanya beberapa detik.</p></div>
          : !answer.ok ? <ErrorText>{answer.message}</ErrorText>
          : "reason" in answer.plan ? <Nothing plan={answer.plan} />
          : (
            <Plan plan={answer.plan} rarity={trade.slots.find((s) => s.slot === slot)?.rarity ?? ""} target={target}>
              <Open key={slot} answer={answer} isReady={!isBusy && isGood} openResources={openResources}
                onOpen={() => api.openTrade({ slot: slot!, target, needsSpeed }, budget)} />
            </Plan>
          )}
      </article>
      <Guide />
    </>
  );
}

function BudgetNote({ view: { trade }, currency, amount }: { view: View; currency: TradeCurrency; amount: string }) {
  const own = trade.budgets.find((b) => b.currency === currency);
  return (
    <p class="dim small">
      {own && amount === String(own.amount) && `Batas belanja ${trade.share}% dari ${formatNumber(own.owned)} ${TRADE_CURRENCIES[currency]} Orb yang kamu catat. `}
      {trade.budgets.length === 0 && "Kamu belum mencatat Exalted, Divine, atau Chaos di Resource. "}
      {amount === "" ? "Kalau jumlahnya kosong, pencariannya tanpa batas harga." : "Ini batas, bukan harga pasar."}
    </p>
  );
}

const Nothing = ({ plan }: { plan: NoTradePlan }) => <div role="status"><b>Belum ada yang perlu dicari</b><p>{plan.reason}</p></div>;

type PlanProps = { plan: TradePlan; rarity: string; target: number; children: ComponentChildren };

function Plan({ plan: { slot, worn, wanted, weapon, level, required, warnings }, rarity, target, children }: PlanProps) {
  return (
    <>
      <div class="row">
        <h2>{worn ? <>Mengganti <span class={rarity}>{worn}</span></> : "Mengisi slot yang kosong"}</h2>
        <span class="end dim small num">level maksimal {level}</span>
      </div>
      {weapon ? (
        <>
          <p class="num">{DPS_NAMES[weapon.kind]} minimal <b>{decimal(weapon.least)}</b> di situsnya. Yang kamu pakai sekarang {decimal(weapon.now)}.</p>
          <p class="dim small">
            {weapon.kind === "total" ? "Untuk senjata, DPS lebih tepat daripada stat satu per satu." : "DPS jenis ini yang paling menaikkan nilai untuk skill utamamu."} Situs trade
            menghitungnya seolah-olah quality-nya 20%, jadi batasnya sudah dinaikkan supaya nilainya tetap minimal +{target}% apa adanya.
          </p>
        </>
      ) : (
        <>
          <p class="dim small">Yang tampil di situsnya punya gabungan stat ini, sampai perkiraan nilainya minimal +{target}%.</p>
          <table class="num" aria-label={`Stat yang dicari untuk ${slot}`}>
            <thead><tr><th>Stat yang dicari</th><th class="n">Kira-kira menambah nilai</th></tr></thead>
            <tbody>{wanted.slice(0, SHOWN).map(({ text, gain }) => <tr key={text}><td>{text}</td><td class="n">{percent(gain)}</td></tr>)}</tbody>
          </table>
          <p class="dim small">
            {wanted.length > SHOWN && `Dan ${wanted.length - SHOWN} stat lain. `}Angka stat yang lebih kecil menambah lebih sedikit.
          </p>
        </>
      )}
      {required.length > 0 && (
        <>
          <b>Harus ada</b>
          <ul>{required.map((text) => <li key={text}>{text}</li>)}</ul>
        </>
      )}
      {warnings.map((text) => <p key={text} class="small TERGANTUNG">{text}.</p>)}
      {children}
    </>
  );
}

type OpenProps = { answer: Extract<TradeAnswer, { ok: true }>; isReady: boolean; onOpen: () => ReturnType<typeof api.openTrade>; openResources: () => void };

function Open({ answer: { league, cannotOpen }, isReady, onOpen, openResources }: OpenProps) {
  const [error, run, isBusy] = useAnswer();
  return (
    <>
      {cannotOpen && <p>{cannotOpen}</p>}
      <div class="row open">
        <button class="main" disabled={!isReady || cannotOpen !== null || isBusy} onClick={() => run(onOpen)}>Buka di situs trade</button>
        {cannotOpen === null ? <span class="dim small">terbuka di browsermu, di league {league}</span>
          : !league && <button class="link" onClick={openResources}>Isi league di Resource</button>}
      </div>
      <ErrorText>{error}</ErrorText>
      <p class="dim small">Kalau hasilnya kosong, turunkan "Lebih baik minimal" atau naikkan batas belanjanya. Belum tentu ada yang menjualnya sekarang.</p>
    </>
  );
}

function Guide() {
  return (
    <>
      <h2 id="buy-guide">Cara membeli pertama kali</h2>
      <ol class="how" aria-labelledby="buy-guide">
        <li>Tekan tombol di atas. Situs trade resmi terbuka dengan pencarian yang sudah terisi. Kalau diminta, login dengan akun PoE-mu di situs itu.</li>
        <li>Pilih yang termurah yang masuk akal. Satu item yang jauh lebih murah dari yang lain sering salah harga atau umpan.</li>
        <li>Cek currency dan <b>Gold Fee</b> di kartunya. Gold Fee dibayar dengan gold-mu, di luar harga item.</li>
        <li>Tekan <b>Travel to Hideout</b> di kartu itu. Game membawamu ke hideout penjual, dan itemnya diberi bingkai ungu.</li>
        <li>
          <b>Sebelum membayar</b>, arahkan kursor ke item itu, tekan <b>Ctrl+C</b>, lalu buka Asisten PoE2. Beli hanya kalau putusannya <span class="PAKAI">PAKAI</span> dan
          harganya masih sama.
        </li>
      </ol>
      <p class="dim small">
        Cara membeli ini dari panduan pemain untuk patch 1.0, dicek 26 Des 2026. Syarat level {thresholds.trade.level} ditulis staf Grinding Gear Games di forum resminya, dicek 27 Des
        2026. Karakter Solo Self-Found tidak bisa trade.
      </p>
      <div class="row small">
        <button class="link" onClick={() => api.openLink("trade-guide")}>maxroll.gg</button>
        <button class="link" onClick={() => api.openLink("trade-guide-2")}>outputlag.com</button>
        <button class="link" onClick={() => api.openLink("trade-level")}>Forum resmi</button>
      </div>
    </>
  );
}
