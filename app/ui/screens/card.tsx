// Kartu karakter: one picture of the character to show to others.
import { useEffect, useRef, useState } from "preact/hooks";
import { AppError } from "../../core/errors.ts";
import { messageFor } from "../../core/messages.ts";
import type { Card, CardAnswer, CharacterView, PassiveTree } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { type Art, artFor, ARTS, OWN_ART } from "../card/art.ts";
import { drawCard, HEIGHT, WIDTH } from "../card/draw.ts";
import { ErrorText } from "../parts.tsx";

const WRONG = "Ada yang tidak beres di aplikasi ini. Coba lagi.";

/** What the player chose the last time, for each class. */
type Choices = { arts: Record<string, string>; hasName: boolean };
const KEY = "kartu";
function readChoices(): Choices {
  try {
    const { arts, hasName } = JSON.parse(localStorage.getItem(KEY)!) as Choices;
    return { arts: { ...arts }, hasName: hasName !== false };
  } catch {
    return { arts: {}, hasName: true }; // The first time.
  }
}

const pictures = new Map<string, Promise<ImageBitmap>>();
/** A picture of the app. Read once, because the player goes back and forth between them. */
function pictureOf(name: string): Promise<ImageBitmap> {
  const known = pictures.get(name);
  if (known) return known;
  const picture = api.cardPicture(name).then((bytes) => createImageBitmap(new Blob([bytes])));
  pictures.set(name, picture);
  picture.catch(() => pictures.delete(name));
  return picture;
}

/** done, total: how much of the gear has been worked out. */
type Ready = { key: string; card: Card; tree: PassiveTree; done: number; total: number };

export function CardPanel({ character, onClose }: { character: CharacterView; onClose: () => void }) {
  const { info } = character;
  const key = JSON.stringify([character.id, character.savedAt, character.skill, character.enemy]);
  const [ready, setReady] = useState<Ready | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [choices, setChoices] = useState(readChoices);
  const [own, setOwn] = useState<ImageBitmap | null>(null);
  const [shift, setShift] = useState(0.5);
  /** What is on the canvas, so that nothing is copied that the player does not see. */
  const [drawn, setDrawn] = useState<string | null>(null);
  const [told, setTold] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let isCurrent = true;
    setReady(null);
    setError(null);
    void (async () => {
      const tree = await api.passiveTree();
      for (;;) {
        const answer: CardAnswer = await api.card();
        if (!isCurrent) return;
        if (!answer.ok || !tree.ok) return setError(answer.ok ? (tree.ok ? null : tree.message) : answer.message);
        const { card, done, total } = answer;
        setReady({ key, card, tree: tree.tree, done, total });
        if (done === total) return;
      }
    })().catch(() => isCurrent && setError(WRONG));
    return () => void (isCurrent = false);
  }, [key]);

  const art: Art = own ? OWN_ART : (ARTS.find(({ id }) => id === choices.arts[info.className]) ?? artFor(info.className));
  const name = choices.hasName ? character.name : null;
  const wanted = ready?.key === key ? JSON.stringify([key, ready.done, art.id, name, own && shift]) : null;
  useEffect(() => {
    if (!wanted || !ready) return;
    let isCurrent = true;
    setTold("");
    void (async () => {
      const [picture, icons] = await Promise.all([own ?? pictureOf(art.id), pictureOf(art.look.kind === "paper" ? "ikon-siang" : "ikon-malam")]);
      const page = document.createElement("canvas");
      if (!isCurrent) return;
      await drawCard(page, { card: ready.card, tree: ready.tree, name, art, picture, icons, shift });
      if (!isCurrent || !canvas.current) return;
      [canvas.current.width, canvas.current.height] = [WIDTH, HEIGHT];
      // Not on the graphics card: it is read again to copy it, and it stays there when the window has been hidden.
      canvas.current.getContext("2d", { willReadFrequently: true })!.drawImage(page, 0, 0);
      setDrawn(wanted);
    })().catch(() => isCurrent && setError(WRONG));
    return () => void (isCurrent = false);
  }, [wanted, own]);

  const choose = (change: Partial<Choices>) => {
    const next = { ...choices, ...change };
    setChoices(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };
  const png = async () => new Uint8Array(await (await new Promise<Blob | null>((done) => canvas.current!.toBlob(done, "image/png")))!.arrayBuffer());
  const act = async (work: () => Promise<string>) => {
    setTold("");
    setError(null);
    await work().then(setTold, (reason) => setError(reason instanceof AppError ? messageFor(reason) : WRONG));
  };
  const copy = () => act(async () => {
    const answer = await api.copyCard(await png());
    if (!answer.ok) return setError(answer.message), "";
    return "Tersalin. Tempel di Discord dengan Ctrl+V.";
  });
  const save = () => act(async () => {
    const answer = await api.saveCard(await png());
    if (!answer.ok) return setError(answer.message), "";
    return answer.path ? `Tersimpan: ${answer.path}` : "";
  });
  const chooseOwn = () => act(async () => {
    const answer = await api.chooseCardPicture();
    if (!answer.ok) return setError(answer.message), "";
    if (!answer.bytes) return "";
    const picture = await createImageBitmap(new Blob([answer.bytes])).catch(() => {
      throw new AppError("unreadable_picture", "not a picture");
    });
    setShift(0.5);
    setOwn(picture);
    return "";
  });

  const isWorking = !error && (!ready || ready.done < ready.total);
  const isDrawn = drawn !== null && drawn === wanted && !isWorking;
  // Nothing to choose when the picture is as narrow as its place.
  const canShift = own !== null && own.width / own.height > 0.71;
  return (
    <section class="panel showcase" aria-label="Kartu karakter">
      <div class="row">
        <h2>Kartu karakter</h2>
        <button class="link end" onClick={onClose}>Tutup</button>
      </div>
      <p class="dim">Gambar karaktermu untuk dipamerkan, misalnya di Discord. Semua angkanya dari PoB.</p>
      <div class="frame">
        <canvas ref={canvas} hidden={drawn === null} width={WIDTH} height={HEIGHT} role="img" aria-label={`Kartu ${name ?? info.className} level ${info.level}`} />
        {drawn === null && !error && <p role="status">Membaca karaktermu…</p>}
      </div>
      <ErrorText>{error}</ErrorText>
      <div class="row">
        <button class="main" disabled={!isDrawn} onClick={copy}>Salin gambar</button>
        <button disabled={!isDrawn} onClick={save}>Simpan gambar</button>
        <label class="check">
          <input type="checkbox" checked={choices.hasName} onChange={(e) => choose({ hasName: e.currentTarget.checked })} />
          <span>Tulis nama karakter</span>
        </label>
        <span class="small dim" role="status">{isWorking && ready ? `Menghitung sumbangan tiap gear, ${ready.done - 1} dari ${ready.total - 1}…` : told}</span>
      </div>
      <fieldset class="arts">
        <legend>Lukisan</legend>
        {ARTS.map((one) => (
          <label key={one.id} title={`${one.title}. ${one.credit}`}>
            <input type="radio" name="art" aria-label={one.title} checked={art.id === one.id} onChange={() => {
              setOwn(null);
              choose({ arts: { ...choices.arts, [info.className]: one.id } });
            }} />
            <img src={`assets/kartu/${one.id}-kecil.webp`} alt="" width={94} height={135} />
          </label>
        ))}
        <button class={own ? "chosen" : ""} onClick={chooseOwn}>{own ? "Ganti gambar sendiri" : "Pakai gambar sendiri"}</button>
      </fieldset>
      {canShift && (
        <label class="shift">Geser gambarnya
          <input type="range" min={0} max={1} step={0.01} value={shift} onInput={(e) => setShift(Number(e.currentTarget.value))} />
        </label>
      )}
      <p class="dim small">
        {own ? "Gambarmu hanya dipakai di kartu ini. Aplikasi tidak menyimpannya dan tidak mengirimnya ke mana pun." : `${art.title}. Lukisan ${art.credit}, domain publik.`}
      </p>
      <details class="small">
        <summary>Arti label di gear</summary>
        <p>PoB menghitung karaktermu lagi dengan slot itu kosong. <b>+20% DPS</b> berarti dengan gear itu DPS-mu 20% lebih besar daripada tanpa apa-apa di sana, dan <b>+20% max hit</b> berarti pukulan yang bisa kamu tahan rata-rata 20% lebih besar. Yang ditulis hanya yang lebih besar dari keduanya. Angkanya tidak bisa dijumlahkan, karena gear saling memengaruhi.</p>
      </details>
    </section>
  );
}
