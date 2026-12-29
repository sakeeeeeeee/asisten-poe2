// Cek item: judges the item that the player copied in the game.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { itemLines, looksLikeItem } from "../../core/item-text.ts";
import { FOCUS_NAMES, hasScore, verdictText } from "../../core/messages.ts";
import { formatNumber, percent } from "../../core/numbers.ts";
import type { CharacterView, CheckAnswer, CompareResult, Focus, ItemVerdict, SlotResult, SlotVerdict } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { Did } from "../changes.tsx";
import { fall, play } from "../motion.tsx";
import { ErrorText, ItemName, useAnswer } from "../parts.tsx";
import { QuickSettings } from "../quick-settings.tsx";
import type { Trial } from "../side.tsx";

type Props = { character: CharacterView; text: string; setText: (text: string) => void; setTrial: (trial: Trial | null) => void };

export function CheckScreen({ character, text, setText, setTrial }: Props) {
  const [answer, setAnswer] = useState<CheckAnswer | null>(null);
  const [isBusy, setBusy] = useState(false);
  /** The answer on the screen is of the full calculation. */
  const [isSure, setSure] = useState(true);
  const ticket = useRef(0);

  const check = async () => {
    const mine = ++ticket.current;
    setBusy(true);
    setSure(false);
    // What is known at once is there while the rest is worked out. It is nearly always the same.
    const soon = await api.glance(text).catch(() => null);
    if (mine !== ticket.current) return;
    if (soon) {
      setBusy(false);
      setAnswer(soon);
      if (!soon.ok) return setSure(true);
    }
    const answer = await api.check(text).catch((): CheckAnswer => ({ ok: false, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." }));
    // The player may have pasted another item meanwhile.
    if (mine !== ticket.current) return;
    setBusy(false);
    setSure(true);
    setAnswer(answer);
  };

  // A pasted item needs no button, and a change of the character or the focus judges it again.
  useEffect(() => {
    if (looksLikeItem(text)) void check();
    else {
      ticket.current++;
      setBusy(false);
      setAnswer(null);
    }
    return () => void ticket.current++;
  }, [text, character.id, character.savedAt, character.focus, character.enemy, JSON.stringify(character.skill), character.skillQuestion]);

  // The column of the character shows what it would be, until the item is gone.
  const [place, setPlace] = useState<string | null>(null);
  const good = answer?.ok && !isBusy ? answer : null;
  const slot = good?.verdict.slots.find((one) => one.slot === place) ?? good?.verdict.slots[0];
  const tried = slot && hasScore(slot) ? good!.result.slots.find((one) => one.slot === slot.slot) : undefined;
  useEffect(() => {
    if (tried) setTrial({ who: `Kalau dipasang di ${tried.slot}`, stats: tried.after, dps: tried.dps.after });
    else if (!isBusy) setTrial(null);
  }, [tried, isBusy]);
  useEffect(() => () => setTrial(null), []);

  return (
    <>
      <div class="row">
        <h1>Cek item</h1>
        <label class="row end small dim">Fokus
          <select value={character.focus} onChange={(e) => api.setFocus(e.currentTarget.value as Focus)}>
            {Object.entries(FOCUS_NAMES).map(([focus, name]) => <option key={focus} value={focus}>{name}</option>)}
          </select>
        </label>
      </div>
      <label class="title" for="item-text">Teks item</label>
      <textarea id="item-text" class={answer?.ok ? "known" : undefined} value={text} spellcheck={false} onInput={(e) => setText(e.currentTarget.value)} />
      <div class="row" style={{ marginTop: "8px" }}>
        <button disabled={isBusy || !text.trim()} onClick={check}>Nilai item</button>
        {text && <button class="link" onClick={() => setText("")}>Kosongkan</button>}
        {/* Next to the buttons, so that nothing moves when it goes. */}
        {good && !isSure && <span class="dim small" data-testid="memastikan">Memastikan dengan hitungan penuh…</span>}
      </div>

      <div role="status">
        {isBusy && <div class="card"><b>Menghitung…</b><p class="dim">Mencoba item ini di setiap slot yang cocok. Biasanya sekitar satu detik.</p></div>}
        {!isBusy && !answer && !text.trim() && (
          <div class="card"><b>Belum ada item</b><p>Di game, arahkan kursor ke item, tekan Ctrl+C, lalu kembali ke sini. Kotaknya terisi sendiri.</p></div>
        )}
        {good && <Result key={text} {...good} slot={slot} setPlace={setPlace} character={character} text={text} />}
      </div>
      {!isBusy && answer && !answer.ok && <ErrorText>{answer.message}</ErrorText>}
      <QuickSettings />
    </>
  );
}

/** More lines than this are in the text box. */
const LINES = 9;

type ResultProps = { verdict: ItemVerdict; result: CompareResult; slot: SlotVerdict | undefined; setPlace: (slot: string) => void; character: CharacterView; text: string };

function Result({ verdict, result, slot, setPlace, character, text }: ResultProps) {
  const [isOpen, setOpen] = useState(false);
  const [isSaved, setSaved] = useState(false);
  const [error, run, isBusy] = useAnswer();
  const land = useRef<HTMLDivElement>(null);
  const stamp = useRef<HTMLSpanElement>(null);
  // It falls down like loot. Only what is worth picking up gets the light and the blow.
  useLayoutEffect(() => {
    if (!land.current) return;
    void fall(land.current.querySelector(".plate")!);
    if (slot?.verdict !== "PAKAI") return;
    void play(land.current.querySelector(".beam")!, [{ opacity: 0, transform: "scaleY(0)" }, { opacity: 0.9, transform: "none", offset: 0.22 }, { opacity: 0, transform: "none" }], 1100, { delay: 180, easing: "ease-out" });
    void play(stamp.current!, [{ transform: "scale(1.5)", opacity: 0 }, { transform: "none", opacity: 1 }], 170, { delay: 300, easing: "cubic-bezier(.5,0,.8,.5)" });
  }, []);
  const lines = itemLines(text);
  const item = (
    <div class="land" ref={land}>
      <i class="beam" />
      <div class={`plate ${verdict.rarity} ${slot?.verdict === "LEWATI" ? "dull" : ""}`}>
        <ItemName name={verdict.itemName} />
        {lines.length > 0 && <ul>{lines.slice(0, LINES).map((line, index) => <li key={index}>{line}</li>)}{lines.length > LINES && <li>dan {lines.length - LINES} baris lagi</li>}</ul>}
      </div>
    </div>
  );
  if (!slot) return <div class="result">{item}<p>{verdict.noSlot}</p></div>;
  return (
    <div class="result">
      <div class="verdict-row">
        <span ref={stamp} class={`stamp ${slot.verdict}`} data-testid="putusan">{verdictText(slot)}</span>
        {hasScore(slot) && <span class={`gain num ${slot.score < 0 ? "low" : ""}`} data-testid="nilai"><small>Nilai</small> {percent(slot.score)}</span>}
        <span class="where">
          di {slot.replaces ? <><b>{slot.slot}</b>, mengganti {slot.replaces}</> : <><b>{slot.slot}</b>, yang masih kosong</>}
        </span>
      </div>
      {verdict.slots.length > 1 && (
        <div class="slots" role="group" aria-label="Slot yang dilihat">
          {verdict.slots.map((one) => <button key={one.slot} aria-pressed={one === slot} onClick={() => setPlace(one.slot)}>{one.slot}: {hasScore(one) ? percent(one.score) : verdictText(one)}</button>)}
        </div>
      )}
      {item}
      <ul class="num reasons" data-testid="alasan">{slot.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      {slot.remarks.map((remark) => <p class="why" key={remark}>{remark}</p>)}
      {slot.notes.length > 0 && <div class="notes small">{slot.notes.map((note) => <p key={note}>{note}</p>)}</div>}
      <div class="row">
        {verdict.slots.filter(canWear).map(({ slot: name }) => (
          <Did key={name} isMain={name === slot.slot && slot.verdict === "PAKAI"} changes={[{ wear: text, place: name }]} what={`${verdict.itemName} dipakai di ${name}`}>Sudah kupakai di {name}</Did>
        ))}
        {isSaved ? <span>Tersimpan di Rak.</span>
          : <button disabled={isBusy} onClick={async () => setSaved(await run(() => api.shelve(text)))}>Simpan ke Rak</button>}
        {result.slots.length > 0 && (
          <button class="link" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>{isOpen ? "Tutup rincian" : "Lihat rincian"}</button>
        )}
      </div>
      <ErrorText>{error}</ErrorText>
      {isOpen && <Details slots={result.slots} verdicts={verdict.slots} character={character} />}
    </div>
  );
}

/** Not with a level that the character does not have yet, or when a charm has to go and the app does not know which. */
export const canWear = ({ verdict, slot, replaces }: SlotVerdict) => verdict !== "SIMPAN" && !(slot === "Charm" && !replaces && verdict === "TERGANTUNG");

type Row = { name: string; now: number | null; then: (number | null)[]; format: (value: number) => string };

function Details({ slots, verdicts, character }: { slots: SlotResult[]; verdicts: SlotVerdict[]; character: CharacterView }) {
  const [{ before, dps }] = slots;
  const resist = (value: number) => `${value < 0 ? "−" : ""}${Math.abs(value)}%`;
  const row = (name: string, stat: keyof typeof before, format = formatNumber): Row =>
    ({ name, now: before[stat], then: slots.map((slot) => slot.after[stat]), format });
  const changed = (rows: Row[]) => rows.filter(({ now, then }) => then.some((value) => value !== now));
  const types = ["Fire", "Cold", "Lightning", "Chaos"] as const;
  const rows: Row[] = [
    { name: dps.before.kind === "full" ? "Full DPS" : `DPS ${character.info.mainSkill ?? ""}`, now: dps.before.value, then: slots.map((slot) => slot.dps.after.value), format: formatNumber },
    ...changed(types.map((type) => row(`${type} Resistance`, `${type}Resist`, resist))),
    ...changed((["Physical", ...types] as const).map((type) => row(`Max hit ${type.toLowerCase()}`, `${type}MaximumHitTaken`))),
    row("Life", "Life"),
    row("Energy Shield", "EnergyShield"),
  ];
  return (
    <div class="scroll">
      <h2>Rincian</h2>
      <table class="num">
        <thead><tr><th></th><th class="n">Sekarang</th>{slots.map(({ slot }) => <th class="n" key={slot}>Di {slot}</th>)}</tr></thead>
        <tbody>
          <tr>
            <th scope="row">Nilai ({FOCUS_NAMES[character.focus]})</th><td></td>
            {slots.map(({ slot }) => <td class="n" key={slot}>{percent(verdicts.find((v) => v.slot === slot)!.score)}</td>)}
          </tr>
          {rows.map(({ name, now, then, format }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td class="n">{now === null ? "–" : format(now)}</td>
              {then.map((value, index) => <Cell key={index} now={now ?? 0} value={value} format={format} />)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cell({ now, value, format }: { now: number; value: number | null; format: (value: number) => string }) {
  if (value === null) return <td class="n">–</td>;
  // Not for a difference that the player cannot see in the number.
  const direction = format(value) === format(now) ? "" : value > now ? "up" : "down";
  return (
    <td class={`n ${direction}`}>
      {direction && <span role="img" aria-label={direction === "up" ? "naik" : "turun"}>{direction === "up" ? "▲" : "▼"}</span>}{direction && " "}{format(value)}
    </td>
  );
}
