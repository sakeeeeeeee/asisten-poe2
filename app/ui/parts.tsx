// Pieces that more than one screen uses.
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { formatDate } from "../core/messages.ts";
import { formatNumber } from "../core/numbers.ts";
import type { Answer, BuildFile, CharacterView, Dps, SkillChoice, SkillDps, View } from "../core/types.ts";
import { api } from "./bridge.ts";

/** What is not as it should be, above every screen. */
export function Notices({ view }: { view: View }) {
  if (view.notices.length === 0) return null;
  return (
    <div class="notice" role="status">
      {view.notices.map((notice) => <p key={notice}>{notice}</p>)}
      <button onClick={() => api.rescan()} disabled={view.busy !== null}>Periksa ulang</button>
    </div>
  );
}

export const ErrorText = ({ children }: { children: string | null }) =>
  children ? <p class="error" role="alert">{children}</p> : null;

/** What the player is typing or has just chosen, also while it is still being saved. Starts again when the saved value changes. Not with an effect: that
 * runs a moment after the field has appeared, and would then wipe out the first letters. */
export function useDraft<T extends string | number | boolean>(saved: T): [T, (draft: T) => void] {
  const [state, setState] = useState({ saved, draft: saved });
  const current = state.saved === saved ? state : { saved, draft: saved };
  return [current.draft, (draft) => setState({ saved, draft })];
}

/** Runs something that can be refused, and keeps the reason for the player. */
export function useAnswer(): [error: string | null, run: (work: () => Promise<Answer>) => Promise<boolean>, isBusy: boolean] {
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const run = async (work: () => Promise<Answer>) => {
    setBusy(true);
    const answer = await work().catch((): Answer => ({ ok: false, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." }));
    setBusy(false);
    setError(answer.ok ? null : answer.message);
    return answer.ok;
  };
  return [error, run, isBusy];
}

type ConfirmProps = { title: string; children: ComponentChildren; action: string; onConfirm: () => void; onCancel: () => void };

/** Asks before something is removed. Escape and "Batal" leave everything as it is. */
export function Confirm({ title, children, action, onConfirm, onCancel }: ConfirmProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current!.showModal(), []);
  return (
    <dialog ref={dialog} onClose={onCancel} aria-labelledby="confirm-title">
      <h3 id="confirm-title">{title}</h3>
      <p>{children}</p>
      <div class="row">
        <button class="danger" onClick={onConfirm}>{action}</button>
        <button autofocus onClick={onCancel}>Batal</button>
      </div>
    </dialog>
  );
}

/** The builds that are saved in PoB, to make one of them the character. */
export function BuildList({ builds }: { builds: BuildFile[] }) {
  const [error, run, isBusy] = useAnswer();
  return (
    <>
      <div class="list">
        {builds.map((build) => (
          <button key={build.path} disabled={isBusy} onClick={() => run(() => api.addCharacter(build.path))}>
            <span>{build.name}</span>
            <span class="dim">{build.className} level {build.level}</span>
            <span class="dim small end">disimpan {formatDate(build.savedAt)}</span>
          </button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

/** For a build that is not saved on this computer. */
export function CodeForm() {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, run, isBusy] = useAnswer();
  return (
    <details>
      <summary>Punya kode build dari PoB?</summary>
      <label class="title" for="code-name">Nama karakter</label>
      <input id="code-name" value={name} onInput={(e) => setName(e.currentTarget.value)} />
      <label class="title" for="code">Kode build</label>
      <textarea id="code" value={code} onInput={(e) => setCode(e.currentTarget.value)} />
      <p class="dim small">Di PoB: Import/Export Build, Generate, lalu Copy. Karakter dari kode tidak ikut berubah saat kamu menyimpan di PoB.</p>
      <button disabled={isBusy} onClick={() => run(() => api.addFromCode(name, code))}>Pakai kode ini</button>
      <ErrorText>{error}</ErrorText>
    </details>
  );
}

export const describeDps = ({ value }: Dps) => (value === null ? "PoB tidak punya angka DPS-nya" : `DPS ${formatNumber(value)}`);

export const describeSkill = (skill: SkillChoice | null) =>
  !skill ? "belum dipilih" : skill.kind === "full" ? "Full DPS" : skill.nth > 1 ? `${skill.name} (ke-${skill.nth})` : skill.name;

const isSame = (a: SkillChoice | null, b: SkillChoice | null) => JSON.stringify(a) === JSON.stringify(b);

/** Lets the player choose the skill that items are judged for. */
export function SkillPicker({ character, onDone, onCancel }: { character: CharacterView; onDone?: () => void; onCancel?: () => void }) {
  const { info } = character;
  const [damage, setDamage] = useState<SkillDps[] | null>(null);
  const [chosen, setChosen] = useState<SkillChoice | null>(character.skillQuestion ? info.fileSkill : character.skill);
  const [error, run, isBusy] = useAnswer();
  useEffect(() => {
    let isCurrent = true;
    api.skillDps().then((list) => isCurrent && setDamage(list), () => isCurrent && setDamage([]));
    return () => void (isCurrent = false);
  }, [character.id, character.savedAt]);

  const dpsOf = (skill: { name: string; nth: number }) => damage?.find((d) => d.name === skill.name && d.nth === skill.nth)?.dps;
  const ticked = info.skills.filter((skill) => skill.inFullDps).length;
  const choices = [
    ...info.skills
      .map((skill) => ({ choice: { kind: "skill", name: skill.name, nth: skill.nth } as SkillChoice, dps: dpsOf(skill) }))
      .sort((a, b) => (b.dps?.value ?? -1) - (a.dps?.value ?? -1)),
    ...(ticked > 0 ? [{ choice: { kind: "full" } as SkillChoice, dps: undefined }] : []),
  ];
  return (
    <div>
      <h3 id="skill-title">Skill apa yang paling sering kamu pakai untuk menyerang?</h3>
      <p class="dim small">
        {character.skillQuestion === "missing" && "Skill yang kamu pilih dulu sudah tidak ada di build ini. "}
        Semua item dinilai untuk skill ini. Di PoB yang terpilih {describeSkill(info.fileSkill)}.
      </p>
      <div class="list" role="radiogroup" aria-labelledby="skill-title">
        {choices.map(({ choice, dps }) => (
          <label key={JSON.stringify(choice)}>
            <input type="radio" name="skill" checked={isSame(choice, chosen)} onChange={() => setChosen(choice)} />
            <span>{describeSkill(choice)}</span>
            <span class="dim num end">
              {choice.kind === "full" ? `gabungan ${ticked} skill yang dicentang di PoB` : dps ? describeDps(dps) : damage ? "" : "menghitung…"}
            </span>
          </label>
        ))}
      </div>
      <div class="row">
        <button class="main" disabled={!chosen || isBusy} onClick={async () => (await run(() => api.confirmSkill(chosen!))) && onDone?.()}>
          {chosen ? `Pakai ${describeSkill(chosen)}` : "Pilih satu skill"}
        </button>
        {onCancel && <button onClick={onCancel}>Batal</button>}
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
