// The rules that turn the numbers of the engine into PAKAI, SIMPAN, TERGANTUNG or LEWATI.
// All limits are in thresholds.json. The rules are in section 5.2 of the design.
import { findCause, warnMana } from "./explain.ts";
import { formatNumber, percent, round1, signed } from "./numbers.ts";
import thresholds from "./thresholds.json" with { type: "json" };
import {
  type CharmResult, type CompareResult, type Element, type Explained, type FlaskResult, type Focus, INFINITE, type ItemVerdict, type SlotResult, type SlotVerdict, type Stats, type Unmet,
  type Verdict,
} from "./types.ts";

type Context = {
  focus: Focus;
  /** The level of the character. */
  level: number;
  /** The skill that the DPS is for. */
  skillName: string | null;
  /** The same item with the quality and runes of the worn one; see needsMatched. */
  matched?: CompareResult;
  /** What every line does in one of the slots; see bestSlot. */
  explained?: { slot: string; lines: Explained };
};

export const HITS = ["Physical", "Fire", "Cold", "Lightning", "Chaos"] as const;
export const ELEMENTS = ["Fire", "Cold", "Lightning"] as const;
const RESISTS = [...ELEMENTS, "Chaos"] as const;
const ATTRIBUTES = { Str: "Strength", Dex: "Dexterity", Int: "Intelligence" };
const BEST_FIRST: Verdict[] = ["PAKAI", "SIMPAN", "TERGANTUNG", "LEWATI"];
const MAX_REASONS = 3;

/** Below this change in percent the DPS is called almost the same. */
const ALMOST_SAME = 1;

export function judgeItem(result: CompareResult, context: Context): ItemVerdict {
  const special = result.flask ? judgeFlask(result.flask, context) : result.charm ? judgeCharm(result.charm, context) : null;
  if (special) return { itemName: result.itemName, rarity: result.rarity, slots: [special], noSlot: null };
  const slots = result.slots
    .map((slot, index) => judgeSlot(slot, result, context, context.matched?.slots[index]))
    .sort((a, b) => BEST_FIRST.indexOf(a.verdict) - BEST_FIRST.indexOf(b.verdict) || b.score - a.score);
  if (result.skippedSockets > 0) slots[0].notes.push(`${result.skippedSockets} Jewel Socket lain hasilnya lebih rendah.`);
  return { itemName: result.itemName, rarity: result.rarity, slots, noSlot: slots.length ? null : noSlot(result.itemType) };
}

/** The slot whose verdict is worth a reason, or null when the item cannot be used or is not gear. */
export const bestSlot = ({ slots: [best] }: ItemVerdict): string | null => (best && !best.isOwnScale && (best.verdict !== "LEWATI" || best.lostOnScore) ? best.slot : null);

/** Not with a level that the character does not have yet, or when a charm has to go and the app does not know which. */
export const canWear = ({ verdict, slot, replaces }: SlotVerdict): boolean => verdict !== "SIMPAN" && !(slot === "Charm" && !replaces && verdict === "TERGANTUNG");

/** Whether the item could still win with the quality and runes of the worn one. */
export const needsMatched = (verdict: ItemVerdict): boolean => verdict.slots[0]?.lostOnScore ?? false;

function noSlot(itemType: string): string {
  return itemType === "Jewel" ? "Passive tree-mu belum punya Jewel Socket yang diambil. Menurut data PoB, jewel ini belum bisa dipasang."
    : "Item ini tidak bisa dipasang dengan senjata yang kamu pakai sekarang.";
}

function judgeSlot(slot: SlotResult, item: CompareResult, context: Context, matched?: SlotResult): SlotVerdict {
  const skill = context.skillName ?? "skill utamamu";
  const numbers = weigh(slot, context.focus);
  const notes = [
    ...item.unread.map((line) => `belum dihitung: ${line}`),
    ...slot.unreadOld.map((line) => `belum dihitung di item lama: ${line}`),
  ];

  // A skill that could not be used before either says nothing about this item.
  const isSkillLost = slot.skillBlocked !== null && slot.dps.before.value !== 0;
  const level = slot.unmet.find((unmet) => unmet.what === "level");
  const attributes = slot.unmet.filter((unmet) => unmet.what !== "level");
  const isBlocked = isSkillLost || attributes.length > 0;
  const lostCaps = ELEMENTS.filter((type) => belowCap(slot, type) > 0);

  let verdict = byScore(numbers.score);
  const lostOnScore = !isBlocked && verdict === "LEWATI";
  if (verdict === "PAKAI" && (lostCaps.length > 0 || notes.length > 0)) verdict = "TERGANTUNG";
  if (isBlocked) verdict = "LEWATI";
  if (lostOnScore && matched?.added) {
    const { score } = weigh(matched, context.focus);
    if (byScore(score) !== "LEWATI") {
      verdict = "TERGANTUNG";
      notes.push(`Kalau diberi ${describeAdded(matched.added)} seperti item lamamu, nilainya ${percent(score)}.`);
    }
  }
  const whenUsable = verdict;
  const isKept = level !== undefined && verdict !== "LEWATI";
  if (isKept) verdict = "SIMPAN";

  if (slot.alsoRemoves.length > 0) notes.push(`Ikut dilepas: ${slot.alsoRemoves.join(", ")}.`);
  if (slot.weaponSet.after !== slot.weaponSet.before)
    notes.push(`Dengan item ini ${skill} memakai weapon set ${slot.weaponSet.after}, jadi DPS-nya dari senjata di set itu.`);
  if (numbers.dpsChange === null)
    notes.push(slot.dps.before.value === 0
      ? `DPS tidak ikut dinilai: ${skill} belum bisa dipakai dengan gear sekarang.`
      : `DPS tidak ikut dinilai: PoB tidak punya angkanya untuk ${skill}.`);

  const differences = listDifferences(slot, numbers, context.skillName);
  const blockers = [
    ...(isSkillLost ? [`${capitalize(skill)} tidak bisa dipakai dengan item ini`] : []),
    ...attributes.map((unmet) => describeUnmet(unmet, item.itemName)),
    ...(level && !isKept ? [`Butuh level ${level.needs}, kamu level ${level.has}`] : []),
    ...(level && isKept
      ? [`Hanya level yang kurang: butuh level ${level.needs}, kamu level ${level.has}`, `Kalau sudah bisa dipakai: ${whenUsable}`]
      : []),
  ];
  const caps = lostCaps.map((type) =>
    `${type} Resistance turun di bawah batas, ${resist(slot.before[`${type}Resist`])}% → ${resist(slot.after[`${type}Resist`])}%`);
  const others = differences.filter((d) => !lostCaps.some((type) => d.reason.startsWith(`${type} Resistance `)));
  // With something in the way the changes do not matter to the player.
  const reasons = isBlocked ? blockers : [...blockers, ...caps, ...others.map((d) => d.reason)];

  return {
    slot: slot.slot,
    replaces: slot.replaces,
    verdict,
    keepUntilLevel: isKept ? level.needs : null,
    ...numbers,
    reasons: (reasons.length ? reasons : ["Tidak ada angka yang berubah"]).slice(0, MAX_REASONS),
    changes: differences.flatMap((d) => d.short ?? []).slice(0, MAX_REASONS),
    remarks: isBlocked ? [] : [context.explained?.slot === slot.slot ? findCause(slot, context.explained.lines, context.focus) : null, warnMana(slot)].filter((text) => text !== null),
    notes,
    lostOnScore,
  };
}

/** The value of a flask is the average change of what it gives back, how fast, and how often. */
function judgeFlask({ kind, level, now, then }: FlaskResult, context: Context): SlotVerdict {
  const parts: [string, number | undefined, number][] = [
    [`${kind} yang dipulihkan`, now?.amount, then.amount], ["Pulih di detik pertama", now?.fast, then.fast], ["Bisa dipakai saat penuh", now?.uses, then.uses],
  ];
  const score = now ? round1(parts.reduce((sum, [, before, after]) => sum + change(before!, after), 0) / parts.length) : 100;
  return { ...special(`${kind} Flask`, now?.name ?? null, score, byScore(score), level, context, {
    reasons: now ? parts.filter(([, before, after]) => before !== after).map(([name, before, after]) => `${name} ${formatNumber(before!)} → ${formatNumber(after)}${name.startsWith("Bisa") ? " kali" : ""}`)
      : [`Belum ada ${kind} Flask yang terpasang`],
    notes: [...describeOthers(then.others), ...(now ? describeOthers(now.others, now.name) : [])],
  }), ...(now ? {} : { hasNoScore: true }) };
}

/** Charms are only alike when they have the same base: what the others do depends on the enemy. */
function judgeCharm({ level, limit, worn, then }: CharmResult, context: Context): SlotVerdict {
  const same = worn.find(({ base }) => base === then.base);
  const buff = `${then.base}: ${then.buff.join(", ")}`;
  if (same) {
    const score = round1((change(same.duration, then.duration) + change(same.uses, then.uses)) / 2);
    return special("Charm", same.name, score, byScore(score), level, context, {
      reasons: [
        ...(same.duration !== then.duration ? [`Lama efeknya ${same.duration} → ${then.duration} detik`.replaceAll(".", ",")] : []),
        ...(same.uses !== then.uses ? [`Bisa dipakai saat penuh ${same.uses} → ${then.uses} kali`] : []),
      ],
      notes: [buff, ...describeOthers(then.others), ...describeOthers(same.others, same.name)],
    });
  }
  const hasRoom = worn.length < limit;
  return { ...special("Charm", null, 0, hasRoom ? "PAKAI" : "TERGANTUNG", level, context, {
    reasons: [buff, hasRoom ? "Masih ada tempat charm yang kosong di belt-mu"
      : worn.length > 0 ? `Beda jenis dengan charm-mu: ${worn.map((charm) => `${charm.base} (${charm.buff.join(", ")})`).join("; ")}. Pilih menurut musuhmu`
      : "Belt-mu belum punya tempat charm"],
    notes: describeOthers(then.others),
  }), hasNoScore: true };
}

const describeOthers = (lines: string[], name?: string) => (lines.length ? [`Tidak masuk nilai${name ? ` di ${name}` : ""}: ${lines.join("; ")}`] : []);

function special(
  slot: string, replaces: string | null, score: number, verdict: Verdict, level: number, context: Context, { reasons, notes }: { reasons: string[]; notes: string[] },
): SlotVerdict {
  const isTooHigh = level > context.level;
  return {
    slot, replaces, score, notes, remarks: [], durability: 0, dpsChange: null, changes: reasons.slice(0, 1), lostOnScore: false, isOwnScale: true,
    verdict: isTooHigh && verdict !== "LEWATI" ? "SIMPAN" : verdict,
    keepUntilLevel: isTooHigh && verdict !== "LEWATI" ? level : null,
    reasons: [...(isTooHigh ? [`Hanya level yang kurang: butuh level ${level}, kamu level ${context.level}`] : []), ...(reasons.length ? reasons : ["Tidak ada angka yang berubah"])].slice(0, MAX_REASONS),
  };
}

/** By how much a resistance that was full is no longer, or 0. */
export function belowCap({ before, after, resistCaps }: Pick<SlotResult, "before" | "after" | "resistCaps">, type: Element): number {
  const [had, has] = [before[`${type}Resist`], after[`${type}Resist`]];
  return had >= resistCaps.before[type] && has < had ? Math.max(0, resistCaps.after[type] - has) : 0;
}

const byScore = (score: number): Verdict =>
  score >= thresholds.use ? "PAKAI" : score < thresholds.skip ? "LEWATI" : "TERGANTUNG";

/** The changes in percent, rounded like the player sees them, so that a limit never seems to be ignored. */
export function weigh(slot: Numbers, focus: Focus): { score: number; durability: number; dpsChange: number | null } {
  const hits = HITS.map((type) => hitChange(slot, type));
  const durability = hits.reduce((sum, change) => sum + change, 0) / hits.length;
  const { before, after } = slot.dps;
  // Without a number before and after there is nothing to compare.
  const dps = !before.value && !after.value ? null : change(before.value ?? 0, after.value ?? 0);
  const weight = dps === null ? 1 : thresholds.durabilityWeight[focus];
  return {
    score: round1(weight * durability + (1 - weight) * (dps ?? 0)),
    durability: round1(durability),
    dpsChange: dps === null ? null : round1(dps),
  };
}

const hitChange = (slot: Numbers, type: (typeof HITS)[number]) =>
  change(slot.before[`${type}MaximumHitTaken`], slot.after[`${type}MaximumHitTaken`]);

/** In percent. From nothing to something, and from finite to infinite, counts as doubled. */
function change(before: number, after: number): number {
  if (before === after) return 0;
  if (before === 0 || after >= INFINITE) return 100;
  if (before >= INFINITE) return -100;
  return (after / before - 1) * 100;
}

/** The build before and after a change. */
type Numbers = Pick<SlotResult, "before" | "after" | "dps">;

type Difference = {
  /** To put the most important first: points of resistance, or percent. */
  size: number;
  reason: string;
  short: string | null;
};

export function listDifferences(
  slot: Numbers, { durability, dpsChange }: { durability: number; dpsChange: number | null }, skillName: string | null,
): Difference[] {
  const differences: Difference[] = [];
  const add = (size: number, reason: string, short: string | null) => {
    if (size !== 0) differences.push({ size: Math.abs(size), reason, short });
  };

  for (const type of RESISTS) {
    const [before, after] = [slot.before[`${type}Resist`], slot.after[`${type}Resist`]];
    add(after - before, `${type} Resistance ${resist(before)}% → ${resist(after)}%`, `${type} ${signed(after - before)}%`);
  }

  const largest = HITS.toSorted((a, b) => Math.abs(hitChange(slot, b)) - Math.abs(hitChange(slot, a)))[0];
  const hit = (stats: Stats) => formatNumber(stats[`${largest}MaximumHitTaken`]);
  add(durability, `Ketahanan rata-rata ${percent(durability)} (max hit ${largest.toLowerCase()} ${hit(slot.before)} → ${hit(slot.after)})`, null);

  if (dpsChange !== null) {
    const { before, after } = slot.dps;
    const label = before.kind === "full" ? "Full DPS" : skillName ? `DPS ${skillName}` : "DPS";
    const numbers = `${formatNumber(before.value ?? 0)} → ${formatNumber(after.value ?? 0)}`;
    add(dpsChange, Math.abs(dpsChange) < ALMOST_SAME ? `${label} hampir sama, ${numbers}` : `${label} ${numbers} (${percent(dpsChange)})`,
      `DPS ${percent(dpsChange)}`);
  }

  for (const [stat, label] of [["Life", "Life"], ["EnergyShield", "Energy Shield"]] as const) {
    const [before, after] = [slot.before[stat], slot.after[stat]];
    add(change(before, after), `${label} ${formatNumber(before)} → ${formatNumber(after)}`, `${label} ${signed(after - before)}`);
  }
  return differences.sort((a, b) => b.size - a.size);
}

const resist = (value: number) => (value < 0 ? signed(value) : String(value));

function describeUnmet({ what, needs, has, item }: Unmet, newItem: string): string {
  const attribute = ATTRIBUTES[what as keyof typeof ATTRIBUTES];
  return item === newItem
    ? `Butuh ${needs} ${attribute}, kamu punya ${has}`
    : `${item} jadi tidak bisa dipakai: butuh ${needs} ${attribute}, tinggal ${has}`;
}

function describeAdded({ quality, runes }: { quality: number | null; runes: string[] }): string {
  return new Intl.ListFormat("id-ID").format([...(quality === null ? [] : [`quality ${quality}%`]), ...runes]);
}

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
