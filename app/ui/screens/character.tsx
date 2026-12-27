// Karakterku: the character as PoB calculates it.
import { useEffect, useState } from "preact/hooks";
import { formatDate } from "../../core/messages.ts";
import { describeChange, isAlike } from "../../core/history.ts";
import { type NextStep, nextSteps } from "../../core/next.ts";
import { formatNumber, percent } from "../../core/numbers.ts";
import type { CharacterView, LevelUpPlan, Resist, Snapshot, View } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { LastChange, LevelBar } from "../changes.tsx";
import { Arrow } from "../icons.tsx";
import { Against, BuildList, CodeForm, Confirm, CreateForm, describeSkill, EnemyTooHard, ErrorText, SkillPicker, useAnswer } from "../parts.tsx";

const RESISTS: Resist[] = ["Fire", "Cold", "Lightning", "Chaos"];
const HITS = ["Physical", ...RESISTS] as const;
const HISTORY_SHOWN = 8;

type Props = { view: View; character: CharacterView; open: (tab: NextStep["tab"] | "edit") => void };

export function CharacterScreen({ view, character, open }: Props) {
  const [isSwitching, setSwitching] = useState(false);
  const [isChoosing, setChoosing] = useState(false);
  const { info } = character;
  const { stats, dps } = info;
  return (
    <>
      <div class="row">
        <h1>{character.name}</h1>
        <span class="dim">{info.ascendClassName === "None" ? info.className : info.ascendClassName} level {info.level}</span>
        <button class="end" aria-expanded={isSwitching} onClick={() => {
          setSwitching(!isSwitching);
          if (!isSwitching) void api.rescan();
        }}>Ganti karakter</button>
      </div>
      <p class="dim small">
        {character.isEdited ? `Diperbarui di aplikasi ini, ${formatDate(character.savedAt)}.` : `Data per ${formatDate(character.savedAt)}.`} Kalau
        ada yang berubah di game, catat di Naik level, Cek item, atau Ubah karakter. Bisa juga impor lagi di PoB lalu Save.
      </p>
      <LevelBar character={character} />
      <LastChange character={character} />
      {isSwitching && <Characters view={view} active={character} onCreated={() => open("edit")} />}
      <EnemyTooHard character={character} />
      {character.skillQuestion === "changed-in-pob" && <SkillChanged character={character} />}

      <Next view={view} character={character} open={open} />

      <div class="totals num">
        <div><strong>{formatNumber(stats.Life)}</strong><span class="dim">Life</span></div>
        <div><strong>{formatNumber(stats.EnergyShield)}</strong><span class="dim">Energy Shield</span></div>
        <div>
          <strong>{dps.value === null ? "–" : formatNumber(dps.value)}</strong>
          <span class="dim">
            {character.skillLabel === null ? "Build ini belum punya skill"
              : dps.value === null ? `PoB tidak punya angka DPS untuk ${character.skillLabel}`
              : dps.kind === "full" ? character.skillLabel
              : `DPS dihitung untuk skill ${character.skillLabel}`}
          </span>{" "}
          {info.skills.length > 1 && !isChoosing && <button class="link small" onClick={() => setChoosing(true)}>Ganti skill</button>}
          {/* The game rounds up. */}
          {info.panelDps !== null && <p class="dim small">Di panel Skills game: sekitar {formatNumber(Math.ceil(info.panelDps))}. Di sana armour dan resist musuh tidak dihitung.</p>}
        </div>
      </div>
      <Against character={character} />
      {isChoosing && (
        <div class="card">
          <SkillPicker character={character} onDone={() => setChoosing(false)} onCancel={() => setChoosing(false)} />
        </div>
      )}

      <div class="two">
        <section>
          <h2>Resist dibanding batasnya</h2>
          <div class="resist num">
            {RESISTS.map((type) => {
              const [value, cap] = [stats[`${type}Resist`], info.resistCaps[type]];
              return [
                <span>{type}</span>,
                <progress class={`bar ${type}`} max={cap} value={Math.max(0, value)} aria-label={`${type} Resistance`} />,
                <span class={`n ${value < 0 ? "down" : ""}`}>{value < 0 ? `−${-value}` : value} / {cap}%</span>,
              ];
            })}
          </div>
        </section>
        <section>
          <h2>Pukulan terbesar yang masih bisa ditahan (max hit)</h2>
          <table class="num">
            <tbody>
              {HITS.map((type) => (
                <tr key={type}>
                  <td>{type}{type === character.weakestHit && <span class="down"> paling lemah</span>}</td>
                  <td class="n">{formatNumber(stats[`${type}MaximumHitTaken`])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <h2>Gear yang dipakai</h2>
      <dl class="gear">
        {info.gear.map((item) => (
          <div key={item.slot}><dt>{item.slot}</dt><dd class={item.rarity}>{item.name}</dd></div>
        ))}
      </dl>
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
  return (
    <section class="card next" aria-labelledby="next-title">
      <div class="row">
        <h2 id="next-title">Berikutnya</h2>
        <span class="end dim small" role="status">{isBusy ? "Menghitung…" : ""}</span>
      </div>
      {isWaiting && <p>Jawab dulu pertanyaan di atas, supaya sarannya tidak untuk musuh yang salah.</p>}
      {steps.length === 0 && !isBusy && !isWaiting && <p>Belum ada yang bisa menaikkan karaktermu sekarang. Lanjutkan grinding, dan cek item yang kamu temukan.</p>}
      <ol class="nextsteps">
        {steps.map(({ tab, title, score, note }) => (
          <li key={title}>
            <button onClick={() => open(tab)}>
              <span>{title}</span>
              <span class={`num end ${score === null ? "dim small" : "score up"}`}>{note ?? `Nilai ${percent(score!)}`}</span>
              <Arrow />
            </button>
          </li>
        ))}
      </ol>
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

function Characters({ view, active, onCreated }: { view: View; active: CharacterView; onCreated: () => void }) {
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  return (
    <div class="card">
      <h3>Karakter di aplikasi ini</h3>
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
      <CodeForm />
      {removing && (
        <Confirm title={`Hapus ${removing.name} dari aplikasi?`} action="Hapus" onCancel={() => setRemoving(null)} onConfirm={() => {
          setRemoving(null);
          void api.removeCharacter(removing.id);
        }}>
          Riwayat dan item di Rak milik karakter ini ikut dihapus dari aplikasi. Build di PoB tidak ikut terhapus.
        </Confirm>
      )}
    </div>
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
