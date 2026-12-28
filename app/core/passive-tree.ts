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

/** Every passive that takes at most so many points from those that are taken. avoid: what the way may not go through. */
export function reach({ nodes, links, start, ascendancyStart }: Graph, taken: Iterable<number>, most: number, avoid: (node: TreeNode) => boolean = () => false): Map<number, Way> {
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
    edge = next;
  }
  return ways;
}

/** null: the character has it already, or cannot get there. */
export const pathTo = (graph: Graph, taken: Iterable<number>, id: number): number[] | null => reach(graph, taken, Infinity).get(id)?.path ?? null;
