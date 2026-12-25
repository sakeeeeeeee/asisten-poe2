// Writing numbers the Indonesian way. The screens use this too, so nothing here may need Node.
import { INFINITE } from "./types.ts";

const oneDecimal = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

/** Rounds to the one decimal that the player sees. */
export const round1 = (value: number): number => Math.round(value * 10) / 10 + 0;

/** A number with its sign, for example "+66" or "−7". */
export const signed = (value: number, format = formatNumber): string =>
  value === 0 ? format(0) : `${value > 0 ? "+" : "−"}${format(Math.abs(value))}`;

export const percent = (value: number): string => `${signed(round1(value), (n) => oneDecimal.format(n))}%`;

/** Small numbers keep one decimal, because without it 1.4 and 0.6 would look the same. */
export function formatNumber(value: number): string {
  if (value >= INFINITE) return "tak terbatas";
  return value > 0 && value < 10 && !Number.isInteger(value) ? oneDecimal.format(value) : whole.format(value);
}
