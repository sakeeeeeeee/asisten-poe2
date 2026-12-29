import assert from "node:assert/strict";
import { test } from "node:test";
import { placeOf, type QuickBox, quickBox } from "../app/core/quick.ts";
import type { CheckAnswer, SlotVerdict } from "../app/core/types.ts";
import { QuickVerdict } from "../app/quick.ts";
import { ringFire30 } from "./fixtures/items.ts";

// The small box above the game: what is in it, and that every copy is read exactly once.

const slot = (more: Partial<SlotVerdict> = {}): SlotVerdict => ({
  slot: "Ring 1", replaces: "Ember Loop, Ruby Ring", verdict: "PAKAI", keepUntilLevel: null, score: 5.81, durability: 0, dpsChange: 0, changes: [], notes: [], remarks: [],
  reasons: ["DPS +12", "Life +30", "Fire Resistance −4%"], hasNoScore: false, lostOnScore: false, isOwnScale: false, ...more,
});
const jawaban = (slots: SlotVerdict[], noSlot: string | null = null): CheckAnswer =>
  ({ ok: true, verdict: { itemName: "Cinder Coil, Iron Ring", rarity: "RARE", slots, noSlot }, result: { slots: [] } as any });

test("kotak menampilkan slot terbaik dengan semua alasannya, juga yang turun", () => {
  assert.deepEqual(quickBox(jawaban([slot(), slot({ slot: "Ring 2", score: 1 })]), ringFire30), {
    kind: "verdict", verdict: "PAKAI", stamp: "PAKAI", gain: "+5,8%", isLoss: false, name: "Cinder Coil, Iron Ring", rarity: "RARE",
    where: "Ring 1, mengganti Ember Loop, Ruby Ring", reasons: ["DPS +12", "Life +30", "Fire Resistance −4%"], remarks: [], hasNotes: false, shelf: null, wear: false,
  });
});

test("kotak jujur soal nilai yang tidak ada, slot kosong, level, dan catatan", () => {
  const isi = (more: Partial<SlotVerdict>) => quickBox(jawaban([slot(more)]), ringFire30) as Extract<QuickBox, { kind: "verdict" }>;
  assert.equal(isi({ verdict: "TERGANTUNG", hasNoScore: true }).gain, null);
  assert.equal(isi({ verdict: "LEWATI", lostOnScore: false }).gain, null, "tidak bisa dipakai");
  const kalah = isi({ verdict: "LEWATI", lostOnScore: true, score: -7.2 });
  assert.deepEqual([kalah.gain, kalah.isLoss], ["−7,2%", true]);
  assert.equal(isi({ replaces: null }).where, "Ring 1, masih kosong");
  assert.equal(isi({ verdict: "SIMPAN", keepUntilLevel: 24 }).stamp, "SIMPAN sampai level 24");
  assert.equal(isi({ notes: ["belum dihitung: Grants a Tiny Hat"] }).hasNotes, true);
});

test("item tanpa slot dan item yang gagal dihitung menjadi kalimat", () => {
  assert.deepEqual(quickBox(jawaban([], "Item ini tidak dipakai sebagai gear."), ringFire30), { kind: "note", name: "Cinder Coil, Iron Ring", text: "Item ini tidak dipakai sebagai gear." });
  assert.deepEqual(quickBox({ ok: false, message: "PoB gagal menghitung item ini." }, ringFire30), { kind: "note", name: "Cinder Coil, Iron Ring", text: "PoB gagal menghitung item ini." });
});

test("letak kotak mengikuti layar tempat game-nya", () => {
  const layar = { x: 1920, y: 0, width: 1536, height: 864 };
  const ukuran = { width: 400, height: 340 };
  assert.deepEqual(placeOf(layar, "top", ukuran), { x: 1920 + 568, y: 0, ...ukuran });
  assert.deepEqual(placeOf(layar, "top-left", ukuran), { x: 1920, y: 0, ...ukuran });
  assert.deepEqual(placeOf(layar, "top-right", ukuran), { x: 1920 + 1136, y: 0, ...ukuran });
  assert.deepEqual(placeOf(layar, "bottom", ukuran), { x: 1920 + 568, y: 524, ...ukuran });
});

/** A clipboard that counts, and an engine that answers when the test says so. */
function siap() {
  const k = { isi: ringFire30, dibaca: 0, dihitung: [] as string[], kotak: [] as QuickBox[], selesai: [] as (() => void)[] };
  const kilat = new QuickVerdict({
    read: async () => (k.dibaca++, k.isi),
    check: (text) => new Promise((resolve) => {
      k.dihitung.push(text);
      k.selesai.push(() => resolve(jawaban([slot({ reasons: [text.split("\n")[2]] })])));
    }),
    show: (box) => k.kotak.push(box),
  });
  const jeda = () => new Promise((resolve) => setImmediate(resolve));
  return { k, kilat, jeda };
}
const item = (name: string) => ringFire30.replace("Cinder Coil", name);

test("satu salinan dibaca sekali, dan kotaknya menghitung dulu lalu memberi putusan", async () => {
  const { k, kilat, jeda } = siap();
  k.isi = ringFire30.replaceAll("\n", "\r\n");
  void kilat.copied();
  await jeda();
  assert.deepEqual(k.kotak, [{ kind: "busy", name: "Cinder Coil, Iron Ring" }]);
  assert.deepEqual(k.dihitung, [ringFire30]);
  k.selesai[0]();
  await jeda();
  assert.deepEqual(k.kotak.map(({ kind }) => kind), ["busy", "verdict"]);
  assert.equal(k.dibaca, 1);
  assert.equal(kilat.item, k.isi, "menunggu di Cek item, persis seperti di clipboard");

  // The same item again shows it again.
  void kilat.copied();
  await jeda();
  k.selesai[1]();
  await jeda();
  assert.deepEqual([k.kotak.length, k.dibaca], [4, 2]);
});

test("salinan yang bukan item diabaikan dan tidak disimpan", async () => {
  const { k, kilat } = siap();
  k.isi = "password-rahasia-123";
  await kilat.copied();
  assert.deepEqual([k.kotak, k.dihitung, kilat.item], [[], [], null]);
});

test("tiga item yang disalin cepat: hanya yang terakhir yang tampil, dan yang di tengah tidak dihitung", async () => {
  const { k, kilat, jeda } = siap();
  for (const name of ["Satu", "Dua", "Tiga"]) {
    k.isi = item(name);
    void kilat.copied();
    await jeda();
  }
  k.selesai[0]();
  await jeda();
  assert.equal(k.kotak.at(-1)!.kind, "busy", "putusan item pertama tidak tampil di bawah nama yang ketiga");
  k.selesai[1]();
  await jeda();
  assert.deepEqual(k.dihitung.map((text) => text.split("\n")[2]), ["Satu", "Tiga"]);
  assert.deepEqual(k.kotak.map(({ kind }) => kind), ["busy", "busy", "busy", "verdict"]);
  assert.deepEqual((k.kotak.at(-1) as any).reasons, ["Tiga"]);
});

test("salinan di program lain membuat item yang menunggu dilupakan", async () => {
  const { k, kilat, jeda } = siap();
  void kilat.copied();
  await jeda();
  kilat.forget();
  assert.equal(kilat.item, null);
  assert.equal(k.dibaca, 1);
});

/** The same with an engine that also answers at once, or says that it is not sure. */
function siapCepat(segera: (text: string) => CheckAnswer | null, waits = 40) {
  const k = { isi: ringFire30, segera: 0, dihitung: 0, kotak: [] as QuickBox[], penuh: jawaban([slot()]) };
  const kilat = new QuickVerdict({
    read: async () => k.isi, glance: async (text) => (k.segera++, segera(text)), check: async () => (k.dihitung++, k.penuh), show: (box) => k.kotak.push(box), waits,
  });
  return { k, kilat };
}

test("putusan langsung tampil tanpa Menghitung, dan hitungan penuh yang sama tidak mengulang kotaknya", async () => {
  const { k, kilat } = siapCepat(() => jawaban([slot()]));
  await kilat.copied();
  assert.deepEqual([k.kotak.map(({ kind }) => kind), k.segera, k.dihitung], [["verdict"], 1, 1]);
});

test("hitungan penuh yang berbeda menggantikan putusannya", async () => {
  const { k, kilat } = siapCepat(() => jawaban([slot({ score: 1 })]));
  await kilat.copied();
  assert.deepEqual(k.kotak.map((box) => box.kind === "verdict" && box.gain), ["+1,0%", "+5,8%"]);
});

test("kalau tidak yakin, kotaknya menghitung dulu seperti biasa", async () => {
  const { k, kilat } = siapCepat(() => null);
  await kilat.copied();
  assert.deepEqual([k.kotak.map(({ kind }) => kind), k.dihitung], [["busy", "verdict"], 1]);
});

test("item yang tidak bisa dicek langsung dijelaskan, tanpa dihitung lagi", async () => {
  const { k, kilat } = siapCepat(() => ({ ok: false, message: "PoB belum mengenal jenis item ini." }));
  await kilat.copied();
  assert.deepEqual([k.kotak.map(({ kind }) => kind), k.dihitung], [["note"], 0]);
});

test("item berikutnya tidak menunggu hitungan penuh yang belum dimulai", async () => {
  const { k, kilat } = siapCepat((text) => jawaban([slot({ reasons: [text.split("\n")[2]] })]), 200);
  const pertama = kilat.copied();
  await new Promise((resolve) => setTimeout(resolve, 20));
  k.isi = item("Berikutnya");
  await kilat.copied();
  await pertama;
  assert.deepEqual(k.kotak.slice(0, 2).map((box) => box.kind === "verdict" && box.reasons[0]), ["Cinder Coil", "Berikutnya"]);
  assert.equal(k.dihitung, 1, "hanya yang terakhir yang dipastikan");
});

/** Pressing Ctrl+C again on the same item, with a shelf that takes everything. */
function siapRak(verdict: SlotVerdict["verdict"] = "PAKAI", lama = 60) {
  const k = { isi: ringFire30, rak: [] as string[], kotak: [] as QuickBox[], segera: jawaban([slot({ verdict, lostOnScore: true })]) as CheckAnswer | null };
  const kilat = new QuickVerdict({
    read: async () => k.isi, glance: async () => (await new Promise((resolve) => setTimeout(resolve, 5)), k.segera), check: async () => jawaban([slot({ verdict, lostOnScore: true })]), show: (box) => k.kotak.push(box), waits: 5,
    isShelved: (text) => k.rak.includes(text), shelve: async (text) => (await new Promise((resolve) => setTimeout(resolve, 5)), k.rak.push(text), { ok: true }), stays: lama,
  });
  return { k, kilat, jeda: (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)) };
}
const tawaran = (box: QuickBox) => (box.kind === "verdict" ? box.shelf : box.kind === "note" ? box.text : box.kind);

test("Ctrl+C kedua di item yang sama menyimpannya ke Rak, dan yang ketiga tidak menyimpan lagi", async () => {
  const { k, kilat } = siapRak("PAKAI", 500);
  await kilat.copied();
  assert.deepEqual([k.kotak.map(tawaran), k.rak], [["offer"], []]);
  await kilat.copied();
  assert.deepEqual(k.rak, [ringFire30]);
  assert.match(String(tawaran(k.kotak.at(-1)!)), /^Tersimpan di Rak/);
  await kilat.copied();
  assert.equal(k.rak.length, 1);
  assert.equal(tawaran(k.kotak.at(-1)!), "there");
});

test("dua kali tekan yang sangat cepat juga menyimpan, tanpa menunggu putusannya", async () => {
  const { k, kilat, jeda } = siapRak();
  k.isi = ringFire30.replaceAll("\n", "\r\n");
  await Promise.all([kilat.copied(), kilat.copied()]);
  await jeda(40);
  assert.deepEqual(k.rak, [ringFire30]);
  assert.match(String(tawaran(k.kotak.at(-1)!)), /^Tersimpan di Rak/);
});

test("setelah kotaknya hilang, Ctrl+C hanya menampilkan putusannya lagi", async () => {
  const { k, kilat, jeda } = siapRak("PAKAI", 30);
  await kilat.copied();
  await jeda(60);
  await kilat.copied();
  assert.deepEqual([k.kotak.map(tawaran), k.rak], [["offer", "offer"], []]);
});

test("yang dilewati, item lain, dan item tanpa slot tidak tersimpan", async () => {
  const lewati = siapRak("LEWATI", 500);
  await lewati.kilat.copied();
  await lewati.kilat.copied();
  assert.deepEqual([lewati.k.kotak.map(tawaran), lewati.k.rak], [[null, null], []]);

  const lain = siapRak("PAKAI", 500);
  await lain.kilat.copied();
  lain.k.isi = item("Yang Lain");
  await lain.kilat.copied();
  assert.deepEqual(lain.k.rak, []);

  const tanpa = siapRak("PAKAI", 500);
  tanpa.k.segera = { ok: false, message: "Tidak dikenal." };
  await tanpa.kilat.copied();
  await tanpa.kilat.copied();
  assert.deepEqual(tanpa.k.rak, []);
});

test("yang gagal disimpan dikatakan", async () => {
  const { k } = siapRak();
  const kilat = new QuickVerdict({ read: async () => ringFire30, check: async () => jawaban([slot()]), show: (box) => k.kotak.push(box), isShelved: () => false, shelve: async () => ({ ok: false, message: "Coba lagi." }), stays: 500 });
  await kilat.copied();
  await kilat.copied();
  assert.equal(tawaran(k.kotak.at(-1)!), "Coba lagi.");
});

test("clipboard yang tidak bisa dibaca dan hitungan yang gagal tidak menghentikan yang berikutnya", async () => {
  const kotak: QuickBox[] = [];
  let ke = 0;
  const kilat = new QuickVerdict({
    read: async () => { if (++ke === 1) throw new Error("clipboard is busy"); return ringFire30; },
    check: async () => { if (ke === 2) throw new Error("engine"); return jawaban([slot()]); },
    show: (box) => kotak.push(box),
  });
  for (let i = 0; i < 3; i++) await kilat.copied();
  assert.deepEqual(kotak.map(({ kind }) => kind), ["busy", "note", "busy", "verdict"]);
});

/** The key for "I wear this now", with a character that takes everything. */
function siapPakai(verdict: SlotVerdict["verdict"] = "PAKAI", { stays = 400, keeps = 1000, bebas = true } = {}) {
  const k = { isi: ringFire30, kotak: [] as QuickBox[], dipakai: [] as string[], batal: 0, tombol: false, jawab: { ok: true } as { ok: true } | { ok: false; message: string } };
  const kilat = new QuickVerdict({
    read: async () => k.isi, check: async () => jawaban([slot({ verdict, lostOnScore: true }), slot({ slot: "Ring 2" })]), show: (box) => k.kotak.push(box), stays, keeps,
    wear: async (text, place) => (await new Promise((resolve) => setTimeout(resolve, 5)), k.jawab.ok && k.dipakai.push(`${text.split("\n")[2]} di ${place}`), k.jawab),
    unwear: async () => (k.batal++, { ok: true }),
    wantKey: (isWanted) => ((k.tombol = isWanted), bebas),
  });
  const tulisan = () => { const box = k.kotak.at(-1)!; return box.kind === "note" ? box.text : box.kind; };
  return { k, kilat, tulisan, jeda: (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)) };
}

test("tombol pakai mencatat item terakhir di slot terbaiknya, dan sekali lagi membatalkannya", async () => {
  const { k, kilat, tulisan } = siapPakai();
  await kilat.pressed();
  assert.deepEqual([k.dipakai, k.tombol], [[], false], "belum ada item");
  await kilat.copied();
  assert.deepEqual([(k.kotak.at(-1) as any).wear, k.tombol], [true, true]);
  await kilat.pressed();
  assert.deepEqual(k.dipakai, ["Cinder Coil di Ring 1"]);
  assert.equal(tulisan(), "Tercatat dipakai di Ring 1, menggantikan Ember Loop, Ruby Ring. Ctrl+Shift+C lagi untuk membatalkan.");
  // Some games see the same keys as another copy: that is not a new question.
  await kilat.copied();
  assert.equal(k.kotak.at(-1)!.kind, "note");
  await kilat.pressed();
  assert.deepEqual([k.batal, tulisan()], [1, "Dibatalkan. Karaktermu kembali seperti tadi."]);
  await kilat.pressed();
  assert.equal(k.dipakai.length, 2, "masih bisa dicatat lagi");
});

test("tombol pakai tetap berlaku setelah kotaknya hilang, tapi tidak selamanya, dan hanya untuk item terakhir", async () => {
  const { k, kilat, jeda } = siapPakai("PAKAI", { stays: 20, keeps: 120 });
  await kilat.copied();
  await jeda(50);
  await kilat.pressed();
  assert.equal(k.dipakai.length, 1);
  // The box that offers to take it back is gone, so the key does nothing any more.
  await jeda(50);
  await kilat.pressed();
  assert.deepEqual([k.batal, k.dipakai.length, k.tombol], [0, 1, false]);

  k.isi = item("Yang Lain");
  await kilat.copied();
  await kilat.pressed();
  assert.equal(k.dipakai.at(-1), "Yang Lain di Ring 1");
  k.isi = item("Terlambat");
  await kilat.copied();
  await jeda(180);
  assert.equal(k.tombol, false);
  await kilat.pressed();
  assert.equal(k.dipakai.length, 2);
});

test("yang tidak bisa atau tidak layak dipakai tidak punya tombol, dan yang gagal dikatakan", async () => {
  for (const verdict of ["LEWATI", "SIMPAN"] as const) {
    const { k, kilat } = siapPakai(verdict);
    await kilat.copied();
    assert.deepEqual([(k.kotak.at(-1) as any).wear, k.tombol], [false, false], verdict);
    await kilat.pressed();
    assert.deepEqual(k.dipakai, []);
  }
  const dipakaiProgramLain = siapPakai("PAKAI", { bebas: false });
  await dipakaiProgramLain.kilat.copied();
  assert.equal((dipakaiProgramLain.k.kotak.at(-1) as any).wear, false, "tombolnya dipakai program lain");

  const { k, kilat, tulisan } = siapPakai();
  k.jawab = { ok: false, message: "Karaktermu baru saja berubah. Coba sekali lagi." };
  await kilat.copied();
  await kilat.pressed();
  assert.equal(tulisan(), "Karaktermu baru saja berubah. Coba sekali lagi.");
  k.jawab = { ok: true };
  await kilat.pressed();
  assert.equal(k.dipakai.length, 1);
});

test("setelah dimatikan tombolnya tidak berbuat apa-apa", async () => {
  const { k, kilat } = siapPakai();
  await kilat.copied();
  kilat.drop();
  await kilat.pressed();
  assert.deepEqual([k.dipakai, k.tombol, kilat.item], [[], false, null]);
});

test("jawaban item lama yang terlambat tidak memberi slot ke item baru", async () => {
  const selesai: ((answer: CheckAnswer) => void)[] = [];
  const dipakai: string[] = [];
  let isi = ringFire30;
  let tombol = false;
  const kilat = new QuickVerdict({
    read: async () => isi, check: () => new Promise((resolve) => selesai.push(resolve)), show: () => {},
    wear: async (_text, place) => (dipakai.push(place), { ok: true }), unwear: async () => ({ ok: true }), wantKey: (isWanted) => ((tombol = isWanted), true),
  });
  const jeda = () => new Promise((resolve) => setImmediate(resolve));
  void kilat.copied();
  await jeda();
  isi = item("Yang Baru");
  void kilat.copied();
  await jeda();
  selesai[0](jawaban([slot({ slot: "Helmet" })]));
  await jeda();
  await kilat.pressed();
  assert.deepEqual([dipakai, tombol], [[], false]);
  selesai[1](jawaban([slot({ slot: "Ring 2" })]));
  await jeda();
  await kilat.pressed();
  assert.deepEqual(dipakai, ["Ring 2"]);
});
