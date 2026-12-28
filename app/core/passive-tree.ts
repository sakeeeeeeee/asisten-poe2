// Finds the way in the passive tree, like PoB does: the fewest points from what the character has.
import type { PassiveTree, TreeNode } from "./types.ts";

export type Graph = { nodes: Map<number, TreeNode>; links: Map<number, number[]>; start: number; ascendancyStart: number | null };
/** path: what has to be taken, in that order, with the passive itself last. */
export type Way = { points: number; path: number[] };

export function makeGraph({ nodes, start, ascendancyStart }: PassiveTree): Graph {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const links = new Map<number, number[]>(nodes.map(({ id }) => [id, []]));
  for (const { id, links: others } of nodes) for (const other of others) {
    if (!byId.has(other)) continue;
    links.get(id)!.push(other);
    links.get(other)!.push(id);
  }
  return { nodes: byId, links, start, ascendancyStart };
}

const isStart = ({ kind }: TreeNode) => kind === "ClassStart" || kind === "AscendClassStart";

/** Every passive that takes at most so many points from those that are taken. avoid: what the way may not go through.
 * prefer: between two ways of the same length, the one through these. */
export function reach(
  { nodes, links, start, ascendancyStart }: Graph, taken: Iterable<number>, most: number,
  { avoid = () => false, prefer }: { avoid?: (node: TreeNode) => boolean; prefer?: ReadonlySet<number> } = {},
): Map<number, Way> {
  const from = [...new Set([start, ...(ascendancyStart === null ? [] : [ascendancyStart]), ...taken])].filter((id) => nodes.has(id));
  const previous = new Map<number, number | null>(from.map((id) => [id, null]));
  const ways = new Map<number, Way>();
  let edge = from;
  for (let points = 1; points <= most && edge.length > 0; points++) {
    const next: number[] = [];
    for (const id of edge) {
      const node = nodes.get(id)!;
      for (const other of links.get(id)!) {
        const target = nodes.get(other)!;
        if (previous.has(other) || target.isClosed || isStart(target) || target.ascendancy !== node.ascendancy || avoid(target)) continue;
        previous.set(other, id);
        ways.set(other, { points, path: [...(ways.get(id)?.path ?? []), other] });
        next.push(other);
      }
    }
    edge = prefer ? next.sort((a, b) => Number(prefer.has(b)) - Number(prefer.has(a))) : next;
  }
  return ways;
}

/** null: the character has it already, or cannot get there. */
export const pathTo = (graph: Graph, taken: Iterable<number>, id: number, prefer?: ReadonlySet<number>): number[] | null =>
  reach(graph, taken, Infinity, { prefer }).get(id)?.path ?? null;

/** What goes when this one is given back: it, and what is only connected through it. */
export function dependents({ nodes, links, start, ascendancyStart }: Graph, taken: Iterable<number>, id: number): number[] {
  const own = new Set(taken);
  const safe = new Set([start, ...(ascendancyStart === null ? [] : [ascendancyStart])]);
  const queue = [...safe];
  for (const one of queue) {
    for (const other of links.get(one) ?? []) {
      if (other === id || !own.has(other) || safe.has(other) || nodes.get(other)!.ascendancy !== nodes.get(one)!.ascendancy) continue;
      safe.add(other);
      queue.push(other);
    }
  }
  return [id, ...[...own].filter((one) => one !== id && !safe.has(one))];
}
