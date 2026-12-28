// Looks for a better place for the passive points that the character has. PoB measures what every passive does by itself,
// thousands of trees are put together from that, and PoB calculates the best of them. The winner is where the next round starts.
import { makeGraph } from "./passive-tree.ts";
import thresholds from "./thresholds.json" with { type: "json" };
import type { Direction, LevelUpNumbers, LevelUpTrial, PassiveTree, PlanNumbers, Rearrangement, Stats, TreeNode } from "./types.ts";
import { HITS } from "./verdict.ts";

const { weights } = thresholds.plan;
const LIMITS = thresholds.rearrange;

type Result = LevelUpNumbers | { error: string };
type Asking<R> = Generator<LevelUpTrial[], R, Result[]>;

/** How much more or less, as logarithms, so that they add up: damage, effective hit pool, the mean of the biggest hits, and each of those. */
type Change = Float64Array;
const [DAMAGE, EHP, MEAN, EACH] = [0, 1, 2, 3];
const SIZE = EACH + HITS.length;
const nothing = (): Change => new Float64Array(SIZE);
const minus = (a: Change, b: Change): Change => a.map((one, i) => one - b[i]);

type Found = { own: Set<number>; value: number; change: Change; end: PlanNumbers };
export type Search = {
  tried: number; part: number; start: PlanNumbers | null;
  /** The best for every number of points that move. */
  best: Map<number, Found>;
};
export const newSearch = (): Search => ({ tried: 0, part: 0, start: null, best: new Map() });

const growth = (from: number, to: number) => (from > 0 && to > 0 ? Math.log(to / from) : 0);
type Numbers = { dps: number | null; stats: Stats; ehp: number };
function changeOf(from: Numbers, to: Numbers): Change {
  const change = nothing();
  HITS.forEach((type, i) => (change[EACH + i] = growth(from.stats[`${type}MaximumHitTaken`], to.stats[`${type}MaximumHitTaken`])));
  // A skill that stops working is as bad as it can get.
  change[DAMAGE] = from.dps && !to.dps ? -10 : growth(from.dps ?? 0, to.dps ?? 0);
  change[EHP] = growth(from.ehp, to.ehp);
  change[MEAN] = change.subarray(EACH).reduce((sum, one) => sum + one, 0) / HITS.length;
  return change;
}

/** How much worse it is than what is allowed. Damage and survival may hardly get less, and no kind of hit much less. */
function lossOf(change: Change): number {
  let loss = 0;
  for (let i = 0; i < SIZE; i++) loss += Math.max(0, -(i < EACH ? LIMITS.loss : LIMITS.hitLoss) - change[i]);
  return loss;
}

/** What the player goes for, and a little for the rest, to choose between two that are as good. */
function gainOf(change: Change, weight: number): number {
  const survival = (change[EHP] + change[MEAN]) / 2;
  return weight * change[DAMAGE] + (1 - weight) * survival + 0.03 * (change[DAMAGE] + survival);
}

/** What the player has to have for gear and gems. */
const isNeeded = ({ isAttribute, stats }: TreeNode) => isAttribute === true || /Strength|Dexterity|Intelligence|Attributes|Spirit/.test(stats.join("\n"));

/** Passives that are taken, by their place in Ground: whether each one is, and which. */
type Own = { has: Uint8Array; list: number[] };

/** Everything about the tree that stays the same during the search. The passives have numbers from 0 here, because this is asked millions of times. */
class Ground {
  readonly nodes: TreeNode[] = [];
  readonly #index = new Map<number, number>();
  /** The points that can move, and those that stay where they are: 1 for each passive that is one. */
  readonly had: Own;
  readonly #stays: Uint8Array;
  readonly needed: Uint8Array;
  readonly #roots: number[];
  #staying = 0;
  /** The neighbours of passive i are at `#first[i]` to `#first[i + 1]`. */
  readonly #first: Int32Array;
  readonly #neighbours: Int32Array;
  readonly #seen: Int32Array;
  readonly #queue: Int32Array;
  readonly #before: Int32Array;
  #turn = 0;

  constructor(tree: PassiveTree) {
    const graph = makeGraph(tree);
    const roots = [tree.start, ...(tree.ascendancyStart === null ? [] : [tree.ascendancyStart])];
    const taken = new Map(tree.taken.filter(({ id }) => graph.nodes.has(id)).map(({ id, set }) => [id, set]));
    for (const [id, node] of graph.nodes) if (roots.includes(id) || taken.has(id) || isFree(node)) {
      this.#index.set(id, this.nodes.length);
      this.nodes.push(node);
    }
    const size = this.nodes.length;
    this.#roots = roots.map((id) => this.#index.get(id)!);
    const lists = this.nodes.map(({ id, ascendancy }) =>
      graph.links.get(id)!.filter((other) => this.#index.has(other) && graph.nodes.get(other)!.ascendancy === ascendancy).map((other) => this.#index.get(other)!));
    this.#first = new Int32Array(size + 1);
    lists.forEach((list, i) => (this.#first[i + 1] = this.#first[i] + list.length));
    this.#neighbours = Int32Array.from(lists.flat());
    [this.#seen, this.#queue, this.#before] = [new Int32Array(size), new Int32Array(size), new Int32Array(size)];
    this.needed = Uint8Array.from(this.nodes, (node) => Number(isNeeded(node)));

    this.#stays = new Uint8Array(size);
    this.had = { has: new Uint8Array(size), list: [] };
    const all = new Uint8Array(size);
    for (const id of taken.keys()) all[this.#index.get(id)!] = 1;
    this.#walk(all);
    for (const [id, set] of taken) {
      const i = this.#index.get(id)!;
      // Connected by a jewel, and not by the tree: it stays, and nothing has to hold it.
      if (this.#seen[i] !== this.#turn) continue;
      // A keystone changes how the character is played, and a socket holds a jewel.
      if (set === 0 && isFree(this.nodes[i])) {
        this.had.has[i] = 1;
        this.had.list.push(i);
      } else {
        this.#stays[i] = 1;
        this.#staying++;
      }
    }
    // Neither something to go to nor on the way.
    this.#loose = Uint8Array.from(this.nodes, ({ id }, i) => Number(taken.has(id) && !this.had.has[i] && !this.#stays[i]));
  }
  readonly #loose: Uint8Array;

  get size(): number {
    return this.had.list.length;
  }

  idsOf = (list: number[]): number[] => list.map((i) => this.nodes[i].id);
  from(ids: Iterable<number>): Own {
    const own: Own = { has: new Uint8Array(this.nodes.length), list: [] };
    for (const id of ids) {
      const i = this.#index.get(id)!;
      own.has[i] = 1;
      own.list.push(i);
    }
    return own;
  }

  /** Marks everything that can be reached through these and those that stay. Returns how many of the latter are not. */
  #walk(has: Uint8Array, without = -1): number {
    const [seen, queue, first, neighbours, stays] = [this.#seen, this.#queue, this.#first, this.#neighbours, this.#stays];
    const turn = ++this.#turn;
    let [head, tail, staying] = [0, 0, 0];
    for (const root of this.#roots) {
      seen[root] = turn;
      queue[tail++] = root;
    }
    while (head < tail) {
      const i = queue[head++];
      for (let k = first[i]; k < first[i + 1]; k++) {
        const other = neighbours[k];
        if (seen[other] === turn || other === without || !(has[other] || stays[other])) continue;
        seen[other] = turn;
        staying += stays[other];
        queue[tail++] = other;
      }
    }
    return this.#staying - staying;
  }

  /** What falls off when `without` goes, with it. null: something that has to stay would fall too. */
  fallen({ has, list }: Own, without: number): number[] | null {
    if (this.#walk(has, without) > 0) return null;
    const fallen: number[] = [];
    for (const i of list) if (this.#seen[i] !== this.#turn) fallen.push(i);
    return fallen;
  }
  isWhole(own: Own): boolean {
    return this.fallen(own, -1)?.length === 0;
  }

  /** The shortest way from what is taken to this passive, with it at the end. null: too far. */
  wayTo({ has }: Own, target: number, most: number): number[] | null {
    const [seen, queue, first, neighbours, stays, before] = [this.#seen, this.#queue, this.#first, this.#neighbours, this.#stays, this.#before];
    const turn = ++this.#turn;
    seen[target] = turn;
    before[target] = -1;
    queue[0] = target;
    let [head, tail] = [0, 1];
    for (let length = 1; length <= most && head < tail; length++) for (const end = tail; head < end; head++) {
      const i = queue[head];
      for (let k = first[i]; k < first[i + 1]; k++) {
        const other = neighbours[k];
        if (seen[other] === turn) continue;
        if (has[other] || stays[other] || other === this.#roots[0]) {
          const way = [];
          for (let at = i; at >= 0; at = before[at]) way.push(at);
          return way;
        }
        seen[other] = turn;
        before[other] = i;
        if (!this.#loose[other]) queue[tail++] = other;
      }
    }
    return null;
  }

  /** Calls `visit` for every free passive that takes at most so many points, with how many. The way back is in `pathOf` until the next question. */
  around({ has, list }: Own, most: number, visit: (i: number, points: number) => void): void {
    const [seen, queue, first, neighbours, before] = [this.#seen, this.#queue, this.#first, this.#neighbours, this.#before];
    const turn = ++this.#turn;
    let [head, tail] = [0, 0];
    const begin = (i: number) => {
      if (seen[i] === turn) return;
      seen[i] = turn;
      before[i] = -1;
      queue[tail++] = i;
    };
    begin(this.#roots[0]);
    for (const i of list) begin(i);
    for (let i = 0; i < this.nodes.length; i++) if (this.#stays[i]) begin(i);
    for (let points = 1; points <= most && head < tail; points++) for (const end = tail; head < end; head++) {
      const i = queue[head];
      for (let k = first[i]; k < first[i + 1]; k++) {
        const other = neighbours[k];
        if (seen[other] === turn || has[other] || this.#loose[other] || !isFree(this.nodes[other])) continue;
        seen[other] = turn;
        before[other] = i;
        queue[tail++] = other;
        visit(other, points);
      }
    }
  }
  /** From what is taken to this one. Only right after `around` has found it. */
  pathOf(i: number): number[] {
    const path = [];
    for (let at = i; this.#before[at] >= 0; at = this.#before[at]) path.push(at);
    return path.reverse();
  }

  /** What there is around this passive, from one to the next and the best first. */
  cluster(from: number, values: Float64Array, most: number): number[] {
    const [found, edge, known] = [[] as number[], new Set<number>(), new Set([from])];
    const open = (i: number) => {
      for (let k = this.#first[i]; k < this.#first[i + 1]; k++) {
        const other = this.#neighbours[k];
        if (known.has(other) || this.#stays[other] || this.#loose[other] || !isFree(this.nodes[other])) continue;
        known.add(other);
        edge.add(other);
      }
    };
    open(from);
    while (found.length < most && edge.size > 0) {
      let best = -1;
      for (const i of edge) if (best < 0 || values[i] > values[best]) best = i;
      edge.delete(best);
      found.push(best);
      open(best);
    }
    return found;
  }

  isNext(a: number, b: number): boolean {
    for (let k = this.#first[a]; k < this.#first[a + 1]; k++) if (this.#neighbours[k] === b) return true;
    return false;
  }

  moved({ list }: Own): number {
    let moved = 0;
    for (const i of list) moved += 1 - this.had.has[i];
    return moved;
  }

  /** In the game all are given back before the first is taken. So what stays has to hang together by itself. */
  isPossible(own: Own, cap: number): boolean {
    if (this.moved(own) > cap) return false;
    const list = own.list.filter((i) => this.had.has[i]);
    const has = new Uint8Array(this.nodes.length);
    for (const i of list) has[i] = 1;
    return this.isWhole({ has, list });
  }

  trial({ has, list }: Own): LevelUpTrial {
    return { nodes: this.idsOf(list.filter((i) => !this.had.has[i])), without: this.idsOf(this.had.list.filter((i) => !has[i])) };
  }
}

/** What can be taken and given back during the search. */
const isFree = ({ kind, ascendancy, isClosed }: TreeNode): boolean => (kind === "Normal" || kind === "Notable") && ascendancy === undefined && !isClosed;

const copy = ({ has, list }: Own): Own => ({ has: has.slice(), list: list.slice() });
const add = (own: Own, i: number): void => {
  if (own.has[i]) return;
  own.has[i] = 1;
  own.list.push(i);
};
function remove(own: Own, gone: number[]): void {
  for (const i of gone) own.has[i] = 0;
  own.list = own.list.filter((i) => own.has[i]);
}

type Proposal = { own: Own; value: number };
type Hill = Proposal & { change: Change };

/** Puts trees together from what every passive does by itself. Only a guess, but a good one, and thousands of times as fast as PoB. */
class Builder {
  readonly #ground: Ground;
  readonly #random: () => number;
  readonly #weight: number;
  /** What a point costs that gear or gems could need. */
  readonly #price: number;
  /** What each passive does: SIZE numbers for each, and all of it together as one. */
  readonly #worth: Float64Array;
  readonly #values: Float64Array;
  /** Those worth going to. */
  readonly #goals: number[];
  readonly #isGoal: Uint8Array;
  /** What the character would do without any of the points that can move. */
  readonly #rest: Change;
  readonly #behind = new Map<number, number[]>();
  readonly #sum = nothing();
  readonly #names: Float64Array;
  readonly #known = new Set<number>();

  constructor(ground: Ground, base: Hill, worth: Float64Array, goals: number[], weight: number, price: number, random: () => number) {
    [this.#ground, this.#random, this.#weight, this.#price, this.#worth] = [ground, random, weight, price, worth];
    this.#values = new Float64Array(ground.nodes.length);
    for (let i = 0; i < this.#values.length; i++) this.#values[i] = gainOf(worth.subarray(SIZE * i, SIZE * (i + 1)), weight) + (ground.had.has[i] && ground.needed[i] ? price : 0);
    this.#goals = goals.filter((i) => this.#values[i] > 1e-6);
    this.#isGoal = new Uint8Array(ground.nodes.length);
    for (const i of this.#goals) this.#isGoal[i] = 1;
    this.#rest = base.change.slice();
    for (const i of base.own.list) for (let k = 0; k < SIZE; k++) this.#rest[k] -= worth[SIZE * i + k];
    this.#names = Float64Array.from(ground.nodes, () => Math.floor(random() * 2 ** 44));
  }

  get hasGoals(): boolean {
    return this.#goals.length > 0;
  }

  guess({ has, list }: Own): number {
    const [sum, worth] = [this.#sum, this.#worth];
    sum.set(this.#rest);
    for (const i of list) for (let k = 0; k < SIZE; k++) sum[k] += worth[SIZE * i + k];
    let needed = 0;
    if (this.#price > 0) for (const i of this.#ground.had.list) if (!has[i]) needed += this.#ground.needed[i];
    return gainOf(sum, this.#weight) - 20 * lossOf(sum) - this.#price * needed;
  }

  /** Keeps the best few of what is new. */
  keep(kept: Proposal[], own: Own, value: number, most: number): Proposal[] {
    if (kept.length === most && value <= kept.at(-1)!.value) return kept;
    let name = 0;
    for (const i of own.list) name += this.#names[i];
    if (this.#known.has(name)) return kept;
    this.#known.add(name);
    return [...kept, { own, value }].sort((a, b) => b.value - a.value).slice(0, most);
  }

  /** Step by step from here to better ones, and in the beginning now and then to a worse one. Asks for nothing in between, to let others go first. */
  *improve(from: Own, cap: number, moves: number, heat: number): Asking<Proposal[]> {
    let [now, value] = [from, this.guess(from)];
    let kept: Proposal[] = [];
    for (let move = 0; move < moves; move++) {
      if (move % 250 === 249) yield [];
      const next = this.#rebuild(now, cap);
      if (!next) continue;
      const other = this.guess(next);
      if (other < value && this.#random() >= Math.exp((other - value) / (heat * (1 - move / moves) ** 2 + 1e-5))) continue;
      [now, value] = [next, other];
      kept = this.keep(kept, now, value, LIMITS.kept);
    }
    return kept;
  }

  /** A way to something good, and what is worth the least goes for it. null: that did not work out. */
  #rebuild(now: Own, cap: number): Own | null {
    const [ground, values, random, goals] = [this.#ground, this.#values, this.#random, this.#goals];
    // The better one of two, so that good ones come up more often.
    const [one, two] = [goals[Math.floor(random() * goals.length)], goals[Math.floor(random() * goals.length)]];
    const goal = now.has[two] || (!now.has[one] && values[one] > values[two]) ? one : two;
    if (now.has[goal]) return null;
    const most = Math.min(LIMITS.reach, cap, ground.size);
    const way = ground.wayTo(now, goal, most);
    if (!way) return null;
    // Sometimes with some of what is behind it.
    if (random() < 0.4) {
      const more = this.#beyond(goal).filter((i) => !now.has[i] && !way.includes(i));
      way.push(...more.slice(0, Math.min(more.length, Math.min(cap, ground.size) - way.length, 1 + Math.floor(random() * LIMITS.reach))));
    }
    const next = copy(now);
    for (const i of way) add(next, i);
    for (let tries = 0; next.list.length > ground.size; tries++) {
      if (tries > 30) return null;
      let [worst, least]: [number[] | null, number] = [null, Infinity];
      for (let i = 0; i < 8; i++) {
        const member = next.list[Math.floor(random() * next.list.length)];
        if (way.includes(member)) continue;
        const fallen = ground.fallen(next, member);
        if (!fallen || fallen.length > next.list.length - ground.size + 3 || fallen.some((other) => way.includes(other))) continue;
        let sum = 0;
        for (const other of fallen) sum += values[other];
        const density = sum / fallen.length + 0.01 * random();
        if (density < least) [worst, least] = [fallen, density];
      }
      if (worst) remove(next, worst);
    }
    return this.#fill(next) && ground.isPossible(next, cap) ? next : null;
  }

  /** Takes the best that is next to it until all points are used. */
  #fill(own: Own): boolean {
    while (own.list.length < this.#ground.size) {
      let [best, most] = [-1, -Infinity];
      this.#ground.around(own, 1, (i) => {
        const value = this.#values[i] + 0.002 * this.#random();
        if (value > most) [best, most] = [i, value];
      });
      if (best < 0) return false;
      add(own, best);
    }
    return true;
  }

  /** What is behind a passive counts too: a ring of good ones can be at the end of a way that has nothing on it. */
  #beyond(i: number): number[] {
    let found = this.#behind.get(i);
    if (!found) this.#behind.set(i, (found = this.#ground.cluster(i, this.#values, LIMITS.reach)));
    return found;
  }

  /** A large part of the tree anew: some or all of it goes, and then the best ways are taken one after the other. null: that did not work out. */
  renew(cap: number): Own | null {
    const [ground, values, random] = [this.#ground, this.#values, this.#random];
    const own = copy(ground.had);
    const most = Math.min(cap, ground.size);
    // Half of the time everything that may go.
    const goes = random() < 0.5 ? most : Math.ceil(most * (0.3 + 0.7 * random()));
    for (let tries = 0; tries < 80 && ground.size - own.list.length < goes; tries++) {
      const fallen = ground.fallen(own, own.list[Math.floor(random() * own.list.length)]);
      if (fallen && fallen.length <= goes - (ground.size - own.list.length)) remove(own, fallen);
    }
    while (own.list.length < ground.size) {
      const left = ground.size - own.list.length;
      const reached: number[] = [];
      ground.around(own, Math.min(LIMITS.reach, left), (i) => this.#isGoal[i] && reached.push(i));
      let [best, densest]: [number[] | null, number] = [null, 0];
      for (const i of reached) {
        const path = ground.pathOf(i);
        let sum = 0;
        for (const one of path) sum += values[one];
        // With as much of what is behind it as makes it better.
        let [taken, density] = [0, sum / path.length];
        const more = this.#beyond(i).filter((one) => !own.has[one] && !path.includes(one));
        for (let k = 0; k < more.length && path.length + k < left; k++) {
          sum += values[more[k]];
          if (sum / (path.length + k + 1) > density) [taken, density] = [k + 1, sum / (path.length + k + 1)];
        }
        density *= 0.65 + 0.7 * random();
        if (density > densest) [best, densest] = [[...path, ...more.slice(0, taken)], density];
      }
      if (!best) break;
      for (const i of best) add(own, i);
    }
    return this.#fill(own) && ground.isPossible(own, cap) ? own : null;
  }
}

/** Two trees that have so little in common that one is not a step from the other. */
function isElsewhere(a: Own, b: Own): boolean {
  let same = 0;
  for (const i of a.list) same += b.has[i];
  return same < 0.7 * a.list.length;
}

/** The search itself: `search` tells at every moment how far it is. With one that is over it goes on from the best that was found.
 * Asks for nothing now and then, to let others go first. */
export function* searchTrees(tree: PassiveTree, wanted: Direction, search: Search, random: () => number = Math.random): Asking<void> {
  const ground = new Ground(tree);
  const { had, nodes } = ground;
  let weight: number = weights[wanted];
  let price = 0;
  let start: Numbers | null = null;
  const untouched: Hill = { own: had, value: 0, change: nothing() };
  let best = [...search.best.values()].map(({ own, value, change }): Hill => ({ own: ground.from(own), value, change })).reduce((top, one) => (one.value > top.value ? one : top), untouched);
  /** Every tree that PoB has calculated and that is allowed, and those that a round started from. */
  let hills: Hill[] = [];
  const climbed: Own[] = [];
  /** Passives that say the same do the same. Without a text, or with one that PoB does not understand, nothing. */
  const keys = nodes.map(({ stats, uncounted }) => (stats.length === 0 || uncounted?.length === stats.length ? "" : stats.join("\n")));
  /** What did nothing at first is not tried again. */
  const silent = new Set([""]);

  type Answer = { change: Change; end: PlanNumbers; isLacking: boolean } | null;
  /** What PoB has said already: many trees come up again in a later round. */
  const known = new Map<string, Answer>();
  /** PoB calculates these trees. null: it cannot. isLacking: gear or gems lack something with it. */
  function* calculate(trees: Own[]): Asking<Answer[]> {
    const names = trees.map(({ list }) => list.toSorted((a, b) => a - b).join());
    const asked = new Map<string, Own>();
    names.forEach((name, i) => known.has(name) || asked.set(name, trees[i]));
    const results = asked.size > 0 ? yield [...asked.values()].map((own) => ground.trial(own)) : [];
    search.tried += asked.size;
    [...asked.keys()].forEach((name, i) => {
      const result = results[i];
      if ("error" in result) return known.set(name, null);
      start ??= { dps: result.dps.before.value, stats: result.before, ehp: result.ehp.before };
      search.start ??= { dps: start.dps, ehp: start.ehp };
      const to = { dps: result.dps.after.value, stats: result.after, ehp: result.ehp.after };
      return known.set(name, { change: changeOf(start, to), end: { dps: to.dps, ehp: to.ehp }, isLacking: result.unmet.length > 0 });
    });
    return names.map((name) => known.get(name)!);
  }

  if (ground.size > 0) for (let round = 0, stalls = 0; round < LIMITS.rounds && stalls < LIMITS.stalls; round++) {
    // When the best has nothing better around it, it can still be the wrong hill. So then the others get their turn, the highest first.
    const other = stalls > 0 ? hills.find(({ own }) => climbed.every((one) => isElsewhere(own, one))) : undefined;
    const base = other ?? (stalls === 1 ? untouched : best);
    climbed.push(base.own);

    // ---- What every passive does by itself
    const near: number[] = [];
    ground.around(base.own, LIMITS.reach, (i) => near.push(i));
    const kinds = new Map<string, number>();
    for (const i of near) if (!silent.has(keys[i]) && !kinds.has(keys[i])) kinds.set(keys[i], i);
    const less = (i: number) => {
      const own = copy(base.own);
      remove(own, [i]);
      return own;
    };
    const more = (i: number) => {
      const own = copy(base.own);
      add(own, i);
      return own;
    };
    const measured = yield* calculate([...base.own.list.map(less), ...[...kinds.values()].map(more)]);
    if (start && (start as Numbers).dps === null) weight = weights.tahan;
    const worth = new Float64Array(SIZE * nodes.length);
    base.own.list.forEach((i, k) => {
      if (measured[k]) worth.set(minus(base.change, measured[k].change), SIZE * i);
    });
    const gains = new Map<string, Change>();
    [...kinds.keys()].forEach((key, k) => {
      const result = measured[base.own.list.length + k];
      const gain = result ? minus(result.change, base.change) : nothing();
      if (gain.every((one) => Math.abs(one) < 1e-6)) silent.add(key);
      else gains.set(key, gain);
    });
    for (const i of near) if (gains.has(keys[i])) worth.set(gains.get(keys[i])!, SIZE * i);
    // Nobody knows how many rounds it takes, but most searches need about five.
    const partOf = (rounds: number) => Math.max(search.part, rounds / (rounds + 2));
    search.part = partOf(round + 0.5);

    // ---- Trees put together from that
    const builder = new Builder(ground, base, worth, [...near, ...base.own.list], weight, price, random);
    const proposals: Proposal[] = [];
    const caps = LIMITS.caps.filter((_, i) => i === 0 || LIMITS.caps[i - 1] < ground.size);
    if (builder.hasGoals) for (const cap of caps) proposals.push(...(yield* builder.improve(ground.moved(base.own) <= cap ? base.own : had, cap, LIMITS.moves, 0.04)));
    // Trees that start over, and are only made better a little. PoB sees them too, also when they do not look the best yet.
    if (builder.hasGoals && (round === 0 || stalls > 0)) for (const cap of caps.filter((cap) => cap >= 5)) {
      let fresh: Proposal[] = [];
      for (let i = 0; i < LIMITS.starts; i++) {
        const own = builder.renew(cap);
        if (!own) continue;
        const [top] = yield* builder.improve(own, cap, LIMITS.polish, 0.01);
        if (top) fresh = [...fresh, top].sort((a, b) => b.value - a.value).slice(0, LIMITS.fresh);
      }
      proposals.push(...fresh);
    }

    // ---- What PoB says about the best of them
    const results = yield* calculate(proposals.map(({ own }) => own));
    let isBetter = false;
    results.forEach((result, i) => {
      if (!result) return;
      const { own } = proposals[i];
      const { change, end } = result;
      const value = gainOf(change, weight);
      if (result.isLacking) {
        if (value > best.value) price += 0.01;
        return;
      }
      if (lossOf(change) > 0) return;
      hills.push({ own, value, change });
      const moved = ground.moved(own);
      const before = search.best.get(moved)?.value ?? 0;
      if (moved > 0 && value > before + 1e-6) {
        search.best.set(moved, { own: new Set(ground.idsOf(own.list)), value, change, end });
        isBetter ||= value > before + 0.0005;
      }
      if (value > best.value + 1e-6) best = { own, value, change };
    });
    hills = hills.sort((a, b) => b.value - a.value).slice(0, 60);
    stalls = isBetter ? 0 : stalls + 1;
    search.part = partOf(round + 1);
  }
  search.part = 1;
}

/** The best, and those that give most of it for fewer points. The fewest points first. */
export function pickOptions(tree: PassiveTree, { best }: Search): Rearrangement[] {
  const ground = new Ground(tree);
  const found = [...best].sort(([a], [b]) => a - b).map(([, one]) => one);
  const top = Math.max(0, ...found.map(({ value }) => value));
  if (top < LIMITS.worthIt) return [];
  const chosen = LIMITS.shares.map((share) => found.find(({ value }) => value >= share * top)!);
  return [...new Set(chosen)].map(({ own, end }) => ({ ...inOrder(ground, ground.from(own)), end }));
}

/** One after the other, so that nothing is ever cut off, and what belongs together stays together. */
function inOrder(ground: Ground, own: Own): Pick<Rearrangement, "drop" | "take"> {
  const sortOut = (all: number[], canGo: (i: number) => boolean, go: (i: number) => void): number[] => {
    const [left, done] = [new Set(all), [] as number[]];
    while (left.size > 0) {
      const possible = [...left].filter(canGo);
      if (possible.length === 0) throw new Error("these passives do not hang together");
      const i = possible.find((one) => done.length > 0 && ground.isNext(done.at(-1)!, one)) ?? possible[0];
      left.delete(i);
      done.push(i);
      go(i);
    }
    return ground.idsOf(done);
  };
  const now = copy(ground.had);
  const drop = sortOut(now.list.filter((i) => !own.has[i]), (i) => ground.fallen(now, i)?.length === 1, (i) => remove(now, [i]));
  const take = sortOut(own.list.filter((i) => !ground.had.has[i]), (i) => ground.wayTo(now, i, 1) !== null, (i) => add(now, i));
  return { drop, take };
}
