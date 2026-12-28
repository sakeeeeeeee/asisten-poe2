// Naik level: the passive tree with a direction for the next points, and what the gems could do better.
import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { uncutName } from "../../core/levelup.ts";
import { formatNumber, percent } from "../../core/numbers.ts";
import { type CharacterView, type LevelUpAnswer, type LevelUpPlan, SUPPORT_TIERS, type SupportAdvice, type Worth } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { Did } from "../changes.tsx";
import { EnemyTooHard, ErrorText } from "../parts.tsx";
import { PlanPart } from "./plan.tsx";

const PARTS = { tree: "Passive tree", gems: "Gem dan pindah poin" };
export type LevelUpPart = keyof typeof PARTS;

export function LevelUpScreen({ character, part, setPart }: { character: CharacterView; part: LevelUpPart; setPart: (part: LevelUpPart) => void }) {
  return (
    <>
      <div class="row parts">
        <h1>Naik level</h1>
        <div class="row" role="group" aria-label="Bagian Naik level">
          {Object.entries(PARTS).map(([key, name]) => <button key={key} class="link" aria-pressed={key === part} onClick={() => setPart(key as LevelUpPart)}>{name}</button>)}
        </div>
      </div>
      <EnemyTooHard character={character} />
      {!character.isEnemyTooHard && (part === "tree" ? <PlanPart character={character} /> : <GemPart character={character} />)}
    </>
  );
}

function GemPart({ character }: { character: CharacterView }) {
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
      <p class="dim small" role="status">{isBusy && answer ? "Menghitung ulang…" : ""}</p>
      {!answer && <div class="card" role="status"><b>Menghitung…</b><p>Mencoba setiap support gem yang cocok dan setiap passive yang bisa dikembalikan. Biasanya beberapa detik.</p></div>}
      {answer && !answer.ok && <ErrorText>{answer.message}</ErrorText>}
      {answer?.ok && (
        <>
          <Gem gem={answer.plan.gem} />
          <Supports support={answer.plan.support} tier={tier} setTier={setTier} />
          <Refunds refunds={answer.plan.refunds} />
        </>
      )}
    </div>
  );
}

const describeWorth = ({ dpsChange, durability }: Worth) =>
  [...(dpsChange ? [`DPS ${percent(dpsChange)}`] : []), ...(durability ? [`${dpsChange ? "ketahanan" : "Ketahanan"} ${percent(durability)}`] : [])].join(", ");

function Refunds({ refunds }: Pick<LevelUpPlan, "refunds">) {
  return (
    <section>
      <h2>Poin yang bisa dipindah</h2>
      {refunds.length === 0 && <p class="dim small">Tidak ada. Setiap passive yang kamu punya masih berguna untuk DPS atau ketahananmu, atau yang di dekatmu tidak lebih baik.</p>}
      {refunds.length > 0 && <p class="dim small">Menurut hitungan, tanpa passive ini DPS dan ketahananmu hampir sama. Tapi mana, stun, area, dan Movement Speed tidak masuk nilai, jadi baca dulu efeknya. Mengembalikan passive di game memakai gold.</p>}
      <div class="stack">
        {refunds.map(({ id, names, stats, lost }) => (
          <article class="card tight" key={id}>
            <div class="row"><h3>{names.join(", ")}</h3><span class="chip">{names.length} poin</span><span class="end dim num">{lost === 0 ? "nilainya tidak berubah" : `nilai turun ${percent(lost).slice(1)}`}</span></div>
            <ul class="plain">{stats.map((line) => <li key={line}>{line}</li>)}</ul>
            <div class="row took">
              <Did changes={[{ refund: id }]} what={`Mengembalikan ${names.join(", ")}`} label={`Sudah kukembalikan ${names.join(", ")}`}>Sudah kukembalikan</Did>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function Gem({ gem }: { gem: LevelUpPlan["gem"] }) {
  if (!gem) return null;
  const { name, level, levels, usable, next } = gem;
  const uncut = uncutName(gem);
  return (
    <section>
      <h2>Level skill gem</h2>
      <p class="dim small">{uncut} menaikkan gem yang sudah kamu punya ke level yang sama dengan level {uncut} itu.</p>
      <article class="card tight">
        <div class="row">
          <h3 class="plate gem">{name}</h3>
          <span class="chip">sekarang level {level}</span>
        </div>
        {levels.length > 0 && (
          <ul class="ways num">
            {levels.map((advice) => (
              <Way key={advice.level} advice={advice} did={advice.unmet.length > 0 ? null : (
                <Did isLink changes={[{ gemLevel: advice.level }]} what={`${name} naik ke level ${advice.level}`} label={`Sudah kunaikkan ${name} ke level ${advice.level}`}>Sudah kunaikkan</Did>
              )}>
                Dengan {uncut} <b>level {advice.level}</b>
                {advice.unmet.length > 0 && <span class="small TERGANTUNG"> Atributmu kurang: {advice.unmet.map(({ what, needs, has }) => `${what} ${has} dari ${needs}`).join(", ")}</span>}
              </Way>
            ))}
          </ul>
        )}
        {levels.length === 0 && usable > 0 && <p>Menaikkan levelnya sekarang hampir tidak mengubah DPS dan ketahananmu.</p>}
        <p class={usable > 0 ? "dim small" : undefined}>
          {usable === 0 && `${name} sudah level ${level}, yang tertinggi untuk karaktermu sekarang. `}
          {next && `Level ${next.level} butuh karakter level ${next.needs}.`}
        </p>
      </article>
    </section>
  );
}

type SupportsProps = { support: LevelUpPlan["support"]; tier: number | null; setTier: (tier: number) => void };

function Supports({ support, tier, setTier }: SupportsProps) {
  if (!support) return <section><h2>Support gem</h2><div class="card"><b>Belum ada skill utama</b><p>Pilih dulu skill utamamu di Karakterku.</p></div></section>;
  const { skill, gems, swaps, additions } = support;
  const silent = gems.filter(({ worth }) => worth === 0).map(({ name }) => name);
  const names = [...new Set([...swaps, ...additions].map(({ name }) => name))];
  const offers: Offer[] = names.map((name) => ({ swap: swaps.find((s) => s.name === name), addition: additions.find((s) => s.name === name) }));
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
      <p class="dim small">Tier sama dengan level Uncut Support Gem yang kamu butuhkan. Yang kurang atributnya tidak ditampilkan. Support yang bersyarat, misalnya saat kamu bergerak, bisa dihitung PoB seolah-olah syaratnya selalu terpenuhi.</p>
      {gems.length > 0 && (
        <ul class="chips" aria-label={`Support yang terpasang di ${skill}`}>
          {gems.map(({ name, worth }) => (
            <li key={name} class="chip"><b>{name}</b> <span class="dim num">{worth === null ? "tidak terbaca" : worth === 0 ? "tidak terlihat di hitungan" : percent(worth)}</span></li>
          ))}
        </ul>
      )}
      {silent.length > 0 && <p class="dim small">PoB tidak menghitung efek {silent.join(" dan ")}, jadi aplikasi tidak menyarankan melepasnya. Baca gunanya, lalu putuskan sendiri.</p>}
      {offers.length === 0 && (
        <div class="card"><b>Belum ada yang lebih baik</b><p>Sampai tier ini, tidak ada support gem yang menaikkan nilai minimal 1%.</p></div>
      )}
      {offers.length > 0 && <div class="stack">{offers.map((offer) => <SupportCard key={(offer.swap ?? offer.addition!).name} {...offer} />)}</div>}
    </section>
  );
}

type Offer = { swap?: SupportAdvice; addition?: SupportAdvice };

/** One card for each support gem, in place of another one and in an empty socket. */
function SupportCard({ swap, addition }: Offer) {
  const { name, tier, text } = (swap ?? addition)!;
  return (
    <article class="card tight">
      <div class="row">
        <h3 class="plate gem">{name}</h3>
        <span class="chip">tier {tier}</span>
      </div>
      <p>{text}</p>
      <ul class="ways num">
        {swap && (
          <Way advice={swap} did={(
            <Did isLink changes={[{ addSupport: swap.id, removeSupport: swap.remove! }]} what={`${name} menggantikan ${swap.replaces}`} label={`Sudah kupasang ${name}, menggantikan ${swap.replaces}`}>Sudah kupasang</Did>
          )}>Menggantikan <b>{swap.replaces}</b></Way>
        )}
        {addition && (
          <Way advice={addition} did={(
            <Did isLink changes={[{ addSupport: addition.id }]} what={`Memasang ${name}`} label={`Sudah kupasang ${name} di soket yang kosong`}>Sudah kupasang</Did>
          )}>Di soket yang kosong</Way>
        )}
      </ul>
    </article>
  );
}

const Way = ({ advice, did, children }: { advice: Worth & Pick<SupportAdvice, "mana">; did: ComponentChildren; children: ComponentChildren }) => (
  <li class="row">
    <span>{children}</span>
    <span class="dim small">
      {describeWorth(advice)}{advice.mana && advice.mana.before !== advice.mana.after && `. Mana per pakai ${formatNumber(advice.mana.before)} → ${formatNumber(advice.mana.after)}`}
    </span>
    <span class="end row">{did}<span class="score up">Nilai {percent(advice.score)}</span></span>
  </li>
);
