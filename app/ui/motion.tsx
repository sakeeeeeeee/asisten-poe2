// Everything that moves. Only when something has changed, by the clock, and never for a player who has turned movement off in Windows.
import { useLayoutEffect, useRef } from "preact/hooks";
import { formatNumber } from "../core/numbers.ts";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
export const isCalm = (): boolean => reduced.matches;
/** Calls this when the player changes that. Returns what ends it. */
export function watchCalm(call: () => void): () => void {
  reduced.addEventListener("change", call);
  return () => reduced.removeEventListener("change", call);
}

export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Resolves when it is over, also when something else took its place. */
export function play(element: Element, frames: Keyframe[], ms: number, more: KeyframeAnimationOptions = {}): Promise<void> {
  if (isCalm()) return Promise.resolve();
  return element.animate(frames, { duration: ms, easing: "cubic-bezier(.2,.75,.25,1)", fill: "backwards", ...more }).finished.then(() => {}, () => {});
}

/** Like loot that falls on the ground. */
export const fall = (element: Element, delay = 0) => play(element, [
  { transform: "translateY(-70px)", opacity: 0, easing: "cubic-bezier(.5,0,.9,.6)" }, { transform: "none", opacity: 1, offset: 0.58 },
  { transform: "scale(1.04, .9)", offset: 0.72 }, { transform: "none" },
], 300, { delay });

/** PoB writes "endless" as a number of 308 digits. */
const canRoll = (value: number) => Math.abs(value) < 1e12;
const ROLL = 480;

type RollingProps = { value: number; format?: (value: number) => string };

/** A number that rolls to its new value, so that the eye sees that it changed. */
export function Rolling({ value, format = formatNumber }: RollingProps) {
  const span = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  useLayoutEffect(() => {
    const start = shown.current;
    shown.current = value;
    if (start === value || isCalm() || !canRoll(start) || !canRoll(value)) return;
    // Preact keeps this piece of text as its own, so it is changed and not replaced.
    const text = span.current!.firstChild as Text;
    const begin = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, now - begin) / ROLL);
      const at = t < 1 ? Math.round(start + (value - start) * (1 - (1 - t) ** 3)) : value;
      shown.current = at;
      text.data = format(at);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    text.data = format(start);
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span ref={span}>{format(value)}</span>;
}
