// Pieces that more than one screen uses.
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { describeEnemy, formatDate } from "../core/messages.ts";
import { formatNumber } from "../core/numbers.ts";
import { type Answer, type BuildFile, type CharacterView, type Dps, ENEMY_CHOICES, type EnemyChoice, type SkillChoice, type SkillDps, type StartOptions, type View } from "../core/types.ts";
import { api } from "./bridge.ts";
import { play } from "./motion.tsx";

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

/** Makes a character without PoB. onCreated: the player goes on by filling it in. */
export function CreateForm({ onCreated }: { onCreated: () => void }) {
  const [start, setStart] = useState<StartOptions | null>(null);
  const [name, setName] = useState("");
  const [className, setClass] = useState("");
  const [level, setLevel] = useState("1");
  const [chosenAct, setAct] = useState<number | null>(null);
  const [error, run, isBusy] = useAnswer();
  useEffect(() => {
    let isCurrent = true;
    api.startOptions().then((answer) => isCurrent && answer.ok && setStart(answer.options), () => {});
    return () => void (isCurrent = false);
  }, []);
  const number = /^\d{1,3}$/.test(level) ? Number(level) : 0;
  const isGood = number >= 1 && number <= 100;
  const act = chosenAct ?? Math.max(1, start?.actLevels.filter((from) => from <= number).length ?? 1);
  return (
    <form class="create" onSubmit={async (e) => {
      e.preventDefault();
      if (await run(() => api.createCharacter({ name, className, level: number, act }))) onCreated();
    }}>
      <div class="wishes">
        <label>Nama karakter <input value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
        <label>Class
          <select value={className} onChange={(e) => setClass(e.currentTarget.value)}>
            <option value="" disabled>{start ? "Pilih…" : "Memuat…"}</option>
            {start?.classes.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
        </label>
        <label>Level <input class="amount" inputMode="numeric" value={level} aria-invalid={!isGood} onInput={(e) => setLevel(e.currentTarget.value.trim())} /></label>
        <label>Sampai di
          <select value={act} onChange={(e) => setAct(Number(e.currentTarget.value))}>
            {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n === 7 ? "Endgame" : `Act ${n}`}</option>)}
          </select>
        </label>
      </div>
      <button class="main" disabled={isBusy || !className || !isGood}>{isBusy ? "Membuat…" : "Buat karakter"}</button>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

/** Grinding Gear Games asks for this sentence, in these words, in every program for its games. */
export const NotAffiliated = () => <p class="dim legal" lang="en">This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</p>;

/** Against whom everything is calculated, and lets the player change it. */
export function Against({ character }: { character: CharacterView }) {
  const { enemy, info } = character;
  const [choice, setChoice] = useDraft<EnemyChoice>(enemy);
  const [error, run, isBusy] = useAnswer();
  const names: Record<EnemyChoice, string> = {
    pob: `seperti di PoB: ${describeEnemy(info.fileEnemy)}`, monster: `monster biasa level ${info.level}`, boss: `boss biasa level ${info.level}`,
  };
  return (
    <>
      <label class="row small dim">Dihitung melawan
        <select value={choice} disabled={isBusy} onChange={(e) => {
          const enemy = e.currentTarget.value as EnemyChoice;
          setChoice(enemy);
          void run(() => api.setEnemy(enemy));
        }}>
          {ENEMY_CHOICES.map((name) => <option key={name} value={name}>{names[name]}</option>)}
        </select>
      </label>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

/** Offers an enemy of the level of the character, because PoB starts with the hardest one of all. */
export function EnemyTooHard({ character: { info, isEnemyTooHard } }: { character: CharacterView }) {
  const [error, run, isBusy] = useAnswer();
  if (!isEnemyTooHard) return null;
  return (
    <div class="notice" role="status">
      <b>Hitunganmu melawan musuh yang terlalu kuat</b>
      <p>
        PoB menganggap musuhmu {describeEnemy(info.fileEnemy)}, dengan {info.fileEnemy.resist}% resistance. Kamu level {info.level}, jadi item, passive,
        dan gem bisa salah dinilai. DPS-nya akan tampil berbeda dari jendela PoB kalau diganti.
      </p>
      <div class="row">
        <button class="main" disabled={isBusy} onClick={() => run(() => api.setEnemy("monster"))}>Pakai monster level {info.level}</button>
        <button disabled={isBusy} onClick={() => run(() => api.setEnemy("pob"))}>Tetap seperti PoB</button>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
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

const STEP = 22;

/** The way to a passive as it looks in the tree: one point for each passive, the last one large. isLit: they are taken now. */
export function Dots({ points, isLit = false }: { points: number; isLit?: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (isLit) svg.current!.querySelectorAll(".lit").forEach((point, index) => void play(point, [{ transform: "scale(.4)" }, { transform: "scale(1.4)" }, { transform: "scale(1)" }], 170, { delay: index * 90 }));
  }, [isLit]);
  const at = (index: number) => 6 + STEP * index + (index === points ? 4 : 0);
  const size = (index: number) => (index === points ? 8.5 : 5);
  const all = Array.from({ length: points + 1 }, (_, index) => index);
  return (
    <svg ref={svg} class="dots" viewBox={`0 0 ${at(points) + 10} 22`} style={{ width: `${at(points) + 10}px` }} aria-hidden="true" focusable="false">
      {all.slice(1).map((index) => <line key={`l${index}`} x1={at(index - 1) + size(index - 1)} x2={at(index) - size(index)} y1="11" y2="11" />)}
      {all.map((index) => <circle key={index} class={index === 0 ? "own" : isLit ? "lit" : undefined} cx={at(index)} cy="11" r={size(index)} />)}
    </svg>
  );
}

/** The name of an item as in the game: its own name, and under it what it is. */
export function ItemName({ name }: { name: string }) {
  const at = name.lastIndexOf(", ");
  return at < 0 ? <>{name}</> : <>{name.slice(0, at)}{" "}<small>{name.slice(at + 2)}</small></>;
}
