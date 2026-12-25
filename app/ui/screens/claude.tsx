// Tanya Claude: whether the Claude app on this computer may read what is here, and how to set that up.
import { useState } from "preact/hooks";
import { QUESTIONS } from "../../claude/questions.ts";
import { formatDate } from "../../core/messages.ts";
import type { ClaudeView } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { ErrorText, useAnswer, useDraft } from "../parts.tsx";

export function ClaudeScreen({ claude }: { claude: ClaudeView }) {
  const { isAllowed, lastRead, problem } = claude;
  return (
    <>
      <h1>Tanya Claude</h1>
      <p class="dim">
        Bertanya di aplikasi Claude tentang karaktermu, dengan angka dari aplikasi ini. Boleh dilewati: semua layar lain tetap jalan tanpa Claude.
      </p>
      <div class="card">
        {!isAllowed && <WhatIsRead />}
        <Permission isAllowed={isAllowed} />
        {isAllowed && (
          <p class="dim small" role="status">
            {lastRead ? `Terakhir dibaca: ${lastRead.tool}, ${formatDate(lastRead.at)}. `
              : "Belum ada yang dibaca Claude. Kalau ekstensinya sudah dipasang, coba salah satu contoh pertanyaan. "}
            Aplikasi ini harus terbuka saat kamu bertanya.
          </p>
        )}
        <ErrorText>{problem}</ErrorText>
      </div>
      {isAllowed && <><Install /><Questions /></>}
    </>
  );
}

function WhatIsRead() {
  return (
    <>
      <b>Yang bisa dibaca Claude</b>
      <ul>
        <li>Karakter yang sedang dipakai, gear-nya, dan riwayatnya</li>
        <li>Rak, resource, saran craft, dan saran naik level</li>
        <li>Hasil cek item, dan data item atau stat dari PoB</li>
      </ul>
      <p>Claude hanya membaca. Ia tidak bisa mengubah apa pun di sini, di PoB, atau di game.</p>
      <p>
        <b>Yang dibaca Claude ikut terkirim ke Anthropic</b>, seperti isi chat lainnya, dan hanya saat kamu bertanya. Lokasi file dan nama pengguna
        Windows-mu tidak ikut.
      </p>
    </>
  );
}

function Permission({ isAllowed }: { isAllowed: boolean }) {
  const [isChecked, setChecked] = useDraft<boolean>(isAllowed);
  // Why it failed is in `problem`, and stays there.
  const [, run] = useAnswer();
  return (
    <label class="check">
      <input type="checkbox" checked={isChecked} onChange={(e) => {
        const isAllowed = e.currentTarget.checked;
        setChecked(isAllowed);
        void run(() => api.setClaudeAccess(isAllowed));
      }} />
      <span>Izinkan aplikasi Claude membaca data ini</span>
    </label>
  );
}

function Install() {
  return (
    <>
      <h2>Pasang ke aplikasi Claude</h2>
      <ol class="steps install">
        <li>
          <span class="no" aria-hidden="true">1</span>
          <div>Buka aplikasi Claude di laptop ini. <button class="link small" onClick={() => api.openLink("claude-download")}>Belum punya? Unduh di claude.com</button></div>
        </li>
        <li>
          <span class="no" aria-hidden="true">2</span>
          <div>Di Claude, buka <b>Settings</b>, lalu <b>Desktop app</b>, lalu <b>Manage</b> di sebelah <b>Extensions</b>.</div>
        </li>
        <li>
          <span class="no" aria-hidden="true">3</span>
          <div>
            Seret file <b>asisten-poe2.mcpb</b> ke halaman itu, lalu klik <b>Install</b>.
            <div class="row"><button class="main" onClick={() => api.showClaudeExtension()}>Tampilkan filenya</button></div>
          </div>
        </li>
      </ol>
    </>
  );
}

function Questions() {
  const [copied, setCopied] = useState<number | null>(null);
  return (
    <>
      <h2>Contoh pertanyaan</h2>
      <ul class="items questions">
        {QUESTIONS.map((question, index) => (
          <li key={question}>
            <span>{question}</span>
            <button class="link small end" aria-label={`Salin: ${question}`} onClick={() => api.copyQuestion(index).then(() => setCopied(index))}>
              {copied === index ? "Tersalin" : "Salin"}
            </button>
          </li>
        ))}
      </ul>
      <p class="dim small">Claude tetap bisa salah. Kalau angkanya berbeda dari aplikasi ini, percayai aplikasi ini.</p>
    </>
  );
}
