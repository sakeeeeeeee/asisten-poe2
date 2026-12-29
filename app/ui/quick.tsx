// Putusan kilat: the page in the small window above the game. Shows one box at a time, or nothing.
import { render } from "preact";
import { type QuickBox, WEAR_KEY } from "../core/quick.ts";
import type { QuickMessage } from "../main/contract.ts";
import { ItemName } from "./parts.tsx";

declare global {
  interface Window {
    quick: { onBox(listener: (message: QuickMessage) => void): void };
  }
}

function Box({ box, stays }: { box: QuickBox; stays: number }) {
  if (box.kind === "busy") return <div class="glance"><p class="name"><ItemName name={box.name} /></p><p class="dim">{box.text ?? "Menghitung…"}</p></div>;
  const clock = <i class="clock" style={{ animationDuration: `${stays}ms` }} />;
  if (box.kind === "note") return <div class="glance">{box.name && <p class="name"><ItemName name={box.name} /></p>}<p>{box.text}</p>{clock}</div>;
  return (
    <div class={`glance ${box.verdict}`}>
      <div class="row">
        <span class={`stamp ${box.verdict}`}>{box.stamp}</span>
        {box.gain && <span class={`gain num end ${box.isLoss ? "low" : ""}`}>{box.gain}</span>}
      </div>
      <p class={`name ${box.rarity}`}><ItemName name={box.name} /></p>
      <p class="dim">{box.where}</p>
      <ul>{box.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      {box.remarks.map((remark) => <p class="why" key={remark}>{remark}</p>)}
      {box.hasNotes && <p class="dim small">Ada catatan lain di Cek item.</p>}
      {box.shelf && <p class="dim small">{box.shelf === "there" ? "Sudah ada di Rak." : "Ctrl+C lagi untuk simpan ke Rak."}</p>}
      {box.wear && <p class="dim small">Sudah kamu pasang? Tekan <b>{WEAR_KEY.name}</b>.</p>}
      {clock}
    </div>
  );
}

let count = 0;
window.quick.onBox(({ box, place, stays }) => {
  document.body.className = `quick ${place}`;
  // Every box is a new one, so that its clock starts again.
  render(box && <Box key={++count} box={box} stays={stays} />, document.body);
});
