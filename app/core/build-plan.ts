// Several ways to spend the next passive points, worked out from what the character is now: more damage, more survival, or both.
import { round1 } from "./numbers.ts";
import { type Graph, makeGraph, reach } from "./passive-tree.ts";
import thresholds from "./thresholds.json" with { type: "json" };
import { type Around, type BuildPlan, DIRECTIONS, type Direction, type Gain, type LevelUpNumbers, type LevelUpTrial, type PassiveTree, type PlanNumbers, type Route, type RouteStep, type Stats, type TreeNode } from "./types.ts";
import { HITS, weigh } from "./verdict.ts";

const LIMITS = thresholds.plan;

type Result = LevelUpNumbers | { error: string };
type Asking<R> = Generator<LevelUpTrial[], R, Result[]>;

/** Everything about the character that a step is judged by. */
type State = { dps: LevelUpNumbers["dps"]["before"]; stats: Stats; ehp: number };
const before = (result: LevelUpNumbers): State => ({ dps: result.dps.before, stats: result.before, ehp: result.ehp.before });
const after = (result: LevelUpNumbers): State => ({ dps: result.dps.after, stats: result.after, ehp: result.ehp.after });

/** How many times as much, in a measure that adds up. */
const growth = (from: number, to: number) => (from > 0 && to > 0 ? Math.log(to / from) : 0);

/** Survival is half the biggest hits, which decide in a fight with a boss, and half PoB's effective hit pool, which knows evasion. */
function gainOf(from: State, to: State): Gain {
  const hits = HITS.reduce((sum, type) => sum + growth(from.stats[`${type}MaximumHitTaken`], to.stats[`${type}MaximumHitTaken`]), 0) / HITS.length;
  return { damage: growth(from.dps.value ?? 0, to.dps.value ?? 0), survival: (hits + growth(from.ehp, to.ehp)) / 2 };
}

/** A keystone changes how the character is played, so that is for the player to choose. */
const avoid = ({ kind }: TreeNode) => kind === "Keystone";
/** Something to go for: a notable, or a small passive right next to what is taken. */
const isGoal = ({ kind, isAttribute }: TreeNode, points: number) => kind === "Notable" || (kind === "Normal" && points === 1 && !isAttribute);

/** What everything close to the character does. For the lights in the tree, and where every route starts from. */
export function* measureAround(tree: PassiveTree): Asking<Around> {
  const graph = makeGraph(tree);
  const goals = [...reach(graph, tree.taken.map(({ id }) => id), LIMITS.reach, { avoid })].filter(([id, { points }]) => isGoal(graph.nodes.get(id)!, points));
  const results = goals.length > 0 ? yield goals.map(([, { path }]) => ({ nodes: path })) : [];
  const gains = new Map<number, Gain>();
  const worth: Around["worth"] = [];
  let start: State | null = null;
  goals.forEach(([id, { points }], i) => {
    const result = results[i];
    if ("error" in result) return;
    start = before(result);
    gains.set(id, gainOf(start, after(result)));
    const [dps, toughness] = [start.dps.value === null ? null : percent(start.dps.value, result.dps.after.value ?? 0), percent(start.ehp, result.ehp.after)];
    if (graph.nodes.get(id)!.kind === "Notable" && ((dps ?? 0) >= LIMITS.shown || toughness >= LIMITS.shown)) worth.push({ id, points, dps, toughness });
  });
  return { start, gains, worth };
}

const percent = (from: number, to: number) => (from > 0 ? round1((to / from - 1) * 100) : 0);

/** At most one route for each direction, and none that is not worth choosing. */
export function* planRoutes(tree: PassiveTree, { start, gains }: Around, points: number): Asking<Route[]> {
  if (!start) return [];
  const graph = makeGraph(tree);
  const routes: Route[] = [];
  for (const direction of start.dps.value === null ? (["tahan"] as const) : DIRECTIONS) routes.push(yield* planRoute(graph, tree, start, gains, direction, points));
  return distinctRoutes(routes);
}

/** One direction, whatever the others are like. null: there is nothing on that way. */
export function* planOne(tree: PassiveTree, { start, gains }: Around, direction: Direction, points: number): Asking<Route | null> {
  const route = start && (yield* planRoute(makeGraph(tree), tree, start, gains, direction, points));
  return route?.steps.length ? route : null;
}

function* planRoute(graph: Graph, tree: PassiveTree, start: State, gains: Around["gains"], direction: Direction, points: number): Asking<Route> {
  const weight = LIMITS.weights[direction];
  const valueOf = ({ damage, survival }: Gain) => weight * damage + (1 - weight) * survival;
  // What a passive did the last time it was tried. It hardly ever does more later, so most need no new trial.
  const known = new Map(gains);
  const added: number[] = [];
  const steps: RouteStep[] = [];
  let state = start;
  while (added.length < points) {
    const ways = reach(graph, [...tree.taken.map(({ id }) => id), ...added], Math.min(LIMITS.reach, points - added.length), { avoid });
    const goals = [...ways].filter(([id, way]) => isGoal(graph.nodes.get(id)!, way.points)).map(([id, way]) => {
      const gain = known.get(id);
      return { id, ...way, hope: gain ? (valueOf(gain) * LIMITS.margin) / way.points : Infinity };
    }).sort((a, b) => b.hope - a.hope);
    let best: { id: number; path: number[]; perPoint: number; state: State } | null = null;
    for (let from = 0; from < goals.length; from += LIMITS.batch) {
      const batch = goals.slice(from, from + LIMITS.batch).filter(({ hope }) => hope > Math.max(best?.perPoint ?? 0, LIMITS.least));
      if (batch.length === 0) break;
      const results = yield batch.map(({ path }) => ({ nodes: [...added, ...path] }));
      batch.forEach(({ id, path, points }, i) => {
        const result = results[i];
        const gain = "error" in result ? { damage: 0, survival: 0 } : gainOf(state, after(result));
        known.set(id, gain);
        const perPoint = valueOf(gain) / points;
        if (!("error" in result) && perPoint > Math.max(best?.perPoint ?? 0, LIMITS.least)) best = { id, path, perPoint, state: after(result) };
      });
    }
    if (!best) break;
    const { id, path, state: next }: { id: number; path: number[]; state: State } = best;
    addStep(steps, graph.nodes.get(id)!, path, state, next, direction);
    added.push(...path);
    state = next;
  }
  return { direction, steps, end: numbersOf(state) };
}

const numbersOf = ({ dps, ehp }: State): PlanNumbers => ({ dps: dps.value, ehp });

/** The focus of the app that goes with a direction. */
export const FOCUS_OF = { sakit: "sakit", dua: "seimbang", tahan: "tahan" } as const;

function addStep(steps: RouteStep[], { id, name, kind, stats }: TreeNode, path: number[], from: State, to: State, direction: Direction): void {
  const { score } = weigh({ before: from.stats, after: to.stats, dps: { before: from.dps, after: to.dps } }, FOCUS_OF[direction]);
  const last = steps.at(-1);
  // Several small ones of the same kind are one step for the player.
  if (kind === "Normal" && last?.kind === "Normal" && last.name === name) {
    Object.assign(last, { id, nodes: [...last.nodes, ...path], score: round1(last.score + score), ...numbersOf(to) });
    return;
  }
  steps.push({ id, name, kind: kind as RouteStep["kind"], nodes: path, stats, score, ...numbersOf(to) });
}

/** Without those that end up the same as another, or worse in everything. */
export function distinctRoutes(routes: Route[]): Route[] {
  const nodesOf = ({ steps }: Route) => steps.flatMap(({ nodes }) => nodes).sort((a, b) => a - b).join();
  // Between two that are the same, the name that says what it does counts.
  const byClarity = [...routes].filter(({ steps }) => steps.length > 0).sort((a, b) => Number(a.direction === "dua") - Number(b.direction === "dua"));
  const kept = byClarity.filter((route, i) => !byClarity.slice(0, i).some((other) => nodesOf(other) === nodesOf(route)));
  const isBeaten = ({ end }: Route) => kept.some(({ end: other }) =>
    (other.dps ?? 0) >= (end.dps ?? 0) && other.ehp >= end.ehp && ((other.dps ?? 0) > (end.dps ?? 0) || other.ehp > end.ehp));
  return kept.filter((route) => !isBeaten(route)).sort((a, b) => DIRECTIONS.indexOf(a.direction) - DIRECTIONS.indexOf(b.direction));
}

/** What is left of a plan for a character with these passives. isFollowing: false when the player has gone another way. */
export function follow({ had, steps }: Pick<BuildPlan, "had" | "steps">, taken: number[]): { isFollowing: boolean; done: number; left: RouteStep[] } {
  const [now, planned] = [new Set(taken), new Set(steps.flatMap(({ nodes }) => nodes))];
  const before = new Set(had);
  const left = steps.map((step) => ({ ...step, nodes: step.nodes.filter((id) => !now.has(id)) })).filter(({ nodes }) => nodes.length > 0);
  return { isFollowing: had.every((id) => now.has(id)) && taken.every((id) => before.has(id) || planned.has(id)), done: steps.length - left.length, left };
}
