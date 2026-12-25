import { readFileSync } from "node:fs";

/** The example build. Made by scripts/make-fixture.lua; do not edit by hand. */
export const reference = readFileSync(new URL("reference.xml", import.meta.url), "utf8");

/** Multiplies one of the numbers that PoB saved in a build file. */
export function ubahPlayerStat(xml: string, stat: string, factor: number): string {
  return gantiPlayerStat(xml, stat, (saved) => String(Number(saved) * factor));
}

export function gantiPlayerStat(xml: string, stat: string, change: (saved: string) => string): string {
  const pattern = new RegExp(`(<PlayerStat stat="${stat}" value=")([^"]*)"`);
  if (!pattern.test(xml)) throw new Error(`no PlayerStat ${stat} in this build`);
  return xml.replace(pattern, (_, start, saved) => `${start}${change(saved)}"`);
}
