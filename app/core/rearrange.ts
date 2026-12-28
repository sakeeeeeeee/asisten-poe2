// Looks for a better place for the passive points that the character has. PoB measures what every passive does by itself,
// thousands of trees are put together from that, and PoB calculates the best of them. The winner is where the next round starts.
import { type Graph, makeGraph, reach } from "./passive-tree.ts";
import thresholds from "./thresholds.json" with { type: "json" };
import type { Direction, LevelUpNumbers, LevelUpTrial, PassiveTree, PlanNumbers, Rearrangement, Stats, TreeNode } from "./types.ts";
import { HITS } from "./verdict.ts";

const { weights } = thresholds.plan;
const LIMITS = thresholds.rearrange;

type Result = LevelUpNumbers | { error: string };
type Asking<R> = Generator<LevelUpTrial[], R, Result[]>;

/** How much more or less, as logarithms, so that they add up. hits: the mean of the biggest hits. low: the one that lost the most. */
type Change = { damage: number; ehp: number; hits: number; each: number[] };
type Found = { own: Set<number>; value: number; change: Change; end: PlanNumbers };
export type Search = {
  tried: number; part: number; start: PlanNumbers | null; trying: number[];
  /** The best for every number of points that move. */
  best: Map<number, Found>;
};
export const newSearch = (): Search => ({ tried: 0, part: 0, start: null, trying: [], best: new Map() });

const growth = (from: number, to: number) => (from > 0 && to > 0 ? Math.log(to / from) : 0);
const NOTHING: Change = { damage: 0, ehp: 0, hits: 0, each: HITS.map(() => 0) };
const plus = (a: Change, b: Change, times = 1): Change =>
  ({ damage: a.damage + times * b.damage, ehp: a.ehp + times * b.ehp, hits: a.hits + times * b.hits, each: a.each.map((one, i) => one + times * b.each[i]) });

type Numbers = { dps: number | null; stats: Stats; ehp: number };
function changeOf(from: Numbers, to: Numbers): Change {
  const each = HITS.map((type) => growth(from.stats[`${type}MaximumHitTaken`], to.stats[`${type}MaximumHitTaken`]));
  // A skill that stops working is as bad as it can get.
  const damage = from.dps && !to.dps ? -10 : growth(from.dps ?? 0, to.dps ?? 0);
  return { damage, ehp: growth(from.ehp, to.ehp), hits: each.reduce((sum, one) => sum + one, 0) / each.length, each };
}

/** How much worse it is than what is allowed. Damage and survival may hardly get less, and no kind of hit much less. */
const lossOf = ({ damage, ehp, hits, each }: Change) =>
  [damage, ehp, hits].reduce((sum, one) => sum + Math.max(0, -LIMITS.loss - one), 0) + each.reduce((sum, one) => sum + Math.max(0, -LIMITS.hitLoss - one), 0);

/** What the player goes for, and a little for the rest, to choose between two that are as good. */
function gainOf({ damage, ehp, hits }: Change, weight: number): number {
  const survival = (ehp + hits) / 2;
  return weight * damage + (1 - weight) * survival + 0.03 * (damage + survival);
}

/** What the player has to have for gear and gems. */
const isNeeded = ({ isAttribute, stats }: TreeNode) => isAttribute === true || /Strength|Dexterity|Intelligence|Attributes|Spirit/.test(stats.join("\n"));

/** Everything about the tree that stays the same during the search. */
class Ground {
  readonly graph: Graph;
  /** The points that can move, and those that stay where they are. */
  readonly had = new Set<number>();
  readonly fixed = new Set<number>();
  /** Connected by a jewel, and not by the tree. */
  readonly loose = new Set<number>();
  readonly #roots: number[];

  constructor(tree: PassiveTree) {
    this.graph = makeGraph(tree);
    this.#roots = [tree.start, ...(tree.ascendancyStart === null ? [] : [tree.ascendancyStart])];
    const all = new Set(tree.taken.map(({ id }) => id).filter((id) => this.graph.nodes.has(id)));
    const reached = this.#reached(all);
    for (const { id, set } of tree.taken) {
      const node = this.graph.nodes.get(id);
      if (!node) continue;
      if (!reached.has(id)) this.loose.add(id);
      if (reached.has(id) && set === 0 && this.isFree(node)) this.had.add(id);
      else this.fixed.add(id);
    }
  }

  /** A keystone changes how the character is played, and a socket holds a jewel. */
  isFree({ kind, ascendancy, isClosed }: TreeNode): boolean {
    return (kind === "Normal" || kind === "Notable") && ascendancy === undefined && !isClosed;
  }

  #reached(own: { has(id: number): boolean }, without?: number): Set<number> {
    const seen = new Set(this.#roots);
    for (const id of seen) for (const other of this.graph.links.get(id) ?? []) if (other !== without && own.has(other)) seen.add(other);
    return seen;
  }

  /** What falls off when `without` goes, or what does not hang together. The points that stay count too. */
  fallen(own: ReadonlySet<number>, without?: number): number[] {
    const { fixed, loose } = this;
    const seen = this.#reached({ has: (id) => own.has(id) || (fixed.has(id) && !loose.has(id)) }, without);
    const fallen = [];
    for (const id of own) if (!seen.has(id)) fallen.push(id);
    for (const id of fixed) if (!seen.has(id) && !loose.has(id)) fallen.push(id);
    return fallen;
  }

  /** The shortest way from what is taken to this passive, with it at the end. null: too far. */
  wayTo(own: ReadonlySet<number>, target: number, most: number): number[] | null {
    const isBase = (id: number) => own.has(id) || (this.fixed.has(id) && !this.loose.has(id) && this.graph.nodes.get(id)!.ascendancy === undefined) || id === this.#roots[0];
    const next = new Map<number, number | null>([[target, null]]);
    let edge = [target];
    for (let length = 1; length <= most && edge.length > 0; length++) {
      const further: number[] = [];
      for (const id of edge) for (const other of this.graph.links.get(id)!) {
        if (next.has(other)) continue;
        if (isBase(other)) {
          const way = [];
          for (let at: number | null = id; at !== null; at = next.get(at)!) way.push(at);
          return way;
        }
        next.set(other, id);
        if (this.isFree(this.graph.nodes.get(other)!) && !this.fixed.has(other)) further.push(other);
      }
      edge = further;
    }
    return null;
  }

  /** Free passives next to what is taken. */
  around(own: ReadonlySet<number>): number[] {
    const found = new Set<number>();
    for (const id of [...own, ...this.fixed, this.#roots[0]]) {
      if (this.loose.has(id) || this.graph.nodes.get(id)?.ascendancy !== undefined) continue;
      for (const other of this.graph.links.get(id) ?? []) if (!own.has(other) && !this.fixed.has(other) && this.isFree(this.graph.nodes.get(other)!)) found.add(other);
    }
    return [...found];
  }

  moved(own: ReadonlySet<number>): number {
    let moved = 0;
    for (const id of own) if (!this.had.has(id)) moved++;
    return moved;
  }

  trial(own: ReadonlySet<number>): LevelUpTrial {
    return { nodes: [...own].filter((id) => !this.had.has(id)), without: [...this.had].filter((id) => !own.has(id)) };
  }
}

/** The search itself: `search` tells at every moment how far it is. With one that is over it goes on from the best that was found.
 * Asks for nothing now and then, to let others go first. */
export function* searchTrees(tree: PassiveTree, wanted: Direction, search: Search, random: () => number = Math.random): Asking<void> {
  const ground = new Ground(tree);
  const { graph, had } = ground;
  let weight: number = weights[wanted];
  /** What is taken when a trial says that the character lacks something for its gear. */
  let price = 0;
  let start: Numbers | null = null;
  let base: { own: ReadonlySet<number>; change: Change } = [...search.best.values()].reduce<Found | null>((top, one) => (top && top.value >= one.value ? top : one), null) ?? { own: had, change: NOTHING };
  const isDull = (id: number) => graph.nodes.get(id)!.stats.length === 0 || graph.nodes.get(id)!.uncounted?.length === graph.nodes.get(id)!.stats.length;
  /** Passives that say the same do the same. */
  const keyOf = (id: number) => graph.nodes.get(id)!.stats.join("\n");
  /** What did nothing at first is not tried again. */
  const silent = new Set<string>();

  /** PoB calculates these trees. null: it cannot, or the character lacks something with it. */
  function* calculate(trees: ReadonlySet<number>[]): Asking<({ change: Change; end: PlanNumbers; isLacking: boolean } | null)[]> {
    const results = trees.length > 0 ? yield trees.map((own) => ground.trial(own)) : [];
    search.tried += trees.length;
    return results.map((result) => {
      if ("error" in result) return null;
      start ??= { dps: result.dps.before.value, stats: result.before, ehp: result.ehp.before };
      search.start ??= { dps: start.dps, ehp: start.ehp };
      const to = { dps: result.dps.after.value, stats: result.after, ehp: result.ehp.after };
      return { change: changeOf(start, to), end: { dps: to.dps, ehp: to.ehp }, isLacking: result.unmet.length > 0 };
    });
  }

  if (had.size > 0) for (let round = 0, stalls = 0; round < LIMITS.rounds && stalls < LIMITS.stalls; round++) {
    // ---- What every passive does by itself
    const own = [...base.own];
    const near = [...reach(graph, [...own, ...ground.fixed].filter((id) => !ground.loose.has(id)), LIMITS.reach, { avoid: (node) => !ground.isFree(node) }).keys()].filter((id) => !isDull(id));
    const kinds = new Map<string, number>();
    for (const id of near) if (!silent.has(keyOf(id)) && !kinds.has(keyOf(id))) kinds.set(keyOf(id), id);
    const measured = yield* calculate([...own.map((id) => without(base.own, id)), ...[...kinds.values()].map((id) => new Set([...base.own, id]))]);
    if (start && (start as Numbers).dps === null) weight = weights.tahan;
    const losses = new Map(own.map((id, i) => [id, measured[i] ? plus(measured[i].change, base.change, -1) : NOTHING]));
    const gains = new Map<string, Change>();
    [...kinds].forEach(([key], i) => {
      const result = measured[own.length + i];
      const gain = result ? plus(result.change, base.change, -1) : NOTHING;
      if (Math.abs(gain.damage) + Math.abs(gain.ehp) + gain.each.reduce((sum, one) => sum + Math.abs(one), 0) < 1e-6) silent.add(key);
      else gains.set(key, gain);
    });
    search.part = (round + 0.5) / LIMITS.rounds;

    // ---- Trees put together from that
    /** What it does to have this passive, compared to not having it. */
    const worth = (id: number): Change => {
      const loss = losses.get(id);
      return loss ? { damage: -loss.damage, ehp: -loss.ehp, hits: -loss.hits, each: loss.each.map((one) => -one) } : (gains.get(keyOf(id)) ?? NOTHING);
    };
    const values = new Map<number, number>();
    const valueOf = (id: number) => {
      let value = values.get(id);
      if (value === undefined) values.set(id, (value = gainOf(worth(id), weight) + (isNeeded(graph.nodes.get(id)!) && had.has(id) ? price : 0)));
      return value;
    };
    const goals = near.filter((id) => !base.own.has(id) && valueOf(id) > 1e-6).concat(own.filter((id) => valueOf(id) > 1e-6));
    const guess = (trial: ReadonlySet<number>): { change: Change; value: number } => {
      let change = base.change, needed = 0;
      for (const id of trial) if (!base.own.has(id)) change = plus(change, worth(id));
      for (const id of base.own) if (!trial.has(id)) change = plus(change, worth(id), -1);
      for (const id of had) if (!trial.has(id) && isNeeded(graph.nodes.get(id)!)) needed++;
      return { change, value: gainOf(change, weight) - 20 * lossOf(change) - price * needed };
    };
    const known = new Set<string>();
    const proposals: { own: ReadonlySet<number>; value: number }[] = [];
    const caps = LIMITS.caps.filter((cap, i) => i === 0 || LIMITS.caps[i - 1] < had.size);
    for (const cap of goals.length > 0 ? caps : []) {
      let now: ReadonlySet<number> = ground.moved(base.own) <= cap ? base.own : had;
      let value = guess(now).value;
      let kept: typeof proposals = [];
      for (let move = 0; move < LIMITS.moves; move++) {
        if (move % 40 === 39) yield [];
        const next = rebuild(now, goals, valueOf, cap);
        if (!next) continue;
        const { value: other } = guess(next);
        const heat = 0.04 * (1 - move / LIMITS.moves) ** 2 + 1e-5;
        if (other < value && random() >= Math.exp((other - value) / heat)) continue;
        [now, value] = [next, other];
        if (kept.length === LIMITS.kept && other <= kept.at(-1)!.value) continue;
        const key = [...next].sort((a, b) => a - b).join();
        if (known.has(key)) continue;
        known.add(key);
        kept = [...kept, { own: next, value: other }].sort((a, b) => b.value - a.value).slice(0, LIMITS.kept);
      }
      proposals.push(...kept);
    }

    // ---- What PoB says about the best of them
    const results = yield* calculate(proposals.map(({ own }) => own));
    let isBetter = false;
    let bestBase = { value: gainOf(base.change, weight) - 20 * lossOf(base.change), own: base.own, change: base.change };
    results.forEach((result, i) => {
      if (!result) return;
      const { own: trial } = proposals[i];
      const value = gainOf(result.change, weight);
      if (result.isLacking) {
        if (value > bestBase.value) price += 0.01;
        return;
      }
      if (lossOf(result.change) > 0) return;
      const moved = ground.moved(trial);
      const best = search.best.get(moved);
      if (moved > 0 && value > (best?.value ?? 0) + 1e-6) {
        search.best.set(moved, { own: new Set(trial), value, change: result.change, end: result.end });
        isBetter ||= value > (best?.value ?? 0) + 0.0005;
      }
      if (value > bestBase.value + 1e-6) bestBase = { value, own: trial, change: result.change };
    });
    const shown = proposals.toSorted((a, b) => b.value - a.value)[0]?.own;
    if (shown) search.trying = [...shown].filter((id) => !had.has(id));
    base = bestBase;
    stalls = isBetter ? 0 : stalls + 1;
    search.part = (round + 1) / LIMITS.rounds;
  }
  search.part = 1;

  /** Another tree with as many points: a way to something good, and what is worth the least goes for it. null: that did not work out. */
  function rebuild(now: ReadonlySet<number>, goals: number[], valueOf: (id: number) => number, cap: number): Set<number> | null {
    // The better one of two, so that good ones come up more often.
    const [one, two] = [goals[Math.floor(random() * goals.length)], goals[Math.floor(random() * goals.length)]];
    const goal = now.has(two) || (!now.has(one) && valueOf(one) > valueOf(two)) ? one : two;
    if (now.has(goal)) return null;
    const way = ground.wayTo(now, goal, Math.min(LIMITS.reach, cap, had.size));
    if (!way) return null;
    const next = new Set([...now, ...way]);
    const isNew = new Set(way);
    for (let tries = 0; next.size > had.size; tries++) {
      if (tries > 30) return null;
      const members = [...next];
      let worst: { fallen: number[]; density: number } | null = null;
      for (let i = 0; i < 8; i++) {
        const id = members[Math.floor(random() * members.length)];
        if (isNew.has(id)) continue;
        const fallen = ground.fallen(next, id);
        if (fallen.length > next.size - had.size + 3 || fallen.some((other) => isNew.has(other) || ground.fixed.has(other))) continue;
        const density = fallen.reduce((sum, other) => sum + valueOf(other), 0) / fallen.length + 0.01 * random();
        if (!worst || density < worst.density) worst = { fallen, density };
      }
      for (const id of worst?.fallen ?? []) next.delete(id);
    }
    while (next.size < had.size) {
      const free = ground.around(next);
      if (free.length === 0) return null;
      let best = free[Math.floor(random() * free.length)];
      for (const id of free) if (valueOf(id) > valueOf(best) + 0.002 * random()) best = id;
      next.add(best);
    }
    if (ground.moved(next) > cap) return null;
    // In the game all are given back before the first is taken, so what stays has to hang together by itself.
    const stays = new Set([...next].filter((id) => had.has(id)));
    return ground.fallen(stays).length === 0 ? next : null;
  }
}

function without(own: ReadonlySet<number>, id: number): Set<number> {
  const rest = new Set(own);
  rest.delete(id);
  return rest;
}

/** The best, and those that give most of it for fewer points. The fewest points first. */
export function pickOptions(tree: PassiveTree, { best }: Search): Rearrangement[] {
  const ground = new Ground(tree);
  const found = [...best].sort(([a], [b]) => a - b).map(([, one]) => one);
  const top = Math.max(0, ...found.map(({ value }) => value));
  if (top < LIMITS.worthIt) return [];
  const chosen = LIMITS.shares.map((share) => found.find(({ value }) => value >= share * top)!);
  return [...new Set(chosen)].map(({ own, end }) => ({ ...inOrder(ground, own), end }));
}

/** One after the other, so that nothing is ever cut off, and what belongs together stays together. */
function inOrder(ground: Ground, own: ReadonlySet<number>): Pick<Rearrangement, "drop" | "take"> {
  const isNext = (a: number | undefined, b: number) => a !== undefined && ground.graph.links.get(a)!.includes(b);
  const sortOut = (all: Iterable<number>, canGo: (id: number) => boolean, go: (id: number) => void): number[] => {
    const [left, done] = [new Set(all), [] as number[]];
    while (left.size > 0) {
      const possible = [...left].filter(canGo);
      if (possible.length === 0) throw new Error("these passives do not hang together");
      const id = possible.find((one) => isNext(done.at(-1), one)) ?? possible[0];
      left.delete(id);
      done.push(id);
      go(id);
    }
    return done;
  };
  const now = new Set(ground.had);
  const drop = sortOut([...ground.had].filter((id) => !own.has(id)), (id) => ground.fallen(without(now, id)).length === 0, (id) => now.delete(id));
  const take = sortOut([...own].filter((id) => !ground.had.has(id)), (id) => ground.fallen(new Set([...now, id])).length === 0, (id) => now.add(id));
  return { drop, take };
}
