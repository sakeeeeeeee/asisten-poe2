// Where the player looks in the passive tree: the place in the middle, and how many pixels one unit of the tree is.
import type { TreeNode } from "../../core/types.ts";

export type Camera = { x: number; y: number; zoom: number };
export type Size = { width: number; height: number };
export type Box = { left: number; top: number; right: number; bottom: number };

const CLOSEST = 0.6;
/** For a few passives, so that what is around them stays in sight. */
const CLOSE = 0.3;

/** How large each kind is drawn, in units of the tree. */
export const SIZES: Record<TreeNode["kind"], number> = { Normal: 30, Notable: 52, Socket: 56, Keystone: 78, ClassStart: 0, AscendClassStart: 40 };

export const toScreen = ({ x, y, zoom }: Camera, { width, height }: Size, treeX: number, treeY: number): [number, number] =>
  [(treeX - x) * zoom + width / 2, (treeY - y) * zoom + height / 2];

export const toTree = ({ x, y, zoom }: Camera, { width, height }: Size, left: number, top: number): [number, number] =>
  [(left - width / 2) / zoom + x, (top - height / 2) / zoom + y];

/** What is under the cursor stays there. */
export function zoomAt(camera: Camera, size: Size, left: number, top: number, factor: number): Camera {
  const [x, y] = toTree(camera, size, left, top);
  const zoom = camera.zoom * factor;
  return { x: x - (left - size.width / 2) / zoom, y: y - (top - size.height / 2) / zoom, zoom };
}

/** What stays free around it, in pixels: for example for the buttons. */
export type Margins = { side: number; top: number; bottom: number };
const even = (margin: number): Margins => ({ side: margin, top: margin, bottom: margin });

const fill = (box: Box, { width, height }: Size, { side, top, bottom }: Margins) =>
  Math.min(Math.max(1, width - 2 * side) / Math.max(1, box.right - box.left), Math.max(1, height - top - bottom) / Math.max(1, box.bottom - box.top));

/** Shows all of the box. */
export function fit(box: Box, size: Size, margin: number | Margins): Camera {
  const margins = typeof margin === "number" ? even(margin) : margin;
  const zoom = Math.min(CLOSE, fill(box, size, margins));
  return { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 + (margins.bottom - margins.top) / 2 / zoom, zoom };
}

const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Never further away than the whole tree, and never beside it. */
export function clampCamera({ x, y, zoom }: Camera, size: Size, box: Box): Camera {
  return { x: within(x, box.left, box.right), y: within(y, box.top, box.bottom), zoom: within(zoom, fill(box, size, even(20)), CLOSEST) };
}

type Place = Pick<TreeNode, "id" | "x" | "y" | "kind">;

/** The passive at this place of the tree, with some room around the small ones. */
export function nearest<T extends Place>(nodes: Iterable<T>, x: number, y: number, zoom: number): T | null {
  let best: { node: T; distance: number } | null = null;
  for (const node of nodes) {
    if (node.kind === "ClassStart") continue;
    const distance = Math.hypot(node.x - x, node.y - y);
    if (distance <= Math.max(SIZES[node.kind] * 1.3, 11 / zoom) && (!best || distance < best.distance)) best = { node, distance };
  }
  return best?.node ?? null;
}

export function boxOf(places: Iterable<{ x: number; y: number }>): Box | null {
  let box: Box | null = null;
  for (const { x, y } of places)
    box = box ? { left: Math.min(box.left, x), top: Math.min(box.top, y), right: Math.max(box.right, x), bottom: Math.max(box.bottom, y) } : { left: x, top: y, right: x, bottom: y };
  return box;
}
