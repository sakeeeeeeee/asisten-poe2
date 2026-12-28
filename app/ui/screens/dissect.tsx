// "Bedah bedanya", under a build that the player has read: where the difference with the character comes from.
import { useEffect, useRef, useState } from "preact/hooks";
import { formatNumber } from "../../core/numbers.ts";
import type { DissectAnswer, DissectedPart, Dissection, PartWorth } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { ErrorText } from "../parts.tsx";

const NAMES: Record<DissectedPart["id"], string> = {
  skill: "Skill dan weapon", weapon: "Weapon", gems: "Gem", tree: "Passive tree", body: "Body armour", helmet: "Helmet", gloves: "Gloves", boots: "Boots", amulet: "Amulet",
  rings: "Ring", belt: "Belt", flasks: "Flask dan charm", other: "Lainnya", config: "Pengaturan di Config PoB", level: "Level",
};
const MEASURES = { dps: "DPS", ehp: "Ketahanan" } as const;
type Measure = keyof typeof MEASURES;
const WRONG: DissectAnswer = { ok: false, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." };
/** In percent: from here a part is worth a word, from here one that goes the other way is worth naming, and from here the assumptions of
 * PoB's Config tab are worth a warning. */
const [SMALL, OPPOSITE, MANY_ASSUMPTIONS] = [2, 10, 15];
/** Parts are named in the conclusion until they have so much of their side together. */
const MOST = 0.65;

const oneDecimal = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const twoDecimals = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const describeTimes = (times: number) => `×${times >= 10 ? formatNumber(times) : times >= 1.95 ? oneDecimal.format(times) : twoDecimals.format(times)}`;

/** id: of the preview. name: of the character. */
export function Dissect({ id, name }: { id: string; name: string }) {
  const [answer, setAnswer] = useState<DissectAnswer | null>(null);
  const [isRunning, setRunning] = useState(false);
  const isGone = useRef(false);
  useEffect(() => () => void (isGone.current = true), []);
  const start = async () => {
    setRunning(true);
    for (;;) {
      const next = await api.dissect(id).catch(() => WRONG);
      if (isGone.current) return;
      setAnswer(next);
      if (!next.ok || next.result) break;
    }
    setRunning(false);
  };
  const result = answer?.ok ? answer.result : null;
  return (
    <section class="dissect" aria-label="Bedah bedanya">
      <h3>Dari mana bedanya?</h3>
      {!result && !isRunning && (
        <>
          <p class="dim small">PoB menghitung {name} dengan satu bagian dari build ini, lalu bagian berikutnya, dan sebaliknya. Biasanya 15 sampai 25 detik.</p>
          <button onClick={start}>Bedah bedanya</button>
        </>
      )}
      {isRunning && (
        <div class="seeking">
          <progress max={1} value={answer?.ok ? answer.done / answer.total : 0} aria-label="Membedah build" />
          <p class="num" role="status">{answer?.ok ? `${answer.done} dari ${answer.total} campuran sudah dihitung…` : "Membuka kedua build…"}</p>
        </div>
      )}
      {answer && !answer.ok && <ErrorText>{answer.message}</ErrorText>}
      {result && <Result result={result} name={name} />}
    </section>
  );
}

function Result({ result, name }: { result: Dissection; name: string }) {
  const { mine, theirs, parts, skill, rest, myLevel } = result;
  const hasDps = mine.dps !== null && theirs.dps !== null && mine.dps > 0 && theirs.dps > 0;
  const [measure, setMeasure] = useState<Measure>(hasDps ? "dps" : "ehp");
  const [from, to] = [mine[measure] ?? 0, theirs[measure] ?? 0];
  const times = from > 0 ? to / from : null;
  const what = MEASURES[measure];
  const ranked = parts.filter((part) => part[measure] !== null).sort((a, b) => Math.abs(Math.log(b[measure]!.times)) - Math.abs(Math.log(a[measure]!.times)));
  const isWorthIt = (worth: PartWorth) => (worth.share === null ? Math.abs(worth.times - 1) > 0.005 : worth.share >= SMALL);
  const [large, small] = [ranked.filter((part) => isWorthIt(part[measure]!)), ranked.filter((part) => !isWorthIt(part[measure]!))];
  const unknown = parts.filter((part) => part[measure] === null);
  const config = parts.find(({ id }) => id === "config")?.[measure];
  const assumed = config && config.times > 1 ? (config.share ?? 0) : 0;
  const isStronger = (times ?? 1) >= 1;
  // The few that make most of the difference, and those that go the other way.
  const same = large.filter((part) => part[measure]!.times >= 1 === isStronger);
  const against = large.filter((part) => part[measure]!.times >= 1 !== isStronger && (part[measure]!.share ?? 0) >= OPPOSITE);
  const all = same.reduce((sum, part) => sum + (part[measure]!.share ?? 0), 0);
  const main: DissectedPart[] = [];
  for (let sum = 0; main.length < same.length && sum < MOST * all; sum += main.at(-1)![measure]!.share ?? 0) main.push(same[main.length]);
  if (parts.length === 0) return <p>Tidak ada bagian yang berbeda.</p>;
  return (
    <>
      <div class="aims" role="group" aria-label="Yang dibedah">
        {(Object.keys(MEASURES) as Measure[]).map((one) => <button key={one} aria-pressed={one === measure} disabled={one === "dps" && !hasDps} onClick={() => setMeasure(one)}>{MEASURES[one]}</button>)}
      </div>
      <p class="num verdict-line"><b>{describeDifference(measure, times)}</b> <span class="dim">{formatNumber(from)} dan {formatNumber(to)}</span></p>
      {main.length > 0 && <p>{isStronger ? "Ia unggul" : "Kamu unggul"} terutama di <b>{listNames(main)}</b>.{against.length > 0 && <> Tapi di <b>{listNames(against)}</b> {isStronger ? "punyamu" : "punya dia"} lebih baik.</>}</p>}
      {!hasDps && <p class="dim small">PoB tidak punya angka DPS untuk salah satunya, jadi hanya ketahanan yang bisa dibedah.</p>}
      {skill.mine !== skill.theirs && <p class="small">Skill utamanya berbeda: {name} memakai {skill.mine ?? "tidak ada"}, build ini {skill.theirs ?? "tidak ada"}. Jadi weapon dan gem dihitung sebagai satu bagian.</p>}
      {assumed >= MANY_ASSUMPTIONS && (
        <p class="small TERGANTUNG">Sekitar {Math.round(assumed)}% pengaruhnya dari pengaturan di tab Config PoB, misalnya musuh yang dianggap selalu kena shock. Itu anggapan, bukan gear, jadi di game bisa lebih rendah.</p>
      )}
      <ol class="shares">
        {large.map((part) => <Share key={part.id} part={part} measure={measure} from={from} myLevel={myLevel} name={name} />)}
      </ol>
      {small.length > 0 && <p class="dim small">Hampir tidak berpengaruh ke {what}: {small.map(({ id }) => NAMES[id]).join(", ")}.</p>}
      {unknown.length > 0 && <p class="dim small">Tidak bisa dihitung sendiri: {unknown.map(({ id }) => NAMES[id]).join(", ")}.</p>}
      {rest[measure] !== null && Math.abs(rest[measure]!) >= 10 && (
        <p class="dim small">{rest[measure]! > 0 ? "Dipakai bersama, bagian-bagian itu saling menguatkan lebih dari jumlahnya." : "Dipakai bersama, bagian-bagian itu saling tumpang tindih, jadi hasilnya kurang dari jumlahnya."}</p>
      )}
      <p class="dim small">Porsinya rata-rata dari dua hitungan: {name} dengan bagian itu dari dia, dan dia dengan bagian itu dari {name}. Harga dan peluang mendapatkannya tidak ada datanya.</p>
    </>
  );
}

function describeDifference(measure: Measure, times: number | null): string {
  const [what, theirs, mine] = measure === "dps" ? ["DPS", "DPS-nya", "DPS-mu"] : ["Ketahanan", "Ketahanannya", "Ketahananmu"];
  if (times === null) return `${what} tidak bisa dibandingkan.`;
  if (Math.abs(Math.log(times)) < Math.log(1.03)) return `${what} kalian hampir sama.`;
  return times > 1 ? `${theirs} ${describeTimes(times).slice(1)} kali punyamu.` : `${mine} ${describeTimes(1 / times).slice(1)} kali punya dia.`;
}
const listNames = (parts: DissectedPart[]) => parts.map(({ id }) => NAMES[id].replace(/^[A-Z](?=[a-z])/, (one) => one.toLowerCase()))
  .reduce((all, one, i) => (i === 0 ? one : `${all}${i === parts.length - 1 ? (parts.length > 2 ? ", dan " : " dan ") : ", "}${one}`), "");

function Share({ part: { id, mine, theirs, level, ...worths }, measure, from, myLevel, name }: { part: DissectedPart; measure: Measure; from: number; myLevel: number; name: string }) {
  const { times, share, alone } = worths[measure]!;
  const by = alone !== null && from > 0 ? Math.round((alone / from - 1) * 100) : null;
  return (
    <li>
      <div class="row">
        <b class="named">{NAMES[id]}</b>
        <span class={`end num ${times >= 1 ? "up" : "down"}`}><b>{describeTimes(times)}</b>{share !== null && <span class="dim small"> {Math.round(share)}% pengaruhnya</span>}</span>
      </div>
      {share !== null && <div class="bar" aria-hidden="true"><i class={times < 1 ? "less" : undefined} style={{ width: `${share}%` }} /></div>}
      <p class="small"><span class="dim">Dia:</span> {theirs.join(", ") || "kosong"}</p>
      <p class="small"><span class="dim">{name}:</span> {mine.join(", ") || "kosong"}</p>
      {id === "level" && <p class="dim small">Musuh yang dihitung ikut naik level bersama karakternya.</p>}
      {id !== "level" && id !== "config" && by !== null && (
        <p class="small num">
          {alone === 0 ? "Skill-mu tidak jalan dengan ini." : <>Kalau hanya ini yang kamu tiru: {MEASURES[measure]} <b>{formatNumber(alone!)}</b> <span class={by > 0 ? "up" : by < 0 ? "down" : "dim"}>({by === 0 ? "tetap" : `${by > 0 ? "+" : "−"}${formatNumber(Math.abs(by))}%`})</span>.</>}
          {level > myLevel && <span class="TERGANTUNG"> Butuh level {level}.</span>}
        </p>
      )}
    </li>
  );
}
