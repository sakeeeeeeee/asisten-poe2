// "Mesin waktu", next to the plan: until which level the gear of now is good enough.
import { useEffect, useRef, useState } from "preact/hooks";
import { judgeFuture, killTime, neededDps, pointsAt } from "../../core/future.ts";
import { DIRECTION_NAMES } from "../../core/messages.ts";
import { formatNumber } from "../../core/numbers.ts";
import { nameAct } from "../../core/outlook.ts";
import { type CharacterView, DIRECTIONS, type Direction, type Forecast, type ForecastAnswer, INFINITE } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { LineChart } from "../line-chart.tsx";
import { isCalm } from "../motion.tsx";
import { ErrorText } from "../parts.tsx";

const WRONG: ForecastAnswer = { ok: false, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." };
const FOR_FOCUS = { sakit: "sakit", seimbang: "dua", tahan: "tahan" } as const;
/** In milliseconds: how long every level is shown while it plays. */
const BEAT = 750;

const oneDecimal = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatHits = (hits: number) => (hits >= INFINITE ? "tak terbatas" : oneDecimal.format(hits));
const formatTime = (seconds: number) => (seconds < 0.1 ? "di bawah 0,1 detik" : `${oneDecimal.format(seconds)} detik`);
const formatTimes = (times: number) => `${oneDecimal.format(times)} kali`;

export type Future = {
  direction: Direction; setDirection: (direction: Direction) => void;
  answer: ForecastAnswer | null; result: Forecast | null;
  /** The place of the level that is shown. */
  at: number; setAt: (at: number) => void;
  isPlaying: boolean; play: (isPlaying: boolean) => void;
  /** The passives that the character has by then, one after the other. */
  nodes: number[];
};

/** isOpen: only then it is worked out, a little further with every answer. version: of the character. */
export function useFuture(character: CharacterView, version: string, isOpen: boolean): Future {
  const [direction, setDirection] = useState<Direction>(character.plan?.direction ?? FOR_FOCUS[character.focus]);
  const key = `${version} ${direction}`;
  const [state, setState] = useState<{ key: string; answer: ForecastAnswer } | null>(null);
  const [at, setAt] = useState(0);
  const [isPlaying, play] = useState(false);
  const hasPlayed = useRef(false);
  const answer = state?.key === key ? state.answer : null;
  const result = answer?.ok ? answer.result : null;
  useEffect(() => {
    if (!isOpen) {
      play(false);
      return;
    }
    if (result) return;
    let isCurrent = true;
    void (async () => {
      for (;;) {
        const next = await api.forecast(direction).catch(() => WRONG);
        if (!isCurrent) return;
        setState({ key, answer: next });
        if (!next.ok || next.result) break;
      }
    })();
    return () => void (isCurrent = false);
  }, [key, isOpen]);
  // At level 100 there are no levels at all, and the place must still be good for the next answer.
  const last = Math.max(0, (result?.stops.length ?? 1) - 1);
  // The first time it plays by itself, because that shows what it is.
  useEffect(() => {
    if (!result) return;
    if (at > last) setAt(last);
    if (hasPlayed.current || last < 1) return;
    hasPlayed.current = true;
    if (!isCalm()) play(true);
  }, [result]);
  useEffect(() => {
    if (!isPlaying || !result) return;
    if (at >= last) {
      play(false);
      return;
    }
    const timer = setTimeout(() => setAt(at + 1), BEAT);
    return () => clearTimeout(timer);
  }, [isPlaying, at, result]);
  const stop = result?.stops[Math.min(at, last)];
  return {
    direction, setDirection, answer, result, at: Math.min(at, last), isPlaying,
    setAt: (one) => {
      play(false);
      setAt(one);
    },
    play: (on) => {
      if (on && at >= last) setAt(0);
      play(on);
    },
    nodes: result && stop ? result.nodes.slice(0, pointsAt(stop.level, result.stops[0].level, result.nodes)) : [],
  };
}

export function FuturePanel({ future, name }: { future: Future; name: string }) {
  const { direction, setDirection, answer, result } = future;
  return (
    <section aria-label="Mesin waktu">
      <h2>Mesin waktu</h2>
      <p class="dim small">Sampai level berapa gear-mu yang sekarang masih cukup? Gear, support, dan attribute dari gear dianggap tetap.</p>
      <div class="aims" role="group" aria-label="Arah passive">
        {DIRECTIONS.map((one) => <button key={one} aria-pressed={one === direction} onClick={() => setDirection(one)}>{DIRECTION_NAMES[one]}</button>)}
      </div>
      {answer && !answer.ok && <ErrorText>{answer.message}</ErrorText>}
      {!result && (!answer || answer.ok) && (
        <div class="seeking">
          <progress max={1} value={answer?.ok ? answer.done / answer.total : 0} aria-label="Menghitung level berikutnya" />
          <p class="num" role="status">{answer?.ok && answer.done > 0 ? "Menghitung level demi level…" : "Mencari jalan untuk passive-nya…"}</p>
        </div>
      )}
      {result && (result.stops.length === 0 ? <div class="card"><b>Tidak ada level berikutnya</b><p>{name} sudah level 100.</p></div> : <Years future={future} result={result} />)}
    </section>
  );
}

function Years({ future: { at, setAt, isPlaying, play }, result }: { future: Future; result: Forecast }) {
  const { stops, gem, nodes } = result;
  const [now] = stops;
  const stop = stops[at];
  const levels = stops.map(({ level }) => level);
  const [time, before] = [killTime(stop), killTime(now)];
  const needed = neededDps(stop, now);
  return (
    <>
      <Conclusion result={result} />
      <p class="dim small">Apa yang dicari supaya tidak ketinggalan ada di Resource.</p>
      <div class="travel">
        <button class="main" onClick={() => play(!isPlaying)}>{isPlaying ? "Jeda" : "Putar"}</button>
        <label>
          <span><b class="named">Level {stop.level}</b> <span class="dim small">{at === 0 ? "sekarang" : nameAct(stop.act)}</span></span>
          <input
            type="range" min={0} max={stops.length - 1} step={1} value={at} aria-label="Level" aria-valuetext={`Level ${stop.level}`}
            onInput={(e) => setAt(Number(e.currentTarget.value))}
          />
        </label>
      </div>
      <dl class="ends num">
        {stop.dps !== null && <div><dt>DPS</dt><dd>{formatNumber(stop.dps)}{at > 0 && needed !== null && <span class="dim small"> perlu {formatNumber(needed)}</span>}</dd></div>}
        {time !== null && before !== null && <div><dt>Membunuh monster</dt><dd>{formatTime(time)}{at > 0 && <span class="dim small"> {oneDecimal.format(time / before)}× sekarang</span>}</dd></div>}
        <div><dt>Pukulan boss yang bisa ditahan</dt><dd>{formatHits(stop.hits)}</dd></div>
        {stop.gemLevel !== null && gem && <div><dt>{gem}</dt><dd>level {stop.gemLevel}</dd></div>}
      </dl>
      {stop.unmet.map(({ what, needs, has, item }) => <p class="small TERGANTUNG" key={`${what} ${item}`}>{item} butuh {needs} {what}, dari gear dan passive ini kamu baru punya {has}.</p>)}
      {stops.some(({ dps }) => dps !== null) && (
        <LineChart title="DPS" levels={levels} values={stops.map(({ dps }) => dps)} target={{ values: stops.map((one) => neededDps(one, now)), name: "supaya secepat sekarang" }} at={at} onPick={setAt} format={formatNumber} />
      )}
      <LineChart
        title="Pukulan boss yang bisa ditahan" levels={levels} values={stops.map(({ hits }) => (hits >= INFINITE ? null : hits))} target={{ values: stops.map(() => 1), name: "satu pukulan", isFixed: true }}
        at={at} onPick={setAt} format={(value) => (Number.isInteger(value) ? String(value) : oneDecimal.format(value))}
      />
      <details>
        <summary class="small">Lihat tabelnya</summary>
        <table class="num years">
          <thead><tr><th>Level</th><th class="n">DPS</th><th class="n">Perlu</th><th class="n">Pukulan</th></tr></thead>
          <tbody>{stops.map((one) => {
            const wanted = neededDps(one, now);
            return <tr key={one.level}><th>{one.level}</th><td class="n">{one.dps === null ? "–" : formatNumber(one.dps)}</td><td class="n">{wanted === null ? "–" : formatNumber(wanted)}</td><td class="n">{formatHits(one.hits)}</td></tr>;
          })}</tbody>
        </table>
      </details>
      <p class="dim small">
        {nodes.length === 0 ? "Untuk arah ini tidak ada passive yang berguna di dekatmu, jadi poin barunya tidak dihitung." : `Satu passive point per level${nodes.length < levels.at(-1)! - levels[0] ? `, sampai ${nodes.length} poin karena sesudahnya tidak ada lagi yang berguna di dekatmu` : ""}; hadiah quest tidak dihitung.`}
        {gem && now.gemLevel !== null && ` ${gem} dianggap selalu dinaikkan sampai batas levelmu.`} Musuhnya monster biasa dan boss biasa selevelmu, menurut perkiraan PoB.
      </p>
    </>
  );
}

function Conclusion({ result: { stops, gem } }: { result: Forecast }) {
  const { slower, atEnd, deadly, lacking } = judgeFuture(stops);
  const [now, last] = [stops[0], stops.at(-1)!];
  const events = [
    ...(slower ? [{ level: slower.level, text: ` gear-mu mulai ketinggalan: membunuh monster butuh ${formatTimes(slower.times)} waktu sekarang${atEnd !== null && slower.level !== last.level ? `, dan ${formatTimes(atEnd)} di level ${last.level}` : ""}.` }] : []),
    ...(lacking ? [{ level: lacking.level, text: ` ${lacking.item} butuh ${lacking.needs} ${lacking.what}, kamu baru punya ${lacking.has}.` }] : []),
    ...(deadly && !deadly.isNow ? [{ level: deadly.level, text: " satu pukulan boss biasa bisa membunuhmu." }] : []),
  ].sort((a, b) => a.level - b.level);
  return (
    <ul class="plain verdicts">
      {deadly?.isNow && <li><b>Sekarang pun</b> satu pukulan boss biasa bisa membunuhmu.</li>}
      {!slower && atEnd !== null && <li>DPS dari gear ini <b>masih cukup sampai level {last.level}</b>.</li>}
      {atEnd === null && <li>PoB tidak punya angka DPS untuk {gem ?? "skill-mu"}, jadi yang dilihat hanya ketahanan.</li>}
      {events.map(({ level, text }) => <li key={text}><b>Sekitar level {level}</b>{text}</li>)}
      {!deadly && <li>Di level {last.level} kamu bisa menahan {formatHits(last.hits)} pukulan boss biasa, sekarang {formatHits(now.hits)}.</li>}
    </ul>
  );
}
