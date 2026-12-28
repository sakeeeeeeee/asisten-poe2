// The guide for the first time, until the app knows PoB, the character and its main skill.
import type { ComponentChildren } from "preact";
import type { PobStatus, SetupStep, View } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { BuildList, CreateForm, NotAffiliated, Notices, SkillPicker } from "../parts.tsx";
import { ImportForm } from "./transfer.tsx";

/** onCreated: the player has made a character here, and goes on by filling it in. */
export function SetupScreen({ view, onCreated }: { view: View; onCreated: () => void }) {
  const { character, pob, hasPob } = view;
  // An app that comes with its own PoB has nothing to install.
  const order: SetupStep[] = [...(pob.kind === "ok" && pob.isBundled ? [] : ["pob" as const]), "build", "character", "skill"];
  const step = (name: SetupStep) => ({ no: order.indexOf(name) + 1, now: order.indexOf(view.setup) });
  return (
    <main class="wizard" data-ready={view.isReady}>
      <Notices view={view} />
      <h1>Siapkan karaktermu</h1>
      <ol class="steps">
        {order.includes("pob") && (
          <Step {...step("pob")} title="Pasang Path of Building PoE2" done={pob.kind === "ok" ? `Ditemukan, versi ${pob.version}` : ""}>
            <InstallPob pob={pob} />
          </Step>
        )}
        <Step {...step("build")} title="Buat karakter, atau impor lewat PoB" done={`${view.builds.length} build tersimpan`}>
          <h4>Buat di sini</h4>
          <p class="dim small">Pilih class dan level, lalu isi gear, gem, dan passive-mu. Tidak butuh program lain.</p>
          <CreateForm onCreated={onCreated} />
          <h4>Atau impor lewat Path of Building (PoB)</h4>
          <p class="dim small">Lebih cepat untuk karakter yang sudah jauh, karena semuanya terisi dari akunmu.</p>
          {!hasPob && (
            <details>
              <summary>PoB belum terpasang di laptop ini. Lihat cara memasangnya</summary>
              <InstallPob pob={{ kind: "missing" }} />
            </details>
          )}
          <ImportSteps />
          <CheckAgain view={view} />
          <FromBuild />
        </Step>
        <Step {...step("character")} title="Pilih karakter" done={character ? `${character.name}, ${character.info.className} level ${character.info.level}` : ""}>
          <BuildList builds={view.builds} />
          <details>
            <summary>Karaktermu tidak ada di daftar?</summary>
            <ImportSteps />
            <CheckAgain view={view} />
          </details>
          <details>
            <summary>Buat karakter baru tanpa PoB</summary>
            <CreateForm onCreated={onCreated} />
          </details>
          <FromBuild />
        </Step>
        <Step {...step("skill")} title="Pilih skill utama" isQuestion done="">
          {character && <SkillPicker key={character.id} character={character} />}
        </Step>
      </ol>
      <p class="dim small" role="status">{view.busy}</p>
      <NotAffiliated />
    </main>
  );
}

const FromBuild = () => (
  <details>
    <summary>Punya kode, link, atau berkas build?</summary>
    <ImportForm character={null} />
  </details>
);

/** isQuestion: what is in the step begins with a question, which then is the title. */
type StepProps = { no: number; now: number; title: string; done: string; isQuestion?: boolean; children: ComponentChildren };

function Step({ no, now, title, done, isQuestion, children }: StepProps) {
  const state = no - 1 < now ? "done" : no - 1 === now ? "current" : "waiting";
  return (
    <li class={state} aria-current={state === "current" ? "step" : undefined}>
      <span class="no" aria-hidden="true">{state === "done" ? "✓" : no}</span>
      <div>
        {!(state === "current" && isQuestion) && <h3>{title}</h3>}
        {state === "done" && <div class="small">{done}</div>}
        {state === "current" && children}
      </div>
    </li>
  );
}

const CheckAgain = ({ view }: { view: View }) => (
  <button class="main" disabled={view.busy !== null} onClick={() => api.rescan()}>Periksa lagi</button>
);

const PROBLEMS: Partial<Record<PobStatus["kind"], string>> = {
  "never-opened": "PoB sudah terpasang, tapi belum pernah dibuka. Buka PoB sekali, tunggu sampai selesai memperbarui diri, lalu tutup.",
  incomplete: "Folder PoB tidak lengkap, mungkin ada file yang ditahan antivirus. Pasang ulang PoB dari halaman resminya.",
  "not-poe2": "Yang ditemukan adalah PoB untuk Path of Exile pertama. Pasang yang untuk PoE2.",
};

function InstallPob({ pob }: { pob: PobStatus }) {
  return (
    <>
      <p>{PROBLEMS[pob.kind] ?? "Aplikasi ini memakai hitungan dari Path of Building (PoB), program gratis buatan komunitas."}</p>
      {pob.kind !== "never-opened" && (
        <ol class="how">
          <li>Buka halaman unduhan, lalu unduh <b>PathOfBuildingCommunity-PoE2-Setup.exe</b> di bagian Assets.</li>
          <li>Jalankan pemasangnya. Kalau Windows memberi peringatan dan kamu ragu, jangan lanjutkan.</li>
          <li>Buka PoB sekali dan tunggu sampai selesai memperbarui diri.</li>
        </ol>
      )}
      <div class="row">
        <button class="main" onClick={() => api.rescan()}>Periksa lagi</button>
        <button onClick={() => api.openLink("pob-release")}>Buka halaman unduhan</button>
        <button onClick={() => api.choosePobFolder()}>PoB ada di folder lain</button>
      </div>
    </>
  );
}

function ImportSteps() {
  return (
    <ol class="how">
      <li>Login di <button class="link" onClick={() => api.openLink("poe-site")}>pathofexile.com</button> lewat browser yang biasa kamu pakai.</li>
      <li>Di PoB, klik <b>New</b>, lalu <b>Import/Export Build</b> di kiri atas. Kalau ada build yang terbuka, klik <b>&lt;&lt; Back</b> dulu supaya tidak tertimpa.</li>
      <li>Klik <b>Authorize with Path of Exile</b> dan beri izin di halaman yang terbuka. Waktunya 60 detik. Kalau gagal, klik lagi. Kalau yang ada tombol <b>Start</b>, klik itu.</li>
      <li>Pilih karaktermu. Kalau tidak ada di daftar, pilih <b>All</b> di League.</li>
      <li>Klik <b>Passive Tree and Jewels</b> dan tunggu, lalu <b>Items and Skills</b> dan tunggu lagi. Centang bawaannya biarkan saja.</li>
      <li>Klik <b>Save</b> di atas, isi nama build, lalu <b>Save</b> lagi.</li>
    </ol>
  );
}
