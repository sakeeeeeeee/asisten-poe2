// Resource: what the player has, filled in by hand, for each league.
import { useState } from "preact/hooks";
import { CURRENCIES, type Resources, type View } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { ErrorText, useAnswer } from "../parts.tsx";

export function ResourceScreen({ view }: { view: View }) {
  const { resources, craftNames } = view;
  const league = view.character?.league ?? "";
  const [error, run] = useAnswer();
  const save = (change: Partial<Resources>) => run(() => api.setResources(league, { ...resources, ...change }));
  const setCount = (name: string, count: number | null) => save({
    items: count === null ? resources.items.filter((item) => item.name !== name)
      : resources.items.map((item) => (item.name === name ? { name, count } : item)),
  });
  return (
    <>
      <div class="row">
        <h1>Resource</h1>
        <League league={league} known={view.leagues} />
      </div>
      <p class="dim small">
        {league ? `Catatan untuk league ${league}. ` : ""}Boleh dikosongkan. Nanti dipakai untuk saran craft.
      </p>
      <div class="fields">
        {CURRENCIES.map((name) => (
          <Count key={name} label={name} value={resources.currency[name] ?? null} onSave={(count) => {
            const { [name]: _old, ...others } = resources.currency;
            return save({ currency: count === null ? others : { ...others, [name]: count } });
          }} />
        ))}
      </div>
      <AddItem names={[...craftNames.essences, ...craftNames.runes]} onAdd={(name) =>
        resources.items.some((item) => item.name === name) ? Promise.resolve(true) : save({ items: [...resources.items, { name, count: 1 }] })} />
      <ul class="items">
        {resources.items.map(({ name, count }) => (
          <li key={name}>
            <Count label={`Jumlah ${name}`} isLabelHidden value={count} onSave={(value) => setCount(name, value ?? 0)} />
            <span>{name}</span>
            <button class="link danger end" aria-label={`Hapus ${name}`} onClick={() => setCount(name, null)}>Hapus</button>
          </li>
        ))}
      </ul>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

/** What the player is typing. Starts again when the saved value changes. Not with an effect: that
 * runs a moment after the field has appeared, and would then wipe out the first letters. */
function useDraft(saved: string): [string, (draft: string) => void] {
  const [state, setState] = useState({ saved, draft: saved });
  const current = state.saved === saved ? state : { saved, draft: saved };
  return [current.draft, (draft) => setState({ saved, draft })];
}

function League({ league, known }: { league: string; known: string[] }) {
  const [value, setValue] = useDraft(league);
  const save = () => value.trim() !== league && api.setLeague(value);
  return (
    <label class="row end small dim">League
      <input list="leagues" value={value} placeholder="Ketik nama league" onInput={(e) => setValue(e.currentTarget.value)}
        onChange={save} onKeyDown={(e) => e.key === "Enter" && save()} />
      <datalist id="leagues">{known.map((name) => <option key={name} value={name} />)}</datalist>
    </label>
  );
}

type CountProps = { label: string; isLabelHidden?: boolean; value: number | null; onSave: (count: number | null) => Promise<boolean> };

/** A whole number, or nothing. Saves when the player leaves the field. */
function Count({ label, isLabelHidden, value, onSave }: CountProps) {
  const [draft, setDraft] = useDraft(value === null ? "" : String(value));
  const [isWrong, setWrong] = useState(false);
  const save = () => {
    const text = draft.trim();
    const isGood = text === "" || (/^\d+$/.test(text) && Number.isSafeInteger(Number(text)));
    setWrong(!isGood);
    if (isGood) void onSave(text === "" ? null : Number(text));
  };
  return (
    <div class="field">
      <label>
        {!isLabelHidden && label}
        <input inputMode="numeric" aria-label={isLabelHidden ? label : undefined} aria-invalid={isWrong} value={draft}
          onInput={(e) => setDraft(e.currentTarget.value)} onChange={save} />
      </label>
      <ErrorText>{isWrong ? "Isi dengan angka bulat, 0 atau lebih." : null}</ErrorText>
    </div>
  );
}

function AddItem({ names, onAdd }: { names: string[]; onAdd: (name: string) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const [isUnknown, setUnknown] = useState(false);
  const add = async () => {
    const name = names.find((name) => name.toLowerCase() === text.trim().toLowerCase());
    setUnknown(!name);
    if (name && (await onAdd(name))) setText("");
  };
  return (
    <>
      <label class="title" for="craft-name" style={{ marginTop: "22px" }}>Tambah essence atau rune</label>
      <div class="row">
        <input id="craft-name" list="craft-names" value={text} placeholder="Ketik sebagian namanya" onInput={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => e.key === "Enter" && add()} />
        <datalist id="craft-names">{names.map((name) => <option key={name} value={name} />)}</datalist>
        <button onClick={add}>Tambah</button>
      </div>
      <ErrorText>{isUnknown ? "Nama itu tidak dikenal PoB. Pilih nama dari daftar yang muncul saat kamu mengetik." : null}</ErrorText>
    </>
  );
}
