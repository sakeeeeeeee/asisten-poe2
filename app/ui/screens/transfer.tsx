// Impor & ekspor: builds in and out, without the window of PoB.
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { formatNumber } from "../../core/numbers.ts";
import type { CharacterView, ImportPreview } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { ErrorText, useAnswer } from "../parts.tsx";
import { Dissect } from "./dissect.tsx";

/** onCreated: the build has become a new character. */
export function TransferScreen({ character, onCreated }: { character: CharacterView; onCreated: () => void }) {
  return (
    <>
      <h1>Impor &amp; ekspor</h1>
      <p class="dim">Masukkan build tanpa membuka PoB, atau kirim karaktermu ke PoB dan ke game.</p>
      <h2>Impor</h2>
      <ImportForm character={character} onCreated={onCreated} />
      <Export key={`${character.id} ${character.savedAt}`} character={character} />
    </>
  );
}

/** character: the one that can be updated with the build, or null when there is none yet. */
export function ImportForm({ character, onCreated }: { character: CharacterView | null; onCreated?: () => void }) {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, run, isBusy] = useAnswer();
  const read = (work: () => ReturnType<typeof api.chooseBuildFile>) => run(async () => {
    const answer = await work();
    if (answer) setPreview(answer.ok ? answer.preview : null);
    return answer ?? { ok: true };
  });
  const close = () => {
    setPreview(null);
    setText("");
  };
  return (
    <>
      <label class="title" for="build-text">Kode atau link build</label>
      <textarea id="build-text" value={text} spellcheck={false} onInput={(e) => setText(e.currentTarget.value)} />
      <p class="dim small">
        Kode dari PoB: Import/Export Build, Generate, lalu Copy. Link: pobb.in dan poe2db.tw. Untuk situs lain, salin kode PoB dari halamannya.
        Internet hanya dipakai saat kamu membaca link.
      </p>
      <div class="row">
        <button class="main" disabled={isBusy || !text.trim()} onClick={() => read(() => api.previewImport(text))}>{isBusy ? "Membaca…" : "Baca build"}</button>
        <button disabled={isBusy} onClick={() => read(() => api.chooseBuildFile())}>Pilih berkas…</button>
      </div>
      <ErrorText>{error}</ErrorText>
      {preview && <Preview key={preview.id} preview={preview} character={character} onClose={close} onCreated={onCreated} />}
    </>
  );
}

type PreviewProps = { preview: ImportPreview; character: CharacterView | null; onClose: () => void; onCreated?: () => void };

/** What is in the build and what it would change. Nothing has changed until the player says so. */
function Preview({ preview, character, onClose, onCreated }: PreviewProps) {
  const { from, title, numbers, skill, changes, isSameClass, versions, version } = preview;
  const isDifferent = changes !== null && changes.length > 0;
  const [isUpdate, setUpdate] = useState(character !== null && isSameClass && isDifferent);
  const [name, setName] = useState(title);
  const [error, run, isBusy] = useAnswer();
  const apply = async () => {
    if (!(await run(() => api.applyImport(preview.id, isUpdate ? null : name)))) return;
    onClose();
    if (!isUpdate) onCreated?.();
  };
  const number = (value: number | null) => (value === null ? "–" : formatNumber(value));
  const direction = (now: number | null, then: number | null) => {
    const change = now === null || then === null ? 0 : Math.round(then) - Math.round(now);
    return change > 0 ? "up" : change < 0 ? "down" : "";
  };
  return (
    <section class="panel transfer" aria-label="Ringkasan build">
      <h2>{title}</h2>
      <p class="dim small">dari {from}{skill && `, DPS untuk ${skill}`}</p>
      {versions > 1 && <p class="small">Build ini punya {versions} passive tree. Yang dibaca hanya yang terpilih saat disimpan{version && `: ${version}`}.</p>}
      <table class="num">
        <thead><tr><td />{character && <th class="n">{character.name} sekarang</th>}<th class="n">Build ini</th></tr></thead>
        <tbody>
          {numbers.map(({ name, now, then }) => <tr key={name}><th>{name}</th>{character && <td class="n">{number(now)}</td>}<td class={`n ${direction(now, then)}`}>{number(then)}</td></tr>)}
        </tbody>
      </table>
      {character && changes && (
        <>
          <h4>Yang berbeda dari {character.name}</h4>
          {isDifferent ? <ul>{changes.map((change) => <li key={change}>{change}</li>)}</ul> : <p>Isinya sama dengan {character.name} sekarang.</p>}
          {isDifferent && <Dissect id={preview.id} name={character.name} />}
          <div class="list" role="radiogroup" aria-label="Build ini untuk apa">
            <label>
              <input type="radio" name="import-as" checked={isUpdate} disabled={!isDifferent} onChange={() => setUpdate(true)} />
              <span>Perbarui {character.name}</span>
              <span class="dim small">{isSameClass ? "Bisa dibatalkan. Rak dan riwayatnya tetap." : "Class-nya berbeda, jadi periksa dulu. Bisa dibatalkan."}</span>
            </label>
            <label>
              <input type="radio" name="import-as" checked={!isUpdate} onChange={() => setUpdate(false)} />
              <span>Buat karakter baru</span>
              <span class="dim small">{character.name} tidak berubah.</span>
            </label>
          </div>
        </>
      )}
      {!isUpdate && <div class="wishes"><label>Nama karakter <input value={name} onInput={(e) => setName(e.currentTarget.value)} /></label></div>}
      <div class="row">
        <button class="main" disabled={isBusy} onClick={apply}>{isBusy ? "Memasukkan…" : isUpdate ? `Perbarui ${character!.name}` : "Buat karakter baru"}</button>
        <button disabled={isBusy} onClick={onClose}>Batal</button>
      </div>
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

function Export({ character: { name, info } }: { character: CharacterView }) {
  const save = (kind: "pob" | "game") => async () => {
    const answer = await api.saveBuild(kind);
    return { answer, done: answer.ok && answer.path ? `Tersimpan: ${answer.path}` : null };
  };
  return (
    <section>
      <h2>Ekspor {name}</h2>
      <p class="dim small">Sesuai yang tercatat di aplikasi sekarang, level {info.level}.</p>
      <Out title="Kode PoB" action="Salin kode" work={async () => {
        const answer = await api.copyBuildCode();
        return { answer, done: answer.ok ? "Kode tersalin." : null };
      }}>
        Untuk ditempel di PoB, di chat, atau di situs build. Isinya seluruh build, termasuk catatan yang kamu tulis di PoB.
      </Out>
      <Out title="Berkas PoB" action="Simpan berkas PoB…" work={save("pob")}>
        Berkas .xml yang bisa dibuka PoB. Di folder Builds milik PoB, berkasnya langsung muncul di daftar build.
      </Out>
      <Out title="Build planner di dalam game" action="Simpan berkas .build…" work={save("game")}>
        Berisi passive, skill, support, dan gear. Game mencarinya di Documents, My Games, Path of Exile 2, BuildPlanner. Di game, tekan P, lalu pilih namanya di kiri atas. Berkasnya tidak perlu dibuka.
      </Out>
    </section>
  );
}

type OutProps = { title: string; action: string; work: () => Promise<{ answer: { ok: true } | { ok: false; message: string }; done: string | null }>; children: ComponentChildren };

function Out({ title, action, work, children }: OutProps) {
  const [done, setDone] = useState<string | null>(null);
  const [error, run, isBusy] = useAnswer();
  return (
    <div class="card tight">
      <h3>{title}</h3>
      <p class="dim">{children}</p>
      <div class="row">
        <button disabled={isBusy} onClick={() => run(async () => {
          setDone(null);
          const { answer, done } = await work();
          setDone(done);
          return answer;
        })}>{action}</button>
        <span class="small path" role="status">{done}</span>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
