// Finds places for the names of the passives on the card, so that they can be read.

export type Point = { x: number; y: number };
export type Box = Point & { width: number; height: number };

const HEIGHT = 32;
/** Between a name and what it may not touch. */
const GAP = 8;
/** How far the middle of a name can be from its passive, up and down. The one in the middle is next to it. */
const RISES = [-84, -56, -32, 0, 34, 62, 90];
const SHIFTS = [-1, -0.85, -0.65, -0.5, -0.35, -0.15, 0];
/** What crossing the drawing costs, in pixels that a name could be further away instead. A name that crosses it more than this is left out. */
const [CROSSING, MOST] = [60, 260];

const touches = (a: Box, b: Box, gap: number): boolean => a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;

/** names: the passive and how wide its name is, the most important one first. ink: points of what is drawn. taken: what is written already.
 * Gives null for a name that fits nowhere. */
export function placeLabels(names: (Point & { width: number })[], ink: Point[], inside: Box, taken: Box[]): (Box | null)[] {
  const used = [...taken];
  return names.map(({ x, y, width }) => {
    let best: { box: Box; cost: number } | null = null;
    for (const rise of RISES) for (const shift of SHIFTS) {
      // Next to the passive, not over it.
      const beside = rise === 0 ? (shift < -0.5 ? -22 : 22) : 0;
      if (rise === 0 && shift !== -1 && shift !== 0) continue;
      const box = { x: x + shift * width + beside, y: y + rise - HEIGHT / 2, width, height: HEIGHT };
      const isInside = box.x >= inside.x && box.x + width <= inside.x + inside.width && box.y >= inside.y && box.y + HEIGHT <= inside.y + inside.height;
      if (!isInside || used.some((one) => touches(box, one, GAP))) continue;
      const crossed = ink.filter((point) => touches(box, { ...point, width: 0, height: 0 }, 2)).length;
      const cost = Math.hypot(box.x + width / 2 - x, rise) + crossed * CROSSING;
      if (cost < (best?.cost ?? MOST)) best = { box, cost };
    }
    if (best) used.push(best.box);
    return best?.box ?? null;
  });
}
