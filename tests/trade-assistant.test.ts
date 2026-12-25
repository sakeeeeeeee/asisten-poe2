import assert from "node:assert/strict";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import type { TradeAnswer, TradeBudget, TradeChoices, TradePlan, TradeSlot, TradeStat } from "../app/core/types.ts";
import type { Assistant } from "../app/assistant.ts";
import { isiResource, sampai, useKomputer } from "./assistant-helpers.ts";
import { useEngine } from "./compare-helpers.ts";
import { denganMod, kuat, pakai, reference } from "./fixtures/builds.ts";

// What to buy for a slot, with the real engine.

const { siap } = useKomputer();
const { call, load } = useEngine();

const LEAGUE = "Conquerors of Wraeclast";
const dari = (league: string | null, xml = kuat, realm = "PoE2") =>
  xml.replace(/<Import[^>]*\/>/, "").replace("</PathOfBuilding2>", `${league ? `<Import lastRealm="${realm}" lastLeague="${league}"/>` : ""}</PathOfBuilding2>`);
const RING: TradeChoices = { slot: "Ring 1", target: 5, needsSpeed: false };
function rencana(answer: TradeAnswer): TradePlan {
  assert.ok(answer.ok && "wanted" in answer.plan, JSON.stringify(answer));
  return answer.plan;
}
async function pencarian(app: Assistant, choices: TradeChoices, budget: TradeBudget | null = null) {
  const link = await app.tradeLink(choices, budget);
  assert.ok(link.ok, JSON.stringify(link));
  assert.ok(link.url.length < 2000, `Windows opens no longer addresses: ${link.url.length}`);
  const [, league, code] = /^https:\/\/www\.pathofexile\.com\/trade2\/search\/poe2\/([^/?#]+)\/([^/?#]+)$/.exec(link.url)!;
  return { league: decodeURIComponent(league), query: JSON.parse(gunzipSync(Buffer.from(code, "base64url")).toString("utf8")) };
}

test("league dari build dipakai, dan resource yang dicatat tanpa league ikut pindah", async () => {
  const { k, app } = await siap(dari(null));
  await isiResource(app, { Exalted: 20 });
  assert.equal(app.view.character!.league, "");
  assert.match(JSON.stringify(await app.planTrade(RING)), /"cannotOpen":"Nama league-mu belum diketahui/);
  assert.match(JSON.stringify(await app.tradeLink(RING, null)), /belum diketahui/);

  await k.simpan("monk", dari(LEAGUE));
  await sampai(app, (v) => v.character?.league === LEAGUE && !v.busy);
  assert.deepEqual([app.view.resources.currency, app.view.leagues], [{ Exalted: 20 }, [LEAGUE]]);
  assert.equal((await pencarian(app, RING)).league, LEAGUE);

  // The name that PoB keeps can be of an older league, so what the player types counts.
  await app.setLeague("Standard");
  await k.simpan("monk", dari(LEAGUE, denganMod(kuat, "+1 to maximum Life")));
  await sampai(app, (v) => v.character!.history.length > 1 && !v.busy);
  assert.equal((await pencarian(app, RING)).league, "Standard");
});

test("league yang sudah punya catatan tidak ditimpa", async () => {
  const { k, app } = await siap(dari(null));
  await isiResource(app, { Exalted: 20 });
  await app.setLeague(LEAGUE);
  await isiResource(app, { Divine: 3 }, [], LEAGUE);
  await app.setLeague("");
  await k.simpan("monk", dari(LEAGUE));
  await sampai(app, (v) => v.character?.league === LEAGUE && !v.busy);
  assert.deepEqual(app.view.resources.currency, { Divine: 3 });
  await app.setLeague("");
  assert.deepEqual(app.view.resources.currency, { Exalted: 20 });
});

test("yang tampil: slot, saran slot, dan batas belanja dari currency yang dipunya", async () => {
  const { app } = await siap(dari(LEAGUE));
  assert.deepEqual([app.view.trade.budgets, app.view.trade.share, app.view.trade.hasMovementSpeed], [[], 25, false]);
  assert.equal(app.view.trade.suggestedSlot, app.view.craft.hint!.slot);
  assert.ok(app.view.trade.slots.some((s) => s.slot === "Ring 1" && s.worn && s.rarity));
  assert.ok(app.view.trade.slots.some((s) => s.slot === "Amulet" && s.worn === null));
  await isiResource(app, { Exalted: 21, Chaos: 2, Regal: 50 }, [], LEAGUE);
  assert.deepEqual(app.view.trade.budgets, [{ currency: "exalted", owned: 21, amount: 5 }, { currency: "chaos", owned: 2, amount: 1 }]);
  const { query } = await pencarian(app, RING, { currency: "chaos", amount: 1 });
  assert.deepEqual(query.filters.trade_filters, { filters: { price: { option: "chaos", max: 1 } } });
});

test("item acak yang memenuhi batas pencarian memang PAKAI", async (t) => {
  const xml = dari(LEAGUE);
  const { app } = await siap(xml);
  await load(xml);
  let benih = 7;
  const acak = () => (benih = (benih * 48271) % 2147483647) / 2147483647;
  const pilih = <T,>(daftar: T[], n: number): T[] => {
    const sisa = [...daftar];
    return Array.from({ length: n }, () => sisa.splice(Math.floor(acak() * sisa.length), 1)[0]).filter(Boolean);
  };
  let lolos = 0;
  for (const [slot, kelas] of [["Ring 1", "Rings"], ["Helmet", "Helmets"]] as const) {
    const { query } = await pencarian(app, { ...RING, slot });
    const { stats, bases } = await call<TradeSlot>("tradeSlot", { slot });
    const [{ value: { min }, filters }, wajib] = query.stats as { value: { min: number }; filters: { id: string; value: { weight: number; min: number } }[] }[];
    // Like the site: a total over all lines of the item.
    const total = (id: string, teks: string[]) => {
      const nama = /pseudo_total_(\w+?)(_resistance)?$/.exec(id)![1];
      return teks.reduce((n, t) => n + Number(new RegExp(`^\\+(\\d+)%? to (${nama}( Resistance)?|all (Attributes|Elemental Resistances))$`, "i").exec(t)?.[1] ?? 0), 0);
    };
    const dicari = (s: TradeStat) => filters.some((f) => f.id === s.tradeId);
    for (let i = 0; i < 60; i++) {
      // Mostly what is searched for, like on the site, with something else in between.
      const mods = (["Prefix", "Suffix"] as const).flatMap((side) => {
        const sisi = stats.filter((s) => s.side === side);
        return [...pilih(sisi.filter(dicari), 1 + Math.floor(acak() * 2)), ...pilih(sisi.filter((s) => !dicari(s)), 1)];
      }).map((stat) => {
        const roll = 0.4 + acak() * 0.6;
        const text = stat.text.replace(/\d+(\.\d+)?/g, (n) => String(Math.max(1, Math.round(Number(n) * roll))));
        const angka = [.../^Adds/.test(text) ? text.matchAll(/\d+/g) : [/\d+/.exec(text)!]].map(Number);
        return { text, nilai: (angka.reduce((a, b) => a + b, 0) / angka.length) * (filters.find((f) => f.id === stat.tradeId)?.value.weight ?? 0) };
      });
      const teks = mods.map((m) => m.text);
      // Bring back what the worn item holds up, as a player would choose it.
      for (const { id, value } of wajib?.filters ?? []) if (total(id, teks) < value.min && i % 2) {
        const stat = stats.find((s) => total(id, [s.text]) >= value.min && !/all /.test(s.text));
        if (stat) teks.push(stat.text);
      }
      if (mods.reduce((n, m) => n + m.nilai, 0) < min || wajib?.filters.some(({ id, value }) => total(id, teks) < value.min)) continue;
      lolos++;
      const answer = await app.check(`Item Class: ${kelas}\nRarity: Rare\nJadi\n${pilih(bases, 1)[0].base}\n--------\nItem Level: 80\n--------\n${teks.join("\n")}\n`);
      assert.ok(answer.ok, JSON.stringify(answer));
      const putusan = answer.verdict.slots.find((s) => s.slot === slot)!;
const pesan = `${slot}: ${putusan.verdict} ${putusan.score}% untuk ${teks.join("; ")}. ${[...putusan.reasons, ...putusan.notes].join("; ")}`;
      // A line that PoB does not read makes it TERGANTUNG, whatever the search asks for.
      if (putusan.notes.some((note) => note.startsWith("belum dihitung:"))) assert.ok(putusan.verdict === "TERGANTUNG" && putusan.score >= 3, pesan);
      else assert.equal(putusan.verdict, "PAKAI", pesan);
    }
  }
  t.diagnostic(`${lolos} item lolos`);
  assert.ok(lolos >= 15, `hanya ${lolos} item yang lolos`);
});

test("pilihan yang salah dan slot yang tidak ada ditolak dengan pesan", async () => {
  const { app } = await siap(dari(LEAGUE));
  for (const ubah of [{ amount: 0 }, { amount: -1 }, { amount: 1.5 }, { amount: "5" }, { amount: null }, { currency: "mirror" }, { currency: "constructor" }]) {
    const link = await app.tradeLink(RING, { currency: "exalted", amount: 5, ...ubah } as TradeBudget);
    assert.ok(!link.ok && /Batas belanja/.test(link.message), JSON.stringify([ubah, link]));
  }
  for (const target of [1, "5", "__proto__", null]) assert.equal((await app.planTrade({ ...RING, target } as TradeChoices)).ok, false);
  for (const slot of ["Topi", "", null]) assert.match(JSON.stringify(await app.planTrade({ ...RING, slot } as TradeChoices)), /Slot itu tidak ada/);
  assert.equal((await app.planTrade(undefined as never)).ok, false);
});

test("karakter dari realm lain: rencananya tampil, pencariannya tidak dibuka", async () => {
  const { app } = await siap(dari(LEAGUE, kuat, "SONY"));
  const answer = await app.planTrade(RING);
  assert.ok(answer.ok && answer.cannotOpen?.includes("bukan dari PoE2 di PC"), JSON.stringify(answer));
  assert.equal((await app.tradeLink(RING, null)).ok, false);
});

test("karakter berganti saat menghitung: jawabannya untuk karakter yang baru", async () => {
  const { k, app } = await siap(dari(LEAGUE));
  await k.simpan("lain", dari(LEAGUE, reference));
  const lama = app.planTrade(RING);
  const ganti = app.addCharacter(k.buildPath("lain"));
  const answer = await lama;
  await ganti;
  if (!answer.ok) assert.match(answer.message, /skill/i); // The new one still has to confirm the skill.
  else assert.deepEqual(rencana(answer), rencana(await app.planTrade(RING)));
});

test("satu slot selesai di bawah 5 detik, dan membukanya tidak menghitung ulang", async () => {
  const { app } = await siap(dari(LEAGUE, pakai(kuat, "Ring 2", null)));
  for (const slot of ["Body Armour", "Ring 1", "Weapon 1"]) {
    const t = performance.now();
    rencana(await app.planTrade({ ...RING, slot }));
    assert.ok(performance.now() - t < 5000, `${slot}: ${performance.now() - t} ms`);
    const u = performance.now();
    assert.ok((await app.tradeLink({ ...RING, slot }, null)).ok);
    assert.ok(performance.now() - u < 100, `${slot}: ${performance.now() - u} ms`);
  }
});
