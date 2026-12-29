// Karakterku: the character as PoB calculates it.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { formatDate } from "../../core/messages.ts";
import { describeChange, isAlike } from "../../core/history.ts";
import { type NextStep, nextSteps } from "../../core/next.ts";
import { formatNumber, percent } from "../../core/numbers.ts";
import type { CharacterView, LevelUpPlan, Snapshot, View } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { fall, play } from "../motion.tsx";
import { NextAct } from "./next-act.tsx";
import { BuildList, Confirm, CreateForm, describeSkill, Dots, EnemyTooHard, ErrorText, ItemName, useAnswer } from "../parts.tsx";

const HISTORY_SHOWN = 8;

type Props = { view: View; character: CharacterView; open: (step: NextStep) => void };

export function CharacterScreen({ view, character, open, openCard }: Props & { openCard: () => void }) {
  return (
    <>
      <EnemyTooHard character={character} />
      {character.skillQuestion === "changed-in-pob" && <SkillChanged character={character} />}
      <Next view={view} character={character} open={open} />
      <NextAct character={character} />
      <Gear gear={character.info.gear} weakest={view.craft.hint?.slot ?? null} openCard={openCard} />
      <Unread character={character} />
      <History character={character} />
    </>
  );
}

/** What to do now. The best passive and support gem are worked out when this screen opens. */
function Next({ view, character, open }: Props) {
  const key = JSON.stringify([character.id, character.savedAt, character.skill, character.focus, character.enemy]);
  const [state, setState] = useState<{ key: string; plan: LevelUpPlan | null } | null>(null);
  useEffect(() => {
    let isCurrent = true;
    const show = (plan: LevelUpPlan | null) => isCurrent && setState({ key, plan });
    api.planLevelUp(null).then((answer) => show(answer.ok ? answer.plan : null), () => show(null));
    return () => void (isCurrent = false);
  }, [key]);
  // Against the wrong enemy the advice would be wrong too.
  const isWaiting = character.isEnemyTooHard;
  const isBusy = !isWaiting && (state?.key !== key || view.craft.status === "busy");
  const steps = isWaiting ? [] : nextSteps(view, state?.key === key ? state.plan : null);
  const list = useRef<HTMLOListElement>(null);
  const places = useRef(new Map<string, DOMRect>());
  const names = steps.map(({ plate }) => plate.name).join("|");
  // What was there already moves to its new rank, and what is new falls down like loot.
  useLayoutEffect(() => {
    const before = places.current;
    places.current = new Map();
    list.current?.querySelectorAll<HTMLElement>("[data-plate]").forEach((plate, index) => {
      const [name, now] = [plate.dataset.plate!, plate.getBoundingClientRect()];
      const old = before.get(name);
      places.current.set(name, now);
      if (!old) void fall(plate, index * 90);
      else if (old.top !== now.top || old.width !== now.width) void play(plate, [{ transform: `translate(${old.left - now.left}px, ${old.top - now.top}px) scale(${old.width / now.width}, ${old.height / now.height})` }, { transform: "none" }], 320);
    });
  }, [names]);
  return (
    <section class="next" aria-labelledby="next-title">
      <div class="row">
        <h1 id="next-title">Berikutnya</h1>
        <span class="end dim small" role="status">{isBusy ? "Menghitung…" : ""}</span>
      </div>
      {isWaiting && <p>Jawab dulu pertanyaan di atas, supaya sarannya tidak untuk musuh yang salah.</p>}
      {steps.length === 0 && !isBusy && !isWaiting && <p>Belum ada yang bisa menaikkan karaktermu sekarang. Lanjutkan grinding, dan cek item yang kamu temukan.</p>}
      <ol class="drops" ref={list}>
        {steps.map((step) => {
          const { title, score, note, plate, points, detail } = step;
          return (<li key={title}>
            <button class="drop" aria-label={`${title}. ${note ?? `Nilai ${percent(score!)}`}`} onClick={() => open(step)}>
              <span class="gain num">{score === null ? <small>{note}</small> : <><small>Nilai</small> {percent(score)}</>}</span>
              <span>
                <span class={`plate ${plate.kind} ${plate.rarity ?? ""}`} data-plate={plate.name}><ItemName name={plate.name} /></span>
                <span class="about">{points !== null && <Dots points={points} />}{detail}</span>
              </span>
            </button>
          </li>);
        })}
        {/* The places are there while the first advice is worked out. */}
        {steps.length === 0 && isBusy && [18, 14, 11].map((letters) => (
          <li class="ghost" key={letters} aria-hidden="true"><div class="drop"><span /><span><span class="plate">{"m".repeat(letters)}</span><span class="about">&nbsp;</span></span></div></li>
        ))}
      </ol>
    </section>
  );
}

/** Where things are worn, like in the inventory of the game. */
const DOLL = ["Weapon 1", "Helmet", "Amulet", "Ring 1", "Body Armour", "Ring 2", "Gloves", "Belt", "Boots"];

/** weakest: the slot that is easiest to improve while playing. */
function Gear({ gear, weakest, openCard }: { gear: CharacterView["info"]["gear"]; weakest: string | null; openCard: () => void }) {
  const others = gear.filter(({ slot }) => !DOLL.includes(slot));
  return (
    <section>
      <div class="row section">
        <h2>Gear yang dipakai</h2>
        <button class="link end" onClick={openCard}>Buat kartu untuk dipamerkan</button>
      </div>
      <ul class="doll">
        {DOLL.map((slot) => {
          const item = gear.find((one) => one.slot === slot);
          const isWeakest = slot === weakest;
          return (
            <li key={slot} class={isWeakest ? "weak" : undefined}>
              <span>{slot}{isWeakest && ", paling mudah diperbaiki"}</span>
              {item ? <b class={item.rarity}><ItemName name={item.name} /></b> : <span>kosong</span>}
            </li>
          );
        })}
      </ul>
      {others.length > 0 && <dl class="gear">{others.map((item) => <div key={item.slot}><dt>{item.slot}</dt><dd class={item.rarity}>{item.name}</dd></div>)}</dl>}
    </section>
  );
}

function Unread({ character }: { character: CharacterView }) {
  const lines = character.info.gear.flatMap((item) => item.unread.map((line) => `${item.name}: ${line}`));
  if (lines.length === 0) return null;
  return (
    <details>
      <summary>{lines.length} efek gear belum dihitung PoB</summary>
      <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>
    </details>
  );
}

function SkillChanged({ character }: { character: CharacterView }) {
  const [error, run, isBusy] = useAnswer();
  const { skill, info: { fileSkill } } = character;
  return (
    <div class="notice" role="status">
      <p>Di PoB, skill utamanya sekarang {describeSkill(fileSkill)}. Item masih dinilai untuk {describeSkill(skill)}.</p>
      <div class="row">
        {fileSkill && <button disabled={isBusy} onClick={() => run(() => api.confirmSkill(fileSkill))}>Pakai {describeSkill(fileSkill)}</button>}
        <button disabled={isBusy} onClick={() => run(() => api.confirmSkill(skill!))}>Tetap {describeSkill(skill)}</button>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

type CharactersProps = { view: View; active: CharacterView; onCreated: () => void; openTransfer: () => void };

export function Characters({ view, active, onCreated, openTransfer }: CharactersProps) {
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  return (
    <section class="panel" aria-label="Ganti karakter">
      <h2>Karakter di aplikasi ini</h2>
      {view.characters.map(({ id, name }) => (
        <div class="row" key={id}>
          {id === active.id ? <span>{name} <span class="dim">(aktif)</span></span> : <button class="link" onClick={() => api.activate(id)}>{name}</button>}
          <button class="link danger end" aria-label={`Hapus ${name} dari aplikasi`} onClick={() => setRemoving({ id, name })}>Hapus</button>
        </div>
      ))}
      <h2>Buat karakter baru</h2>
      <CreateForm onCreated={onCreated} />
      <h2>Tambah dari build yang tersimpan di PoB</h2>
      <BuildList builds={view.builds} />
      <h2>Tambah dari kode, link, atau berkas</h2>
      <button onClick={openTransfer}>Buka Impor &amp; ekspor</button>
      {removing && (
        <Confirm title={`Hapus ${removing.name} dari aplikasi?`} action="Hapus" onCancel={() => setRemoving(null)} onConfirm={() => {
          setRemoving(null);
          void api.removeCharacter(removing.id);
        }}>
          Riwayat dan item di Rak milik karakter ini ikut dihapus dari aplikasi. Build di PoB tidak ikut terhapus.
        </Confirm>
      )}
    </section>
  );
}

function History({ character: { history } }: { character: CharacterView }) {
  const [isAll, setAll] = useState(false);
  if (history.length === 0) return null;
  const shown = isAll ? history : history.slice(0, HISTORY_SHOWN);
  return (
    <>
      <h2>Riwayat</h2>
      <Trends history={history} />
      <div class="scroll">
        <table class="num history">
          <thead><tr><th>Disimpan</th><th class="n">Level</th><th class="n">Life</th><th class="n">DPS</th><th>Yang berubah</th></tr></thead>
          <tbody>
            {shown.map((version, index) => {
              const older = history[index + 1];
              const changes = older ? describeChange(version, older) : [];
              return (
                <tr key={version.savedAt}>
                  <td>{formatDate(version.savedAt)}</td>
                  <td class="n" aria-label={`Level ${version.level}`}>{version.level}</td>
                  <td class="n">{formatNumber(version.stats.Life)}</td>
                  <td class="n">{version.dps.value === null ? "–" : formatNumber(version.dps.value)}</td>
                  <td>{!older ? <span class="dim">versi pertama</span> : changes.length === 0 ? <span class="dim">tidak ada catatan</span> : changes.map((change) => <div key={change}>{change}</div>)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!isAll && history.length > HISTORY_SHOWN && <button class="link" onClick={() => setAll(true)}>Tampilkan semua {history.length} versi</button>}
    </>
  );
}

/** Life and damage over the versions that can be compared with the newest one. */
function Trends({ history }: { history: Snapshot[] }) {
  const [newest] = history;
  const alike = history.filter((version) => isAlike(version, newest)).reverse();
  if (alike.length < 3) return null;
  return (
    <div class="two trends">
      <Trend name={newest.dps.kind === "full" ? "Full DPS" : "DPS"} points={alike.map(({ savedAt, dps }) => ({ savedAt, value: dps.value ?? 0 }))} />
      <Trend name="Life" points={alike.map(({ savedAt, stats }) => ({ savedAt, value: stats.Life }))} />
    </div>
  );
}

const [WIDTH, HEIGHT, EDGE] = [300, 72, 6];

function Trend({ name, points }: { name: string; points: { savedAt: number; value: number }[] }) {
  const values = points.map(({ value }) => value);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const x = (index: number) => EDGE + (index * (WIDTH - 2 * EDGE)) / (points.length - 1);
  // The height is at least a tenth of the value, so that a small change looks small.
  const span = Math.max(high - low, high / 10) || 1;
  const y = (value: number) => HEIGHT / 2 - ((value - (low + high) / 2) / span) * (HEIGHT - 2 * EDGE);
  const [first, last] = [values[0], values.at(-1)!];
  const change = first ? percent(Math.round((last / first - 1) * 1000) / 10) : null;
  return (
    <figure class="trend">
      <figcaption class="row num"><span class="dim">{name}</span><b>{formatNumber(last)}</b>{change && <span class="end dim small">{change} dari {points.length} versi</span>}</figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${name} dari ${formatNumber(first)} menjadi ${formatNumber(last)}`}>
        <polyline points={values.map((value, index) => `${x(index)},${y(value)}`).join(" ")} />
        {points.map(({ savedAt, value }, index) => <circle key={savedAt} cx={x(index)} cy={y(value)} r="3"><title>{formatDate(savedAt)}: {formatNumber(value)}</title></circle>)}
      </svg>
    </figure>
  );
}
