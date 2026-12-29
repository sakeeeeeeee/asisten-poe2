// The answers that Claude gets: what the screens show, in words and with the same numbers. Reads
// only. Numbers are written like on the screens, so that Claude can repeat them as they are.
import type { Assistant } from "../assistant.ts";
import { AppError } from "../core/errors.ts";
import { describeChange } from "../core/history.ts";
import { uncutName } from "../core/levelup.ts";
import { describeEnemy, DIRECTION_NAMES, FOCUS_NAMES, formatDate, formatDay, messageFor } from "../core/messages.ts";
import { formatNumber, percent, signed } from "../core/numbers.ts";
import type {
  CharacterView, CompareResult, DataEntry, DataKind, Dps, GearDetail, ItemVerdict, LevelUpPlan, PlanView, Outcome, PassiveAdvice, SlotResult, SlotVerdict, Stats, Suggestion, SupportAdvice, View, Worth,
} from "../core/types.ts";
import { type Reply, RULE, type Source, TOOLS, type ToolName } from "./tools.ts";

const MAX_SHELF = 30;
/** In milliseconds. After MAX_WAIT the answer says what the app is still doing. */
const [WAIT, MAX_WAIT] = [200, 10_000];
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const NOT_READY = "Panduan awal di Asisten PoE2 belum selesai.";
const HITS = ["Physical", "Fire", "Cold", "Lightning", "Chaos"] as const;
const RESISTS = ["Fire", "Cold", "Lightning", "Chaos"] as const;

type Answer = { isi: object; belumDihitung?: string[] };

export class ClaudeReader {
  readonly #assistant: Assistant;

  constructor(assistant: Assistant) {
    this.#assistant = assistant;
  }

  /** Never throws: what goes wrong is a sentence that Claude can pass on. */
  async answer(name: string, args: unknown): Promise<Reply> {
    const tool = TOOLS.find((tool) => tool.name === name);
    if (!tool) return { ok: false, pesan: `Tidak ada alat bernama ${name.slice(0, 40)}.` };
    const input = tool.input.safeParse(args);
    if (!input.success) {
      const [issue] = input.error.issues;
      return { ok: false, pesan: `Masukannya salah: ${issue.path.join(".") || "masukan"} (${issue.message}).` };
    }
    try {
      return await this.#answer(tool.name, input.data as any);
    } catch (error) {
      return { ok: false, pesan: error instanceof AppError && error.code === "bad_query" ? describeBadQuery(error) : messageFor(error) };
    }
  }

  async #answer(name: ToolName, input: any): Promise<Reply> {
    // Right after the start the app does not know yet what there is.
    await Promise.race([this.#assistant.ready, new Promise((done) => setTimeout(done, MAX_WAIT).unref())]);
    for (let attempt = 1; ; attempt++) {
      // While a character is being read, what is on the screen is about to change.
      for (let waited = 0; this.#assistant.view.busy && waited < MAX_WAIT; waited += WAIT) await sleep(WAIT);
      const view = this.#assistant.view;
      const { character } = view;
      // Looking things up needs PoB, and everything else needs the character too.
      const isReady = name === "cari_data" ? view.setup !== "pob" : view.setup === "done" && character;
      if (!view.isReady || !isReady) return { ok: false, pesan: NOT_READY };
      try {
        const answer = name === "cari_data" ? await this.#search(input) : await this.#read(name, input, view, character!);
        // While the engine was busy the character may have changed. An answer is about one version.
        if (name === "cari_data" || this.#assistant.view.character?.info === character!.info)
          return { ok: true, aturan: RULE, sumber: describeSource(name, view), belumDihitung: [...new Set(answer.belumDihitung)], isi: answer.isi };
      } catch (error) {
        if (!(error instanceof AppError && error.code === "superseded")) throw error;
      }
      if (attempt === 5) throw new AppError("superseded", "the character keeps changing");
      await sleep(WAIT);
    }
  }

  async #read(name: Exclude<ToolName, "cari_data">, input: any, view: View, character: CharacterView): Promise<Answer> {
    const unread = character.info.gear.flatMap((item) => item.unread.map((line) => `${item.name}: ${line}`));
    switch (name) {
      case "karakter": {
        const gear = await this.#assistant.gearDetails();
        return { isi: describeCharacter(character, gear), belumDihitung: unread };
      }
      case "rak":
        return describeShelf(view, unread);
      case "resource_dan_saran":
        return { isi: describeCrafts(view, character), belumDihitung: unread };
      case "naik_level": {
        const answer = await this.#assistant.planLevelUp(input.tier ?? null);
        if (!answer.ok) throw new Refusal(answer.message);
        if (character.isEnemyTooHard)
          throw new Refusal("Pemain belum memilih musuhnya, dan bawaan PoB terlalu kuat untuk levelnya. Minta ia menjawab pertanyaan soal musuh di Karakterku dulu, supaya sarannya tepat.");
        const { passives, onePoint } = answer.plan;
        return { isi: { rencana: describePlan(character.plan), ...describeLevelUp(answer.plan) }, belumDihitung: [...passives, ...(onePoint ? [onePoint] : [])].flatMap(({ name, uncounted }) => uncounted.map((line) => `${name}: ${line}`)) };
      }
      case "riwayat":
        return { isi: describeHistory(character, input.jumlah) };
      case "cek_item": {
        const answer = await this.#assistant.check(input.teks, { later: true });
        if (!answer.ok) throw new Refusal(answer.message);
        return describeCheck(answer.verdict, answer.result);
      }
    }
  }

  async #search({ kata, jenis, untuk }: { kata: string; jenis?: DataKind; untuk?: string }): Promise<Answer> {
    const { total, perKind, entries } = await this.#assistant.searchData({ text: kata, kind: jenis, itemType: untuk });
    return {
      isi: {
        jumlah: total,
        ...(total > entries.length ? { keterangan: `Hanya ${entries.length} dari ${total} hasil yang dikirim. Persempit dengan kata lain, "jenis", atau "untuk".` } : {}),
        perJenis: perKind,
        hasil: entries.map(describeEntry),
      },
    };
  }
}

/** The app already has a sentence for the player. */
class Refusal extends AppError {
  constructor(message: string) {
    super("refused", message);
  }
}

function describeBadQuery({ message }: AppError): string {
  const [what, names] = message.split(" must be one of: ");
  return what === "itemType" ? `Jenis item tidak dikenal. Yang ada: ${names}.` : "Kata pencariannya kosong.";
}

function describeSource(name: ToolName, { pob, character, craft, shelf, notices, busy }: View): Source {
  const waiting = busy ?? (name === "rak" && shelf.some(({ verdict, note }) => !verdict && !note) ? "Asisten PoE2 masih menghitung sebagian item di Rak."
    : name === "resource_dan_saran" && craft.status === "busy" ? "Asisten PoE2 masih menghitung sarannya. Tanya lagi sebentar lagi." : null);
  return {
    pob: pob.kind === "ok" ? pob.version : "tidak ditemukan",
    ...(character && name !== "cari_data" ? { karakterDisimpan: formatDate(character.savedAt), ...(character.skillLabel ? { skill: character.skillLabel } : {}), musuh: describeEnemy(character.info.enemy) } : {}),
    aturanCurrency: `patch ${craft.rules.patch}, dicek ${formatDay(craft.rules.checked)}`,
    ...(waiting ? { sibuk: waiting } : {}),
    ...(notices.length > 0 ? { peringatan: notices } : {}),
  };
}

const describeDps = ({ value }: Dps) => (value === null ? "PoB tidak punya angkanya" : formatNumber(value));
const resist = (value: number) => `${value < 0 ? signed(value) : value}%`;
const byName = <K extends string>(keys: readonly K[], value: (key: K) => string) => Object.fromEntries(keys.map((key) => [key, value(key)]));

function describeCharacter({ name, info, skillLabel, weakestHit, focus, league }: CharacterView, gear: GearDetail[]): object {
  const { stats, resistCaps } = info;
  return {
    nama: name,
    class: info.ascendClassName && info.ascendClassName !== "None" ? `${info.className} (${info.ascendClassName})` : info.className,
    level: info.level,
    skillUtama: skillLabel ?? "belum ada",
    DPS: describeDps(info.dps),
    ...(info.panelDps === null ? {} : { DPSdiPanelSkillsGame: `sekitar ${formatNumber(Math.ceil(info.panelDps))}, karena di sana armour dan resist musuh tidak dihitung` }),
    life: formatNumber(stats.Life),
    energyShield: formatNumber(stats.EnergyShield),
    resist: byName(RESISTS, (type) => `${resist(stats[`${type}Resist`])} dari batas ${resistCaps[type]}%`),
    maxHit: byName(HITS, (type) => formatNumber(stats[`${type}MaximumHitTaken`])),
    pukulanTerlemah: weakestHit,
    atribut: { Strength: info.attributes.Str, Dexterity: info.attributes.Dex, Intelligence: info.attributes.Int },
    fokus: FOCUS_NAMES[focus],
    ...(league ? { league } : {}),
    gear: gear.map((item) => ({
      slot: item.isUsed ? item.slot : `${item.slot} (tidak dipakai skill utama)`,
      nama: item.name,
      dasar: item.base,
      rarity: item.rarity,
      ...(item.quality ? { quality: `${item.quality}%` } : {}),
      ...(item.itemLevel ? { itemLevel: item.itemLevel } : {}),
      ...(item.isLocked ? { terkunci: "corrupted, mirrored, atau sanctified, jadi tidak bisa diubah lagi" } : {}),
      ...(item.sockets.length ? { soket: item.sockets.map((rune) => rune ?? "kosong") } : {}),
      efek: item.lines.map(({ text, kind, isRead }) => `${text}${kind === "explicit" ? "" : ` (${kind})`}${isRead ? "" : " (tidak dibaca PoB)"}`),
    })),
  };
}

const describeVerdict = (slot: SlotVerdict): object => ({
  slot: slot.slot,
  menggantikan: slot.replaces ?? "slot kosong",
  putusan: slot.verdict,
  ...(slot.keepUntilLevel !== null ? { bisaDipakaiMulaiLevel: slot.keepUntilLevel } : {}),
  nilai: slot.hasNoScore ? "tidak ada pembandingnya" : percent(slot.score),
  ketahanan: percent(slot.durability),
  DPS: slot.dpsChange === null ? "tidak ikut dinilai" : percent(slot.dpsChange),
  alasan: slot.reasons,
  ...(slot.remarks.length ? { penyebab: slot.remarks } : {}),
  ...(slot.notes.length ? { catatan: slot.notes } : {}),
});

function describeShelf({ shelf }: View, unread: string[]): Answer {
  const best = (item: View["shelf"][number]) => item.verdict?.slots[0]?.score ?? -Infinity;
  const sent = shelf.toSorted((a, b) => best(b) - best(a)).slice(0, MAX_SHELF);
  return {
    isi: {
      jumlah: shelf.length,
      ...(shelf.length > sent.length ? { keterangan: `Hanya ${sent.length} dari ${shelf.length} item yang dikirim, yang nilainya terbaik.` } : {}),
      item: sent.map(({ itemName, rarity, verdict, note, canDiscard, text }) => ({
        nama: itemName,
        ...(rarity ? { rarity } : {}),
        ...(verdict ? { slot: verdict.slots.map(describeVerdict) } : {}),
        ...(verdict?.noSlot || note || !verdict ? { keterangan: verdict?.noSlot ?? note ?? "Masih dihitung." } : {}),
        ...(canDiscard ? { bolehDibuang: true } : {}),
        teks: text,
      })),
    },
    belumDihitung: [...unread, ...sent.flatMap(({ itemName, verdict }) => (verdict?.slots ?? []).flatMap((slot) => uncounted(itemName, slot)))],
  };
}

/** The notes of a verdict about lines that are not in the numbers. */
const uncounted = (itemName: string, { notes }: SlotVerdict) =>
  notes.filter((note) => /^belum dihitung(?! di item lama)/.test(note)).map((note) => `${itemName}: ${note.replace(/^belum dihitung: /, "")}`);

function describeCheck(verdict: ItemVerdict, result: CompareResult): Answer {
  return {
    isi: {
      nama: verdict.itemName,
      rarity: verdict.rarity,
      ...(verdict.noSlot ? { keterangan: verdict.noSlot } : {}),
      slot: verdict.slots.map((slot) => ({ ...describeVerdict(slot), rincian: describeChanges(result.slots.find((other) => other.slot === slot.slot)!) })),
    },
    belumDihitung: [...result.unread.map((line) => `${verdict.itemName}: ${line}`), ...result.slots.flatMap((slot) => slot.unreadOld.map((line) => `${slot.replaces}: ${line}`))],
  };
}

/** The numbers before and after, without those that stay the same. */
function describeChanges({ before, after, dps }: SlotResult): object {
  const rows: [name: string, before: string, after: string][] = [
    ["DPS", describeDps(dps.before), describeDps(dps.after)],
    ...([["Life", "Life"], ["Energy Shield", "EnergyShield"], ...HITS.map((type) => [`Max hit ${type}`, `${type}MaximumHitTaken`])] as [string, keyof Stats][])
      .map(([name, stat]): [string, string, string] => [name, formatNumber(before[stat]), formatNumber(after[stat])]),
    ...RESISTS.map((type): [string, string, string] => [`${type} Resistance`, resist(before[`${type}Resist`]), resist(after[`${type}Resist`])]),
  ];
  return Object.fromEntries(rows.filter(([, before, after]) => before !== after).map(([name, before, after]) => [name, `${before} → ${after}`]));
}

function describeCrafts({ craft }: View, { league }: CharacterView): object {
  const { hint } = craft;
  return {
    ...(league ? { league } : {}),
    resource: craft.owned,
    ...(craft.status === "empty" ? { keterangan: "Pemain belum mengisi resource-nya di layar Resource." }
      : craft.problem ? { keterangan: craft.problem }
      : craft.status === "ready" && craft.suggestions.length === 0 ? { keterangan: "Tidak ada langkah yang menaikkan nilai minimal 1% dengan resource ini." } : {}),
    langkah: craft.suggestions.map(describeSuggestion),
    ...(craft.done ? { baruDikerjakan: `${craft.done.what} ${craft.done.next}` } : {}),
    ...(craft.notAdvised ? { tidakDisarankan: craft.notAdvised } : {}),
    ...(craft.unreadable.shelf.length || craft.unreadable.worn.length
      ? { tempatKosongTidakTerbaca: [...craft.unreadable.worn, ...craft.unreadable.shelf] } : {}),
    ...(craft.rules.isOutdated ? { aturanLama: `Pemain memakai patch ${craft.gamePatch}, tapi aturan currency-nya dari patch ${craft.rules.patch}. Langkah berisiko disembunyikan.` } : {}),
    batasBelanja: `${craft.share}% dari jumlah tiap currency`,
    ...(hint ? { petunjukGrinding: {
      slot: hint.slot,
      menggantikan: hint.worn ?? "slot kosong",
      itemDasar: hint.base,
      nilaiTanpaEfek: percent(hint.score),
      [`nilaiDengan ${hint.stats[0]}`]: percent(hint.scoreWithStat),
      cari: hint.stats,
      ...(hint.uncounted?.length ? { tidakMasukNilaiDiItemLama: hint.uncounted } : {}),
    } } : {}),
  };
}

const describeRange = (low: number, high: number) => (low === high ? percent(low) : `${percent(low)} sampai ${percent(high)}`);

function describeSuggestion({ title, itemName, score, subtitle, facts, outcomes }: Suggestion): object {
  return {
    langkah: `${title[0]}${itemName}${title[1]}`,
    nilai: describeRange(score.low, score.high),
    jenisHasil: subtitle,
    sekarang: facts.now,
    hasil: facts.result,
    biaya: facts.cost,
    risiko: facts.risk,
    berhenti: facts.stop,
    ...(outcomes.length ? { kemungkinan: outcomes.map(describeOutcome) } : {}),
  };
}

const describeOutcome = ({ text, low, high, isCounted, blocked }: Outcome) =>
  `${text}: ${blocked ?? (isCounted ? describeRange(low, high) : "tidak masuk nilai")}`;

function describeHistory({ history }: CharacterView, most: number): object {
  return {
    jumlah: history.length,
    versi: history.slice(0, most).map(({ savedAt, level, skill, dps, stats, gear }, index) => ({
      disimpan: formatDate(savedAt),
      level,
      ...(skill ? { skill } : {}),
      DPS: describeDps(dps),
      life: formatNumber(stats.Life),
      energyShield: formatNumber(stats.EnergyShield),
      resist: byName(RESISTS, (type) => resist(stats[`${type}Resist`])),
      gear: gear.map(({ slot, name }) => `${slot}: ${name}`),
      ...(history[index + 1] ? { berubah: describeChange(history[index], history[index + 1]) } : {}),
    })),
  };
}

const describeWorth = ({ score, durability, dpsChange }: Worth) =>
  ({ nilai: percent(score), ...(dpsChange === null ? {} : { DPS: percent(dpsChange) }), ketahanan: percent(durability) });

/** The direction that the player chose, with what is still to come. */
function describePlan(plan: PlanView | null): object | string {
  if (!plan) return "Pemain belum memilih arah di Naik level.";
  return {
    arah: DIRECTION_NAMES[plan.direction], poin: `${plan.taken} dari ${plan.points}`,
    langkah: plan.steps.flatMap(({ name, nodes, stats, dps, ehp, isDone }, i) => (isDone ? [] : [{
      nomor: i + 1, nama: name, poin: nodes.length, efek: stats, ...(dps === null ? {} : { dpsSesudahnya: formatNumber(dps) }), ketahananSesudahnya: formatNumber(ehp),
    }])),
  };
}

function describeLevelUp({ passives, onePoint, refunds, tried, support, gem: skillGem }: LevelUpPlan): object {
  const passive = ({ name, points, path, stats, perPoint, hasAttributes, ...worth }: PassiveAdvice) => ({
    nama: name, poin: points, jalur: path, efek: stats, ...describeWorth(worth), nilaiPerPoin: percent(perPoint),
    ...(hasAttributes ? { keterangan: "Passive Attribute di jalurnya belum masuk nilai." } : {}),
  });
  const cost = (mana: SupportAdvice["mana"]) => (mana ? { manaPerPakai: `${formatNumber(mana.before)} → ${formatNumber(mana.after)}` } : {});
  const gem = ({ name, tier, text, replaces, mana, ...worth }: SupportAdvice) => ({
    nama: name, tier, efek: text, ...(replaces ? { menggantikan: replaces } : {}), ...describeWorth(worth), ...cost(mana),
  });
  return {
    skillGem: skillGem && {
      nama: skillGem.name, levelSekarang: skillGem.level,
      bisaNaikKe: skillGem.levels.map(({ level, mana, unmet, ...worth }) => ({
        level, butuh: `${uncutName(skillGem)} level ${level}`, ...describeWorth(worth), ...cost(mana),
        ...(unmet.length ? { atributKurang: unmet.map(({ what, needs, has }) => `${what} ${has} dari ${needs}`) } : {}),
      })),
      levelBerikutnya: skillGem.next && { level: skillGem.next.level, butuhLevelKarakter: skillGem.next.needs },
    },
    passive: { dicoba: tried, terbaikPerPoin: passives.map(passive), untukSatuPoin: onePoint ? passive(onePoint) : null,
      bisaDipindah: refunds.map(({ names, stats, lost }) => ({ nama: names, poin: names.length, efek: stats, nilaiYangHilang: percent(-lost) })) },
    support: support && {
      skill: support.skill, sampaiTier: support.tier,
      terpasang: support.gems.map(({ name, worth }) => ({ nama: name, nilai: worth === null ? "tidak terbaca" : worth === 0 ? "tidak terlihat di hitungan PoB" : percent(worth) })),
      gantiYangTerpasang: support.swaps.map(gem), kalauAdaSoketKosong: support.additions.map(gem),
    },
  };
}

const LEVEL_NAMES: Record<DataKind, string> = { stat: "mulaiLevel", base: "butuhLevel", unique: "butuhLevel", rune: "butuhLevel", essence: "butuhLevel", gem: "butuhLevel" };

function describeEntry({ kind, name, detail, level, lines, itemTypes, isChoice }: DataEntry): object {
  const isStat = kind === "stat";
  return {
    jenis: isStat ? `stat ${detail}` : kind,
    ...(name ? { nama: name } : {}),
    ...(isStat || !detail ? {} : { keterangan: detail }),
    ...(level === null ? {} : { [LEVEL_NAMES[kind]]: level }),
    baris: lines,
    ...(isStat ? { bisaMunculDi: itemTypes.length ? itemTypes : "tidak muncul secara acak di item biasa menurut data PoB" } : {}),
    ...(isChoice ? { catatan: "Satu item hanya punya sebagian dari baris ini." } : {}),
  };
}
