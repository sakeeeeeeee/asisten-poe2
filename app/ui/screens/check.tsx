// Cek item: judges the item that the player copied in the game.
import { useEffect, useRef, useState } from "preact/hooks";
import { looksLikeItem } from "../../core/item-text.ts";
import { FOCUS_NAMES } from "../../core/messages.ts";
import { formatNumber, percent } from "../../core/numbers.ts";
import type { CharacterView, CheckAnswer, CompareResult, Focus, ItemVerdict, SlotResult, SlotVerdict } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { Did, LastChange } from "../changes.tsx";
import { Against, ErrorText, useAnswer } from "../parts.tsx";

type Props = { character: CharacterView; text: string; setText: (text: string) => void };

export function CheckScreen({ character, text, setText }: Props) {
  const [answer, setAnswer] = useState<CheckAnswer | null>(null);
  const [isBusy, setBusy] = useState(false);
  const ticket = useRef(0);

  const check = async () => {
    const mine = ++ticket.current;
    setBusy(true);
    const answer = await api.check(text).catch((): CheckAnswer => ({ ok: false, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." }));
    // The player may have pasted another item meanwhile.
    if (mine !== ticket.current) return;
    setBusy(false);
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
      <Against character={character} />
      <LastChange character={character} />
      <label class="title" for="item-text">Teks item</label>
      <textarea id="item-text" value={text} spellcheck={false} onInput={(e) => setText(e.currentTarget.value)} />
      <div class="row" style={{ marginTop: "8px" }}>
        <button disabled={isBusy || !text.trim()} onClick={check}>Nilai item</button>
        {text && <button class="link" onClick={() => setText("")}>Kosongkan</button>}
      </div>

      <div role="status">
        {isBusy && <div class="card"><b>Menghitung…</b><p class="dim">Mencoba item ini di setiap slot yang cocok. Biasanya sekitar satu detik.</p></div>}
        {!isBusy && !answer && !text.trim() && (
          <div class="card"><b>Belum ada item</b><p>Di game, arahkan kursor ke item, tekan Ctrl+C, lalu kembali ke sini. Kotaknya terisi sendiri.</p></div>
        )}
        {!isBusy && answer?.ok && <Result key={text} {...answer} character={character} text={text} />}
      </div>
      {!isBusy && answer && !answer.ok && <ErrorText>{answer.message}</ErrorText>}
    </>
  );
}

function Result({ verdict, result, character, text }: { verdict: ItemVerdict; result: CompareResult; character: CharacterView; text: string }) {
  const [isOpen, setOpen] = useState(false);
  const [isSaved, setSaved] = useState(false);
  const [error, run, isBusy] = useAnswer();
  const [best] = verdict.slots;
  if (!best) return <div class="card"><b class={verdict.rarity}>{verdict.itemName}</b><p>{verdict.noSlot}</p></div>;
  return (
    <div class="card result">
      <div class="row">
        <span class={`verdict ${best.verdict}`} data-testid="putusan">{verdictText(best)}</span>
        <span>
          di {best.replaces ? <><b>{best.slot}</b>, mengganti {best.replaces}</> : <><b>{best.slot}</b>, yang masih kosong</>}
        </span>
        {hasScore(best) && <span class="dim num end" data-testid="nilai">Nilai {percent(best.score)}</span>}
      </div>
      <div class={`name ${verdict.rarity}`}>{verdict.itemName}</div>
      <ul class="num" data-testid="alasan">{best.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      {best.notes.length > 0 && <div class="notes small">{best.notes.map((note) => <p key={note}>{note}</p>)}</div>}
      <div class="row">
        {verdict.slots.filter(canWear).map(({ slot }) => (
          <Did key={slot} changes={[{ wear: text, place: slot }]} what={`${verdict.itemName} dipakai di ${slot}`}>Sudah kupakai di {slot}</Did>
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

export const verdictText = ({ verdict, keepUntilLevel }: SlotVerdict) =>
  verdict === "SIMPAN" ? `SIMPAN sampai level ${keepUntilLevel}` : verdict;

/** With something in the way of using the item its score says nothing. */
export const hasScore = ({ verdict, lostOnScore, hasNoScore }: SlotVerdict) => !hasNoScore && (verdict !== "LEWATI" || lostOnScore);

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
