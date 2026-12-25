// Naik level: which passives and support gems are worth most from here.
import { useEffect, useState } from "preact/hooks";
import { formatNumber, percent } from "../../core/numbers.ts";
import { type CharacterView, type LevelUpAnswer, type LevelUpPlan, type PassiveAdvice, SUPPORT_TIERS, type SupportAdvice, type Worth } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { Against, ErrorText } from "../parts.tsx";

export function LevelUpScreen({ character }: { character: CharacterView }) {
  const [tier, setTier] = useState<number | null>(null);
  const key = JSON.stringify([tier, character.id, character.savedAt, character.skill, character.focus, character.enemy]);
  const [state, setState] = useState<{ key: string; answer: LevelUpAnswer } | null>(null);
  useEffect(() => {
    let isCurrent = true;
    const show = (answer: LevelUpAnswer) => isCurrent && setState({ key, answer });
    api.planLevelUp(tier).then(show, () => show({ ok: false, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." }));
    return () => void (isCurrent = false);
  }, [key]);
  const isBusy = state?.key !== key;
  const answer = state?.answer;
  return (
    <div data-testid="naik-level" aria-busy={isBusy}>
      <div class="row">
        <h1>Naik level</h1>
        <span class="dim small" role="status">{isBusy && answer ? "Menghitung ulang…" : ""}</span>
      </div>
      <p class="dim">Yang paling menaikkan nilai dari posisimu sekarang, satu langkah saja. Untuk merencanakan pohon passive lengkap, tetap pakai PoB.</p>
      <Against character={character} />
      {!answer && <div class="card" role="status"><b>Menghitung…</b><p>Mencoba setiap passive di dekatmu dan setiap support gem yang cocok. Biasanya beberapa detik.</p></div>}
      {answer && !answer.ok && <ErrorText>{answer.message}</ErrorText>}
      {answer?.ok && (
        <>
          <Passives plan={answer.plan} />
          <Supports support={answer.plan.support} tier={tier} setTier={setTier} />
        </>
      )}
    </div>
  );
}

const describeWorth = ({ dpsChange, durability }: Worth) =>
  [...(dpsChange ? [`DPS ${percent(dpsChange)}`] : []), ...(durability ? [`ketahanan ${percent(durability)}`] : [])].join(", ");

function Passives({ plan: { passives, onePoint, tried } }: { plan: LevelUpPlan }) {
  const isListed = passives.some((passive) => passive.points === 1 && passive.name === onePoint?.name);
  return (
    <section>
      <h2>Passive berikutnya</h2>
      {passives.length === 0 && !onePoint && (
        <div class="card">
          <b>Tidak ada yang menaikkan nilai</b>
          <p>{tried === 0 ? "Tidak ada notable dalam jarak 5 poin dari passive-mu." : `${tried} passive di dekatmu sudah dicoba, dan tidak ada yang menaikkan DPS atau ketahananmu.`}</p>
        </div>
      )}
      {passives.length > 0 && <p class="dim small">{tried} passive dalam jarak 5 poin sudah dicoba. Urut dari yang paling menaikkan nilai per poin.</p>}
      <div class="stack">{passives.map((passive, index) => <PassiveCard key={passive.path.join()} passive={passive} number={index + 1} />)}</div>
      {onePoint && !isListed && (
        <>
          <h3 class="sub">Kalau cuma punya 1 poin</h3>
          <PassiveCard passive={onePoint} />
        </>
      )}
    </section>
  );
}

function PassiveCard({ passive, number }: { passive: PassiveAdvice; number?: number }) {
  const { name, points, path, hasAttributes, stats, uncounted, score, perPoint } = passive;
  return (
    <article class="card tight">
      <div class="row">
        {number && <span class="no" aria-hidden="true">{number}</span>}
        <h3>{name}</h3>
        <span class="chip">{points} poin</span>
        <span class="end num score up">Nilai {percent(score)}</span>
      </div>
      <ul class="plain">{stats.map((line) => <li key={line}>{line}</li>)}</ul>
      <p class="dim small num">
        {describeWorth(passive)}{points > 1 && `. Per poin ${percent(perPoint)}. Jalurnya: ${path.join(" → ")}`}.
      </p>
      {hasAttributes && <p class="dim small">Passive Attribute di jalurnya belum masuk nilai. Pilih atribut yang kamu butuhkan.</p>}
      {uncounted.length > 0 && <p class="small TERGANTUNG">Belum dihitung PoB: {uncounted.join("; ")}</p>}
    </article>
  );
}

type SupportsProps = { support: LevelUpPlan["support"]; tier: number | null; setTier: (tier: number) => void };

function Supports({ support, tier, setTier }: SupportsProps) {
  if (!support) return <section><h2>Support gem</h2><div class="card"><b>Belum ada skill utama</b><p>Pilih dulu skill utamamu di Karakterku.</p></div></section>;
  const { skill, gems, swaps, additions } = support;
  const isSilent = (name: string | null) => gems.some((gem) => gem.name === name && gem.worth === 0);
  return (
    <section>
      <div class="row section">
        <h2>Support gem untuk {skill}</h2>
        <label class="row end small dim">Tier paling tinggi
          <select value={tier ?? support.tier} onChange={(e) => setTier(Number(e.currentTarget.value))}>
            {SUPPORT_TIERS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <p class="dim small">Tier sama dengan level Uncut Support Gem yang kamu butuhkan. Yang kurang atributnya tidak ditampilkan.</p>
      {gems.length > 0 && (
        <ul class="chips" aria-label={`Support yang terpasang di ${skill}`}>
          {gems.map(({ name, worth }) => (
            <li key={name} class="chip"><b>{name}</b> <span class="dim num">{worth === null ? "tidak terbaca" : worth === 0 ? "tidak terlihat di hitungan" : percent(worth)}</span></li>
          ))}
        </ul>
      )}
      {swaps.length === 0 && additions.length === 0 && (
        <div class="card"><b>Belum ada yang lebih baik</b><p>Sampai tier ini, tidak ada support gem yang menaikkan nilai minimal 1%.</p></div>
      )}
      {swaps.length > 0 && (
        <>
          <h3 class="sub">Ganti yang terpasang</h3>
          <div class="stack">{swaps.map((advice) => <SupportCard key={advice.name} advice={advice} isOldSilent={isSilent(advice.replaces)} />)}</div>
        </>
      )}
      {additions.length > 0 && (
        <>
          <h3 class="sub">Kalau ada soket yang kosong</h3>
          <div class="stack">{additions.map((advice) => <SupportCard key={advice.name} advice={advice} isOldSilent={false} />)}</div>
        </>
      )}
    </section>
  );
}

function SupportCard({ advice, isOldSilent }: { advice: SupportAdvice; isOldSilent: boolean }) {
  const { name, tier, text, replaces, score, mana } = advice;
  return (
    <article class="card tight">
      <div class="row">
        <h3>{name}</h3>
        <span class="chip">tier {tier}</span>
        <span class="end num score up">Nilai {percent(score)}</span>
      </div>
      <p>{text}</p>
      <p class="dim small num">
        {replaces && `Menggantikan ${replaces}. `}{describeWorth(advice)}
        {mana && mana.before !== mana.after && `. Mana per pakai ${formatNumber(mana.before)} → ${formatNumber(mana.after)}`}.
      </p>
      {isOldSilent && <p class="small TERGANTUNG">PoB tidak melihat efek {replaces} di hitungan ini. Baca dulu gunanya sebelum menggantinya.</p>}
    </article>
  );
}
