// How light runs through the passive tree: away from where the class starts, along everything that is taken.
import type { Curve } from "./draw.ts";

/** One connection. from: how far its near end is from the start, along the tree. isForward: it is nearest at `p`. */
export type Strand = { curve: Curve; isForward: boolean; from: number; length: number };

const lengthOf = ({ p, q, r, from, to }: Curve) => (r ? r * Math.abs(to - from) : Math.hypot(q.x - p.x, q.y - p.y));

/** Everything between these passives that can be reached from `starts`. */
export function makeFlow(curves: Curve[], starts: Iterable<number>, own: ReadonlySet<number>): Strand[] {
  const isIn = (id: number) => own.has(id) || roots.has(id);
  const roots = new Set(starts);
  const inside = curves.filter(({ p, q }) => isIn(p.id) && isIn(q.id));
  const at = new Map<number, Curve[]>();
  for (const curve of inside) for (const { id } of [curve.p, curve.q]) at.set(id, [...(at.get(id) ?? []), curve]);
  const distance = new Map([...roots].map((id) => [id, 0]));
  const waiting = new Set(roots);
  while (waiting.size > 0) {
    let next = -1;
    for (const id of waiting) if (next < 0 || distance.get(id)! < distance.get(next)!) next = id;
    waiting.delete(next);
    for (const curve of at.get(next) ?? []) {
      const other = curve.p.id === next ? curve.q.id : curve.p.id;
      const far = distance.get(next)! + lengthOf(curve);
      if (far >= (distance.get(other) ?? Infinity)) continue;
      distance.set(other, far);
      waiting.add(other);
    }
  }
  return inside.filter(({ p }) => distance.has(p.id)).map((curve) => {
    const [p, q] = [distance.get(curve.p.id)!, distance.get(curve.q.id)!];
    return { curve, isForward: p <= q, from: Math.min(p, q), length: lengthOf(curve) };
  });
}

/** The place on this connection that is so far from its near end. */
export function pointOn({ curve: { p, q, cx, cy, r, from, to }, isForward, length }: Strand, distance: number): [number, number] {
  const part = length === 0 ? 0 : distance / length;
  const along = isForward ? part : 1 - part;
  if (!r) return [p.x + (q.x - p.x) * along, p.y + (q.y - p.y) * along];
  const angle = from + (to - from) * along;
  return [cx! + Math.cos(angle) * r, cy! + Math.sin(angle) * r];
}

/** Where on this connection the lights are that left the start one after the other, `gap` apart, when the first has come so far. */
export function lightsOn({ from, length }: Strand, travelled: number, gap: number): number[] {
  const lights: number[] = [];
  const first = (((travelled - from) % gap) + gap) % gap;
  for (let at = first; at < length; at += gap) lights.push(at);
  return lights;
}
