// Rak: items that may become useful, judged again whenever the character changes.
import { useState } from "preact/hooks";
import { hasScore, verdictText } from "../../core/messages.ts";
import { percent } from "../../core/numbers.ts";
import type { ShelfView, View } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { Did } from "../changes.tsx";
import { Confirm, ErrorText, useAnswer } from "../parts.tsx";
import { canWear } from "../../core/verdict.ts";

export function ShelfScreen({ view, openCheck }: { view: View; openCheck: () => void }) {
  const [removing, setRemoving] = useState<ShelfView | null>(null);
  return (
    <>
      <h1>Rak</h1>
      {view.shelf.length === 0 ? (
        <div class="card">
          <b>Rak masih kosong</b>
          <p>Simpan item yang lumayan dari hasil Cek item. Nanti dihitung ulang setiap kali karaktermu berubah.</p>
          <button onClick={openCheck}>Buka Cek item</button>
        </div>
      ) : (
        <>
          <table class="num shelf">
            <thead><tr><th>Item</th><th>Slot</th><th>Hasil</th><th>Selisih dengan gear sekarang</th><th></th></tr></thead>
            <tbody>{sortShelf(view.shelf).map((item) => <Item key={item.id} item={item} onRemove={() => setRemoving(item)} />)}</tbody>
          </table>
          <p class="dim small">
            “Sudah kupakai” memindahkan item itu ke karaktermu dan mengeluarkannya dari Rak. “Ganti versi” dipakai setelah kamu meng-craft item itu: tempel teks barunya. Item yang sudah tidak layak diberi tanda “boleh dibuang”,
            tapi hanya kamu yang bisa menghapusnya.
          </p>
        </>
      )}
      {removing && (
        <Confirm title={`Hapus ${removing.itemName} dari Rak?`} action="Hapus" onCancel={() => setRemoving(null)} onConfirm={() => {
          setRemoving(null);
          void api.discard(removing.id);
        }}>
          Hanya catatannya yang dihapus. Item di game tidak terpengaruh.
        </Confirm>
      )}
    </>
  );
}

/** What can be used now comes first, and what can be thrown away last. */
const ORDER = ["PAKAI", "TERGANTUNG", "SIMPAN", undefined, "LEWATI"];
const sortShelf = (shelf: ShelfView[]) => {
  const rank = ({ verdict }: ShelfView) => ORDER.indexOf(verdict?.slots[0]?.verdict);
  return [...shelf].sort((a, b) => rank(a) - rank(b));
};

function Item({ item, onRemove }: { item: ShelfView; onRemove: () => void }) {
  const [isReplacing, setReplacing] = useState(false);
  const best = item.verdict?.slots[0];
  return (
    <>
      <tr data-testid="rak-item" class={best?.verdict === "LEWATI" ? "faded" : undefined}>
        <td><span class={`name ${item.rarity}`}>{item.itemName}</span></td>
        <td>{best?.slot ?? ""}</td>
        <td>
          {best ? <span class={`badge ${best.verdict}`}>{verdictText(best)}</span> : item.verdict || item.note ? "–" : "Menghitung…"}
          {item.canDiscard && <div class="dim small">boleh dibuang</div>}
        </td>
        <td>
          {best && (hasScore(best) ? `Nilai ${percent(best.score)}${best.changes.length > 0 ? `. ${best.changes.join(", ")}` : ""}` : best.reasons[0])}
          {item.verdict?.noSlot}{item.note}
          {best?.notes.map((note) => <div class="dim small" key={note}>{note}</div>)}
        </td>
        <td class="n actions">
          {best && canWear(best) && (
            <Did isLink changes={[{ wear: item.text, place: best.slot }]} what={`${item.itemName} dipakai di ${best.slot}`} shelfId={item.id} label={`Sudah kupakai ${item.itemName} di ${best.slot}`}>Sudah kupakai</Did>
          )}
          <button class="link" aria-label={`Ganti versi ${item.itemName}`} aria-expanded={isReplacing} onClick={() => setReplacing(!isReplacing)}>Ganti versi</button>
          <button class="link danger" aria-label={`Hapus ${item.itemName} dari Rak`} onClick={onRemove}>Hapus</button>
        </td>
      </tr>
      {isReplacing && <tr><td colSpan={5}><Replace item={item} onDone={() => setReplacing(false)} /></td></tr>}
    </>
  );
}

function Replace({ item, onDone }: { item: ShelfView; onDone: () => void }) {
  const [text, setText] = useState("");
  const [error, run, isBusy] = useAnswer();
  const id = `new-${item.id}`;
  return (
    <>
      <label class="title" for={id}>Teks item yang baru</label>
      <textarea id={id} value={text} spellcheck={false} onInput={(e) => setText(e.currentTarget.value)} />
      <div class="row" style={{ marginTop: "8px" }}>
        <button disabled={isBusy} onClick={async () => (await run(() => api.shelve(text, item.id))) && onDone()}>Simpan versi baru</button>
        <button onClick={onDone}>Batal</button>
      </div>
      <ErrorText>{error}</ErrorText>
    </>
  );
}
