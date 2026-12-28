// What the numbers about the next act mean for the player.
import { round1 } from "./numbers.ts";
import thresholds from "./thresholds.json" with { type: "json" };
import { INFINITE, type Outlook } from "./types.ts";

/** deadly: one hit can kill. weaker: the character would survive clearly fewer hits than now. */
export type OutlookVerdict = { kind: "deadly" | "weaker" | "ready"; text: string };

export const nameAct = (act: number): string => (act === 7 ? "endgame" : `Act ${act}`);

const oneDecimal = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** How many hits, as the player reads it. */
export const formatHits = (hits: number): string => (hits >= INFINITE ? "tak terbatas" : oneDecimal.format(hits));

export function judgeOutlook({ next: act, stages }: Outlook, level: number): OutlookVerdict {
  const next = stages.at(-1)!;
  // Rounded like the player sees them, so that a limit never seems to be ignored.
  const [had, has] = [round1(stages[0].hits), round1(next.hits)];
  const there = `di awal ${nameAct(act)}`;
  const kind = has < 1 ? "deadly" : had > has * thresholds.outlook.weaker ? "weaker" : "ready";
  const sentences = {
    deadly: `Belum. D${there.slice(1)} satu pukulan boss biasa bisa langsung membunuhmu.`,
    weaker: `Belum setahan sekarang. Sekarang kamu bisa menahan ${formatHits(had)} pukulan boss biasa selevelmu, ${there} tinggal ${formatHits(has)}. Supaya sama, ketahananmu perlu sekitar ${oneDecimal.format(had / has)} kali lipat.`,
    ready: `Siap. D${there.slice(1)} kamu bisa menahan ${formatHits(has)} pukulan boss biasa, ${has > had ? "lebih banyak dari" : "hampir sama dengan"} sekarang.`,
  };
  const missing = next.level - level;
  const time = missing > 0 && kind !== "ready" ? ` Area pertamanya level ${next.level} dan kamu level ${level}, jadi masih ada ${missing} level untuk memperkuat karaktermu.` : "";
  return { kind, text: sentences[kind] + time };
}
