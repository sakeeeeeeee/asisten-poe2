// Ubah karakter: everything that the player has in the game, to fill in by hand.
import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { looksLikeItem } from "../../core/item-text.ts";
import type { BuildChange, BuildParts, CharacterView, FoundGem, GemsAnswer, PartsAnswer } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { Choice, Did, FindPassive, LastChange, LevelBar, Tick } from "../changes.tsx";
import { ErrorText, useAnswer } from "../parts.tsx";

export function EditScreen({ character }: { character: CharacterView }) {
  const key = JSON.stringify([character.id, character.savedAt, character.skill, character.enemy]);
  const [state, setState] = useState<{ key: string; answer: PartsAnswer } | null>(null);
  useEffect(() => {
    let isCurrent = true;
    const show = (answer: PartsAnswer) => isCurrent && setState({ key, answer });
    api.describeBuild().then(show, () => show({ ok: false, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." }));
    return () => void (isCurrent = false);
  }, [key]);
  const answer = state?.answer;
  const parts = answer?.ok ? answer.parts : null;
  return (
    <div data-testid="ubah-karakter" aria-busy={state?.key !== key}>
      <h1>Ubah karakter</h1>
      <p class="dim">Isi dengan yang kamu punya di game. DPS dan semua saran langsung dihitung ulang, dan setiap perubahan bisa dibatalkan.</p>
      <LevelBar character={character} />
      <LastChange character={character} />
      {!answer && <div class="card" role="status"><b>Membaca karakter…</b></div>}
      {answer && !answer.ok && <ErrorText>{answer.message}</ErrorText>}
      {parts && (
        <>
          <Ascendancy parts={parts} />
          <Gear parts={parts} />
          <Skills parts={parts} />
          <Taken parts={parts} />
          <FindPassive character={character} />
          <Quests parts={parts} />
        </>
      )}
    </div>
  );
}

function Ascendancy({ parts: { ascendancy, ascendancies } }: { parts: BuildParts }) {
  if (ascendancies.length === 0) return null;
  return (
    <label class="row small dim">Ascendancy
      <Choice value={ascendancy} options={[{ value: "None", text: "Belum punya" }, ...ascendancies.map((name) => ({ value: name, text: name }))]}
        change={(name) => ({ changes: [{ ascendancy: name }], what: `Ascendancy ${name === "None" ? "dilepas" : name}` })} />
    </label>
  );
}

// ---- Gear ----------------------------------------------------------------------

function Gear({ parts: { slots } }: { parts: BuildParts }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section>
      <h2>Gear</h2>
      <p class="dim small">Cara tercepat: tekan Ctrl+C di atas item dalam game, buka aplikasi ini, lalu tekan “Sudah kupakai” di Cek item. Lewat tabel ini kamu bisa memilih slotnya sendiri.</p>
      <table class="gear-edit">
        <tbody>
          {slots.map(({ slot, label, name, rarity }) => (
            <>
              <tr key={slot} data-slot={label}>
                <th scope="row">{label}</th>
                <td class={rarity ?? "dim"}>{name ?? "kosong"}</td>
                <td class="n actions">
                  <button class="link" aria-label={`Isi ${label}`} aria-expanded={open === slot} onClick={() => setOpen(open === slot ? null : slot)}>{name ? "Ganti" : "Isi"}</button>
                  {name && <Did isLink changes={[{ takeOff: slot }]} what={`${name} dilepas dari ${label}`} label={`Kosongkan ${label}`}>Kosongkan</Did>}
                </td>
              </tr>
              {open === slot && <tr key={`${slot}-isi`}><td colSpan={3}><PasteItem slot={slot} label={label} onDone={() => setOpen(null)} /></td></tr>}
            </>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function PasteItem({ slot, label, onDone }: { slot: string; label: string; onDone: () => void }) {
  const [text, setText] = useState("");
  const id = `isi-${slot.replaceAll(" ", "-")}`;
  const name = text.split("\n").map((line) => line.trim()).filter(Boolean)[2] ?? "Item";
  return (
    <>
      <label class="title" for={id}>Tempel teks item untuk {label}</label>
      <textarea id={id} value={text} spellcheck={false} onInput={(e) => setText(e.currentTarget.value.replaceAll("\r\n", "\n"))} />
      <div class="row" style={{ marginTop: "8px" }}>
        <Did changes={[{ wear: text, place: slot }]} what={`${name} dipakai di ${label}`} isDisabled={!looksLikeItem(text)} onDone={onDone}>Pakai di {label}</Did>
        <button class="link" onClick={onDone}>Batal</button>
      </div>
    </>
  );
}

// ---- Gems ----------------------------------------------------------------------

function Skills({ parts: { skills } }: { parts: BuildParts }) {
  const [isAdding, setAdding] = useState(false);
  return (
    <section>
      <h2>Skill gem</h2>
      {skills.length === 0 && <p>Belum ada skill. Tambahkan dulu skill yang paling sering kamu pakai untuk menyerang.</p>}
      <div class="stack">
        {skills.map((skill, index) => (
          <Skill key={`${skill.group} ${skill.name}`} skill={skill} nth={skills.slice(0, index + 1).filter(({ name }) => name === skill.name).length} />
        ))}
      </div>
      <div class="row took">
        <button aria-expanded={isAdding} onClick={() => setAdding(!isAdding)}>{isAdding ? "Tutup" : "Tambah skill"}</button>
      </div>
      {isAdding && <FindGem label="Nama skill" action={(gem, level) => ({ changes: [{ addSkill: gem.id, gemLevel: level }], what: `Skill ${gem.name} level ${level}` })} hasLevel onDone={() => setAdding(false)}>Tambah</FindGem>}
    </section>
  );
}

function Skill({ skill: { group, name, level, maxLevel, isMain, supports }, nth }: { skill: BuildParts["skills"][number]; nth: number }) {
  const [error, run, isChoosing] = useAnswer();
  const [isAdding, setAdding] = useState(false);
  return (
    <article class="card tight" data-skill={name}>
      <div class="row">
        <h3>{name}</h3>
        {maxLevel === null ? <span class="chip">dari item atau senjata</span> : (
          <label class="row small dim">Level
            <Choice value={level} label={`Level ${name}`} options={Array.from({ length: maxLevel }, (_, i) => ({ value: i + 1, text: String(i + 1) }))}
              change={(gemLevel) => ({ changes: [{ gemLevel, group }], what: `${name} jadi level ${gemLevel}` })} />
          </label>
        )}
        {isMain ? <span class="chip">skill utama</span>
          : <button class="link small" disabled={isChoosing} aria-label={`Jadikan ${name} skill utama`} onClick={() => run(() => api.confirmSkill({ kind: "skill", name, nth }))}>Jadikan skill utama</button>}
        {maxLevel !== null && <span class="end"><Did isLink changes={[{ removeSkill: group }]} what={`Skill ${name} dilepas`} label={`Hapus skill ${name}`}>Hapus</Did></span>}
      </div>
      <ul class="chips" aria-label={`Support ${name}`}>
        {supports.map((support) => (
          <li key={support.index} class="chip">
            {support.name} <Did isLink changes={[{ removeSupport: support.index, group }]} what={`${support.name} dilepas dari ${name}`} label={`Lepas ${support.name} dari ${name}`}>lepas</Did>
          </li>
        ))}
        <li><button class="link small" aria-expanded={isAdding} aria-label={`Tambah support ke ${name}`} onClick={() => setAdding(!isAdding)}>{isAdding ? "Tutup" : "Tambah support"}</button></li>
      </ul>
      {isAdding && <FindGem group={group} label={`Nama support untuk ${name}`} action={(gem) => ({ changes: [{ addSupport: gem.id, group }], what: `${gem.name} dipasang di ${name}` })} onDone={() => setAdding(false)}>Pasang</FindGem>}
      <ErrorText>{error}</ErrorText>
    </article>
  );
}

type FindGemProps = {
  /** The skill to find supports for. Without it: skills. */
  group?: number;
  label: string;
  hasLevel?: boolean;
  action: (gem: FoundGem, level: number) => { changes: BuildChange[]; what: string };
  onDone: () => void;
  children: ComponentChildren;
};

function FindGem({ group, label, hasLevel, action, onDone, children }: FindGemProps) {
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState<GemsAnswer | null>(null);
  const [levels, setLevels] = useState<Record<string, number>>({});
  useEffect(() => {
    let isCurrent = true;
    const timer = setTimeout(() => {
      if (!query.trim()) return setAnswer(null);
      api.findGems(query, group).then((answer) => isCurrent && setAnswer(answer), () => isCurrent && setAnswer({ ok: false, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." }));
    }, 250);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [query, group]);
  return (
    <div class="card tight" data-testid="cari-gem">
      <label class="row small dim">{label}
        <input class="find" value={query} spellcheck={false} onInput={(e) => setQuery(e.currentTarget.value)} />
      </label>
      {answer && !answer.ok && <ErrorText>{answer.message}</ErrorText>}
      {answer?.ok && answer.gems.length === 0 && <p role="status">{group === undefined ? "Tidak ada skill dengan nama itu." : "Tidak ada support dengan nama itu yang cocok untuk skill ini."}</p>}
      {answer?.ok && (
        <ul class="ways">
          {answer.gems.map((gem) => {
            const level = levels[gem.id] ?? gem.level;
            return (
              <li class="row" key={gem.id}>
                <b>{gem.name}</b>
                {hasLevel && (
                  <label class="row small dim">level
                    <select value={level} aria-label={`Level ${gem.name} yang baru`} onChange={(e) => setLevels({ ...levels, [gem.id]: Number(e.currentTarget.value) })}>
                      {Array.from({ length: gem.maxLevel }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </label>
                )}
                <span class="end"><Did {...action(gem, level)} label={`${children} ${gem.name}`} onDone={onDone}>{children}</Did></span>
              </li>
            );
          })}
        </ul>
      )}
      {answer?.ok && answer.more > 0 && <p class="dim small">Dan {answer.more} lainnya. Ketik namanya lebih lengkap.</p>}
    </div>
  );
}

// ---- Passives and quests ---------------------------------------------------------

function Taken({ parts: { taken } }: { parts: BuildParts }) {
  return (
    <section>
      <h2>Passive penting yang kamu punya</h2>
      {taken.length === 0 ? <p class="dim small">Belum ada notable. Ambil lewat saran di Naik level, atau cari namanya di bawah.</p> : (
        <ul class="chips" aria-label="Passive yang kamu punya">
          {taken.map(({ id, name, points }) => (
            <li class="chip" key={id}>
              {name} <Did isLink changes={[{ refund: id }]} what={`Mengembalikan ${name}, ${points} poin`} label={`Kembalikan ${name}`}>kembalikan</Did>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Quests({ parts: { quests } }: { parts: BuildParts }) {
  return (
    <section>
      <h2>Hadiah quest</h2>
      <p class="dim small">Bonus tetap dari quest campaign. Centang yang sudah kamu dapat; tanpa ini life, resist, atau Spirit-mu bisa kurang.</p>
      <div class="list quests">
        {quests.map(({ id, name, stats, isTaken, options, option }) => (options.length === 0 ? (
          <label key={id}>
            <Tick isOn={isTaken} change={(isOn) => ({ changes: [isOn ? { take: id } : { refund: id }], what: `Hadiah quest ${name}${isOn ? "" : " dilepas"}` })} />
            <span>{name}</span>
            <span class="dim small end">{stats.join("; ")}</span>
          </label>
        ) : (
          <label key={id}>
            <span>{name}</span>
            <Choice class="end" label={name} value={option ?? 0} options={[{ value: 0, text: "Belum dapat" }, ...options.map((one, index) => ({ value: index + 1, text: one.stats.join("; ") }))]}
              change={(chosen) => ({ changes: [...(isTaken ? [{ refund: id }] : []), ...(chosen ? [{ take: id, option: chosen }] : [])], what: `Hadiah quest ${name}` })} />
          </label>
        )))}
      </div>
    </section>
  );
}
