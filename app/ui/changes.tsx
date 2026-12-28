// What the player tells the app about the game: a level, a passive, a gem, or gear that is worn now.
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import type { Attribute, BuildChange, CharacterView, FindAnswer, FoundPassive } from "../core/types.ts";
import { api } from "./bridge.ts";
import { Dots, ErrorText, useAnswer, useDraft } from "./parts.tsx";

type DidProps = {
  changes: BuildChange[];
  /** The change, as it can be undone later. */
  what: string;
  /** The item of the shelf that is worn now. */
  shelfId?: string;
  /** For a button in a row of the same ones: what it is about. */
  label?: string;
  isLink?: boolean;
  isMain?: boolean;
  isDisabled?: boolean;
  /** Also with false, when it is refused. */
  onBusy?: (isBusy: boolean) => void;
  onDone?: () => void;
  children: ComponentChildren;
};

/** For what the player has done in the game. */
export function Did({ changes, what, shelfId, label, isLink, isMain, isDisabled, onBusy, onDone, children }: DidProps) {
  const [error, run, isBusy] = useAnswer();
  const tell = async () => {
    onBusy?.(true);
    if (await run(() => api.edit(changes, what, shelfId))) onDone?.();
    else onBusy?.(false);
  };
  return (
    <>
      <button class={isLink ? "link" : isMain ? "main" : undefined} aria-label={label} disabled={isBusy || isDisabled} onClick={tell}>
        {isBusy ? "Mencatat…" : children}
      </button>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

type Change = { changes: BuildChange[]; what: string };
type ChoiceProps<T extends string | number> = {
  value: T;
  options: { value: T; text: string }[];
  /** What the choice means for the character. */
  change: (value: T) => Change;
  /** When there is no text next to it. */
  label?: string;
  class?: string;
};

/** A choice that is saved at once, and that shows what the player chose while that is going on. */
export function Choice<T extends string | number>({ value, options, change, label, class: className }: ChoiceProps<T>) {
  const [draft, setDraft] = useDraft<string | number>(value);
  const [error, run, isBusy] = useAnswer();
  return (
    <>
      <select class={className} aria-label={label} value={draft} disabled={isBusy} onChange={async (e) => {
        const chosen = options[e.currentTarget.selectedIndex].value;
        const { changes, what } = change(chosen);
        setDraft(chosen);
        if (!(await run(() => api.edit(changes, what)))) setDraft(value);
      }}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.text}</option>)}
      </select>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

/** The same for yes or no. */
export function Tick({ isOn, change }: { isOn: boolean; change: (isOn: boolean) => Change }) {
  const [draft, setDraft] = useDraft(isOn);
  const [error, run, isBusy] = useAnswer();
  return (
    <>
      <input type="checkbox" checked={draft} disabled={isBusy} onChange={async (e) => {
        const { changes, what } = change(e.currentTarget.checked);
        setDraft(e.currentTarget.checked);
        if (!(await run(() => api.edit(changes, what)))) setDraft(isOn);
      }} />
      <ErrorText>{error}</ErrorText>
    </>
  );
}

/** The last thing that the player told the app, to take it back. */
export function LastChange({ character: { undo } }: { character: CharacterView }) {
  const [error, run, isBusy] = useAnswer();
  if (undo === null) return null;
  return (
    <div class="last small" role="status">
      <span>Terakhir dicatat: <b>{undo}</b></span>
      <button class="link" disabled={isBusy} onClick={() => run(() => api.undo())}>{isBusy ? "Membatalkan…" : "Batalkan"}</button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

const ACTS = [1, 2, 3, 4, 5, 6, 7];
const actName = (act: number) => (act === 7 ? "Endgame" : `Act ${act}`);

/** Every act takes something off the resistances, and only the player knows how far the character is. */
function ActChoice({ act, guess }: { act: number; guess: number }) {
  const change = (act: number): Change => ({ changes: [{ act }], what: `Pindah ke ${actName(act)}` });
  return (
    <>
      <label class="row small dim">Sampai di
        <Choice value={act} change={change} options={ACTS.map((n) => ({ value: n, text: `${actName(n)} (resist ${n === 1 ? "0" : `−${10 * (n - 1)}`}%)` }))} />
      </label>
      {guess > act && (
        <span class="small">Dari jumlah passive-mu, kamu mungkin sudah di {actName(guess)}. <Did isLink {...change(guess)}>Ya, ganti ke {actName(guess)}</Did></span>
      )}
    </>
  );
}

export function LevelBar({ character: { info: { level, act, actGuess } } }: { character: CharacterView }) {
  const [isOpen, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const wanted = /^\d{1,3}$/.test(typed) ? Number(typed) : 0;
  const isGood = wanted >= 1 && wanted <= 100 && wanted !== level;
  return (
    <div class="levelbar">
      {level < 100 && <Did changes={[{ level: level + 1 }]} what={`Naik ke level ${level + 1}`}>Naik ke level {level + 1}</Did>}
      {!isOpen ? <button class="link small" onClick={() => setOpen(true)}>Level lain</button> : (
        <span class="row">
          <label class="row small dim">Level
            <input class="amount" inputMode="numeric" value={typed} onInput={(e) => setTyped(e.currentTarget.value.trim())} />
          </label>
          <Did changes={[{ level: wanted }]} what={`Level ${level} jadi ${wanted}`} isDisabled={!isGood} onDone={() => setOpen(false)}>Simpan level</Did>
        </span>
      )}
      <ActChoice act={act} guess={actGuess} />
    </div>
  );
}

const ATTRIBUTES: Record<Attribute, string> = { Str: "Strength", Dex: "Dexterity", Int: "Intelligence" };

/** For the passives that let the player choose. */
export const AttributeChoice = ({ value, onChange }: { value: Attribute | ""; onChange: (attribute: Attribute) => void }) => (
  <label class="row small dim">Attribute di jalurnya
    <select value={value} onChange={(e) => onChange(e.currentTarget.value as Attribute)}>
      <option value="" disabled>Pilih…</option>
      {Object.entries(ATTRIBUTES).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  </label>
);

type TookProps = {
  passive: { id: number; name: string; points: number; hasAttributes: boolean };
  /** Exactly this way to it. Without it, the one that PoB finds. */
  nodes?: number[];
  onBusy?: (isBusy: boolean) => void;
};

/** "I took this passive", with the choice for the passives on the way that let the player choose an attribute. */
export function Took({ passive: { id, name, points, hasAttributes }, nodes, onBusy }: TookProps) {
  const [attribute, setAttribute] = useState<Attribute | "">("");
  return (
    <div class="row took">
      {hasAttributes && <AttributeChoice value={attribute} onChange={setAttribute} />}
      <Did changes={[{ ...(nodes ? { takeAll: nodes } : { take: id }), ...(attribute ? { attribute } : {}) }]} what={`Passive ${name}, ${points} poin`} isMain isDisabled={hasAttributes && !attribute} onBusy={onBusy} label={`Sudah kuambil ${name}`}>Sudah kuambil</Did>
    </div>
  );
}

const KINDS: Record<string, string> = { Notable: "notable", Keystone: "keystone", Socket: "soket jewel" };

/** For what the player took without the advice of the app, or gave back. */
export function FindPassive({ character }: { character: CharacterView }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; savedAt: number; answer: FindAnswer } | null>(null);
  const [isBusy, setBusy] = useState(false);
  const search = async () => {
    setBusy(true);
    const answer = await api.findPassives(query).catch((): FindAnswer => ({ ok: false, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." }));
    setBusy(false);
    setFound({ query, savedAt: character.savedAt, answer });
  };
  // After a change the distances are others.
  const answer = found?.savedAt === character.savedAt ? found.answer : null;
  return (
    <section>
      <h2>Mengambil passive lain?</h2>
      <p class="dim small">Cari menurut nama atau efeknya, dalam bahasa Inggris seperti di game. Yang sudah kamu punya bisa dikembalikan dari sini juga.</p>
      <form class="row" onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <label class="row small dim">Cari passive
          <input class="find" value={query} spellcheck={false} onInput={(e) => setQuery(e.currentTarget.value)} />
        </label>
        <button disabled={isBusy || !query.trim()}>Cari</button>
      </form>
      {answer && !answer.ok && <ErrorText>{answer.message}</ErrorText>}
      {answer?.ok && answer.passives.length === 0 && <p role="status">Tidak ada passive dengan kata itu yang bisa dijangkau.</p>}
      {answer?.ok && (
        <div class="stack" data-testid="hasil-passive">
          {answer.passives.map((passive) => <Found key={passive.id} passive={passive} />)}
          {answer.more > 0 && <p class="dim small">Dan {answer.more} lainnya. Tambahkan kata supaya lebih sempit.</p>}
        </div>
      )}
    </section>
  );
}

function Found({ passive }: { passive: FoundPassive }) {
  const { id, name, kind, points, stats, path, isTaken } = passive;
  const [isLit, setLit] = useState(false);
  return (
    <article class="card tight">
      <div class="row">
        <h3 class="plate">{name}</h3>
        {!isTaken && <Dots points={points} isLit={isLit} />}
        {KINDS[kind] && <span class="chip">{KINDS[kind]}</span>}
        <span class="chip">{isTaken ? "sudah kamu punya" : `${points} poin`}</span>
      </div>
      <ul class="plain">{stats.map((line) => <li key={line}>{line}</li>)}</ul>
      {!isTaken && points > 1 && <p class="dim small">Jalurnya: {path.join(" → ")}.</p>}
      {isTaken ? (
        <div class="row took">
          <Did changes={[{ refund: id }]} what={`Mengembalikan ${name}, ${points} poin`} label={`Sudah kukembalikan ${name}`}>Sudah kukembalikan</Did>
          {points > 1 && <span class="dim small">Ikut kembali {points - 1} passive lain yang hanya tersambung lewat ini.</span>}
        </div>
      ) : <Took passive={passive} onBusy={setLit} />}
    </article>
  );
}
