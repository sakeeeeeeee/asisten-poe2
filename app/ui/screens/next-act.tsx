// Siap ke Act berikutnya?: how many hits of a boss the character survives there, and which gear helps the most.
import { useEffect, useState } from "preact/hooks";
import { formatHits, judgeOutlook, nameAct } from "../../core/outlook.ts";
import { percent } from "../../core/numbers.ts";
import type { CharacterView, GrindHint, OutlookAnswer, OutlookStage } from "../../core/types.ts";
import { api } from "../bridge.ts";

const RESISTS = ["Fire", "Cold", "Lightning", "Chaos"] as const;
const STAGES: Record<OutlookStage["id"], (act: number) => string> = {
  now: () => "Sekarang", end: (act) => `Akhir ${nameAct(act)}`, next: (act) => `Awal ${nameAct(act)}`,
};
const resist = (value: number) => `${value < 0 ? "−" : ""}${Math.abs(value)}%`;

/** Asked for after the rest, because it takes longer. */
function ToughSlots() {
  const [slots, setSlots] = useState<GrindHint[] | "busy" | null>("busy");
  useEffect(() => {
    let isCurrent = true;
    const show = (slots: GrindHint[] | null) => isCurrent && setSlots(slots);
    api.toughSlots().then((answer) => show(answer.ok ? answer.slots : null), () => show(null));
    return () => void (isCurrent = false);
  }, []);
  if (slots === null) return null;
  return (
    <>
      <h3>Yang paling menambah ketahananmu</h3>
      {slots === "busy" ? <p class="dim" role="status">Mencari slotnya…</p> : slots.length === 0 ? (
        <p>Gear-mu sekarang sudah mengalahkan item dasar dengan satu stat bagus. Yang menambah ketahanan tinggal level, passive, dan gear yang benar-benar lebih baik.</p>
      ) : (
        <ol class="toughen">
          {slots.map(({ slot, worn, base, scoreWithStat, stats }) => (
            <li key={slot}><b>{slot}</b> dengan {stats[0]}, misalnya di {base}. <span class="dim">Nilai {percent(scoreWithStat)} dibanding {worn ?? "slot yang kosong"}, dengan fokus Lebih tahan.</span></li>
          ))}
        </ol>
      )}
    </>
  );
}

export function NextAct({ character }: { character: CharacterView }) {
  const { act, level } = character.info;
  const key = JSON.stringify([character.id, character.savedAt, character.skill, character.enemy]);
  const [state, setState] = useState<{ key: string; answer: OutlookAnswer } | null>(null);
  const isLast = act === 7;
  useEffect(() => {
    if (isLast) return;
    let isCurrent = true;
    const show = (answer: OutlookAnswer) => isCurrent && setState({ key, answer });
    api.outlook().then(show, () => show({ ok: false, message: "" }));
    return () => void (isCurrent = false);
  }, [key]);
  if (isLast) return null;
  const answer = state?.key === key ? state.answer : null;
  // Another try comes with the next change of the character.
  if (answer && !(answer.ok && answer.outlook)) return null;
  const outlook = answer?.ok ? answer.outlook : null;
  const verdict = outlook && judgeOutlook(outlook, level);
  return (
    <section aria-labelledby="next-act-title" aria-busy={!outlook}>
      <h2 id="next-act-title">Siap ke {nameAct(act + 1)}?</h2>
      {!outlook || !verdict ? <p class="dim" role="status">Menghitung…</p> : (
        <>
          <p class={`outlook ${verdict.kind}`} data-testid="siap-act">{verdict.text}</p>
          <div class="scroll">
            <table class="num">
              <thead><tr><th></th>{RESISTS.map((type) => <th class="n" key={type}>{type}</th>)}<th class="n">Tahan pukulan boss</th></tr></thead>
              <tbody>
                {outlook.stages.map(({ id, act, level, hits, resists }) => (
                  <tr key={id}>
                    <th scope="row">{STAGES[id](act)} <span class="dim">level {level}</span></th>
                    {RESISTS.map((type) => <td class="n" key={type}>{resist(resists[type])}</td>)}
                    <td class="n"><b>{formatHits(hits)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {verdict.kind !== "ready" && <ToughSlots key={key} />}
          <p class="dim small">Boss biasa di sini perkiraan PoB: satu pukulannya berisi physical, fire, cold, dan lightning sama besar, ditambah sedikit chaos. Boss di game bisa lebih ringan atau lebih berat. Karaktermu dihitung dengan level, gear, dan passive sekarang.</p>
        </>
      )}
    </section>
  );
}
